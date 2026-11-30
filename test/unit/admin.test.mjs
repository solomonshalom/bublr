// The owner-only admin console: who gets in, what each action does, what the
// snapshot leaves out, and the sealed record of actions.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

process.env.INTEGRATIONS_SECRET = 'test-integrations-secret-that-is-long-enough-123'
process.env.GROQ_API_KEY = 'test-groq-key'

import { installTestCerts, authHeader, call } from './helpers.mjs'
import { resetStore, seed, read, all, Timestamp } from './mocks/firebase.mjs'
import { setModerationVerdict, resetGroq } from './mocks/groq.mjs'
import { OWNER_UIDS, isOwnerUid, ADMIN_SESSION_SECONDS } from '../../src/lib/admin/access.js'
import { _resetAdminFailures } from '../../src/lib/admin/guard.js'
import { invalidateSnapshot } from '../../src/lib/admin/data.js'
import { setPostPublished } from '../../src/lib/publishing.js'
import { toPublicUser, toPublicPost } from '../../src/lib/public-user.js'
import { deleteAccountData } from '../../src/lib/delete-account.js'
import { buildOverview, toCsv, matchesQuery, sortPosts, weekStart } from '../../src/lib/admin/overview.js'
import { textOf, postStatus } from '../../src/lib/admin/summaries.js'

const session = (await import('../../src/pages/api/admin/session.js')).default
const snapshot = (await import('../../src/pages/api/admin/snapshot.js')).default
const postsRoute = (await import('../../src/pages/api/admin/posts.js')).default
const postRoute = (await import('../../src/pages/api/admin/post.js')).default
const writerRoute = (await import('../../src/pages/api/admin/writer.js')).default
const logRoute = (await import('../../src/pages/api/admin/log.js')).default

const OWNER = OWNER_UIDS[0]
const now = () => Math.floor(Date.now() / 1000)
const owner = (age = 60) => authHeader(OWNER, { auth_time: now() - age })
const GET = (headers, query = {}) => ({ method: 'GET', headers, query })
const POST = (headers, body) => ({ method: 'POST', headers, body })

beforeEach(() => {
  installTestCerts()
  resetStore()
  resetGroq()
  invalidateSnapshot()
  _resetAdminFailures()
  globalThis.fetch = async () => ({ ok: true, json: async () => ({}) })

  seed('users', OWNER, { name: 'solomon', displayName: 'Solomon', email: 'owner@example.com', posts: ['o1'] })
  seed('users', 'alice', {
    name: 'alice',
    displayName: 'Alice',
    email: 'alice@example.com',
    about: 'I write <b>things</b>',
    posts: ['a1', 'a2', 'a3'],
    subscribers: [{ email: 'reader@example.com' }, { email: 'later@example.com', pending: true }],
    followers: ['bob'],
    apiKeys: [{ id: 'k1', name: 'Zapier', keyHash: 'secret-hash', keyPrefix: 'bublr_sk_ab' }],
    integrations: { payments: { provider: 'stripe', mode: 'live', keySealed: 'v1.sealed.secret.value' } },
    hasCustomDomainAccess: true,
    subscription: { status: 'active', cancelAtPeriodEnd: false, currentPeriodEnd: Timestamp.fromDate(new Date(Date.now() + 86400000)) },
    customDomain: { domain: 'alice.example.com', status: 'verified', sig: 'sig', claimSig: 'claim' },
  })
  seed('users', 'bob', { name: 'bob', displayName: 'Bob', posts: ['b1'] })
  seed('posts', 'o1', { author: OWNER, title: 'Owner post', slug: 'owner-post', published: true, content: '<p>hi</p>', lastEdited: Timestamp.now() })
  seed('posts', 'a1', {
    author: 'alice',
    title: 'Live &amp; well',
    slug: 'live',
    published: true,
    views: 40,
    likes: 2,
    likedBy: ['bob'],
    content: '<p>One two three four</p>',
    lastEdited: Timestamp.now(),
  })
  seed('posts', 'a2', {
    author: 'alice',
    title: 'Draft',
    slug: 'draft',
    published: false,
    shareToken: 'f'.repeat(48),
    content: '<p>draft</p>',
    lastEdited: Timestamp.now(),
  })
  seed('posts', 'a3', {
    author: 'alice',
    title: 'Spammy',
    slug: 'spammy',
    published: false,
    moderationCategory: 'spam',
    moderationReason: 'Links to a casino',
    content: '<p>buy</p>',
    lastEdited: Timestamp.now(),
  })
  seed('posts', 'b1', { author: 'bob', title: 'Bob writes', slug: 'bob-writes', published: true, views: 5, content: '<p>x</p>', lastEdited: Timestamp.now() })
})

