import { plainText } from '../../../../lib/podcast'
import { loadPublishedEpisode, splitFileParam } from '../../../../lib/podcast-server'
import { decodeCues, toPlainTranscript, toSrt, toTranscriptHtml, toTranscriptJson, toVtt } from '../../../../lib/podcast-transcript'

/**
 * An episode's transcript for podcast apps (podcast:transcript in the feed):
 * /api/podcast/transcript/<postId>.vtt | .srt | .json | .html | .txt
 */

const TYPES = {
  vtt: 'text/vtt; charset=utf-8',
  srt: 'application/x-subrip; charset=utf-8',
  json: 'application/json; charset=utf-8',
  html: 'text/html; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    return res.status(405).end()
  }
  const [postId, ext] = splitFileParam(req.query.file)
  if (!postId || !TYPES[ext]) return res.status(404).end()

  let episode
  try {
    episode = await loadPublishedEpisode(postId)
  } catch (error) {
    console.error('Transcript lookup failed:', error)
    return res.status(503).end()
  }
  const cues = episode?.audio?.transcript ? decodeCues(episode.audio.transcript.cues) : []
  if (!cues.length) return res.status(404).end()

  let body
  if (ext === 'vtt') body = toVtt(cues)
  else if (ext === 'srt') body = toSrt(cues)
  else if (ext === 'json') body = JSON.stringify(toTranscriptJson(cues))
  else if (ext === 'html') body = toTranscriptHtml(cues, { title: `${plainText(episode.post.title) || 'Episode'}: transcript`, lang: episode.audio.transcript.language || 'en' })
  else body = toPlainTranscript(cues)

  res.setHeader('Content-Type', TYPES[ext])
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
  res.setHeader('X-Robots-Tag', 'noindex')
  res.status(200).send(req.method === 'HEAD' ? '' : body)
}
