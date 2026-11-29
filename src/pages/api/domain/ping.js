import { normalizeHost } from '../../../lib/custom-domains'
import { pingProof } from '../../../lib/custom-domains-server'

/**
 * Answers the HTTPS check (checkHttps in lib/custom-domains-server.js): a
 * request for https://<domain>/api/domain/ping?n=<nonce> that comes back with
 * this proof went through the domain's DNS and certificate to this app.
 */
export default function handler(req, res) {
  const nonce = String(req.query.n || '').slice(0, 64)
  const host = normalizeHost(req.headers.host)
  res.setHeader('Cache-Control', 'no-store')
  res.status(200).json({ app: 'bublr', host, proof: pingProof(nonce, host) })
}
