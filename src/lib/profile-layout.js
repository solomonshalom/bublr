/**
 * How a writer's profile is arranged. Stored on the user document as
 * `profileLayout` (written by /dashboard/settings/layout, normalised again on
 * every read, because user documents can be written by anyone):
 *
 *   mode        'linear'   one long page (the original profile)
 *               'tabs'     the intro on top, one section at a time under tabs
 *               'sidebar'  the intro and a menu in a sidebar, sections beside it
 *               'freeflow' a canvas: every part goes wherever they drag it,
 *                          plus drawings, notes and stickers
 *   sidebarTabs sidebar + tabs: the sidebar menu shows one section at a time
 *   canvas      the free-flow canvas (see normalizeCanvas)
 *
 * Canvas coordinates are in a fixed 1000px-wide design space. On screens
 * narrower than that the canvas either stacks its parts in reading order
 * (`phone: 'stack'`) or shrinks as a whole (`phone: 'fit'`).
 */

export const LAYOUT_MODES = ['linear', 'tabs', 'sidebar', 'freeflow']
export const CANVAS_WIDTH = 1000
export const CANVAS_MIN_HEIGHT = 640
export const CANVAS_MAX_HEIGHT = 8000
export const CANVAS_BACKGROUNDS = ['plain', 'dots', 'grid', 'paper']
export const PHONE_MODES = ['stack', 'fit']
export const MAX_STROKES = 300
export const MAX_STROKE_NUMBERS = 1200 // x,y pairs per stroke
export const MAX_TOTAL_STROKE_NUMBERS = 40000
export const MAX_NOTES = 40
export const MAX_STICKERS = 60
export const MAX_GROUPS = 6

// Parts of a profile that can sit on the canvas. Sections only show once they
// have content, same as the other layouts.
export const CANVAS_PARTS = ['intro', 'skills', 'work', 'education', 'writing', 'gallery', 'music', 'podcast', 'shop', 'map', 'guestbook', 'custom']

export const INK_COLORS = ['#171717', '#5b5bd6', '#e5484d', '#30a46c', '#f76808', '#0091ff', '#d6409f', '#ffb224', '#ffffff']
export const NOTE_COLORS = ['#fff3a3', '#ffd6e0', '#cdeffd', '#d3f5d6', '#e9e1ff', '#ffe2c7', '#ffffff']
export const NOTE_KINDS = ['sticky', 'hand', 'plain']

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

function num(value, min, max, fallback) {
  const n = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(n) ? clamp(Math.round(n * 10) / 10, min, max) : fallback
}

function cleanId(value, fallback) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(value) ? value : fallback
}

function cleanText(value, max) {
  return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').slice(0, max) : ''
}

function cleanColor(value, allowed, fallback) {
  if (typeof value !== 'string') return fallback
  const v = value.trim().toLowerCase()
  if (allowed && allowed.map(c => c.toLowerCase()).includes(v)) return v
  return /^#[0-9a-f]{6}$/.test(v) ? v : fallback
}

let counter = 0
export function layoutId(prefix = 'x') {
  counter = (counter + 1) % 1000
  return `${prefix}${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 5)}`
}

function normalizeItem(raw, validIds) {
  if (!raw || typeof raw !== 'object') return null
  const id = typeof raw.id === 'string' ? raw.id : ''
  if (!validIds.has(id)) return null
  return {
    id,
    x: num(raw.x, -200, CANVAS_WIDTH - 40, 40),
    y: num(raw.y, 0, CANVAS_MAX_HEIGHT - 40, 40),
    w: num(raw.w, 160, CANVAS_WIDTH, 440),
    z: num(raw.z, 0, 9999, 1),
    r: num(raw.r, -30, 30, 0),
  }
}

function normalizeGroup(raw) {
  if (!raw || typeof raw !== 'object' || raw.kind !== 'tabs') return null
  const sections = (Array.isArray(raw.sections) ? raw.sections : [])
    .filter(s => typeof s === 'string' && CANVAS_PARTS.includes(s) && s !== 'intro')
  const unique = sections.filter((s, i) => sections.indexOf(s) === i)
  if (unique.length < 1) return null
  return { id: cleanId(raw.id, layoutId('g')), kind: 'tabs', sections: unique.slice(0, 10) }
}

