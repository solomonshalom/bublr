// Custom domains end to end against the in-memory Firestore, with Vercel's
// API and the HTTPS check answered by a stubbed fetch and DNS by a table.
// Covers: connecting (with the www twin), the records and fixes the dashboard
// shows, going live, changing and removing domains, claims nobody can forge,
// proving ownership of a domain someone else holds, and which writer a
// request's host belongs to.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

import { installTestCerts, authHeader, call } from './helpers.mjs'
import { resetStore, seed, read } from './mocks/firebase.mjs'
import { domainNudge, mayNeedProof } from '../../src/lib/domain-nudge.js'

process.env.INTEGRATIONS_SECRET = 'test-integrations-secret-that-is-long-enough-123'
process.env.VERCEL_TOKEN = 'vt'
process.env.VERCEL_PROJECT_ID = 'proj'
delete process.env.VERCEL_TEAM_ID
delete process.env.NEXT_PUBLIC_BASE_URL

const server = await import('../../src/lib/custom-domains-server.js')
const { resetRateLimits } = await import('../../src/lib/rate-limit.js')
const sitePages = await import('../../src/lib/site-pages.js')
const { userFeedXml } = await import('../../src/lib/user-feed.js')
const setRoute = (await import('../../src/pages/api/domain/set.js')).default
const verifyRoute = (await import('../../src/pages/api/domain/verify.js')).default
const removeRoute = (await import('../../src/pages/api/domain/remove.js')).default
const lookupRoute = (await import('../../src/pages/api/domain/lookup.js')).default
const pingRoute = (await import('../../src/pages/api/domain/ping.js')).default
const brandingRoute = (await import('../../src/pages/api/domain/branding.js')).default

// --- Fake Vercel + HTTPS ----------------------------------------------------
let vercel // name -> { name, redirect, verified, verification }
let pointed // hosts whose DNS reaches Vercel
let httpsLive // hosts with a certificate
let requests
let vercelDown

globalThis.fetch = async (url, init = {}) => {
  const u = new URL(String(url))
  const method = init.method || 'GET'
  const body = init.body ? JSON.parse(init.body) : null
  requests.push({ url: String(url), method, body })
  const reply = (status, data) => ({ ok: status >= 200 && status < 300, status, json: async () => data, headers: { get: () => null } })

  if (u.hostname === 'api.vercel.com') {
    if (vercelDown) throw new Error('vercel is down')
    let m
    if (method === 'POST' && u.pathname === '/v10/projects/proj/domains') {
      if (body.name === 'taken-elsewhere.com') return reply(409, { error: { message: 'The domain is already assigned to another Vercel project' } })
      if (vercel.has(body.name)) return reply(400, { error: { message: 'Domain already exists on project' } })
      const entry = { name: body.name, createdAt: Date.now(), redirect: body.redirect || null, verified: body.name !== 'other-account.com', verification: body.name === 'other-account.com' ? [{ type: 'TXT', domain: '_vercel.other-account.com', value: 'vc-domain-verify=abc' }] : [] }
      vercel.set(body.name, entry)
      return reply(200, entry)
    }
    if ((m = /^\/v9\/projects\/proj\/domains\/([^/]+)\/verify$/.exec(u.pathname)) && method === 'POST') {
      const entry = vercel.get(decodeURIComponent(m[1]))
      return entry ? reply(200, entry) : reply(404, { error: { message: 'not found' } })
    }
    if ((m = /^\/v9\/projects\/proj\/domains\/([^/]+)$/.exec(u.pathname))) {
      const name = decodeURIComponent(m[1])
      const entry = vercel.get(name)
      if (method === 'GET') return entry ? reply(200, entry) : reply(404, { error: { message: 'not found' } })
      if (method === 'PATCH') {
        if (!entry) return reply(404, {})
        Object.assign(entry, { redirect: body.redirect })
        return reply(200, entry)
      }
      if (method === 'DELETE') {
        vercel.delete(name)
        return entry ? reply(200, {}) : reply(404, {})
      }
    }
    if ((m = /^\/v6\/domains\/([^/]+)\/config$/.exec(u.pathname))) {
      const name = decodeURIComponent(m[1])
      return reply(200, {
        misconfigured: !pointed.has(name),
        configuredBy: pointed.has(name) ? 'A' : null,
        acceptedChallenges: ['http-01'],
        recommendedIPv4: [{ rank: 1, value: ['76.76.21.21'] }],
        recommendedCNAME: [{ rank: 1, value: 'abc123.vercel-dns-017.com.' }],
      })
    }
    return reply(404, { error: { message: 'unhandled ' + u.pathname } })
  }

  if (u.pathname === '/api/domain/ping') {
    if (!httpsLive.has(u.hostname)) {
      const error = new TypeError('fetch failed')
      error.cause = { code: 'ERR_TLS_CERT_ALTNAME_INVALID' }
      throw error
    }
    const n = u.searchParams.get('n')
    return reply(200, { app: 'bublr', host: u.hostname, proof: server.pingProof(n, u.hostname) })
  }
  return reply(404, {})
}

