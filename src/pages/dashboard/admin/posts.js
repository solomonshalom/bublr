/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'

import {
  POST_FILTERS,
  POST_SORTS,
  STATUS_LABELS,
  countBy,
  matchesPostFilter,
  matchesQuery,
  postHaystack,
  sortPosts,
  toCsv,
} from '../../../lib/admin/overview'
import { AdminPage, useAdminNav, useAdminOpen, withAdminLayout } from '../../../components/admin/admin-page'
import { adminRequest, loadSnapshot, useSnapshot } from '../../../components/admin/admin-client'
import { useAdminAction, ActionFeedback, ConfirmStep } from '../../../components/admin/action-kit'
import DsButton from '../../../components/dashboard/ds-button'
import {
  Badge,
  Avatar,
  SearchField,
  FilterTabs,
  toolbarStyle,
  selectStyle,
  tableWrapStyle,
  tableStyle,
  thStyle,
  thNumStyle,
  rowStyle,
  tdStyle,
  tdNumStyle,
  checkboxCell,
  showMoreStyle,
  emptyStateStyle,
  headerButtonStyle,
  spinningStyle,
  RefreshIcon,
  DownloadIcon,
  fmtNum,
  fmtDate,
  fmtRelative,
  plural,
} from '../../../components/admin/admin-ui'

/**
 * Admin · Posts: every post on Bublr, from every writer. Search, filter,
 * sort, open one, or act on many at once.
 */

const PAGE = 60
const MAX_SELECT = 200
const STATUS_TONE = { live: 'live', flagged: 'flagged', removed: 'removed', held: 'held' }

const hideNarrow = css`
  @media (max-width: 760px) {
    display: none;
  }
`

/* Floats at the bottom of the screen while posts are selected, so the table never jumps */
const selectionBarStyle = css`
  position: sticky;
  bottom: 1rem;
  z-index: 5;
  margin: 1rem 0 0 0;
  background: var(--accent-bg-strong);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 0.4rem;
  box-shadow: var(--chord-shadow-md);
`

const selectionInner = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  background: var(--grey-1);
  border: 1px solid var(--border);
  border-radius: 7px;
  padding: 0.5rem 0.6rem;
