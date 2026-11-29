// Podcasts: episodes are posts with audio. Covers the data model, the feed
// podcast apps read, transcripts and chapters, download counting, importing a
// show from another host, and the writer's transcription helpers, against the
// in-memory Firestore with Cloudinary, the feed host and Groq stubbed.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

import { installTestCerts, authHeader, call } from './helpers.mjs'
import { resetStore, seed, read, all } from './mocks/firebase.mjs'
import { sent, resetSent } from './mocks/resend.mjs'
import { resetGroq, setChatResponder, setTranscriber, setModerationVerdict, calls as groqCalls } from './mocks/groq.mjs'

process.env.RESEND_API_KEY = 're_test'
process.env.GROQ_API_KEY = 'gsk_test'
process.env.CLOUDINARY_CLOUD_NAME = 'bublrcloud'
process.env.INTEGRATIONS_SECRET = 'test-integrations-secret-that-is-long-enough-123'
delete process.env.NEXT_PUBLIC_BASE_URL

const P = await import('../../src/lib/podcast.js')
const F = await import('../../src/lib/podcast-feed.js')
const T = await import('../../src/lib/podcast-transcript.js')
const S = await import('../../src/lib/podcast-stats.js')
const { clearEpisodeCache } = await import('../../src/lib/podcast-server.js')
const { signAudio, signShow, trustedShow, trustedEpisodePosts, podcastForProfile } = await import('../../src/lib/podcast-trust.js')
const feedPage = await import('../../src/pages/[username]/podcast.xml.js')
const { resetRateLimits } = await import('../../src/lib/rate-limit.js')
const { _setLookupForTesting } = await import('../../src/lib/safe-fetch.js')
const { notifySubscribersOfPost } = await import('../../src/lib/newsletter-notify.js')

const downloadRoute = (await import('../../src/pages/api/podcast/e/[...path].js')).default
const transcriptRoute = (await import('../../src/pages/api/podcast/transcript/[file].js')).default
const chaptersRoute = (await import('../../src/pages/api/podcast/chapters/[file].js')).default
const importRoute = (await import('../../src/pages/api/podcast/import.js')).default
const importCommitRoute = (await import('../../src/pages/api/podcast/import-commit.js')).default
const transcribeRoute = (await import('../../src/pages/api/podcast/transcribe.js')).default
const assistRoute = (await import('../../src/pages/api/podcast/assist.js')).default
const extrasRoute = (await import('../../src/pages/api/podcast/extras.js')).default

const CLOUD_AUDIO = 'https://res.cloudinary.com/bublrcloud/video/upload/v1700000000/bublr/ep1.webm'

// --- stubbed network: feed hosts and Cloudinary
let routes = {}
let fetched = []
globalThis.fetch = async (url, init = {}) => {
  const href = String(url)
  fetched.push({ url: href, headers: init.headers || {} })
  const handler = Object.entries(routes).find(([prefix]) => href.startsWith(prefix))
  if (!handler) return new Response('not found', { status: 404 })
  const reply = typeof handler[1] === 'function' ? handler[1](href) : handler[1]
  return new Response(reply.body, { status: reply.status || 200, headers: reply.headers || {} })
}
_setLookupForTesting(async () => [{ address: '93.184.216.34', family: 4 }])

beforeEach(() => {
  resetStore()
  resetSent()
  resetGroq()
  resetRateLimits()
  clearEpisodeCache()
  installTestCerts()
  routes = {}
  fetched = []
})

// A post with audio, signed like the editor's sign-audio route does
function episodePost(id, overrides = {}) {
  const post = rawEpisodePost(id, overrides)
  if (post.audio?.url) post.audio = { ...post.audio, sig: signAudio(id, post.author, post.audio.url) }
  return post
}

function rawEpisodePost(id, overrides = {}) {
  return {
    title: 'Episode one',
    excerpt: 'A subtitle',
    content: '<p>Show notes with a <a href="https://example.com">link</a>.</p>',
    author: 'writer1',
    published: true,
    slug: id,
    announcedAt: '2026-11-01T10:00:00.000Z',
    audio: { url: CLOUD_AUDIO, duration: 1500, size: 1000 },
    ...overrides,
  }
}

function seedWriter(extra = {}) {
  seed('users', 'writer1', {
    name: 'sol',
    displayName: 'Sol',
    email: 'sol@example.com',
    about: 'Writer',
    photo: 'https://example.com/p.png',
    posts: [],
    subscribers: [{ email: 'reader@example.com', subscribedAt: 1 }],
    ...extra,
  })
}

// --- the model

test('model: a post is an episode exactly when it has an https audio file', () => {
  assert.equal(P.postAudio({ audio: { url: 'http://insecure.example.com/a.mp3' } }), null)
  assert.equal(P.postAudio({ audio: null }), null)
  const audio = P.postAudio({ audio: { url: 'https://cdn.example.com/a.mp3', duration: '61', explicit: 'yes', episodeType: 'weird' } })
  assert.equal(audio.duration, 61)
  assert.equal(audio.explicit, null, 'only real booleans set explicit; null means "the show’s"')
  assert.equal(audio.episodeType, 'full')
  assert.equal(audio.inFeed, true)
  assert.equal(audio.kind, 'audio')
  assert.equal(P.postAudio({ audio: { url: 'https://cdn.example.com/v.mp4' } }).kind, 'video')
})

