import Groq, { toFile } from 'groq-sdk'

import { TRANSCRIBE_PART_SECONDS, cloudinaryMediaUrl, parseCloudinaryMedia, normalizeChapters, formatDuration, plainText } from './podcast'
import { cuesFromWhisper, paragraphs, shortClock } from './podcast-transcript'

/**
 * The parts of podcasting that use Groq: transcribing an episode (Whisper)
 * and the writer's optional helpers (chapters, show notes), which work from
 * the transcript. Server only.
 *
 * Long episodes are transcribed in 10-minute parts that Cloudinary cuts and
 * shrinks on the fly (16 kHz, 32 kbps, about 2.4 MB), so every request stays
 * small and quick no matter how long the episode is. The dashboard asks for
 * the parts one by one.
 */

export const PART_SECONDS = TRANSCRIBE_PART_SECONDS
export const TRANSCRIBE_MODEL = 'whisper-large-v3-turbo'
const CHAT_MODELS = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']

let client = null
function groq() {
  if (!client) client = new Groq({ apiKey: process.env.GROQ_API_KEY })
  return client
}

export function partCount(duration) {
  return Math.max(1, Math.ceil((Number(duration) || 0) / PART_SECONDS))
}

/** Can Bublr transcribe this file? (Uploaded to Bublr's Cloudinary, length known.) */
export function canTranscribe(audio, cloudName = process.env.CLOUDINARY_CLOUD_NAME) {
  const media = parseCloudinaryMedia(audio?.url)
  return Boolean(media && cloudName && media.cloud === cloudName && audio.duration > 0)
}

/** The small MP3 of one part, cut by Cloudinary. */
export function partUrl(audio, part) {
  const media = parseCloudinaryMedia(audio.url)
  const start = part * PART_SECONDS
  const end = Math.min(audio.duration, start + PART_SECONDS)
  return cloudinaryMediaUrl(media, { transform: `so_${start},eo_${Math.ceil(end)}/af_16000,br_32k`, ext: 'mp3' })
}

// Whisper names the language; podcast apps want a code
const LANGUAGE_CODES = {
  english: 'en', spanish: 'es', french: 'fr', german: 'de', italian: 'it', portuguese: 'pt', dutch: 'nl', swedish: 'sv',
  norwegian: 'no', danish: 'da', finnish: 'fi', polish: 'pl', russian: 'ru', ukrainian: 'uk', turkish: 'tr', greek: 'el',
  arabic: 'ar', hebrew: 'he', hindi: 'hi', bengali: 'bn', tamil: 'ta', telugu: 'te', malayalam: 'ml', marathi: 'mr',
  urdu: 'ur', indonesian: 'id', malay: 'ms', vietnamese: 'vi', thai: 'th', japanese: 'ja', korean: 'ko', chinese: 'zh',
  czech: 'cs', romanian: 'ro', hungarian: 'hu', catalan: 'ca', tagalog: 'tl', swahili: 'sw', persian: 'fa', afrikaans: 'af',
}

export function languageCode(value) {
  const text = String(value || '').trim().toLowerCase()
  if (/^[a-z]{2}$/.test(text)) return text
  return LANGUAGE_CODES[text] || ''
}

async function fetchPart(url, { attempts = 3, timeoutMs = 25000 } = {}) {
  let lastError
  for (let attempt = 0; attempt < attempts; attempt++) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
      const res = await fetch(url, { signal: controller.signal })
      // 423: Cloudinary is still converting a big file
      if (res.status === 423 || res.status === 420 || res.status >= 500) {
        lastError = Object.assign(new Error('The audio is still being prepared. Try again in a minute.'), { status: 503 })
      } else if (!res.ok) {
        throw Object.assign(new Error(`Couldn’t read the audio (${res.status}).`), { status: 422 })
      } else {
        const buffer = Buffer.from(await res.arrayBuffer())
        if (buffer.length > 24 * 1024 * 1024) throw Object.assign(new Error('That part of the audio is too big to transcribe.'), { status: 422 })
        return buffer
      }
    } catch (error) {
      if (error.status === 422) throw error
      lastError = error.name === 'AbortError' ? Object.assign(new Error('The audio took too long to prepare. Try again.'), { status: 503 }) : error
    } finally {
      clearTimeout(timer)
    }
    if (attempt < attempts - 1) await new Promise(resolve => setTimeout(resolve, 3000))
  }
  throw lastError || new Error('Couldn’t read the audio.')
}

