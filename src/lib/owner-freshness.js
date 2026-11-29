import { useEffect, useRef } from 'react'

import { normalizeLayout } from './profile-layout'
import { normalizeThemeId } from './profile-themes'

/**
 * What a writer has most likely just changed and come to look at: the theme,
 * the layout, their name, bio and photo. The same for the saved user
 * document and the profile's props (toPublicUser normalizes theme and
 * layout, and passes the rest through).
 */
export function profileLook(user) {
  if (!user || typeof user !== 'object') return ''
  return JSON.stringify([
    normalizeThemeId(user.profileTheme),
    normalizeLayout(user.profileLayout),
    user.displayName || '',
    user.about || '',
    user.photo || '',
  ])
}

/**
 * Profiles come from Vercel's CDN, which can hand out the copy from before a
 * writer's last change (after a quiet spell, the first visit gets the old
 * copy while a new one is made). When the writer is the one looking, compare
 * this copy with their saved profile; if it's behind, drop the cached copies
 * (for every visitor) and load the page past the cache with ?v=.
 *
 * ?v= (this reload, and the dashboard's "View your home" links) has done its
 * job once the page is here, so it's taken out of the address bar.
 */
export function useFreshForOwner({ user, currentUser, enabled = true }) {
  // A page that arrived past the cache is fresh; never reload it again.
  // Read on the first render in the browser, before ?v= is tidied away.
  const arrivedFresh = useRef(null)
  if (arrivedFresh.current === null && typeof window !== 'undefined') {
    arrivedFresh.current = new URLSearchParams(window.location.search).has('v')
  }

  useEffect(() => {
    if (!enabled || typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('v')) return
    url.searchParams.delete('v')
    const as = `${url.pathname}${url.search}${url.hash}`
    // Keep Next's own history entry, with the tidy address
    window.history.replaceState({ ...(window.history.state || {}), as }, '', as)
  }, [enabled])

  const ownerId = currentUser?.uid || null
  useEffect(() => {
    if (!enabled || !ownerId || !user || ownerId !== user.id || arrivedFresh.current) return undefined
    let alive = true
    ;(async () => {
      try {
        const { firestore } = await import('./firebase')
        const snapshot = await firestore.collection('users').doc(user.id).get()
        if (!alive || !snapshot.exists || profileLook(snapshot.data()) === profileLook(user)) return
        const { authedFetch } = await import('./authed-fetch')
        await authedFetch('/api/profile/refresh', { method: 'POST' }).catch(() => null)
        if (!alive) return
        const url = new URL(window.location.href)
        url.searchParams.set('v', Date.now().toString(36))
        window.location.replace(url.toString())
      } catch (error) {
        console.warn('Couldn’t check for a newer copy of your profile:', error)
      }
    })()
    return () => {
      alive = false
    }
  }, [enabled, ownerId, user])
}