test('model: formats Apple can’t play are served as MP3 from Cloudinary', () => {
  assert.equal(P.feedAudioUrl({ url: CLOUD_AUDIO }), 'https://res.cloudinary.com/bublrcloud/video/upload/v1700000000/bublr/ep1.mp3')
  assert.equal(P.feedAudioUrl({ url: 'https://cdn.example.com/a.m4a' }), 'https://cdn.example.com/a.m4a')
  assert.equal(P.trackedAudioPath('p1', { url: CLOUD_AUDIO }), '/api/podcast/e/p1/episode.mp3')
  assert.equal(
    P.podcastArtworkUrl('https://res.cloudinary.com/bublrcloud/image/upload/v12/bublr/cover.png'),
    'https://res.cloudinary.com/bublrcloud/image/upload/c_fill,g_auto,w_3000,h_3000,q_auto:good/v12/bublr/cover.jpg'
  )
})

test('model: the profile gets published, released, in-feed episodes only', () => {
  const posts = [
    { id: 'a1', ...episodePost('a1') },
    { id: 'b2', ...episodePost('b2', { published: false }) },
    { id: 'c3', ...episodePost('c3', { audio: { url: CLOUD_AUDIO, inFeed: false } }) },
    { id: 'd4', ...episodePost('d4', { audio: { url: CLOUD_AUDIO, date: Date.now() + 86400000 } }) },
    { id: 'e5', title: 'Just writing', published: true, content: '<p>hi</p>' },
  ]
  const show = P.withPodcastEpisodes({ title: 'Show' }, posts)
  assert.deepEqual(show.episodes.map(e => e.id), ['a1'])
  assert.equal(show.episodes[0].audio, '/api/podcast/e/a1/episode.mp3')
  // What PodcastBlock reads survives normalizePodcast (public-user runs it)
  assert.equal(P.normalizePodcast(show).episodes[0].slug, 'a1')
})

test('model: chapters are read from timestamp lines in show notes', () => {
  assert.deepEqual(P.chaptersFromText('<p>00:00 Intro</p><p>[12:30] – The interview</p><p>1:02:03 Goodbye</p>'), [
    { start: 0, title: 'Intro' },
    { start: 750, title: 'The interview' },
    { start: 3723, title: 'Goodbye' },
  ])
  assert.deepEqual(P.chaptersFromText('<p>Meet me at 10:30 tomorrow</p>'), [])
  assert.equal(P.parseTimestamp('1h2m3s'), 3723)
  assert.equal(P.slugify('Tom &amp; Jerry’s Big Day!'), 'tom-jerry-s-big-day')
})

test('model: the Apple/Spotify checklist says what’s missing', () => {
  const { ready, items } = P.podcastChecklist({ podcast: { title: 'Show' }, email: '', episodeCount: 0 })
  assert.equal(ready, false)
  assert.deepEqual(items.filter(i => !i.ok && i.required).map(i => i.id), ['description', 'cover', 'email', 'episode'])
  const small = P.podcastChecklist({ podcast: { title: 'S', description: 'A show about many things.', cover: 'https://x.com/c.png' }, email: 'a@b.co', episodeCount: 1, coverSize: { width: 800, height: 800 } })
  assert.equal(small.items.find(i => i.id === 'cover').ok, false)
})

// --- the feed

const rawXml = xml => xml.replace(/&(amp|lt|gt|quot|apos);/g, '')