// --- DNS table --------------------------------------------------------------
let dnsTable
server._setDnsForTesting(async (name, type) => {
  const values = dnsTable[`${name} ${type}`]
  if (values === undefined) return { status: dnsTable[`${name} NXDOMAIN`] ? 'nxdomain' : 'nodata', values: [] }
  return { status: values.length ? 'ok' : 'nodata', values }
})

function pointAtVercel(...hosts) {
  for (const h of hosts) {
    pointed.add(h)
    httpsLive.add(h)
    if (h.split('.').length === 2) dnsTable[`${h} A`] = ['76.76.21.21']
    else dnsTable[`${h} CNAME`] = ['abc123.vercel-dns-017.com']
  }
}

// The writer's own _bublr TXT record: needed before any claim is signed
function prove(uid, domain) {
  dnsTable[`_bublr.${domain} TXT`] = [server.ownershipToken(uid, domain)]
}

const pro = { hasCustomDomainAccess: true, subscription: { id: 'sub_1', status: 'active', cancelAtPeriodEnd: false } }

function seedWriter(uid, extra = {}) {
  seed('users', uid, { name: uid, displayName: uid[0].toUpperCase() + uid.slice(1), posts: [], ...pro, ...extra })
}

// Unsigned claims from the old code only count until LEGACY_ROUTING_ENDS, so
// tests about them set the time instead of using today's
const beforeDeadline = Date.parse(server.LEGACY_ROUTING_ENDS) - 1000
const afterDeadline = Date.parse(server.LEGACY_ROUTING_ENDS)

const POST = (headers, body) => ({ method: 'POST', headers, body })

beforeEach(() => {
  resetStore()
  resetRateLimits()
  installTestCerts()
  vercel = new Map()
  pointed = new Set()
  httpsLive = new Set()
  requests = []
  vercelDown = false
  dnsTable = { 'example.com NS': ['ada.ns.cloudflare.com', 'bob.ns.cloudflare.com'], 'grace.com NS': ['ns1.registrar-servers.com'] }
  for (const h of ['example.com', 'www.example.com', 'grace.com', 'www.grace.com', 'blog.example.com']) server.forgetHost(h)
})

test('connect: an apex domain goes on the project with its www twin redirecting to it, and waits for DNS', async () => {
  seedWriter('alice')
  const res = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'https://Example.com/' }))
  assert.equal(res.statusCode, 200, JSON.stringify(res.body))
  assert.equal(res.body.domain, 'example.com')
  assert.equal(res.body.twin, 'www.example.com')
  assert.equal(res.body.status, 'pending')
  assert.equal(res.body.live, false)
  assert.deepEqual([...vercel.keys()], ['example.com', 'www.example.com'])
  assert.equal(vercel.get('www.example.com').redirect, 'example.com')
  assert.equal(vercel.get('example.com').redirect, null)

  // The records the dashboard shows, with the project's own CNAME and the provider
  assert.deepEqual(res.body.records.map(r => [r.type, r.name, r.value, r.state]), [
    ['A', '@', '76.76.21.21', 'missing'],
    ['CNAME', 'www', 'abc123.vercel-dns-017.com', 'missing'],
    ['TXT', '_bublr', server.ownershipToken('alice', 'example.com'), 'missing'],
  ])
  assert.equal(res.body.provider.name, 'Cloudflare')
  const claim = read('users', 'alice').customDomain
  assert.equal(claim.status, 'pending')
  assert.equal(claim.sig, undefined)
  assert.deepEqual(claim.verification.map(v => v.type), ['A', 'CNAME', 'TXT'])
  assert.ok(server.claimIsRegistered('alice', claim))

  // Nothing is routed while pending
  assert.equal((await server.resolveHost('example.com', { autoVerify: false })).state, 'pending')
})

