// bublr.life/sitemap.xml and writers' domains' sitemaps (src/lib/sitemap.js),
// against the in-memory Firestore: which URLs are listed (only pages that
// answer 200 and are their own canonical URL), that the XML is well formed
// whatever the data holds, how few reads it takes, and what the page answers.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

import { resetStore, seed, firestore, Timestamp } from './mocks/firebase.mjs'

process.env.INTEGRATIONS_SECRET = 'test-integrations-secret-that-is-long-enough-123'
delete process.env.NEXT_PUBLIC_BASE_URL

const sitemap = await import('../../src/lib/sitemap.js')
const { getAllUsersWithPublishedPosts } = await import('../../src/lib/db.js')
const { siteSitemapXml } = await import('../../src/lib/site-pages.js')
const { signClaim } = await import('../../src/lib/custom-domains-server.js')
const { signShopGrant, signCatalogue } = await import('../../src/lib/shop-trust.js')
const { signSuspension, signTakedown } = await import('../../src/lib/admin/marks.js')
const sitemapPage = await import('../../src/pages/sitemap.xml.js')

const ORIGIN = 'https://www.bublr.life'
const NOW = Date.UTC(2026, 11, 2, 12)
const at = (month, day) => Timestamp.fromDate(new Date(Date.UTC(2026, month - 1, day, 9, 30)))

/* ------------------------------------------------------------- helpers */

// Strict enough for what we write: one prolog, balanced tags, only the five
// XML entities, nothing XML 1.0 forbids, no stray < or > in text.
function assertWellFormed(xml) {
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n'), 'starts with the XML declaration')
  // eslint-disable-next-line no-control-regex
  assert.doesNotMatch(xml, /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/, 'no characters XML 1.0 forbids')
  for (const [entity] of xml.matchAll(/&[^;\s]*;?/g)) assert.match(entity, /^&(amp|lt|gt|quot|apos);$/, `entity ${entity}`)
  const body = xml.slice(xml.indexOf('?>') + 2)
  const stack = []
  let last = 0
  for (const match of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>/g)) {
    assert.doesNotMatch(body.slice(last, match.index), /[<>]/, 'no stray angle brackets in text')
    last = match.index + match[0].length
    const [, closing, name, , selfClosing] = match
    if (selfClosing) continue
    if (closing) assert.equal(stack.pop(), name, `</${name}> closes what was opened`)
    else stack.push(name)
  }
  assert.doesNotMatch(body.slice(last), /[<>]/)
  assert.deepEqual(stack, [], 'every tag is closed')
}

const locs = xml => [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map(m => m[1])
const imagesOf = (xml, loc) => {
  const block = xml.split('<url>').find(b => b.includes(`<loc>${loc}</loc>`)) || ''
  return [...block.matchAll(/<image:loc>([^<]*)<\/image:loc>/g)].map(m => m[1])
}
const lastmodOf = (xml, loc) => {
  const block = xml.split('<url>').find(b => b.includes(`<loc>${loc}</loc>`)) || ''
  return block.match(/<lastmod>([^<]*)<\/lastmod>/)?.[1] || null
}

// Record every query and document read the loader makes
function countReads() {
  const reads = []
  const queryProto = Object.getPrototypeOf(firestore.collection('x'))
  const docProto = Object.getPrototypeOf(firestore.collection('x').doc('y'))
  const queryGet = queryProto.get
  const docGet = docProto.get
  queryProto.get = function () {
    reads.push({ kind: 'query', path: this.path, filters: this.filters.length })
    return queryGet.call(this)
  }
  docProto.get = function () {
    reads.push({ kind: 'doc', path: this.path })
    return docGet.call(this)
  }
  return {
    reads,
    restore() {
      queryProto.get = queryGet
      docProto.get = docGet
    },
  }
}

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(name, value) {
      this.headers[name.toLowerCase()] = value
    },
    end(body) {
      this.body = body
    },
  }
}

