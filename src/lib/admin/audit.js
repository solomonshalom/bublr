import crypto from 'crypto'
import { firestore } from '../firebase'
import { seal, open, canSeal } from '../secret-box'

/**
 * The admin console's record of what was done: every action, who it touched
 * and why. Server only.
 *
 * Firestore is readable (and writable) with the public client config, so each
 * entry is sealed (lib/secret-box.js, AES-256-GCM) before it's stored. The seal
 * is bound to the entry's own document id and covers its time and subjects
 * too, so nobody can read an entry, forge one, copy one to make a duplicate,
 * or change when it says it happened. Entries can still be deleted by someone
 * determined, so every action is also written to the server log (Vercel keeps
 * it).
 *
 * `subjects` holds a keyed hash of each writer an entry is about, so deleting
 * an account can remove that writer's entries (forgetAdminSubject) without
 * the log saying in the clear who it's about.
 */

export const ADMIN_LOG_COLLECTION = 'adminLog'
const CONTEXT = 'bublr:admin-log'
const READ_WINDOW = 600

const contextFor = docId => `${CONTEXT}:${docId}`

export function subjectKey(uid) {
  const secret = process.env.INTEGRATIONS_SECRET || ''
  return crypto.createHmac('sha256', secret).update(`admin-log-subject:${uid}`).digest('base64url').slice(0, 32)
}

/**
 * Record one action. Never throws: an action that worked isn't undone because
 * the log couldn't be written. Returns whether the entry was stored.
 *
 * @param {{ by: string, action: string, targets?: {kind:string,id:string,label?:string}[], subjects?: string[], reason?: string, detail?: object }} entry
 */
export async function recordAdminAction({ by, action, targets = [], subjects = [], reason = '', detail = null }) {
  const at = Date.now()
  const list = (Array.isArray(targets) ? targets : []).slice(0, 200).map(t => ({
    kind: String(t.kind || ''),
    id: String(t.id || ''),
    label: String(t.label || '').slice(0, 160),
  }))
  // The server log gets ids only
  console.info('[admin]', JSON.stringify({ at, action, targets: list.slice(0, 50).map(t => `${t.kind}:${t.id}`), count: list.length }))

  if (!canSeal()) return false
  try {
    const keys = [...new Set((Array.isArray(subjects) ? subjects : []).filter(s => typeof s === 'string' && s))]
      .slice(0, 200)
      .map(subjectKey)
    const ref = firestore.collection(ADMIN_LOG_COLLECTION).doc()
    const box = seal(
      JSON.stringify({ id: ref.id, at, subjects: keys, by, action, targets: list, reason: String(reason || '').slice(0, 500), detail }),
      contextFor(ref.id)
    )
    await ref.set({ at, v: 2, subjects: keys, box })
    return true
  } catch (error) {
    console.error('[admin] could not store the log entry:', error?.message || error)
    return false
  }
}

const sameList = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((x, i) => x === b[i])

/**
 * The newest entries, opened. Entries that don't open, or whose id, time or
 * subjects don't match what was sealed (copied, edited, forged), are counted,
 * not shown. Times in the future are skipped, so junk dated years ahead can't
 * push the real entries out of the window.
 */
export async function readAdminLog({ limit = 300, now = Date.now() } = {}) {
  if (!canSeal()) return { entries: [], unreadable: 0, available: false }
  const snapshot = await firestore
    .collection(ADMIN_LOG_COLLECTION)
    .where('at', '<', now + 60 * 1000)
    .orderBy('at', 'desc')
    .limit(READ_WINDOW)
    .get()
  const entries = []
  let unreadable = 0
  for (const doc of snapshot.docs) {
    if (entries.length >= limit) break
    const raw = doc.data() || {}
    const text = open(raw.box, contextFor(doc.id))
    let entry = null
    try {
      entry = text ? JSON.parse(text) : null
    } catch (_) {
      entry = null
    }
    if (!entry || entry.id !== doc.id || entry.at !== raw.at || !sameList(entry.subjects, raw.subjects)) {
      unreadable++
      continue
    }
    const { subjects, ...shown } = entry
    entries.push(shown)
  }
  return { entries, unreadable, available: true }
}

/**
 * Remove every entry about this writer (account deletion), a page at a time.
 * Returns how many went.
 */
export async function forgetAdminSubject(uid, { pages = 20, pageSize = 200 } = {}) {
  if (!uid || !canSeal()) return 0
  const key = subjectKey(uid)
  let removed = 0
  for (let page = 0; page < pages; page++) {
    const snapshot = await firestore
      .collection(ADMIN_LOG_COLLECTION)
      .where('subjects', 'array-contains', key)
      .limit(pageSize)
      .get()
    if (snapshot.empty) break
    await Promise.all(snapshot.docs.map(doc => doc.ref.delete()))
    removed += snapshot.docs.length
    if (snapshot.docs.length < pageSize) break
  }
  return removed
}
