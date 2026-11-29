import { requireSelf } from '../../../lib/server-auth'
import { DomainError, recentReport, refreshDomain } from '../../../lib/custom-domains-server'

/**
 * Check the writer's domain now: POST { userId }. Asks Vercel to verify it,
 * reads the DNS records straight from the domain's nameservers, checks HTTPS,
 * saves the outcome and returns everything the dashboard shows (each record
 * with what we found, problems with fixes, the DNS provider). The dashboard
 * polls this while a domain is pending; calls within a few seconds of each
 * other get the same answer.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const userId = await requireSelf(req, res, req.body?.userId)
  if (!userId) return

  try {
    const report = recentReport(userId) || (await refreshDomain(userId, { full: true }))
    if (!report.domain) return res.status(400).json({ error: 'No domain configured', code: 'no-domain' })

    const verified = report.status === 'verified'
    return res.status(200).json({
      success: true,
      verified,
      ...report,
      message: report.live
        ? `${report.display} is live.`
        : verified && report.https === 'pending'
          ? 'DNS is set. Your HTTPS certificate is on its way; this usually takes a minute or two.'
          : verified
            ? 'Your domain is connected, but something in its DNS needs fixing. See below.'
            : 'Not connected yet. The records below show what’s still missing.',
    })
  } catch (error) {
    if (error instanceof DomainError) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.extra })
    }
    console.error('Error verifying domain:', error)
    return res.status(500).json({ error: 'We couldn’t check your domain just now. Try again in a minute.' })
  }
}