`

function download(name, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

function Posts() {
  const router = useRouter()
  const open = useAdminOpen()
  const { data, loading, error, refresh } = useSnapshot({ enabled: open })
  const { openPost, openWriter } = useAdminNav()

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('edited')
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState(() => new Set())
  const [step, setStep] = useState(null) // 'takedown' | 'delete'
  const action = useAdminAction()

  // Links from the Overview: ?status=flagged, ?sort=views, ?writer is the panel
  useEffect(() => {
    if (!router.isReady) return
    const { status, sort: sortParam, q } = router.query
    if (typeof status === 'string' && POST_FILTERS.some(f => f.value === status)) setFilter(status)
    if (typeof sortParam === 'string' && POST_SORTS.some(s => s.value === sortParam)) setSort(sortParam)
    if (typeof q === 'string') setQuery(q)
  }, [router.isReady]) // eslint-disable-line react-hooks/exhaustive-deps

  const writers = useMemo(() => new Map((data?.users || []).map(u => [u.id, u])), [data])
  const posts = useMemo(() => data?.posts || [], [data])

  const searched = useMemo(() => posts.filter(p => matchesQuery(postHaystack(p, writers.get(p.author)), query)), [posts, writers, query])
  const counts = useMemo(() => countBy(searched, POST_FILTERS, matchesPostFilter), [searched])
  const list = useMemo(() => sortPosts(searched.filter(p => matchesPostFilter(p, filter)), sort), [searched, filter, sort])
  const shown = list.slice(0, limit)

  useEffect(() => setLimit(PAGE), [query, filter, sort])
  // Forget selected posts that are no longer around
  useEffect(() => {
    if (!data) return
    const ids = new Set(posts.map(p => p.id))
    setSelected(prev => {
      const next = new Set([...prev].filter(id => ids.has(id)))
      return next.size === prev.size ? prev : next
    })
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = id =>
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else if (next.size < MAX_SELECT) next.add(id)
      return next
    })

  const allShownSelected = shown.length > 0 && shown.every(p => selected.has(p.id))
  const toggleAll = () =>
    setSelected(prev => {
      if (allShownSelected) {
        const next = new Set(prev)
        shown.forEach(p => next.delete(p.id))
        return next
      }
      const next = new Set(prev)
      for (const p of shown) {
        if (next.size >= MAX_SELECT) break
        next.add(p.id)
      }
      return next
    })

  const chosen = posts.filter(p => selected.has(p.id))
  const any = status => chosen.some(p => p.status === status)

  const bulk = (name, extra = {}) =>
    action.run(name, () => adminRequest('/api/admin/posts', { method: 'POST', body: { action: name, ids: [...selected], ...extra } }), {
      done: result => {
        setStep(null)
        loadSnapshot({ fresh: true }).catch(() => {})
        if (name !== 'check') setSelected(new Set())
        const failed = result.failed ? `, ${plural(result.failed, 'failure')}` : ''
        if (name === 'check') {
          const flagged = result.results.filter(r => r.verdict?.flag)
          return flagged.length
            ? `The AI would flag ${plural(flagged.length, 'post')}: ${flagged.map(r => `“${r.title}” (${r.verdict.category})`).join(', ')}`
            : `The AI sees nothing wrong with ${result.ok === 1 ? 'it' : `these ${result.ok}`}.`
        }
        const verb = { live: 'Put live', unpublish: 'Unpublished', takedown: 'Took down', restore: 'Restored', delete: 'Deleted', unshare: 'Turned off draft links for' }[name]
        const skipped = result.results.filter(r => r.ok && r.skipped).length
        return `${verb} ${plural(result.ok - skipped, 'post')}${skipped ? ` (${skipped} needed nothing)` : ''}${failed}.`
      },
    })

  const exportCsv = () => {
    const csv = toCsv(list, [
      { label: 'id', value: p => p.id },
      { label: 'title', value: p => p.title },
      { label: 'writer', value: p => writers.get(p.author)?.name || '' },
      { label: 'status', value: p => p.status },
      { label: 'views', value: p => p.views },
      { label: 'likes', value: p => p.likes },
      { label: 'words', value: p => p.words },
      { label: 'last_edited', value: p => (p.lastEdited ? new Date(p.lastEdited).toISOString() : '') },
      { label: 'url', value: p => (writers.get(p.author) ? `https://bublr.life/${encodeURIComponent(writers.get(p.author).name)}/${encodeURIComponent(p.slug)}` : '') },
    ])
    download(`bublr-posts-${new Date().toISOString().slice(0, 10)}.csv`, csv)
  }

  return (
    <AdminPage
      title="Posts"
      actions={
        <>
          <button type="button" css={headerButtonStyle} onClick={exportCsv} disabled={!list.length} aria-label="Export these posts as CSV">
            <DownloadIcon />
            <span>Export CSV</span>
          </button>
          <button type="button" css={[headerButtonStyle, loading && spinningStyle]} onClick={refresh} disabled={loading} aria-label="Refresh">
            <RefreshIcon />
            <span>{loading ? 'Loading' : 'Refresh'}</span>
          </button>
        </>
      }
    >
      {error && !data ? (
        <div css={emptyStateStyle}>{error.message}</div>
      ) : !data ? (
        <div css={css`min-height: 50vh;`} aria-busy="true" />
      ) : (
        <>
          <div css={toolbarStyle}>
            <SearchField value={query} onChange={setQuery} placeholder="Search titles, writers, addresses, ids" label="Search posts" />
            <select css={selectStyle} value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort by">
              {POST_SORTS.map(s => (
                <option key={s.value} value={s.value}>
                  Sort: {s.label}
                </option>
              ))}
            </select>
          </div>
          <div css={css`margin-bottom: 1.1rem;`}>
            <FilterTabs value={filter} options={POST_FILTERS} counts={counts} onChange={setFilter} label="Show" />
          </div>

          {selected.size === 0 && (action.message || action.error) && (
            <div css={css`margin: -0.4rem 0 1rem 0;`}>
              <ActionFeedback action={action} />
            </div>
          )}

          {list.length === 0 ? (
            <div css={emptyStateStyle}>{query ? 'Nothing matches your search.' : 'No posts here.'}</div>
          ) : (
            <>
              <div css={tableWrapStyle}>
                <table css={tableStyle}>
                  <thead>
                    <tr>
                      <th css={[thStyle, css`width: 2rem;`]}>
                        <input
                          type="checkbox"
                          aria-label={allShownSelected ? 'Unselect these posts' : 'Select these posts'}
                          checked={allShownSelected}
                          onChange={toggleAll}
                          css={css`width: 14px; height: 14px; accent-color: var(--accent); cursor: pointer; vertical-align: middle;`}
                        />
                      </th>
                      <th css={thStyle}>Post</th>
                      <th css={[thStyle, hideNarrow]}>Writer</th>
                      <th css={[thNumStyle, hideNarrow]}>Views</th>
                      <th css={thNumStyle}>Edited</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(post => {
                      const writer = writers.get(post.author)
                      return (
                        <tr
                          key={post.id}
                          css={rowStyle}
                          tabIndex={0}
                          aria-selected={selected.has(post.id)}
                          onClick={() => openPost(post.id)}
                          onKeyDown={e => {
                            if (e.target !== e.currentTarget) return
                            if (e.key === 'Enter') openPost(post.id)
                            if (e.key === 'x' || e.key === ' ') {
                              e.preventDefault()
                              toggle(post.id)
                            }
                          }}
                        >
                          <td css={checkboxCell} onClick={e => e.stopPropagation()}>
                            <input type="checkbox" aria-label={`Select “${post.title || 'Untitled'}”`} checked={selected.has(post.id)} onChange={() => toggle(post.id)} />
                          </td>
                          <td css={[tdStyle, css`max-width: 0; width: 60%;`]}>
                            <div css={css`display: flex; align-items: center; gap: 0.5rem; min-width: 0;`}>
                              {post.dotColor && (
                                <span aria-hidden="true" css={css`width: 7px; height: 7px; border-radius: 50%; background: ${post.dotColor}; flex-shrink: 0;`} />
                              )}
                              {post.status !== 'live' && <Badge tone={STATUS_TONE[post.status]}>{STATUS_LABELS[post.status]}</Badge>}
                              {post.episode && <Badge tone="accent">Episode</Badge>}
                              <span css={css`color: var(--grey-4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{post.title || 'Untitled'}</span>
                            </div>
                            {(post.excerpt || post.moderation?.reason || post.takenDown?.reason) && (
                              <div css={css`font-size: 0.75rem; color: var(--grey-3); margin-top: 0.15rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>
                                {post.takenDown?.reason || (post.status === 'flagged' && post.moderation?.reason) || post.excerpt}
                              </div>
                            )}
                          </td>
                          <td css={[tdStyle, hideNarrow, css`white-space: nowrap; max-width: 14rem;`]}>
                            {writer ? (
                              <button
                                type="button"
                                onClick={e => {
                                  e.stopPropagation()
                                  openWriter(writer.id)
                                }}
                                css={css`
                                  display: inline-flex;
                                  align-items: center;
                                  gap: 0.45rem;
                                  max-width: 100%;
                                  background: none;
                                  border: 0;
                                  padding: 0;
                                  font: inherit;
                                  font-size: 0.82rem;
                                  color: var(--grey-3);
                                  cursor: pointer;
                                  &:hover span {
                                    color: var(--grey-5);
                                    text-decoration: underline dotted;
                                  }
                                `}
                              >
                                <Avatar src={writer.photo} seed={writer.id} size={20} />
                                <span css={css`overflow: hidden; text-overflow: ellipsis;`}>@{writer.name}</span>
                                {writer.suspended?.signed && <Badge tone="danger">Suspended</Badge>}
                              </button>
                            ) : (
                              <span css={css`font-size: 0.82rem; color: var(--grey-3);`}>No writer</span>
                            )}
                          </td>
                          <td css={[tdNumStyle, hideNarrow]}>{post.views ? fmtNum(post.views) : '—'}</td>
                          <td css={tdNumStyle} title={fmtDate(post.lastEdited, { time: true })}>
                            {fmtRelative(post.lastEdited)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div css={showMoreStyle}>
                {list.length > shown.length ? (
                  <DsButton variant="outline" size="sm" onClick={() => setLimit(l => l + PAGE)}>
                    Show more ({fmtNum(list.length - shown.length)} left)
                  </DsButton>
                ) : (
                  <span css={css`font-size: 0.78rem; color: var(--grey-3);`}>{plural(list.length, 'post')}</span>
                )}
              </div>
              {selected.size > 0 && (
                <div css={selectionBarStyle}>
                  <div css={selectionInner}>
                    <span css={css`font-size: 0.82rem; color: var(--grey-4); margin-right: 0.35rem; font-variant-numeric: tabular-nums;`}>
                      {plural(selected.size, 'post')} selected
                    </span>
                    {(any('draft') || any('flagged') || any('held') || any('removed')) && (
                      <DsButton size="sm" onClick={() => bulk('live')} disabled={Boolean(action.busy)}>
                        Put live
                      </DsButton>
                    )}
                    {any('live') && (
                      <DsButton size="sm" variant="outline" onClick={() => bulk('unpublish')} disabled={Boolean(action.busy)}>
                        Unpublish
                      </DsButton>
                    )}
                    <DsButton size="sm" variant="outline" onClick={() => setStep('takedown')} disabled={Boolean(action.busy)}>
                      Take down…
                    </DsButton>
                    {any('removed') && (
                      <DsButton size="sm" variant="outline" onClick={() => bulk('restore')} disabled={Boolean(action.busy)}>
                        Restore
                      </DsButton>
                    )}
                    {selected.size <= 20 && (
                      <DsButton size="sm" variant="outline" onClick={() => bulk('check')} disabled={Boolean(action.busy)}>
                        {action.busy === 'check' ? 'Asking…' : 'Check with AI'}
                      </DsButton>
                    )}
                    <DsButton size="sm" variant="destructive" onClick={() => setStep('delete')} disabled={Boolean(action.busy)}>
                      Delete…
                    </DsButton>
                    <DsButton size="sm" variant="ghost" onClick={() => setSelected(new Set())} disabled={Boolean(action.busy)}>
                      Clear
                    </DsButton>
                  </div>
                  {step === 'takedown' && (
                    <ConfirmStep
                      title={`Take down ${plural(selected.size, 'post')}`}
                      text="They leave the site at once, and their writers can’t publish them again until you restore them. Writers see your reason when they try."
                      reasonLabel="Reason"
                      reasonPlaceholder="e.g. Spam"
                      confirmLabel="Take down"
                      busy={action.busy === 'takedown'}
                      onConfirm={({ reason }) => bulk('takedown', { reason })}
                      onCancel={() => setStep(null)}
                    />
                  )}
                  {step === 'delete' && (
                    <ConfirmStep
                      danger
                      title={`Delete ${plural(selected.size, 'post')} for good`}
                      text="They’re removed from the database and from their writers’ lists. This can’t be undone."
                      requireText="delete"
                      confirmLabel="Delete for good"
                      busy={action.busy === 'delete'}
                      onConfirm={() => bulk('delete')}
                      onCancel={() => setStep(null)}
                    />
                  )}
                  <div css={css`padding: 0 0.3rem;`}>
                    <ActionFeedback action={action} />
                  </div>
                </div>
              )}
            </>
          )}
        </>
      )}
    </AdminPage>
  )
}

export default withAdminLayout(Posts, 'Posts')