test('feed: has what Apple requires, keeps GUIDs and leaves drafts out', () => {
  const posts = [
    { id: 'a1', ...episodePost('a1', { title: 'Tom &amp; Jerry', audio: { url: CLOUD_AUDIO, duration: 1500, chapters: [{ start: 0, title: 'Intro' }, { start: 90, title: 'Main' }], transcript: { cues: '0\t4000\t\tHello', language: 'en' } } }) },
    { id: 'b2', ...episodePost('b2', { audio: { url: 'https://cdn.example.com/old.mp3', size: 5555, duration: 60, guid: 'old-host-guid-2' }, announcedAt: '2026-10-01T10:00:00Z' }) },
    { id: 'c3', ...episodePost('c3', { published: false }) },
  ]
  const xml = F.buildPodcastFeed({
    user: { name: 'sol', displayName: 'Sol', about: 'About' },
    podcast: { title: 'My Show', description: 'A show.', category: 'Arts', subcategory: 'Books', cover: 'https://example.com/c.jpg', explicit: true },
    posts,
    email: 'sol@example.com',
    baseUrl: 'https://bublr.life',
  })
  for (const tag of ['<title>My Show</title>', '<language>en</language>', '<itunes:explicit>true</itunes:explicit>', '<itunes:image href="https://example.com/c.jpg"/>', '<itunes:category text="Arts">', '<itunes:category text="Books"/>', '<itunes:email>sol@example.com</itunes:email>', '<podcast:guid>']) {
    assert.ok(xml.includes(tag), `missing ${tag}`)
  }
  assert.equal((xml.match(/<item>/g) || []).length, 2)
  assert.ok(xml.includes('<guid isPermaLink="false">old-host-guid-2</guid>'), 'imported GUID kept')
  assert.ok(xml.includes('<guid isPermaLink="false">bublr-a1</guid>'))
  assert.ok(xml.includes('url="https://bublr.life/api/podcast/e/a1/episode.mp3"'))
  assert.ok(xml.includes('<title>Tom &amp; Jerry</title>'), 'titles decoded once, escaped once')
  assert.ok(xml.includes('podcast:transcript url="https://bublr.life/api/podcast/transcript/a1.vtt" type="text/vtt"'))
  assert.ok(xml.includes('<psc:chapter start="00:01:30.000" title="Main"/>'))
  assert.ok(!/&(?![a-z]+;|#\d+;)/.test(rawXml(xml)), 'no bare ampersands')
  // Newest first
  assert.ok(xml.indexOf('bublr-a1') < xml.indexOf('old-host-guid-2'))
})

test('feed: OP3 and another prefix wrap the enclosure, in that order', () => {
  const xml = F.buildPodcastFeed({
    user: { name: 'sol' },
    podcast: { title: 'S', op3: true, trackingPrefix: 'https://dts.podtrac.com/redirect.mp3' },
    posts: [{ id: 'a1', ...episodePost('a1') }],
    baseUrl: 'https://bublr.life',
  })
  assert.match(xml, /url="https:\/\/op3\.dev\/e,pg=[0-9a-f-]{36}\/dts\.podtrac\.com\/redirect\.mp3\/bublr\.life\/api\/podcast\/e\/a1\/episode\.mp3"/)
})

test('feed: podcast:guid is the spec’s UUIDv5 of the feed address', () => {
  // Example from the Podcast Index namespace docs
  assert.equal(F.podcastGuidFor('https://mp3s.nashownotes.com/pc20rss.xml'), '917393e3-1b1e-5cef-ace4-edaa54e1f810')
})

const OLD_FEED = `<?xml version="1.0"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0" xmlns:content="http://purl.org/rss/1.0/modules/content/">
<channel>
  <title>Old Show</title>
  <description><![CDATA[A show about <b>things</b>.]]></description>
  <language>en-us</language>
  <itunes:author>Sol</itunes:author>
  <itunes:image href="http://old.example.com/art.jpg"/>
  <itunes:category text="Society &amp; Culture"><itunes:category text="Philosophy"/></itunes:category>
  <itunes:owner><itunes:name>Sol</itunes:name><itunes:email>sol@example.com</itunes:email></itunes:owner>
  <podcast:guid>c0ffee00-1b1e-5cef-ace4-edaa54e1f810</podcast:guid>
  <item>
    <title>Second</title>
    <guid isPermaLink="false">old-2</guid>
    <pubDate>Mon, 02 Nov 2026 10:00:00 GMT</pubDate>
    <enclosure url="https://old.example.com/2.mp3" length="2000" type="audio/mpeg"/>
    <itunes:duration>01:02:03</itunes:duration>
    <itunes:episode>2</itunes:episode>
    <content:encoded><![CDATA[<p>Notes <script>alert(1)</script>with <a href="https://x.com">a link</a></p>]]></content:encoded>
    <podcast:transcript url="https://old.example.com/2.srt" type="application/x-subrip"/>
    <podcast:transcript url="https://old.example.com/2.vtt" type="text/vtt"/>
    <podcast:chapters url="https://old.example.com/2.json" type="application/json+chapters"/>
  </item>
  <item>
    <title>First</title>
    <guid>old-1</guid>
    <pubDate>Sun, 01 Nov 2026 10:00:00 GMT</pubDate>
    <enclosure url="https://old.example.com/1.mp3" length="1000" type="audio/mpeg"/>
    <itunes:episodeType>trailer</itunes:episodeType>
    <description>Short notes</description>
  </item>
  <item><title>No audio</title></item>
</channel>
</rss>`

test('import: reads show, episodes, GUIDs, transcripts and chapters from another host’s feed', () => {
  const feed = F.parsePodcastFeed(OLD_FEED)
  assert.equal(feed.show.title, 'Old Show')
  assert.equal(feed.show.category, 'Society & Culture')
  assert.equal(feed.show.subcategory, 'Philosophy')
  assert.equal(feed.show.cover, 'https://old.example.com/art.jpg')
  assert.equal(feed.show.guid, 'c0ffee00-1b1e-5cef-ace4-edaa54e1f810')
  assert.equal(feed.ownerEmail, 'sol@example.com')
  assert.equal(feed.episodes.length, 2)
  const [second, first] = feed.episodes
  assert.equal(second.guid, 'old-2')
  assert.equal(second.audio.duration, 3723)
  assert.equal(second.audio.transcriptUrl, 'https://old.example.com/2.vtt', 'VTT preferred over SRT')
  assert.equal(second.audio.chaptersUrl, 'https://old.example.com/2.json')
  assert.equal(first.audio.episodeType, 'trailer')
  assert.throws(() => F.parsePodcastFeed('<html>nope</html>'), /isn’t a podcast feed/)
})

test('import: preview reads the feed; commit makes published posts, keeps GUIDs, emails nobody, and doesn’t duplicate', async () => {
  seedWriter()
  routes['https://feeds.example.com/show.xml'] = { body: OLD_FEED, headers: { 'content-type': 'application/rss+xml' } }

  const preview = await call(importRoute, { method: 'POST', headers: authHeader('writer1'), body: { url: 'https://feeds.example.com/show.xml' } })
  assert.equal(preview.statusCode, 200)
  assert.equal(preview.body.episodeCount, 2)
  assert.equal(preview.body.withTranscripts, 1)
  assert.equal(all('posts').length, 0, 'preview writes nothing')

  const owner = authHeader('writer1', { email: 'sol@example.com', email_verified: true })
  const first = await call(importCommitRoute, { method: 'POST', headers: owner, body: { url: 'https://feeds.example.com/show.xml' } })
  assert.equal(first.statusCode, 200, JSON.stringify(first.body))
  assert.equal(first.body.imported, 2)
  const posts = all('posts')
  assert.equal(posts.length, 2)
  const second = posts.find(p => p.audio.guid === 'old-2')
  assert.equal(second.published, true)
  assert.equal(second.slug, 'second')
  assert.ok(!second.content.includes('<script'), 'show notes sanitised')
  assert.equal(second.audio.date, Date.parse('Mon, 02 Nov 2026 10:00:00 GMT'))
  assert.ok(second.newsletterSentAt && second.announcedAt, 'marked as already announced')
  assert.ok(second.audio.sig, 'signed, so it goes out in the feed')
  assert.equal(sent.length, 0, 'no emails')
  const user = read('users', 'writer1')
  assert.equal(user.posts.length, 2)
  assert.equal(user.podcast.title, 'Old Show')
  assert.equal(user.podcast.guid, 'c0ffee00-1b1e-5cef-ace4-edaa54e1f810')
  assert.equal(user.podcastEmail, 'sol@example.com')

  resetRateLimits()
  const again = await call(importCommitRoute, { method: 'POST', headers: owner, body: { url: 'https://feeds.example.com/show.xml' } })
  assert.equal(again.body.imported, 0)
  assert.equal(again.body.skipped, 2)
  assert.equal(all('posts').length, 2)
})

test('import: a feed locked by someone else can’t be copied, even by faking the email in Firestore', async () => {
  // The importer wrote the owner's email into their own user document; only the verified sign-in counts
  seedWriter({ email: 'sol@example.com', podcastEmail: 'sol@example.com' })
  routes['https://feeds.example.com/locked.xml'] = { body: OLD_FEED.replace('<podcast:guid>', '<podcast:locked owner="sol@example.com"><![CDATA[ yes ]]></podcast:locked><podcast:guid>') }
  const res = await call(importCommitRoute, { method: 'POST', headers: authHeader('writer1', { email: 'thief@example.com', email_verified: true }), body: { url: 'https://feeds.example.com/locked.xml' } })
  assert.equal(res.statusCode, 409)
  assert.equal(res.body.code, 'LOCKED')
  assert.equal(all('posts').length, 0)
  assert.deepEqual(F.readLock('<pi:locked owner="a@b.co">yes</pi:locked>'), { locked: true, owner: 'a@b.co' }, 'any prefix')
})

test('import: someone who isn’t the owner gets the episodes but not the show’s GUID or email; dates never land in the future', async () => {
  seedWriter()
  routes['https://feeds.example.com/show.xml'] = { body: OLD_FEED.replace('Mon, 02 Nov 2026 10:00:00 GMT', 'Mon, 02 Nov 2099 10:00:00 GMT') }
  const res = await call(importCommitRoute, { method: 'POST', headers: authHeader('writer1', { email: 'someone@example.com', email_verified: true }), body: { url: 'https://feeds.example.com/show.xml?token=secret' } })
  assert.equal(res.statusCode, 200, JSON.stringify(res.body))
  const user = read('users', 'writer1')
  assert.equal(user.podcast.guid, '')
  assert.equal(user.podcastEmail ?? '', '')
  const posts = all('posts')
  assert.ok(posts.every(p => p.audio.date <= Date.now()))
  assert.ok(posts.every(p => p.importedFrom === 'https://feeds.example.com/show.xml'), 'no private token kept')
})

test('import: one bad episode anywhere in the feed stops the import', async () => {
  seedWriter()
  routes['https://feeds.example.com/show.xml'] = { body: OLD_FEED }
  let n = 0
  setChatResponder(() => JSON.stringify(++n === 1 ? { shouldUnpublish: false } : { shouldUnpublish: true, reason: 'spam', category: 'spam' }))
  const res = await call(importCommitRoute, { method: 'POST', headers: authHeader('writer1'), body: { url: 'https://feeds.example.com/show.xml' } })
  assert.equal(res.statusCode, 200, 'two episodes fit in one check')
  resetRateLimits()
  resetStore()
  seedWriter()
  const many = OLD_FEED.replace('</channel>', Array.from({ length: 12 }, (_, i) => `<item><title>Spam ${i}</title><guid>s${i}</guid><description>Cheap pills and crypto giveaways, click the link now for the best prices this week only</description><enclosure url="https://old.example.com/s${i}.mp3" length="1" type="audio/mpeg"/></item>`).join('') + '</channel>')
  routes['https://feeds.example.com/show.xml'] = { body: many }
  n = 0
  const blocked = await call(importCommitRoute, { method: 'POST', headers: authHeader('writer1'), body: { url: 'https://feeds.example.com/show.xml' } })
  assert.equal(blocked.statusCode, 422)
  assert.equal(all('posts').length, 0)
})

test('import: a show that breaks the content rules isn’t brought in', async () => {
  seedWriter()
  setModerationVerdict({ shouldUnpublish: true, reason: 'spam', category: 'spam' })
  routes['https://feeds.example.com/show.xml'] = { body: OLD_FEED }
  const res = await call(importCommitRoute, { method: 'POST', headers: authHeader('writer1'), body: { url: 'https://feeds.example.com/show.xml' } })
  assert.equal(res.statusCode, 422)
  assert.equal(all('posts').length, 0)
})

// --- transcripts

const VTT = `WEBVTT

00:00:00.000 --> 00:00:04.200
<v Sol>Hello and welcome.</v>

00:00:04.200 --> 00:00:09.000
<v Guest Name>Thanks &amp; hi.</v>
`

test('transcripts: VTT, SRT and JSON read the same; storage round-trips', () => {
  const fromVtt = T.parseTranscript(VTT, 'ep.vtt')
  assert.deepEqual(fromVtt.map(c => [c.start, c.speaker, c.text]), [
    [0, 'Sol', 'Hello and welcome.'],
    [4.2, 'Guest Name', 'Thanks & hi.'],
  ])
  const fromSrt = T.parseTranscript(T.toSrt(fromVtt))
  assert.deepEqual(fromSrt.map(c => c.text), ['Hello and welcome.', 'Thanks & hi.'])
  const fromJson = T.parseTranscript(JSON.stringify(T.toTranscriptJson(fromVtt)))
  assert.deepEqual(fromJson.map(c => c.speaker), ['Sol', 'Guest Name'])
  assert.deepEqual(T.decodeCues(T.encodeCues(fromVtt)), fromVtt)
  assert.ok(!T.toVtt(fromVtt).split('\n\n')[1].match(/^\d+\n/), 'no cue identifiers (Apple chokes on them)')
})

test('transcripts: the editable form keeps timings and finds speakers', () => {
  const text = '[0:00] Sol: Hi there.\n[0:05] Ana: Hello!\ncontinued line\n[0:09] Sol: Note: one thing.'
  const cues = T.parseEditableTranscript(text)
  assert.deepEqual(cues.map(c => [c.start, c.speaker, c.text]), [
    [0, 'Sol', 'Hi there.'],
    [5, '', 'Ana: Hello! continued line'],
    [9, 'Sol', 'Note: one thing.'],
  ])
  assert.equal(cues[0].end, 5)
  assert.equal(T.cueIndexAt(cues, 6), 1)
  assert.equal(T.cueIndexAt(cues, -1), -1)
})

test('transcripts: Whisper parts are shifted to the episode’s clock', () => {
  const cues = T.cuesFromWhisper([{ start: 1, end: 3, text: ' Hello ' }, { start: 3, end: 4, text: '[Music]' }], 600)
  assert.deepEqual(cues, [{ start: 601, end: 603, text: 'Hello', speaker: '' }])
})

// --- public files

test('files: transcript and chapters for published episodes only', async () => {
  seed('posts', 'a1', episodePost('a1', { audio: { url: CLOUD_AUDIO, duration: 100, transcript: { cues: T.encodeCues(T.parseTranscript(VTT)), language: 'en' }, chapters: [{ start: 0, title: 'Hi' }, { start: 40, title: 'Bye' }] } }))
  seed('posts', 'd1', episodePost('d1', { published: false, audio: { url: CLOUD_AUDIO, transcript: { cues: '0\t1000\t\tsecret' } } }))
  const vtt = await call(transcriptRoute, { query: { file: 'a1.vtt' } })
  assert.equal(vtt.statusCode, 200)
  assert.match(vtt.headers['content-type'], /text\/vtt/)
  assert.ok(vtt.body.startsWith('WEBVTT'))
  const html = await call(transcriptRoute, { query: { file: 'a1.html' } })
  assert.ok(html.body.includes('<cite>Sol:</cite>'))
  assert.equal((await call(transcriptRoute, { query: { file: 'd1.vtt' } })).statusCode, 404, 'drafts stay private')
  assert.equal((await call(transcriptRoute, { query: { file: 'a1.exe' } })).statusCode, 404)
  const chapters = await call(chaptersRoute, { query: { file: 'a1.json' } })
  assert.deepEqual(JSON.parse(chapters.body).chapters, [{ startTime: 0, title: 'Hi' }, { startTime: 40, title: 'Bye' }])
})

// --- downloads

test('downloads: counted once per listener per day, then redirected to the file', async () => {
  seed('posts', 'a1', episodePost('a1'))
  const apple = { 'user-agent': 'AppleCoreMedia/1.0.0.21A (iPhone; U; CPU OS 17_0 like Mac OS X)', 'x-forwarded-for': '1.2.3.4' }
  const res = await call(downloadRoute, { query: { path: ['a1', 'episode.mp3'] }, headers: apple })
  assert.equal(res.statusCode, 302)
  assert.equal(res.headers.location, 'https://res.cloudinary.com/bublrcloud/video/upload/v1700000000/bublr/ep1.mp3')
  await call(downloadRoute, { query: { path: ['a1', 'episode.mp3'] }, headers: { ...apple, range: 'bytes=0-' } })
  await call(downloadRoute, { query: { path: ['a1', 'episode.mp3'] }, headers: { 'user-agent': 'Spotify/8.9 iOS', 'x-forwarded-for': '5.6.7.8', range: 'bytes=0-1' } })
  await call(downloadRoute, { query: { path: ['a1', 'episode.mp3'] }, headers: { 'user-agent': 'Googlebot/2.1', 'x-forwarded-for': '9.9.9.9' } })
  await call(downloadRoute, { query: { path: ['a1', 'episode.mp3'] }, headers: { 'user-agent': 'Overcast/3.0 (+http://overcast.fm/)', 'x-forwarded-for': '7.7.7.7' } })
  const stats = S.readStats(read('posts', 'a1').podcastStats)
  assert.equal(stats.downloads, 2, 'same listener twice, a probe and a bot don’t count')
  assert.deepEqual(stats.apps, { apple: 1, overcast: 1 })
  assert.equal(Object.values(stats.days)[0], 2)
})

test('downloads: drafts and unknown posts are 404', async () => {
  seed('posts', 'd1', episodePost('d1', { published: false }))
  assert.equal((await call(downloadRoute, { query: { path: ['d1', 'episode.mp3'] }, headers: {} })).statusCode, 404)
  assert.equal((await call(downloadRoute, { query: { path: ['../x', 'episode.mp3'] }, headers: {} })).statusCode, 404)
})

test('stats: apps are told apart and probes ignored', () => {
  assert.equal(S.appFromUserAgent('Spotify/8.8.12 iOS/17.0 (iPhone15,3)'), 'spotify')
  assert.equal(S.appFromUserAgent('Podcasts/1650.20 CFNetwork/1474 Darwin/23.0.0'), 'apple')
  assert.equal(S.appFromUserAgent('PocketCasts/1.0 (Pocket Casts Feed Parser; +http://pocketcasts.com/)'), 'pocketcasts')
  assert.equal(S.appFromUserAgent('Mozilla/5.0 (Macintosh) AppleWebKit/605 Safari/605'), 'web')
  assert.equal(S.isBot('Mozilla/5.0 (compatible; bingbot/2.0)'), true)
  assert.equal(S.isCountableRequest({ method: 'GET', range: 'bytes=0-1' }), false)
  assert.equal(S.isCountableRequest({ method: 'GET', range: 'bytes=0-200000' }), true)
  assert.equal(S.isCountableRequest({ method: 'GET', range: 'bytes=5000-' }), false)
  assert.equal(S.isCountableRequest({ method: 'HEAD', range: '' }), false)
  const combined = S.combineStats([{ downloads: 3, days: { [S.dayKey()]: 3 }, apps: { apple: 3 } }, { downloads: 2, apps: { spotify: 2 } }], { days: 7 })
  assert.equal(combined.downloads, 5)
  assert.equal(combined.series.length, 7)
  assert.equal(combined.series[6].downloads, 3)
  assert.deepEqual(combined.apps.map(a => a.key), ['apple', 'spotify'])
})

// --- the writer's helpers

test('transcribe: only the author, only Bublr uploads, in 10-minute parts on the episode’s clock', async () => {
  seed('posts', 'a1', episodePost('a1'))
  seed('posts', 'x1', episodePost('x1', { audio: { url: 'https://elsewhere.example.com/a.mp3', duration: 100 } }))
  routes['https://res.cloudinary.com/bublrcloud/video/upload/so_600,eo_1200/af_16000,br_32k/v1700000000/bublr/ep1.mp3'] = { body: 'fake-mp3-bytes' }
  setTranscriber(() => ({ language: 'English', segments: [{ start: 2, end: 5, text: 'Part two words.' }] }))

  const stranger = await call(transcribeRoute, { method: 'POST', headers: authHeader('someone-else'), body: { postId: 'a1', part: 1 } })
  assert.equal(stranger.statusCode, 404)
  const external = await call(transcribeRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'x1', part: 0 } })
  assert.equal(external.statusCode, 422)
  const out = await call(transcribeRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'a1', part: 1 } })
  assert.equal(out.statusCode, 200, JSON.stringify(out.body))
  assert.equal(out.body.parts, 3)
  assert.deepEqual(out.body.cues, [{ start: 602, end: 605, text: 'Part two words.', speaker: '' }])
  assert.equal(out.body.language, 'en')
  const whisper = groqCalls.find(c => c.model === 'whisper-large-v3-turbo')
  assert.equal(whisper.response_format, 'verbose_json')
  assert.match(whisper.prompt, /Episode one/, 'title helps with spelling')
  const tooFar = await call(transcribeRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'a1', part: 3 } })
  assert.equal(tooFar.statusCode, 400)
})

