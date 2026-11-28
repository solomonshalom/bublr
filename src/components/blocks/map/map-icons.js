/**
 * Icons the basemap asks for by name (lib/map-style.js), drawn on a canvas
 * when MapLibre first needs them, so no sprite sheet is downloaded:
 *
 *   poi-<base>-<group>   a category glyph in a coloured circle (Mapbox Standard)
 *   place-dot-<base>     the dot beside a city name at low zoom
 *   peak-<base>          a small triangle for mountain peaks
 *   road-shield-<base>   a stretchable rounded box behind motorway numbers
 */
import { PALETTES, poiIconColor } from '../../../lib/map-style'

const RATIO = 2

// 24-unit glyphs, stroked (same grid and stroke weight as Lucide icons).
const GLYPHS = {
  food: ['M7 3v8', 'M4.5 3v4.5a2.5 2.5 0 0 0 5 0V3', 'M7 11v10', 'M17 3c-1.7 1-2.5 3.2-2.5 6v4h2.5', 'M17 3v18'],
  cafe: ['M5 8h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z', 'M16 10h1.5a2.5 2.5 0 0 1 0 5H16', 'M8.5 3v2', 'M12.5 3v2'],
  shop: ['M6 8h12l-1 12H7z', 'M9 11V7a3 3 0 0 1 6 0v4'],
  lodging: ['M3 5v14', 'M3 14h18', 'M21 19v-6a3 3 0 0 0-3-3h-8v4', 'M6.5 10.5h.01'],
  park: ['M12 3l6 9h-3l4 6H5l4-6H6z', 'M12 18v3'],
  culture: ['M3 21h18', 'M5.5 18v-7', 'M9.8 18v-7', 'M14.2 18v-7', 'M18.5 18v-7', 'M3 8l9-5 9 5z'],
  transit: ['M6.5 4h11a2.5 2.5 0 0 1 2.5 2.5V16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6.5A2.5 2.5 0 0 1 6.5 4z', 'M4 11h16', 'M7.5 18v2.5', 'M16.5 18v2.5', 'M8 14.5h.01', 'M16 14.5h.01'],
  health: ['M12 5v14', 'M5 12h14'],
  education: ['M3 5h6a3 3 0 0 1 3 3v12a2.5 2.5 0 0 0-2.5-2.5H3z', 'M21 5h-6a3 3 0 0 0-3 3v12a2.5 2.5 0 0 1 2.5-2.5H21z'],
  service: ['M12 11v6', 'M12 7.5h.01'],
}

function canvas(width, height) {
  const el = document.createElement('canvas')
  el.width = width * RATIO
  el.height = height * RATIO
  const ctx = el.getContext('2d')
  ctx.scale(RATIO, RATIO)
  return { el, ctx, width: el.width, height: el.height }
}

function drawPoi(base, group) {
  const size = 19
  const { ctx, width, height } = canvas(size, size)
  const c = size / 2
  ctx.beginPath()
  ctx.arc(c, c, 8.6, 0, Math.PI * 2)
  ctx.fillStyle = base === 'dark' ? 'rgba(9,13,22,0.75)' : 'rgba(255,255,255,0.95)'
  ctx.fill()
  ctx.beginPath()
  ctx.arc(c, c, 7.6, 0, Math.PI * 2)
  ctx.fillStyle = poiIconColor(base, group)
  ctx.fill()

  const glyph = GLYPHS[group] || GLYPHS.service
  const box = group === 'health' ? 9 : 10
  ctx.save()
  ctx.translate(c - box / 2, c - box / 2)
  ctx.scale(box / 24, box / 24)
  ctx.strokeStyle = base === 'dark' ? '#F2F4F8' : '#ffffff'
  ctx.lineWidth = group === 'health' ? 4 : 2.6
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const d of glyph) {
    try {
      ctx.stroke(new Path2D(d))
    } catch (_) {
      // Path2D with SVG strings is everywhere MapLibre runs; skip if not.
    }
  }
  ctx.restore()
  return { data: ctx.getImageData(0, 0, width, height), options: { pixelRatio: RATIO } }
}

function drawPlaceDot(base) {
  const size = 9
  const { ctx, width, height } = canvas(size, size)
  const p = PALETTES[base] || PALETTES.streets
  ctx.beginPath()
  ctx.arc(size / 2, size / 2, 3.4, 0, Math.PI * 2)
  ctx.fillStyle = p.cityText
  ctx.fill()
  ctx.lineWidth = 1.4
  ctx.strokeStyle = p.halo
  ctx.stroke()
  return { data: ctx.getImageData(0, 0, width, height), options: { pixelRatio: RATIO } }
}

function drawPeak(base) {
  const w = 11
  const h = 9
  const { ctx, width, height } = canvas(w, h)
  const p = PALETTES[base] || PALETTES.streets
  ctx.beginPath()
  ctx.moveTo(w / 2, 1)
  ctx.lineTo(w - 1, h - 1)
  ctx.lineTo(1, h - 1)
  ctx.closePath()
  ctx.fillStyle = p.peak
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = p.halo
  ctx.stroke()
  return { data: ctx.getImageData(0, 0, width, height), options: { pixelRatio: RATIO } }
}

function drawShield(base) {
  const w = 20
  const h = 16
  const { ctx, width, height } = canvas(w, h)
  const dark = base === 'dark'
  const r = 3
  ctx.beginPath()
  ctx.moveTo(1 + r, 1)
  ctx.arcTo(w - 1, 1, w - 1, h - 1, r)
  ctx.arcTo(w - 1, h - 1, 1, h - 1, r)
  ctx.arcTo(1, h - 1, 1, 1, r)
  ctx.arcTo(1, 1, w - 1, 1, r)
  ctx.closePath()
  ctx.fillStyle = dark ? '#2E3748' : '#ffffff'
  ctx.fill()
  ctx.lineWidth = 1
  ctx.strokeStyle = dark ? '#46516A' : '#c9c3b8'
  ctx.stroke()
  // Stretch through the middle only, so the corners stay round.
  return {
    data: ctx.getImageData(0, 0, width, height),
    options: {
      pixelRatio: RATIO,
      stretchX: [[6 * RATIO, 14 * RATIO]],
      stretchY: [[6 * RATIO, 10 * RATIO]],
      content: [4 * RATIO, 3 * RATIO, 16 * RATIO, 13 * RATIO],
    },
  }
}

export function drawMapIcon(id) {
  if (typeof document === 'undefined') return null
  let match = /^poi-(streets|outdoors|light|dark)-([a-z]+)$/.exec(id)
  if (match) return drawPoi(match[1], match[2])
  match = /^(place-dot|peak|road-shield)-(streets|outdoors|light|dark)$/.exec(id)
  if (!match) return null
  if (match[1] === 'place-dot') return drawPlaceDot(match[2])
  if (match[1] === 'peak') return drawPeak(match[2])
  return drawShield(match[2])
}

/** Listener for MapLibre's `styleimagemissing`. */
export function addMissingIcon(map, id) {
  if (!id || map.hasImage(id)) return
  try {
    const icon = drawMapIcon(id)
    if (icon) map.addImage(id, icon.data, icon.options)
  } catch (error) {
    console.warn('Map icon failed:', id, error)
  }
}
