/**
 * Episode transcripts: reading the formats podcasters have (WebVTT, SRT,
 * Podcasting 2.0 JSON, plain text), the compact form Bublr stores on the
 * post (post.audio.transcript.cues), and the formats podcast apps read.
 *
 * A cue is { start, end, text, speaker } in seconds; start is null for a
 * transcript without timings. Stored as one line per cue:
 *   <start ms>\t<end ms>\t<speaker>\t<text>
 *
 * Isomorphic.
 */

export const MAX_TRANSCRIPT_CHARS = 700000
const MAX_CUES = 20000

function clean(text) {
  return String(text || '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function toNumber(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function normalizeCues(cues) {
  return (Array.isArray(cues) ? cues : [])
    .map(cue => {
      if (!cue || typeof cue !== 'object') return null
      const text = clean(cue.text)
      if (!text) return null
      const start = cue.start === null || cue.start === undefined ? null : toNumber(cue.start)
      const end = start === null ? null : Math.max(start, toNumber(cue.end) ?? start)
      return { start, end, text: text.slice(0, 4000), speaker: clean(cue.speaker).slice(0, 60) }
    })
    .filter(Boolean)
    .slice(0, MAX_CUES)
}

export function encodeCues(cues) {
  return normalizeCues(cues)
    .map(cue => {
      const start = cue.start === null ? '' : Math.round(cue.start * 1000)
      const end = cue.end === null ? '' : Math.round(cue.end * 1000)
      return `${start}\t${end}\t${cue.speaker.replace(/\t/g, ' ')}\t${cue.text.replace(/\t/g, ' ')}`
    })
    .join('\n')
}

export function decodeCues(encoded) {
  if (typeof encoded !== 'string' || !encoded) return []
  const cues = []
  for (const line of encoded.split('\n')) {
    const parts = line.split('\t')
    if (parts.length < 4) continue
    const [start, end, speaker, ...rest] = parts
    const text = rest.join(' ')
    if (!text.trim()) continue
    cues.push({
      start: start === '' ? null : Number(start) / 1000,
      end: end === '' ? null : Number(end) / 1000,
      speaker,
      text,
    })
    if (cues.length >= MAX_CUES) break
  }
  return cues
}

export function isTimed(cues) {
  return cues.length > 0 && cues.every(cue => cue.start !== null)
}

// --- timestamps

/** "00:01:02.500", "01:02,500", "62.5" → seconds */
export function parseClock(value) {
  const text = String(value || '').trim().replace(',', '.')
  if (!text) return null
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text)
  const parts = text.split(':')
  if (parts.length > 3 || parts.some(p => !/^\d+(\.\d+)?$/.test(p))) return null
  return parts.map(Number).reduce((acc, n) => acc * 60 + n, 0)
}

function pad(n, width = 2) {
  return String(n).padStart(width, '0')
}

/** 3723.5 → "01:02:03.500" (VTT) or "01:02:03,500" (SRT) */
export function formatClock(seconds, separator = '.') {
  const ms = Math.max(0, Math.round((Number(seconds) || 0) * 1000))
  const h = Math.floor(ms / 3600000)
  const m = Math.floor((ms % 3600000) / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${pad(h)}:${pad(m)}:${pad(s)}${separator}${pad(ms % 1000, 3)}`
}

/** 3723 → "1:02:03", 63 → "1:03" */
export function shortClock(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`
}

// --- reading

const TIMING = /^\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?)/