/* ------------------------------------------------------------- the gate */

test('access: exactly one owner, and the list cannot be changed at run time', () => {
  assert.equal(OWNER_UIDS.length, 1)
  assert.ok(Object.isFrozen(OWNER_UIDS))
  assert.equal(isOwnerUid(OWNER), true)
  assert.equal(isOwnerUid('alice'), false)
  assert.equal(isOwnerUid(undefined), false)
  assert.equal(isOwnerUid(['5biApbHLeueOH7tpS4EQeTIFSV93']), false)
})

test('gate: no token, a bad token and a signed-in writer all get a plain 404', async () => {
  for (const headers of [{}, { authorization: 'Bearer nope' }, authHeader('alice')]) {
    const res = await call(session, GET(headers))
    assert.equal(res.statusCode, 404)
    assert.deepEqual(res.body, { error: 'Not found' })
    assert.equal(res.headers['cache-control'], 'private, no-store, max-age=0')
    assert.equal(res.headers['x-robots-tag'], 'noindex, nofollow')
  }
  // Even with the owner's uid in the body
  const res = await call(snapshot, { method: 'GET', headers: authHeader('alice'), query: { uid: OWNER } })
  assert.equal(res.statusCode, 404)
})

test('gate: a token from another project or with a forged signature is refused', async () => {
  const other = await call(session, GET(authHeader(OWNER, { aud: 'someone-else', iss: 'https://securetoken.google.com/someone-else' })))
  assert.equal(other.statusCode, 404)
  const { wrongKey } = await import('./helpers.mjs')
  const forged = await call(session, GET(authHeader(OWNER, {}, { signWith: wrongKey })))
  assert.equal(forged.statusCode, 404)
})

test('gate: the owner needs a sign-in from the last 12 hours', async () => {
  const fresh = await call(session, GET(owner()))
  assert.equal(fresh.statusCode, 200)
  assert.equal(fresh.body.ok, true)

  const stale = await call(session, GET(owner(ADMIN_SESSION_SECONDS + 60)))
  assert.equal(stale.statusCode, 401)
  assert.equal(stale.body.code, 'ADMIN_LOCKED')
})

test('gate: deleting needs a sign-in from the last 10 minutes', async () => {
  const res = await call(postsRoute, POST(owner(30 * 60), { action: 'delete', ids: ['b1'] }))
  assert.equal(res.statusCode, 401)
  assert.equal(res.body.code, 'ADMIN_CONFIRM')
  assert.ok(read('posts', 'b1'), 'nothing was deleted')

  const writer = await call(writerRoute, POST(owner(30 * 60), { id: 'bob', action: 'delete', confirm: 'bob' }))
  assert.equal(writer.body.code, 'ADMIN_CONFIRM')
  assert.ok(read('users', 'bob'))
})

test('gate: wrong methods are refused for the owner only after the identity check', async () => {
  const outsider = await call(postsRoute, { method: 'GET', headers: authHeader('alice'), query: {} })
  assert.equal(outsider.statusCode, 404)
  const ownerRes = await call(postsRoute, { method: 'GET', headers: owner(), query: {} })
  assert.equal(ownerRes.statusCode, 405)
})