test('assist: chapters start at 0:00, snap to the transcript and keep titles short', async () => {
  const cues = Array.from({ length: 12 }, (_, i) => ({ start: i * 100, end: i * 100 + 90, text: `Topic ${i} sentence.`, speaker: i % 2 ? 'B' : 'A' }))
  seed('posts', 'a1', episodePost('a1', { audio: { url: CLOUD_AUDIO, duration: 1200, transcript: { cues: T.encodeCues(cues) } } }))
  setChatResponder(() => JSON.stringify({ chapters: [{ start: '0:12', title: 'Opening' }, { start: '5:03', title: 'A much longer chapter title that goes past the Apple limit of forty five' }, { start: '5:10', title: 'Too close' }, { start: '15:00', title: 'End' }] }))
  const res = await call(assistRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'a1', kind: 'chapters' } })
  assert.equal(res.statusCode, 200, JSON.stringify(res.body))
  assert.deepEqual(res.body.chapters.map(c => c.start), [0, 300, 900])
  assert.ok(res.body.chapters.every(c => c.title.length <= 45))
  const none = await call(assistRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'nope', kind: 'chapters' } })
  assert.equal(none.statusCode, 404)
})

test('assist: drafted show notes are escaped HTML', async () => {
  seed('posts', 'a1', episodePost('a1', { audio: { url: CLOUD_AUDIO, duration: 100, transcript: { cues: '0\t5000\t\tHello' } } }))
  setChatResponder(() => JSON.stringify({ summary: 'We talk <b>shop</b>.', points: [{ start: '0:00', text: 'Hello' }], mentions: ['A <script>'] }))
  const res = await call(assistRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'a1', kind: 'notes' } })
  assert.equal(res.statusCode, 200)
  assert.ok(res.body.html.includes('<p>We talk shop.</p>'), res.body.html)
  assert.ok(!res.body.html.includes('<b>') && !res.body.html.includes('<script'))
  assert.ok(res.body.html.includes('<li><p>0:00 Hello</p></li>'))
})

