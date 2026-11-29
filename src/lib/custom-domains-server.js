import crypto from 'crypto'
import dns from 'dns'

import firebase, { firestore } from './firebase'
import { canSeal, signValues, verifyValues } from './secret-box'
import { hasActiveAccess } from './subscription'
import { normalizeDomain, registrableDomain } from './domain-utils'
import { isPrivateAddress } from './safe-fetch'
import {
  OWNERSHIP_PREFIX,
  OWNERSHIP_VALUE_PREFIX,
  PENDING_CLAIM_TTL_MS,
  detectProvider,
  diagnose,
  displayDomain,
  isAppHost,
  normalizeHost,
  parseDomainInput,
  relativeName,
  requiredRecords,
  wwwTwin,
} from './custom-domains'

/**
 * Custom domains on the server: Vercel's API (the domains live on Bublr's
 * Vercel project), DNS lookups, the HTTPS check, signing claims, and working
 * out which writer a request's host belongs to.
 *
 * User documents can be written (and deleted) without signing in: API routes
 * use the client SDK with no admin credentials. So a `customDomain` field
 * proves nothing by itself, and nothing here trusts one. See "Claims" below.
 */

// --- Vercel -------------------------------------------------------------------

const vercelEnv = () => ({
  token: process.env.VERCEL_TOKEN,
  projectId: process.env.VERCEL_PROJECT_ID,
  teamId: process.env.VERCEL_TEAM_ID,
  base: (process.env.VERCEL_API_BASE || 'https://api.vercel.com').replace(/\/+$/, ''),
})

export function vercelConfigured() {
  const { token, projectId } = vercelEnv()
  return Boolean(token && projectId)
}

function vercelUrl(path, query = {}) {
  const { base, teamId } = vercelEnv()
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== null) params.set(key, value)
  if (teamId) params.set('teamId', teamId)
  const qs = params.toString()
  return `${base}${path}${qs ? `?${qs}` : ''}`
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 8000) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    return await fetch(url, { ...options, ...(controller ? { signal: controller.signal } : {}) })
  } finally {
    if (timer) clearTimeout(timer)
  }
}

async function vercelFetch(path, { method = 'GET', body, query, timeoutMs = 6000 } = {}) {
  const { token } = vercelEnv()
  try {
    const res = await fetchWithTimeout(
      vercelUrl(path, query),
      {
        method,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
          'Cache-Control': 'no-cache',
        },
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      },
      timeoutMs
    )
    let data = null
    try {
      data = await res.json()
    } catch (_) {
      data = null
    }
    return { ok: res.ok, status: res.status, data, error: data?.error || null }
  } catch (error) {
    return { ok: false, status: 0, data: null, error: { code: error?.name === 'AbortError' ? 'timeout' : 'network', message: String(error?.message || error) } }
  }
}

const enc = value => encodeURIComponent(value)
const projectPath = suffix => `/v9/projects/${enc(vercelEnv().projectId)}/domains${suffix}`

/** What went wrong at Vercel, in words a writer can act on. */
export function vercelProblem(result) {
  const status = result?.status || 0
  const message = String(result?.error?.message || '')
  if (status === 0) {
    return { code: 'hosting-unreachable', status: 503, message: 'We couldn’t reach our hosting provider just now. Try again in a minute.' }
  }
  if (status === 429) return { code: 'rate-limited', status: 429, message: 'Too many tries in a row. Wait a minute, then try again.' }
  if (status === 409 && /not allowed/i.test(message)) {
    return { code: 'not-allowed', status: 400, message: 'That domain can’t be used with Bublr. Try a different one.' }
  }
  if (status === 409 || /already (assigned|in use|registered)|another vercel account|not available/i.test(message)) {
    return {
      code: 'in-use-elsewhere',
      status: 409,
      message: 'This domain is connected to another website hosted on Vercel. Remove it there first (in that project: Settings → Domains), then try again.',
    }
  }
  if (status === 400 && /not valid|invalid/i.test(message)) {
    return { code: 'invalid-domain', status: 400, message: 'Our hosting provider says that isn’t a valid domain. Check the spelling.' }
  }
  if (status === 400 && /production deployment/i.test(message)) {
    return { code: 'hosting-busy', status: 503, message: 'Bublr is being updated right now. Try again in a few minutes.' }
  }
  return { code: 'hosting-error', status: 502, message: 'Something went wrong on our side while connecting the domain. Try again in a few minutes.' }
}

/**
 * Whether a host may be sent to Vercel at all: a writer's domain, never one of
 * Bublr's own hosts or anything that isn't a plain domain. Every add, change,
 * verify and remove goes through this, whatever a user document says.
 */
export function isManageableHost(name) {
  const host = normalizeHost(name)
  if (!host || isAppHost(host)) return false
  const parsed = parseDomainInput(host)
  return !parsed.error && parsed.domain === host
}

const refused = () => ({ code: 'not-allowed', status: 400, message: 'That domain can’t be used with Bublr. Try a different one.' })

export async function getProjectDomain(name) {
  const r = await vercelFetch(projectPath(`/${enc(name)}`))
  if (r.ok) return r.data
  if (r.status === 404) return null
  const error = new Error(r.error?.message || `Vercel ${r.status}`)
  error.result = r
  throw error
}

/**
 * Make sure `name` is on the project, redirecting to `redirect` (or serving
 * the site when redirect is null). Adding a domain that's already there
 * answers 400, so a failed add is followed by a look at what's there.
 */