test('connect: the dashboard sees exactly what is wrong, then the domain goes live and is signed', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))

  dnsTable['example.com A'] = ['34.102.136.180']
  dnsTable['example.com AAAA'] = ['2606:4700::6810:84e5']
  let res = await call(verifyRoute, POST(authHeader('alice'), { userId: 'alice' }))
  // Within a few seconds the same report comes back (the page polls)
  assert.equal(res.body.records[0].state, 'missing')
  server.forgetHost('example.com')

  await new Promise(r => setTimeout(r, 0))
  const fresh = await server.refreshDomain('alice')
  assert.equal(fresh.records[0].state, 'wrong')
  assert.match(fresh.records[0].hint, /34\.102\.136\.180/)
  assert.ok(fresh.problems.some(p => p.code === 'aaaa'))

  delete dnsTable['example.com AAAA']
  pointAtVercel('example.com', 'www.example.com')
  // DNS reaches Vercel, but Vercel can't tell writers apart: the TXT record decides
  const notYet = await server.refreshDomain('alice')
  assert.equal(notYet.status, 'pending')
  assert.equal(notYet.records.find(r => r.type === 'TXT').state, 'missing')
  assert.equal(read('users', 'alice').customDomain.sig, undefined)
  prove('alice', 'example.com')
  const live = await server.refreshDomain('alice')
  assert.equal(live.status, 'verified')
  assert.equal(live.https, 'live')
  assert.equal(live.live, true)
  assert.deepEqual(live.records.map(r => [r.type, r.state]), [['A', 'ok'], ['CNAME', 'ok'], ['TXT', 'ok']])
  // Once signed, the TXT record isn't asked for any more
  await new Promise(r => setTimeout(r, 0))
  const after = await server.refreshDomain('alice')
  assert.deepEqual(after.records.map(r => [r.type, r.state]), [['A', 'ok'], ['CNAME', 'ok']])

  const claim = read('users', 'alice').customDomain
  assert.equal(claim.status, 'verified')
  assert.ok(claim.verifiedAt)
  assert.ok(server.claimIsSigned('alice', claim))
  assert.deepEqual(claim.verification, [])

  const site = await server.resolveHost('example.com')
  assert.equal(site.state, 'live')
  assert.equal(site.username, 'alice')
  assert.equal((await server.resolveHost('www.example.com')).state, 'twin')
  assert.deepEqual(server.liveSite({ id: 'alice', ...read('users', 'alice') }), { domain: 'example.com', display: 'example.com', origin: 'https://example.com' })
})

test('connect: DNS set but no certificate yet reads as “securing”, not live', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'blog.example.com' }))
  assert.equal(read('users', 'alice').customDomain.twin, null)
  pointAtVercel('blog.example.com')
  prove('alice', 'blog.example.com')
  httpsLive.delete('blog.example.com')
  const report = await server.refreshDomain('alice')
  assert.equal(report.status, 'verified')
  assert.equal(report.https, 'pending')
  assert.equal(report.live, false)
})

test('connect: a domain already on the project needs the TXT proof first; another Vercel project’s domain is explained', async () => {
  seedWriter('alice')
  vercel.set('example.com', { name: 'example.com', redirect: 'www.example.com', verified: true, verification: [] })
  const first = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  assert.equal(first.statusCode, 409)
  assert.equal(first.body.code, 'claimed')
  assert.match(first.body.error, /already connected to Bublr/)
  assert.equal(vercel.get('example.com').redirect, 'www.example.com')
  assert.ok(!requests.some(r => r.method !== 'GET'), 'nothing changed at Vercel before the proof')
  prove('alice', 'example.com')
  resetRateLimits()
  const res = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com', takeover: true }))
  assert.equal(res.statusCode, 200, JSON.stringify(res.body))
  // The old redirect was taken off so the domain serves the site
  assert.equal(vercel.get('example.com').redirect, null)
  assert.ok(requests.some(r => r.method === 'PATCH'))

  seedWriter('bob')
  const elsewhere = await call(setRoute, POST(authHeader('bob'), { userId: 'bob', domain: 'taken-elsewhere.com' }))
  assert.equal(elsewhere.statusCode, 409)
  assert.equal(elsewhere.body.code, 'in-use-elsewhere')
  assert.match(elsewhere.body.error, /another website hosted on Vercel/)
  assert.equal(read('users', 'bob').customDomain, undefined)
})

test('connect: a domain another Vercel account uses needs the _vercel TXT record, shown as its own row', async () => {
  seedWriter('alice')
  const res = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'other-account.com', includeWww: false }))
  assert.equal(res.statusCode, 200)
  const txt = res.body.records.filter(r => r.type === 'TXT')
  assert.deepEqual(txt.map(r => [r.name, r.purpose]), [['_vercel', 'vercel-ownership'], ['_bublr', 'bublr-ownership']])
  assert.equal(txt[0].value, 'vc-domain-verify=abc')
})