function normalizeStroke(raw) {
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.points)) return null
  const points = []
  for (const value of raw.points.slice(0, MAX_STROKE_NUMBERS)) {
    const n = Number(value)
    if (!Number.isFinite(n)) return null
    points.push(Math.round(clamp(n, -500, CANVAS_MAX_HEIGHT + 500) * 10) / 10)
  }
  if (points.length % 2) points.pop()
  if (points.length < 2) return null
  return {
    id: cleanId(raw.id, layoutId('s')),
    points,
    color: cleanColor(raw.color, null, '#171717'),
    size: num(raw.size, 1, 40, 4),
    // drawn over the cards, or behind them
    front: raw.front === true,
  }
}

function normalizeNote(raw) {
  if (!raw || typeof raw !== 'object') return null
  const text = cleanText(raw.text, 600)
  return {
    id: cleanId(raw.id, layoutId('n')),
    x: num(raw.x, -100, CANVAS_WIDTH - 40, 60),
    y: num(raw.y, 0, CANVAS_MAX_HEIGHT - 40, 60),
    w: num(raw.w, 80, 600, 200),
    r: num(raw.r, -30, 30, 0),
    z: num(raw.z, 0, 9999, 1),
    text,
    color: cleanColor(raw.color, null, NOTE_COLORS[0]),
    kind: NOTE_KINDS.includes(raw.kind) ? raw.kind : 'sticky',
    size: num(raw.size, 12, 72, 20),
  }
}

