import crypto from 'crypto'

import firebase, { firestore } from '../../../../lib/firebase'
import { feedAudioUrl, isTrustedMediaUrl } from '../../../../lib/podcast'
import { loadPublishedEpisode, POST_ID } from '../../../../lib/podcast-server'
import { appFromUserAgent, dayKey, isBot, isCountableRequest } from '../../../../lib/podcast-stats'
import { clientIp, isRateLimited } from '../../../../lib/rate-limit'

/**
 * /api/podcast/e/<postId>/episode.mp3: the file podcast apps (and Bublr's
 * own players) ask for. Counts the download, then redirects to the audio.
 * The address ends in the file's extension because some apps check it.
 *
 * Counted once per listener per episode per day; no IP or user agent is
 * stored (a hash of them lives in memory for a day, per server instance).
 */

const DAY = 24 * 60 * 60 * 1000

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).end()
  }

  const parts = Array.isArray(req.query.path) ? req.query.path : [req.query.path]
  const postId = String(parts[0] || '')
  if (!POST_ID.test(postId)) return res.status(404).end()

  let episode
  try {
    episode = await loadPublishedEpisode(postId)
  } catch (error) {
    console.error('Episode lookup failed:', error)
    return res.status(503).end()
  }
  if (!episode) return res.status(404).end()

  const target = feedAudioUrl(episode.audio)
  // Never an open redirect: only Bublr's uploads and known podcast hosts
  if (!isTrustedMediaUrl(target)) return res.status(404).end()
  const userAgent = String(req.headers['user-agent'] || '').slice(0, 400)

  if (isCountableRequest({ method: req.method, range: req.headers.range }) && !isBot(userAgent)) {
    const day = dayKey()
    const ip = clientIp(req)
    const listener = crypto.createHash('sha256').update(`${ip}|${userAgent}|${postId}|${day}`).digest('base64url')
    const ipKey = crypto.createHash('sha256').update(`${ip}|${postId}|${day}`).digest('base64url')
    // Once per listener a day, and a handful per address (a household, an office), so
    // changing the user agent doesn't inflate the numbers
    if (!isRateLimited(`podcast-dl:${listener}`, { max: 1, windowMs: DAY }) && !isRateLimited(`podcast-dl-ip:${ipKey}`, { max: 5, windowMs: DAY })) {
      const increment = firebase.firestore.FieldValue.increment(1)
      try {
        await firestore
          .collection('posts')
          .doc(postId)
          .update({
            'podcastStats.downloads': increment,
            [`podcastStats.days.${day}`]: increment,
            [`podcastStats.apps.${appFromUserAgent(userAgent)}`]: increment,
          })
      } catch (error) {
        // Never let counting stop someone listening
        console.error('Download count failed:', error.message)
      }
    }
  }

  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Location', target)
  return res.status(302).end()
}