test('connect: refused without a subscription, for someone else, for nonsense input, and when Vercel is down', async () => {
  seed('users', 'free', { name: 'free', posts: [] })
  const free = await call(setRoute, POST(authHeader('free'), { userId: 'free', domain: 'example.com' }))
  assert.equal(free.statusCode, 403)

  seedWriter('alice')
  const other = await call(setRoute, POST(authHeader('bob'), { userId: 'alice', domain: 'example.com' }))
  assert.equal(other.statusCode, 403)

  const bad = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'me@grace.com' }))
  assert.equal(bad.statusCode, 400)
  assert.equal(bad.body.suggestion, 'grace.com')

  vercelDown = true
  const down = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  assert.equal(down.statusCode, 503)
  assert.match(down.body.error, /couldn’t reach our hosting provider/)
  assert.equal(read('users', 'alice').customDomain, undefined)
})

test('change domain: the new pair is added and the old pair leaves the project', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')
  assert.equal((await server.resolveHost('example.com')).state, 'live')

  resetRateLimits()
  const res = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'grace.com' }))
  assert.equal(res.statusCode, 200)
  assert.deepEqual([...vercel.keys()].sort(), ['grace.com', 'www.grace.com'])
  assert.equal(read('users', 'alice').customDomain.domain, 'grace.com')
  assert.equal(res.body.provider.name, 'Namecheap')
  assert.equal((await server.resolveHost('example.com')).state, 'unknown')
})

test('switching the primary from apex to www swaps the redirect at Vercel', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  resetRateLimits()
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'www.example.com' }))
  assert.equal(vercel.get('www.example.com').redirect, null)
  assert.equal(vercel.get('example.com').redirect, 'www.example.com')
  assert.equal(read('users', 'alice').customDomain.twin, 'example.com')
})

test('remove: the domain and its twin leave the project and the account', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  const res = await call(removeRoute, POST(authHeader('alice'), { userId: 'alice' }))
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.body.removed, ['example.com', 'www.example.com'])
  assert.equal(vercel.size, 0)
  assert.equal(read('users', 'alice').customDomain, undefined)
  const again = await call(removeRoute, POST(authHeader('alice'), { userId: 'alice' }))
  assert.equal(again.statusCode, 400)
})

test('claims: someone else’s domain asks for a TXT proof; the proof moves it', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')
  assert.equal(read('users', 'alice').customDomain.status, 'verified')

  seedWriter('bob')
  const blocked = await call(setRoute, POST(authHeader('bob'), { userId: 'bob', domain: 'example.com' }))
  assert.equal(blocked.statusCode, 409)
  assert.equal(blocked.body.code, 'claimed')
  const proof = blocked.body.ownership
  assert.deepEqual([proof.type, proof.name, proof.host], ['TXT', '_bublr', '_bublr.example.com'])
  assert.equal(proof.value, server.ownershipToken('bob', 'example.com'))
  assert.notEqual(proof.value, server.ownershipToken('alice', 'example.com'))

  // Alice's token in DNS doesn't help Bob
  dnsTable['_bublr.example.com TXT'] = [server.ownershipToken('alice', 'example.com')]
  const wrongProof = await call(setRoute, POST(authHeader('bob'), { userId: 'bob', domain: 'example.com', takeover: true }))
  assert.equal(wrongProof.statusCode, 409)
  assert.match(wrongProof.body.error, /don’t see the TXT record/)
  assert.ok(read('users', 'alice').customDomain)

  dnsTable['_bublr.example.com TXT'] = [proof.value]
  const moved = await call(setRoute, POST(authHeader('bob'), { userId: 'bob', domain: 'example.com', takeover: true }))
  assert.equal(moved.statusCode, 200, JSON.stringify(moved.body))
  assert.equal(read('users', 'alice').customDomain, undefined)
  assert.equal(read('users', 'bob').customDomain.status, 'verified')
  assert.equal((await server.resolveHost('example.com')).username, 'bob')
})

test('claims: a fresh pending claim holds the domain for a week, an old one doesn’t', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  assert.ok(server.claimIsRegistered('alice', read('users', 'alice').customDomain))
  seedWriter('bob')
  const blocked = await call(setRoute, POST(authHeader('bob'), { userId: 'bob', domain: 'example.com' }))
  assert.equal(blocked.statusCode, 409)

  // Eight days on, Alice never set up DNS. The domain is still on Bublr's
  // project, so Bob proves it's his, and gets it
  const later = new Date(Date.now() + 8 * 86400e3)
  await assert.rejects(server.connectDomain('bob', 'example.com', { now: later }), { code: 'claimed' })
  prove('bob', 'example.com')
  const report = await server.connectDomain('bob', 'example.com', { now: later, takeover: true })
  assert.equal(report.domain, 'example.com')
  // ...and Alice's old claim can't come back to life
  pointAtVercel('example.com', 'www.example.com')
  const alice = await server.refreshDomain('alice', { now: later })
  assert.equal(alice.status, 'pending')
  assert.equal(read('users', 'alice').customDomain.sig, undefined)
  const bob = await server.refreshDomain('bob', { now: later })
  assert.equal(bob.status, 'verified')
})

