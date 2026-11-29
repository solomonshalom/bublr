import { firestore } from './firebase'
import { episodeDate, postAudio } from './podcast'
import { audioIsTrusted } from './podcast-trust'
import { requireAuth } from './server-auth'

/**
 * Server helpers for podcast routes: reading a published episode (cached
 * for a minute per instance, because podcast apps ask for the same files
 * over and over) and checking that the caller wrote the post.
 */

const CACHE_MS = 60 * 1000
const MAX_CACHED = 500
const cache = new Map()

export const POST_ID = /^[A-Za-z0-9_-]{1,40}$/

export async function loadPost(postId) {
  if (!POST_ID.test(String(postId || ''))) return null
  const doc = await firestore.collection('posts').doc(postId).get()
  return doc.exists ? { id: doc.id, ...doc.data() } : null
}

/**
 * { post, audio } for a published post with audio, else null. Cached
 * briefly; pass { fresh: true } to skip the cache.
 */
export async function loadPublishedEpisode(postId, { fresh = false, now = Date.now() } = {}) {
  const hit = cache.get(postId)
  if (!fresh && hit && now - hit.at < CACHE_MS) return hit.value
  const post = await loadPost(postId)
  const audio = post && post.published === true ? postAudio(post) : null
  // Signed by its author, and already released
  const ok = audio && audioIsTrusted(post, audio) && episodeDate(post, audio) <= now
  const value = ok ? { post, audio } : null
  if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value)
  cache.set(postId, { at: now, value })
  return value
}

export function clearEpisodeCache() {
  cache.clear()
}

/** Split "abc123.vtt" into ["abc123", "vtt"]. */
export function splitFileParam(value) {
  const text = Array.isArray(value) ? value[0] : String(value || '')
  const match = /^([A-Za-z0-9_-]{1,40})\.([a-z0-9]{2,5})$/i.exec(text)
  return match ? [match[1], match[2].toLowerCase()] : [null, null]
}

/**
 * For routes the writer uses on their own episode: checks the caller's
 * sign-in, that the post is theirs and that it has audio. Sends the error
 * response itself and returns null when something's wrong.
 */
export async function requireEpisodeAuthor(req, res, postId, { requireAudio = true } = {}) {
  const uid = await requireAuth(req, res)
  if (!uid) return null
  if (!POST_ID.test(String(postId || ''))) {
    res.status(400).json({ error: 'Which episode?' })
    return null
  }
  const post = await loadPost(postId)
  if (!post || post.author !== uid) {
    res.status(404).json({ error: 'That episode isn’t yours, or it doesn’t exist.' })
    return null
  }
  const audio = postAudio(post)
  if (requireAudio && !audio) {
    res.status(422).json({ error: 'Add the episode’s audio first.' })
    return null
  }
  return { uid, post, audio }
}
