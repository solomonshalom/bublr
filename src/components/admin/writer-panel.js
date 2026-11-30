/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useMemo, useState } from 'react'

import DsButton from '../dashboard/ds-button'
import { DsInput, DsTextarea } from '../dashboard/ds-input'
import { isOwnerUid } from '../../lib/admin/access'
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
  fmtRelative,
  plural,
  panelSectionStyle,
  actionRowStyle,
  linkButtonStyle,
  emptyStateStyle,
  mutedStyle,
} from './admin-ui'

/**
 * One writer: who they are, what they pay for, what's connected, their
 * posts, and what the owner can do about them (suspend, unpublish, fix their
 * name or bio, delete the account).
 */

const STATUS_TONE = { live: 'live', flagged: 'flagged', removed: 'removed', held: 'held' }

const statRowStyle = css`
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.4rem;
  margin-top: 1.1rem;
  background: var(--accent-bg-strong);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 0.4rem;

  @media (max-width: 480px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  div {
    background: var(--grey-1);
    border: 1px solid var(--border);
    border-radius: 7px;
    padding: 0.55rem 0.65rem;
    box-shadow: var(--chord-shadow-sm);
    min-width: 0;
  }
  b {
    display: block;
    font-size: 1.05rem;
    font-weight: 500;
    color: var(--grey-5);
    font-variant-numeric: tabular-nums;
  }
  span {
    font-size: 0.68rem;
    color: var(--grey-3);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
`

const postRowStyle = css`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  width: 100%;
  padding: 0.6rem 0.4rem;
  margin: 0 -0.4rem;
  background: none;
  border: 0;
  border-bottom: 1px dashed var(--border-dashed);
  font: inherit;
  text-align: left;
  cursor: pointer;
  border-radius: 0;
  transition: background 120ms ease;

  &:hover,
  &:focus-visible {
    background: var(--accent-soft);
    outline: none;
  }
`

const fieldLabel = css`
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--grey-4);
`

