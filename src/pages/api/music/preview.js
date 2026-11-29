import { clientIp, isRateLimited } from '../../../lib/rate-limit'

/**
 * Apple's 30-second preview of a pick, for the Music section's CD style.
 * Picks saved before previews were stored only have their Apple Music link;
 * this looks the song up once (iTunes lookup API) and caches the answer.
 * For an album it's the first song's preview.
 *
 * GET ?apple=<music.apple.com url> → { previewUrl }
 */

const cache = new Map()
const TTL = 24 * 60 * 60 * 1000
const MAX_CACHED = 2000

/** The iTunes ID in an Apple Music link: ?i=<song> or the album's /<id>. */
export function appleIdFromUrl(value) {
  let url
  try {
    url = new URL(String(value || ''))
  } catch (_) {
    return null
  }
  if (url.protocol !== 'https:' || !['music.apple.com', 'itunes.apple.com'].includes(url.hostname)) return null
  const song = url.searchParams.get('i')
  if (song && /^\d{3,15}$/.test(song)) return song
  const last = url.pathname.split('/').filter(Boolean).pop() || ''
  const match = /^(?:id)?(\d{3,15})$/.exec(last)
  return match ? match[1] : null
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const id = appleIdFromUrl(req.query.apple)
  if (!id) return res.status(400).json({ previewUrl: null })

  const hit = cache.get(id)
  if (hit && hit.expiresAt > Date.now()) {
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800')
    return res.status(200).json({ previewUrl: hit.previewUrl })
  }

  if (isRateLimited(`music-preview:${clientIp(req)}`, { max: 60, windowMs: 60 * 1000 })) {
    return res.status(429).json({ previewUrl: null })
  }

  try {
    const params = new URLSearchParams({ id, entity: 'song', limit: '1' })
    const response = await fetch(`https://itunes.apple.com/lookup?${params}`, { headers: { Accept: 'application/json' } })
    if (!response.ok) return res.status(502).json({ previewUrl: null })
    const data = await response.json()
    const song = (data.results || []).find(r => r.wrapperType === 'track' && typeof r.previewUrl === 'string' && r.previewUrl.startsWith('https://'))
    const previewUrl = song ? song.previewUrl : null
    if (cache.size >= MAX_CACHED) cache.delete(cache.keys().next().value)
    cache.set(id, { previewUrl, expiresAt: Date.now() + TTL })
    res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800')
    return res.status(200).json({ previewUrl })
  } catch (error) {
    console.error('Music preview lookup failed:', error.message)
    return res.status(502).json({ previewUrl: null })
  }
}
