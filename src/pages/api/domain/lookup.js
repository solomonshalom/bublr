import { normalizeHost } from '../../../lib/custom-domains'
import { resolveHost } from '../../../lib/custom-domains-server'
import { clientIp, isRateLimited } from '../../../lib/rate-limit'

/**
 * Which writer a domain belongs to: GET ?domain=. 404 when no writer has it
 * live, 403 when their subscription has ended. Pages call resolveHost
 * directly; this stays for anything that still asks over HTTP.
 */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' })
  }

  if (isRateLimited(`domain-lookup:${clientIp(req)}`, { max: 120, windowMs: 60 * 1000 })) {
    return res.status(429).json({ error: 'Too many requests' })
  }

  const domain = normalizeHost(req.query.domain)
  if (!domain) {
    return res.status(400).json({ error: 'Missing domain parameter' })
  }

  try {
    const site = await resolveHost(domain)
    if (site.state === 'paused') return res.status(403).json({ error: 'Custom domain subscription not active' })
    if (site.state !== 'live') return res.status(404).json({ error: 'Domain not found' })

    res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=60')
    return res.status(200).json({
      userId: site.uid,
      userName: site.username,
      displayName: site.user.displayName,
      customBranding: site.user.customBranding || null,
    })
  } catch (error) {
    console.error('Error looking up domain:', error)
    return res.status(500).json({ error: 'Failed to look up domain' })
  }
}
