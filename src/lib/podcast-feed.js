import crypto from 'crypto'
import sanitizeHtml from 'sanitize-html'

import {
  MAX_EPISODES,
  PODCAST_CATEGORIES,
  PODCAST_CATEGORY_TREE,
  audioOnlyUrl,
  audioTypeFor,
  cleanEmail,
  cleanHttpsUrl,
  episodeDate,
  episodeExplicit,
  episodeGuid,
  extensionOf,
  feedAudioUrl,
  formatDuration,
  normalizePodcast,
  plainText,
  prefixedEnclosure,
  podcastArtworkUrl,
  postAudio,
  trackedAudioPath,
  parseTimestamp,
} from './podcast'

/**
 * A writer's podcast feed: RSS 2.0 with Apple's itunes: tags and the
 * Podcasting 2.0 namespace (transcripts, chapters, soundbites, funding,
 * person, guid), built from their published posts that have audio. Also
 * reads other hosts' feeds, for importing a show.
 *
 * Server only (Node's crypto).
 */

export const PODCAST_NAMESPACE_GUID = 'ead4c236-bf58-58c6-a2c6-a6b28d128cb6'

export function xmlEscape(value) {
  return String(value ?? '')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** RFC 4122 version 5 UUID (SHA-1 of a namespace and a name). */
export function uuidv5(name, namespace = PODCAST_NAMESPACE_GUID) {
  const ns = Buffer.from(namespace.replace(/-/g, ''), 'hex')
  const hash = crypto.createHash('sha1').update(Buffer.concat([ns, Buffer.from(String(name), 'utf8')])).digest()
  const bytes = Buffer.from(hash.subarray(0, 16))
  bytes[6] = (bytes[6] & 0x0f) | 0x50
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = bytes.toString('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/** podcast:guid for a feed address: the URL without scheme or trailing slashes. */
export function podcastGuidFor(feedUrl) {
  return uuidv5(String(feedUrl).replace(/^[a-z]+:\/\//i, '').replace(/\/+$/, ''))
}

/** Apple counts the show description in bytes (UTF-8). */
export function limitBytes(text, max) {
  const value = String(text || '')
  if (Buffer.byteLength(value, 'utf8') <= max) return value
  let out = value
  while (Buffer.byteLength(out, 'utf8') > max - 3) out = out.slice(0, Math.floor(out.length * 0.95))
  return `${out.trimEnd()}…`
}

// "00:01:02.500" for Podlove
function pscTime(seconds) {
  const ms = Math.round(seconds * 1000)
  const pad = (n, w = 2) => String(n).padStart(w, '0')
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor((ms % 3600000) / 60000))}:${pad(Math.floor((ms % 60000) / 1000))}.${pad(ms % 1000, 3)}`
}

function rfc822(ms) {
  return new Date(ms || 0).toUTCString()
}

// What podcast apps render in show notes (Apple: p, ol, ul, li, a)
const FEED_HTML = {
  allowedTags: ['p', 'br', 'a', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'blockquote', 'h3', 'h4'],
  allowedAttributes: { a: ['href'] },
  allowedSchemes: ['https', 'http', 'mailto'],
  transformTags: {
    h1: 'h3',
    h2: 'h3',
    h5: 'h4',
    h6: 'h4',
    mark: 'strong',
    div: 'p',
  },
  exclusiveFilter: frame => frame.tag === 'p' && !frame.text.trim() && !frame.mediaChildren?.length,
}

export function feedHtml(html) {
  return sanitizeHtml(String(html || ''), FEED_HTML).replace(/\s+\n/g, '\n').trim()
}

function hasTimestamps(text) {
  return /(^|\s)(\d{1,2}:)?\d{1,2}:\d{2}(\s|$)/m.test(text)
}

/** Show notes for podcast apps: the post, plus chapters as timestamps and a link back. */
export function episodeNotesHtml({ post, audio, episodeUrl }) {
  const parts = []
  const excerpt = plainText(post.excerpt)
  const body = feedHtml(post.content)
  if (excerpt && !plainText(post.content).startsWith(excerpt)) parts.push(`<p>${xmlTextOnly(excerpt)}</p>`)
  if (body) parts.push(body)
  if (audio.chapters.length && !hasTimestamps(plainText(post.content))) {
    parts.push(`<p>${audio.chapters.map(c => `${formatDuration(c.start)} ${xmlTextOnly(c.title)}`).join('<br>')}</p>`)
  }
  if (episodeUrl) {
    const what = audio.transcript || audio.transcriptUrl ? 'Show notes and transcript' : 'Show notes'
    parts.push(`<p>${what}: <a href="${xmlEscape(episodeUrl)}">${xmlTextOnly(episodeUrl.replace(/^https:\/\//, ''))}</a></p>`)
  }
  return parts.join('\n')
}

function xmlTextOnly(text) {
  return String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

/** Estimated bytes of a converted MP3 when the real size isn't known (128 kbps). */
function estimatedSize(audio) {
  return audio.duration ? Math.round(audio.duration * 16000) : 0
}

/**
 * The feed. `user` needs { name, displayName, about, photo }, `posts` are
 * the writer's post documents (with `id`), `email` is the owner email.
 */
export function buildPodcastFeed({ user, podcast, posts = [], email = '', baseUrl, now = Date.now(), track = true }) {
  const show = normalizePodcast(podcast)
  const name = user?.name || ''
  const profileUrl = `${baseUrl}/${encodeURIComponent(name)}`
  const feedUrl = `${profileUrl}/podcast.xml`
  const title = show.title || `${user?.displayName || name}'s podcast`
  const author = show.author || user?.displayName || name
  const description = show.description || plainText(user?.about) || title
  const cover = show.cover ? podcastArtworkUrl(show.cover) : ''
  const owner = cleanEmail(email)
  const guid = show.guid || podcastGuidFor(feedUrl)

  const episodes = (Array.isArray(posts) ? posts : [])
    .filter(post => post && post.published === true)
    .map(post => ({ post, audio: postAudio(post) }))
    .filter(({ audio }) => audio && audio.inFeed)
    .map(item => ({ ...item, date: episodeDate(item.post, item.audio) }))
    .filter(({ date }) => date <= now)
    .sort((a, b) => b.date - a.date)
    .slice(0, MAX_EPISODES)

  const lastBuild = episodes.length ? episodes[0].date : now

  const items = episodes.map(({ post, audio, date }) => {
    const episodeUrl = `${profileUrl}/${encodeURIComponent(post.slug || post.id)}`
    const fileUrl = feedAudioUrl(audio)
    const counted = trackedAudioPath(post.id, audio)
    const enclosureUrl = prefixedEnclosure(track && counted.startsWith('/') ? `${baseUrl}${counted}` : fileUrl, show, guid)
    const sameFile = fileUrl === audio.url
    const notes = episodeNotesHtml({ post, audio, episodeUrl })
    const shortNotes = notes.length <= 9500 ? notes : xmlTextOnly(plainText(notes).slice(0, 3900))
    const itemTitle = plainText(post.title) || 'Untitled episode'
    const lines = [
      '    <item>',
      `      <title>${xmlEscape(itemTitle)}</title>`,
      `      <itunes:title>${xmlEscape(itemTitle)}</itunes:title>`,
      `      <description>${xmlEscape(shortNotes)}</description>`,
      `      <content:encoded>${xmlEscape(notes)}</content:encoded>`,
      `      <link>${xmlEscape(episodeUrl)}</link>`,
      `      <guid isPermaLink="false">${xmlEscape(episodeGuid(post, audio))}</guid>`,
      `      <pubDate>${rfc822(date)}</pubDate>`,
      `      <enclosure url="${xmlEscape(enclosureUrl)}" length="${(sameFile ? audio.size : 0) || estimatedSize(audio)}" type="${xmlEscape(audioTypeFor(fileUrl))}"/>`,
    ]
    if (audio.duration) lines.push(`      <itunes:duration>${audio.duration}</itunes:duration>`)
    const art = audio.image ? podcastArtworkUrl(audio.image) : ''
    if (art) lines.push(`      <itunes:image href="${xmlEscape(art)}"/>`)
    lines.push(`      <itunes:explicit>${episodeExplicit(audio, show) ? 'true' : 'false'}</itunes:explicit>`)
    lines.push(`      <itunes:episodeType>${audio.episodeType}</itunes:episodeType>`)
    if (audio.season) {
      lines.push(`      <itunes:season>${audio.season}</itunes:season>`)
      lines.push(`      <podcast:season>${audio.season}</podcast:season>`)
    }
    if (audio.number) {
      lines.push(`      <itunes:episode>${audio.number}</itunes:episode>`)
      lines.push(`      <podcast:episode>${audio.number}</podcast:episode>`)
    }
    if (audio.transcript) {
      const lang = audio.transcript.language || show.language
      const base = `${baseUrl}/api/podcast/transcript/${encodeURIComponent(post.id)}`
      lines.push(`      <podcast:transcript url="${xmlEscape(`${base}.vtt`)}" type="text/vtt" language="${xmlEscape(lang)}" rel="captions"/>`)
      lines.push(`      <podcast:transcript url="${xmlEscape(`${base}.srt`)}" type="application/x-subrip" language="${xmlEscape(lang)}" rel="captions"/>`)
      lines.push(`      <podcast:transcript url="${xmlEscape(`${base}.json`)}" type="application/json" language="${xmlEscape(lang)}"/>`)
      lines.push(`      <podcast:transcript url="${xmlEscape(`${base}.html`)}" type="text/html" language="${xmlEscape(lang)}"/>`)
    } else if (audio.transcriptUrl) {
      lines.push(`      <podcast:transcript url="${xmlEscape(audio.transcriptUrl)}" type="${xmlEscape(audio.transcriptType)}"/>`)
    }
    if (audio.chapters.length) {
      lines.push(`      <podcast:chapters url="${xmlEscape(`${baseUrl}/api/podcast/chapters/${encodeURIComponent(post.id)}.json`)}" type="application/json+chapters"/>`)
      // Podlove Simple Chapters: what Spotify reads
      lines.push('      <psc:chapters version="1.2">')
      for (const chapter of audio.chapters) {
        lines.push(`        <psc:chapter start="${pscTime(chapter.start)}" title="${xmlEscape(chapter.title)}"${chapter.url ? ` href="${xmlEscape(chapter.url)}"` : ''}${chapter.image ? ` image="${xmlEscape(chapter.image)}"` : ''}/>`)
      }
      lines.push('      </psc:chapters>')
    } else if (audio.chaptersUrl) {
      lines.push(`      <podcast:chapters url="${xmlEscape(audio.chaptersUrl)}" type="application/json+chapters"/>`)
    }
    for (const guest of audio.guests) {
      lines.push(`      <podcast:person role="${guest.role === 'cohost' ? 'host' : 'guest'}"${guest.url ? ` href="${xmlEscape(guest.url)}"` : ''}>${xmlEscape(guest.name)}</podcast:person>`)
    }
    for (const bite of audio.soundbites) {
      lines.push(`      <podcast:soundbite startTime="${bite.start}" duration="${bite.duration}">${xmlEscape(bite.title)}</podcast:soundbite>`)
    }
    if (audio.kind === 'video') {
      const audioOnly = audioOnlyUrl(audio)
      lines.push(`      <podcast:alternateEnclosure type="${xmlEscape(audioTypeFor(audio.url))}" length="${audio.size || 0}" title="Video" default="true">`)
      lines.push(`        <podcast:source uri="${xmlEscape(audio.url)}"/>`)
      lines.push('      </podcast:alternateEnclosure>')
      if (audioOnly) {
        lines.push(`      <podcast:alternateEnclosure type="audio/mpeg" length="${estimatedSize(audio)}" title="Audio only">`)
        lines.push(`        <podcast:source uri="${xmlEscape(audioOnly)}"/>`)
        lines.push('      </podcast:alternateEnclosure>')
      }
    }
    lines.push('    </item>')
    return lines.join('\n')
  })

  const category = show.subcategory
    ? `    <itunes:category text="${xmlEscape(show.category)}">\n      <itunes:category text="${xmlEscape(show.subcategory)}"/>\n    </itunes:category>`
    : `    <itunes:category text="${xmlEscape(show.category)}"/>`

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:psc="http://podlove.org/simple-chapters">',
    '  <channel>',
    `    <atom:link href="${xmlEscape(feedUrl)}" rel="self" type="application/rss+xml"/>`,
    `    <title>${xmlEscape(title)}</title>`,
    `    <link>${xmlEscape(profileUrl)}</link>`,
    `    <description>${xmlEscape(limitBytes(description, 4000))}</description>`,
    `    <language>${xmlEscape(show.language)}</language>`,
    show.copyright ? `    <copyright>${xmlEscape(show.copyright)}</copyright>` : null,
    `    <lastBuildDate>${rfc822(lastBuild)}</lastBuildDate>`,
    '    <generator>Bublr (bublr.life)</generator>',
    `    <itunes:author>${xmlEscape(author)}</itunes:author>`,
    `    <itunes:summary>${xmlEscape(limitBytes(description, 4000))}</itunes:summary>`,
    `    <itunes:type>${show.type}</itunes:type>`,
    `    <itunes:explicit>${show.explicit ? 'true' : 'false'}</itunes:explicit>`,
    category,
    cover ? `    <itunes:image href="${xmlEscape(cover)}"/>` : null,
    cover ? `    <image>\n      <url>${xmlEscape(cover)}</url>\n      <title>${xmlEscape(title)}</title>\n      <link>${xmlEscape(profileUrl)}</link>\n    </image>` : null,
    owner ? `    <itunes:owner>\n      <itunes:name>${xmlEscape(author)}</itunes:name>\n      <itunes:email>${xmlEscape(owner)}</itunes:email>\n    </itunes:owner>` : null,
    show.newFeedUrl ? `    <itunes:new-feed-url>${xmlEscape(show.newFeedUrl)}</itunes:new-feed-url>` : null,
    show.complete ? '    <itunes:complete>Yes</itunes:complete>' : null,
    `    <podcast:guid>${xmlEscape(guid)}</podcast:guid>`,
    '    <podcast:medium>podcast</podcast:medium>',
    owner ? `    <podcast:locked owner="${xmlEscape(owner)}">${show.locked ? 'yes' : 'no'}</podcast:locked>` : null,
    show.appleVerify ? `    <podcast:txt purpose="applepodcastsverify">${xmlEscape(show.appleVerify)}</podcast:txt>` : null,
    show.funding ? `    <podcast:funding url="${xmlEscape(show.funding.url)}">${xmlEscape(show.funding.label)}</podcast:funding>` : null,
    `    <podcast:person role="host" href="${xmlEscape(profileUrl)}"${cleanHttpsUrl(user?.photo) ? ` img="${xmlEscape(user.photo)}"` : ''}>${xmlEscape(author)}</podcast:person>`,
    items.length ? items.join('\n') : null,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter(line => line !== null)
    .join('\n')
}

// --- reading someone's existing feed (import)

// Everything below scans with indexOf, never with backtracking regexes,
// so a hostile feed can't make the server crawl (it's linear in its size).

function stripCdata(text) {
  const s = String(text || '')
  if (!s.includes('<![CDATA[')) return s
  let out = ''
  let i = 0
  for (;;) {
    const start = s.indexOf('<![CDATA[', i)
    if (start === -1) return out + s.slice(i)
    out += s.slice(i, start)
    const end = s.indexOf(']]>', start + 9)
    if (end === -1) return out + s.slice(start + 9)
    out += s.slice(start + 9, end)
    i = end + 3
  }
}

function decodeEntities(text) {
  return stripCdata(text)
    .replace(/&#x([0-9a-f]{1,6});/gi, (_, hex) => safeChar(parseInt(hex, 16)))
    .replace(/&#(\d{1,7});/g, (_, dec) => safeChar(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
}

function safeChar(code) {
  try {
    return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ''
  } catch (_) {
    return ''
  }
}

function stripTags(html) {
  return decodeEntities(String(html || ''))
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^<>]*>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function isNameEnd(ch) {
  return ch === '>' || ch === '/' || ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r'
}

/** Where `<name` starts (as a whole tag name) at or after `from`, in lowercased xml. */
function findOpen(lower, name, from) {
  const open = `<${name}`
  let i = from
  while ((i = lower.indexOf(open, i)) !== -1) {
    if (isNameEnd(lower[i + open.length])) return i
    i += open.length
  }
  return -1
}

/** The text inside the first <name>…</name>. */
function tag(xml, name) {
  const lower = xml.toLowerCase()
  const lname = name.toLowerCase()
  const start = findOpen(lower, lname, 0)
  if (start === -1) return ''
  const gt = xml.indexOf('>', start)
  if (gt === -1 || xml[gt - 1] === '/') return ''
  const close = lower.indexOf(`</${lname}>`, gt)
  return close === -1 ? '' : xml.slice(gt + 1, close)
}

/** The opening tags of every <name …> (up to `max`). */
function elements(xml, name, max = 50) {
  const lower = xml.toLowerCase()
  const lname = name.toLowerCase()
  const out = []
  let i = 0
  while (out.length < max) {
    const start = findOpen(lower, lname, i)
    if (start === -1) break
    const gt = xml.indexOf('>', start)
    if (gt === -1) break
    out.push(xml.slice(start, gt + 1))
    i = gt + 1
  }
  return out
}

function attrOf(element, attribute) {
  const text = String(element || '').slice(0, 4000)
  const value = new RegExp(`\\s${attribute}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i').exec(text)
  return value ? decodeEntities(value[2] ?? value[3] ?? '') : ''
}

function attr(xml, name, attribute) {
  return attrOf(elements(xml, name, 1)[0], attribute)
}

function https(url) {
  return cleanHttpsUrl(String(url || '').trim().replace(/^http:\/\//i, 'https://'))
}

const TRANSCRIPT_PREFERENCE = ['text/vtt', 'application/x-subrip', 'application/srt', 'application/json', 'text/html', 'text/plain']

/**
 * The show and its episodes from a podcast RSS feed. Tolerant of the usual
 * variations; anything it can't read is skipped. Episodes come back in the
 * shape the importer turns into posts:
 *   { guid, title, notesHtml, link, audio: { …post.audio } }
 */
export function parsePodcastFeed(xml) {
  const text = String(xml || '')
  const lowerText = text.toLowerCase()
  const channelStart = findOpen(lowerText, 'channel', 0)
  const channelEnd = lowerText.lastIndexOf('</channel>')
  if (channelStart === -1 || channelEnd <= channelStart) throw new Error('That address isn’t a podcast feed.')
  const channel = text.slice(text.indexOf('>', channelStart) + 1, channelEnd)
  const lowerChannel = channel.toLowerCase()
  const firstItem = findOpen(lowerChannel, 'item', 0)
  const head = firstItem === -1 ? channel : channel.slice(0, firstItem)

  const episodes = []
  let cursor = 0
  while (episodes.length < MAX_EPISODES) {
    const start = findOpen(lowerChannel, 'item', cursor)
    if (start === -1) break
    const end = lowerChannel.indexOf('</item>', start)
    if (end === -1) break
    const item = channel.slice(channel.indexOf('>', start) + 1, end)
    cursor = end + 7
    const url = https(attr(item, 'enclosure', 'url'))
    if (!url) continue
    const pub = Date.parse(stripTags(tag(item, 'pubDate')))
    const explicitText = stripTags(tag(item, 'itunes:explicit')).toLowerCase()
    const transcripts = elements(item, 'podcast:transcript')
      .map(el => ({ url: https(attrOf(el, 'url')), type: attrOf(el, 'type').toLowerCase() }))
      .filter(t => t.url && TRANSCRIPT_PREFERENCE.includes(t.type))
      .sort((a, b) => TRANSCRIPT_PREFERENCE.indexOf(a.type) - TRANSCRIPT_PREFERENCE.indexOf(b.type))
    const episodeType = stripTags(tag(item, 'itunes:episodeType')).toLowerCase()
    const notesHtml = decodeEntities(tag(item, 'content:encoded')) || decodeEntities(tag(item, 'description')) || decodeEntities(tag(item, 'itunes:summary'))
    episodes.push({
      guid: stripTags(tag(item, 'guid')).slice(0, 300) || url,
      title: stripTags(tag(item, 'itunes:title')) || stripTags(tag(item, 'title')) || 'Untitled episode',
      notesHtml: notesHtml.slice(0, 200000),
      link: https(stripTags(tag(item, 'link'))) || null,
      audio: {
        url,
        type: attr(item, 'enclosure', 'type'),
        size: Number(attr(item, 'enclosure', 'length')) || 0,
        duration: Math.round(parseTimestamp(stripTags(tag(item, 'itunes:duration')))) || 0,
        image: https(attr(item, 'itunes:image', 'href')) || null,
        season: stripTags(tag(item, 'itunes:season')) || stripTags(tag(item, 'podcast:season')) || null,
        number: stripTags(tag(item, 'itunes:episode')) || stripTags(tag(item, 'podcast:episode')) || null,
        episodeType: ['full', 'trailer', 'bonus'].includes(episodeType) ? episodeType : 'full',
        explicit: ['true', 'yes', 'explicit'].includes(explicitText) ? true : ['false', 'no', 'clean'].includes(explicitText) ? false : null,
        date: Number.isFinite(pub) ? pub : 0,
        transcriptUrl: transcripts[0]?.url || null,
        transcriptType: transcripts[0]?.type || null,
        chaptersUrl: https(attr(item, 'podcast:chapters', 'url')) || null,
      },
    })
  }

  // <itunes:category text="Arts"><itunes:category text="Books"/></itunes:category>
  const categoryEls = elements(head, 'itunes:category').map(el => attrOf(el, 'text'))
  const category = categoryEls.find(c => PODCAST_CATEGORIES.includes(c))
  const subcategory = category ? categoryEls.find(c => PODCAST_CATEGORY_TREE[category].includes(c)) : ''
  const explicitText = stripTags(tag(head, 'itunes:explicit')).toLowerCase()
  const ownerEmail = cleanEmail(stripTags(tag(tag(head, 'itunes:owner'), 'itunes:email')) || stripTags(tag(head, 'itunes:email')))
  const guid = stripTags(tag(head, 'podcast:guid'))
  const fundingEl = elements(head, 'podcast:funding')[0]
  const show = normalizePodcast({
    title: stripTags(tag(head, 'title')),
    description: stripTags(tag(head, 'description')) || stripTags(tag(head, 'itunes:summary')),
    author: stripTags(tag(head, 'itunes:author')),
    cover: https(attr(head, 'itunes:image', 'href') || stripTags(tag(tag(head, 'image'), 'url'))),
    category: category || undefined,
    subcategory: subcategory || '',
    explicit: ['true', 'yes', 'explicit'].includes(explicitText),
    language: stripTags(tag(head, 'language')).toLowerCase().slice(0, 8),
    type: stripTags(tag(head, 'itunes:type')).toLowerCase(),
    copyright: stripTags(tag(head, 'copyright')),
    funding: fundingEl ? { url: https(attrOf(fundingEl, 'url')), label: stripTags(tag(head, 'podcast:funding')) } : null,
  })
  return {
    show: { ...podcastShowOnly(show), guid: /^[0-9a-f-]{36}$/i.test(guid) ? guid.toLowerCase() : '' },
    ownerEmail,
    movedTo: https(stripTags(tag(head, 'itunes:new-feed-url'))) || null,
    episodes,
  }
}

function podcastShowOnly(show) {
  const { episodes, ...rest } = show
  return rest
}

/** podcast:locked, whatever its prefix, CDATA or not: { locked, owner } */
export function readLock(xml) {
  const match = /<([A-Za-z][\w.-]*:)?locked\b([^<>]*)>([^<]*(?:<!\[CDATA\[[^\]]*\]\]>)?[^<]*)<\/([A-Za-z][\w.-]*:)?locked>/i.exec(String(xml || '').slice(0, 200000))
  if (!match) return { locked: false, owner: '' }
  const value = match[3].replace(/<!\[CDATA\[|\]\]>/g, '').trim().toLowerCase()
  const owner = /\sowner\s*=\s*["']([^"']{1,200})["']/i.exec(match[2])
  return { locked: value === 'yes', owner: owner ? owner[1] : '' }
}

/** The file extension a feed's enclosure should have, for tests and checks. */
export function enclosureExtension(audio) {
  return extensionOf(feedAudioUrl(audio))
}
