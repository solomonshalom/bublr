/**
 * Podcasts on Bublr, the way Substack does them: every episode is a post
 * with audio. The post is the episode's page, its show notes, the email
 * subscribers get and the item in the podcast feed.
 *
 *   users/<uid>.podcast      the show (written by /dashboard/settings/podcast,
 *                            normalised again whenever it's read, because user
 *                            documents can be written by anyone):
 *     { title, description, author, cover, category, subcategory, explicit,
 *       language, type, copyright, links: { apple, spotify, youtube, overcast,
 *       pocketcasts, amazon }, funding: { url, label } | null, newFeedUrl,
 *       complete, showInWriting }
 *   users/<uid>.podcastEmail the owner email the podcast apps verify with
 *                            (private: toPublicUser drops it)
 *   posts/<id>.audio         the episode (see normalizeAudio)
 *   posts/<id>.podcastStats  download counts, written by the counting redirect
 *
 * The profile's Podcast section gets the episodes as `podcast.episodes`
 * (withPodcastEpisodes), in the shape PodcastBlock reads.
 *
 * Isomorphic: the dashboard, the profile block and the server all use it.
 * The feed and anything that needs Node lives in podcast-feed.js.
 */

import { normalizeDisc } from './disc'
import { toMillis } from './timestamps'

export const MAX_EPISODES = 1000
// Cloudinary's single-request limit; bigger files go up in chunks, and the
// plan's own limit (100 MB on Free) still applies
export const MAX_AUDIO_BYTES = 100 * 1024 * 1024
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024
export const MAX_CHAPTERS = 100
// Transcripts are made in parts this long (see podcast-ai.js)
export const TRANSCRIBE_PART_SECONDS = 600
export const MAX_SOUNDBITES = 10

// Apple Podcasts' categories and subcategories (podcasters.apple.com/support/1691)
export const PODCAST_CATEGORY_TREE = {
  Arts: ['Books', 'Design', 'Fashion & Beauty', 'Food', 'Performing Arts', 'Visual Arts'],
  Business: ['Careers', 'Entrepreneurship', 'Investing', 'Management', 'Marketing', 'Non-Profit'],
  Comedy: ['Comedy Interviews', 'Improv', 'Stand-Up'],
  Education: ['Courses', 'How To', 'Language Learning', 'Self-Improvement'],
  Fiction: ['Comedy Fiction', 'Drama', 'Science Fiction'],
  Government: [],
  History: [],
  'Health & Fitness': ['Alternative Health', 'Fitness', 'Medicine', 'Mental Health', 'Nutrition', 'Sexuality'],
  'Kids & Family': ['Education for Kids', 'Parenting', 'Pets & Animals', 'Stories for Kids'],
  Leisure: ['Animation & Manga', 'Automotive', 'Aviation', 'Crafts', 'Games', 'Hobbies', 'Home & Garden', 'Video Games'],
  Music: ['Music Commentary', 'Music History', 'Music Interviews'],
  News: ['Business News', 'Daily News', 'Entertainment News', 'News Commentary', 'Politics', 'Sports News', 'Tech News'],
  'Religion & Spirituality': ['Buddhism', 'Christianity', 'Hinduism', 'Islam', 'Judaism', 'Religion', 'Spirituality'],
  Science: ['Astronomy', 'Chemistry', 'Earth Sciences', 'Life Sciences', 'Mathematics', 'Natural Sciences', 'Nature', 'Physics', 'Social Sciences'],
  'Society & Culture': ['Documentary', 'Personal Journals', 'Philosophy', 'Places & Travel', 'Relationships'],
  Sports: ['Baseball', 'Basketball', 'Cricket', 'Fantasy Sports', 'Football', 'Golf', 'Hockey', 'Rugby', 'Running', 'Soccer', 'Swimming', 'Tennis', 'Volleyball', 'Wilderness', 'Wrestling'],
  Technology: [],
  'True Crime': [],
  'TV & Film': ['After Shows', 'Film History', 'Film Interviews', 'Film Reviews', 'TV Reviews'],
}
export const PODCAST_CATEGORIES = Object.keys(PODCAST_CATEGORY_TREE)
export const DEFAULT_CATEGORY = 'Society & Culture'

