/**
 * Bublr's accent face: Instrument Serif italic, next to Inter, for the few
 * words a page wants to lean on (the home page's changing words, onboarding's
 * highlights). The same pairing Substack's headline uses: a sans heading with
 * a light italic serif for the word that changes.
 */
export const ACCENT_FONT = 'Instrument Serif'
export const ACCENT_STACK = `'Instrument Serif', 'Newsreader', Georgia, 'Times New Roman', serif`

/**
 * Google Fonts stylesheet for the italic. Passing `text` asks Google for just
 * those letters (a few kilobytes).
 */
export function accentFontHref(text) {
  const base = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(ACCENT_FONT)}:ital@1&display=swap`
  if (!text) return base
  const chars = Array.from(new Set(Array.from(String(text)))).sort().join('')
  return `${base}&text=${encodeURIComponent(chars)}`
}