export async function ensureProjectDomain(name, { redirect = null, allowRedirectChange = false } = {}) {
  if (!isManageableHost(name) || (redirect && !isManageableHost(redirect))) return { ok: false, problem: refused() }
  const body = { name }
  if (redirect) Object.assign(body, { redirect, redirectStatusCode: 308 })
  const added = await vercelFetch(`/v10/projects/${enc(vercelEnv().projectId)}/domains`, { method: 'POST', body })
  if (added.ok) return { ok: true, domain: added.data }

  let existing = null
  try {
    existing = await getProjectDomain(name)
  } catch (_) {
    existing = null
  }
  if (!existing) return { ok: false, problem: vercelProblem(added) }

  if ((existing.redirect || null) !== (redirect || null)) {
    // A domain already on the project keeps what it does unless the caller
    // has shown it's theirs (connectDomain); a re-check never rewires it
    if (!allowRedirectChange) return { ok: true, domain: existing, unchanged: true }
    const patched = await vercelFetch(projectPath(`/${enc(name)}`), {
      method: 'PATCH',
      body: { redirect: redirect || null, redirectStatusCode: redirect ? 308 : null },
    })
    if (!patched.ok) return { ok: false, problem: vercelProblem(patched) }
    return { ok: true, domain: patched.data || { ...existing, redirect } }
  }
  return { ok: true, domain: existing, existed: true }
}

export async function removeProjectDomain(name) {
  if (!name || !vercelConfigured()) return true
  if (!isManageableHost(name)) return false
  const r = await vercelFetch(projectPath(`/${enc(name)}`), { method: 'DELETE' })
  return r.ok || r.status === 404
}

async function verifyProjectDomain(name) {
  if (!isManageableHost(name)) return { ok: false, status: 400, data: null, error: { message: 'not allowed' } }
  return vercelFetch(projectPath(`/${enc(name)}/verify`), { method: 'POST' })
}

const byRank = list => (Array.isArray(list) ? [...list].sort((a, b) => (a?.rank ?? 99) - (b?.rank ?? 99)) : [])

/** Vercel's view of the domain's DNS, with the project's own recommended records. */
export async function getDomainConfig(name) {
  const r = await vercelFetch(`/v6/domains/${enc(name)}/config`, { query: { projectIdOrName: vercelEnv().projectId } })
  if (!r.ok || !r.data) return null
  const d = r.data
  const firstIps = byRank(d.recommendedIPv4)[0]?.value
  const ipv4 = (Array.isArray(firstIps) ? firstIps : firstIps ? [firstIps] : []).map(String).filter(Boolean)
  const cname = String(byRank(d.recommendedCNAME)[0]?.value || '').replace(/\.+$/, '')
  return {
    misconfigured: d.misconfigured !== false,
    configuredBy: d.configuredBy || null,
    acceptedChallenges: Array.isArray(d.acceptedChallenges) ? d.acceptedChallenges : [],
    ipv4,
    cname,
  }
}

// --- DNS ------------------------------------------------------------------------

// Answers straight from the domain's own nameservers, so a record added a
// minute ago shows up (public resolvers cache "not found" for up to hours,
// and our own checks would keep that cache warm). DNS-over-HTTPS is the
// fallback when the nameservers can't be asked directly.
const DOH_ENDPOINTS = [
  (name, type) => `https://cloudflare-dns.com/dns-query?name=${enc(name)}&type=${type}`,
  (name, type) => `https://dns.google/resolve?name=${enc(name)}&type=${type}`,
]
const TYPE_CODES = { A: 1, NS: 2, CNAME: 5, TXT: 16, AAAA: 28, CAA: 257 }

const unquote = value => String(value).replace(/^"|"$/g, '').replace(/"\s+"/g, '')

function parseCaa(text) {
  // '0 issue "letsencrypt.org"' (Cloudflare/Google text form)
  const match = /^\s*(\d+)\s+(\S+)\s+(.*)$/.exec(String(text))
  if (!match) return null
  return { flags: Number(match[1]), tag: match[2].toLowerCase(), value: unquote(match[3].trim()) }
}

async function dohLookup(name, type) {
  for (const build of DOH_ENDPOINTS) {
    try {
      const res = await fetchWithTimeout(build(name, type), { headers: { accept: 'application/dns-json' } }, 3000)
      if (!res.ok) continue
      const data = await res.json()
      if (data.Status === 3) return { status: 'nxdomain', values: [] }
      if (data.Status !== 0) continue
      const code = TYPE_CODES[type]
      const answers = (data.Answer || []).filter(a => a.type === code)
      const values = answers.map(a => {
        if (type === 'TXT') return unquote(a.data)
        if (type === 'CAA') return parseCaa(a.data)
        return String(a.data).replace(/\.+$/, '').toLowerCase()
      }).filter(Boolean)
      return { status: values.length ? 'ok' : 'nodata', values }
    } catch (_) {
      // try the next resolver
    }
  }
  return { status: 'error', values: [] }
}

function authoritativeResolver(ips) {
  const resolver = new dns.promises.Resolver({ timeout: 2000, tries: 1 })
  resolver.setServers(ips)
  return async (name, type) => {
    try {
      let values
      switch (type) {
        case 'A':
          values = await resolver.resolve4(name)
          break
        case 'AAAA':
          values = await resolver.resolve6(name)
          break
        case 'CNAME':
          values = (await resolver.resolveCname(name)).map(v => v.replace(/\.+$/, '').toLowerCase())
          break
        case 'TXT':
          values = (await resolver.resolveTxt(name)).map(parts => parts.join(''))
          break
        case 'CAA':
          values = (await resolver.resolveCaa(name)).map(r => {
            const tag = ['issue', 'issuewild', 'iodef'].find(t => t in r) || Object.keys(r).find(k => k !== 'critical')
            return { flags: r.critical || 0, tag, value: String(r[tag] ?? '') }
          })
          break
        default:
          values = []
      }
      return { status: values.length ? 'ok' : 'nodata', values }
    } catch (error) {
      if (error.code === 'ENOTFOUND') return { status: 'nxdomain', values: [] }
      if (error.code === 'ENODATA') return { status: 'nodata', values: [] }
      throw error
    }
  }
}

