import { plainText } from '../../../../lib/podcast'
import { loadPublishedEpisode, splitFileParam } from '../../../../lib/podcast-server'
import { toChaptersJson } from '../../../../lib/podcast-transcript'

/**
 * An episode's chapters in the Podcasting 2.0 JSON format
 * (podcast:chapters in the feed): /api/podcast/chapters/<postId>.json
 */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).end()
  }
  const [postId, ext] = splitFileParam(req.query.file)
  if (!postId || ext !== 'json') return res.status(404).end()

  let episode
  try {
    episode = await loadPublishedEpisode(postId)
  } catch (error) {
    console.error('Chapters lookup failed:', error)
    return res.status(503).end()
  }
  if (!episode || !episode.audio.chapters.length) return res.status(404).end()

  res.setHeader('Content-Type', 'application/json+chapters; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.status(200).send(JSON.stringify(toChaptersJson(episode.audio.chapters, { title: plainText(episode.post.title) })))
}
