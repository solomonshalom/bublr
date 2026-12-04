// Bublr's site-wide feeds (/feed.xml, /atom.xml, /feed.json) and the summary
// every feed and post page uses (generateMetaDescription in seo-utils.js).
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

import { resetStore, seed, Timestamp } from './mocks/firebase.mjs'

delete process.env.NEXT_PUBLIC_BASE_URL

const { generateMetaDescription } = await import('../../src/lib/seo-utils.js')
const rss = await import('../../src/pages/feed.xml.js')
const atom = await import('../../src/pages/atom.xml.js')
const json = await import('../../src/pages/feed.json.js')

const at = day => Timestamp.fromDate(new Date(Date.UTC(2026, 11, day, 9)))

function fakeRes() {
  return {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) { this.headers[name.toLowerCase()] = value },
    write(chunk) { this.body += chunk },
    end(chunk) { if (chunk) this.body += chunk },
  }
}

async function render(page) {
  const res = fakeRes()
  await page.getServerSideProps({ req: { headers: { host: 'www.bublr.life' } }, res })
  return res.body
}

beforeEach(() => {
  resetStore()
  seed('users', 'alice', { name: 'alice', displayName: 'Alice', posts: ['short', 'photo', 'linked', 'excerpt'] })
  const post = (id, extra) => seed('posts', id, { title: id, slug: id, author: 'alice', published: true, lastEdited: at(1), ...extra })
  // No excerpt and a short body: used to come out as "300"
  post('short', { content: '<p>Hi there</p>', lastEdited: at(4) })
  // Only a picture
  post('photo', { content: '<img src="https://res.cloudinary.com/demo/image/upload/a.jpg">', lastEdited: at(3) })
  // A link in the words
  post('linked', { content: '<p>Read <a href="https://example.com/a">my other piece about gardens</a> first, then come back here for the rest.</p>', lastEdited: at(2) })
  post('excerpt', { content: '<p>Body text that is long enough to be a summary on its own.</p>', excerpt: 'The excerpt the writer wrote for this post.' })
})

test('summaries are the post\'s own words, never the length limit', () => {
  assert.equal(generateMetaDescription(undefined, '<p>Hi there</p>', 300), 'Hi there')
  assert.equal(generateMetaDescription('', '', 300), '')
  assert.equal(generateMetaDescription('Short one', '', 300), 'Short one')
  assert.equal(generateMetaDescription('Short one', '<p>The body is used when the excerpt is this short.</p>', 300), 'The body is used when the excerpt is this short.')
})

test('summaries leave out image addresses and link URLs', () => {
  assert.equal(generateMetaDescription(undefined, '<img src="https://x.test/a.jpg">', 300), '')
  assert.equal(
    generateMetaDescription(undefined, '<p>Read <a href="https://example.com/a">this</a>.</p><img src="https://x.test/a.jpg"><p>Then that.</p>', 300),
    'Read this. Then that.'
  )
})

for (const [name, page] of [['RSS', rss], ['Atom', atom], ['JSON Feed', json]]) {
  test(`${name}: every summary is the post's words`, async () => {
    const body = await render(page)
    assert.ok(body.includes('Hi there'), 'short post summarised from its body')
    assert.ok(body.includes('The excerpt the writer wrote for this post.'), 'excerpt used')
    assert.ok(body.includes('my other piece about gardens first'), 'link words kept')
    for (const bad of ['>300<', '[300', '"300"', 'CDATA[300]', '[https://']) {
      assert.ok(!body.includes(bad), `no ${bad} in ${name}`)
    }
  })
}

test('JSON Feed summaries, item by item', async () => {
  const feed = JSON.parse(await render(json))
  const summary = id => feed.items.find(item => item.url.endsWith(`/alice/${id}`)).summary
  assert.equal(summary('short'), 'Hi there')
  assert.equal(summary('photo'), '')
  assert.equal(summary('excerpt'), 'The excerpt the writer wrote for this post.')
})
