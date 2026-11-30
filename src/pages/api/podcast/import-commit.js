import firebase, { firestore } from '../../../lib/firebase'
import { getUserByID } from '../../../lib/db'
import { isSuspended } from '../../../lib/admin/marks'
import { cleanEmail, normalizeAudio, normalizePodcast, plainText, podcastForSaving, postAudio, slugify } from '../../../lib/podcast'
import { parsePodcastFeed, readLock } from '../../../lib/podcast-feed'
import { moderateContent } from '../../../lib/publishing'
import { clientIp, isRateLimited } from '../../../lib/rate-limit'
import { safeFetchText } from '../../../lib/safe-fetch'
import { sanitizePostHtml } from '../../../lib/sanitize-post'
import { AuthError, getBearerToken, verifyIdToken } from '../../../lib/server-auth'
import { signAudio, signShow } from '../../../lib/podcast-trust'

/**
 * Bring a whole show over from another host: every episode becomes a
 * published post on Bublr with its show notes, keeping its original GUID
 * so podcast apps don't list it twice once the old feed redirects here.
 * Imported episodes are not emailed to subscribers or announced to
 * followers (they're old news), and keep their original dates.
 *
 * The feed is fetched again here; nothing the browser sends is trusted.
 *
 * POST { url, show?: boolean } → { imported, skipped, show }
 */

export const config = { maxDuration: 60 }

const BATCH = 400
const BATCH_BYTES = 6 * 1024 * 1024
const MAX_FEED_BYTES = 3 * 1024 * 1024
const MODERATE_PER_CALL = 6
const MODERATE_AT_ONCE = 6

function withoutQuery(url) {
  try {
    const parsed = new URL(url)
    return `${parsed.origin}${parsed.pathname}`
  } catch (_) {
    return ''
  }
}