function isEmojiLike(value) {
  if (typeof value !== 'string') return false
  const s = value.trim()
  // Up to a few grapheme clusters, no letters/digits/markup
  return s.length > 0 && s.length <= 16 && !/[<>&"'`A-Za-z0-9]/.test(s)
}

function normalizeSticker(raw) {
  if (!raw || typeof raw !== 'object' || !isEmojiLike(raw.emoji)) return null
  return {
    id: cleanId(raw.id, layoutId('k')),
    emoji: raw.emoji.trim(),
    x: num(raw.x, -100, CANVAS_WIDTH - 20, 100),
    y: num(raw.y, 0, CANVAS_MAX_HEIGHT - 20, 100),
    size: num(raw.size, 16, 240, 56),
    r: num(raw.r, -180, 180, 0),
    z: num(raw.z, 0, 9999, 1),
  }
}

export function normalizeCanvas(canvas) {
  const raw = canvas && typeof canvas === 'object' ? canvas : {}
  const groups = (Array.isArray(raw.groups) ? raw.groups : []).map(normalizeGroup).filter(Boolean).slice(0, MAX_GROUPS)
  // A section lives in at most one tabs card
  const grouped = new Set()
  for (const group of groups) {
    group.sections = group.sections.filter(s => !grouped.has(s))
    group.sections.forEach(s => grouped.add(s))
  }
  const liveGroups = groups.filter(g => g.sections.length)
  const validIds = new Set([...CANVAS_PARTS, ...liveGroups.map(g => g.id)])
  const seen = new Set()
  const items = (Array.isArray(raw.items) ? raw.items : [])
    .map(item => normalizeItem(item, validIds))
    .filter(item => item && !seen.has(item.id) && !grouped.has(item.id) && seen.add(item.id))

  let total = 0
  const strokes = []
  for (const stroke of (Array.isArray(raw.strokes) ? raw.strokes : []).slice(0, MAX_STROKES)) {
    const clean = normalizeStroke(stroke)
    if (!clean) continue
    if (total + clean.points.length > MAX_TOTAL_STROKE_NUMBERS) break
    total += clean.points.length
    strokes.push(clean)
  }

  return {
    height: num(raw.height, CANVAS_MIN_HEIGHT, CANVAS_MAX_HEIGHT, 900),
    background: CANVAS_BACKGROUNDS.includes(raw.background) ? raw.background : 'dots',
    phone: PHONE_MODES.includes(raw.phone) ? raw.phone : 'stack',
    items,
    groups: liveGroups,
    strokes,
    notes: (Array.isArray(raw.notes) ? raw.notes : []).map(normalizeNote).filter(n => n && n.text.trim()).slice(0, MAX_NOTES),
    stickers: (Array.isArray(raw.stickers) ? raw.stickers : []).map(normalizeSticker).filter(Boolean).slice(0, MAX_STICKERS),
  }
}

export function normalizeLayout(layout) {
  const raw = layout && typeof layout === 'object' ? layout : {}
  return {
    mode: LAYOUT_MODES.includes(raw.mode) ? raw.mode : 'linear',
    sidebarTabs: raw.sidebarTabs === true,
    canvas: normalizeCanvas(raw.canvas),
  }
}

/**
 * A first arrangement for a canvas nobody has touched yet: the intro on the
 * left, sections in two columns. Heights are guesses; the editor measures the
 * real ones as soon as it renders.
 */
export function defaultCanvasItems(sections) {
  const items = [{ id: 'intro', x: 48, y: 56, w: 400, z: 2, r: 0 }]
  const colX = [500, 48]
  const colY = [56, 420]
  const guess = { writing: 420, gallery: 360, music: 380, podcast: 380, shop: 420, map: 420, guestbook: 360, work: 320, education: 300, skills: 180, custom: 220 }
  sections.forEach((section, i) => {
    const col = i % 2 === 0 ? 0 : 1
    items.push({ id: section, x: colX[col], y: colY[col], w: col === 0 ? 452 : 400, z: 1, r: 0 })
    colY[col] += (guess[section] || 320) + 40
  })
  return items
}

/** Reading order for stacked (phone) rendering: top to bottom, then left to right. */
export function stackOrder(entries) {
  return [...entries].sort((a, b) => (Math.abs(a.y - b.y) < 24 ? a.x - b.x : a.y - b.y))
}

/** A smooth SVG path through a flat [x, y, x, y, …] list. */
export function strokePath(points) {
  if (!Array.isArray(points) || points.length < 2) return ''
  const p = points
  if (p.length === 2) return `M${p[0]} ${p[1]}l0.01 0`
  let d = `M${p[0]} ${p[1]}`
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2
    const my = (p[i + 1] + p[i + 3]) / 2
    d += `Q${p[i]} ${p[i + 1]} ${Math.round(mx * 10) / 10} ${Math.round(my * 10) / 10}`
  }
  d += `L${p[p.length - 2]} ${p[p.length - 1]}`
  return d
}

/** Ramer–Douglas–Peucker on a flat point list, so drawings stay small. */
export function simplifyPoints(points, epsilon = 1.2) {
  const n = Math.floor((points || []).length / 2)
  if (n <= 2) return [...(points || [])]
  const keep = new Uint8Array(n)
  keep[0] = keep[n - 1] = 1
  const stack = [[0, n - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()
    const ax = points[a * 2], ay = points[a * 2 + 1]
    const bx = points[b * 2], by = points[b * 2 + 1]
    const dx = bx - ax, dy = by - ay
    const len = Math.hypot(dx, dy)
    let max = 0, index = -1
    for (let i = a + 1; i < b; i++) {
      const px = points[i * 2], py = points[i * 2 + 1]
      // A closed loop (a circle) starts and ends on the same spot: measure from
      // that spot instead of from a line of zero length
      const dist = len < 0.5 ? Math.hypot(px - ax, py - ay) : Math.abs(dy * px - dx * py + bx * ay - by * ax) / len
      if (dist > max) {
        max = dist
        index = i
      }
    }
    if (max > epsilon && index > 0) {
      keep[index] = 1
      stack.push([a, index], [index, b])
    }
  }
  const out = []
  for (let i = 0; i < n; i++) if (keep[i]) out.push(Math.round(points[i * 2] * 10) / 10, Math.round(points[i * 2 + 1] * 10) / 10)
  return out
}