const shopPlan = { hasCustomDomainAccess: true, hasShopAccess: true, subscription: { id: 'sub_1', status: 'active', cancelAtPeriodEnd: false, productId: 'prod_shop' } }
const pro = { hasCustomDomainAccess: true, subscription: { id: 'sub_2', status: 'active', cancelAtPeriodEnd: false } }

function post(id, author, extra = {}) {
  seed('posts', id, { title: id, slug: id, author, published: true, content: '<p>Hello</p>', lastEdited: at(11, 1), ...extra })
}

// A small Bublr: writers in every state the sitemap has to think about
function seedBublr() {
  // An ordinary writer, with a generated face
  seed('users', 'alice', {
    name: 'alice',
    displayName: 'Alice',
    email: 'alice@example.com',
    photo: 'https://api.dicebear.com/9.x/dylan/svg?seed=alice',
    posts: ['a-new', 'a-draft', 'a-old', 'a-down', 'a-forged-down', 'a-dupe', 'a-noslug', 'a-legacy'],
  })
  post('a-new', 'alice', {
    slug: 'fish-and-chips',
    lastEdited: at(11, 30),
    // As TipTap stores it: entity-encoded attributes; the first image is inline data
    content: '<p>Hi</p><img src="data:image/png;base64,AAAA"><img data-src="https://x.test/lazy.png" src="https://res.cloudinary.com/demo/image/upload/w_800/fish chips.jpg?x=1&amp;y=2">',
  })
  post('a-draft', 'alice', { published: false, slug: 'draft' })
  post('a-old', 'alice', { slug: 'older', lastEdited: { _seconds: Date.UTC(2025, 0, 2) / 1000 } })
  post('a-down', 'alice', { slug: 'taken-down', takenDownAt: '2026-11-20T00:00:00.000Z', takedownReason: 'spam', takenDownWasLive: true, takedownSig: signTakedown('a-down', '2026-11-20T00:00:00.000Z', 'spam', true) })
  post('a-forged-down', 'alice', { slug: 'still-up', takenDownAt: '2026-11-20T00:00:00.000Z', takedownSig: 'made-up' })
  // Same slug as a-new: the post page finds a-new first, so a-dupe has no page
  post('a-dupe', 'alice', { slug: 'fish-and-chips', lastEdited: at(12, 1) })
  post('a-noslug', 'alice', { slug: '' })
  // An odd old slug and a bad date: encoded, and no lastmod
  post('a-legacy', 'alice', { slug: 'Café & "bar" <b>', lastEdited: 'not a date', title: 'Odd\u0000\u000B title' })
  // Published, but not in Alice's list: the post page can't find it
  post('a-orphan', 'alice', { slug: 'orphan' })

  // A real photo
  seed('users', 'dave', { name: 'dave', displayName: 'Dave', photo: 'https://lh3.googleusercontent.com/a/dave=s96-c', posts: ['d1'], suspended: true, suspendedAt: 1, suspensionSig: 'forged' })
  post('d1', 'dave', { slug: 'hello', lastEdited: at(10, 5) })

  // Suspended from the admin console: their profile is a 404
  const suspendedAt = Date.UTC(2026, 10, 25)
  seed('users', 'bob', { name: 'bob', posts: ['b1'], suspended: true, suspendedAt, suspensionReason: 'spam', suspensionSig: signSuspension('bob', suspendedAt, 'spam') })
  post('b1', 'bob', { slug: 'spam' })

  // On their own domain: grace.com's sitemap lists them
  const claim = { domain: 'grace.com', status: 'verified', verifiedAt: '2026-11-01T00:00:00.000Z' }
  seed('users', 'carol', { name: 'carol', posts: ['c1'], ...pro, customDomain: { ...claim, sig: signClaim('carol', claim) } })
  post('c1', 'carol', { slug: 'on-my-domain' })

  // A domain whose subscription has ended: back on bublr.life
  const lapsed = { domain: 'lapsed.com', status: 'verified', verifiedAt: '2026-10-01T00:00:00.000Z' }
  seed('users', 'lena', { name: 'lena', posts: ['l1'], hasCustomDomainAccess: false, customDomain: { ...lapsed, sig: signClaim('lena', lapsed) } })
  post('l1', 'lena', { slug: 'back-home', lastEdited: at(9, 9) })

  // A shop and no posts
  const products = [
    { id: 'tee0000001', title: 'Tee', price: 2500, currency: 'usd', images: ['https://res.cloudinary.com/demo/image/upload/tee.jpg'] },
    { id: 'gone000001', title: 'Old', price: 100, currency: 'usd', active: false, images: [] },
  ]
  seed('users', 'erin', { name: 'erin', posts: [], ...shopPlan, shopGrant: signShopGrant('erin', shopPlan.subscription), shop: { products, sig: signCatalogue('erin', products) } })
  // `hasShopAccess` set by hand opens nothing
  seed('users', 'fake', { name: 'fake', posts: [], ...shopPlan, shopGrant: 'made-up', shop: { products, sig: 'made-up' } })

  // Lots of people who never published: the sitemap must not read them
  for (let i = 0; i < 50; i++) seed('users', `reader${i}`, { name: `reader${i}`, posts: [] })

  // Posts nobody can be found for
  post('ghost', 'deleted-user', { slug: 'ghost' })
  post('weird', 'a/b', { slug: 'weird' })
  post('no-author', undefined, { slug: 'no-author' })
}

