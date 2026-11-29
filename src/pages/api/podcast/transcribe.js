import { canTranscribe, partCount, transcribePart } from '../../../lib/podcast-ai'
import { requireEpisodeAuthor } from '../../../lib/podcast-server'
import { audioIsTrusted } from '../../../lib/podcast-trust'
import { clientIp, isRateLimited } from '../../../lib/rate-limit'
import { plainText } from '../../../lib/podcast'

/**
 * Transcribe one 10-minute part of the writer's own episode. The dashboard
 * calls this for part 0, 1, 2… and saves the joined transcript itself, so
 * no single request runs long.
 *
 * POST { postId, part, language?, previous? } → { part, parts, cues, language }
 */

export const config = { maxDuration: 60 }

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: 'Transcripts aren’t set up on this server.' })

  const body = req.body || {}
  const episode = await requireEpisodeAuthor(req, res, body.postId)
  if (!episode) return
  const { uid, post, audio } = episode

  if (!audioIsTrusted(post, audio)) {
    return res.status(422).json({ error: 'Save the episode’s audio again, then try.' })
  }

  if (!canTranscribe(audio)) {
    return res.status(422).json({
      error: audio.duration
        ? 'Bublr can transcribe files uploaded here. For audio hosted elsewhere, upload a transcript file instead.'
        : 'Play the episode once in the editor so Bublr knows how long it is, then try again.',
    })
  }

  const parts = partCount(audio.duration)
  const part = Number.isInteger(body.part) ? body.part : Number(body.part)
  if (!Number.isInteger(part) || part < 0 || part >= parts) return res.status(400).json({ error: 'That part doesn’t exist.' })

  // About 4 hours of audio a day per writer and per network, and a ceiling
  // for the whole server, so nobody can run up the bill
  const day = 24 * 60 * 60 * 1000
  if (
    isRateLimited(`podcast-transcribe:${uid}`, { max: 24, windowMs: day }) ||
    isRateLimited(`podcast-transcribe-ip:${clientIp(req)}`, { max: 36, windowMs: day }) ||
    isRateLimited('podcast-transcribe-all', { max: 400, windowMs: 60 * 60 * 1000 })
  ) {
    return res.status(429).json({ error: 'That’s a lot of transcribing for now. Try again tomorrow.' })
  }

  const hints = [plainText(post.title), ...(audio.guests || []).map(g => g.name)].filter(Boolean).join(', ')
  try {
    const result = await transcribePart({
      audio,
      part,
      language: typeof body.language === 'string' ? body.language : '',
      hints,
      previous: typeof body.previous === 'string' ? body.previous.slice(-300) : '',
    })
    return res.status(200).json({ part, parts, cues: result.cues, language: result.language })
  } catch (error) {
    console.error('Transcription failed:', error.message)
    return res.status(error.status || 502).json({ error: error.status ? error.message : 'Transcription failed. Try again in a moment.' })
  }
}
