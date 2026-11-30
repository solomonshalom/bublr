import { requireOwner, body } from '../../../lib/admin/guard'
import { getWriterDetail } from '../../../lib/admin/details'
import { runWriterAction, AdminActionError, DANGEROUS } from '../../../lib/admin/actions'

/**
 * GET  /api/admin/writer?id=<uid>                         one writer, with their posts
 * POST /api/admin/writer { id, action, reason?, fields?, confirm? }
 *   suspend | unsuspend | unpublish-all | profile | reset-photo | delete
 *   Deleting an account needs a sign-in from the last 10 minutes and their
 *   username typed as `confirm`.
 */
export default async function handler(req, res) {
  const input = req.method === 'POST' ? body(req) : {}
  const owner = await requireOwner(req, res, { methods: ['GET', 'POST'], danger: DANGEROUS.has(input.action) })
  if (!owner) return

  if (req.method === 'GET') {
    const id = typeof req.query?.id === 'string' ? req.query.id : ''
    if (!id || id.includes('/')) return res.status(400).json({ error: 'Which writer?' })
    try {
      const detail = await getWriterDetail(id)
      if (!detail) return res.status(404).json({ error: 'Writer not found', code: 'NOT_FOUND' })
      return res.status(200).json(detail)
    } catch (error) {
      console.error('[admin] writer detail failed:', error)
      return res.status(500).json({ error: 'Couldn’t load the writer.' })
    }
  }

  try {
    const { id, action, reason, fields, confirm } = input
    const result = await runWriterAction({ by: owner.uid, id, action, reason, fields, confirm })
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof AdminActionError) return res.status(error.status).json({ error: error.message, code: error.code })
    console.error('[admin] writer action failed:', error)
    return res.status(500).json({ error: 'Something went wrong. Refresh to see what changed.' })
  }
}