let dnsOverride = null
/** Tests only: answer lookups from a table, `(name, type) => ({ status, values })`. */
export function _setDnsForTesting(fn) {
  dnsOverride = fn
}

async function makeLookup(apex) {
  if (dnsOverride) return { lookup: dnsOverride, ns: (await dnsOverride(apex, 'NS')).values || [], zone: await dnsOverride(apex, 'NS') }
  const zone = await dohLookup(apex, 'NS')
  const ns = zone.values || []
  let lookup = dohLookup
  try {
    const ips = (await Promise.all(ns.slice(0, 3).map(host => dohLookup(host, 'A'))))
      .flatMap(r => r.values.slice(0, 1))
      // The nameservers are whatever the domain says: never query private addresses
      .filter(ip => ip && !isPrivateAddress(ip))
    if (ips.length) {
      const direct = authoritativeResolver(ips)
      lookup = async (name, type) => {
        try {
          return await direct(name, type)
        } catch (_) {
          return dohLookup(name, type)
        }
      }
    }
  } catch (_) {
    lookup = dohLookup
  }
  return { lookup, ns, zone }
}

async function inspectHost(lookup, host, apex) {
  const [cname, a, aaaa] = await Promise.all([lookup(host, 'CNAME'), lookup(host, 'A'), lookup(host, 'AAAA')])
  const seen = {
    exists: ![cname, a, aaaa].every(r => r.status === 'nxdomain'),
    cname: cname.values[0] || null,
    a: cname.values[0] && host !== apex ? [] : a.values,
    aaaa: aaaa.values,
    unknown: [cname, a, aaaa].every(r => r.status === 'error'),
  }
  // The name typed in full ("blog.example.com" in a field that adds the
  // domain itself) ends up at blog.example.com.example.com
  if (!seen.cname && !seen.a.length) {
    const doubledHost = `${host}.${apex}`
    const [dc, da] = await Promise.all([lookup(doubledHost, 'CNAME'), lookup(doubledHost, 'A')])
    if (dc.values.length || da.values.length) seen.doubled = { cname: dc.values[0] || null, a: da.values }
  }
  return seen
}

/** What DNS says right now about everything `records` needs. */
export async function inspectDns(records, domain) {
  const apex = registrableDomain(domain)
  const { lookup, ns, zone } = await makeLookup(apex)
  const routingHosts = [...new Set(records.filter(r => r.type !== 'TXT').map(r => r.host))]
  const txtHosts = [...new Set(records.filter(r => r.type === 'TXT').map(r => r.host))]

  const [hostResults, txtResults, caaHost, caaApex] = await Promise.all([
    Promise.all(routingHosts.map(host => inspectHost(lookup, host, apex))),
    Promise.all(txtHosts.map(host => lookup(host, 'TXT'))),
    lookup(domain, 'CAA'),
    domain === apex ? Promise.resolve({ values: [] }) : lookup(apex, 'CAA'),
  ])

  const hosts = {}
  routingHosts.forEach((host, i) => {
    hosts[host] = hostResults[i]
  })
  if (zone?.status === 'nxdomain') for (const host of routingHosts) hosts[host].exists = false
  const txt = {}
  txtHosts.forEach((host, i) => {
    if (txtResults[i].status !== 'error') txt[host] = txtResults[i].values
  })
  const caa = (caaHost.values?.length ? caaHost.values : caaApex.values) || []
  return { hosts, txt, caa, ns }
}

function withDeadline(promise, ms) {
  let timer
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`timed out after ${ms}ms`)), ms)
    }),
  ])
}

// --- HTTPS ----------------------------------------------------------------------

/** Proof, for the ping route, that a response came from this deployment. */
export function pingProof(nonce, host) {
  if (!canSeal()) return String(nonce || '')
  return signValues('domain-ping', [String(nonce || ''), normalizeHost(host)])
}

/**
 * Load https://<domain>/api/domain/ping. 'live' means the certificate is
 * issued and the request reached this app; 'tls' means DNS works but the
 * certificate isn't there yet.
 */
export async function checkHttps(domain, { timeoutMs = 6000 } = {}) {
  const nonce = crypto.randomBytes(9).toString('base64url')
  try {
    const res = await fetchWithTimeout(
      `https://${domain}/api/domain/ping?n=${nonce}`,
      { redirect: 'manual', headers: { 'user-agent': 'Bublr domain check' } },
      timeoutMs
    )
    if (res.status >= 300 && res.status < 400) return { state: 'redirect', location: res.headers.get('location') || null }
    let data = null
    try {
      data = await res.json()
    } catch (_) {
      data = null
    }
    if (data?.app === 'bublr' && data.proof === pingProof(nonce, domain)) return { state: 'live' }
    return { state: 'other', status: res.status }
  } catch (error) {
    const code = String(error?.cause?.code || error?.code || '')
    const text = `${code} ${error?.cause?.message || ''} ${error?.message || ''}`
    if (error?.name === 'AbortError') return { state: 'timeout' }
    if (/CERT|SSL|TLS|SELF_SIGNED|UNABLE_TO_VERIFY|EPROTO|handshake/i.test(text)) return { state: 'tls' }
    if (/ENOTFOUND|EAI_AGAIN/.test(text)) return { state: 'dns' }
    return { state: 'error', code: code || null }
  }
}