test('gate: too many failed attempts from one address are cut off, but never the owner', async () => {
  const req = { method: 'GET', headers: { 'x-forwarded-for': '203.0.113.9' }, query: {} }
  for (let i = 0; i < 40; i++) await call(session, req)
  const blocked = await call(session, { ...req, headers: { ...req.headers, ...authHeader('alice') } })
  assert.equal(blocked.statusCode, 429)
  // Someone on the same network can't lock the owner out
  const ownerRes = await call(session, { ...req, headers: { ...req.headers, ...owner() } })
  assert.equal(ownerRes.statusCode, 200)
  // A forged token naming the owner still fails the signature check
  const { wrongKey } = await import('./helpers.mjs')
  const forged = await call(session, { ...req, headers: { ...req.headers, ...authHeader(OWNER, {}, { signWith: wrongKey }) } })
  assert.equal(forged.statusCode, 404)
})

/* ------------------------------------------------------------ snapshot */

test('snapshot: every post and writer, summarized, with no secrets', async () => {
  const res = await call(snapshot, GET(owner()))
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.posts.length, 5)
  assert.equal(res.body.users.length, 3)

  const alice = res.body.users.find(u => u.id === 'alice')
  assert.equal(alice.posts, 3)
  assert.equal(alice.live, 1)
  assert.equal(alice.views, 40)
  assert.equal(alice.subscribers, 1)
  assert.equal(alice.pendingSubscribers, 1)
  assert.equal(alice.plan.tier, 'pro')
  assert.equal(alice.plan.active, true)
  assert.deepEqual(alice.domain, { domain: 'alice.example.com', status: 'verified', signed: true })
  assert.equal(alice.about, 'I write things')

  const a1 = res.body.posts.find(p => p.id === 'a1')
  assert.equal(a1.title, 'Live & well')
  assert.equal(a1.status, 'live')
  assert.equal(a1.words, 4)
  assert.equal(res.body.posts.find(p => p.id === 'a3').status, 'flagged')
  assert.equal(res.body.posts.find(p => p.id === 'a2').shared, true)

  const text = JSON.stringify(res.body)
  for (const secret of ['secret-hash', 'v1.sealed.secret.value', 'reader@example.com', 'f'.repeat(48), 'claim', 'likedBy']) {
    assert.ok(!text.includes(secret), `snapshot leaks ${secret}`)
  }
})

test('writer detail: connections as status only, API keys by name', async () => {
  const res = await call(writerRoute, GET(owner(), { id: 'alice' }))
  assert.equal(res.statusCode, 200)
  assert.deepEqual(res.body.writer.integrations.payments, { provider: 'stripe', mode: 'live' })
  assert.deepEqual(res.body.writer.apiKeyList.map(k => k.name), ['Zapier'])
  assert.equal(res.body.posts.length, 3)
  const text = JSON.stringify(res.body)
  assert.ok(!text.includes('secret-hash'))
  assert.ok(!text.includes('v1.sealed.secret.value'))
  assert.ok(!text.includes('reader@example.com'))
})

test('post detail: content is sanitized before it reaches the console', async () => {
  seed('posts', 'x1', { author: 'bob', title: 'X', slug: 'x', published: true, content: '<p>ok</p><script>alert(1)</script><img src=x onerror=alert(1)>' })
  const res = await call(postRoute, GET(owner(), { id: 'x1' }))
  assert.equal(res.statusCode, 200)
  assert.ok(!res.body.post.html.includes('<script'))
  assert.ok(!res.body.post.html.includes('onerror'))
  assert.equal(res.body.author.name, 'bob')
})

/* ------------------------------------------------------------ post actions */

