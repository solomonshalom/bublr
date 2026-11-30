import { requireOwner, body } from '../../../lib/admin/guard'
import { getPostDetail } from '../../../lib/admin/details'
import { updatePost, AdminActionError } from '../../../lib/admin/actions'

/**
 * GET  /api/admin/post?id=<postId>          one post, with its content and writer
 * POST /api/admin/post { id, patch }         edit title, slug, excerpt or colour
 */
export default async function handler(req, res) {
  const owner = await requireOwner(req, res, { methods: ['GET', 'POST'] })
  if (!owner) return

  if (req.method === 'GET') {
    const id = typeof req.query?.id === 'string' ? req.query.id : ''
    if (!id || id.includes('/')) return res.status(400).json({ error: 'Which post?' })
    try {
      const detail = await getPostDetail(id)
      if (!detail) return res.status(404).json({ error: 'Post not found', code: 'NOT_FOUND' })
      return res.status(200).json(detail)
    } catch (error) {
      console.error('[admin] post detail failed:', error)
      return res.status(500).json({ error: 'Couldn’t load the post.' })
    }
  }

  const { id, patch } = body(req)
  try {
    const result = await updatePost({ by: owner.uid, id, patch })
    return res.status(200).json(result)
  } catch (error) {
    if (error instanceof AdminActionError) return res.status(error.status).json({ error: error.message, code: error.code })
    console.error('[admin] post edit failed:', error)
    return res.status(500).json({ error: 'Couldn’t save that.' })
  }
}