// --- Claims ---------------------------------------------------------------------
//
// Vercel verifies a domain for Bublr's whole project, not for one writer, and
// anyone can rewrite or delete the `customDomain` field of any user document.
// The one thing an attacker can't change is the domain's own DNS. So:
//   - a claim is only signed (`sig`, which is what routes a domain) when the
//     domain's DNS has the writer's own TXT record:
//     _bublr.<domain> = ownershipToken(uid, domain)
//   - `claimSig` marks a claim connectDomain accepted (it then gets the
//     records to add, and blocks other accounts for a week)
//   - Vercel is only ever asked to add, change or remove a host that belongs
//     to the caller's own trusted claim, and never one of Bublr's own hosts
//     (isManageableHost)
// Claims verified before any of this existed ('legacy') keep routing until
// LEGACY_ROUTING_ENDS, if Vercel shows their domain was attached before
// LEGACY_CLAIM_CUTOFF; they're signed once their TXT record is in place.

function verifiedValues(uid, claim) {
  return [uid, normalizeDomain(claim?.domain), normalizeDomain(claim?.twin || ''), claim?.verifiedAt || '']
}

function addedValues(uid, claim) {
  return [uid, normalizeDomain(claim?.domain), normalizeDomain(claim?.twin || ''), claim?.addedAt || '']
}

/** The server's signature over a verified claim, or null when it can't sign. */
export function signClaim(uid, claim) {
  if (!canSeal()) return null
  return signValues('custom-domain', verifiedValues(uid, claim))
}

/** The server's signature over a claim connectDomain accepted. */
export function signPendingClaim(uid, claim) {
  if (!canSeal()) return null
  return signValues('custom-domain-claim', addedValues(uid, claim))
}

export function claimIsSigned(uid, claim) {
  if (!claim?.sig) return false
  return verifyValues('custom-domain', verifiedValues(uid, claim), claim.sig)
}

export function claimIsRegistered(uid, claim) {
  if (!claim?.claimSig) return false
  return verifyValues('custom-domain-claim', addedValues(uid, claim), claim.claimSig)
}

/**
 * A verified claim the server stands behind: signed (or, on a deployment
 * that can't sign, any verified claim).
 */
export function isTrustedClaim(uid, claim) {
  if (!claim?.domain || claim.status !== 'verified') return false
  return canSeal() ? claimIsSigned(uid, claim) : true
}

/** The TXT value that proves `uid` controls `domain`. Public on purpose: it only works in that domain's DNS. */
export function ownershipToken(uid, domain) {
  const hash = crypto.createHash('sha256').update(`bublr-domain:${uid}:${normalizeDomain(domain)}`).digest('hex')
  return `${OWNERSHIP_VALUE_PREFIX}${hash.slice(0, 32)}`
}

export function ownershipRecord(uid, domain) {
  const host = `${OWNERSHIP_PREFIX}.${normalizeDomain(domain)}`
  return { type: 'TXT', host, name: relativeName(host, registrableDomain(domain)), value: ownershipToken(uid, domain) }
}

/** The claim's www twin, only if it really is the domain's www/apex partner. */
function validTwin(claim) {
  const twin = claim?.twin ? normalizeDomain(claim.twin) : null
  return twin && twin === wwwTwin(claim.domain) ? twin : null
}

/** The writer's live domain for links and canonical URLs, or null. */
export function liveSite(user) {
  const uid = user?.id
  const claim = user?.customDomain
  if (!uid || !isTrustedClaim(uid, claim) || !hasActiveAccess(user)) return null
  const domain = normalizeDomain(claim.domain)
  return { domain, display: displayDomain(domain), origin: `https://${domain}` }
}

async function claimsWhere(field, host) {
  const snapshot = await firestore.collection('users').where(field, '==', host).limit(10).get()
  return snapshot.docs.map(doc => {
    const user = { id: doc.id, ...doc.data() }
    return { uid: doc.id, user, claim: user.customDomain || null }
  })
}

const addedAtMs = claim => {
  const ms = new Date(claim?.addedAt || 0).getTime()
  return Number.isFinite(ms) ? ms : 0
}
const verifiedAtMs = claim => {
  const ms = new Date(claim?.verifiedAt || 0).getTime()
  return Number.isFinite(ms) ? ms : 0
}

/** A pending claim that still holds the domain for its writer. */
export function isFreshPending(claim, now = Date.now()) {
  return claim?.status === 'pending' && now - addedAtMs(claim) < PENDING_CLAIM_TTL_MS
}

// This deploy. Domains Vercel shows as attached before it were connected by
// the old code; their (unsigned) claims keep routing until LEGACY_ROUTING_ENDS.
export const LEGACY_CLAIM_CUTOFF = '2026-11-28T20:00:00.000Z'
export const LEGACY_ROUTING_ENDS = '2027-01-01T00:00:00.000Z'
const beforeCutoff = ms => ms > 0 && ms < Date.parse(LEGACY_CLAIM_CUTOFF)

/**
 * How much a claim counts:
 *   'live'     verified and signed
 *   'pending'  accepted by connectDomain, waiting for DNS (under a week old)
 *   'expired'  accepted, but pending for over a week: it no longer holds the domain
 *   'legacy'   verified before signatures existed (until LEGACY_ROUTING_ENDS)
 *   'forged'   written by hand, or changed since the server signed it
 */
export function claimStanding(uid, claim, now = Date.now()) {
  if (!claim?.domain) return 'none'
  const verified = claim.status === 'verified'
  if (!canSeal()) return verified ? 'live' : isFreshPending(claim, now) ? 'pending' : 'expired'
  if (verified) {
    if (claimIsSigned(uid, claim)) return 'live'
    return !claim.sig && beforeCutoff(verifiedAtMs(claim)) && now < Date.parse(LEGACY_ROUTING_ENDS) ? 'legacy' : 'forged'
  }
  if (claim.status === 'pending' && claimIsRegistered(uid, claim)) return isFreshPending(claim, now) ? 'pending' : 'expired'
  return 'forged'
}