function stripMarkup(text) {
  return String(text || '')
    .replace(/<\/?(?:c|i|b|u|ruby|rt|lang)(?:\.[^<>\s]*)?(?:\s[^<>]*)?>/gi, '')
    .replace(/<\d{2}:\d{2}[^<>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
}

/** WebVTT or SRT (both are blocks of timing line + text). */
export function parseTimedBlocks(text) {
  const blocks = String(text || '').replace(/\r\n?/g, '\n').split(/\n{2,}/)
  const cues = []
  for (const block of blocks) {
    const lines = block.split('\n')
    const timingIndex = lines.findIndex(line => TIMING.test(line))
    if (timingIndex === -1) continue
    const match = TIMING.exec(lines[timingIndex])
    let body = lines.slice(timingIndex + 1).join(' ')
    let speaker = ''
    // WebVTT voice span: <v Sol>Hello</v>
    const voice = /<v(?:\.[^\s<>]*)?\s+([^<>]+)>/i.exec(body)
    if (voice) {
      speaker = voice[1].trim()
      body = body.replace(/<\/?v[^<>]*>/gi, '')
    }
    body = stripMarkup(body)
    if (!speaker) {
      const prefixed = /^\s*(?:>>\s*)?([A-Z][\w.'-]*(?: [A-Z][\w.'-]*){0,2}):\s+(.+)$/.exec(body)
      if (prefixed && /^>>|^[A-Z]/.test(body)) {
        // Only obvious labels ("SOL:", "Sol Shalom:") become speakers
        if (prefixed[1].length <= 30) {
          speaker = prefixed[1]
          body = prefixed[2]
        }
      }
    }
    cues.push({ start: parseClock(match[1]), end: parseClock(match[2]), text: body, speaker })
  }
  return normalizeCues(cues)
}

/** Podcasting 2.0 JSON transcript { segments: [{ startTime, endTime, body, speaker }] } */
export function parseJsonTranscript(text) {
  let data
  try {
    data = typeof text === 'string' ? JSON.parse(text) : text
  } catch (_) {
    return []
  }
  const segments = Array.isArray(data?.segments) ? data.segments : Array.isArray(data) ? data : []
  return normalizeCues(
    segments.map(seg => ({
      start: toNumber(seg.startTime ?? seg.start),
      end: toNumber(seg.endTime ?? seg.end),
      text: seg.body ?? seg.text,
      speaker: seg.speaker,
    }))
  )
}

/** Plain text: one cue per paragraph, no timings (unless lines start with [0:12]). */
export function parsePlainTranscript(text) {
  const edited = parseEditableTranscript(text)
  if (edited.length && isTimed(edited)) return edited
  return normalizeCues(
    String(text || '')
      .replace(/\r\n?/g, '\n')
      .split(/\n\s*\n/)
      .map(paragraph => ({ start: null, end: null, text: paragraph, speaker: '' }))
  )
}

/** Simple HTML transcript (podcast:transcript type text/html). */
export function parseHtmlTranscript(html) {
  const text = String(html || '')
    .replace(/<(br|\/p|\/div|\/li)[^<>]*>/gi, '\n\n')
    .replace(/<[^<>]*>/g, '')
  return parsePlainTranscript(stripMarkup(text))
}

/** Any transcript file. `hint` is a file name or MIME type. */
export function parseTranscript(text, hint = '') {
  const body = String(text || '').replace(/^﻿/, '')
  const kind = String(hint).toLowerCase()
  if (/json/.test(kind) || /^\s*[{[]/.test(body)) {
    const cues = parseJsonTranscript(body)
    if (cues.length) return cues
  }
  if (/vtt|srt|subrip/.test(kind) || /^\s*WEBVTT/.test(body) || body.split('\n').slice(0, 8).some(line => TIMING.test(line))) {
    const cues = parseTimedBlocks(body)
    if (cues.length) return cues
  }
  if (/html/.test(kind) || /^\s*</.test(body)) return parseHtmlTranscript(body)
  return parsePlainTranscript(body)
}

/** Whisper's segments (seconds), shifted by `offset` for a part of a longer file. */
export function cuesFromWhisper(segments, offset = 0) {
  return normalizeCues(
    (Array.isArray(segments) ? segments : []).map(seg => ({
      start: (toNumber(seg.start) ?? 0) + offset,
      end: (toNumber(seg.end) ?? 0) + offset,
      text: seg.text,
      speaker: '',
    }))
  ).filter(cue => !/^\[?(music|silence|applause|inaudible)\]?\.?$/i.test(cue.text))
}

// --- the editable form: "[0:12] Sol: text" per line

export function toEditableTranscript(cues) {
  return normalizeCues(cues)
    .map(cue => `${cue.start === null ? '' : `[${shortClock(cue.start)}] `}${cue.speaker ? `${cue.speaker}: ` : ''}${cue.text}`)
    .join('\n')
}

/**
 * Back from the editable form. Lines without a timestamp join the line
 * before them. A "Name: " prefix becomes the speaker when the same name
 * starts at least two lines (so "Note: …" once stays text).
 */
export function parseEditableTranscript(text) {
  const rows = []
  for (const raw of String(text || '').replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) continue
    const match = /^\[((?:\d+:)?\d{1,2}:\d{2}(?:\.\d+)?)\]\s*(.*)$/.exec(line)
    if (match) rows.push({ start: parseClock(match[1]), text: match[2] })
    else if (rows.length) rows[rows.length - 1].text += ` ${line}`
    else rows.push({ start: null, text: line })
  }
  const prefix = /^([A-Z][\w.'-]*(?: [A-Z][\w.'-]*){0,2}):\s+(.+)$/
  const counts = new Map()
  for (const row of rows) {
    const m = prefix.exec(row.text)
    if (m) counts.set(m[1], (counts.get(m[1]) || 0) + 1)
  }
  const cues = rows.map((row, i) => {
    const m = prefix.exec(row.text)
    const isSpeaker = m && counts.get(m[1]) >= 2
    const next = rows.slice(i + 1).find(r => r.start !== null)
    return {
      start: row.start,
      end: row.start === null ? null : next && next.start !== null ? Math.max(row.start, next.start) : row.start + 5,
      speaker: isSpeaker ? m[1] : '',
      text: isSpeaker ? m[2] : row.text,
    }
  })
  return normalizeCues(cues)
}

// --- writing, for podcast apps

export function toVtt(cues) {
  const timed = normalizeCues(cues).filter(cue => cue.start !== null)
  const escape = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return [
    'WEBVTT',
    '',
    ...timed.map(cue => `${formatClock(cue.start)} --> ${formatClock(Math.max(cue.end, cue.start + 0.5))}\n${cue.speaker ? `<v ${escape(cue.speaker)}>` : ''}${escape(cue.text)}\n`),
  ].join('\n')
}

export function toSrt(cues) {
  return normalizeCues(cues)
    .filter(cue => cue.start !== null)
    .map((cue, i) => `${i + 1}\n${formatClock(cue.start, ',')} --> ${formatClock(Math.max(cue.end, cue.start + 0.5), ',')}\n${cue.speaker ? `${cue.speaker}: ` : ''}${cue.text}\n`)
    .join('\n')
}

export function toTranscriptJson(cues) {
  return {
    version: '1.0.0',
    segments: normalizeCues(cues)
      .filter(cue => cue.start !== null)
      .map(cue => ({ ...(cue.speaker ? { speaker: cue.speaker } : {}), startTime: cue.start, endTime: Math.max(cue.end, cue.start), body: cue.text })),
  }
}

export function toPlainTranscript(cues) {
  return paragraphs(cues)
    .map(p => `${p.speaker ? `${p.speaker}: ` : ''}${p.text}`)
    .join('\n\n')
}

/** Podcasting 2.0 HTML transcript: <cite>, <time>, <p> per paragraph. */
export function toTranscriptHtml(cues, { title = 'Transcript', lang = 'en' } = {}) {
  const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
  const body = paragraphs(cues)
    .map(p => `${p.speaker ? `<cite>${escape(p.speaker)}:</cite>\n` : ''}${p.start !== null ? `<time>${shortClock(p.start)}</time>\n` : ''}<p>${escape(p.text)}</p>`)
    .join('\n')
  return `<!doctype html>\n<html lang="${escape(lang)}">\n<head><meta charset="utf-8"><meta name="robots" content="noindex"><title>${escape(title)}</title></head>\n<body>\n${body}\n</body>\n</html>\n`
}

// --- reading along

/**
 * Cues grouped into readable paragraphs: a new one when the speaker
 * changes, after a pause, or once a paragraph is long and a sentence ends.
 * Each paragraph keeps its cue indexes, for highlighting while it plays.
 */
export function paragraphs(cues, { maxChars = 520, pause = 2.5 } = {}) {
  const list = normalizeCues(cues)
  const out = []
  let current = null
  list.forEach((cue, index) => {
    const startNew =
      !current ||
      cue.speaker !== current.speaker ||
      (cue.start !== null && current.end !== null && cue.start - current.end > pause) ||
      (current.text.length > maxChars && /[.!?…]["”’)]?$/.test(current.text)) ||
      current.start === null
    if (startNew) {
      current = { start: cue.start, end: cue.end, speaker: cue.speaker, text: cue.text, cues: [index] }
      out.push(current)
    } else {
      current.text += ` ${cue.text}`
      current.end = cue.end
      current.cues.push(index)
    }
  })
  return out
}

/** Index of the cue playing at `time` (binary search), or -1. */
export function cueIndexAt(cues, time) {
  let lo = 0
  let hi = cues.length - 1
  let found = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (cues[mid].start !== null && cues[mid].start <= time) {
      found = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return found
}

export function transcriptWordCount(cues) {
  return normalizeCues(cues).reduce((sum, cue) => sum + cue.text.split(/\s+/).filter(Boolean).length, 0)
}

// --- chapters (Podcasting 2.0 JSON chapters)

export function toChaptersJson(chapters, { title } = {}) {
  return {
    version: '1.2.0',
    ...(title ? { title } : {}),
    chapters: (Array.isArray(chapters) ? chapters : []).map(c => ({
      startTime: c.start,
      title: c.title,
      ...(c.image ? { img: c.image } : {}),
      ...(c.url ? { url: c.url } : {}),
    })),
  }
}

export function parseChaptersJson(text) {
  let data
  try {
    data = typeof text === 'string' ? JSON.parse(text) : text
  } catch (_) {
    return []
  }
  return (Array.isArray(data?.chapters) ? data.chapters : [])
    .filter(c => c && c.toc !== false)
    .map(c => ({ start: c.startTime, title: c.title, image: c.img, url: c.url }))
}