test('forged claims never route a domain, and pressing verify on one never signs it', async () => {
  // Alice's real, signed claim
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')

  // Mallory writes a "verified" claim straight into her own document, or copies Alice's signature
  seedWriter('mallory', { customDomain: { domain: 'example.com', status: 'verified', verifiedAt: '2020-01-01T00:00:00.000Z' } })
  server.forgetHost('example.com')
  assert.equal((await server.resolveHost('example.com')).username, 'alice')
  seedWriter('mallory', { customDomain: { ...read('users', 'alice').customDomain } })
  server.forgetHost('example.com')
  assert.equal((await server.resolveHost('example.com')).username, 'alice')

  // Verify on a hand-written pending claim (any date): nothing is signed
  for (const addedAt of [new Date().toISOString(), '2020-01-01T00:00:00.000Z']) {
    seedWriter('mallory', { customDomain: { domain: 'example.com', twin: null, status: 'pending', addedAt } })
    const attempt = await call(verifyRoute, POST(authHeader('mallory'), { userId: 'mallory' }))
    assert.equal(attempt.body.verified, false)
    assert.equal(attempt.body.blocked, 'reconnect')
    assert.equal(read('users', 'mallory').customDomain.sig, undefined)
  }
  seedWriter('mallory', { customDomain: { domain: 'example.com', status: 'verified', verifiedAt: '2026-01-01T00:00:00.000Z' } })
  assert.equal((await server.refreshDomain('mallory', { now: new Date(beforeDeadline) })).blocked, 'claimed')
  assert.equal(read('users', 'mallory').customDomain.sig, undefined)

  // A claim made up after this deploy is ignored, even alone
  seed('users', 'mallory', { name: 'mallory', ...pro, posts: [], customDomain: { domain: 'grace.com', status: 'verified', verifiedAt: '2027-01-01T00:00:00.000Z' } })
  assert.equal((await server.resolveHost('grace.com')).state, 'unknown')
  seed('users', 'mallory', { name: 'mallory', ...pro, posts: [], customDomain: { domain: 'grace.com', status: 'pending', addedAt: '2027-01-01T00:00:00.000Z', claimSig: 'made-up' } })
  pointAtVercel('grace.com')
  assert.equal((await server.refreshDomain('mallory')).blocked, 'reconnect')
})

test('deleting the owner’s claim and connecting the domain again needs the owner’s TXT record', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')

  // Mallory wipes Alice's field (user documents are world-writable) and connects it herself
  const aliceDoc = read('users', 'alice')
  delete aliceDoc.customDomain
  seed('users', 'alice', aliceDoc)
  seedWriter('mallory')
  const res = await call(setRoute, POST(authHeader('mallory'), { userId: 'mallory', domain: 'example.com', takeover: true }))
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.code, 'claimed')
  assert.equal(read('users', 'mallory').customDomain, undefined)
  assert.equal(vercel.get('example.com').redirect, null)
  assert.equal(vercel.get('www.example.com').redirect, 'example.com')

  // Alice gets it back the same way: her TXT record is still there
  resetRateLimits()
  const back = await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com', takeover: true }))
  assert.equal(back.statusCode, 200, JSON.stringify(back.body))
  assert.equal(back.body.live, true)
})

test('Bublr’s own hosts, and hosts from hand-written claims, are never sent to Vercel', async () => {
  const changes = () => requests.filter(r => r.url.includes('api.vercel.com') && r.method !== 'GET')
  seedWriter('mallory', { customDomain: { domain: 'www.bublr.life', twin: 'bublr.life', status: 'verified', verifiedAt: '2020-01-01T00:00:00.000Z' } })
  await call(removeRoute, POST(authHeader('mallory'), { userId: 'mallory' }))
  seedWriter('mallory', { customDomain: { domain: 'evil-x.com', twin: 'www.bublr.life', status: 'pending', addedAt: '2020-01-01T00:00:00.000Z' } })
  await call(verifyRoute, POST(authHeader('mallory'), { userId: 'mallory' }))

  // A victim's domain written in as her "previous" domain, then a domain change
  vercel.set('victim.com', { name: 'victim.com', redirect: null, verified: true, createdAt: 1 })
  seedWriter('mallory', { customDomain: { domain: 'victim.com', status: 'verified', verifiedAt: '2027-02-02T00:00:00.000Z' } })
  resetRateLimits()
  await call(setRoute, POST(authHeader('mallory'), { userId: 'mallory', domain: 'grace.com', includeWww: false }))
  assert.ok(vercel.has('victim.com'))
  assert.deepEqual(changes().map(r => `${r.method} ${new URL(r.url).pathname}`), ['POST /v10/projects/proj/domains', 'POST /v9/projects/proj/domains/grace.com/verify'])

  assert.equal(server.isManageableHost('bublr.life'), false)
  assert.equal(server.isManageableHost('www.bublr.life.'), false)
  assert.equal(server.isManageableHost('x.vercel.app'), false)
  assert.equal(server.isManageableHost('localhost'), false)
  assert.equal(server.isManageableHost('example.com'), true)
  assert.equal((await server.ensureProjectDomain('www.bublr.life')).ok, false)
  assert.equal((await server.ensureProjectDomain('evil-x.com', { redirect: 'bublr.life' })).ok, false)
  assert.equal(await server.removeProjectDomain('bublr.life'), false)
})

