/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import dynamic from 'next/dynamic'
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { useAuthState } from 'react-firebase-hooks/auth'

import { auth } from '../../lib/firebase'
import { isOwnerUid } from '../../lib/admin/access'
import DashboardLayout, { useSidebar } from '../dashboard/dashboard-layout'
import PageHeader from '../dashboard/page-header'
import DsButton from '../dashboard/ds-button'
import { adminRequest, needsConfirm, forgetSnapshot, useSession, setSession } from './admin-client'
import { wideBodyStyle, emptyStateStyle } from './admin-ui'
import ConfirmIt from './confirm-it'
import { useAdminNav } from './admin-nav'

export { useAdminNav }

const PostPanel = dynamic(() => import('./post-panel'), { ssr: false })
const WriterPanel = dynamic(() => import('./writer-panel'), { ssr: false })

/**
 * The frame of every admin page: the dashboard (sidebar, palette, header),
 * the owner check, the "confirm it's you" lock, and the post / writer side
 * panels (opened with ?post=<id> or ?writer=<uid>, so they're linkable and
 * Back closes them).
 *
 * The owner check here only decides what to draw. The data comes from
 * /api/admin, which checks the sign-in token itself (lib/admin/guard.js).
 */

function NotFound() {
  return (
    <div css={emptyStateStyle}>
      <p>There’s nothing here.</p>
      <p css={css`margin-top: 0.75rem;`}>
        <Link href="/dashboard">
          <a css={css`color: var(--accent-foreground); text-decoration: none; &:hover { text-decoration: underline; }`}>Back to your posts</a>
        </Link>
      </p>
    </div>
  )
}

function Panels() {
  const router = useRouter()
  const { closePanel } = useAdminNav()
  const postId = typeof router.query.post === 'string' ? router.query.post : ''
  const writerId = typeof router.query.writer === 'string' ? router.query.writer : ''
  if (postId) return <PostPanel key={`p-${postId}`} id={postId} onClose={closePanel} />
  if (writerId) return <WriterPanel key={`w-${writerId}`} id={writerId} onClose={closePanel} />
  return null
}

export function AdminPage({ title, actions, children }) {
  const { toggle } = useSidebar()
  const [user, signingIn] = useAuthState(auth)
  // The server renders the loading state; decide what to show only once mounted
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const authLoading = signingIn || !mounted
  const owner = mounted && isOwnerUid(user?.uid)
  const session = useSession()
  const [problem, setProblem] = useState(null) // null | 'denied' | 'error'
  const [nonce, setNonce] = useState(0)

  // Ask the server once; other admin pages reuse the answer until a request comes back locked
  useEffect(() => {
    if (!user || !owner || session !== 'unknown') return undefined
    let alive = true
    setProblem(null)
    adminRequest('/api/admin/session')
      .then(() => alive && setSession('open'))
      .catch(error => {
        if (!alive) return
        if (needsConfirm(error)) setSession('locked')
        else if (error.status === 404) {
          forgetSnapshot()
          setProblem('denied')
        } else setProblem('error')
      })
    return () => {
      alive = false
    }
  }, [user, owner, session, nonce])

  // Signing out forgets what was loaded
  useEffect(() => {
    if (!authLoading && !user) {
      setSession('unknown')
      forgetSnapshot()
    }
  }, [authLoading, user])

  let body
  if (!owner && !authLoading) {
    body = <NotFound />
  } else if (problem === 'denied') {
    body = <NotFound />
  } else if (problem === 'error') {
    body = (
      <div css={emptyStateStyle}>
        <p>Couldn’t reach the console.</p>
        <DsButton variant="outline" size="sm" css={css`margin-top: 1rem;`} onClick={() => setNonce(n => n + 1)}>
          Try again
        </DsButton>
      </div>
    )
  } else if (authLoading || session === 'unknown') {
    body = <div css={css`min-height: 40vh;`} aria-busy="true" />
  } else if (session === 'locked') {
    body = (
      <ConfirmIt
        text="The admin console needs a sign-in from the last 12 hours. Sign in again to open it."
        onConfirmed={() => setSession('unknown')}
      />
    )
  } else {
    body = (
      <>
        {children}
        <Panels />
      </>
    )
  }

  const open = owner && session === 'open' && !problem
  return (
    <>
      <PageHeader title={owner || authLoading ? title : 'Not found'} onToggleSidebar={toggle} actions={open ? actions : null} />
      <div css={wideBodyStyle}>{body}</div>
    </>
  )
}

/** Whether the console is open (pages wait for it before loading data). */
export function useAdminOpen() {
  const [user] = useAuthState(auth)
  const session = useSession()
  return isOwnerUid(user?.uid) && session === 'open'
}

export function withAdminLayout(Page, title) {
  Page.getLayout = function AdminLayout(page) {
    return <DashboardLayout pageTitle={`${title} · Admin`}>{page}</DashboardLayout>
  }
  return Page
}
