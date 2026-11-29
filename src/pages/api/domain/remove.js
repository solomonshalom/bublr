import { requireSelf } from '../../../lib/server-auth'
import { DomainError, disconnectDomain } from '../../../lib/custom-domains-server'

/** Disconnect the writer's domain (and its www twin): POST { userId }. */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const userId = await requireSelf(req, res, req.body?.userId)
  if (!userId) return

  try {
    const { removed } = await disconnectDomain(userId)
    return res.status(200).json({ success: true, removed, message: 'Domain has been removed successfully.' })
  } catch (error) {
    if (error instanceof DomainError) {
      return res.status(error.status).json({ error: error.message, code: error.code })
    }
    console.error('Error removing domain:', error)
    return res.status(500).json({ error: 'Failed to remove domain' })
  }
}