test('extras: an imported episode’s transcript and chapters are fetched from the old host', async () => {
  seed('posts', 'a1', episodePost('a1', { audio: { url: 'https://old.example.com/1.mp3', duration: 100, transcriptUrl: 'https://old.example.com/1.vtt', transcriptType: 'text/vtt', chaptersUrl: 'https://old.example.com/1.json' } }))
  routes['https://old.example.com/1.vtt'] = { body: VTT }
  routes['https://old.example.com/1.json'] = { body: JSON.stringify({ version: '1.2.0', chapters: [{ startTime: 0, title: 'A' }, { startTime: 50, title: 'B' }] }) }
  const res = await call(extrasRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'a1' } })
  assert.equal(res.statusCode, 200, JSON.stringify(res.body))
  assert.equal(res.body.cues.length, 2)
  assert.deepEqual(res.body.chapters.map(c => c.title), ['A', 'B'])
})

// --- email

test('email: an episode says so and offers to listen; web-only episodes aren’t emailed', async () => {
  seedWriter()
  seed('posts', 'a1', episodePost('a1'))
  await notifySubscribersOfPost('a1')
  assert.equal(sent.length, 1)
  assert.deepEqual(sent[0].episode, { duration: 1500 })

  resetSent()
  seed('posts', 'b2', episodePost('b2', { emailSubscribers: false }))
  const result = await notifySubscribersOfPost('b2')
  assert.equal(result.body.sent, 0)
  assert.equal(sent.length, 0)

  resetSent()
  seed('posts', 'c3', { ...episodePost('c3'), audio: null })
  await notifySubscribersOfPost('c3')
  assert.equal(sent[0].episode, null, 'ordinary posts unchanged')
})

