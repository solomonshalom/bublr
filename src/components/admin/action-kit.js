/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useCallback, useRef, useState } from 'react'

import DsButton from '../dashboard/ds-button'
import { DsTextarea } from '../dashboard/ds-input'
import ConfirmIt from './confirm-it'
import { mutedStyle } from './admin-ui'

/**
 * Running an admin action from a button: busy state, the result line, errors,
 * and the "confirm it's you" step when the server wants a fresh sign-in
 * (deleting), after which the same action runs again.
 */
export function useAdminAction() {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [confirming, setConfirming] = useState(null)
  const busyRef = useRef(false)

  const run = useCallback(async (name, request, { done } = {}) => {
    if (busyRef.current) return null
    busyRef.current = true
    setBusy(name)
    setError('')
    setMessage('')
    try {
      const result = await request()
      const text = done ? done(result) : ''
      if (text) setMessage(text)
      return result
    } catch (err) {
      if (err?.code === 'ADMIN_CONFIRM') setConfirming({ name, request, done })
      else setError(err?.message || 'Something went wrong.')
      return null
    } finally {
      busyRef.current = false
      setBusy(null)
    }
  }, [])

  const retry = useCallback(() => {
    const pending = confirming
    setConfirming(null)
    if (pending) run(pending.name, pending.request, { done: pending.done })
  }, [confirming, run])

  return { busy, error, message, confirming, run, retry, cancel: () => setConfirming(null), clear: () => { setError(''); setMessage('') } }
}

/** What the last action said: done, failed, or "sign in again to do this". */
export function ActionFeedback({ action }) {
  if (action.confirming) {
    return (
      <div css={css`margin-top: 0.75rem;`}>
        <ConfirmIt
          compact
          title="Sign in again to do this"
          text="Things that can’t be undone need a sign-in from the last 10 minutes."
          onConfirmed={action.retry}
        />
        <button
          type="button"
          onClick={action.cancel}
          css={css`margin-top: 0.4rem; background: none; border: 0; padding: 0; font: inherit; font-size: 0.78rem; color: var(--grey-3); cursor: pointer; &:hover { color: var(--grey-5); }`}
        >
          Cancel
        </button>
      </div>
    )
  }
  if (action.error) {
    return (
      <p role="alert" css={css`margin-top: 0.65rem; font-size: 0.8rem; color: #e5484d; line-height: 1.5;`}>
        {action.error}
      </p>
    )
  }
  if (action.message) {
    return (
      <p
        aria-live="polite"
        css={css`
          margin-top: 0.65rem;
          font-size: 0.8rem;
          color: var(--grey-3);
          display: flex;
          align-items: center;
          gap: 0.4rem;
          &::before {
            content: '';
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: var(--green);
            flex-shrink: 0;
          }
        `}
      >
        {action.message}
      </p>
    )
  }
  return null
}

/**
 * A step that asks for a reason (or just a second click) before an action:
 * "Take down", "Suspend", "Delete". `requireText` makes the button wait for a
 * typed confirmation.
 */
export function ConfirmStep({ title, text, reasonLabel, reasonPlaceholder, requireText, confirmLabel, danger, busy, onConfirm, onCancel }) {
  const [reason, setReason] = useState('')
  const [typed, setTyped] = useState('')
  const needsReason = Boolean(reasonLabel)
  const ready = (!needsReason || reason.trim().length > 0) && (!requireText || typed.trim().toLowerCase() === requireText.toLowerCase())

  return (
    <form
      onSubmit={event => {
        event.preventDefault()
        if (ready && !busy) onConfirm({ reason: reason.trim(), confirm: typed.trim() })
      }}
      css={css`
        margin-top: 0.75rem;
        background: var(--accent-bg);
        border: 1px dashed ${danger ? 'rgba(229, 72, 77, 0.45)' : 'var(--border-dashed)'};
        border-radius: 6px;
        padding: 0.85rem 0.95rem;
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
      `}
    >
      {title && <p css={css`font-size: 0.85rem; font-weight: 500; color: var(--grey-5);`}>{title}</p>}
      {text && <p css={mutedStyle}>{text}</p>}
      {needsReason && (
        <label css={css`display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.78rem; color: var(--grey-4);`}>
          {reasonLabel}
          <DsTextarea
            value={reason}
            onChange={e => setReason(e.target.value)}
            placeholder={reasonPlaceholder}
            maxLength={500}
            rows={3}
            css={css`min-height: 4.5rem;`}
            autoFocus
          />
        </label>
      )}
      {requireText && (
        <label css={css`display: flex; flex-direction: column; gap: 0.35rem; font-size: 0.78rem; color: var(--grey-4);`}>
          <span>
            Type <b css={css`font-weight: 600;`}>{requireText}</b> to confirm
          </span>
          <input
            value={typed}
            onChange={e => setTyped(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            autoFocus={!needsReason}
            css={css`
              font-family: 'Inter', sans-serif;
              font-size: 0.85rem;
              color: var(--grey-4);
              background: var(--grey-1);
              border: 1px solid var(--border);
              border-radius: 6px;
              padding: 0.5rem 0.7rem;
              outline: none;
              &:focus {
                border-color: var(--accent-border);
                box-shadow: 0 0 0 3px var(--accent-soft);
              }
            `}
          />
        </label>
      )}
      <div css={css`display: flex; gap: 0.45rem; flex-wrap: wrap;`}>
        <DsButton type="submit" size="sm" variant={danger ? 'destructive' : 'default'} disabled={!ready || busy}>
          {busy ? 'Working…' : confirmLabel}
        </DsButton>
        <DsButton type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          Cancel
        </DsButton>
      </div>
    </form>
  )
}
