import { requireOwner } from '../../../lib/admin/guard'

/**
 * GET /api/admin/session — is the console open for this caller?
 * 200 for the owner with a recent sign-in, 401 ADMIN_LOCKED for the owner
 * whose sign-in is too old, 404 for everyone else.
 */
export default async function handler(req, res) {
  const owner = await requireOwner(req, res)
  if (!owner) return
  return res.status(200).json({ ok: true, sessionEndsAt: owner.sessionEndsAt })
}
