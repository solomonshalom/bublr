/**
 * Profile section order. Gallery, Music, Podcast, Shop and Map came later
 * than the other sections, so older saved orders don't list them all. A
 * missing one is slotted in after the block section before it in this list
 * (Podcast after Music, Map after Shop), else after Writing, else before the
 * Guest Book. A section only shows once it has content.
 */
export const BLOCK_SECTIONS = ['gallery', 'music', 'podcast', 'shop', 'map']

export const DEFAULT_SECTION_ORDER = ['skills', 'work', 'education', 'writing', 'gallery', 'music', 'podcast', 'shop', 'map', 'guestbook', 'custom']

export function withBlockSections(order) {
  const result = Array.isArray(order) ? order.filter((s, i) => typeof s === 'string' && order.indexOf(s) === i) : []
  BLOCK_SECTIONS.forEach((section, index) => {
    if (result.includes(section)) return
    const before = BLOCK_SECTIONS.slice(0, index).reverse().find(s => result.includes(s))
    if (before) {
      result.splice(result.indexOf(before) + 1, 0, section)
      return
    }
    let at = result.indexOf('writing')
    if (at >= 0) at += 1
    else {
      at = result.indexOf('guestbook')
      if (at < 0) at = result.length
    }
    result.splice(at, 0, section)
  })
  return result
}
