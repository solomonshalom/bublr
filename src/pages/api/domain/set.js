import { requireSelf } from '../../../lib/server-auth'
import { isRateLimited } from '../../../lib/rate-limit'
import { DomainError, connectDomain } from '../../../lib/custom-domains-server'

/**
 * Connect a custom domain, or change to a new one: POST { userId, domain,
 * includeWww?, takeover? }. Adds the domain (and its www twin, redirecting to
 * it) to Bublr's Vercel project, saves the claim and returns the first check
 * (see refreshDomain). `takeover` proves ownership with the _bublr TXT record
 * when another account holds the domain.
 */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  const userId = await requireSelf(req, res, req.body?.userId)
  if (!userId) return

  if (isRateLimited(`domain-set:${userId}`, { max: 12, windowMs: 10 * 60 * 1000 })) {
    return res.status(429).json({ error: 'That’s a lot of tries. Wait a few minutes, then try again.', code: 'rate-limited' })
  }

  const { domain, includeWww = true, takeover = false } = req.body || {}
  if (typeof domain !== 'string' || !domain.trim()) {
    return res.status(400).json({ error: 'Type the domain you want to use, like yourname.com.', code: 'invalid-domain' })
  }

  try {
    const report = await connectDomain(userId, domain, { includeTwin: includeWww !== false, takeover: takeover === true })
    return res.status(200).json({
      success: true,
      ...report,
      message: report.live
        ? `${report.display} is live.`
        : 'Domain added. Add the DNS records below and we’ll take it from there.',
    })
  } catch (error) {
    if (error instanceof DomainError) {
      return res.status(error.status).json({ error: error.message, code: error.code, ...error.extra })
    }
    console.error('Error setting domain:', error)
    return res.status(500).json({ error: 'Something went wrong while connecting the domain. Try again in a minute.' })
  }
}
