/**
 * The CD style for the Podcast and Music sections: instead of (well, above)
 * the plain list, a disc you spin. Ported from JABP (github.com/solomonshalom/JABP,
 * the owner's own player): the disc turns while it plays, drag it round to
 * scrub, hold it to stop it, tap to play or pause, double-tap for another disc.
 *
 * Stored with the section's other settings as `disc`:
 *   { style: 'list' | 'cd', cover: 'art' | 'silver' | 'custom', image, controls }
 *   - art:    the episode's or song's own artwork, printed on the disc
 *   - silver: a plain silver CD (JABP's, public/images/disc/cd-silver.webp)
 *   - custom: an image the writer uploaded (image)
 *   controls: show play/skip buttons under the disc (off: the disc is the control)
 */

export const DISC_STYLES = ['list', 'cd']
export const DISC_COVERS = ['art', 'silver', 'custom']
export const SILVER_DISC = '/images/disc/cd-silver.webp'

function cleanHttpsUrl(value) {
  if (typeof value !== 'string' || value.length > 1000) return ''
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' ? url.toString() : ''
  } catch (_) {
    return ''
  }
}

export function normalizeDisc(raw) {
  const disc = raw && typeof raw === 'object' ? raw : {}
  const image = cleanHttpsUrl(disc.image) || null
  let cover = DISC_COVERS.includes(disc.cover) ? disc.cover : 'art'
  if (cover === 'custom' && !image) cover = 'art'
  return {
    style: DISC_STYLES.includes(disc.style) ? disc.style : 'list',
    cover,
    image,
    controls: disc.controls === true,
  }
}

/**
 * The covers a visitor can cycle through with a double tap, starting with
 * the writer's choice: their upload (if any), the track's art (if it has
 * any), the silver disc.
 */
export function discCovers(disc, art) {
  const order = []
  const push = value => {
    if (value && !order.includes(value)) order.push(value)
  }
  const custom = disc.cover === 'custom' && disc.image ? `custom:${disc.image}` : null
  const printed = art ? 'art' : null
  if (disc.cover === 'custom') push(custom)
  if (disc.cover === 'art') push(printed)
  push('silver')
  push(custom)
  push(printed)
  return order.length ? order : ['silver']
}
