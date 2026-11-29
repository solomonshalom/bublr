import { requireAuth } from '../../../lib/server-auth'
import { dropWriterPages } from '../../../lib/cdn-cache'

// One drop per writer every couple of seconds per instance is plenty (autosave waits 800 ms)
const MIN_GAP_MS = 2000
const lastDrop = new Map()

/**
 * The signed-in writer changed how their pages look (theme, layout…): drop
 * the CDN's cached copies of their pages, so every visitor gets the new look
 * on their next visit. Only ever the caller's own pages.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const uid = await requireAuth(req, res)
  if (!uid) return
  res.setHeader('Cache-Control', 'private, no-store')

  const now = Date.now()
  if (now - (lastDrop.get(uid) || 0) < MIN_GAP_MS) return res.status(200).json({ ok: true, recent: true })
  lastDrop.set(uid, now)
  if (lastDrop.size > 5000) lastDrop.clear()

  const result = await dropWriterPages(uid)
  return res.status(200).json({ ok: result.ok === true })
}
