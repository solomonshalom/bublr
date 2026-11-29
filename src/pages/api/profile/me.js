import { requireAuth } from '../../../lib/server-auth'
import { getUserByID } from '../../../lib/db'
import { buildProfileProps } from '../../../lib/profile-props'

/**
 * The signed-in writer's own profile, exactly as visitors get it (same
 * builder as the profile page, only public fields). The dashboard's layout
 * editor renders it so the canvas shows the real sections.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const uid = await requireAuth(req, res)
  if (!uid) return
  res.setHeader('Cache-Control', 'private, no-store')
  try {
    const user = await getUserByID(uid)
    const { props } = await buildProfileProps(user, {})
    return res.status(200).json(props)
  } catch (error) {
    if (error?.code === 'user/not-found') return res.status(404).json({ error: 'No profile yet' })
    console.error('profile/me failed:', error)
    return res.status(500).json({ error: 'Couldn’t load your profile' })
  }
}
