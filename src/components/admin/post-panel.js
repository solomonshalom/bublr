/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useMemo, useState } from 'react'

import DsButton from '../dashboard/ds-button'
import { DsInput, DsTextarea } from '../dashboard/ds-input'
import { CopyField } from '../dashboard/block-editor-kit'
import { STATUS_LABELS } from '../../lib/admin/overview'
import { adminRequest, loadSnapshot, useAdminResource } from './admin-client'
import { useAdminNav } from './admin-nav'
import { useAdminAction, ActionFeedback, ConfirmStep } from './action-kit'
import {
  Panel,
  Badge,
  Avatar,
  Notice,
  MetaList,
  ExternalIcon,
  fmtDate,
  fmtNum,
  plural,
  panelSectionStyle,
  actionRowStyle,
  linkButtonStyle,
  emptyStateStyle,
  mutedStyle,
} from './admin-ui'

/**
 * One post, from anyone: what it says, where it stands, and everything the
 * owner can do to it. Content is edited in the normal editor (/dashboard/<id>
 * opens any post); title, address, excerpt and colour can be fixed here.
 */

const STATUS_TONE = { live: 'live', flagged: 'flagged', removed: 'removed', held: 'held' }

const bylineStyle = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem 0.5rem;
  margin-top: 0.6rem;
  font-size: 0.82rem;
  color: var(--grey-3);

  .sep {
    color: var(--grey-2);
  }
`

/*
 * The post, as readers see it. Sanitized on the server (lib/sanitize-post.js,
 * like the post page). `contain: paint` and `isolation` keep everything in it,
 * positioned or not, clipped inside this box, so a post can't cover or mimic
 * the console's controls.
 */
const previewStyle = css`
  position: relative;
  contain: paint;
  isolation: isolate;
  border: 1px solid var(--border);
  border-radius: 8px;
  padding: 1.1rem 1.2rem;
  background: var(--grey-1);
  font-size: 0.92rem;
  line-height: 1.65;
  color: var(--grey-4);
  overflow-wrap: anywhere;
  max-height: 32rem;
  overflow-y: auto;

  & > * + * {
    margin-top: 0.8em;
  }
  h1,
  h2,
  h3,
  h4 {
    color: var(--grey-5);
    font-weight: 600;
    line-height: 1.3;
    margin-top: 1.2em;
  }
  h1 {
    font-size: 1.3rem;
  }
  h2 {
    font-size: 1.15rem;
  }
  h3,
  h4 {
    font-size: 1rem;
  }
  a {
    color: var(--accent-foreground);
  }
  img,
  video,
  iframe {
    max-width: 100%;
    height: auto;
    border-radius: 6px;
  }
  ul,
  ol {
    padding-left: 1.3rem;
  }
  blockquote {
    border-left: 2px solid var(--border);
    padding-left: 0.85rem;
    color: var(--grey-3);
  }
  pre,
  code {
    font-family: 'JetBrains Mono', ui-monospace, monospace;
    font-size: 0.8rem;
    background: var(--code-bg);
    border-radius: 4px;
  }
  pre {
    padding: 0.75rem;
    overflow-x: auto;
  }
  code {
    padding: 0.05rem 0.25rem;
  }
  hr {
    border: 0;
    border-top: 1px dashed var(--border-dashed);
  }
  mark {
    background: var(--accent-soft-strong);
    color: inherit;
  }
  button {
    font: inherit;
    font-size: 0.85em;
    color: var(--grey-4);
    background: var(--accent-bg-strong);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 0 0.35rem;
  }
  :is(h1, h2, h3, h4) a[href^='#'] {
    color: var(--grey-2);
    text-decoration: none;
    margin-left: 0.3rem;
  }
`

const noteStyle = css`
  display: block;
  margin-top: 0.2rem;
  font-size: 0.78rem;
  color: var(--grey-3);
`

const fieldLabel = css`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--grey-4);
`

function formatDuration(seconds) {
  if (!seconds) return '—'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`
}