export const EPISODE_TYPES = ['full', 'trailer', 'bonus']

// Where listeners can follow the show, in the order the profile shows them
export const LISTEN_LINKS = [
  { key: 'apple', label: 'Apple Podcasts', host: /(^|\.)podcasts\.apple\.com$/ },
  { key: 'spotify', label: 'Spotify', host: /(^|\.)(open\.)?spotify\.com$/ },
  { key: 'youtube', label: 'YouTube', host: /(^|\.)(youtube\.com|youtu\.be|music\.youtube\.com)$/ },
  { key: 'overcast', label: 'Overcast', host: /(^|\.)overcast\.fm$/ },
  { key: 'pocketcasts', label: 'Pocket Casts', host: /(^|\.)(pca\.st|pocketcasts\.com)$/ },
  { key: 'amazon', label: 'Amazon Music', host: /(^|\.)(music\.amazon\.[a-z.]+|amazon\.[a-z.]+)$/ },
]

/** Links that add the show to a podcast app in one tap, by its feed. */
export function podcastAppLinks(feedUrl) {
  const bare = String(feedUrl || '').replace(/^https?:\/\//, '')
  return [
    { key: 'apple-add', label: 'Apple Podcasts', href: `podcast://${bare}` },
    { key: 'overcast-add', label: 'Overcast', href: `overcast://x-callback-url/add?url=${encodeURIComponent(feedUrl)}` },
    { key: 'pocketcasts-add', label: 'Pocket Casts', href: `pktc://subscribe/${bare}` },
    { key: 'castro-add', label: 'Castro', href: `castros://subscribe/${bare}` },
    { key: 'antennapod-add', label: 'AntennaPod', href: `antennapod-subscribe://${bare}` },
    { key: 'podcastaddict-add', label: 'Podcast Addict', href: `podcastaddict://${bare}` },
  ]
}

const AUDIO_TYPES = {
  mp3: 'audio/mpeg',
  m4a: 'audio/x-m4a',
  aac: 'audio/aac',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  oga: 'audio/ogg',
  opus: 'audio/ogg',
  weba: 'audio/webm',
  webm: 'audio/webm',
  flac: 'audio/flac',
  mp4: 'video/mp4',
  m4v: 'video/x-m4v',
  mov: 'video/quicktime',
}
const VIDEO_EXTENSIONS = new Set(['mp4', 'm4v', 'mov'])
// What Apple Podcasts plays; anything else is converted to MP3 for the feed
const FEED_FRIENDLY = new Set(['mp3', 'm4a', 'aac', 'mp4', 'm4v', 'mov'])

// --- small cleaners

export function cleanText(value, max) {
  return typeof value === 'string'
    ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim().slice(0, max)
    : ''
}

export function cleanHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 1000) return ''
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' ? url.toString() : ''
  } catch (_) {
    return ''
  }
}

export function cleanEmail(value) {
  const text = typeof value === 'string' ? value.trim().slice(0, 200) : ''
  return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(text) ? text : ''
}

function cleanInt(value, { min = 0, max = Number.MAX_SAFE_INTEGER } = {}) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof n !== 'number' || !Number.isFinite(n)) return null
  const rounded = Math.round(n)
  return rounded >= min && rounded <= max ? rounded : null
}

function cleanSeconds(value, max = 24 * 3600) {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > max) return null
  return Math.round(n * 1000) / 1000
}