beforeEach(() => {
  resetStore()
})

/* ------------------------------------------------------------- pieces */

test('sitemap: the origin is the Bublr host the sitemap was asked on', () => {
  assert.equal(sitemap.sitemapOrigin('www.bublr.life'), 'https://www.bublr.life')
  assert.equal(sitemap.sitemapOrigin('bublr.life'), 'https://bublr.life')
  assert.equal(sitemap.sitemapOrigin('WWW.Bublr.Life:443'), 'https://www.bublr.life')
  assert.equal(sitemap.sitemapOrigin('bublr.life.'), 'https://bublr.life')
  // Anything else (previews, localhost, a spoofed Host) gets the main address
  for (const host of ['localhost:3000', 'bublr-git-x.vercel.app', 'evil.com', '', undefined]) {
    assert.equal(sitemap.sitemapOrigin(host), 'https://bublr.life')
  }
})

test('sitemap: lastmod is a W3C datetime, or nothing when the date is not believable', () => {
  assert.equal(sitemap.w3cDate(at(11, 30), NOW), '2026-11-30T09:30:00Z')
  assert.equal(sitemap.w3cDate({ _seconds: 1767312000 }, NOW), '2026-01-02T00:00:00Z')
  assert.equal(sitemap.w3cDate(Date.UTC(2026, 0, 1, 1, 2, 3, 456), NOW), '2026-01-01T01:02:03Z')
  for (const bad of [null, undefined, 'not a date', NaN, Infinity, 0, -5, { seconds: 1e20 }, Date.UTC(1999, 0, 1), NOW + 3 * 86400000]) {
    assert.equal(sitemap.w3cDate(bad, NOW), null, String(bad))
  }
})

test('sitemap: text is escaped and stripped of what XML cannot hold', () => {
  assert.equal(sitemap.xmlText(`a&b<c>"d"'e'`), 'a&amp;b&lt;c&gt;&quot;d&quot;&apos;e&apos;')
  assert.equal(sitemap.xmlText('ok\u0000\u0007\u000B￾\uD800!'), 'ok!')
  assert.equal(sitemap.xmlText('tab\tnew\nline 🎉'), 'tab\tnew\nline 🎉')
})