/**
 * Transcribe one part. `hints` (names, the title) help Whisper spell
 * people and places right; `previous` is the end of the part before.
 * Returns { cues, language } with times in the whole episode.
 */
export async function transcribePart({ audio, part, language = '', hints = '', previous = '' }) {
  const buffer = await fetchPart(partUrl(audio, part))
  const prompt = [hints, previous].filter(Boolean).join(' ').slice(-800)
  const params = {
    file: await toFile(buffer, `part-${part}.mp3`, { type: 'audio/mpeg' }),
    model: TRANSCRIBE_MODEL,
    response_format: 'verbose_json',
    temperature: 0,
  }
  const code = languageCode(language)
  if (code) params.language = code
  if (prompt) params.prompt = prompt
  const result = await groq().audio.transcriptions.create(params)
  const segments = Array.isArray(result?.segments) ? result.segments : []
  const cues = segments.length
    ? cuesFromWhisper(segments, part * PART_SECONDS)
    : cuesFromWhisper(result?.text ? [{ start: 0, end: Math.min(PART_SECONDS, audio.duration - part * PART_SECONDS), text: result.text }] : [], part * PART_SECONDS)
  return { cues, language: languageCode(result?.language) || code }
}

// --- helpers that read the transcript

/** The transcript as a timeline the model can read, kept under `maxChars`. */
export function transcriptTimeline(cues, maxChars = 24000) {
  const paras = paragraphs(cues, { maxChars: 400 }).filter(p => p.start !== null)
  const lines = paras.map(p => `[${shortClock(p.start)}] ${p.text.length > 420 ? `${p.text.slice(0, 420)}…` : p.text}`)
  const total = lines.reduce((sum, line) => sum + line.length + 1, 0)
  if (total <= maxChars) return { text: lines.join('\n'), paras }
  // Keep the whole length of the episode in view: every n-th paragraph, shortened
  const step = Math.ceil(total / maxChars)
  const kept = lines.filter((_, i) => i % step === 0).map(line => (line.length > 300 ? `${line.slice(0, 300)}…` : line))
  return { text: kept.join('\n'), paras }
}

async function chatJson(messages, { maxTokens = 1200 } = {}) {
  let lastError
  for (const model of CHAT_MODELS) {
    try {
      const completion = await groq().chat.completions.create({
        model,
        messages,
        temperature: 0.3,
        max_tokens: maxTokens,
        response_format: { type: 'json_object' },
      })
      const content = completion?.choices?.[0]?.message?.content || ''
      const match = content.match(/\{[\s\S]*\}/)
      if (match) return JSON.parse(match[0])
      lastError = new Error('The model didn’t answer in the expected format.')
    } catch (error) {
      lastError = error
    }
  }
  throw lastError
}

/**
 * Chapters for an episode from its transcript. Follows Apple's guidance:
 * first chapter at 0:00, at least three, short titles, no spoilers.
 */
