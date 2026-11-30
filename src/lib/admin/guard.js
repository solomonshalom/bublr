import { verifyIdToken, getBearerToken } from '../server-auth'
import { clientIp } from '../rate-limit'
import { isOwnerUid, ADMIN_SESSION_SECONDS, ADMIN_DANGER_SECONDS } from './access'

/**
 * The gate in front of every /api/admin route. Server only.
 *
 * 1. The caller's Firebase ID token must verify (RS256, Google's keys, this
 *    project, not expired: lib/server-auth.js).
 * 2. Its uid must be the owner's (lib/admin/access.js).
 * 3. The owner must have actually signed in recently (`auth_time`, which a
 *    token refresh doesn't move): within 12 hours for the console, within 10
 *    minutes for anything that can't be undone.
 *
 * Anyone else, signed in or not, gets the same 404 a missing route would
 * give, so the routes don't advertise themselves. Responses are never cached.
 *
 *   const owner = await requireOwner(req, res, { methods: ['GET', 'POST'] })
 *   if (!owner) return
 */

// Failed attempts per address (per server instance): after too many, the
// routes stop looking at tokens for a while. A forged token can't get in
// anyway; this just keeps anyone from hammering the routes.
const FAILURE_MAX = 40
const FAILURE_WINDOW_MS = 10 * 60 * 1000
const failures = new Map()

function tooManyFailures(ip, now) {
  const entry = failures.get(ip)
  return Boolean(entry && entry.resetAt > now && entry.count >= FAILURE_MAX)
}

function countFailure(ip, now) {
  if (failures.size > 5000) failures.clear()
  const entry = failures.get(ip)
  if (!entry || entry.resetAt <= now) failures.set(ip, { count: 1, resetAt: now + FAILURE_WINDOW_MS })
  else entry.count++
}

export function _resetAdminFailures() {
  failures.clear()
}

// The uid a token says it's for, unverified (only to decide what to check)
function claimedUid(token) {
  try {
    const payload = JSON.parse(Buffer.from(String(token || '').split('.')[1] || '', 'base64url').toString('utf8'))
    return typeof payload.sub === 'string' ? payload.sub : ''
  } catch (_) {
    return ''
  }
}

function notFound(res) {
  res.status(404).json({ error: 'Not found' })
  return null
}

export async function requireOwner(req, res, { methods = ['GET'], danger = false, now = Date.now() } = {}) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')

  const ip = clientIp(req)
  const token = getBearerToken(req)
  // Someone sharing the owner's address (a café, a phone network) mustn't be
  // able to lock the owner out: a token naming the owner is always checked.
  // Anything else stops here once that address has failed too often.
  if (!isOwnerUid(claimedUid(token)) && tooManyFailures(ip, now)) {
    res.status(429).json({ error: 'Too many requests' })
    return null
  }

  let claims
  try {
    claims = await verifyIdToken(token, { now })
  } catch (_) {
    countFailure(ip, now)
    return notFound(res)
  }

  if (!isOwnerUid(claims.uid)) {
    countFailure(ip, now)
    console.warn('[admin] refused a signed-in non-owner', JSON.stringify({ uid: claims.uid, path: req.url || '' }))
    return notFound(res)
  }

  if (!methods.includes(req.method)) {
    res.setHeader('Allow', methods.join(', '))
    res.status(405).json({ error: 'Method not allowed' })
    return null
  }

  const signedInAt = typeof claims.auth_time === 'number' ? claims.auth_time : 0
  const age = Math.floor(now / 1000) - signedInAt
  const limit = danger ? ADMIN_DANGER_SECONDS : ADMIN_SESSION_SECONDS
  if (age > limit) {
    res.status(401).json({
      error: danger ? 'Sign in again to confirm this.' : 'Sign in again to open the console.',
      code: danger ? 'ADMIN_CONFIRM' : 'ADMIN_LOCKED',
    })
    return null
  }

  return { uid: claims.uid, signedInAt, sessionEndsAt: (signedInAt + ADMIN_SESSION_SECONDS) * 1000 }
}

/** The JSON body of a POST, or {} (Next parses JSON bodies for us). */
export function body(req) {
  return req.body && typeof req.body === 'object' ? req.body : {}
}
