/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useMemo } from 'react'

import { buildOverview, STATUS_LABELS } from '../../../lib/admin/overview'
import { AdminPage, useAdminNav, useAdminOpen, withAdminLayout } from '../../../components/admin/admin-page'
import { useSnapshot } from '../../../components/admin/admin-client'
import ActivityChart from '../../../components/admin/activity-chart'
import {
  StatTile,
  statGridStyle,
  Badge,
  Avatar,
  fmtNum,
  fmtCompact,
  fmtRelative,
  plural,
  sectionTitleStyle,
  emptyStateStyle,
  headerButtonStyle,
  spinningStyle,
  RefreshIcon,
} from '../../../components/admin/admin-ui'

/**
 * Admin · Overview: everything on Bublr at a glance. Owner only (see
 * components/admin/admin-page.js and lib/admin/guard.js).
 */

const STATUS_TONE = { live: 'live', flagged: 'flagged', removed: 'removed', held: 'held' }

const sectionStyle = css`
  margin-top: 2rem;
  padding-top: 1.6rem;
  border-top: 1px dashed var(--border-dashed);
`

const sectionHeadStyle = css`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.75rem;
  margin-bottom: 1rem;
`

const seeAllStyle = css`
  font-size: 0.78rem;
  color: var(--grey-3);
  text-decoration: none;
  border-bottom: 1px dotted var(--grey-2);
  &:hover {
    color: var(--grey-5);
  }
`

const twoColStyle = css`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 2.5rem;

  @media (max-width: 900px) {
    grid-template-columns: minmax(0, 1fr);
  }
`

const rowStyle = css`
  display: flex;
  align-items: center;
  gap: 0.7rem;
  width: 100%;
  padding: 0.6rem 0.4rem;
  margin: 0 -0.4rem;
  background: none;
  border: 0;
  border-bottom: 1px dashed var(--border-dashed);
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition: background 120ms ease;

  &:hover,
  &:focus-visible {
    background: var(--accent-soft);
    outline: none;
  }
`

const rowMain = css`
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.1rem;

  strong {
    font-weight: 400;
    font-size: 0.88rem;
    color: var(--grey-4);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  small {
    font-size: 0.75rem;
    color: var(--grey-3);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`

const rowAside = css`
  font-size: 0.75rem;
  color: var(--grey-3);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  flex-shrink: 0;
`

function PostRow({ post, writer, aside, onOpen }) {
  return (
    <button type="button" css={rowStyle} onClick={() => onOpen(post.id)}>
      {post.status !== 'live' ? (
        <Badge tone={STATUS_TONE[post.status]}>{STATUS_LABELS[post.status]}</Badge>
      ) : (
        <span
          aria-hidden="true"
          css={css`
            width: 7px;
            height: 7px;
            margin: 0 0.15rem;
            border-radius: 50%;
            background: ${post.dotColor || 'var(--grey-2)'};
            flex-shrink: 0;
          `}
        />
      )}
      <span css={rowMain}>
        <strong>{post.title || 'Untitled'}</strong>
        <small>
          {writer ? `@${writer.name}` : 'No writer'}
          {post.moderation?.reason && post.status === 'flagged' ? ` · ${post.moderation.reason}` : ''}
          {post.takenDown?.reason ? ` · ${post.takenDown.reason}` : ''}
        </small>
      </span>
      <span css={rowAside}>{aside}</span>
    </button>
  )
}

function WriterRow({ writer, aside, onOpen }) {
  return (
    <button type="button" css={rowStyle} onClick={() => onOpen(writer.id)}>
      <Avatar src={writer.photo} seed={writer.id} size={28} />
      <span css={rowMain}>
        <strong>{writer.displayName || writer.name}</strong>
        <small>
          @{writer.name} · {plural(writer.live, 'live post')}
        </small>
      </span>
      <span css={rowAside}>{aside}</span>
    </button>
  )
}

function Section({ title, href, children }) {
  return (
    <section css={sectionStyle}>
      <div css={sectionHeadStyle}>
        <h3 css={sectionTitleStyle}>{title}</h3>
        {href && (
          <Link href={href}>
            <a css={seeAllStyle}>See all</a>
          </Link>
        )}
      </div>
      {children}
    </section>
  )
}