test('takedown: needs a reason, keeps the post off the site, and publishing refuses it', async () => {
  const noReason = await call(postsRoute, POST(owner(), { action: 'takedown', ids: ['a1'] }))
  assert.equal(noReason.statusCode, 400)
  assert.equal(read('posts', 'a1').published, true)

  const res = await call(postsRoute, POST(owner(), { action: 'takedown', ids: ['a1'], reason: 'Spam' }))
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.ok, 1)
  const post = read('posts', 'a1')
  assert.equal(post.published, false)
  assert.equal(post.takedownReason, 'Spam')
  assert.equal(post.takenDownWasLive, true)

  const attempt = await setPostPublished({ postId: 'a1', publish: true })
  assert.equal(attempt.published, false)
  assert.equal(attempt.moderated, true)
  assert.equal(attempt.category, 'takedown')
  assert.equal(attempt.reason, 'Spam')
  assert.equal(read('posts', 'a1').published, false)
  assert.ok(read('posts', 'a1').takedownSig, 'the takedown is signed')

  // Takedown fields never reach public pages
  const pub = toPublicPost(read('posts', 'a1'))
  assert.equal(pub.takenDownAt, undefined)
  assert.equal(pub.takedownReason, undefined)

  const restore = await call(postsRoute, POST(owner(), { action: 'restore', ids: ['a1'] }))
  assert.equal(restore.body.ok, 1)
  assert.equal(read('posts', 'a1').published, true)
  assert.equal(read('posts', 'a1').takenDownAt, undefined)
})

test('live: puts a flagged post up without emailing anyone, and clears the flag', async () => {
  const res = await call(postsRoute, POST(owner(), { action: 'live', ids: ['a3'] }))
  assert.equal(res.body.ok, 1)
  const post = read('posts', 'a3')
  assert.equal(post.published, true)
  assert.equal(post.moderationCategory, 'none')
  assert.equal(post.moderationReason, undefined)
  assert.equal(all('notifications').length, 0)
})

test('bulk: one action on many posts, each reported on its own', async () => {
  const res = await call(postsRoute, POST(owner(), { action: 'unpublish', ids: ['a1', 'b1', 'a2', 'missing'] }))
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.ok, 3)
  assert.equal(res.body.failed, 1)
  assert.equal(res.body.results.find(r => r.id === 'a2').skipped, 'Already off the site')
  assert.equal(read('posts', 'a1').published, false)
  assert.equal(read('posts', 'b1').published, false)

  const tooMany = await call(postsRoute, POST(owner(), { action: 'unpublish', ids: Array.from({ length: 201 }, (_, i) => `p${i}`) }))
  assert.equal(tooMany.statusCode, 400)
  const tooManyChecks = await call(postsRoute, POST(owner(), { action: 'check', ids: Array.from({ length: 21 }, (_, i) => `p${i}`) }))
  assert.equal(tooManyChecks.statusCode, 400)
  const unknown = await call(postsRoute, POST(owner(), { action: 'publish-everything', ids: ['a1'] }))
  assert.equal(unknown.statusCode, 400)
})

test('unshare and check', async () => {
  await call(postsRoute, POST(owner(), { action: 'unshare', ids: ['a2'] }))
  assert.equal(read('posts', 'a2').shareToken, undefined)

  setModerationVerdict({ shouldUnpublish: true, reason: 'Casino links', category: 'spam' })
  seed('posts', 'long', { author: 'bob', title: 'A long enough title', slug: 'long', published: true, content: `<p>${'word '.repeat(40)}</p>` })
  const res = await call(postsRoute, POST(owner(), { action: 'check', ids: ['long'] }))
  assert.deepEqual(res.body.results[0].verdict, { flag: true, category: 'spam', reason: 'Casino links' })
  assert.equal(read('posts', 'long').published, true, 'a check changes nothing')
})

test('delete: removes the post and its place in the writer’s list', async () => {
  const res = await call(postsRoute, POST(owner(), { action: 'delete', ids: ['a2'] }))
  assert.equal(res.statusCode, 200)
  assert.equal(read('posts', 'a2'), undefined)
  assert.deepEqual(read('users', 'alice').posts, ['a1', 'a3'])
})