test('a hand-written legacy claim can neither remove a writer’s domain nor rewire its redirect', async () => {
  // Alice: signed and live, apex only
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com', includeWww: false }))
  pointAtVercel('example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')
  assert.equal(read('users', 'alice').customDomain.status, 'verified')

  // G2: Mallory makes Alice's domain her "previous" one, then switches domains
  seedWriter('mallory', { customDomain: { domain: 'example.com', status: 'verified', verifiedAt: '2026-01-01T00:00:00.000Z' } })
  resetRateLimits()
  await call(setRoute, POST(authHeader('mallory'), { userId: 'mallory', domain: 'grace.com', includeWww: false }))
  assert.ok(vercel.has('example.com'), 'Alice’s domain stays on the project')

  // H: Mallory claims the www twin Alice never added, pointing its "twin" at Alice's apex
  seedWriter('mallory', { customDomain: { domain: 'www.example.com', twin: 'example.com', status: 'verified', verifiedAt: '2026-01-01T00:00:00.000Z' } })
  await call(verifyRoute, POST(authHeader('mallory'), { userId: 'mallory' }))
  assert.equal(vercel.get('example.com').redirect, null)
  assert.equal(vercel.has('www.example.com'), false)
  // An existing domain is never rewired by a re-check
  assert.equal((await server.ensureProjectDomain('example.com', { redirect: 'grace.com' })).unchanged, true)
  assert.equal(vercel.get('example.com').redirect, null)
})

test('the Posts page reminds a writer whose older domain still needs its TXT record', async () => {
  const claim = { domain: 'frank.net', status: 'verified', verifiedAt: '2026-06-01T00:00:00.000Z' }
  vercel.set('frank.net', { name: 'frank.net', redirect: null, verified: true, createdAt: Date.parse('2026-06-01') })
  seedWriter('frank', { customDomain: claim })
  pointAtVercel('frank.net')
  const before = new Date(beforeDeadline)
  const after = new Date(afterDeadline)

  assert.equal(mayNeedProof(read('users', 'frank').customDomain), true)
  assert.deepEqual(domainNudge(await server.refreshDomain('frank', { now: before })), {
    kind: 'proof',
    domain: 'frank.net',
    deadline: server.LEGACY_ROUTING_ENDS,
  })
  // The deadline passed without it: the domain stopped, and must be connected again
  const late = await server.refreshDomain('frank', { now: after })
  assert.deepEqual(domainNudge(late), { kind: 'stopped', domain: 'frank.net' })
  assert.equal(domainNudge({ ...late, access: false }), null)

  // Once the record is in, the check signs the claim and there's nothing to say
  prove('frank', 'frank.net')
  assert.equal(domainNudge(await server.refreshDomain('frank', { now: before })), null)
  assert.equal(mayNeedProof(read('users', 'frank').customDomain), false)
  assert.equal(mayNeedProof({ domain: 'x.com', status: 'pending' }), false)
  assert.equal(mayNeedProof(undefined), false)
  assert.equal(domainNudge(null), null)
})