function DetailsForm({ post, author, onSaved }) {
  const initial = useMemo(
    () => ({ title: post.titleText, slug: post.slug, excerpt: post.excerptText, dotColor: post.dotColor || '' }),
    [post.titleText, post.slug, post.excerptText, post.dotColor]
  )
  const [form, setForm] = useState(initial)
  const action = useAdminAction()
  useEffect(() => setForm(initial), [initial])

  const changed = Object.keys(form).filter(key => (form[key] || '') !== (initial[key] || ''))
  const set = key => event => setForm(prev => ({ ...prev, [key]: event.target.value }))

  const save = event => {
    event.preventDefault()
    if (!changed.length) return
    const patch = {}
    for (const key of changed) patch[key] = form[key]
    action.run('save', () => adminRequest('/api/admin/post', { method: 'POST', body: { id: post.id, patch } }), {
      done: () => {
        onSaved()
        return 'Saved.'
      },
    })
  }

  return (
    <form onSubmit={save} css={css`display: flex; flex-direction: column; gap: 0.9rem;`}>
      <label css={fieldLabel}>
        Title
        <DsInput value={form.title} onChange={set('title')} maxLength={300} />
      </label>
      <label css={fieldLabel}>
        Address
        <div css={css`display: flex; align-items: stretch;`}>
          <span
            css={css`
              display: inline-flex;
              align-items: center;
              padding: 0 0.6rem;
              font-size: 0.8rem;
              font-weight: 400;
              color: var(--grey-3);
              background: var(--accent-bg-strong);
              border: 1px solid var(--border);
              border-right: 0;
              border-radius: 6px 0 0 6px;
              white-space: nowrap;
              max-width: 45%;
              overflow: hidden;
              text-overflow: ellipsis;
            `}
          >
            bublr.life/{author?.name || '…'}/
          </span>
          <DsInput
            value={form.slug}
            onChange={set('slug')}
            maxLength={120}
            spellCheck={false}
            css={css`border-radius: 0 6px 6px 0;`}
          />
        </div>
      </label>
      <label css={fieldLabel}>
        Excerpt
        <DsTextarea value={form.excerpt} onChange={set('excerpt')} maxLength={500} rows={3} css={css`min-height: 4.5rem;`} />
      </label>
      <label css={fieldLabel}>
        Colour
        <div css={css`display: flex; align-items: center; gap: 0.5rem;`}>
          <input
            type="color"
            aria-label="Pick a colour"
            value={/^#[0-9a-f]{6}$/i.test(form.dotColor) ? form.dotColor : '#5b5bd6'}
            onChange={e => setForm(prev => ({ ...prev, dotColor: e.target.value.toUpperCase() }))}
            css={css`
              width: 2.1rem;
              height: 2.1rem;
              padding: 0.15rem;
              border: 1px solid var(--border);
              border-radius: 6px;
              background: var(--grey-1);
              cursor: pointer;
            `}
          />
          <DsInput value={form.dotColor} onChange={set('dotColor')} placeholder="None" maxLength={7} css={css`max-width: 8rem;`} />
          {form.dotColor && (
            <button type="button" css={linkButtonStyle} onClick={() => setForm(prev => ({ ...prev, dotColor: '' }))}>
              Remove
            </button>
          )}
        </div>
      </label>
      <div css={css`display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap;`}>
        <DsButton type="submit" size="sm" disabled={!changed.length || Boolean(action.busy)}>
          {action.busy ? 'Saving…' : 'Save changes'}
        </DsButton>
        {changed.length > 0 && !action.busy && (
          <button type="button" css={linkButtonStyle} onClick={() => setForm(initial)}>
            Discard
          </button>
        )}
      </div>
      <ActionFeedback action={action} />
    </form>
  )
}

export default function PostPanel({ id, onClose }) {
  const { data, loading, error, reload } = useAdminResource(`/api/admin/post?id=${encodeURIComponent(id)}`)
  const { openWriter } = useAdminNav()
  const action = useAdminAction()
  const [step, setStep] = useState(null) // 'takedown' | 'delete'

  const post = data?.post
  const author = data?.author
  const href = post && author ? `/${encodeURIComponent(author.name)}/${encodeURIComponent(post.slug)}` : null

  const refreshAll = () => {
    reload()
    loadSnapshot({ fresh: true }).catch(() => {})
  }

  const act = (name, extra, message) =>
    action.run(name, () => adminRequest('/api/admin/posts', { method: 'POST', body: { action: name, ids: [id], ...extra } }), {
      done: result => {
        const first = result?.results?.[0]
        if (first && !first.ok) throw Object.assign(new Error(first.error || 'That didn’t work.'), { code: '' })
        setStep(null)
        if (name === 'check') {
          const verdict = first?.verdict
          if (!verdict) return 'No answer from the moderation check.'
          return verdict.flag
            ? `The AI would flag this as ${verdict.category}: ${verdict.reason || 'no reason given'}`
            : 'The AI sees nothing wrong with it.'
        }
        if (name === 'delete') {
          loadSnapshot({ fresh: true }).catch(() => {})
          onClose()
          return ''
        }
        refreshAll()
        return first?.skipped || message
      },
    })

  let body
  if (error) {
    body = <div css={emptyStateStyle}>{error.status === 404 ? 'This post no longer exists.' : error.message}</div>
  } else if (!post) {
    body = <div css={css`min-height: 50vh;`} aria-busy={loading ? 'true' : undefined} />
  } else {
    body = (
      <>
        <h2
          css={css`
            display: flex;
            align-items: baseline;
            gap: 0.55rem;
            font-size: 1.3rem;
            font-weight: 500;
            line-height: 1.3;
            color: var(--grey-5);
            letter-spacing: -0.01em;
            overflow-wrap: anywhere;
          `}
        >
          {post.dotColor && (
            <span
              aria-hidden="true"
              css={css`
                width: 9px;
                height: 9px;
                border-radius: 50%;
                background: ${post.dotColor};
                flex-shrink: 0;
                transform: translateY(-2px);
              `}
            />
          )}
          {post.title || 'Untitled'}
        </h2>

        <div css={bylineStyle}>
          {author ? (
            <button type="button" css={[linkButtonStyle, css`gap: 0.4rem; border-bottom: 0;`]} onClick={() => openWriter(author.id)}>
              <Avatar src={author.photo} seed={author.id} size={18} />
              <span css={css`border-bottom: 1px dotted var(--grey-2);`}>{author.displayName || author.name}</span>
            </button>
          ) : (
            <span>No writer</span>
          )}
          <span className="sep">/</span>
          <span>Edited {fmtDate(post.lastEdited)}</span>
          <span className="sep">/</span>
          <span>{plural(post.words, 'word')}</span>
          <span className="sep">/</span>
          <span>{plural(post.views, 'view')}</span>
          {post.likes > 0 && (
            <>
              <span className="sep">/</span>
              <span>{plural(post.likes, 'like')}</span>
            </>
          )}
        </div>

        <div css={css`display: flex; flex-direction: column; gap: 0.5rem; margin-top: 1rem;`}>
          {post.takenDown && !post.takenDown.signed && (
            <Notice tone="warn" title="Takedown mark not made by the console">
              {post.takenDown.reason || 'No reason given.'}
              <span css={noteStyle}>It isn’t signed, so it isn’t enforced. Take the post down to make it real, or clear the mark.</span>
            </Notice>
          )}
          {post.takenDown?.signed && !post.published && (
            <Notice tone="danger" title={`Taken down ${fmtDate(post.takenDown.at)}`}>
              {post.takenDown.reason || 'No reason given.'}
              <span css={noteStyle}>The writer can’t publish it until you restore it.</span>
            </Notice>
          )}
          {post.takenDown?.signed && post.published && (
            <Notice tone="warn" title="Live again after a takedown">
              It was taken down ({post.takenDown.reason || 'no reason'}) but someone set it live outside the app. Take it down again or put it live to clear this.
            </Notice>
          )}
          {post.status === 'flagged' && post.moderation && (
            <Notice tone="warn" title={`Flagged by AI moderation: ${post.moderation.category}`}>
              {post.moderation.reason || 'No reason given.'}
              {post.moderation.at ? ` (${fmtDate(post.moderation.at)})` : ''}
            </Notice>
          )}
          {post.held && (
            <Notice title="Held">Off the site while {author ? `@${author.name}` : 'its writer'} is suspended. It comes back if you lift the suspension.</Notice>
          )}
        </div>

        <section css={panelSectionStyle}>
          <h3>Actions</h3>
          <div css={actionRowStyle}>
            {post.status !== 'live' && (
              <DsButton size="sm" onClick={() => act('live', {}, 'It’s live. Nobody was emailed.')} disabled={Boolean(action.busy)}>
                {action.busy === 'live' ? 'Working…' : 'Put live'}
              </DsButton>
            )}
            {post.published && (
              <DsButton size="sm" variant="outline" onClick={() => act('unpublish', {}, 'Back to a draft. The writer can publish it again.')} disabled={Boolean(action.busy)}>
                {action.busy === 'unpublish' ? 'Working…' : 'Unpublish'}
              </DsButton>
            )}
            {post.takenDown && (
              <DsButton size="sm" variant="outline" onClick={() => act('restore', {}, 'Restored.')} disabled={Boolean(action.busy)}>
                {action.busy === 'restore' ? 'Working…' : post.takenDown.signed ? 'Restore' : 'Clear mark'}
              </DsButton>
            )}
            {!post.takenDown?.signed && (
              <DsButton size="sm" variant="outline" onClick={() => setStep('takedown')} disabled={Boolean(action.busy)} aria-expanded={step === 'takedown'}>
                Take down…
              </DsButton>
            )}
            <DsButton size="sm" variant="outline" onClick={() => act('check')} disabled={Boolean(action.busy)}>
              {action.busy === 'check' ? 'Asking…' : 'Check with AI'}
            </DsButton>
            {post.shareToken && (
              <DsButton size="sm" variant="outline" onClick={() => act('unshare', {}, 'The draft link no longer works.')} disabled={Boolean(action.busy)}>
                Turn off draft link
              </DsButton>
            )}
            <DsButton size="sm" variant="destructive" onClick={() => setStep('delete')} disabled={Boolean(action.busy)} aria-expanded={step === 'delete'}>
              Delete…
            </DsButton>
          </div>

          {step === 'takedown' && (
            <ConfirmStep
              title="Take this post down"
              text="It leaves the site at once, and the writer can’t publish it again until you restore it. They see your reason when they try."
              reasonLabel="Reason"
              reasonPlaceholder="e.g. Spam: links to a betting site"
              confirmLabel="Take down"
              busy={action.busy === 'takedown'}
              onConfirm={({ reason }) => act('takedown', { reason }, 'Taken down.')}
              onCancel={() => setStep(null)}
            />
          )}
          {step === 'delete' && (
            <ConfirmStep
              danger
              title="Delete this post for good"
              text="It’s removed from the database and from the writer’s list. This can’t be undone."
              requireText="delete"
              confirmLabel="Delete for good"
              busy={action.busy === 'delete'}
              onConfirm={() => act('delete')}
              onCancel={() => setStep(null)}
            />
          )}
          <ActionFeedback action={action} />
        </section>

        <section css={panelSectionStyle}>
          <h3>Details</h3>
          <DetailsForm post={post} author={author} onSaved={refreshAll} />
          <p css={[mutedStyle, css`margin-top: 0.9rem;`]}>
            To change what it says, open it in the editor. Any post opens there; it saves as you type.
          </p>
        </section>

        <section css={panelSectionStyle}>
          <h3>Preview</h3>
          {post.html ? (
            <div css={previewStyle} data-lenis-prevent dangerouslySetInnerHTML={{ __html: post.html }} />
          ) : (
            <div css={emptyStateStyle}>No content yet.</div>
          )}
        </section>

        <section css={panelSectionStyle}>
          <h3>Info</h3>
          <MetaList
            rows={[
              ['Post ID', <code key="id">{post.id}</code>],
              ['Address', href ? <a href={href} target="_blank" rel="noopener noreferrer">{`bublr.life${href}`}</a> : '—'],
              ['Status', STATUS_LABELS[post.status] || post.status],
              ['Created', fmtDate(post.createdAt, { time: true })],
              ['Last edited', fmtDate(post.lastEdited, { time: true })],
              ['First published', post.announcedAt ? fmtDate(post.announcedAt, { time: true }) : '—'],
              ['Newsletter', post.newsletterSentAt ? `Sent ${fmtDate(post.newsletterSentAt)}` : post.emailSubscribers ? 'Not sent' : 'Web only'],
              post.audio && ['Episode', `${formatDuration(post.audio.duration)}${post.audio.inFeed ? ', in the feed' : ', narrated post'}${post.audio.transcript ? ', transcript' : ''}`],
              post.textDirection && ['Direction', post.textDirection],
              ['Views', fmtNum(post.views)],
            ]}
          />
          {post.shareToken && (
            <div css={css`margin-top: 0.9rem; display: flex; flex-direction: column; gap: 0.4rem;`}>
              <span css={mutedStyle}>Private draft link</span>
              <CopyField value={`${window.location.origin}/draft/${post.shareToken}`} />
            </div>
          )}
        </section>
      </>
    )
  }

  return (
    <Panel
      label={post ? `Post: ${post.title || 'Untitled'}` : 'Post'}
      onClose={onClose}
      header={
        <>
          {post ? <Badge tone={STATUS_TONE[post.status]}>{STATUS_LABELS[post.status] || post.status}</Badge> : <Badge>Post</Badge>}
          {post?.episode && <Badge tone="accent">Episode</Badge>}
          {href && post?.published && (
            <a href={href} target="_blank" rel="noopener noreferrer" css={linkButtonStyle}>
              View <ExternalIcon size={12} />
            </a>
          )}
          {post && (
            <a href={`/dashboard/${post.id}`} target="_blank" rel="noopener noreferrer" css={linkButtonStyle}>
              Open in editor <ExternalIcon size={12} />
            </a>
          )}
        </>
      }
    >
      {body}
    </Panel>
  )
}