test('edit: title, slug, excerpt and colour, with the slug checked against the writer’s other posts', async () => {
  const clash = await call(postRoute, POST(owner(), { id: 'a2', patch: { slug: 'live' } }))
  assert.equal(clash.statusCode, 409)
  const bad = await call(postRoute, POST(owner(), { id: 'a2', patch: { slug: 'Not a slug!' } }))
  assert.equal(bad.statusCode, 400)
  const badColor = await call(postRoute, POST(owner(), { id: 'a2', patch: { dotColor: 'red' } }))
  assert.equal(badColor.statusCode, 400)

  const ok = await call(postRoute, POST(owner(), { id: 'a2', patch: { title: '  New <b>title</b> & more ', slug: 'new-title', excerpt: 'Short', dotColor: '#4d96ff' } }))
  assert.equal(ok.statusCode, 200)
  const post = read('posts', 'a2')
  // Stored like the editor stores it: escaped inline HTML
  assert.equal(post.title, 'New &lt;b&gt;title&lt;/b&gt; &amp; more')
  assert.equal(post.slug, 'new-title')
  assert.equal(post.excerpt, 'Short')
  assert.equal(post.dotColor, '#4D96FF')
})

/* ---------------------------------------------------------- writer actions */

test('suspend: hides live posts, blocks publishing, stays private; unsuspend brings them back', async () => {
  const noReason = await call(writerRoute, POST(owner(), { id: 'alice', action: 'suspend' }))
  assert.equal(noReason.statusCode, 400)

  const res = await call(writerRoute, POST(owner(), { id: 'alice', action: 'suspend', reason: 'Spam account' }))
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.postsHeld, 1)
  const alice = read('users', 'alice')
  assert.equal(alice.suspended, true)
  assert.equal(alice.suspensionReason, 'Spam account')
  assert.equal(read('posts', 'a1').published, false)
  assert.equal(read('posts', 'a1').heldBySuspension, true)

  const attempt = await setPostPublished({ postId: 'a2', publish: true })
  assert.equal(attempt.published, false)
  assert.equal(attempt.category, 'suspended')
  assert.equal(read('posts', 'a2').published, false)

  const pub = toPublicUser({ id: 'alice', ...read('users', 'alice') })
  assert.equal(pub.suspended, undefined)
  assert.equal(pub.suspensionReason, undefined)

  const lift = await call(writerRoute, POST(owner(), { id: 'alice', action: 'unsuspend' }))
  assert.equal(lift.body.postsRestored, 1)
  assert.equal(read('users', 'alice').suspended, undefined)
  assert.equal(read('posts', 'a1').published, true)
  assert.equal(read('posts', 'a1').heldBySuspension, undefined)
})

test('the owner’s own account can’t be suspended or deleted from the console', async () => {
  const res = await call(writerRoute, POST(owner(), { id: OWNER, action: 'suspend', reason: 'oops' }))
  assert.equal(res.statusCode, 400)
  assert.equal(res.body.code, 'OWN_ACCOUNT')
  const del = await call(writerRoute, POST(owner(), { id: OWNER, action: 'delete', confirm: 'solomon' }))
  assert.equal(del.body.code, 'OWN_ACCOUNT')
  assert.ok(read('users', OWNER))
})

