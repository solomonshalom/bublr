import firebase, { firestore } from '../firebase'
import { moderateContent } from '../publishing'
import { deleteAccountData, hasRenewingSubscription } from '../delete-account'
import { dropWriterPages } from '../cdn-cache'
import { avatarUrl } from '../avatar'
import { isOwnerUid } from './access'
import { invalidateSnapshot } from './data'
import { recordAdminAction } from './audit'
import { textOf, clip } from './summaries'
import { escapeHtml } from '../escape'
import { canSeal } from '../secret-box'
import { signSuspension, suspensionOf, signTakedown, takedownOf, signHold, isHeldBy } from './marks'

/**
 * What the owner can do from the admin console. Server only; the routes in
 * pages/api/admin check who is asking (lib/admin/guard.js) before calling in.
 *
 * Posts
 *   live       put it on the site now (no moderation, nobody emailed)
 *   unpublish  back to a draft; the writer can publish it again
 *   takedown   off the site with a reason; the writer can't publish it again
 *              until it's restored (lib/publishing.js refuses)
 *   restore    undo a takedown (back to live if it was live)
 *   unshare    turn off its private draft link
 *   check      ask the AI moderation what it thinks (changes nothing)
 *   delete     gone for good (needs a sign-in from the last 10 minutes)
 *
 * Writers
 *   suspend / unsuspend, unpublish-all, profile (name, bio), reset-photo,
 *   delete (the whole account, like the writer deleting it themselves)
 */

export const POST_ACTIONS = ['live', 'unpublish', 'takedown', 'restore', 'unshare', 'check', 'delete']
export const WRITER_ACTIONS = ['suspend', 'unsuspend', 'unpublish-all', 'profile', 'reset-photo', 'delete']
export const DANGEROUS = new Set(['delete'])
export const MAX_BULK = 200
export const MAX_CHECK = 20

const { FieldValue } = firebase.firestore
const nowIso = () => new Date().toISOString()

const CLEAR_TAKEDOWN = {
  takenDownAt: FieldValue.delete(),
  takedownReason: FieldValue.delete(),
  takenDownWasLive: FieldValue.delete(),
  takedownSig: FieldValue.delete(),
}
const CLEAR_HOLD = { heldBySuspension: FieldValue.delete(), holdSig: FieldValue.delete() }

export class AdminActionError extends Error {
  constructor(message, status = 400, code = 'BAD_REQUEST') {
    super(message)
    this.status = status
    this.code = code
  }
}

const cleanReason = value => clip(String(value || '').replace(/\s+/g, ' ').trim(), 500)

async function dropPagesOf(uids) {
  await Promise.allSettled([...new Set(uids.filter(Boolean))].map(uid => dropWriterPages(uid)))
}

/* ------------------------------------------------------------------ posts */

