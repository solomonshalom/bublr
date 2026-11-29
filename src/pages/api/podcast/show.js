import { firestore } from '../../../lib/firebase'
import { cleanEmail, podcastForSaving } from '../../../lib/podcast'
import { signShow } from '../../../lib/podcast-trust'
import { isRateLimited } from '../../../lib/rate-limit'
import { requireAuth } from '../../../lib/server-auth'

/**
 * Save the writer's show from the Podcast page, signed, so the feed can
 * trust its sensitive settings (lib/podcast-trust.js).
 *
 * PUT { podcast, podcastEmail, sectionTitle }
 */
export default async function handler(req, res) {
  if (req.method !== 'PUT') {
    res.setHeader('Allow', 'PUT')
    return res.status(405).json({ error: 'Method not allowed' })
  }
  const uid = await requireAuth(req, res)
  if (!uid) return
  if (isRateLimited(`podcast-show:${uid}`, { max: 120, windowMs: 60 * 1000 })) {
    return res.status(429).json({ error: 'Saving too often. Give it a moment.' })
  }

  const body = req.body || {}
  const podcast = podcastForSaving(body.podcast)
  const email = cleanEmail(body.podcastEmail)
  const update = {
    podcast,
    podcastEmail: email,
    podcastSig: signShow(uid, podcast, email),
  }
  if (typeof body.sectionTitle === 'string') update.podcastSectionTitle = body.sectionTitle.trim().slice(0, 40)

  try {
    await firestore.collection('users').doc(uid).update(update)
    return res.status(200).json({ ok: true, signed: Boolean(update.podcastSig) })
  } catch (error) {
    console.error('Saving the podcast failed:', error)
    return res.status(500).json({ error: 'Couldn’t save. Try again.' })
  }
}
