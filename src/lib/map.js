/**
 * The map on a writer's profile: places they pin anywhere in the world, shown
 * on an OpenStreetMap map drawn with MapLibre GL (the open-source fork of
 * Mapbox GL JS) in the Mapbox look: the same controls, markers, popups,
 * geocoder and a store-locator style list of places.
 *
 * Stored on the user document as
 *   map: {
 *     style: 'auto' | 'streets' | 'outdoors' | 'light' | 'dark',
 *     places: [{ id, name, address, lat, lng, note, color, link, photo, osm }],
 *     view: { lat, lng, zoom, bearing, pitch } | null,   // null fits every place
 *     showList: boolean,    // the list of places beside the map
 *     connect: boolean,     // draw a route through the places, in order
 *   }
 * 'auto' is Streets in the light theme and Dark in the dark theme.
 */

export const MAX_PLACES = 200
export const MAP_STYLES = ['auto', 'streets', 'outdoors', 'light', 'dark']
export const BASE_STYLES = ['streets', 'outdoors', 'light', 'dark']

// #3FB1CE is the default Mapbox GL / MapLibre marker colour.
export const PLACE_COLORS = ['#3FB1CE', '#4264FB', '#E55E5E', '#F79640', '#F7C948', '#3BB273', '#8E6CEF', '#EE4E8B', '#253238']
export const DEFAULT_PLACE_COLOR = PLACE_COLORS[0]

export const STYLE_LABELS = {
  auto: 'Auto',
  streets: 'Streets',
  outdoors: 'Outdoors',
  light: 'Light',
  dark: 'Dark',
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''
}

// Notes keep their line breaks.
function cleanNote(value, max) {
  if (typeof value !== 'string') return ''
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max)
}

function cleanUrl(value) {
  if (typeof value !== 'string' || value.length > 800) return ''
  try {
    return new URL(value.trim()).protocol === 'https:' ? value.trim() : ''
  } catch (_) {
    return ''
  }
}

function cleanId(value, fallback) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(value) ? value : fallback
}

function toNumber(value) {
  const number = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof number === 'number' && Number.isFinite(number) ? number : null
}

const round = (value, digits = 6) => Math.round(value * 10 ** digits) / 10 ** digits

/** Longitude wrapped into [-180, 180). */
export function wrapLng(lng) {
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180
  return wrapped === -180 && lng > 0 ? 180 : wrapped
}

export function cleanColor(value) {
  if (typeof value !== 'string') return DEFAULT_PLACE_COLOR
  const hex = value.trim()
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? hex.toUpperCase() : DEFAULT_PLACE_COLOR
}

/** "N240109189", "W123", "R62422": an OpenStreetMap node, way or relation. */
export function cleanOsmRef(value) {
  return typeof value === 'string' && /^[NWR][0-9]{1,15}$/.test(value) ? value : null
}

export function normalizePlace(raw, index = 0) {
  if (!raw || typeof raw !== 'object') return null
  const lat = toNumber(raw.lat)
  const lng = toNumber(raw.lng)
  if (lat === null || lng === null || lat < -85.06 || lat > 85.06) return null
  const name = cleanText(raw.name, 80)
  const address = cleanText(raw.address, 200)
  return {
    id: cleanId(raw.id, `p${index}${Math.random().toString(36).slice(2, 7)}`),
    name: name || address.split(',')[0] || 'Dropped pin',
    address,
    lat: round(lat),
    lng: round(wrapLng(lng)),
    note: cleanNote(raw.note, 500),
    color: cleanColor(raw.color),
    link: cleanUrl(raw.link) || null,
    photo: cleanUrl(raw.photo) || null,
    osm: cleanOsmRef(raw.osm),
  }
}

export function normalizeView(raw) {
  if (!raw || typeof raw !== 'object') return null
  const lat = toNumber(raw.lat)
  const lng = toNumber(raw.lng)
  const zoom = toNumber(raw.zoom)
  if (lat === null || lng === null || zoom === null) return null
  const bearing = toNumber(raw.bearing) || 0
  const pitch = toNumber(raw.pitch) || 0
  return {
    lat: round(Math.max(-85, Math.min(85, lat))),
    lng: round(wrapLng(lng)),
    zoom: round(Math.max(0, Math.min(20, zoom)), 2),
    bearing: round(((((bearing + 180) % 360) + 360) % 360) - 180, 1),
    pitch: round(Math.max(0, Math.min(70, pitch)), 1),
  }
}