test('profile, photo and unpublish-all', async () => {
  const bad = await call(writerRoute, POST(owner(), { id: 'bob', action: 'profile', fields: { displayName: '' } }))
  assert.equal(bad.statusCode, 400)
  await call(writerRoute, POST(owner(), { id: 'bob', action: 'profile', fields: { displayName: ' Robert ', about: 'Hello' } }))
  assert.equal(read('users', 'bob').displayName, 'Robert')
  assert.equal(read('users', 'bob').about, 'Hello')

  await call(writerRoute, POST(owner(), { id: 'bob', action: 'reset-photo' }))
  assert.match(read('users', 'bob').photo, /^https:\/\/api\.dicebear\.com\//)

  const res = await call(writerRoute, POST(owner(), { id: 'bob', action: 'unpublish-all' }))
  assert.equal(res.body.postsUnpublished, 1)
  assert.equal(read('posts', 'b1').published, false)
})

test('delete account: needs the username typed and no renewing subscription', async () => {
  const wrong = await call(writerRoute, POST(owner(), { id: 'bob', action: 'delete', confirm: 'alice' }))
  assert.equal(wrong.body.code, 'CONFIRMATION_REQUIRED')
  assert.ok(read('users', 'bob'))

  const paying = await call(writerRoute, POST(owner(), { id: 'alice', action: 'delete', confirm: 'alice' }))
  assert.equal(paying.statusCode, 409)
  assert.equal(paying.body.code, 'SUBSCRIPTION_ACTIVE')

  const res = await call(writerRoute, POST(owner(), { id: 'bob', action: 'delete', confirm: 'BOB' }))
  assert.equal(res.statusCode, 200)
  assert.equal(read('users', 'bob'), undefined)
  assert.equal(read('posts', 'b1'), undefined)
})

test('the by field always comes from the token, never the body', async () => {
  await call(writerRoute, POST(owner(), { id: 'bob', action: 'reset-photo', by: 'someone-else' }))
  const log = await call(logRoute, GET(owner()))
  assert.equal(log.body.entries[0].by, OWNER)
})

/* ------------------------------------------------------------- the record */

test('log: entries are sealed, readable only through the console, newest first', async () => {
  await call(postsRoute, POST(owner(), { action: 'takedown', ids: ['b1'], reason: 'Hateful' }))
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'reset-photo' }))

  const stored = all('adminLog')
  assert.equal(stored.length, 2)
  for (const doc of stored) {
    assert.ok(!JSON.stringify(doc).includes('Hateful'), 'the reason is not in the clear')
    assert.ok(!JSON.stringify(doc).includes('alice'), 'the writer is not named in the clear')
  }

  const res = await call(logRoute, GET(owner()))
  assert.equal(res.statusCode, 200)
  assert.equal(res.body.available, true)
  assert.deepEqual(res.body.entries.map(e => e.action).sort(), ['post.takedown', 'writer.reset-photo'])
  const takedown = res.body.entries.find(e => e.action === 'post.takedown')
  assert.equal(takedown.reason, 'Hateful')
  assert.deepEqual(takedown.targets, [{ kind: 'post', id: 'b1', label: 'Bob writes' }])

  // A forged entry doesn't open
  seed('adminLog', 'forged', { at: Date.now() + 1000, subjects: [], box: 'v1.AAAA.BBBB.CCCC' })
  const again = await call(logRoute, GET(owner()))
  assert.equal(again.body.entries.length, 2)
  assert.equal(again.body.unreadable, 1)

  const outsider = await call(logRoute, GET(authHeader('alice')))
  assert.equal(outsider.statusCode, 404)
})

test('log: deleting an account removes the entries about that writer', async () => {
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'reset-photo' }))
  await call(writerRoute, POST(owner(), { id: 'bob', action: 'reset-photo' }))
  assert.equal(all('adminLog').length, 2)
  await deleteAccountData('bob')
  const left = await call(logRoute, GET(owner()))
  assert.deepEqual(left.body.entries.map(e => e.targets[0].id), ['alice'])
})

/* ------------------------------------------------- overview (browser side) */