// Standings that hold a domain against someone else connecting it
const HOLDS = new Set(['live', 'pending', 'legacy'])
// Standings the server signed itself: only these may change anything at
// Vercel for their owner. ('legacy' claims are unsigned, so anyone could write one.)
const WRITABLE = new Set(['live', 'pending', 'expired'])

// Whether Vercel had the domain before this deploy (the one record of the old
// code's claims nobody can forge). Kept an hour per host.
const attachedEarlier = new Map()
async function attachedBeforeCutoff(host) {
  if (!vercelConfigured()) return true
  const cached = attachedEarlier.get(host)
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.value
  let value
  try {
    const domain = await getProjectDomain(host)
    value = Boolean(domain) && Number(domain.createdAt) > 0 && Number(domain.createdAt) < Date.parse(LEGACY_CLAIM_CUTOFF)
  } catch (_) {
    // Vercel unreachable: don't take a working site down over it
    return true
  }
  attachedEarlier.set(host, { at: Date.now(), value })
  return value
}

// A legacy claim stops routing once the domain's DNS names someone else as
// its owner (their _bublr TXT record). Kept an hour per host.
const legacyProof = new Map()
async function legacyNotDisowned(host, uid) {
  const cached = legacyProof.get(`${host} ${uid}`)
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.value
  let value = true
  try {
    const { lookup } = await makeLookup(registrableDomain(host))
    const result = await lookup(`${OWNERSHIP_PREFIX}.${host}`, 'TXT')
    const tokens = (result.values || []).map(v => String(v).trim()).filter(v => v.startsWith(OWNERSHIP_VALUE_PREFIX))
    value = !tokens.length || tokens.includes(ownershipToken(uid, host))
  } catch (_) {
    value = true
  }
  legacyProof.set(`${host} ${uid}`, { at: Date.now(), value })
  return value
}

/**
 * Of every claim on a host, the one that counts. Signed verified claims win
 * (the most recently verified, so an old signature can't outrank whoever
 * proved the domain since). Then a lone legacy claim on a domain Vercel had
 * before this deploy. Then the oldest accepted pending claim.
 */
async function pickClaim(entries, { now = Date.now() } = {}) {
  const rated = entries.map(entry => ({ ...entry, standing: claimStanding(entry.uid, entry.claim, now) }))
  const live = rated.filter(e => e.standing === 'live').sort((a, b) => verifiedAtMs(b.claim) - verifiedAtMs(a.claim))
  if (live.length) return { entry: live[0], kind: 'verified' }

  const legacy = rated.filter(e => e.standing === 'legacy')
  const legacyHost = legacy.length === 1 ? normalizeDomain(legacy[0].claim.domain) : null
  if (legacyHost && (await attachedBeforeCutoff(legacyHost)) && (await legacyNotDisowned(legacyHost, legacy[0].uid))) {
    return { entry: legacy[0], kind: 'verified', legacy: true }
  }
  if (legacy.length > 1) console.warn('Custom domain: several unsigned claims on', normalizeDomain(legacy[0].claim?.domain), '- none is used')

  const pending = rated.filter(e => e.standing === 'pending').sort((a, b) => addedAtMs(a.claim) - addedAtMs(b.claim))
  if (pending.length) return { entry: pending[0], kind: 'pending' }
  return null
}

const siteCache = new Map()
const SITE_CACHE_MS = 30 * 1000
const autoVerifiedAt = new Map()

export function forgetHost(...hosts) {
  for (const host of hosts) if (host) siteCache.delete(normalizeHost(host))
}

/**
 * Which writer a request's host belongs to.
 *   { state: 'live', uid, username, domain, twin, user }
 *   { state: 'paused', uid, username, domain }      subscription ended
 *   { state: 'pending', uid, username, domain }     DNS or HTTPS not ready yet
 *   { state: 'twin', domain }                       www twin: send to `domain`
 *   { state: 'unknown' }
 * A pending domain that a visitor reaches has DNS pointing here already, so
 * it's checked on the spot (at most once a minute per host).
 */
export async function resolveHost(rawHost, { autoVerify = true, now = Date.now(), useCache = true } = {}) {
  const host = normalizeHost(rawHost)
  if (!host) return { state: 'unknown' }
  const cached = useCache ? siteCache.get(host) : null
  if (cached && now - cached.at < SITE_CACHE_MS) return cached.value

  const [asDomain, asTwin] = await Promise.all([claimsWhere('customDomain.domain', host), claimsWhere('customDomain.twin', host)])
  let value = { state: 'unknown' }
  const picked = await pickClaim(asDomain.filter(e => normalizeDomain(e.claim?.domain) === host), { now })

  if (picked) {
    const { entry } = picked
    const base = { uid: entry.uid, username: entry.user.name, domain: host, twin: validTwin(entry.claim) }
    if (picked.kind === 'verified') {
      value = hasActiveAccess(entry.user) ? { state: 'live', ...base, user: entry.user } : { state: 'paused', ...base }
    } else {
      value = { state: 'pending', ...base }
      const last = autoVerifiedAt.get(host) || 0
      if (autoVerify && vercelConfigured() && hasActiveAccess(entry.user) && now - last > 60 * 1000) {
        autoVerifiedAt.set(host, now)
        try {
          const report = await refreshDomain(entry.uid, { full: false })
          if (report?.status === 'verified') {
            const fresh = await firestore.collection('users').doc(entry.uid).get()
            value = { state: 'live', ...base, user: { id: entry.uid, ...fresh.data() } }
          }
        } catch (error) {
          console.error('Auto-verify of a pending custom domain failed:', error)
        }
      }
    }
  } else {
    const twinOwners = asTwin.filter(e => validTwin(e.claim) === host)
    const twin = await pickClaim(twinOwners, { now })
    if (twin?.kind === 'verified' && !twin.legacy && hasActiveAccess(twin.entry.user)) {
      value = { state: 'twin', domain: normalizeDomain(twin.entry.claim.domain) }
    }
  }

  // Pending hosts aren't cached, so a site goes live as soon as it's verified
  if (value.state !== 'pending') siteCache.set(host, { at: now, value })
  return value
}