async function applyToPost(id, action, { reason }) {
  const ref = firestore.collection('posts').doc(id)
  const snap = await ref.get()
  if (!snap.exists) return { id, ok: false, error: 'Post not found' }
  const post = snap.data() || {}
  const base = { id, ok: true, author: post.author || '', title: clip(textOf(post.title) || 'Untitled', 160) }

  switch (action) {
    case 'live':
      await ref.update({
        published: true,
        moderationCategory: 'none',
        moderatedAt: nowIso(),
        moderationReason: FieldValue.delete(),
        ...CLEAR_TAKEDOWN,
        ...CLEAR_HOLD,
      })
      return base
    case 'unpublish':
      if (post.published !== true) return { ...base, skipped: 'Already off the site' }
      await ref.update({ published: false })
      return base
    case 'takedown': {
      // A second takedown keeps what the first (real) one saw
      const earlier = takedownOf(post, id)
      const wasLive = earlier?.signed ? earlier.wasLive : post.published === true
      const at = nowIso()
      const why = reason || 'Removed by Bublr'
      await ref.update({
        published: false,
        takenDownAt: at,
        takedownReason: why,
        takenDownWasLive: wasLive,
        takedownSig: signTakedown(id, at, why, wasLive),
        // Its private draft link stops working too
        shareToken: FieldValue.delete(),
      })
      return base
    }
    case 'restore': {
      const takedown = takedownOf(post, id)
      if (!takedown) return { ...base, skipped: 'Not taken down' }
      // Only a takedown the console made can put a post back up; a forged
      // one is just cleared
      await ref.update({ ...CLEAR_TAKEDOWN, ...(takedown.signed && takedown.wasLive ? { published: true } : {}) })
      return takedown.signed ? base : { ...base, skipped: 'The takedown wasn’t the console’s; cleared it and left the post off the site' }
    }
    case 'unshare':
      if (!post.shareToken) return { ...base, skipped: 'No draft link' }
      await ref.update({ shareToken: FieldValue.delete() })
      return base
    case 'check': {
      const verdict = await moderateContent(post.title, post.content)
      return {
        ...base,
        verdict: {
          flag: Boolean(verdict?.shouldUnpublish),
          category: String(verdict?.category || 'none'),
          reason: clip(String(verdict?.reason || ''), 300),
        },
      }
    }
    case 'delete':
      await ref.delete()
      if (post.author) {
        await firestore
          .collection('users')
          .doc(post.author)
          .update({ posts: FieldValue.arrayRemove(id) })
          .catch(() => {})
      }
      return base
    default:
      return { id, ok: false, error: 'Unknown action' }
  }
}

/**
 * Run one action on up to MAX_BULK posts. Each post succeeds or fails on its
 * own; the result lists both.
 */
