/**
 * The one handwritten face Bublr uses: the home page's rotating words,
 * onboarding's scribbles, and sticky notes on a Free-flow canvas.
 */
export const HAND_FONT = 'Patrick Hand'
export const HAND_STACK = `'Patrick Hand', 'Marker Felt', 'Comic Sans MS', cursive`

/**
 * Google Fonts stylesheet for the hand font. Passing `text` asks Google for
 * just those letters, which keeps the file to a couple of kilobytes.
 */
export function handFontHref(text) {
  const base = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(HAND_FONT)}&display=swap`
  if (!text) return base
  const chars = Array.from(new Set(Array.from(String(text)))).sort().join('')
  return `${base}&text=${encodeURIComponent(chars)}`
}