// --- Owner actions --------------------------------------------------------------

export class DomainError extends Error {
  constructor(message, { status = 400, code = 'domain-error', extra = {} } = {}) {
    super(message)
    this.name = 'DomainError'
    this.status = status
    this.code = code
    this.extra = extra
  }
}

async function loadUser(uid) {
  const doc = await firestore.collection('users').doc(uid).get()
  if (!doc.exists) throw new DomainError('We couldn’t find your account.', { status: 404, code: 'no-user' })
  return { id: uid, ...doc.data() }
}

/** Other writers' claims on any of `hosts` that stand in the way. */
async function blockingClaims(uid, hosts, now = Date.now()) {
  const results = await Promise.all(
    hosts.flatMap(host => [claimsWhere('customDomain.domain', host), claimsWhere('customDomain.twin', host)])
  )
  const seen = new Map()
  for (const entry of results.flat()) {
    if (entry.uid === uid || seen.has(entry.uid)) continue
    const claim = entry.claim
    const claimHosts = [normalizeDomain(claim?.domain), validTwin(claim)].filter(Boolean)
    if (!claimHosts.some(h => hosts.includes(h))) continue
    if (HOLDS.has(claimStanding(entry.uid, claim, now))) seen.set(entry.uid, entry)
  }
  return [...seen.values()]
}

async function hasOwnershipRecord(uid, domain) {
  const { host, value } = ownershipRecord(uid, domain)
  const { lookup } = await makeLookup(registrableDomain(domain))
  const result = await lookup(host, 'TXT')
  return (result.values || []).some(v => String(v).trim() === value)
}

/** Is this host already on Bublr's project? null when Vercel isn't set up. */
async function onProject(host) {
  if (!vercelConfigured()) return null
  try {
    return Boolean(await getProjectDomain(host))
  } catch (error) {
    const problem = vercelProblem(error.result)
    throw new DomainError(problem.message, { status: problem.status, code: problem.code })
  }
}

/**
 * Connect (or change to) a domain. When the domain is already on Bublr (on
 * another account, or on the project with nobody's claim left), the writer
 * first proves it's theirs with the _bublr TXT record; `takeover` is the
 * dashboard saying "I've added it".
 */
export async function connectDomain(uid, input, { includeTwin = true, takeover = false, now = new Date() } = {}) {
  const parsed = parseDomainInput(input)
  if (parsed.error) throw new DomainError(parsed.error, { code: 'invalid-domain', extra: { suggestion: parsed.suggestion || null } })

  const user = await loadUser(uid)
  if (!hasActiveAccess(user)) {
    throw new DomainError('Custom domains come with Bublr Pro. Subscribe first, then connect your domain.', { status: 403, code: 'no-access' })
  }

  const nowMs = now.getTime()
  const domain = parsed.domain
  let twin = includeTwin && parsed.twin ? parsed.twin : null
  const previous = user.customDomain?.domain ? user.customDomain : null
  const previousTrusted = previous && WRITABLE.has(claimStanding(uid, previous, nowMs))
  const ownHosts = previousTrusted ? [normalizeDomain(previous.domain), validTwin(previous)].filter(Boolean) : []
  let twinProblem = null

  // Who else has the domain: another Bublr account, or the project itself
  const [blockers, domainOnProject] = await Promise.all([blockingClaims(uid, [domain], nowMs), onProject(domain)])
  const needsProof = blockers.length > 0 || (domainOnProject === true && !ownHosts.includes(domain))
  let proven = false
  if (needsProof) {
    proven = await hasOwnershipRecord(uid, domain)
    if (!proven) {
      throw new DomainError(
        takeover
          ? `We don’t see the TXT record yet. Add it at ${OWNERSHIP_PREFIX}.${domain}, wait a minute, then try again.`
          : blockers.length
            ? `${displayDomain(domain)} is already connected to another Bublr account. If the domain is yours, prove it with a TXT record and it moves to your account.`
            : `${displayDomain(domain)} is already connected to Bublr. To connect it to your account, prove it’s yours with a TXT record.`,
        { status: 409, code: 'claimed', extra: { ownership: ownershipRecord(uid, domain) } }
      )
    }
  }

  // The www twin: only if nobody else has it, or the writer just proved the zone is theirs
  if (twin) {
    const [twinBlockers, twinOnProject] = await Promise.all([blockingClaims(uid, [twin], nowMs), onProject(twin)])
    const twinTaken = twinBlockers.length > 0 || (twinOnProject === true && !ownHosts.includes(twin))
    if (twinTaken && !proven) {
      twinProblem = `${displayDomain(twin)} is already connected elsewhere on Bublr, so we left it out.`
      twin = null
    } else {
      for (const b of twinBlockers) if (!blockers.some(x => x.uid === b.uid)) blockers.push(b)
    }
  }

  // Proven: the domain leaves the other accounts
  if (proven) {
    for (const blocker of blockers) {
      await firestore.collection('users').doc(blocker.uid).update({ customDomain: firebase.firestore.FieldValue.delete() })
      forgetHost(blocker.claim?.domain, blocker.claim?.twin)
      console.log('Custom domain', domain, 'moved from', blocker.uid, 'to', uid, 'after a TXT ownership proof')
    }
  }

  if (vercelConfigured()) {
    // By now the domain is new to the project, already this writer's, or proven theirs
    const primary = await ensureProjectDomain(domain, { redirect: null, allowRedirectChange: true })
    if (!primary.ok) throw new DomainError(primary.problem.message, { status: primary.problem.status, code: primary.problem.code })
    if (twin) {
      const second = await ensureProjectDomain(twin, { redirect: domain, allowRedirectChange: true })
      if (!second.ok) {
        twinProblem = `We couldn’t add ${displayDomain(twin)}: ${second.problem.message}`
        twin = null
      }
    }
  } else {
    console.warn('Vercel API not configured: the custom domain is saved, but not added to the project')
  }

  // A different domain than before: let the old one go (only hosts that were really this writer's)
  if (previous) {
    const keep = new Set([domain, twin].filter(Boolean))
    for (const old of await releasableHosts(uid, previous)) if (!keep.has(old)) await removeProjectDomain(old).catch(() => false)
    forgetHost(previous.domain, previous.twin)
  }

  const same = previousTrusted && previous.status === 'verified' && normalizeDomain(previous.domain) === domain && (validTwin(previous) || null) === (twin || null)
  let claim
  if (same) {
    claim = { ...previous, twin }
  } else {
    claim = {
      domain,
      twin,
      status: 'pending',
      addedAt: now.toISOString(),
      verifiedAt: null,
      checkedAt: null,
      verification: [],
    }
    const claimSig = signPendingClaim(uid, claim)
    if (claimSig) claim.claimSig = claimSig
  }
  await firestore.collection('users').doc(uid).update({ customDomain: claim })
  forgetHost(domain, twin)

  const report = await refreshDomain(uid, { full: true })
  return { ...report, twinProblem }
}