test('claims from before this deploy keep routing until their TXT record is in, if Vercel had them first', async () => {
  vercel.set('carol.net', { name: 'carol.net', redirect: null, verified: true, createdAt: Date.parse('2026-06-01') })
  seedWriter('carol', { customDomain: { domain: 'carol.net', status: 'verified', verifiedAt: '2026-06-01T00:00:00.000Z' } })
  pointAtVercel('carol.net')
  const legacy = await server.resolveHost('carol.net', { now: beforeDeadline })
  assert.equal(legacy.state, 'live')
  assert.equal((await server.resolveHost('carol.net', { now: afterDeadline, useCache: false })).state, 'unknown')
  // Not signed just by being visited
  assert.equal(read('users', 'carol').customDomain.sig, undefined)

  const report = await server.refreshDomain('carol', { now: new Date(beforeDeadline) })
  assert.equal(report.live, true)
  assert.equal(report.needsProof, true)
  assert.equal(report.proofDeadline, server.LEGACY_ROUTING_ENDS)
  assert.equal(report.records.find(r => r.purpose === 'bublr-ownership').state, 'missing')

  prove('carol', 'carol.net')
  const signed = await server.refreshDomain('carol', { now: new Date(beforeDeadline) })
  assert.equal(signed.needsProof, false)
  assert.equal((await server.resolveHost('carol.net', { now: afterDeadline, useCache: false })).state, 'live')
  assert.ok(server.claimIsSigned('carol', read('users', 'carol').customDomain))
  assert.equal(read('users', 'carol').customDomain.verifiedAt, '2026-06-01T00:00:00.000Z')

  // A domain whose DNS names someone else as its owner stops routing a legacy claim
  vercel.set('erin.net', { name: 'erin.net', redirect: null, verified: true, createdAt: Date.parse('2026-06-01') })
  seedWriter('mallory', { customDomain: { domain: 'erin.net', status: 'verified', verifiedAt: '2026-06-01T00:00:00.000Z' } })
  prove('erin', 'erin.net')
  assert.equal((await server.resolveHost('erin.net', { now: beforeDeadline })).state, 'unknown')

  // The same kind of claim on a domain Vercel only got after this deploy routes nothing
  vercel.set('dave.net', { name: 'dave.net', redirect: null, verified: true, createdAt: Date.parse('2026-12-05') })
  seedWriter('dave', { customDomain: { domain: 'dave.net', status: 'verified', verifiedAt: '2026-06-01T00:00:00.000Z' } })
  assert.equal((await server.resolveHost('dave.net', { now: beforeDeadline })).state, 'unknown')
})

test('account deletion releases only the writer’s own, trusted domain', async () => {
  const { deleteAccountData } = await import('../../src/lib/delete-account.js')
  seedWriter('mallory', { customDomain: { domain: 'victim.com', twin: 'www.victim.com', status: 'verified', verifiedAt: '2027-01-01T00:00:00.000Z' } })
  vercel.set('victim.com', { name: 'victim.com', verified: true })
  await deleteAccountData('mallory')
  assert.ok(vercel.has('victim.com'))

  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  await deleteAccountData('alice')
  assert.equal(vercel.has('example.com'), false)
  assert.equal(vercel.has('www.example.com'), false)
})

test('host states: paused when the subscription ended, pending goes live on its own once DNS works', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')

  // A visitor arrives on the pending domain: it's checked there and then
  const site = await server.resolveHost('example.com')
  assert.equal(site.state, 'live')
  assert.equal(read('users', 'alice').customDomain.status, 'verified')

  seedWriter('alice', { ...read('users', 'alice'), hasCustomDomainAccess: false })
  server.forgetHost('example.com')
  const paused = await server.resolveHost('example.com')
  assert.equal(paused.state, 'paused')
  assert.equal(server.liveSite({ id: 'alice', ...read('users', 'alice') }), null)

  const loaded = await sitePages.loadSite({ params: { site: 'example.com' }, req: { headers: { host: 'example.com' } }, res: { setHeader() {} } }, '/a-post')
  assert.deepEqual(loaded.result, { redirect: { destination: 'https://bublr.life/alice/a-post', statusCode: 307 } })
})

test('site pages: twins go to the primary, unknown hosts to bublr.life, pending shows a notice', async () => {
  seedWriter('alice')
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  const res = { headers: {}, setHeader(k, v) { this.headers[k] = v } }
  const ctx = host => ({ params: { site: host }, req: { headers: { host } }, res })

  const pending = await sitePages.loadSite(ctx('example.com'), '/')
  assert.equal(pending.result.props.notice.kind, 'pending')
  assert.equal(res.statusCode, 503)

  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')
  const twin = await sitePages.loadSite(ctx('www.example.com'), '/hello?x=1')
  assert.deepEqual(twin.result.redirect, { destination: 'https://example.com/hello?x=1', statusCode: 308 })

  const unknown = await sitePages.loadSite(ctx('nobody.org'), '/explore')
  assert.deepEqual(unknown.result.redirect, { destination: 'https://bublr.life/explore', statusCode: 307 })

  const live = await sitePages.loadSite(ctx('example.com'), '/')
  assert.equal(live.site.username, 'alice')

  // Redirects never turn into //elsewhere, and /_sites/… on bublr.life is not a page
  assert.equal(sitePages.redirectTo('//evil.example/x').redirect.destination, '/evil.example/x')
  assert.equal(sitePages.redirectTo('/\\evil.example').redirect.destination, '/evil.example')
  assert.equal(sitePages.redirectTo('https://example.com/a').redirect.destination, 'https://example.com/a')
  const env = process.env.NODE_ENV
  process.env.NODE_ENV = 'production'
  const direct = await sitePages.loadSite({ params: { site: 'evil.example' }, req: { headers: { host: 'bublr.life' } }, res }, '/')
  process.env.NODE_ENV = env
  assert.deepEqual(direct.result, { notFound: true })
})

