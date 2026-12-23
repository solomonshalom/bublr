// The Posts page's reminder for custom domains connected before writers had to
// prove a domain with a TXT record. Those stop routing at LEGACY_ROUTING_ENDS
// (custom-domains-server.js); until this, only Customize -> Advanced said so.

/** Whether a claim is worth asking the server about: verified, but never signed. */
export function mayNeedProof(claim) {
  return Boolean(claim?.domain && claim.status === 'verified' && !claim.sig)
}

/**
 * What to tell the writer, from the report of /api/domain/verify:
 *   { kind: 'proof', domain, deadline }  works, but needs its TXT record
 *   { kind: 'stopped', domain }          the deadline passed without it
 *   null                                 nothing to do (or no subscription, so
 *                                        the domain is paused anyway)
 */
export function domainNudge(report) {
  if (!report?.domain || !report.access) return null
  const domain = report.display || report.domain
  if (report.needsProof && report.proofDeadline) return { kind: 'proof', domain, deadline: report.proofDeadline }
  if (report.blocked === 'reconnect') return { kind: 'stopped', domain }
  return null
}
