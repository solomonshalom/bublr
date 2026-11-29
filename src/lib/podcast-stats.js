/**
 * Download counting for podcast episodes, kept simple and private: no IP
 * addresses or user agents are stored, only per-episode totals, per-day
 * totals and which app it was. A listener counts once per episode per day
 * (roughly what the IAB podcast measurement guidelines ask for), and bots
 * and the tiny probe requests apps make before playing don't count.
 */

// Ordered: the first match wins (Spotify's UA mentions iPhone, Apple's
// CFNetwork shows up in many iOS apps)
const APPS = [
  ['spotify', /spotify/i],
  ['overcast', /overcast/i],
  ['pocketcasts', /pocket ?casts/i],
  ['castro', /castro/i],
  ['podcastaddict', /podcast ?addict/i],
  ['antennapod', /antennapod/i],
  ['castbox', /castbox/i],
  ['podverse', /podverse/i],
  ['fountain', /fountain/i],
  ['amazon', /amazon ?music|audible/i],
  ['iheart', /iheart/i],
  ['youtube', /youtube|com\.google\.android\.apps\.youtube/i],
  ['deezer', /deezer/i],
  ['player-fm', /player ?fm/i],
  ['apple', /applecoremedia|apple ?podcasts|^podcasts\/|\bpodcasts\/[\d.]+|itunes|\batc\/|watchos/i],
  ['web', /mozilla\/|chrome\/|safari\/|firefox\//i],
]

export const APP_LABELS = {
  spotify: 'Spotify',
  overcast: 'Overcast',
  pocketcasts: 'Pocket Casts',
  castro: 'Castro',
  podcastaddict: 'Podcast Addict',
  antennapod: 'AntennaPod',
  castbox: 'Castbox',
  podverse: 'Podverse',
  fountain: 'Fountain',
  amazon: 'Amazon Music',
  iheart: 'iHeartRadio',
  youtube: 'YouTube',
  deezer: 'Deezer',
  'player-fm': 'Player FM',
  apple: 'Apple Podcasts',
  web: 'Web browser',
  other: 'Other apps',
}

const BOTS = /bot\b|bot\/|crawl|spider|slurp|curl\/|wget|python|go-http|java\/|httpclient|libwww|headless|facebookexternalhit|preview|validator|monitor|uptime|feedfetcher|podcastindex|ia_archiver|semrush|ahrefs/i

export function isBot(userAgent) {
  const ua = String(userAgent || '')
  return !ua || BOTS.test(ua)
}

export function appFromUserAgent(userAgent) {
  const ua = String(userAgent || '')
  for (const [key, pattern] of APPS) if (pattern.test(ua)) return key
  return 'other'
}

/**
 * Does this request look like a real listen starting? A GET with no Range,
 * an open range from the start, or a range from the start of at least
 * ~100 KB. Apps probe with bytes=0-1 before playing; that doesn't count.
 */
export function isCountableRequest({ method, range }) {
  if (method !== 'GET') return false
  const value = String(range || '').trim()
  if (!value) return true
  const match = /^bytes=(\d+)-(\d*)$/i.exec(value)
  if (!match) return false
  if (match[1] !== '0') return false
  if (!match[2]) return true
  return Number(match[2]) >= 100000
}

export function dayKey(ms = Date.now()) {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Totals for the dashboard from post.podcastStats. */
export function readStats(stats) {
  const raw = stats && typeof stats === 'object' ? stats : {}
  const num = v => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)
  const days = {}
  for (const [day, value] of Object.entries(raw.days || {})) if (/^\d{4}-\d{2}-\d{2}$/.test(day)) days[day] = num(value)
  const apps = {}
  for (const [app, value] of Object.entries(raw.apps || {})) if (APP_LABELS[app]) apps[app] = num(value)
  return { downloads: num(raw.downloads), days, apps }
}

/** Sum several episodes' stats, and the last `n` days as a series. */
export function combineStats(list, { days = 30, now = Date.now() } = {}) {
  const total = { downloads: 0, days: {}, apps: {} }
  for (const stats of list) {
    const s = readStats(stats)
    total.downloads += s.downloads
    for (const [day, v] of Object.entries(s.days)) total.days[day] = (total.days[day] || 0) + v
    for (const [app, v] of Object.entries(s.apps)) total.apps[app] = (total.apps[app] || 0) + v
  }
  const series = []
  for (let i = days - 1; i >= 0; i--) {
    const key = dayKey(now - i * 86400000)
    series.push({ day: key, downloads: total.days[key] || 0 })
  }
  const apps = Object.entries(total.apps)
    .sort((a, b) => b[1] - a[1])
    .map(([key, downloads]) => ({ key, label: APP_LABELS[key] || key, downloads }))
  return { downloads: total.downloads, series, apps, lastPeriod: series.reduce((sum, d) => sum + d.downloads, 0) }
}
