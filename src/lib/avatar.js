/**
 * Bublr's generated faces: DiceBear's "dylan" style (the faces from the
 * onboarding), on Bublr's soft palette and always in a good mood. Used for
 * every new home's photo and anywhere someone has no photo of their own.
 */

// Soft tints of Bublr's iris accent and the category colours
export const AVATAR_BACKGROUNDS = ['e9e1ff', 'd9ddff', 'ffd6e0', 'cdeffd', 'd3f5d6', 'fff3a3', 'ffe2c7']
const MOODS = ['happy', 'superHappy', 'hopeful']

// FNV-1a, so the same email always gets the same face without the email
// itself ever being sent to DiceBear in the image address
function hashSeed(value) {
  let h = 0x811c9dc5
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return `h${h.toString(36)}`
}

export function avatarUrl(seed) {
  const raw = String(seed || 'bublr').slice(0, 200)
  const params = new URLSearchParams({
    seed: raw.includes('@') ? hashSeed(raw.toLowerCase()) : raw.slice(0, 80),
    backgroundColor: AVATAR_BACKGROUNDS.join(','),
    mood: MOODS.join(','),
  })
  return `https://api.dicebear.com/9.x/dylan/svg?${params.toString()}`
}

/** A handful of different faces to choose from, stable for the same base. */
export function avatarChoices(base, count = 8, round = 0) {
  const clean = String(base || 'bublr').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 24) || 'bublr'
  return Array.from({ length: count }, (_, i) => avatarUrl(`${clean}-${round}-${i}`))
}

export function isGeneratedAvatar(url) {
  return typeof url === 'string' && url.startsWith('https://api.dicebear.com/')
}