const lastRefresh = new Map()

function blockedReport({ user, claim, domain, twin, blockedBy, now }) {
  return {
    domain,
    display: displayDomain(domain),
    twin,
    status: 'pending',
    health: 'ok',
    https: null,
    live: false,
    blocked: blockedBy,
    access: hasActiveAccess(user),
    addedAt: claim.addedAt || null,
    verifiedAt: null,
    checkedAt: now.toISOString(),
    records: [],
    problems: [
      {
        code: blockedBy,
        severity: 'error',
        message:
          blockedBy === 'claimed'
            ? `${displayDomain(domain)} is connected to another Bublr account. If it’s yours, remove it here and connect it again: you’ll be able to prove it with a TXT record.`
            : `We can’t vouch for ${displayDomain(domain)} as it’s saved now. Remove it here and connect it again.`,
      },
    ],
    provider: null,
    vercel: { configured: vercelConfigured() },
  }
}

/**
 * Check a writer's domain with Vercel, DNS and HTTPS, save what changed and
 * return the report the dashboard shows. A domain is only verified (signed)
 * when its DNS has the writer's _bublr TXT record. `full: false` skips the
 * full DNS diagnosis and the HTTPS check (used when a visitor arrives on a
 * pending domain).
 */
export async function refreshDomain(uid, { full = true, now = new Date() } = {}) {
  const user = await loadUser(uid)
  const claim = user.customDomain
  if (!claim?.domain) return { domain: null }

  const domain = normalizeDomain(claim.domain)
  const twin = validTwin(claim)
  const configured = vercelConfigured()
  const nowMs = now.getTime()

  const standing = claimStanding(uid, claim, nowMs)
  if (standing === 'forged' || !isManageableHost(domain)) return blockedReport({ user, claim, domain, twin, blockedBy: 'reconnect', now })
  // Someone else proved the domain since (a newer signed claim): it's theirs
  const others = (await claimsWhere('customDomain.domain', domain))
    .filter(e => e.uid !== uid)
    .map(e => ({ ...e, standing: claimStanding(e.uid, e.claim, nowMs) }))
  if (others.some(e => e.standing === 'live' && (standing !== 'live' || verifiedAtMs(e.claim) > verifiedAtMs(claim)))) {
    return blockedReport({ user, claim, domain, twin, blockedBy: 'claimed', now })
  }

  const signed = standing === 'live'
  const ownership = ownershipRecord(uid, domain)

  // Vercel, DNS and HTTPS are asked at the same time, each with its own time
  // limit, so a check stays well inside a serverless function's time.
  const vercelSide = async () => {
    if (!configured) return { project: null, config: null, error: null }
    let project = null
    let error = null
    // Asking Vercel to verify answers with the domain itself when it works;
    // otherwise read it (its TXT challenge, or that it's gone from the project)
    const [verified, config] = await Promise.all([verifyProjectDomain(domain), getDomainConfig(domain)])
    const projectResult =
      verified.ok && verified.data?.name
        ? { value: verified.data }
        : await getProjectDomain(domain).then(
            value => ({ value }),
            failure => ({ failure })
          )
    if (projectResult.failure) {
      error = vercelProblem(projectResult.failure.result).message
    } else if (!projectResult.value && WRITABLE.has(standing)) {
      // Gone from the project (removed by hand, or added before the API was set up): put it back.
      // Only for claims the server signed; an existing domain is never rewired from here.
      const again = await ensureProjectDomain(domain, { redirect: null })
      project = again.ok ? again.domain : null
      if (!again.ok) error = again.problem.message
      if (twin) await ensureProjectDomain(twin, { redirect: domain })
    } else {
      project = projectResult.value
    }
    return { project, config, error }
  }

  // DNS for every host a record could be at (the _vercel TXT record only matters if Vercel asks for it)
  const apex = registrableDomain(domain)
  const probe = [...requiredRecords({ domain, twin }), { type: 'TXT', host: `_vercel.${apex}` }, { type: 'TXT', host: ownership.host }]
  const dnsSide = () =>
    full
      ? withDeadline(inspectDns(probe, domain), 7000).catch(error => {
          console.error('DNS inspection failed for', domain, error?.message || error)
          return null
        })
      : Promise.resolve(null)
  const httpsSide = () => (full ? checkHttps(domain, { timeoutMs: 5000 }) : Promise.resolve(null))
  const proofSide = () => (signed || full ? Promise.resolve(null) : hasOwnershipRecord(uid, domain).catch(() => false))

  const [{ project, config, error: vercelError }, observed, httpsResult, quickProof] = await Promise.all([vercelSide(), dnsSide(), httpsSide(), proofSide()])

  const vercelTxt = (project?.verified === false ? project.verification || [] : []).filter(v => String(v?.type).toUpperCase() === 'TXT')
  const recommended = { ipv4: config?.ipv4 || [], cname: config?.cname || '' }
  // The _bublr TXT record is asked for until the claim is signed
  const records = requiredRecords({ domain, twin, recommended, verification: vercelTxt, ownership: signed ? null : ownership.value })

  let diagnosis = null
  let provider = null
  if (observed) {
    diagnosis = diagnose({ records, observed, vercel: { ...recommended, misconfigured: config?.misconfigured, configuredBy: config?.configuredBy } })
    provider = detectProvider(observed.ns, apex)
  }

  const proofOk = signed || (observed ? (observed.txt?.[ownership.host] || []).some(v => String(v).trim() === ownership.value) : quickProof === true)
  const ownershipOk = configured ? project?.verified !== false && Boolean(project) : true
  const dnsOk = configured ? config?.misconfigured === false : Boolean(diagnosis?.ready)
  const wasVerified = claim.status === 'verified'
  // Signed now: a new claim whose DNS works, or a legacy claim, both with the writer's TXT record
  const signNow = !signed && proofOk && (standing === 'legacy' || (ownershipOk && dnsOk))

  const update = { 'customDomain.checkedAt': now.toISOString() }
  let verifiedAt = claim.verifiedAt || null
  if (signNow) {
    if (!wasVerified) {
      verifiedAt = now.toISOString()
      update['customDomain.status'] = 'verified'
      update['customDomain.verifiedAt'] = verifiedAt
    }
    const sig = signClaim(uid, { domain, twin, verifiedAt })
    if (sig) update['customDomain.sig'] = sig
  }
  const status = signed || signNow || standing === 'legacy' ? 'verified' : 'pending'
  // Older dashboards read the records still missing from here
  const missing = (diagnosis ? diagnosis.records.filter(r => r.state !== 'ok') : records).map(r => ({
    type: r.type,
    domain: r.name,
    value: r.value,
  }))
  update['customDomain.verification'] = status === 'verified' && dnsOk ? [] : missing
  update['customDomain.health'] = status === 'verified' && !dnsOk ? 'misconfigured' : 'ok'

  await firestore.collection('users').doc(uid).update(update)
  if (signNow) forgetHost(domain, twin)

  let https = null
  if (httpsResult && status === 'verified' && dnsOk) {
    const state = httpsResult.state
    https = state === 'live' ? 'live' : state === 'tls' || state === 'timeout' ? 'pending' : state
  }

  const needsProof = status === 'verified' && !signed && !signNow
  const report = {
    domain,
    display: displayDomain(domain),
    twin,
    status,
    health: status === 'verified' && !dnsOk ? 'misconfigured' : 'ok',
    https,
    live: status === 'verified' && dnsOk && (https === null || https === 'live'),
    // A domain from before signatures that still needs its TXT record
    needsProof,
    proofDeadline: needsProof ? LEGACY_ROUTING_ENDS : null,
    access: hasActiveAccess(user),
    addedAt: claim.addedAt || null,
    verifiedAt,
    checkedAt: now.toISOString(),
    records: diagnosis ? diagnosis.records : records.map(r => ({ ...r, state: 'unknown', found: [] })),
    problems: diagnosis ? diagnosis.problems : [],
    provider,
    vercel: configured
      ? { configured: true, ownershipVerified: ownershipOk, misconfigured: config ? config.misconfigured : null, configuredBy: config?.configuredBy || null, error: vercelError }
      : { configured: false },
  }
  lastRefresh.set(uid, { at: Date.now(), report })
  return report
}