export function extensionOf(url) {
  const match = /\.([a-z0-9]{2,5})(?:$|[?#])/i.exec(String(url || ''))
  return match ? match[1].toLowerCase() : ''
}

/** MIME type for an audio (or video) URL, from its extension (default MP3). */
export function audioTypeFor(url, given) {
  if (typeof given === 'string' && /^(audio|video)\/[a-z0-9.+-]{1,40}$/i.test(given)) return given.toLowerCase()
  return AUDIO_TYPES[extensionOf(url)] || 'audio/mpeg'
}

// --- Cloudinary: Bublr's uploads can be converted on the fly

const CLOUDINARY_MEDIA = /^https:\/\/res\.cloudinary\.com\/([a-z0-9_-]+)\/video\/upload\/(.+)$/i

/** { cloud, publicId, version, ext } for a Cloudinary video/audio URL, else null. */
export function parseCloudinaryMedia(url) {
  const match = CLOUDINARY_MEDIA.exec(String(url || ''))
  if (!match) return null
  const rest = match[2].split(/[?#]/)[0]
  const parts = rest.split('/')
  // Skip transformations (they contain "_" and commas, like br_128k) up to the version
  let i = 0
  while (i < parts.length - 1 && !/^v\d+$/.test(parts[i]) && /[_,]/.test(parts[i]) && !parts[i].includes('.')) i++
  let version = ''
  if (/^v\d+$/.test(parts[i])) {
    version = parts[i]
    i++
  }
  const path = parts.slice(i).join('/')
  const dot = path.lastIndexOf('.')
  if (!path) return null
  return {
    cloud: match[1],
    version,
    publicId: dot > 0 ? path.slice(0, dot) : path,
    ext: dot > 0 ? path.slice(dot + 1).toLowerCase() : '',
  }
}

/** A Cloudinary delivery URL for the same media with a transformation and format. */
export function cloudinaryMediaUrl(media, { transform = '', ext = 'mp3' } = {}) {
  const segments = [`https://res.cloudinary.com/${media.cloud}/video/upload`]
  if (transform) segments.push(transform)
  if (media.version) segments.push(media.version)
  segments.push(`${media.publicId}.${ext}`)
  return segments.join('/')
}

/**
 * The file podcast apps get. Formats Apple doesn't take (WAV, WebM from the
 * browser recorder, OGG, FLAC) are served as MP3, which Cloudinary converts
 * on first request. Video stays video; the feed adds an audio-only version.
 */
export function feedAudioUrl(audio) {
  if (!audio?.url) return ''
  const ext = extensionOf(audio.url)
  if (FEED_FRIENDLY.has(ext)) return audio.url
  const media = parseCloudinaryMedia(audio.url)
  return media ? cloudinaryMediaUrl(media, { ext: 'mp3' }) : audio.url
}

/** An audio-only MP3 of a video episode (Cloudinary uploads only). */
export function audioOnlyUrl(audio) {
  const media = parseCloudinaryMedia(audio?.url)
  return media ? cloudinaryMediaUrl(media, { ext: 'mp3' }) : ''
}

/** Square cover art at a size Apple accepts (Cloudinary images only). */
export function podcastArtworkUrl(url, size = 3000) {
  const clean = cleanHttpsUrl(url)
  const match = /^https:\/\/res\.cloudinary\.com\/([a-z0-9_-]+)\/image\/upload\/(.+)$/i.exec(clean)
  if (!match) return clean
  const rest = match[2].replace(/^(?:[a-z]{1,3}_[^/]*\/)+/i, '')
  const withoutExt = rest.replace(/\.[a-z0-9]{2,5}$/i, '')
  return `https://res.cloudinary.com/${match[1]}/image/upload/c_fill,g_auto,w_${size},h_${size},q_auto:good/${withoutExt}.jpg`
}

// --- the show

export function normalizeLinks(raw) {
  const links = raw && typeof raw === 'object' ? raw : {}
  const out = {}
  for (const { key } of LISTEN_LINKS) out[key] = cleanHttpsUrl(links[key]) || null
  return out
}

/**
 * The show, cleaned. `episodes` is whatever was attached by
 * withPodcastEpisodes (the profile), cleaned the same way; the stored
 * document has none.
 */
export function normalizePodcast(podcast) {
  const raw = podcast && typeof podcast === 'object' ? podcast : {}
  const seen = new Set()
  const episodes = (Array.isArray(raw.episodes) ? raw.episodes : [])
    .map(normalizeEpisode)
    .filter(episode => {
      if (!episode || seen.has(episode.id)) return false
      seen.add(episode.id)
      return true
    })
    .slice(0, MAX_EPISODES)
    .sort((a, b) => b.publishedAt - a.publishedAt)
  const language = typeof raw.language === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(raw.language) ? raw.language : 'en'
  const category = PODCAST_CATEGORIES.includes(raw.category) ? raw.category : DEFAULT_CATEGORY
  const subcategory = PODCAST_CATEGORY_TREE[category].includes(raw.subcategory) ? raw.subcategory : ''
  const fundingUrl = cleanHttpsUrl(raw.funding?.url)
  return {
    title: cleanText(raw.title, 120),
    description: cleanText(raw.description, 4000),
    author: cleanText(raw.author, 120),
    cover: cleanHttpsUrl(raw.cover) || null,
    category,
    subcategory,
    explicit: raw.explicit === true,
    language,
    type: raw.type === 'serial' ? 'serial' : 'episodic',
    copyright: cleanText(raw.copyright, 200),
    links: normalizeLinks(raw.links),
    funding: fundingUrl ? { url: fundingUrl, label: cleanText(raw.funding?.label, 60) || 'Support the show' } : null,
    newFeedUrl: cleanHttpsUrl(raw.newFeedUrl) || null,
    complete: raw.complete === true,
    showInWriting: raw.showInWriting !== false,
    // Kept from an imported feed, so podcast apps see the same show
    guid: typeof raw.guid === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.guid) ? raw.guid.toLowerCase() : '',
    locked: raw.locked === true,
    // podcast:txt purpose="applepodcastsverify" (Apple asks for it when a show moves)
    appleVerify: typeof raw.appleVerify === 'string' && /^[A-Za-z0-9_-]{4,120}$/.test(raw.appleVerify.trim()) ? raw.appleVerify.trim() : '',
    // Count downloads with OP3 (op3.dev, open and free) as well as Bublr
    op3: raw.op3 === true,
    // Another measurement prefix (Podtrac, Chartable…): https://dts.podtrac.com/redirect.mp3/
    trackingPrefix: cleanTrackingPrefix(raw.trackingPrefix),
    // How the profile shows it: a list, or the CD (lib/disc.js)
    disc: normalizeDisc(raw.disc),
    episodes,
  }
}

/** A measurement prefix: an https URL ending in "/", put in front of the file's address. */
export function cleanTrackingPrefix(value) {
  const url = cleanHttpsUrl(typeof value === 'string' ? value.trim() : '')
  if (!url || url.includes('?') || url.includes('#')) return ''
  return url.endsWith('/') ? url : `${url}/`
}

/** The enclosure address with OP3 and/or another prefix in front. */
export function prefixedEnclosure(url, show, guid) {
  let out = url
  if (show?.trackingPrefix) out = `${show.trackingPrefix}${out.replace(/^https:\/\//, '')}`
  if (show?.op3) out = `https://op3.dev/e${guid ? `,pg=${guid}` : ''}/${out.replace(/^https:\/\//, '')}`
  return out
}

/** The show as the dashboard saves it (no episodes; they're posts). */
export function podcastForSaving(podcast) {
  const { episodes, ...show } = normalizePodcast(podcast)
  return show
}

// --- an episode (post.audio)

export function normalizeChapters(list, duration = 0) {
  const max = duration > 0 ? duration : 24 * 3600
  const seen = new Set()
  return (Array.isArray(list) ? list : [])
    .map(raw => {
      if (!raw || typeof raw !== 'object') return null
      const start = cleanSeconds(raw.start ?? raw.startTime, max)
      const title = cleanText(raw.title, 120)
      if (start === null || !title) return null
      const chapter = { start, title }
      const url = cleanHttpsUrl(raw.url)
      const image = cleanHttpsUrl(raw.image ?? raw.img)
      if (url) chapter.url = url
      if (image) chapter.image = image
      return chapter
    })
    .filter(chapter => {
      if (!chapter) return false
      const key = Math.round(chapter.start)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.start - b.start)
    .slice(0, MAX_CHAPTERS)
}

export function normalizeSoundbites(list, duration = 0) {
  const max = duration > 0 ? duration : 24 * 3600
  return (Array.isArray(list) ? list : [])
    .map(raw => {
      if (!raw || typeof raw !== 'object') return null
      const start = cleanSeconds(raw.start ?? raw.startTime, max)
      const length = cleanSeconds(raw.duration, 120)
      if (start === null || !length || length < 5) return null
      return { start, duration: length, title: cleanText(raw.title, 120) }
    })
    .filter(Boolean)
    .slice(0, MAX_SOUNDBITES)
}

const TRANSCRIPT_SOURCES = ['auto', 'upload', 'edited', 'import', 'narration']
const TRANSCRIPT_TYPES = ['text/vtt', 'application/x-subrip', 'application/srt', 'application/json', 'text/html', 'text/plain']

/**
 * post.audio, cleaned. Returns null when there's no playable https file, so
 * a post is an episode exactly when this returns something.
 *
 *   { url, type, size, duration, kind, image, season, number, episodeType,
 *     explicit (null = the show's), inFeed, guid, date, chapters,
 *     soundbites, transcript: { cues, language, source, updatedAt } | null,
 *     transcriptUrl, transcriptType, chaptersUrl }
 *
 * `transcript.cues` is the compact cue text from podcast-transcript.js.
 */
export function normalizeAudio(raw) {
  if (!raw || typeof raw !== 'object') return null
  const url = cleanHttpsUrl(raw.url)
  if (!url) return null
  const type = audioTypeFor(url, raw.type)
  const duration = cleanInt(raw.duration, { min: 0, max: 24 * 3600 }) || 0
  const transcript =
    raw.transcript && typeof raw.transcript === 'object' && typeof raw.transcript.cues === 'string' && raw.transcript.cues.trim()
      ? {
          cues: raw.transcript.cues.slice(0, 900000),
          language: typeof raw.transcript.language === 'string' && /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/.test(raw.transcript.language) ? raw.transcript.language : '',
          source: TRANSCRIPT_SOURCES.includes(raw.transcript.source) ? raw.transcript.source : 'auto',
          updatedAt: cleanInt(raw.transcript.updatedAt, { min: 0, max: 8.64e15 }) || 0,
        }
      : null
  const transcriptUrl = cleanHttpsUrl(raw.transcriptUrl) || null
  return {
    url,
    type,
    size: cleanInt(raw.size, { min: 0, max: 8 * 1024 * 1024 * 1024 }) || 0,
    duration,
    kind: raw.kind === 'video' || (raw.kind !== 'audio' && (type.startsWith('video/') || VIDEO_EXTENSIONS.has(extensionOf(url)))) ? 'video' : 'audio',
    image: cleanHttpsUrl(raw.image) || null,
    season: cleanInt(raw.season, { min: 1, max: 9999 }),
    number: cleanInt(raw.number, { min: 0, max: 99999 }),
    episodeType: EPISODE_TYPES.includes(raw.episodeType) ? raw.episodeType : 'full',
    explicit: raw.explicit === true ? true : raw.explicit === false ? false : null,
    inFeed: raw.inFeed !== false,
    guid: typeof raw.guid === 'string' ? cleanText(raw.guid, 300) : '',
    date: cleanInt(raw.date, { min: 0, max: 8.64e15 }) || 0,
    chapters: normalizeChapters(raw.chapters, duration),
    soundbites: normalizeSoundbites(raw.soundbites, duration),
    transcript,
    transcriptUrl,
    transcriptType: transcriptUrl && TRANSCRIPT_TYPES.includes(raw.transcriptType) ? raw.transcriptType : transcriptUrl ? 'text/vtt' : null,
    chaptersUrl: cleanHttpsUrl(raw.chaptersUrl) || null,
    guests: normalizeGuests(raw.guests),
    // The server's signature over the file (lib/podcast-trust.js)
    sig: typeof raw.sig === 'string' && /^[A-Za-z0-9_-]{20,100}$/.test(raw.sig) ? raw.sig : '',
  }
}

// Hosts Bublr's download counter may redirect to: its own uploads and the
// podcast hosts imports come from. Anything else is linked to directly, so
// bublr.life never redirects to an arbitrary page.
const TRUSTED_MEDIA_HOSTS = [
  /(^|\.)res\.cloudinary\.com$/,
  /(^|\.)(libsyn|buzzsprout|transistor|captivate|podbean|simplecast|megaphone|anchor|spreaker|acast|art19|omny|omnycontent|redcircle|audioboom|blubrry|podomatic|whooshkaa|fireside|castos|pinecast|soundcloud|sndcdn|podigee|ausha|zencastr|riverside|squarespace|substack|substackcdn|rss|libsynpro|backtracks|pdst|podtrac|chtbl|op3|pscrb|byspotify|spotifycdn|scdn|podcasts|cloudfront|amazonaws|googleusercontent|bunnycdn|b-cdn)\.(com|net|fm|co|io|org|dev|de|ly|audio|it|sh)$/,
]

export function isTrustedMediaUrl(url) {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && !parsed.port && TRUSTED_MEDIA_HOSTS.some(pattern => pattern.test(parsed.hostname))
  } catch (_) {
    return false
  }
}

export function normalizeGuests(list) {
  return (Array.isArray(list) ? list : [])
    .map(raw => {
      if (!raw || typeof raw !== 'object') return null
      const name = cleanText(raw.name, 80)
      if (!name) return null
      return { name, url: cleanHttpsUrl(raw.url) || null, role: raw.role === 'cohost' ? 'cohost' : 'guest' }
    })
    .filter(Boolean)
    .slice(0, 12)
}

/** Is this post a podcast episode (or a narrated post)? */
export function postAudio(post) {
  return post && typeof post === 'object' ? normalizeAudio(post.audio) : null
}

/** When the episode came out: the date it was given, else its first publish. */
export function episodeDate(post, audio = postAudio(post)) {
  return (audio && audio.date) || toMillis(post?.announcedAt) || toMillis(post?.lastEdited) || 0
}

/** The stable identifier podcast apps use to recognise an episode. */
export function episodeGuid(post, audio = postAudio(post)) {
  return (audio && audio.guid) || `bublr-${post?.id || ''}`
}

/** Explicit: the episode's own setting, else the show's. */
export function episodeExplicit(audio, show) {
  return audio && typeof audio.explicit === 'boolean' ? audio.explicit : show?.explicit === true
}

export function plainText(html) {
  return String(html || '')
    .replace(/<(br|\/p|\/li|\/h[1-6]|\/blockquote)[^<>]*>/gi, '\n')
    .replace(/<[^<>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim()
}

/** A URL slug from a title: "Tom & Jerry’s Big Day!" → "tom-jerry-s-big-day" */
export function slugify(text) {
  return (
    plainText(text)
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80)
      .replace(/-+$/, '') || 'episode'
  )
}

/**
 * Feed-counting address of an episode's file (see /api/podcast/e), or the
 * file itself when it's on a host the counter won't redirect to.
 */
export function trackedAudioPath(postId, audio) {
  const file = feedAudioUrl(audio)
  if (!isTrustedMediaUrl(file)) return file
  const ext = extensionOf(file) || 'mp3'
  return `/api/podcast/e/${encodeURIComponent(postId)}/episode.${ext}`
}

/**
 * The profile's Podcast section: the show, with its episodes taken from the
 * writer's published posts that have audio in the feed. `posts` are the
 * loaded post documents (with `id`); anything else is skipped.
 */
export function withPodcastEpisodes(podcast, posts, { now = Date.now() } = {}) {
  const show = podcastForSaving(podcast)
  const episodes = (Array.isArray(posts) ? posts : [])
    .filter(post => post && typeof post === 'object' && post.published === true)
    .map(post => {
      const audio = postAudio(post)
      if (!audio || !audio.inFeed) return null
      const publishedAt = episodeDate(post, audio)
      if (publishedAt > now) return null
      const notes = plainText(post.excerpt) || plainText(post.content)
      return {
        id: String(post.id || ''),
        postId: String(post.id || ''),
        slug: String(post.slug || post.id || ''),
        title: plainText(post.title) || 'Untitled episode',
        description: notes.length > 400 ? `${notes.slice(0, 400).trim()}…` : notes,
        audio: trackedAudioPath(post.id, audio),
        type: audioTypeFor(feedAudioUrl(audio)),
        size: audio.size,
        duration: audio.duration,
        publishedAt,
        image: audio.image,
        season: audio.season,
        number: audio.number,
        episodeType: audio.episodeType,
        kind: audio.kind,
        chapters: audio.chapters.length,
        hasTranscript: Boolean(audio.transcript || audio.transcriptUrl),
      }
    })
    .filter(Boolean)
  return { ...show, episodes }
}

/**
 * An episode as the profile block shows it. Also accepts the episodes
 * withPodcastEpisodes made (whose `audio` is a same-site path).
 */
export function normalizeEpisode(raw) {
  if (!raw || typeof raw !== 'object') return null
  const audio = typeof raw.audio === 'string' && raw.audio.startsWith('/api/podcast/e/') ? raw.audio : cleanHttpsUrl(raw.audio)
  if (!audio) return null
  // A blank title (mid-edit) mustn't drop the episode
  const title = cleanText(raw.title, 200) || 'Untitled episode'
  const slug = typeof raw.slug === 'string' && /^[A-Za-z0-9_-]{1,200}$/.test(raw.slug) ? raw.slug : ''
  return {
    id: typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(raw.id) ? raw.id : makeId(),
    postId: typeof raw.postId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(raw.postId) ? raw.postId : '',
    slug,
    title,
    description: cleanText(raw.description, 4000),
    audio,
    type: audioTypeFor(audio, raw.type),
    size: cleanInt(raw.size, { min: 0, max: 8 * 1024 * 1024 * 1024 }) || 0,
    duration: cleanInt(raw.duration, { min: 0, max: 24 * 3600 }) || 0,
    publishedAt: cleanInt(raw.publishedAt, { min: 0, max: 8.64e15 }) || 0,
    image: cleanHttpsUrl(raw.image) || null,
    season: cleanInt(raw.season, { min: 1, max: 9999 }),
    number: cleanInt(raw.number, { min: 0, max: 99999 }),
    episodeType: EPISODE_TYPES.includes(raw.episodeType) ? raw.episodeType : 'full',
    kind: raw.kind === 'video' ? 'video' : 'audio',
    chapters: cleanInt(raw.chapters, { min: 0, max: MAX_CHAPTERS }) || 0,
    hasTranscript: raw.hasTranscript === true,
  }
}

function makeId() {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
}

/** Episodes visitors can play: published (not dated in the future). */
export function liveEpisodes(podcast, now = Date.now()) {
  return (podcast?.episodes || []).filter(e => e.publishedAt <= now)
}

// --- the show's checklist for Apple and Spotify

/**
 * What still stops the show from being accepted by Apple Podcasts and
 * Spotify, and what would make it better. `coverSize` is { width, height }
 * if the dashboard measured the cover.
 */
export function podcastChecklist({ podcast, email, episodeCount = 0, coverSize = null }) {
  const show = normalizePodcast(podcast)
  const items = []
  const add = (id, ok, label, hint, required = true) => items.push({ id, ok: Boolean(ok), label, hint, required })
  add('title', show.title, 'A show name', 'Apple and Spotify list the show under it.')
  add('description', show.description.length >= 20, 'A description', 'A sentence or two about the show. Apple shows it on the show page.')
  const coverOk = show.cover && (!coverSize || (coverSize.width >= 1400 && coverSize.height >= 1400))
  add(
    'cover',
    coverOk,
    'Square cover art, at least 1400 × 1400',
    coverSize && show.cover ? `Yours is ${coverSize.width} × ${coverSize.height}. Apple needs 1400 to 3000 pixels on each side.` : 'Apple needs 1400 to 3000 pixels on each side. Bublr crops and sizes it for the feed.'
  )
  add('email', cleanEmail(email), 'An owner email', 'Spotify sends a code there to confirm the show is yours. It’s in your public feed.')
  add('episode', episodeCount > 0, 'One published episode', 'Apple won’t accept a feed without one.')
  add('category', show.category, 'A category', 'Pick the closest one.', false)
  add('author', show.author, 'A host name', 'Shown under the show name in podcast apps.', false)
  return { items, ready: items.every(item => item.ok || !item.required) }
}

// --- formatting

export function formatDuration(seconds) {
  const s = Math.max(0, Math.round(Number(seconds) || 0))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const pad = n => String(n).padStart(2, '0')
  return h ? `${h}:${pad(m)}:${pad(sec)}` : `${m}:${pad(sec)}`
}

/** "12 min", "1 hr 5 min" for episode lists. */
export function humanDuration(seconds) {
  const total = Math.round((Number(seconds) || 0) / 60)
  if (!total) return seconds > 0 ? '1 min' : ''
  const h = Math.floor(total / 60)
  const m = total % 60
  if (!h) return `${m} min`
  return m ? `${h} hr ${m} min` : `${h} hr`
}

/** "S2 · E5", "Episode 5", "Trailer", "Bonus" */
export function episodeLabel({ season, number, episodeType } = {}) {
  if (episodeType === 'trailer') return 'Trailer'
  const prefix = episodeType === 'bonus' ? 'Bonus' : ''
  if (season && number) return [prefix, `S${season} · E${number}`].filter(Boolean).join(' · ')
  if (number) return [prefix, `Episode ${number}`].filter(Boolean).join(' · ')
  return prefix
}

/** "1:02:03", "62:03", "3723", "1h2m3s" → seconds (0 if unreadable) */
export function parseTimestamp(value) {
  const text = String(value ?? '').trim()
  if (!text) return 0
  if (/^\d+(\.\d+)?$/.test(text)) return Number(text)
  const hms = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/i.exec(text)
  if (hms && (hms[1] || hms[2] || hms[3])) return (Number(hms[1]) || 0) * 3600 + (Number(hms[2]) || 0) * 60 + (Number(hms[3]) || 0)
  const parts = text.split(':')
  if (parts.length > 3 || parts.some(p => !/^\d+(\.\d+)?$/.test(p))) return 0
  return parts.map(Number).reduce((acc, n) => acc * 60 + n, 0)
}

export const parseItunesDuration = parseTimestamp

/**
 * Chapters written into show notes as timestamp lines ("0:00 Intro",
 * "12:34 – The interview"), the way most podcasters already write them.
 * Needs at least two, starting near the top.
 */
export function chaptersFromText(text) {
  const lines = plainText(text).split('\n')
  const found = []
  for (const line of lines) {
    const match = /^\s*[([]?((?:\d{1,2}:)?\d{1,2}:\d{2})[)\]]?\s*[-–—:|.]?\s*(.{2,120})$/.exec(line)
    if (match) found.push({ start: parseTimestamp(match[1]), title: match[2].trim() })
  }
  const chapters = normalizeChapters(found)
  return chapters.length >= 2 && chapters[0].start <= 60 ? chapters : []
}
