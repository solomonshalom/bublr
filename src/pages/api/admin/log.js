import { requireOwner } from '../../../lib/admin/guard'
import { readAdminLog } from '../../../lib/admin/audit'

/** GET /api/admin/log — the console's sealed record of actions, newest first. */
export default async function handler(req, res) {
  const owner = await requireOwner(req, res)
  if (!owner) return
  try {
    return res.status(200).json(await readAdminLog())
  } catch (error) {
    console.error('[admin] log read failed:', error)
    return res.status(200).json({ entries: [], unreadable: 0, available: false })
  }
}