export function normalizeMap(map) {
  const raw = map && typeof map === 'object' ? map : {}
  const seen = new Set()
  const places = (Array.isArray(raw.places) ? raw.places : [])
    .slice(0, MAX_PLACES)
    .map((place, index) => normalizePlace(place, index))
    .filter(place => {
      if (!place || seen.has(place.id)) return false
      seen.add(place.id)
      return true
    })
  return {
    style: MAP_STYLES.includes(raw.style) ? raw.style : 'auto',
    places,
    view: normalizeView(raw.view),
    showList: raw.showList !== false,
    connect: raw.connect === true,
  }
}

export function mapHasContent(map) {
  return normalizeMap(map).places.length > 0
}

/** The base style to draw for a saved style and the page's theme. */
export function resolveBaseStyle(style, isDark) {
  if (BASE_STYLES.includes(style)) return style
  return isDark ? 'dark' : 'streets'
}

/**
 * [[west, south], [east, north]] around the places. A set that spans the
 * antimeridian (say Tokyo and Honolulu) is measured the short way round, so
 * the east edge can be past 180.
 */
export function placesBounds(places) {
  const list = (places || []).filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng))
  if (!list.length) return null
  let south = 90
  let north = -90
  for (const p of list) {
    south = Math.min(south, p.lat)
    north = Math.max(north, p.lat)
  }
  const lngs = list.map(p => p.lng).sort((a, b) => a - b)
  // The widest gap between neighbouring longitudes is the side to leave out.
  let gap = lngs[0] + 360 - lngs[lngs.length - 1]
  let west = lngs[0]
  let east = lngs[lngs.length - 1]
  for (let i = 1; i < lngs.length; i++) {
    const g = lngs[i] - lngs[i - 1]
    if (g > gap) {
      gap = g
      west = lngs[i]
      east = lngs[i - 1] + 360
    }
  }
  return [[west, south], [east, north]]
}

export function osmUrl(place) {
  const ref = cleanOsmRef(place?.osm)
  if (ref) {
    const type = { N: 'node', W: 'way', R: 'relation' }[ref[0]]
    return `https://www.openstreetmap.org/${type}/${ref.slice(1)}`
  }
  return `https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=16/${place.lat}/${place.lng}`
}

export function directionsUrl(place) {
  return `https://www.openstreetmap.org/directions?to=${place.lat}%2C${place.lng}`
}

/** "1.2 km" / "350 m" / "12,400 km" between two places (great circle). */
export function distanceBetween(a, b) {
  const rad = Math.PI / 180
  const dLat = (b.lat - a.lat) * rad
  const dLng = (b.lng - a.lng) * rad
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)))
}

