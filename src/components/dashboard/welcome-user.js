/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useState } from 'react'
import { useDocumentData } from 'react-firebase-hooks/firestore'

import { firestore } from '../../lib/firebase'

/* Name, link and address stacked on the sidebar's gutter, evenly spaced */
const wrapStyle = css`
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.45rem;
  font-size: 0.825rem;
  color: var(--grey-3);
  line-height: 1.4;
  padding: 0 var(--sb-gutter, 1rem);
`

const nameStyle = css`
  margin: 0;
  color: var(--grey-4);
  font-weight: 500;
  font-size: 0.875rem;
`

const proBadgeStyle = css`
  display: inline-block;
  margin-left: 0.3rem;
  font-size: 0.7rem;
  color: var(--accent-foreground);
`

const linkStyle = css`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  color: var(--accent-foreground);
  text-decoration: none;
  font-size: 0.8rem;

  &:hover {
    text-decoration: underline;
  }
`

const addressRowStyle = css`
  display: flex;
  align-items: center;
  gap: 0.35rem;
  margin-top: 0.1rem;
  flex-wrap: wrap;
`

const addressStyle = css`
  font-size: 0.8rem;
  color: var(--grey-4);
  overflow-wrap: anywhere;
  margin-right: 0.15rem;
`

const smallButton = css`
  font: inherit;
  font-size: 0.72rem;
  font-weight: 500;
  padding: 0.3rem 0.55rem;
  min-height: 1.75rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  background: var(--grey-1);
  color: var(--grey-4);
  cursor: pointer;
  transition: background 150ms ease, border-color 150ms ease;
  &:hover {
    background: var(--accent-soft);
    border-color: var(--accent-border);
    color: var(--accent-foreground);
  }
  &:active {
    transform: translateY(1px);
  }
`

/** The writer's address, always at hand: copy it or share it straight away. */
function AddressRow({ username }) {
  const [note, setNote] = useState(null)
  const url = `https://bublr.life/${username}`
  const flash = text => {
    setNote(text)
    setTimeout(() => setNote(null), 1600)
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url)
      flash('Copied!')
    } catch (_) {
      flash('Select and copy it')
    }
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  return (
    <div css={addressRowStyle}>
      <span css={addressStyle}>bublr.life/{username}</span>
      <button type="button" css={smallButton} onClick={copy} aria-live="polite">
        {note || 'Copy'}
      </button>
      {canShare ? (
        <button
          type="button"
          css={smallButton}
          onClick={() => navigator.share({ title: 'My home on Bublr', url }).catch(() => {})}
        >
          Share
        </button>
      ) : null}
    </div>
  )
}

export default function WelcomeUser({ uid }) {
  const [user] = useDocumentData(
    uid ? firestore.collection('users').doc(uid) : null
  )

  if (!uid) return null

  const fullName = user?.displayName || 'there'
  const firstName = fullName.trim().split(/\s+/)[0]
  const username = user?.name || ''
  const isPro = !!user?.hasCustomDomainAccess

  return (
    <div css={wrapStyle}>
      <p css={nameStyle}>
        Welcome back, {firstName}
        {isPro && <span css={proBadgeStyle} aria-label="Pro">*</span>}
      </p>
      {username && (
        <a
          // ?v skips the profile's short CDN cache so you see your latest edits
          href={`/${username}?v=${Date.now().toString(36)}`}
          css={linkStyle}
          target="_blank"
          rel="noopener noreferrer"
        >
          View your home
          <svg width="11" height="11" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
            <path d="M3.5 3a.5.5 0 0 0 0 1h6.793L3.146 11.146a.5.5 0 1 0 .708.708L11 4.707V11.5a.5.5 0 0 0 1 0v-8a.5.5 0 0 0-.5-.5h-8z" fill="currentColor"/>
          </svg>
        </a>
      )}
      {username && username !== uid ? <AddressRow username={username} /> : null}
    </div>
  )
}