export async function suggestChapters({ cues, duration, title }) {
  const { text, paras } = transcriptTimeline(cues)
  if (!paras.length) throw Object.assign(new Error('Chapters need a transcript with timings.'), { status: 422 })
  const target = Math.max(3, Math.min(12, Math.round((duration || paras[paras.length - 1].end || 600) / 420)))
  const data = await chatJson([
    {
      role: 'system',
      content:
        'You split podcast episodes into chapters for listeners. Answer with JSON only: {"chapters":[{"start":"m:ss","title":"..."}]}. ' +
        `Rules: about ${target} chapters; the first starts at 0:00; each starts where a new topic begins, using a timestamp from the transcript; ` +
        'chapters are at least a minute apart; titles are at most 45 characters, plain and specific (no numbering, no emoji, no quotes); ' +
        'never give away endings, twists or punchlines; write titles in the language of the transcript.',
    },
    { role: 'user', content: `Episode: ${title || 'Untitled'}\n\nTranscript with timestamps:\n${text}` },
  ])
  const starts = paras.map(p => p.start)
  const snap = seconds => {
    let best = 0
    for (const s of starts) if (s <= seconds + 1) best = s
    return best
  }
  const raw = (Array.isArray(data?.chapters) ? data.chapters : []).map(c => ({
    start: snap(typeof c.start === 'number' ? c.start : parseClockLoose(c.start)),
    title: String(c.title || '').replace(/^["'“”]+|["'“”]+$/g, '').slice(0, 45),
  }))
  if (raw.length) raw[0].start = 0
  const chapters = normalizeChapters(raw, duration).filter((c, i, list) => i === 0 || c.start - list[i - 1].start >= 30)
  if (chapters.length < 2) throw Object.assign(new Error('Couldn’t find clear chapters in this one.'), { status: 422 })
  return chapters
}

function parseClockLoose(value) {
  const parts = String(value || '0').trim().split(':').map(Number)
  if (parts.some(n => !Number.isFinite(n))) return 0
  return parts.reduce((acc, n) => acc * 60 + n, 0)
}

function escapeHtml(text) {
  return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/**
 * Show notes drafted from the transcript, as editor HTML: a short summary,
 * the main points with timestamps, and people or things mentioned. The
 * writer edits it; nothing is published by itself.
 */
export async function draftShowNotes({ cues, title, chapters = [] }) {
  const { text, paras } = transcriptTimeline(cues, 20000)
  if (!paras.length) throw Object.assign(new Error('Show notes need a transcript.'), { status: 422 })
  const data = await chatJson(
    [
      {
        role: 'system',
        content:
          'You write show notes for a podcast episode from its transcript, in the episode’s language and in plain, warm, specific prose (no hype, no clichés, no emoji). ' +
          'Answer with JSON only: {"summary":"2-3 sentences","points":[{"start":"m:ss","text":"one line"}],"mentions":["names of people, books, places or tools mentioned"]}. ' +
          'Give 3 to 7 points in order, each starting at a timestamp from the transcript. Don’t invent anything that isn’t in the transcript.',
      },
      { role: 'user', content: `Episode: ${title || 'Untitled'}\n\nTranscript with timestamps:\n${text}` },
    ],
    { maxTokens: 1500 }
  )
  const summary = plainText(data?.summary || '').slice(0, 1200)
  const points = (Array.isArray(data?.points) ? data.points : [])
    .map(p => ({ start: typeof p.start === 'number' ? p.start : parseClockLoose(p.start), text: plainText(p.text || '').slice(0, 300) }))
    .filter(p => p.text)
    .slice(0, 8)
  const mentions = (Array.isArray(data?.mentions) ? data.mentions : []).map(m => plainText(String(m)).slice(0, 80)).filter(Boolean).slice(0, 15)
  const html = [
    summary ? `<p>${escapeHtml(summary)}</p>` : '',
    points.length ? `<h3>In this episode</h3><ul>${points.map(p => `<li><p>${formatDuration(p.start)} ${escapeHtml(p.text)}</p></li>`).join('')}</ul>` : '',
    !points.length && chapters.length ? `<ul>${chapters.map(c => `<li><p>${formatDuration(c.start)} ${escapeHtml(c.title)}</p></li>`).join('')}</ul>` : '',
    mentions.length ? `<h3>Mentioned</h3><p>${mentions.map(escapeHtml).join(', ')}</p>` : '',
  ].join('')
  if (!html) throw Object.assign(new Error('Couldn’t write notes for this one.'), { status: 422 })
  return { html, summary }
}
