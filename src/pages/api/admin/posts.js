import { requireOwner, body } from '../../../lib/admin/guard'
import { runPostAction, AdminActionError, DANGEROUS } from '../../../lib/admin/actions'

/**
 * POST /api/admin/posts { action, ids: [postId…], reason? }
 * One action on one or many posts (lib/admin/actions.js). Deleting needs a
 * sign-in from the last 10 minutes.
 */
export default async function handler(req, res) {
  const { action, ids, reason } = body(req)
  const owner = await requireOwner(req, res, { methods: ['POST'], danger: DANGEROUS.has(action) })
  if (!owner) return
  try {
    const result = await runPostAction({ by: owner.uid, action, ids, reason })
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof AdminActionError) return res.status(error.status).json({ error: error.message, code: error.code })
    console.error('[admin] post action failed:', error)
    return res.status(500).json({ error: 'Something went wrong. Some posts may have changed; refresh to see.' })
  }
}
