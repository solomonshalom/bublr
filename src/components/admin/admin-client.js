import { useCallback, useEffect, useState } from 'react'
import { authedFetch } from '../../lib/authed-fetch'

/**
 * The admin console's side of /api/admin: requests with the owner's sign-in
 * token, the "confirm it's you" step, and one shared copy of the snapshot so
 * moving between the console's pages doesn't load everything again.
 */

export class AdminRequestError extends Error {
  constructor(message, { status = 0, code = '' } = {}) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const needsConfirm = error => error instanceof AdminRequestError && (error.code === 'ADMIN_LOCKED' || error.code === 'ADMIN_CONFIRM')

/* ------------------------------------------- is the console open? */

// 'unknown' until /api/admin/session answers; 'locked' whenever any request
// says the owner's sign-in is too old (the page then shows the lock screen).
let sessionState = 'unknown'
const sessionListeners = new Set()

export function getSession() {
  return sessionState
}

export function setSession(next) {
  if (next === sessionState) return
  sessionState = next
  sessionListeners.forEach(fn => fn(next))
}

export function useSession() {
  const [state, setState] = useState(sessionState)
  useEffect(() => {
    sessionListeners.add(setState)
    setState(sessionState)
    return () => sessionListeners.delete(setState)
  }, [])
  return state
}

export async function adminRequest(path, { method = 'GET', body } = {}) {
  let response
  try {
    response = await authedFetch(path, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    })
  } catch (_) {
    throw new AdminRequestError('No connection. Try again.')
  }
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (data.code === 'ADMIN_LOCKED') setSession('locked')
    throw new AdminRequestError(data.error || 'Something went wrong.', { status: response.status, code: data.code || '' })
  }
  return data
}

/**
 * Sign in again (Google popup, or the password for email accounts), which
 * moves the token's `auth_time` so the server accepts the console again.
 * Call it straight from a click so the popup isn't blocked.
 */
export async function confirmIdentity({ password } = {}) {
  const { default: firebase, auth } = await import('../../lib/firebase')
  const user = auth.currentUser
  if (!user) throw new AdminRequestError('Sign in first.')
  if (usesPassword(user)) {
    if (!password) throw new AdminRequestError('Enter your password.', { code: 'PASSWORD_NEEDED' })
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email, password))
  } else {
    await user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider())
  }
  await user.getIdToken(true)
}

export function usesPassword(user) {
  const providers = (user?.providerData || []).map(p => p && p.providerId)
  return providers.includes('password') && !providers.includes('google.com')
}

export function friendlyAuthError(error) {
  switch (error?.code) {
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return 'That password isn’t right.'
    case 'auth/user-mismatch':
      return 'That’s a different account.'
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'The sign-in window closed before it finished.'
    case 'auth/popup-blocked':
      return 'The browser blocked the sign-in window. Allow pop-ups for Bublr and try again.'
    case 'auth/too-many-requests':
      return 'Too many attempts. Wait a few minutes.'
    default:
      return error?.message || 'Couldn’t confirm it’s you.'
  }
}

/* ------------------------------------------------- the shared snapshot */

let store = { data: null, loading: false, error: null, loadedAt: 0 }
const listeners = new Set()
let pending = null

function setStore(next) {
  store = { ...store, ...next }
  listeners.forEach(fn => fn(store))
}

export function loadSnapshot({ fresh = false } = {}) {
  if (pending && !fresh) return pending
  setStore({ loading: true, error: null })
  const run = adminRequest(`/api/admin/snapshot${fresh ? '?fresh=1' : ''}`)
    .then(data => {
      setStore({ data, loading: false, error: null, loadedAt: Date.now() })
      return data
    })
    .catch(error => {
      setStore({ loading: false, error })
      throw error
    })
    .finally(() => {
      if (pending === run) pending = null
    })
  pending = run
  return run
}

/** Clear the copy (signing out, or a 404 for someone who isn't the owner). */
export function forgetSnapshot() {
  pending = null
  setStore({ data: null, loading: false, error: null, loadedAt: 0 })
}

/**
 * The snapshot, loaded once and shared. `enabled` waits until the console is
 * unlocked. Data older than a minute is refreshed on the next visit.
 */
export function useSnapshot({ enabled = true } = {}) {
  const [state, setState] = useState(store)

  useEffect(() => {
    listeners.add(setState)
    setState(store)
    return () => listeners.delete(setState)
  }, [])

  useEffect(() => {
    if (!enabled) return
    const stale = !store.data || Date.now() - store.loadedAt > 60 * 1000
    if (stale && !store.loading) loadSnapshot().catch(() => {})
  }, [enabled])

  const refresh = useCallback(() => loadSnapshot({ fresh: true }).catch(() => {}), [])
  return { ...state, refresh }
}

/** Load one thing (a post or writer detail) and reload it on demand. */
export function useAdminResource(path) {
  const [state, setState] = useState({ data: null, loading: Boolean(path), error: null })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!path) {
      setState({ data: null, loading: false, error: null })
      return undefined
    }
    let alive = true
    setState(prev => ({ data: prev.data && prev.path === path ? prev.data : null, loading: true, error: null, path }))
    adminRequest(path)
      .then(data => alive && setState({ data, loading: false, error: null, path }))
      .catch(error => alive && setState({ data: null, loading: false, error, path }))
    return () => {
      alive = false
    }
  }, [path, nonce])

  const reload = useCallback(() => setNonce(n => n + 1), [])
  return { ...state, reload }
}