// --- the CD style (Podcast and Music)

const D = await import('../../src/lib/disc.js')
const M = await import('../../src/lib/music.js')
const previewRoute = (await import('../../src/pages/api/music/preview.js')).default
const { appleIdFromUrl } = await import('../../src/pages/api/music/preview.js')

test('disc: list by default; a custom cover needs an image; covers cycle from the writer’s pick', () => {
  assert.deepEqual(D.normalizeDisc(undefined), { style: 'list', cover: 'art', image: null, controls: false })
  assert.deepEqual(D.normalizeDisc({ style: 'cd', cover: 'custom' }), { style: 'cd', cover: 'art', image: null, controls: false })
  assert.equal(D.normalizeDisc({ controls: true }).controls, true)
  assert.deepEqual(D.normalizeDisc({ style: 'cd', cover: 'custom', image: 'http://x.com/a.png' }).cover, 'art', 'https only')
  const custom = D.normalizeDisc({ style: 'cd', cover: 'custom', image: 'https://x.com/a.png' })
  assert.deepEqual(D.discCovers(custom, 'https://x.com/art.jpg'), ['custom:https://x.com/a.png', 'silver', 'art'])
  assert.deepEqual(D.discCovers(D.normalizeDisc({ cover: 'art' }), null), ['silver'])
  assert.equal(P.normalizePodcast({ disc: { style: 'cd', cover: 'silver' } }).disc.style, 'cd')
  assert.equal(P.withPodcastEpisodes({ disc: { style: 'cd' } }, []).disc.style, 'cd', 'the profile gets the style')
})

