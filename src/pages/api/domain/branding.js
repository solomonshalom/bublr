import { firestore } from '../../../lib/firebase'
import { requireSelf } from '../../../lib/server-auth'
import { hasActiveAccess } from '../../../lib/subscription'

// The footer line on a writer's home and posts: POST { userId, footerText }.
// An empty string hides "Made with Bublr" entirely.
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const userId = await requireSelf(req, res, req.body?.userId)
  if (!userId) return

  try {
    const raw = req.body?.footerText
    if (raw !== undefined && raw !== null && typeof raw !== 'string') {
      return res.status(400).json({ error: 'Footer text must be text' })
    }
    // One line of plain text: no control characters, no runs of spaces
    const footerText = String(raw || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()

    // Check if user has subscription access
    const userDoc = await firestore.collection('users').doc(userId).get()
    if (!userDoc.exists) {
      return res.status(404).json({ error: 'User not found' })
    }

    const userData = userDoc.data()
    if (!hasActiveAccess(userData)) {
      return res.status(403).json({ error: 'Custom branding requires an active subscription' })
    }

    // Validate footer text (max 100 characters)
    if (footerText.length > 100) {
      return res.status(400).json({ error: 'Footer text must be 100 characters or less' })
    }

    // Update custom branding
    await firestore.collection('users').doc(userId).update({
      customBranding: {
        footerText,
        updatedAt: new Date().toISOString(),
      },
    })

    return res.status(200).json({
      success: true,
      footerText,
      message: 'Custom branding updated successfully.',
    })
  } catch (error) {
    console.error('Error updating branding:', error)
    return res.status(500).json({ error: 'Failed to update branding' })
  }
}
