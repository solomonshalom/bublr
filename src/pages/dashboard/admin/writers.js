/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useState } from 'react'

import {
  WRITER_FILTERS,
  WRITER_SORTS,
  countBy,
  matchesWriterFilter,
  matchesQuery,
  writerHaystack,
  sortWriters,
  toCsv,
} from '../../../lib/admin/overview'
import { isOwnerUid } from '../../../lib/admin/access'
import { AdminPage, useAdminNav, useAdminOpen, withAdminLayout } from '../../../components/admin/admin-page'
import { useSnapshot } from '../../../components/admin/admin-client'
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
 * Admin · Writers: every account on Bublr. Search by name, email, uid or
 * domain; open one to see everything about them and act on it.
 */

const PAGE = 60

const hideNarrow = css`
  @media (max-width: 760px) {
    display: none;
  }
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

function planBadge(writer) {
  if (!writer.plan) return null
  const name = writer.plan.tier === 'shop' ? 'Pro + Shop' : 'Pro'
  if (!writer.plan.active) return <Badge title="Subscription ended">{name}, ended</Badge>
  return (
    <Badge tone={writer.plan.cancelAtPeriodEnd ? 'warn' : 'ok'} title={writer.plan.cancelAtPeriodEnd ? `Ends ${fmtDate(writer.plan.periodEnd)}` : `Renews ${fmtDate(writer.plan.periodEnd)}`}>
      {name}
    </Badge>
  )
}

function Writers() {
  const router = useRouter()
  const open = useAdminOpen()
  const { data, loading, error, refresh } = useSnapshot({ enabled: open })
  const { openWriter } = useAdminNav()

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const [sort, setSort] = useState('active')
  const [limit, setLimit] = useState(PAGE)

  useEffect(() => {
    if (!router.isReady) return
    const { filter: f, sort: s, q } = router.query
    if (typeof f === 'string' && WRITER_FILTERS.some(x => x.value === f)) setFilter(f)
    if (typeof s === 'string' && WRITER_SORTS.some(x => x.value === s)) setSort(s)
    if (typeof q === 'string') setQuery(q)
  }, [router.isReady]) // eslint-disable-line react-hooks/exhaustive-deps

  const users = useMemo(() => data?.users || [], [data])
  const searched = useMemo(() => users.filter(u => matchesQuery(writerHaystack(u), query)), [users, query])
  const counts = useMemo(() => countBy(searched, WRITER_FILTERS, matchesWriterFilter), [searched])
  const list = useMemo(() => sortWriters(searched.filter(u => matchesWriterFilter(u, filter)), sort), [searched, filter, sort])
  const shown = list.slice(0, limit)

  useEffect(() => setLimit(PAGE), [query, filter, sort])

  const exportCsv = () => {
    const csv = toCsv(list, [
      { label: 'id', value: w => w.id },
      { label: 'username', value: w => w.name },
      { label: 'name', value: w => w.displayName },
      { label: 'email', value: w => w.email },
      { label: 'posts', value: w => w.posts },
      { label: 'live', value: w => w.live },
      { label: 'views', value: w => w.views },
      { label: 'subscribers', value: w => w.subscribers },
      { label: 'followers', value: w => w.followers },
      { label: 'plan', value: w => (w.plan ? `${w.plan.tier}${w.plan.active ? '' : ' (ended)'}` : '') },
      { label: 'domain', value: w => w.domain?.domain || '' },
      { label: 'suspended', value: w => (w.suspended ? 'yes' : '') },
      { label: 'last_active', value: w => (w.lastActive ? new Date(w.lastActive).toISOString() : '') },
    ])
    download(`bublr-writers-${new Date().toISOString().slice(0, 10)}.csv`, csv)
  }

  return (
    <AdminPage
      title="Writers"
      actions={
        <>
          <button type="button" css={headerButtonStyle} onClick={exportCsv} disabled={!list.length} aria-label="Export these writers as CSV">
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
            <SearchField value={query} onChange={setQuery} placeholder="Search names, emails, domains, ids" label="Search writers" />
            <select css={selectStyle} value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort by">
              {WRITER_SORTS.map(s => (
                <option key={s.value} value={s.value}>
                  Sort: {s.label}
                </option>
              ))}
            </select>
          </div>
          <div css={css`margin-bottom: 1.1rem;`}>
            <FilterTabs value={filter} options={WRITER_FILTERS} counts={counts} onChange={setFilter} label="Show" />
          </div>

          {list.length === 0 ? (
            <div css={emptyStateStyle}>{query ? 'Nobody matches your search.' : 'Nobody here.'}</div>
          ) : (
            <>
              <div css={tableWrapStyle}>
                <table css={tableStyle}>
                  <thead>
                    <tr>
                      <th css={thStyle}>Writer</th>
                      <th css={[thNumStyle, hideNarrow]}>Posts</th>
                      <th css={[thNumStyle, hideNarrow]}>Readers</th>
                      <th css={[thNumStyle, hideNarrow]}>Views</th>
                      <th css={thNumStyle}>Active</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map(writer => (
                      <tr
                        key={writer.id}
                        css={rowStyle}
                        tabIndex={0}
                        onClick={() => openWriter(writer.id)}
                        onKeyDown={e => {
                          if (e.target === e.currentTarget && e.key === 'Enter') openWriter(writer.id)
                        }}
                      >
                        <td css={[tdStyle, css`max-width: 0; width: 55%;`]}>
                          <div css={css`display: flex; align-items: center; gap: 0.65rem; min-width: 0;`}>
                            <Avatar src={writer.photo} seed={writer.id} size={30} />
                            <div css={css`min-width: 0; flex: 1;`}>
                              <div css={css`display: flex; align-items: center; gap: 0.4rem; min-width: 0;`}>
                                <span css={css`color: var(--grey-4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>
                                  {writer.displayName || writer.name}
                                </span>
                                {isOwnerUid(writer.id) && <Badge tone="accent">You</Badge>}
                                {writer.suspended && (writer.suspended.signed ? <Badge tone="danger">Suspended</Badge> : <Badge tone="warn" title="Not signed by the console, so not enforced">Unsigned suspension</Badge>)}
                                {planBadge(writer)}
                                {writer.domain && (
                                  <Badge tone={writer.domain.status === 'verified' ? 'ok' : 'warn'} title={writer.domain.status}>
                                    {writer.domain.domain}
                                  </Badge>
                                )}
                              </div>
                              <div css={css`font-size: 0.75rem; color: var(--grey-3); margin-top: 0.1rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>
                                @{writer.name}
                                {writer.email ? ` · ${writer.email}` : ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td css={[tdNumStyle, hideNarrow]} title={`${writer.live} live of ${writer.posts}`}>
                          {writer.posts ? `${fmtNum(writer.live)} / ${fmtNum(writer.posts)}` : '—'}
                        </td>
                        <td css={[tdNumStyle, hideNarrow]}>{writer.subscribers ? fmtNum(writer.subscribers) : '—'}</td>
                        <td css={[tdNumStyle, hideNarrow]}>{writer.views ? fmtNum(writer.views) : '—'}</td>
                        <td css={tdNumStyle} title={writer.lastActive ? fmtDate(writer.lastActive, { time: true }) : 'No posts'}>
                          {writer.lastActive ? fmtRelative(writer.lastActive) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div css={showMoreStyle}>
                {list.length > shown.length ? (
                  <DsButton variant="outline" size="sm" onClick={() => setLimit(l => l + PAGE)}>
                    Show more ({fmtNum(list.length - shown.length)} left)
                  </DsButton>
                ) : (
                  <span css={css`font-size: 0.78rem; color: var(--grey-3);`}>{plural(list.length, 'writer')}</span>
                )}
              </div>
            </>
          )}
        </>
      )}
    </AdminPage>
  )
}

export default withAdminLayout(Writers, 'Writers')
