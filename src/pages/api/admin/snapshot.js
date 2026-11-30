import { requireOwner } from '../../../lib/admin/guard'
import { getSnapshot } from '../../../lib/admin/data'

/**
 * GET /api/admin/snapshot[?fresh=1] — every post and writer, summarized
 * (lib/admin/summaries.js). The console searches, sorts and counts in the
 * browser from this.
 */
export default async function handler(req, res) {
  const owner = await requireOwner(req, res)
  if (!owner) return
  try {
    const snapshot = await getSnapshot({ fresh: req.query?.fresh === '1' })
    return res.status(200).json(snapshot)
  } catch (error) {
    console.error('[admin] snapshot failed:', error)
    return res.status(500).json({ error: 'Couldn’t read the database. Try again.' })
  }
}