test('lookup (kept for older callers) and the HTTPS ping', async () => {
  seedWriter('alice', { customBranding: { footerText: 'Hi' } })
  await call(setRoute, POST(authHeader('alice'), { userId: 'alice', domain: 'example.com' }))
  const before = await call(lookupRoute, { method: 'GET', query: { domain: 'example.com' } })
  assert.equal(before.statusCode, 404)
  pointAtVercel('example.com', 'www.example.com')
  prove('alice', 'example.com')
  await server.refreshDomain('alice')
  const after = await call(lookupRoute, { method: 'GET', query: { domain: 'EXAMPLE.com' } })
  assert.equal(after.statusCode, 200)
  assert.deepEqual(after.body, { userId: 'alice', userName: 'alice', displayName: 'Alice', customBranding: { footerText: 'Hi' } })

  const ping = await call(pingRoute, { method: 'GET', query: { n: 'abc' }, headers: { host: 'example.com' } })
  assert.equal(ping.body.app, 'bublr')
  assert.equal(ping.body.proof, server.pingProof('abc', 'example.com'))
  assert.notEqual(server.pingProof('abc', 'other.com'), ping.body.proof)
})

test('branding: one clean line of text, only with a subscription', async () => {
  seedWriter('alice')
  const res = await call(brandingRoute, POST(authHeader('alice'), { userId: 'alice', footerText: '  Written\nby   Alice\u0007 ' }))
  assert.equal(res.statusCode, 200)
  assert.equal(read('users', 'alice').customBranding.footerText, 'Written by Alice')
  const long = await call(brandingRoute, POST(authHeader('alice'), { userId: 'alice', footerText: 'x'.repeat(101) }))
  assert.equal(long.statusCode, 400)
  const notText = await call(brandingRoute, POST(authHeader('alice'), { userId: 'alice', footerText: { a: 1 } }))
  assert.equal(notText.statusCode, 400)
  seed('users', 'free', { name: 'free', posts: [] })
  const free = await call(brandingRoute, POST(authHeader('free'), { userId: 'free', footerText: 'x' }))
  assert.equal(free.statusCode, 403)
})

test('feeds and sitemaps on a writer’s domain', () => {
  const user = { id: 'alice', name: 'alice', displayName: 'Alice', photo: '' }
  const posts = [{ id: 'p1', slug: 'hello', title: 'Fish & chips', content: '<p>A long enough first paragraph about fish and chips by the sea.</p>', lastEdited: Date.UTC(2026, 10, 1) }]
  const xml = userFeedXml(user, posts, { origin: 'https://example.com', feedUrl: 'https://example.com/feed.xml' })
  assert.match(xml, /<title>Alice<\/title>/)
  assert.match(xml, /<link>https:\/\/example\.com\/hello<\/link>/)
  // GUIDs stay on bublr.life so readers never see a post twice
  assert.match(xml, /<guid isPermaLink="true">https:\/\/bublr\.life\/alice\/hello<\/guid>/)
  assert.match(xml, /<title>Fish &amp; chips<\/title>/)
  // The description comes from the post (it used to read “300” when there was no excerpt)
  assert.match(xml, /<description><!\[CDATA\[A long enough first paragraph/)
  const main = userFeedXml(user, posts)
  assert.match(main, /<title>Alice on Bublr<\/title>/)
  assert.match(main, /<link>https:\/\/bublr\.life\/alice\/hello<\/link>/)

  const sitemap = sitePages.siteSitemapXml('https://example.com', {
    ...user,
    posts: [
      { id: 'p1', slug: 'hello', published: true, lastEdited: Date.UTC(2026, 10, 1) },
      { id: 'p2', slug: 'draft', published: false },
    ],
  })
  assert.match(sitemap, /<loc>https:\/\/example\.com\/<\/loc>/)
  assert.match(sitemap, /<loc>https:\/\/example\.com\/hello<\/loc>\n\s*<lastmod>2026-11-01T00:00:00Z<\/lastmod>/)
  assert.doesNotMatch(sitemap, /draft/)
})