test('sitemap: image URLs are absolute http(s), decoded from HTML and encoded for the protocol', () => {
  const base = 'https://www.bublr.life/alice/post'
  assert.equal(sitemap.absoluteHttpUrl('https://cdn.test/a.jpg?w=1&amp;q=75', base), 'https://cdn.test/a.jpg?w=1&q=75')
  assert.equal(sitemap.absoluteHttpUrl('https://cdn.test/a b/ü.jpg#top', base), 'https://cdn.test/a%20b/%C3%BC.jpg')
  assert.equal(sitemap.absoluteHttpUrl('//cdn.test/x.png', base), 'https://cdn.test/x.png')
  assert.equal(sitemap.absoluteHttpUrl('/images/x.png', base), 'https://www.bublr.life/images/x.png')
  for (const bad of ['data:image/png;base64,AAAA', 'javascript:alert(1)', 'blob:https://x/y', 'https://user:pw@cdn.test/x.png', `https://cdn.test/${'x'.repeat(2100)}`, '', '   ', null, 42]) {
    assert.equal(sitemap.absoluteHttpUrl(bad, base), null, String(bad).slice(0, 40))
  }
})

test('sitemap: the first image skips inline data and lazy-load attributes, and odd HTML stays fast', () => {
  const base = 'https://www.bublr.life/a/b'
  assert.equal(sitemap.firstImage('<img src="data:image/gif;base64,R0">' + "<IMG alt='x' src='https://a.test/1.png'>", base), 'https://a.test/1.png')
  assert.equal(sitemap.firstImage('<img data-src="https://a.test/lazy.png" src=https://a.test/real.png>', base), 'https://a.test/real.png')
  assert.equal(sitemap.firstImage('<p>no images</p><imgx src="https://a.test/no.png">', base), null)
  assert.equal(sitemap.firstImage(null, base), null)
  const started = Date.now()
  sitemap.firstImage('<img '.repeat(200000), base)
  sitemap.firstImage(`<img ${'a="'.repeat(100000)}`, base)
  assert.ok(Date.now() - started < 500, 'linear in the size of the post')
})

test('sitemap: a post is listed like the post page finds it', () => {
  const posts = [
    { id: 'p1', slug: 'one', published: true },
    { id: 'p2', slug: 'two', published: false },
    { id: 'p3', slug: 'one', published: true }, // same slug as p1, found second
    { id: 'p4', slug: 'four', published: 'yes' },
    { id: 'p5', slug: '', published: true },
    { id: 'p6', slug: 'six', published: true },
    { id: 'p7', slug: 'two', published: true }, // the draft p2 has this slug first
  ]
  const ids = ['p6', 'p1', 'p2', 'p3', 'p4', 'p5', 'p7', 'missing']
  assert.deepEqual(sitemap.listedPosts(ids, posts).map(p => p.id), ['p6', 'p1'])
  assert.deepEqual(sitemap.listedPosts(ids, posts, { skipSlug: s => s === 'six' }).map(p => p.id), ['p1'])
  assert.deepEqual(sitemap.listedPosts(null, posts), [])
  assert.deepEqual(sitemap.listedPosts(['p1'], null), [])
})

/* --------------------------------------------------------- bublr.life */

