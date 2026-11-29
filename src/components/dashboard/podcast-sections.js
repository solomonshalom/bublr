/**
 * The podcast page's sections. The page gives each one this id, and the
 * sidebar lists them under Podcast so any part is one click away.
 */

export const PODCAST_PATH = '/dashboard/podcast'

export const PODCAST_SECTIONS = [
  { id: 'show', label: 'Your show' },
  { id: 'episodes', label: 'Episodes' },
  { id: 'listens', label: 'Listens' },
  { id: 'get-listed', label: 'Get listed' },
  { id: 'import', label: 'Import' },
  { id: 'advanced', label: 'Advanced' },
  { id: 'preview', label: 'Preview' },
]

// The sidebar asks the open page to show a section (the page unfolds it if needed and scrolls)
export const PODCAST_SECTION_EVENT = 'bublr:podcast-section'

export function sectionFromHash(hash) {
  const id = String(hash || '').replace(/^#/, '')
  return PODCAST_SECTIONS.some(section => section.id === id) ? id : null
}

/** How far below the window's top a section should land: under the sticky page header, with a little air. */
export function sectionScrollOffset() {
  const header = typeof document !== 'undefined' ? document.querySelector('main header') : null
  return (header ? header.getBoundingClientRect().height : 0) + 20
}
