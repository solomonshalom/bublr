/**
 * Who may use the admin console (/dashboard/admin): the owner of Bublr, and
 * nobody else.
 *
 * The list is in the code on purpose. No environment variable, header or
 * database field can add a name to it, so widening it takes a commit that
 * shows up in the history. A Firebase uid is not a secret (it's the key of
 * the owner's public user document); what proves the caller *is* that uid is
 * the Google-signed ID token checked in lib/admin/guard.js.
 *
 * Safe to import in the browser: the dashboard uses it only to decide whether
 * to show the Admin link. Every admin API route checks again on the server.
 */

export const OWNER_UIDS = Object.freeze(['5biApbHLeueOH7tpS4EQeTIFSV93'])

export function isOwnerUid(uid) {
  return typeof uid === 'string' && OWNER_UIDS.includes(uid)
}

// The owner must have really signed in (not just had a token refreshed in an
// old tab) within this long to use the console at all...
export const ADMIN_SESSION_SECONDS = 12 * 60 * 60
// ...and within this long for things that can't be undone (deleting posts or
// accounts), the same window as deleting your own account.
export const ADMIN_DANGER_SECONDS = 10 * 60

export const ADMIN_PATH = '/dashboard/admin'
