import { draftShowNotes, suggestChapters } from '../../../lib/podcast-ai'
import { plainText } from '../../../lib/podcast'
import { requireEpisodeAuthor } from '../../../lib/podcast-server'
import { decodeCues, isTimed } from '../../../lib/podcast-transcript'
import { isRateLimited } from '../../../lib/rate-limit'

/**
 * Optional helpers that read the episode's saved transcript:
 *   POST { postId, kind: 'chapters' } → { chapters }
 *   POST { postId, kind: 'notes' }    → { html }
 * Nothing is saved here; the writer reviews the suggestion first.
 */

export const config = { maxDuration: 60 }

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  if (!process.env.GROQ_API_KEY) return res.status(503).json({ error: 'This isn’t set up on this server.' })

  const body = req.body || {}
  const kind = body.kind === 'notes' ? 'notes' : body.kind === 'chapters' ? 'chapters' : null
  if (!kind) return res.status(400).json({ error: 'Chapters or show notes?' })

  const episode = await requireEpisodeAuthor(req, res, body.postId)
  if (!episode) return
  const { uid, post, audio } = episode

  const cues = audio.transcript ? decodeCues(audio.transcript.cues) : []
  if (!cues.length || !isTimed(cues)) {
    return res.status(422).json({ error: 'Make or upload a transcript with timings first.' })
  }
  if (isRateLimited(`podcast-assist:${uid}`, { max: 40, windowMs: 60 * 60 * 1000 }) || isRateLimited('podcast-assist-all', { max: 600, windowMs: 60 * 60 * 1000 })) {
    return res.status(429).json({ error: 'Give it a few minutes and try again.' })
  }

  try {
    if (kind === 'chapters') {
      const chapters = await suggestChapters({ cues, duration: audio.duration, title: plainText(post.title) })
      return res.status(200).json({ chapters })
    }
    const { html } = await draftShowNotes({ cues, title: plainText(post.title), chapters: audio.chapters })
    return res.status(200).json({ html })
  } catch (error) {
    console.error('Podcast assist failed:', error.message)
    return res.status(error.status || 502).json({ error: error.status ? error.message : 'That didn’t work. Try again in a moment.' })
  }
}