test('overview: totals, the weekly series and the review list', () => {
  const t = Date.UTC(2026, 10, 30, 12)
  const posts = [
    { id: '1', status: 'live', views: 10, likes: 1, words: 100, lastEdited: t - 1000, author: 'a' },
    { id: '2', status: 'draft', views: 0, likes: 0, words: 5, lastEdited: t - 8 * 86400000, author: 'a' },
    { id: '3', status: 'flagged', views: 0, likes: 0, words: 50, lastEdited: t - 2000, moderation: { at: t - 2000 }, author: 'b' },
    { id: '4', status: 'removed', views: 3, likes: 0, words: 50, lastEdited: t - 400 * 86400000, takenDown: { at: t }, author: 'b', episode: true },
  ]
  const users = [
    { id: 'a', live: 1, views: 10, subscribers: 3, pendingSubscribers: 1, lastActive: t - 1000, plan: { active: true, tier: 'shop' }, domain: { status: 'verified' } },
    { id: 'b', live: 0, views: 3, subscribers: 0, pendingSubscribers: 0, suspended: { at: t, signed: true }, domain: { status: 'pending' } },
  ]
  const view = buildOverview({ posts, users }, { now: t, weeks: 4 })
  assert.equal(view.totals.posts, 4)
  assert.equal(view.totals.live, 1)
  assert.equal(view.totals.flagged, 1)
  assert.equal(view.totals.removed, 1)
  assert.equal(view.totals.episodes, 1)
  assert.equal(view.totals.views, 13)
  assert.equal(view.totals.pro, 1)
  assert.equal(view.totals.shop, 1)
  assert.equal(view.totals.domains, 1)
  assert.equal(view.totals.domainsPending, 1)
  assert.equal(view.totals.subscribers, 3)
  assert.equal(view.totals.suspended, 1)
  assert.equal(view.totals.activeWriters30, 1)
  assert.equal(view.series.length, 4)
  assert.equal(view.series.reduce((s, w) => s + w.edited, 0), 3, 'the 400-day-old post is outside the window')
  assert.equal(view.series[3].live, 1)
  assert.equal(view.series[3].start, weekStart(t))
  assert.deepEqual(view.review.map(p => p.id), ['4', '3'])
  assert.deepEqual(view.topPosts.map(p => p.id), ['1'])
  assert.deepEqual(sortPosts(posts, 'views').map(p => p.id), ['1', '4', '3', '2'])
})

test('csv: quotes everything and defuses spreadsheet formulas', () => {
  const csv = toCsv([{ a: '=HYPERLINK("x")', b: 'Say "hi"' }], [
    { label: 'a', value: r => r.a },
    { label: 'b', value: r => r.b },
  ])
  assert.equal(csv, '"a","b"\n"\'=HYPERLINK(""x"")","Say ""hi"""')
})

test('search and text helpers', () => {
  assert.equal(matchesQuery('Café Society by @alice', 'cafe ALICE'), true)
  assert.equal(matchesQuery('Café Society', 'cafe bob'), false)
  assert.equal(matchesQuery('anything', '   '), true)
  assert.equal(textOf('<p>Fish &amp; chips&nbsp;<b>now</b></p>'), 'Fish & chips now')
  assert.equal(postStatus({ published: true, takenDownAt: 'x' }), 'live')
  assert.equal(postStatus({ published: false, takenDownAt: 'x' }), 'removed')
  assert.equal(postStatus({ published: false, heldBySuspension: true }), 'held')
  assert.equal(postStatus({ published: false, moderationCategory: 'none' }), 'draft')
})

/* ------------------------------------------- marks anyone could forge */

import { getSharedDraft } from '../../src/lib/draft-share.js'
import { isSuspended, isTakenDown } from '../../src/lib/admin/marks.js'

test('forged suspension: not enforced, and lifting it brings back nothing it didn’t hold', async () => {
  // Someone writes the fields straight into Firestore, and marks a private draft as "held"
  seed('users', 'bob', { name: 'bob', displayName: 'Bob', posts: ['b1', 'b2'], suspended: true, suspensionReason: 'Bublr says you are banned' })
  seed('posts', 'b2', { author: 'bob', title: 'Private draft', slug: 'private', published: false, heldBySuspension: true, content: '<p>secret</p>' })

  assert.equal(isSuspended({ id: 'bob', ...read('users', 'bob') }), false)
  const attempt = await setPostPublished({ postId: 'b1', publish: false })
  assert.equal(attempt.success, true)
  const republish = await setPostPublished({ postId: 'b1', publish: true })
  assert.notEqual(republish.category, 'suspended')

  const snap = await call(snapshot, GET(owner()))
  assert.equal(snap.body.users.find(u => u.id === 'bob').suspended.signed, false)

  const lift = await call(writerRoute, POST(owner(), { id: 'bob', action: 'unsuspend' }))
  assert.equal(lift.body.postsRestored, 0)
  assert.equal(read('posts', 'b2').published, false, 'the private draft stays private')
  assert.equal(read('posts', 'b2').heldBySuspension, undefined)
})