function escapeTitle(text) {
  return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  // The verified sign-in itself: its email decides who owns a locked feed
  let token
  try {
    token = await verifyIdToken(getBearerToken(req))
  } catch (error) {
    return res.status(error instanceof AuthError ? error.status || 401 : 401).json({ error: 'Please sign in again to continue.', code: 'UNAUTHENTICATED' })
  }
  const uid = token.uid
  const verifiedEmail = token.email_verified === true ? cleanEmail(token.email).toLowerCase() : ''

  if (isRateLimited(`podcast-import-commit:${uid}:${clientIp(req)}`, { max: 4, windowMs: 60 * 60 * 1000 })) {
    return res.status(429).json({ error: 'That’s a lot of imports. Try again in an hour.' })
  }

  const url = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 1000) : ''
  if (!url) return res.status(400).json({ error: 'Paste your podcast’s feed address.' })
  const takeShow = req.body?.show !== false

  let feed
  let xml
  try {
    xml = await safeFetchText(url, { accept: 'application/rss+xml, application/xml, text/xml, */*', maxBytes: MAX_FEED_BYTES })
    feed = parsePodcastFeed(xml)
  } catch (error) {
    return res.status(422).json({ error: error.message || 'Couldn’t read that feed.' })
  }
  if (!feed.episodes.length) return res.status(422).json({ error: 'We found the feed, but no episodes with audio in it.' })

  let user
  try {
    user = await getUserByID(uid)
  } catch (_) {
    return res.status(404).json({ error: 'Finish setting up your account first.' })
  }

  // Suspended from the admin console (lib/admin/marks.js): imports would go live
  if (isSuspended(user, uid)) {
    return res.status(403).json({ error: 'This account is suspended, so it can’t publish.', code: 'SUSPENDED' })
  }

  // podcast:locked yes = the owner asked hosts not to copy the feed. Only
  // they may import it: the email they're signed in with (verified by
  // Google) must be the feed's owner email. Fields in Firestore don't count.
  const lock = readLock(xml)
  const owner = cleanEmail(lock.owner || feed.ownerEmail).toLowerCase()
  const isOwner = Boolean(verifiedEmail && owner && verifiedEmail === owner)
  if (lock.locked) {
    if (!isOwner) {
      return res.status(409).json({
        error: 'This feed is locked by its owner, so other hosts can’t copy it. If it’s yours, set “locked” to no at your current host (or use the same email here as in the feed), then try again.',
        code: 'LOCKED',
      })
    }
  }

  // Every episode is checked, a few at a time (a spam feed can't hide behind
  // three clean ones)
  const groups = []
  for (let i = 0; i < feed.episodes.length; i += MODERATE_PER_CALL) {
    const slice = feed.episodes.slice(i, i + MODERATE_PER_CALL)
    groups.push([i === 0 ? `${feed.show.title}\n${feed.show.description}` : '', ...slice.map(e => `${e.title}\n${plainText(e.notesHtml.slice(0, 4000)).slice(0, 450)}`)].join('\n\n'))
  }
  for (let i = 0; i < groups.length; i += MODERATE_AT_ONCE) {
    const verdicts = await Promise.all(groups.slice(i, i + MODERATE_AT_ONCE).map(text => moderateContent(feed.show.title || 'Podcast import', text)))
    if (verdicts.some(v => v.shouldUnpublish)) {
      return res.status(422).json({ error: 'This show can’t be imported: it looks like it breaks Bublr’s content rules.', code: 'MODERATED' })
    }
  }

  const existing = (user.posts || []).filter(p => p && typeof p === 'object')
  const knownGuids = new Set()
  const knownAudio = new Set()
  const usedSlugs = new Set(existing.map(p => p.slug).filter(Boolean))
  for (const post of existing) {
    const audio = postAudio(post)
    if (!audio) continue
    if (audio.guid) knownGuids.add(audio.guid)
    knownAudio.add(audio.url)
  }

  const now = Date.now()
  const fresh = []
  let skipped = 0
  for (const episode of feed.episodes) {
    const audio = normalizeAudio({ ...episode.audio, guid: episode.guid, inFeed: true })
    if (!audio || knownGuids.has(audio.guid) || knownAudio.has(audio.url)) {
      skipped++
      continue
    }
    knownGuids.add(audio.guid)
    knownAudio.add(audio.url)
    let slug = slugify(episode.title)
    for (let n = 2; usedSlugs.has(slug); n++) slug = `${slugify(episode.title).slice(0, 74)}-${n}`
    usedSlugs.add(slug)
    // Never in the future (a feed could date everything 2099 to stay on top of Explore)
    const date = Math.min(audio.date || now, now)
    const iso = new Date(date).toISOString()
    fresh.push({
      title: escapeTitle(episode.title).slice(0, 300),
      excerpt: '',
      content: sanitizePostHtml((episode.notesHtml || '').slice(0, 100000)),
      author: uid,
      published: true,
      slug,
      lastEdited: firebase.firestore.Timestamp.fromDate(new Date(date)),
      createdAt: now,
      audio: { ...audio, date },
      // Already public elsewhere: no email, no follower notification
      announcedAt: iso,
      newsletterSentAt: new Date(now).toISOString(),
      moderatedAt: new Date(now).toISOString(),
      moderationCategory: 'none',
      // Without its query string: a private feed's token mustn't end up public
      importedFrom: withoutQuery(url),
    })
  }

  // Batches stay under Firestore's limits by count and by size
  const chunks = []
  let chunk = []
  let bytes = 0
  for (const data of fresh) {
    const size = JSON.stringify(data.content).length + JSON.stringify(data.audio).length + 2000
    if (chunk.length && (chunk.length >= BATCH || bytes + size > BATCH_BYTES)) {
      chunks.push(chunk)
      chunk = []
      bytes = 0
    }
    chunk.push(data)
    bytes += size
  }
  if (chunk.length) chunks.push(chunk)

  const ids = []
  try {
    for (const group of chunks) {
      const batch = firestore.batch()
      const chunkIds = []
      for (const data of group) {
        const ref = firestore.collection('posts').doc()
        // Signed for this post and author, so it goes out in the feed
        data.audio = { ...data.audio, sig: signAudio(ref.id, uid, data.audio.url) || '' }
        batch.set(ref, data)
        chunkIds.push(ref.id)
      }
      await batch.commit()
      await firestore.collection('users').doc(uid).update({ posts: firebase.firestore.FieldValue.arrayUnion(...chunkIds) })
      ids.push(...chunkIds)
    }
  } catch (error) {
    console.error('Podcast import failed part-way:', error)
    return res.status(500).json({ error: `Imported ${ids.length} of ${fresh.length} episodes, then something went wrong. Run the import again to bring over the rest.`, imported: ids.length })
  }

  // The show's details fill in only what the writer hasn't set yet
  let show = normalizePodcast(user.podcast)
  if (takeShow) {
    const current = user.podcast && typeof user.podcast === 'object' ? user.podcast : {}
    // The show's GUID only comes along when the importer is its verified owner
    const merged = { ...feed.show, guid: isOwner ? feed.show.guid : '' }
    for (const [key, value] of Object.entries(current)) {
      if (value !== '' && value !== null && value !== undefined && !(typeof value === 'object' && !Array.isArray(value) && !Object.values(value).some(Boolean))) merged[key] = value
    }
    if (current.title) {
      merged.category = current.category || merged.category
      merged.explicit = current.explicit === true
    }
    const update = { podcast: podcastForSaving(merged) }
    const email = cleanEmail(user.podcastEmail) || (isOwner ? feed.ownerEmail : '')
    if (email !== cleanEmail(user.podcastEmail)) update.podcastEmail = email
    update.podcastSig = signShow(uid, update.podcast, email)
    try {
      await firestore.collection('users').doc(uid).update(update)
      show = update.podcast
    } catch (error) {
      console.error('Saving the imported show failed:', error)
    }
  }

  return res.status(200).json({ imported: ids.length, skipped, show, movedTo: feed.movedTo })
}