export function formatDistance(meters) {
  if (!Number.isFinite(meters)) return ''
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`
  if (meters < 10000) return `${(meters / 1000).toFixed(1)} km`
  return `${Math.round(meters / 1000).toLocaleString('en-US')} km`
}

/** Points along the great circle from a to b (for the trip line). */
export function greatCirclePoints(a, b, steps = 32) {
  const rad = Math.PI / 180
  const lat1 = a.lat * rad
  const lng1 = a.lng * rad
  const lat2 = b.lat * rad
  const lng2 = b.lng * rad
  const d = 2 * Math.asin(Math.sqrt(Math.sin((lat2 - lat1) / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin((lng2 - lng1) / 2) ** 2))
  if (!d || d < 0.0005) return [[a.lng, a.lat], [b.lng, b.lat]]
  const points = []
  let previous = null
  for (let i = 0; i <= steps; i++) {
    const f = i / steps
    const A = Math.sin((1 - f) * d) / Math.sin(d)
    const B = Math.sin(f * d) / Math.sin(d)
    const x = A * Math.cos(lat1) * Math.cos(lng1) + B * Math.cos(lat2) * Math.cos(lng2)
    const y = A * Math.cos(lat1) * Math.sin(lng1) + B * Math.cos(lat2) * Math.sin(lng2)
    const z = A * Math.sin(lat1) + B * Math.sin(lat2)
    let lng = Math.atan2(y, x) / rad
    const lat = Math.atan2(z, Math.sqrt(x * x + y * y)) / rad
    // Keep the line continuous across the antimeridian.
    if (previous !== null) {
      while (lng - previous > 180) lng -= 360
      while (lng - previous < -180) lng += 360
    }
    previous = lng
    points.push([round(lng, 5), round(lat, 5)])
  }
  return points
}

/** The trip line through the places, in order, as GeoJSON. */
export function tripLine(places) {
  const list = places || []
  if (list.length < 2) return { type: 'FeatureCollection', features: [] }
  const features = []
  for (let i = 1; i < list.length; i++) {
    features.push({
      type: 'Feature',
      properties: { leg: i },
      geometry: { type: 'LineString', coordinates: greatCirclePoints(list[i - 1], list[i]) },
    })
  }
  return { type: 'FeatureCollection', features }
}

// --- Geocoding with Photon (photon.komoot.io), which searches OpenStreetMap
// and, unlike Nominatim's public server, allows search-as-you-type.

export const PHOTON_URL = 'https://photon.komoot.io'
const PHOTON_LANGS = ['en', 'de', 'fr', 'it']

export function photonSearchUrl(query, { lat, lng, zoom, lang, limit = 6 } = {}) {
  const params = new URLSearchParams({ q: String(query || '').slice(0, 200), limit: String(limit) })
  if (Number.isFinite(lat) && Number.isFinite(lng)) {
    params.set('lat', String(round(lat, 4)))
    params.set('lon', String(round(wrapLng(lng), 4)))
    if (Number.isFinite(zoom)) params.set('zoom', String(Math.max(1, Math.min(18, Math.round(zoom)))))
  }
  const short = String(lang || '').slice(0, 2).toLowerCase()
  if (PHOTON_LANGS.includes(short)) params.set('lang', short)
  // No slash before '?': Bublr's /map-search fallback would redirect it.
  return `${PHOTON_URL}/api?${params.toString()}`
}

export function photonReverseUrl(lat, lng, { lang } = {}) {
  const params = new URLSearchParams({ lat: String(round(lat, 6)), lon: String(round(wrapLng(lng), 6)), limit: '1' })
  const short = String(lang || '').slice(0, 2).toLowerCase()
  if (PHOTON_LANGS.includes(short)) params.set('lang', short)
  return `${PHOTON_URL}/reverse?${params.toString()}`
}

const KIND_LABELS = {
  house: 'Address',
  street: 'Street',
  locality: 'Locality',
  district: 'Neighbourhood',
  city: 'City',
  county: 'County',
  state: 'Region',
  country: 'Country',
  other: 'Place',
}

/**
 * A Photon GeoJSON feature as a suggestion, laid out like the Mapbox
 * geocoder: a bold title and the rest of the address below it.
 */
export function fromPhotonFeature(feature) {
  if (!feature || feature.type !== 'Feature' || feature.geometry?.type !== 'Point') return null
  const [lng, lat] = feature.geometry.coordinates || []
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  const p = feature.properties || {}
  const street = [p.street, p.housenumber].filter(Boolean).join(' ')
  const title = cleanText(p.name || street || p.city || p.county || p.state || p.country, 80)
  if (!title) return null
  const cityLine = [p.postcode, p.city && p.city !== title ? p.city : null].filter(Boolean).join(' ')
  const parts = [
    p.name && street && street !== title ? street : null,
    p.district && p.district !== title ? p.district : null,
    cityLine || null,
    p.state && p.state !== title && p.state !== p.city ? p.state : null,
    p.country && p.country !== title ? p.country : null,
  ].filter(Boolean)
  const osmType = { N: 'N', W: 'W', R: 'R', node: 'N', way: 'W', relation: 'R' }[p.osm_type]
  const extent = Array.isArray(p.extent) && p.extent.length === 4 && p.extent.every(Number.isFinite) ? p.extent : null
  return {
    id: `${osmType || 'X'}${p.osm_id || `${round(lat, 5)},${round(lng, 5)}`}`,
    name: title,
    address: cleanText(parts.join(', '), 200),
    lat: round(lat),
    lng: round(lng),
    osm: osmType && p.osm_id ? cleanOsmRef(`${osmType}${p.osm_id}`) : null,
    kind: KIND_LABELS[p.type] || (p.osm_value ? cleanText(String(p.osm_value).replace(/_/g, ' '), 30) : 'Place'),
    // Photon's extent is [west, north, east, south].
    bbox: extent ? [[extent[0], extent[3]], [extent[2], extent[1]]] : null,
  }
}

export function fromPhotonResponse(json) {
  const features = Array.isArray(json?.features) ? json.features : []
  const seen = new Set()
  return features.map(fromPhotonFeature).filter(s => {
    if (!s) return false
    const key = `${s.name}|${s.address}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** "47.37689, 8.54169" or "47.37689 8.54169" typed into the search box. */
export function parseCoordinates(text) {
  const match = String(text || '').trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (!match) return null
  const lat = Number(match[1])
  const lng = Number(match[2])
  if (Math.abs(lat) > 85.06 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

/** Places whose name, address or note match what a visitor typed. */
export function searchPlaces(places, query) {
  const q = String(query || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()
  if (!q) return []
  const fold = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  return (places || [])
    .map(place => {
      const name = fold(place.name)
      const rest = `${fold(place.address)} ${fold(place.note)}`
      const score = name.startsWith(q) ? 0 : name.includes(q) ? 1 : rest.includes(q) ? 2 : -1
      return { place, score }
    })
    .filter(r => r.score >= 0)
    .sort((a, b) => a.score - b.score)
    .map(r => r.place)
}
