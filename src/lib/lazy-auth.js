import { useEffect, useState } from 'react'

/**
 * Who's signed in, without putting Firebase (about 150 kB) on the page's
 * critical path: it loads once the page is idle. A small hint remembers
 * whether this browser was signed in, so the home page can show the right
 * buttons straight away instead of a spinner for everyone.
 */
const HINT = 'bublr-signed-in'

export function readSignedInHint() {
  try {
    return window.localStorage.getItem(HINT) === '1'
  } catch (_) {
    return false
  }
}

function writeHint(on) {
  try {
    if (on) window.localStorage.setItem(HINT, '1')
    else window.localStorage.removeItem(HINT)
  } catch (_) {
    // private mode
  }
}

/**
 * `onlyIfSignedInBefore`: don't load Firebase at all unless this browser has
 * been signed in to Bublr (profiles: strangers never need it).
 */
export function useLazyAuth({ onlyIfSignedInBefore = false } = {}) {
  const [state, setState] = useState({ user: null, loading: true, auth: null })
  useEffect(() => {
    if (onlyIfSignedInBefore && !readSignedInHint()) {
      setState({ user: null, loading: false, auth: null })
      return undefined
    }
    let alive = true
    let unsubscribe = null
    const load = () =>
      import('./firebase').then(mod => {
        if (!alive) return
        unsubscribe = mod.auth.onAuthStateChanged(user => {
          writeHint(Boolean(user))
          setState({ user, loading: false, auth: mod.auth })
        })
      })
    const idle = window.requestIdleCallback || (cb => setTimeout(cb, 200))
    const handle = idle(load)
    return () => {
      alive = false
      if (window.cancelIdleCallback && typeof handle === 'number') window.cancelIdleCallback(handle)
      unsubscribe?.()
    }
  }, [onlyIfSignedInBefore])
  return state
}
