/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useMemo, useState } from 'react'

import { AdminPage, useAdminNav, useAdminOpen, withAdminLayout } from '../../../components/admin/admin-page'
import { adminRequest } from '../../../components/admin/admin-client'
import {
  Badge,
  SearchField,
  toolbarStyle,
  emptyStateStyle,
  headerButtonStyle,
  spinningStyle,
  RefreshIcon,
  ShieldIcon,
  fmtDate,
  fmtRelative,
  plural,
} from '../../../components/admin/admin-ui'
import { matchesQuery } from '../../../lib/admin/overview'

/**
 * Admin · Activity: what was done from the console, newest first. The
 * record is sealed in the database (lib/admin/audit.js), so only the server
 * can read it back.
 */

const LABELS = {
  'post.live': 'Put live',
  'post.unpublish': 'Unpublished',
  'post.takedown': 'Took down',
  'post.restore': 'Restored',
  'post.unshare': 'Turned off draft link',
  'post.delete': 'Deleted',
  'post.edit': 'Edited',
  'writer.suspend': 'Suspended',
  'writer.unsuspend': 'Lifted suspension',
  'writer.unpublish-all': 'Unpublished all posts of',
  'writer.profile': 'Edited profile of',
  'writer.reset-photo': 'Reset photo of',
  'writer.delete': 'Deleted an account',
}

const TONES = {
  'post.takedown': 'removed',
  'post.delete': 'danger',
  'writer.suspend': 'danger',
  'writer.delete': 'danger',
  'post.live': 'live',
  'post.restore': 'live',
  'writer.unsuspend': 'live',
}

const rowStyle = css`
  display: grid;
  grid-template-columns: 8.5rem minmax(0, 1fr);
  gap: 1.25rem;
  padding: 0.85rem 0;
  border-bottom: 1px dashed var(--border-dashed);

  @media (max-width: 720px) {
    grid-template-columns: minmax(0, 1fr);
    gap: 0.35rem;
  }
`

const targetButton = css`
  background: none;
  border: 0;
  padding: 0;
  font: inherit;
  font-size: 0.88rem;
  color: var(--grey-4);
  cursor: pointer;
  text-align: left;
  border-bottom: 1px dotted var(--grey-2);
  &:hover {
    color: var(--grey-5);
    border-bottom-color: var(--grey-3);
  }
`

function Activity() {
  const open = useAdminOpen()
  const { openPost, openWriter } = useAdminNav()
  const [state, setState] = useState({ loading: true, data: null, error: null })
  const [query, setQuery] = useState('')
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!open) return undefined
    let alive = true
    setState(prev => ({ ...prev, loading: true }))
    adminRequest('/api/admin/log')
      .then(data => alive && setState({ loading: false, data, error: null }))
      .catch(error => alive && setState({ loading: false, data: null, error }))
    return () => {
      alive = false
    }
  }, [open, nonce])

  const entries = useMemo(() => {
    const all = state.data?.entries || []
    if (!query) return all
    return all.filter(e => matchesQuery([LABELS[e.action] || e.action, e.reason, ...(e.targets || []).map(t => `${t.label} ${t.id}`)].join(' '), query))
  }, [state.data, query])

  return (
    <AdminPage
      title="Activity"
      actions={
        <button type="button" css={[headerButtonStyle, state.loading && spinningStyle]} onClick={() => setNonce(n => n + 1)} disabled={state.loading} aria-label="Refresh">
          <RefreshIcon />
          <span>{state.loading ? 'Loading' : 'Refresh'}</span>
        </button>
      }
    >
      <p css={css`display: flex; align-items: center; gap: 0.45rem; font-size: 0.85rem; color: var(--grey-3); margin: 0.1rem 0 1.25rem 0;`}>
        <ShieldIcon />
        Everything done from this console, sealed so only the server can read it back. Deleting an account removes its entries.
      </p>

      {state.error ? (
        <div css={emptyStateStyle}>{state.error.message}</div>
      ) : !state.data ? (
        <div css={css`min-height: 40vh;`} aria-busy="true" />
      ) : !state.data.available ? (
        <div css={emptyStateStyle}>The record isn’t available on this server (INTEGRATIONS_SECRET isn’t set).</div>
      ) : (
        <>
          {(state.data.entries || []).length > 0 && (
            <div css={toolbarStyle}>
              <SearchField value={query} onChange={setQuery} placeholder="Search actions, reasons, names" label="Search activity" />
            </div>
          )}
          {entries.length === 0 ? (
            <div css={emptyStateStyle}>{query ? 'Nothing matches your search.' : 'Nothing yet. What you do here will be listed.'}</div>
          ) : (
            <div>
              {entries.map(entry => {
                const targets = entry.targets || []
                return (
                  <div key={entry.id} css={rowStyle}>
                    <time
                      dateTime={new Date(entry.at).toISOString()}
                      title={fmtDate(entry.at, { time: true })}
                      css={css`font-size: 0.8rem; color: var(--grey-3); font-variant-numeric: tabular-nums; padding-top: 0.1rem;`}
                    >
                      {fmtRelative(entry.at)}
                    </time>
                    <div css={css`min-width: 0;`}>
                      <div css={css`display: flex; flex-wrap: wrap; align-items: center; gap: 0.35rem 0.5rem;`}>
                        <Badge tone={TONES[entry.action]}>{LABELS[entry.action] || entry.action}</Badge>
                        {targets.slice(0, 6).map((t, i) =>
                          t.id ? (
                            <button
                              key={`${t.id}-${i}`}
                              type="button"
                              css={targetButton}
                              onClick={() => (t.kind === 'post' ? openPost(t.id) : openWriter(t.id))}
                            >
                              {t.label || t.id}
                            </button>
                          ) : (
                            <span key={i} css={css`font-size: 0.88rem; color: var(--grey-3);`}>
                              {t.label}
                            </span>
                          )
                        )}
                        {targets.length > 6 && <span css={css`font-size: 0.8rem; color: var(--grey-3);`}>and {plural(targets.length - 6, 'more')}</span>}
                      </div>
                      {entry.reason && <p css={css`margin-top: 0.3rem; font-size: 0.8rem; color: var(--grey-3); line-height: 1.5;`}>“{entry.reason}”</p>}
                      {entry.detail && (entry.detail.postsHeld != null || entry.detail.postsRestored != null || entry.detail.postsUnpublished != null || entry.detail.posts != null || entry.detail.fields) && (
                        <p css={css`margin-top: 0.2rem; font-size: 0.75rem; color: var(--grey-3);`}>
                          {entry.detail.postsHeld != null && `${plural(entry.detail.postsHeld, 'post')} taken off the site`}
                          {entry.detail.postsRestored != null && `${plural(entry.detail.postsRestored, 'post')} back up`}
                          {entry.detail.postsUnpublished != null && `${plural(entry.detail.postsUnpublished, 'post')} unpublished`}
                          {entry.detail.posts != null && `${plural(entry.detail.posts, 'post')} deleted with it`}
                          {entry.detail.fields && `Changed ${entry.detail.fields.join(', ')}`}
                        </p>
                      )}
                    </div>
                  </div>
                )
              })}
              {state.data.unreadable > 0 && (
                <p css={css`margin-top: 1rem; font-size: 0.78rem; color: var(--grey-3);`}>
                  {plural(state.data.unreadable, 'entry', 'entries')} couldn’t be opened (sealed with an older key, or not written by this server).
                </p>
              )}
            </div>
          )}
        </>
      )}
    </AdminPage>
  )
}

export default withAdminLayout(Activity, 'Activity')
