import { THEME_IDS } from './profile-themes'

/**
 * The dashboard's look, a per-device choice (Customize → Layout & Theme).
 * It applies only to Bublr's own app pages (dashboard, onboarding), never to
 * writers' profiles, which have their own theme.
 */
export const PALETTE_KEY = 'bublr-palette'

export function paletteApplies(pathname) {
  return /^\/(dashboard|onboarding)(\/|$)/.test(String(pathname || ''))
}

export function readPalette() {
  try {
    const value = window.localStorage.getItem(PALETTE_KEY)
    return THEME_IDS.includes(value) ? value : 'default'
  } catch (_) {
    return 'default'
  }
}

export function applyPalette(id, pathname) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (id && id !== 'default' && paletteApplies(pathname)) root.setAttribute('data-palette', id)
  else root.removeAttribute('data-palette')
}

export function savePalette(id) {
  try {
    if (!id || id === 'default') window.localStorage.removeItem(PALETTE_KEY)
    else window.localStorage.setItem(PALETTE_KEY, id)
  } catch (_) {
    // private mode: it just won't be remembered
  }
  applyPalette(id, window.location.pathname)
}

/** Inline script for _document: set the attribute before the first paint. */
export const PALETTE_BOOT_SCRIPT = `try{var p=localStorage.getItem('${PALETTE_KEY}');if(p&&/^\\/(dashboard|onboarding)(\\/|$)/.test(location.pathname))document.documentElement.setAttribute('data-palette',p)}catch(e){}`
