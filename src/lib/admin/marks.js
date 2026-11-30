import { signValues, verifyValues } from '../secret-box'
import { toMillis } from '../timestamps'

/**
 * Signatures on what the admin console marks: a suspended writer, a post
 * taken down, a post held while its writer is suspended. Server only.
 *
 * These marks sit in user and post documents, which anyone can write with the
 * public Firestore config. So each one carries an HMAC over what it says
 * (lib/secret-box.js, keyed by INTEGRATIONS_SECRET), and only signed marks
 * count: a forged `suspended: true` hides nobody's profile and speaks for
 * nobody, and lifting a forged suspension brings back nothing it didn't hold.
 */

const ms = value => {
  const n = toMillis(value)
  return n == null ? '' : n
}

/* ------------------------------------------------------------ suspensions */

export function signSuspension(uid, at, reason) {
  return signValues('admin-suspension', [uid, at, reason || ''])
}

/**
 * The writer's suspension as stored, or null if there is none.
 * `signed` says whether the console put it there (only then is it enforced).
 */
export function suspensionOf(user, uid) {
  if (!user || user.suspended !== true) return null
  const at = ms(user.suspendedAt)
  const reason = typeof user.suspensionReason === 'string' ? user.suspensionReason : ''
  const signed = Boolean(uid) && verifyValues('admin-suspension', [uid, at, reason], user.suspensionSig)
  return { at: at === '' ? null : at, reason, signed }
}

/** Whether the writer is suspended by the console. */
export function isSuspended(user, uid = user?.id) {
  return suspensionOf(user, uid)?.signed === true
}

/* -------------------------------------------------------------- takedowns */

export function signTakedown(postId, at, reason, wasLive) {
  return signValues('admin-takedown', [postId, at, reason || '', wasLive === true])
}

export function takedownOf(post, postId) {
  if (!post || !post.takenDownAt) return null
  const at = String(post.takenDownAt)
  const reason = typeof post.takedownReason === 'string' ? post.takedownReason : ''
  const wasLive = post.takenDownWasLive === true
  const signed = Boolean(postId) && verifyValues('admin-takedown', [postId, at, reason, wasLive], post.takedownSig)
  return { at, reason, wasLive, signed }
}

/** Whether the console took this post down. */
export function isTakenDown(post, postId) {
  return takedownOf(post, postId)?.signed === true
}

/* ------------------------------------------------------------------ holds */

// A hold belongs to one suspension (its time), so lifting it restores only
// the posts that suspension took down.
export function signHold(postId, uid, suspendedAt) {
  return signValues('admin-hold', [postId, uid, suspendedAt])
}

export function isHeldBy(post, postId, uid, suspendedAt) {
  if (!post || post.heldBySuspension !== true) return false
  return verifyValues('admin-hold', [postId, uid, suspendedAt], post.holdSig)
}