test('music: picks keep their Apple preview and the disc style', () => {
  const music = M.normalizeMusic({ disc: { style: 'cd', cover: 'silver' }, tracks: [{ title: 'Song', author: 'Artist', previewUrl: 'https://audio-ssl.itunes.apple.com/a.m4a' }] })
  assert.equal(music.disc.style, 'cd')
  assert.equal(music.tracks[0].previewUrl, 'https://audio-ssl.itunes.apple.com/a.m4a')
})

test('music preview: finds the iTunes ID in Apple Music links and looks up the clip once', async () => {
  assert.equal(appleIdFromUrl('https://music.apple.com/us/album/blue-in-green/268443092?i=268443097'), '268443097')
  assert.equal(appleIdFromUrl('https://music.apple.com/us/album/kind-of-blue/268443092'), '268443092')
  assert.equal(appleIdFromUrl('https://evil.example.com/?i=123456'), null)
  routes['https://itunes.apple.com/lookup'] = { body: JSON.stringify({ results: [{ wrapperType: 'collection' }, { wrapperType: 'track', previewUrl: 'https://audio-ssl.itunes.apple.com/p.m4a' }] }) }
  const first = await call(previewRoute, { query: { apple: 'https://music.apple.com/us/album/x/1?i=555555' } })
  assert.equal(first.body.previewUrl, 'https://audio-ssl.itunes.apple.com/p.m4a')
  const lookups = fetched.filter(f => f.url.startsWith('https://itunes.apple.com/lookup')).length
  await call(previewRoute, { query: { apple: 'https://music.apple.com/us/album/x/1?i=555555' } })
  assert.equal(fetched.filter(f => f.url.startsWith('https://itunes.apple.com/lookup')).length, lookups, 'cached')
  assert.equal((await call(previewRoute, { query: { apple: 'https://x.com/1' } })).statusCode, 400)
})

// --- trust (lib/podcast-trust.js): user and post documents can be written by anyone

test('trust: the feed ignores unsigned show settings and episodes that aren’t the writer’s own', async () => {
  const user = { id: 'writer1', name: 'sol', podcast: { title: 'Show', newFeedUrl: 'https://evil.example.com/feed.xml', trackingPrefix: 'https://evil.example.com/', appleVerify: 'stolen-code' }, podcastEmail: 'evil@example.com' }
  const untrusted = trustedShow(user)
  assert.equal(untrusted.podcast.newFeedUrl, null)
  assert.equal(untrusted.podcast.trackingPrefix, '')
  assert.equal(untrusted.podcast.appleVerify, '')
  assert.equal(untrusted.email, '')
  const signed = trustedShow({ ...user, podcast: { title: 'Show', op3: true }, podcastEmail: 'sol@example.com', podcastSig: signShow('writer1', { title: 'Show', op3: true }, 'sol@example.com') })
  assert.equal(signed.podcast.op3, true)
  assert.equal(signed.email, 'sol@example.com')

  const mine = { id: 'a1', ...episodePost('a1') }
  const forged = { id: 'f1', ...rawEpisodePost('f1', { audio: { url: 'https://res.cloudinary.com/bublrcloud/video/upload/v1/bad.mp3', sig: 'x'.repeat(43) } }) }
  const someoneElses = { id: 's1', ...episodePost('s1', { author: 'attacker' }) }
  const swapped = { id: 'w1', ...episodePost('w1') }
  swapped.audio = { ...swapped.audio, url: 'https://res.cloudinary.com/bublrcloud/video/upload/v1/swapped.mp3' }
  assert.deepEqual(trustedEpisodePosts(user, [mine, forged, someoneElses, swapped]).map(p => p.id), ['a1'])
})

