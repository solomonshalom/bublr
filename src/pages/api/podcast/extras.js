import { normalizeChapters } from '../../../lib/podcast'
import { requireEpisodeAuthor } from '../../../lib/podcast-server'
import { parseChaptersJson, parseTranscript } from '../../../lib/podcast-transcript'
import { isRateLimited } from '../../../lib/rate-limit'
import { safeFetchText } from '../../../lib/safe-fetch'

/**
 * Bring over the transcript and chapters an imported episode had at its old
 * host (podcast:transcript / podcast:chapters), so they live on Bublr and
 * show on the episode page. Returns them; the dashboard saves.
 *
 * POST { postId } → { cues?, chapters? }
 */

export const config = { maxDuration: 30 }

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const episode = await requireEpisodeAuthor(req, res, req.body?.postId)
  if (!episode) return
  const { uid, audio } = episode
  if (!audio.transcriptUrl && !audio.chaptersUrl) return res.status(404).json({ error: 'Nothing to bring over for this episode.' })
  if (isRateLimited(`podcast-extras:${uid}`, { max: 120, windowMs: 60 * 60 * 1000 })) {
    return res.status(429).json({ error: 'Give it a few minutes and try again.' })
  }

  const out = {}
  const problems = []
  if (audio.transcriptUrl) {
    try {
      const text = await safeFetchText(audio.transcriptUrl, { maxBytes: 4 * 1024 * 1024 })
      const cues = parseTranscript(text, audio.transcriptType || audio.transcriptUrl)
      if (cues.length) out.cues = cues
      else problems.push('The transcript file was empty.')
    } catch (error) {
      problems.push(`Transcript: ${error.message}`)
    }
  }
  if (audio.chaptersUrl) {
    try {
      const text = await safeFetchText(audio.chaptersUrl, { maxBytes: 1024 * 1024, accept: 'application/json+chapters, application/json' })
      const chapters = normalizeChapters(parseChaptersJson(text), audio.duration)
      if (chapters.length) out.chapters = chapters
    } catch (error) {
      problems.push(`Chapters: ${error.message}`)
    }
  }
  if (!out.cues && !out.chapters) return res.status(422).json({ error: problems.join(' ') || 'Couldn’t read them.' })
  return res.status(200).json({ ...out, problems })
}