test('sitemap: bublr.life lists Bublr’s pages and every writer’s home, posts and shop, and nothing else', async () => {
  seedBublr()
  const xml = sitemap.mainSitemapXml(ORIGIN, await sitemap.loadSitemapWriters(), { now: NOW })
  assertWellFormed(xml)
  const all = locs(xml)

  assert.equal(new Set(all).size, all.length, 'no URL twice')
  assert.ok(all.every(loc => loc.startsWith(`${ORIGIN}/`)), 'every URL is on the host the sitemap was asked on')
  for (const page of ['/', '/explore', '/compare', '/compare/substack', '/about', '/docs', '/docs/newsletter', '/changelog', '/comeback', '/terms', '/privacy']) {
    assert.ok(all.includes(`${ORIGIN}${page}`), page)
  }
  // Not pages to rank: feeds, sign-up, the dashboard
  for (const loc of all) assert.doesNotMatch(loc, /feed\.|atom\.xml|\/signup|\/dashboard|\/onboarding/)

  const expected = [
    '/alice',
    '/alice/fish-and-chips',
    '/alice/still-up', // a takedown nobody signed changes nothing
    '/alice/older',
    '/alice/Caf%C3%A9%20%26%20%22bar%22%20%3Cb%3E',
    '/dave', // a forged suspension hides nobody
    '/dave/hello',
    '/lena', // their domain lapsed, so they're back on bublr.life
    '/lena/back-home',
    '/erin', // a shop and no posts
    '/erin/shop/tee0000001',
  ]
  const writerUrls = all.filter(loc => !sitemap.staticEntries(ORIGIN).some(entry => entry.loc === loc))
  assert.deepEqual(new Set(writerUrls), new Set(expected.map(path => `${ORIGIN}${path}`.replace(/&/g, '&amp;').replace(/"/g, '&quot;'))))

  // The page itself is escaped once; the URL inside is percent-encoded
  assert.match(xml, /<loc>https:\/\/www\.bublr\.life\/alice\/Caf%C3%A9%20%26%20%22bar%22%20%3Cb%3E<\/loc>/)

  // Images: the first real one, its &amp; decoded once and escaped once
  assert.deepEqual(imagesOf(xml, `${ORIGIN}/alice/fish-and-chips`), ['https://res.cloudinary.com/demo/image/upload/w_800/fish%20chips.jpg?x=1&amp;y=2'])
  assert.deepEqual(imagesOf(xml, `${ORIGIN}/alice`), [], 'no generated faces')
  assert.deepEqual(imagesOf(xml, `${ORIGIN}/dave`), ['https://lh3.googleusercontent.com/a/dave=s96-c'])
  assert.deepEqual(imagesOf(xml, `${ORIGIN}/erin/shop/tee0000001`), ['https://res.cloudinary.com/demo/image/upload/tee.jpg'])

  // Dates: each post's own, a home's newest post, Explore's newest anywhere
  assert.equal(lastmodOf(xml, `${ORIGIN}/alice/fish-and-chips`), '2026-11-30T09:30:00Z')
  assert.equal(lastmodOf(xml, `${ORIGIN}/alice/older`), '2025-01-02T00:00:00Z')
  assert.equal(lastmodOf(xml, `${ORIGIN}/alice`), '2026-11-30T09:30:00Z')
  assert.equal(lastmodOf(xml, `${ORIGIN}/explore`), '2026-11-30T09:30:00Z')
  assert.equal(lastmodOf(xml, `${ORIGIN}/erin`), null, 'no made-up dates')
  assert.equal(lastmodOf(xml, `${ORIGIN}/`), null)
  assert.equal(lastmodOf(xml, `${ORIGIN}/terms`), '2026-11-29')
  assert.equal(lastmodOf(xml, `${ORIGIN}/compare`), '2026-11-25')

  // What used to be in every entry and meant nothing (or the wrong thing)
  assert.doesNotMatch(xml, /hreflang|changefreq|priority|image:title|xmlns:news/)
  // Private things never reach it
  assert.doesNotMatch(xml, /alice@example\.com|Odd/)
})

test('sitemap: reads one query of posts and one document per writer, never every user', async () => {
  seedBublr()
  const counter = countReads()
  try {
    await sitemap.loadSitemapWriters()
  } finally {
    counter.restore()
  }
  const queries = counter.reads.filter(r => r.kind === 'query')
  assert.deepEqual(queries.map(q => `${q.path}:${q.filters}`).sort(), ['posts:1', 'users:1'])
  const docs = counter.reads.filter(r => r.kind === 'doc').map(r => r.path)
  assert.ok(!docs.some(path => path.startsWith('posts/')), 'posts are not read again one by one')
  assert.ok(!docs.some(path => /^users\/reader/.test(path)), 'people who never published are not read')
  assert.ok(docs.length <= 7, `one read per writer (${docs.length})`)
})

test('sitemap: a shop list that cannot be read leaves the rest of the sitemap alone', async () => {
  seedBublr()
  const original = firestore.collection
  firestore.collection = name => {
    const query = original(name)
    if (name !== 'users') return query
    return Object.assign(Object.create(Object.getPrototypeOf(query)), query, {
      where: () => ({ get: async () => { throw new Error('index missing') } }),
    })
  }
  let writers
  try {
    writers = await sitemap.loadSitemapWriters()
  } finally {
    firestore.collection = original
  }
  const all = locs(sitemap.mainSitemapXml(ORIGIN, writers, { now: NOW }))
  assert.ok(all.includes(`${ORIGIN}/alice/fish-and-chips`))
  assert.ok(!all.includes(`${ORIGIN}/erin`))
})

test('sitemap: one post with a clock in the future doesn’t blank the dates', () => {
  const writers = [
    { user: { id: 'u1', name: 'u1', posts: ['f', 'ok'] }, posts: [{ id: 'f', slug: 'future', published: true, lastEdited: NOW + 30 * 86400000 }, { id: 'ok', slug: 'ok', published: true, lastEdited: Date.UTC(2026, 10, 3) }] },
  ]
  const xml = sitemap.mainSitemapXml(ORIGIN, writers, { now: NOW })
  assert.equal(lastmodOf(xml, `${ORIGIN}/u1/future`), null)
  assert.equal(lastmodOf(xml, `${ORIGIN}/u1`), '2026-11-03T00:00:00Z')
  assert.equal(lastmodOf(xml, `${ORIGIN}/explore`), '2026-11-03T00:00:00Z')
})

test('sitemap: the file never holds more than 50,000 URLs', () => {
  const ids = Array.from({ length: 50010 }, (_, i) => `p${i}`)
  const posts = ids.map((id, i) => ({ id, slug: `post-${i}`, published: true, lastEdited: NOW - i * 1000 }))
  const xml = sitemap.mainSitemapXml(ORIGIN, [{ user: { id: 'u', name: 'u', posts: ids }, posts }], { now: NOW })
  assert.equal(locs(xml).length, sitemap.MAX_URLS)
  // Bublr's pages and the newest posts are the ones kept
  assert.ok(locs(xml).includes(`${ORIGIN}/explore`))
  assert.ok(locs(xml).includes(`${ORIGIN}/u/post-0`))
  assert.ok(!locs(xml).includes(`${ORIGIN}/u/post-50009`))
})

test('sitemap: an empty Bublr is still a valid sitemap', async () => {
  const xml = sitemap.mainSitemapXml(ORIGIN, await sitemap.loadSitemapWriters(), { now: NOW })
  assertWellFormed(xml)
  assert.equal(locs(xml).length, sitemap.staticEntries(ORIGIN).length)
  assert.equal(lastmodOf(xml, `${ORIGIN}/explore`), null)
})

test('sitemap page: XML on the host it was asked on, cached at the edge', async () => {
  seedBublr()
  const res = fakeRes()
  const result = await sitemapPage.getServerSideProps({ req: { headers: { host: 'www.bublr.life' } }, res })
  assert.deepEqual(result, { props: {} })
  assert.equal(res.statusCode, 200)
  assert.equal(res.headers['content-type'], 'application/xml; charset=utf-8')
  assert.equal(res.headers['cache-control'], 'public, s-maxage=3600, stale-while-revalidate=86400')
  assertWellFormed(res.body)
  assert.ok(locs(res.body).includes('https://www.bublr.life/alice/fish-and-chips'))

  const apex = fakeRes()
  await sitemapPage.getServerSideProps({ req: { headers: { host: 'bublr.life' } }, res: apex })
  assert.ok(locs(apex.body).every(loc => loc.startsWith('https://bublr.life/')))
})

test('sitemap page: when Firestore fails it says "try later", not "every page is gone"', async () => {
  seedBublr()
  const original = firestore.collection
  firestore.collection = () => {
    throw new Error('firestore is down')
  }
  const res = fakeRes()
  try {
    await sitemapPage.getServerSideProps({ req: { headers: { host: 'www.bublr.life' } }, res })
  } finally {
    firestore.collection = original
  }
  assert.equal(res.statusCode, 503)
  assert.equal(res.headers['retry-after'], '300')
  assert.equal(res.headers['cache-control'], 'no-store')
  assert.doesNotMatch(res.body, /<urlset/)
})

/* ------------------------------------------------------------- feeds */

test('feeds: writers with published posts come with each post’s content, from one query', async () => {
  seedBublr()
  const counter = countReads()
  let users
  try {
    users = await getAllUsersWithPublishedPosts()
  } finally {
    counter.restore()
  }
  assert.ok(!counter.reads.some(r => r.kind === 'query' && r.path === 'users' && r.filters === 0), 'never reads every user')
  const alice = users.find(u => u.id === 'alice')
  assert.deepEqual(Object.keys(alice).sort(), ['displayName', 'id', 'name', 'photo', 'posts'])
  // In Alice's order, published only, listed only (drafts and orphans left out)
  assert.deepEqual(alice.posts.map(p => p.id), ['a-new', 'a-old', 'a-down', 'a-forged-down', 'a-dupe', 'a-noslug', 'a-legacy'])
  const first = alice.posts[0]
  assert.deepEqual(Object.keys(first).sort(), ['content', 'excerpt', 'id', 'lastEdited', 'slug', 'title'])
  assert.match(first.content, /fish chips\.jpg/)
  assert.ok(!users.some(u => u.id === 'deleted-user' || u.id === 'reader0'))
})

/* ---------------------------------------------------- writers' domains */

test('sitemap: a writer’s domain lists their home, posts and shop at the short paths', () => {
  const products = [{ id: 'tee0000001', images: ['https://res.cloudinary.com/demo/image/upload/tee.jpg'] }]
  const user = {
    id: 'grace',
    name: 'grace',
    photo: 'https://res.cloudinary.com/demo/image/upload/grace.jpg',
    ...shopPlan,
    shopGrant: signShopGrant('grace', shopPlan.subscription),
    shop: { products, sig: signCatalogue('grace', products) },
    posts: [
      { id: 'g1', slug: 'hello', published: true, lastEdited: Date.UTC(2026, 10, 1), content: '<img src="/images/a.png">' },
      { id: 'g2', slug: 'grace', published: true }, // their bublr.life address: redirects home
      { id: 'g3', slug: 'about', published: true }, // Bublr's page: redirects to bublr.life
      { id: 'g4', slug: 'draft-first', published: false },
      { id: 'g5', slug: 'draft-first', published: true },
      { id: 'g6', slug: 'naïve post', published: true, lastEdited: Date.UTC(2026, 9, 1) },
    ],
  }
  const xml = siteSitemapXml('https://grace.com', user, { now: NOW })
  assertWellFormed(xml)
  assert.deepEqual(locs(xml), ['https://grace.com/', 'https://grace.com/hello', 'https://grace.com/na%C3%AFve%20post', 'https://grace.com/shop/tee0000001'])
  assert.equal(lastmodOf(xml, 'https://grace.com/'), '2026-11-01T00:00:00Z')
  assert.deepEqual(imagesOf(xml, 'https://grace.com/hello'), ['https://grace.com/images/a.png'])
  assert.deepEqual(imagesOf(xml, 'https://grace.com/'), ['https://res.cloudinary.com/demo/image/upload/grace.jpg'])

  // Nothing published yet: still the home page, with no invented date
  const empty = siteSitemapXml('https://grace.com', { id: 'grace', name: 'grace', posts: [] }, { now: NOW })
  assert.deepEqual(locs(empty), ['https://grace.com/'])
  assert.doesNotMatch(empty, /lastmod/)
})
