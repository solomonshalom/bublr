/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useState } from 'react'
import { useAuthState } from 'react-firebase-hooks/auth'

import { auth } from '../../lib/firebase'
import DsButton from '../dashboard/ds-button'
import { DsInput } from '../dashboard/ds-input'
import { confirmIdentity, friendlyAuthError, usesPassword } from './admin-client'
import { LockIcon, mutedStyle } from './admin-ui'

/** Shown when the owner's sign-in is older than the console allows. */
export default function ConfirmIt({ title = 'Confirm it’s you', text, onConfirmed, compact = false }) {
  const [user] = useAuthState(auth)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const withPassword = usesPassword(user)

  const go = async event => {
    event?.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await confirmIdentity({ password })
      setPassword('')
      onConfirmed?.()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={go}
      css={css`
        display: flex;
        flex-direction: column;
        align-items: ${compact ? 'stretch' : 'center'};
        text-align: ${compact ? 'left' : 'center'};
        gap: 0.75rem;
        ${compact
          ? `background: var(--accent-bg); border: 1px dashed var(--border-dashed); border-radius: 6px; padding: 0.85rem 0.95rem;`
          : `max-width: 26rem; margin: 3.5rem auto 0 auto; background: var(--accent-bg-strong); border: 1px solid var(--border); border-radius: 10px; padding: 0.4rem;`}
      `}
    >
      <div
        css={css`
          display: flex;
          flex-direction: column;
          align-items: ${compact ? 'flex-start' : 'center'};
          gap: 0.6rem;
          ${compact ? '' : `background: var(--grey-1); border: 1px solid var(--border); border-radius: 7px; padding: 1.75rem 1.5rem 1.5rem; box-shadow: var(--chord-shadow-sm); width: 100%;`}
        `}
      >
        {!compact && (
          <span
            css={css`
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: 2.4rem;
              height: 2.4rem;
              border-radius: 50%;
              border: 1px dashed var(--border-dashed);
              color: var(--grey-3);
            `}
          >
            <LockIcon size={16} />
          </span>
        )}
        <p css={css`font-size: ${compact ? '0.85rem' : '0.95rem'}; font-weight: 500; color: var(--grey-5);`}>{title}</p>
        {text && <p css={mutedStyle}>{text}</p>}
        {withPassword && (
          <DsInput
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="Your password"
            autoComplete="current-password"
            aria-label="Your password"
          />
        )}
        <DsButton type="submit" variant="default" size={compact ? 'sm' : 'default'} disabled={busy || (withPassword && !password)}>
          {busy ? 'Checking…' : withPassword ? 'Confirm' : 'Continue with Google'}
        </DsButton>
        {error && (
          <p role="alert" css={css`font-size: 0.78rem; color: #e5484d;`}>
            {error}
          </p>
        )}
      </div>
    </form>
  )
}