function Overview() {
  const router = useRouter()
  const open = useAdminOpen()
  const { data, loading, error, refresh, loadedAt } = useSnapshot({ enabled: open })
  const { openPost, openWriter } = useAdminNav()

  const writers = useMemo(() => new Map((data?.users || []).map(u => [u.id, u])), [data])
  const view = useMemo(() => (data ? buildOverview(data) : null), [data])

  const go = href => () => router.push(href)

  return (
    <AdminPage
      title="Overview"
      actions={
        <button type="button" css={[headerButtonStyle, loading && spinningStyle]} onClick={refresh} disabled={loading} title={loadedAt ? `Loaded ${fmtRelative(loadedAt)}` : undefined}>
          <RefreshIcon />
          <span>{loading ? 'Loading' : 'Refresh'}</span>
        </button>
      }
    >
      {error && !data ? (
        <div css={emptyStateStyle}>{error.message}</div>
      ) : !view ? (
        <div css={css`min-height: 50vh;`} aria-busy="true" />
      ) : (
        <>
          <p css={css`font-size: 0.85rem; color: var(--grey-3); margin: 0.1rem 0 1.25rem 0;`}>
            Everything on Bublr, as of {new Date(data.generatedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}.
          </p>

          <div
            css={css`
              background: var(--accent-bg-strong);
              border: 1px solid var(--border);
              border-radius: 10px;
              padding: 0.4rem;
            `}
          >
            <div css={statGridStyle}>
              <StatTile
                label="Writers"
                value={fmtCompact(view.totals.writers)}
                sub={`${fmtNum(view.totals.writing)} publishing · ${fmtNum(view.totals.activeWriters30)} active this month`}
                onClick={go('/dashboard/admin/writers')}
              />
              <StatTile
                label="Posts"
                value={fmtCompact(view.totals.posts)}
                sub={`${fmtNum(view.totals.live)} live · ${fmtNum(view.totals.draft)} drafts`}
                onClick={go('/dashboard/admin/posts')}
              />
              <StatTile label="Views" value={fmtCompact(view.totals.views)} sub={`${fmtNum(view.totals.likes)} likes · ${fmtCompact(view.totals.words)} words written`} onClick={go('/dashboard/admin/posts?sort=views')} />
              <StatTile
                label="Needs a look"
                value={fmtNum(view.review.length + view.totals.suspended)}
                sub={`${fmtNum(view.totals.flagged)} flagged · ${fmtNum(view.totals.removed)} taken down · ${fmtNum(view.totals.suspended)} suspended`}
                onClick={go('/dashboard/admin/posts?status=flagged')}
              />
              <StatTile
                label="Pro"
                value={fmtNum(view.totals.pro)}
                sub={`${fmtNum(view.totals.shop)} with Shop`}
                onClick={go('/dashboard/admin/writers?filter=pro')}
              />
              <StatTile
                label="Domains"
                value={fmtNum(view.totals.domains)}
                sub={view.totals.domainsPending ? `${fmtNum(view.totals.domainsPending)} still setting up` : 'All live'}
                onClick={go('/dashboard/admin/writers?filter=domain')}
              />
              <StatTile
                label="Subscribers"
                value={fmtCompact(view.totals.subscribers)}
                sub={view.totals.pendingSubscribers ? `${fmtNum(view.totals.pendingSubscribers)} waiting to confirm` : 'Across every newsletter'}
                onClick={go('/dashboard/admin/writers?sort=subscribers')}
              />
              <StatTile label="Episodes" value={fmtNum(view.totals.episodes)} sub={`${plural(view.totals.shared, 'draft')} shared by link`} onClick={go('/dashboard/admin/posts?status=episode')} />
            </div>
          </div>

          <Section title="Writing activity">
            <ActivityChart series={view.series} />
          </Section>

          <div css={twoColStyle}>
            <Section title="Needs a look" href="/dashboard/admin/posts?status=flagged">
              {view.review.length === 0 && view.suspended.length === 0 ? (
                <p css={css`font-size: 0.85rem; color: var(--grey-3);`}>Nothing waiting. AI moderation and your takedowns show up here.</p>
              ) : (
                <>
                  {view.review.slice(0, 6).map(post => (
                    <PostRow
                      key={post.id}
                      post={post}
                      writer={writers.get(post.author)}
                      aside={fmtRelative(post.takenDown?.at || post.moderation?.at || post.lastEdited)}
                      onOpen={openPost}
                    />
                  ))}
                  {view.suspended.slice(0, 3).map(writer => (
                    <WriterRow key={writer.id} writer={writer} aside="Suspended" onOpen={openWriter} />
                  ))}
                </>
              )}
            </Section>

            <Section title="Most read" href="/dashboard/admin/posts?sort=views">
              {view.topPosts.length === 0 ? (
                <p css={css`font-size: 0.85rem; color: var(--grey-3);`}>No views counted yet.</p>
              ) : (
                view.topPosts.slice(0, 6).map(post => (
                  <PostRow key={post.id} post={post} writer={writers.get(post.author)} aside={`${fmtCompact(post.views)} views`} onOpen={openPost} />
                ))
              )}
            </Section>

            <Section title="Latest live posts" href="/dashboard/admin/posts?status=live">
              {view.recent.slice(0, 6).map(post => (
                <PostRow key={post.id} post={post} writer={writers.get(post.author)} aside={fmtRelative(post.lastEdited)} onOpen={openPost} />
              ))}
            </Section>

            <Section title="Top writers" href="/dashboard/admin/writers?sort=views">
              {view.topWriters.slice(0, 6).map(writer => (
                <WriterRow key={writer.id} writer={writer} aside={`${fmtCompact(writer.views)} views`} onOpen={openWriter} />
              ))}
            </Section>
          </div>
        </>
      )}
    </AdminPage>
  )
}

export default withAdminLayout(Overview, 'Overview')