function ProfileForm({ writer, onSaved }) {
  const initial = useMemo(() => ({ displayName: writer.displayName || '', about: writer.aboutRaw || '' }), [writer.displayName, writer.aboutRaw])
  const [form, setForm] = useState(initial)
  const action = useAdminAction()
  useEffect(() => setForm(initial), [initial])
  const changed = Object.keys(form).filter(key => form[key] !== initial[key])

  const save = event => {
    event.preventDefault()
    if (!changed.length) return
    const fields = {}
    for (const key of changed) fields[key] = form[key]
    action.run('profile', () => adminRequest('/api/admin/writer', { method: 'POST', body: { id: writer.id, action: 'profile', fields } }), {
      done: () => {
        onSaved()
        return 'Saved.'
      },
    })
  }

  return (
    <form onSubmit={save} css={css`display: flex; flex-direction: column; gap: 0.9rem;`}>
      <label css={fieldLabel}>
        Name
        <DsInput value={form.displayName} onChange={e => setForm(p => ({ ...p, displayName: e.target.value }))} maxLength={80} />
      </label>
      <label css={fieldLabel}>
        Bio
        <DsTextarea value={form.about} onChange={e => setForm(p => ({ ...p, about: e.target.value }))} maxLength={2000} rows={3} css={css`min-height: 4.5rem;`} />
      </label>
      <div css={css`display: flex; align-items: center; gap: 0.6rem;`}>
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

function planLine(writer) {
  const plan = writer.plan
  if (!plan) return 'Free'
  const name = plan.tier === 'shop' ? 'Pro + Shop' : 'Pro'
  if (!plan.active) return `${name}, ended`
  if (plan.cancelAtPeriodEnd) return `${name}, ends ${fmtDate(plan.periodEnd)}`
  return `${name}, renews ${fmtDate(plan.periodEnd)}`
}

export default function WriterPanel({ id, onClose }) {
  const { data, loading, error, reload } = useAdminResource(`/api/admin/writer?id=${encodeURIComponent(id)}`)
  const { openPost } = useAdminNav()
  const action = useAdminAction()
  const [step, setStep] = useState(null) // 'suspend' | 'unpublish' | 'delete'

  const writer = data?.writer
  const posts = data?.posts || []
  const own = isOwnerUid(id)

  const refreshAll = () => {
    reload()
    loadSnapshot({ fresh: true }).catch(() => {})
  }

  const act = (name, extra, message) =>
    action.run(name, () => adminRequest('/api/admin/writer', { method: 'POST', body: { id, action: name, ...extra } }), {
      done: result => {
        setStep(null)
        if (name === 'delete') {
          loadSnapshot({ fresh: true }).catch(() => {})
          onClose()
          return ''
        }
        refreshAll()
        return typeof message === 'function' ? message(result) : message
      },
    })

  let body
  if (error) {
    body = <div css={emptyStateStyle}>{error.status === 404 ? 'This account no longer exists.' : error.message}</div>
  } else if (!writer) {
    body = <div css={css`min-height: 50vh;`} aria-busy={loading ? 'true' : undefined} />
  } else {
    const profileHref = `/${encodeURIComponent(writer.name)}`
    body = (
      <>
        <div css={css`display: flex; align-items: center; gap: 0.85rem;`}>
          <Avatar src={writer.photo} seed={writer.id} size={52} />
          <div css={css`min-width: 0;`}>
            <h2 css={css`font-size: 1.2rem; font-weight: 500; color: var(--grey-5); line-height: 1.3; overflow-wrap: anywhere;`}>
              {writer.displayName || writer.name}
            </h2>
            <div css={css`display: flex; flex-wrap: wrap; gap: 0.3rem 0.5rem; font-size: 0.82rem; color: var(--grey-3); margin-top: 0.2rem;`}>
              <span>@{writer.name}</span>
              {writer.email && (
                <>
                  <span css={css`color: var(--grey-2);`}>/</span>
                  <a href={`mailto:${writer.email}`} css={linkButtonStyle}>
                    {writer.email}
                  </a>
                </>
              )}
            </div>
          </div>
        </div>

        <div css={css`display: flex; flex-wrap: wrap; gap: 0.35rem; margin-top: 0.85rem;`}>
          {own && <Badge tone="accent">You</Badge>}
          {writer.suspended && (writer.suspended.signed ? <Badge tone="danger">Suspended</Badge> : <Badge tone="warn">Unsigned suspension</Badge>)}
          {writer.plan && <Badge tone={writer.plan.active ? 'ok' : undefined}>{writer.plan.tier === 'shop' ? 'Pro + Shop' : 'Pro'}</Badge>}
          {writer.domain && <Badge tone={writer.domain.status === 'verified' ? 'ok' : 'warn'}>{writer.domain.domain}</Badge>}
          {writer.onboarded && <Badge>Onboarded</Badge>}
          {writer.apiKeys > 0 && <Badge>{plural(writer.apiKeys, 'API key')}</Badge>}
        </div>

        <div css={statRowStyle}>
          <div>
            <b>{fmtNum(writer.posts)}</b>
            <span>Posts</span>
          </div>
          <div>
            <b>{fmtNum(writer.live)}</b>
            <span>Live</span>
          </div>
          <div>
            <b>{fmtNum(writer.views)}</b>
            <span>Views</span>
          </div>
          <div>
            <b>{fmtNum(writer.subscribers)}</b>
            <span>Readers</span>
          </div>
          <div>
            <b>{fmtNum(writer.followers)}</b>
            <span>Followers</span>
          </div>
        </div>

        {writer.suspended && !writer.suspended.signed && (
          <div css={css`margin-top: 1rem;`}>
            <Notice tone="warn" title="Marked suspended outside the console">
              {writer.suspended.reason || 'No reason given.'}
              <span css={css`display: block; margin-top: 0.2rem; font-size: 0.78rem; color: var(--grey-3);`}>
                The mark isn’t signed (it was set by hand or by an older tool), so it isn’t enforced: their profile shows and they can publish. Suspend them to make it real, or clear it.
              </span>
            </Notice>
          </div>
        )}
        {writer.suspended?.signed && (
          <div css={css`margin-top: 1rem;`}>
            <Notice tone="danger" title={`Suspended ${fmtDate(writer.suspended.at)}`}>
              {writer.suspended.reason || 'No reason given.'}
              <span css={css`display: block; margin-top: 0.2rem; font-size: 0.78rem; color: var(--grey-3);`}>Their profile is hidden and they can’t publish.</span>
            </Notice>
          </div>
        )}

        <section css={panelSectionStyle}>
          <h3>Actions</h3>
          {own ? (
            <p css={mutedStyle}>This is your own account, so suspending and deleting are off here.</p>
          ) : (
            <div css={actionRowStyle}>
              {writer.suspended?.signed ? (
                <DsButton size="sm" onClick={() => act('unsuspend', {}, r => `Suspension lifted. ${plural(r?.postsRestored || 0, 'post')} back up.`)} disabled={Boolean(action.busy)}>
                  {action.busy === 'unsuspend' ? 'Working…' : 'Lift suspension'}
                </DsButton>
              ) : (
                <DsButton size="sm" variant="outline" onClick={() => setStep('suspend')} disabled={Boolean(action.busy)} aria-expanded={step === 'suspend'}>
                  Suspend…
                </DsButton>
              )}
              {writer.suspended && !writer.suspended.signed && (
                <DsButton size="sm" variant="outline" onClick={() => act('unsuspend', {}, 'Mark cleared.')} disabled={Boolean(action.busy)}>
                  {action.busy === 'unsuspend' ? 'Working…' : 'Clear mark'}
                </DsButton>
              )}
              {writer.live > 0 && (
                <DsButton size="sm" variant="outline" onClick={() => setStep('unpublish')} disabled={Boolean(action.busy)} aria-expanded={step === 'unpublish'}>
                  Unpublish all…
                </DsButton>
              )}
              <DsButton size="sm" variant="outline" onClick={() => act('reset-photo', {}, 'Photo reset to a generated face.')} disabled={Boolean(action.busy)}>
                {action.busy === 'reset-photo' ? 'Working…' : 'Reset photo'}
              </DsButton>
              <DsButton size="sm" variant="destructive" onClick={() => setStep('delete')} disabled={Boolean(action.busy)} aria-expanded={step === 'delete'}>
                Delete account…
              </DsButton>
            </div>
          )}

          {step === 'suspend' && (
            <ConfirmStep
              title={`Suspend @${writer.name}`}
              text="Their profile is hidden, every live post comes off the site, and they can’t publish. Lifting the suspension puts those posts back."
              reasonLabel="Reason"
              reasonPlaceholder="e.g. Posting spam links"
              confirmLabel="Suspend"
              busy={action.busy === 'suspend'}
              onConfirm={({ reason }) => act('suspend', { reason }, r => `Suspended. ${plural(r?.postsHeld || 0, 'post')} taken off the site.`)}
              onCancel={() => setStep(null)}
            />
          )}
          {step === 'unpublish' && (
            <ConfirmStep
              title={`Unpublish all ${plural(writer.live, 'live post')}`}
              text="They go back to drafts. The writer can publish them again."
              confirmLabel="Unpublish all"
              busy={action.busy === 'unpublish-all'}
              onConfirm={() => act('unpublish-all', {}, r => `${plural(r?.postsUnpublished || 0, 'post')} unpublished.`)}
              onCancel={() => setStep(null)}
            />
          )}
          {step === 'delete' && (
            <ConfirmStep
              danger
              title={`Delete @${writer.name}’s account`}
              text="Everything they made goes: posts, drafts, profile, subscribers, API keys, guest book, follows, likes, and their custom domain is released. This can’t be undone. A paid subscription that would renew has to be cancelled in Creem first."
              requireText={writer.name}
              confirmLabel="Delete account"
              busy={action.busy === 'delete'}
              onConfirm={({ confirm }) => act('delete', { confirm })}
              onCancel={() => setStep(null)}
            />
          )}
          <ActionFeedback action={action} />
        </section>

        <section css={panelSectionStyle}>
          <h3>Profile</h3>
          <ProfileForm writer={writer} onSaved={refreshAll} />
        </section>

        <section css={panelSectionStyle}>
          <h3>Posts</h3>
          {posts.length === 0 ? (
            <p css={mutedStyle}>No posts.</p>
          ) : (
            <div>
              {posts.map(post => (
                <button key={post.id} type="button" css={postRowStyle} onClick={() => openPost(post.id)}>
                  {post.status !== 'live' && <Badge tone={STATUS_TONE[post.status]}>{STATUS_LABELS[post.status]}</Badge>}
                  <span css={css`flex: 1; min-width: 0; font-size: 0.88rem; color: var(--grey-4); overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`}>
                    {post.title || 'Untitled'}
                  </span>
                  <span css={css`font-size: 0.75rem; color: var(--grey-3); font-variant-numeric: tabular-nums; white-space: nowrap;`}>
                    {post.views ? `${fmtNum(post.views)} views · ` : ''}
                    {fmtRelative(post.lastEdited)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section css={panelSectionStyle}>
          <h3>Account</h3>
          <MetaList
            rows={[
              ['User ID', <code key="uid">{writer.id}</code>],
              ['Profile', <a key="p" href={profileHref} target="_blank" rel="noopener noreferrer">{`bublr.life${profileHref}`}</a>],
              ['Plan', planLine(writer)],
              writer.subscription && ['Billing', `${writer.subscription.status || 'unknown'}${writer.subscription.lastEventAt ? `, last update ${fmtDate(writer.subscription.lastEventAt)}` : ''}`],
              writer.domainDetail && [
                'Domain',
                `${writer.domainDetail.domain} (${writer.domainDetail.status}${writer.domainDetail.signed ? ', signed' : ', not signed'})${writer.domainDetail.twin ? ` + ${writer.domainDetail.twin}` : ''}`,
              ],
              ['Subscribers', `${fmtNum(writer.subscribers)} confirmed${writer.pendingSubscribers ? `, ${fmtNum(writer.pendingSubscribers)} waiting` : ''}`],
              ['Follows', `${fmtNum(writer.followers)} followers, following ${fmtNum(writer.following)}`],
              ['Last active', writer.lastActive ? fmtDate(writer.lastActive, { time: true }) : '—'],
              ['Onboarding', writer.onboarding ? (writer.onboarding.completedAt ? `Done ${fmtDate(writer.onboarding.completedAt)}` : writer.onboarding.skippedAt ? 'Skipped' : 'Started') : '—'],
              writer.onboarding?.goals?.length > 0 && ['Came for', writer.onboarding.goals.join(', ')],
              ['Look', `${writer.theme} theme, ${writer.layout} layout`],
              [
                'Blocks',
                [
                  writer.blocks.gallery && plural(writer.blocks.gallery, 'album'),
                  writer.blocks.music && plural(writer.blocks.music, 'track'),
                  writer.blocks.places && plural(writer.blocks.places, 'place'),
                  writer.blocks.products && plural(writer.blocks.products, 'product'),
                  writer.blocks.orders && plural(writer.blocks.orders, 'order'),
                  writer.blocks.podcast && 'podcast',
                ]
                  .filter(Boolean)
                  .join(', ') || 'None',
              ],
              [
                'Connected',
                [
                  writer.integrations.payments && `${writer.integrations.payments.provider}${writer.integrations.payments.mode ? ` (${writer.integrations.payments.mode})` : ''}`,
                  writer.integrations.spotify && `Spotify (${writer.integrations.spotify.status})`,
                ]
                  .filter(Boolean)
                  .join(', ') || 'Nothing',
              ],
              writer.apiKeyList.length > 0 && [
                'API keys',
                writer.apiKeyList.map(k => `${k.name}${k.prefix ? ` (${k.prefix}…)` : ''}, ${k.lastUsedAt ? `used ${fmtRelative(k.lastUsedAt)}` : 'never used'}`).join('; '),
              ],
              ['Reading list', plural(writer.readingList, 'post')],
              writer.dangling > 0 && ['Missing posts', `${plural(writer.dangling, 'id')} in their list point at deleted posts`],
            ]}
          />
          {writer.aboutFull && <p css={[mutedStyle, css`margin-top: 0.9rem; white-space: pre-wrap;`]}>{writer.aboutFull}</p>}
        </section>
      </>
    )
  }

  return (
    <Panel
      label={writer ? `Writer: ${writer.displayName || writer.name}` : 'Writer'}
      onClose={onClose}
      header={
        <>
          <Badge>Writer</Badge>
          {writer && (
            <a href={`/${encodeURIComponent(writer.name)}`} target="_blank" rel="noopener noreferrer" css={linkButtonStyle}>
              Profile <ExternalIcon size={12} />
            </a>
          )}
        </>
      }
    >
      {body}
    </Panel>
  )
}
