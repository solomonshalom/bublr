import { requireAuth } from '../../../lib/server-auth'
import { clientIp, isRateLimited } from '../../../lib/rate-limit'
import { parsePodcastFeed } from '../../../lib/podcast-feed'
import { safeFetchText } from '../../../lib/safe-fetch'

/**
 * Read a writer's existing podcast feed so they can see what an import
 * would bring over. Returns the show and a summary of its episodes; nothing
 * is written here (POST /api/podcast/import-commit does that).
 *
 * POST { url }
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const uid = await requireAuth(req, res)
  if (!uid) return

  if (isRateLimited(`podcast-import:${uid}:${clientIp(req)}`, { max: 10, windowMs: 10 * 60 * 1000 })) {
    return res.status(429).json({ error: 'That’s a lot of imports. Try again in a few minutes.' })
  }

  const url = typeof req.body?.url === 'string' ? req.body.url.trim().slice(0, 1000) : ''
  if (!url) return res.status(400).json({ error: 'Paste your podcast’s feed address.' })

  try {
    const xml = await safeFetchText(url, { accept: 'application/rss+xml, application/xml, text/xml, */*' })
    const feed = parsePodcastFeed(xml)
    if (!feed.episodes.length) {
      return res.status(422).json({ error: 'We found the feed, but no episodes with audio in it.' })
    }
    return res.status(200).json({
      show: feed.show,
      ownerEmail: feed.ownerEmail,
      movedTo: feed.movedTo,
      episodeCount: feed.episodes.length,
      withTranscripts: feed.episodes.filter(e => e.audio.transcriptUrl).length,
      withChapters: feed.episodes.filter(e => e.audio.chaptersUrl).length,
      newest: feed.episodes.slice(0, 3).map(e => ({ title: e.title, date: e.audio.date, duration: e.audio.duration })),
    })
  } catch (error) {
    return res.status(422).json({ error: error.message || 'Couldn’t read that feed.' })
  }
}