test('trust: the feed route serves only signed episodes and moves with a signed new address', async () => {
  seedWriter({ posts: ['a1', 'f1'], podcast: { title: 'Show' } })
  seed('posts', 'a1', episodePost('a1'))
  seed('posts', 'f1', rawEpisodePost('f1'))
  const res = mockFeedRes()
  await feedPage.getServerSideProps({ params: { username: 'sol' }, res })
  assert.equal(res.statusCode, 200)
  assert.ok(res.body.includes('bublr-a1'))
  assert.ok(!res.body.includes('bublr-f1'), 'unsigned episode left out')

  resetStore()
  const podcast = { title: 'Show', newFeedUrl: 'https://new-host.example.com/feed.xml' }
  seedWriter({ posts: ['a1'], podcast, podcastSig: signShow('writer1', podcast, '') })
  seed('posts', 'a1', episodePost('a1'))
  const moved = mockFeedRes()
  await feedPage.getServerSideProps({ params: { username: 'sol' }, res: moved })
  assert.equal(moved.statusCode, 301)
  assert.equal(moved.headers.location, 'https://new-host.example.com/feed.xml')
})

function mockFeedRes() {
  const res = { statusCode: 200, headers: {}, body: '' }
  res.setHeader = (k, v) => (res.headers[k.toLowerCase()] = v)
  res.end = body => (res.body = body || '')
  return res
}

test('trust: the download counter never redirects to an unknown site, and unsigned episodes don’t play', async () => {
  seed('posts', 'p1', episodePost('p1', { audio: { url: 'https://phish.example.com/login.mp3' } }))
  seed('posts', 'p2', rawEpisodePost('p2'))
  assert.equal((await call(downloadRoute, { query: { path: ['p1', 'episode.mp3'] }, headers: {} })).statusCode, 404)
  assert.equal((await call(downloadRoute, { query: { path: ['p2', 'episode.mp3'] }, headers: {} })).statusCode, 404)
  assert.equal(P.trackedAudioPath('p1', { url: 'https://phish.example.com/login.mp3' }), 'https://phish.example.com/login.mp3', 'played directly instead')
  assert.equal(P.trackedAudioPath('p1', { url: 'https://traffic.libsyn.com/show/ep.mp3' }), '/api/podcast/e/p1/episode.mp3')
})

test('trust: changing the user agent doesn’t inflate downloads', async () => {
  seed('posts', 'a1', episodePost('a1'))
  for (let i = 0; i < 20; i++) {
    await call(downloadRoute, { query: { path: ['a1', 'episode.mp3'] }, headers: { 'user-agent': `Overcast/${i}.0`, 'x-forwarded-for': '1.1.1.1' } })
  }
  assert.equal(S.readStats(read('posts', 'a1').podcastStats).downloads, 5)
})

test('trust: show settings and episode files are only signed through the writer’s own sign-in', async () => {
  const showRoute = (await import('../../src/pages/api/podcast/show.js')).default
  const signRoute = (await import('../../src/pages/api/podcast/sign-audio.js')).default
  seedWriter()
  const saved = await call(showRoute, { method: 'PUT', headers: authHeader('writer1'), body: { podcast: { title: 'Mine', op3: true }, podcastEmail: 'sol@example.com', sectionTitle: 'Pod' } })
  assert.equal(saved.statusCode, 200)
  const user = read('users', 'writer1')
  assert.equal(trustedShow({ id: 'writer1', ...user }).podcast.op3, true)

  seed('posts', 'r1', rawEpisodePost('r1'))
  assert.equal((await call(signRoute, { method: 'POST', headers: authHeader('stranger'), body: { postId: 'r1' } })).statusCode, 404)
  assert.equal((await call(signRoute, { method: 'POST', headers: authHeader('writer1'), body: { postId: 'r1' } })).statusCode, 200)
  assert.equal(trustedEpisodePosts({ id: 'writer1' }, [{ id: 'r1', ...read('posts', 'r1') }]).length, 1)
})

test('parsers: hostile input stays fast', () => {
  const timed = fn => {
    const t = Date.now()
    fn()
    return Date.now() - t
  }
  assert.ok(timed(() => F.parsePodcastFeed(`<rss><channel><title>x</title>${'<item '.repeat(60000)}</channel></rss>`)) < 1500)
  assert.ok(timed(() => F.parsePodcastFeed(`<rss><channel><item>${'<enclosure '.repeat(80000)}</item></channel></rss>`)) < 1500)
  assert.ok(timed(() => P.plainText('<'.repeat(200000))) < 1500)
  assert.ok(timed(() => T.parseTranscript(`<v ${'<'.repeat(100000)}`, 'x.vtt')) < 1500)
})

test('trust: without INTEGRATIONS_SECRET nothing is trusted and nothing throws (profiles still render)', () => {
  const saved = process.env.INTEGRATIONS_SECRET
  delete process.env.INTEGRATIONS_SECRET
  try {
    const user = { id: 'writer1', podcast: { title: 'S' }, posts: [{ id: 'a1', ...episodePost('a1') }] }
    assert.equal(podcastForProfile(user).episodes.length, 0)
    assert.equal(signAudio('a1', 'writer1', 'https://x.com/a.mp3'), null)
    assert.equal(trustedShow(user).verified, false)
  } finally {
    process.env.INTEGRATIONS_SECRET = saved
  }
})