export async function runPostAction({ by, action, ids, reason }) {
  if (!POST_ACTIONS.includes(action)) throw new AdminActionError('Unknown action')
  const list = [...new Set((Array.isArray(ids) ? ids : [ids]).filter(id => typeof id === 'string' && id && id.length <= 200 && !id.includes('/')))]
  if (list.length === 0) throw new AdminActionError('Choose at least one post')
  if (list.length > MAX_BULK) throw new AdminActionError(`At most ${MAX_BULK} posts at a time`)
  // Each check is a call to the moderation model; more would outlast the request
  if (action === 'check' && list.length > MAX_CHECK) throw new AdminActionError(`Check at most ${MAX_CHECK} posts at a time`)
  const why = cleanReason(reason)
  if (action === 'takedown' && !why) throw new AdminActionError('Say why it’s coming down (the writer sees this)')
  if (action === 'takedown' && !canSeal()) throw new AdminActionError('INTEGRATIONS_SECRET isn’t set, so takedowns can’t be signed', 500, 'NO_SECRET')

  const results = []
  // A few at a time: plenty fast, and gentle on Firestore and the moderation API
  const CHUNK = action === 'check' ? 4 : 20
  for (let i = 0; i < list.length; i += CHUNK) {
    const chunk = await Promise.all(
      list.slice(i, i + CHUNK).map(id =>
        applyToPost(id, action, { reason: why }).catch(error => ({ id, ok: false, error: error?.message || 'Failed' }))
      )
    )
    results.push(...chunk)
  }

  if (action !== 'check') {
    invalidateSnapshot()
    const done = results.filter(r => r.ok && !r.skipped)
    if (done.length) {
      await dropPagesOf(done.map(r => r.author))
      await recordAdminAction({
        by,
        action: `post.${action}`,
        targets: done.map(r => ({ kind: 'post', id: r.id, label: r.title })),
        subjects: done.map(r => r.author),
        reason: why,
      })
    }
  }

  return {
    action,
    ok: results.filter(r => r.ok).length,
    failed: results.filter(r => !r.ok).length,
    results: results.map(({ author, ...rest }) => rest),
  }
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const HEX = /^#[0-9a-f]{6}$/i

/** Edit a post's title, slug, excerpt or colour. Content is edited in the editor. */
export async function updatePost({ by, id, patch }) {
  if (typeof id !== 'string' || !id || id.includes('/')) throw new AdminActionError('Which post?')
  const ref = firestore.collection('posts').doc(id)
  const snap = await ref.get()
  if (!snap.exists) throw new AdminActionError('Post not found', 404, 'NOT_FOUND')
  const post = snap.data() || {}
  const input = patch && typeof patch === 'object' ? patch : {}
  const update = {}

  // Titles and excerpts are stored the way the editor writes them: the inside
  // of one paragraph, as HTML. The console edits plain text, escaped here.
  if (input.title !== undefined) {
    const title = String(input.title).replace(/\s+/g, ' ').trim()
    if (title.length > 300) throw new AdminActionError('Titles can be up to 300 characters')
    update.title = escapeHtml(title)
  }
  if (input.excerpt !== undefined) {
    const excerpt = String(input.excerpt).replace(/\s+/g, ' ').trim()
    if (excerpt.length > 500) throw new AdminActionError('Excerpts can be up to 500 characters')
    update.excerpt = escapeHtml(excerpt)
  }
  if (input.dotColor !== undefined) {
    const color = String(input.dotColor).trim()
    if (color && !HEX.test(color)) throw new AdminActionError('Colours are hex, like #4D96FF')
    update.dotColor = color ? color.toUpperCase() : FieldValue.delete()
  }
  if (input.slug !== undefined) {
    const slug = String(input.slug).trim().toLowerCase()
    if (!SLUG.test(slug) || slug.length > 120) throw new AdminActionError('Slugs use a–z, 0–9 and single dashes')
    if (slug !== post.slug) {
      const mine = await firestore.collection('posts').where('author', '==', post.author || '').get()
      if (mine.docs.some(doc => doc.id !== id && doc.data()?.slug === slug)) {
        throw new AdminActionError('This writer already has a post at that address', 409, 'SLUG_TAKEN')
      }
      update.slug = slug
    }
  }

  if (Object.keys(update).length === 0) throw new AdminActionError('Nothing to change')
  update.lastEdited = firebase.firestore.Timestamp.now()
  await ref.update(update)
  invalidateSnapshot()
  await dropPagesOf([post.author])
  await recordAdminAction({
    by,
    action: 'post.edit',
    targets: [{ kind: 'post', id, label: clip(textOf(update.title ?? post.title) || 'Untitled', 160) }],
    subjects: [post.author],
    detail: { fields: Object.keys(update).filter(k => k !== 'lastEdited') },
  })
  return { ok: true, fields: Object.keys(update).filter(k => k !== 'lastEdited'), slug: update.slug || post.slug }
}

/* ---------------------------------------------------------------- writers */

async function postsOf(uid) {
  const snap = await firestore.collection('posts').where('author', '==', uid).get()
  return snap.docs
}

export async function runWriterAction({ by, id, action, reason, fields, confirm }) {
  if (!WRITER_ACTIONS.includes(action)) throw new AdminActionError('Unknown action')
  if (typeof id !== 'string' || !id || id.includes('/')) throw new AdminActionError('Which writer?')
  if (isOwnerUid(id) && ['suspend', 'unpublish-all', 'delete'].includes(action)) {
    throw new AdminActionError('That’s your own account', 400, 'OWN_ACCOUNT')
  }

  const ref = firestore.collection('users').doc(id)
  const snap = await ref.get()
  if (!snap.exists) throw new AdminActionError('Writer not found', 404, 'NOT_FOUND')
  const user = snap.data() || {}
  const label = `@${user.name || id}`
  const why = cleanReason(reason)
  let result = { ok: true }
  let detail = null

  switch (action) {
    case 'suspend': {
      if (!why) throw new AdminActionError('Say why (it’s shown to the writer when they try to publish)')
      if (!canSeal()) throw new AdminActionError('INTEGRATIONS_SECRET isn’t set, so suspensions can’t be signed', 500, 'NO_SECRET')
      // Suspending again (a new reason, or finishing a run that stopped
      // halfway) keeps the original time, so the posts it already holds stay its own
      const current = suspensionOf(user, id)
      const at = current?.signed && current.at ? current.at : Date.now()
      await ref.update({
        suspended: true,
        suspendedAt: firebase.firestore.Timestamp.fromDate(new Date(at)),
        suspensionReason: why,
        suspensionSig: signSuspension(id, at, why),
      })
      const live = (await postsOf(id)).filter(doc => doc.data()?.published === true)
      await Promise.all(live.map(doc => doc.ref.update({ published: false, heldBySuspension: true, holdSig: signHold(doc.id, id, at) })))
      result = { ok: true, postsHeld: live.length }
      detail = { postsHeld: live.length }
      break
    }
    case 'unsuspend': {
      const current = suspensionOf(user, id)
      await ref.update({
        suspended: FieldValue.delete(),
        suspendedAt: FieldValue.delete(),
        suspensionReason: FieldValue.delete(),
        suspensionSig: FieldValue.delete(),
      })
      const held = (await postsOf(id)).filter(doc => doc.data()?.heldBySuspension === true)
      // Only posts this (signed) suspension held go back up, and not ones that
      // were also taken down on their own. Anything else just loses the mark.
      let restored = 0
      await Promise.all(
        held.map(doc => {
          const data = doc.data() || {}
          const back = Boolean(current?.signed) && isHeldBy(data, doc.id, id, current.at) && !data.takenDownAt
          if (back) restored++
          return doc.ref.update({ ...CLEAR_HOLD, ...(back ? { published: true } : {}) })
        })
      )
      result = { ok: true, postsRestored: restored }
      detail = { postsRestored: restored }
      break
    }
    case 'unpublish-all': {
      const live = (await postsOf(id)).filter(doc => doc.data()?.published === true)
      await Promise.all(live.map(doc => doc.ref.update({ published: false })))
      result = { ok: true, postsUnpublished: live.length }
      detail = { postsUnpublished: live.length }
      break
    }
    case 'profile': {
      const input = fields && typeof fields === 'object' ? fields : {}
      const update = {}
      if (input.displayName !== undefined) {
        const name = String(input.displayName).replace(/\s+/g, ' ').trim()
        if (!name || name.length > 80) throw new AdminActionError('Names are 1 to 80 characters')
        update.displayName = name
      }
      if (input.about !== undefined) {
        const about = String(input.about).trim()
        if (about.length > 2000) throw new AdminActionError('Bios can be up to 2000 characters')
        update.about = about
      }
      if (Object.keys(update).length === 0) throw new AdminActionError('Nothing to change')
      await ref.update(update)
      detail = { fields: Object.keys(update) }
      break
    }
    case 'reset-photo':
      await ref.update({ photo: avatarUrl(id) })
      break
    case 'delete': {
      if (String(confirm || '').trim().toLowerCase() !== String(user.name || id).toLowerCase()) {
        throw new AdminActionError(`Type ${user.name || id} to confirm`, 400, 'CONFIRMATION_REQUIRED')
      }
      if (hasRenewingSubscription(user)) {
        throw new AdminActionError(
          'Their subscription would renew. Cancel it in Creem first so they aren’t charged with no account left.',
          409,
          'SUBSCRIPTION_ACTIVE'
        )
      }
      const deleted = await deleteAccountData(id)
      invalidateSnapshot()
      await dropPagesOf([id])
      // Deleting the account removed every entry about them; this one names nobody
      await recordAdminAction({
        by,
        action: 'writer.delete',
        targets: [{ kind: 'writer', id: '', label: 'A deleted account' }],
        detail: { posts: deleted.posts },
      })
      return { ok: true, posts: deleted.posts }
    }
    default:
      throw new AdminActionError('Unknown action')
  }

  invalidateSnapshot()
  await dropPagesOf([id])
  await recordAdminAction({
    by,
    action: `writer.${action}`,
    targets: [{ kind: 'writer', id, label }],
    subjects: [id],
    reason: why,
    detail,
  })
  return result
}