test('real suspension: only the posts it held come back', async () => {
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'suspend', reason: 'Spam' }))
  assert.equal(isSuspended({ id: 'alice', ...read('users', 'alice') }), true)
  // A draft someone marks as held while she's suspended isn't one of them
  seed('posts', 'a2', { ...read('posts', 'a2'), heldBySuspension: true, holdSig: 'made-up' })
  // Suspending again keeps the original time (and the holds it made)
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'suspend', reason: 'Spam, again' }))
  const lift = await call(writerRoute, POST(owner(), { id: 'alice', action: 'unsuspend' }))
  assert.equal(lift.body.postsRestored, 1)
  assert.equal(read('posts', 'a1').published, true)
  assert.equal(read('posts', 'a2').published, false)
})

test('forged takedown: publishing isn’t refused, and restoring it publishes nothing', async () => {
  seed('posts', 'a2', { ...read('posts', 'a2'), takenDownAt: new Date().toISOString(), takedownReason: 'Bublr says no', takenDownWasLive: true })
  assert.equal(isTakenDown(read('posts', 'a2'), 'a2'), false)
  const res = await call(postsRoute, POST(owner(), { action: 'restore', ids: ['a2'] }))
  assert.match(res.body.results[0].skipped, /cleared/)
  assert.equal(read('posts', 'a2').published, false)
  assert.equal(read('posts', 'a2').takenDownAt, undefined)
})

test('takedown and suspension close the private draft link', async () => {
  const token = 'f'.repeat(48)
  assert.ok((await getSharedDraft(token)).draft)
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'suspend', reason: 'Spam' }))
  assert.equal(await getSharedDraft(token), null)
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'unsuspend' }))
  assert.ok((await getSharedDraft(token)).draft)
  await call(postsRoute, POST(owner(), { action: 'takedown', ids: ['a2'], reason: 'Spam' }))
  assert.equal(read('posts', 'a2').shareToken, undefined, 'takedown deletes the link')
  assert.equal(await getSharedDraft(token), null)
})

test('a post colour can’t carry CSS into the console', async () => {
  seed('posts', 'evil', { author: 'bob', title: 'Evil', slug: 'evil', published: true, dotColor: 'red;}*{display:none}' })
  seed('posts', 'ok', { author: 'bob', title: 'Ok', slug: 'ok', published: true, dotColor: '#4D96FF' })
  const res = await call(snapshot, GET(owner()))
  assert.equal(res.body.posts.find(p => p.id === 'evil').dotColor, '')
  assert.equal(res.body.posts.find(p => p.id === 'ok').dotColor, '#4D96FF')
})

test('log: copies, edits and entries dated in the future don’t show', async () => {
  await call(writerRoute, POST(owner(), { id: 'alice', action: 'reset-photo' }))
  const [real] = all('adminLog')
  // A copy under another id, a copy with its time moved, and junk from the future
  seed('adminLog', 'copy', { at: real.at, v: 2, subjects: real.subjects, box: real.box })
  seed('adminLog', real.id, { ...real, at: real.at + 5 })
  for (let i = 0; i < 5; i++) seed('adminLog', `future${i}`, { at: 9e15, v: 2, subjects: [], box: 'v1.a.b.c' })
  const res = await call(logRoute, GET(owner()))
  assert.equal(res.body.entries.length, 0)
  assert.equal(res.body.unreadable, 2)

  seed('adminLog', real.id, { ...real, at: real.at })
  const fixed = await call(logRoute, GET(owner()))
  assert.equal(fixed.body.entries.length, 1)
  assert.equal(fixed.body.entries[0].action, 'writer.reset-photo')
})