/** The last report if it's only a few seconds old (the dashboard polls). */
export function recentReport(uid, maxAgeMs = 4000) {
  const entry = lastRefresh.get(uid)
  return entry && Date.now() - entry.at < maxAgeMs ? entry.report : null
}

/**
 * The hosts the server may take off Vercel for this writer: their trusted
 * claim's domain and its real www twin, unless another account has since
 * proven the domain.
 */
async function releasableHosts(uid, claim) {
  if (!claim?.domain || !WRITABLE.has(claimStanding(uid, claim))) return []
  const hosts = [normalizeDomain(claim.domain), validTwin(claim)].filter(Boolean).filter(isManageableHost)
  const others = await blockingClaims(uid, hosts)
  return others.length ? [] : hosts
}

/** Take the domain (and its www twin) off the writer's account and Bublr's project. */
export async function disconnectDomain(uid) {
  const user = await loadUser(uid)
  const claim = user.customDomain
  if (!claim?.domain) throw new DomainError('There’s no domain connected.', { code: 'no-domain' })
  const hosts = await releasableHosts(uid, claim)
  for (const host of hosts) await removeProjectDomain(host).catch(() => false)
  await firestore.collection('users').doc(uid).update({ customDomain: firebase.firestore.FieldValue.delete() })
  forgetHost(claim.domain, claim.twin)
  lastRefresh.delete(uid)
  return { removed: hosts }
}

/** For account deletion: release the writer's domain at Vercel (only what was really theirs). */
export async function releaseDomains(uid, claim) {
  const hosts = await releasableHosts(uid, claim)
  for (const host of hosts) await removeProjectDomain(host)
  forgetHost(claim?.domain, claim?.twin)
  return hosts
}
