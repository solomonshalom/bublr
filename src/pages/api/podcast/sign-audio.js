import firebase, { firestore } from '../../../lib/firebase'
import { requireEpisodeAuthor } from '../../../lib/podcast-server'
import { signAudio } from '../../../lib/podcast-trust'
import { isRateLimited } from '../../../lib/rate-limit'

/**
 * The editor calls this after it saves an episode's file (upload, recording
 * or link): the server signs the file for this post and its author, so the
 * feed, the player and the download counter know it's the writer's own
 * (lib/podcast-trust.js).
 *
 * POST { postId } → { ok }
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const episode = await requireEpisodeAuthor(req, res, req.body?.postId)
  if (!episode) return
  const { uid, post, audio } = episode
  if (isRateLimited(`podcast-sign:${uid}`, { max: 60, windowMs: 60 * 60 * 1000 })) {
    return res.status(429).json({ error: 'Too many changes. Try again in a while.' })
  }
  const sig = signAudio(post.id, post.author, audio.url)
  if (!sig) return res.status(503).json({ error: 'Episodes can’t be published from this server right now.' })
  try {
    await firestore.collection('posts').doc(post.id).update({ 'audio.sig': sig, lastEdited: firebase.firestore.Timestamp.now() })
    return res.status(200).json({ ok: true })
  } catch (error) {
    console.error('Signing the episode failed:', error)
    return res.status(500).json({ error: 'Couldn’t save the episode. Try again.' })
  }
}
