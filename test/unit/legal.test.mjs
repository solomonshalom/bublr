// The Terms and Privacy Policy make factual claims. These keep the checkable
// ones true as the code changes.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { BROWSER_STORAGE, CONTACT_EMAIL, LEGAL_UPDATED, SERVICE_PROVIDERS } from '../../src/lib/legal.js'
import { RESERVED_USERNAMES } from '../../src/lib/reserved-usernames.js'

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src')
const read = file => readFileSync(path.join(src, file), 'utf8')

const sources = readdirSync(src, { recursive: true })
  .filter(file => /\.jsx?$/.test(file))
  .map(file => ({ file, code: read(file) }))

const listed = key => BROWSER_STORAGE.some(item => (item.key.endsWith('-') ? key.startsWith(item.key) : key === item.key))

// Files that touch browser storage, and the keys each of them uses. A new file
// or a new key fails here until the Privacy Policy lists it.
const STORAGE_FILES = {
  'components/blocks/checkout-modal.js': ['bublr-shop-checkout'],
  'components/blocks/map/map-block.js': ['bublr:map-tiles-route'],
  'components/blocks/music-block.js': ['preferred-music-platform'],
  'components/dashboard/dashboard-layout.js': ['bublr.dashboard.sidebar.open'],
  'components/podcast/use-episode-audio.js': ['bublr-podcast-pos', 'bublr-podcast-speed'],
  'lib/firebase.js': ['bublr-signed-in'],
  'lib/i18n/index.js': ['bublr-language'],
  'lib/lazy-auth.js': ['bublr-signed-in'],
  'lib/palette.js': ['bublr-palette'],
  'pages/_app.js': ['theme'],
  'pages/_document.js': ['theme'],
  'pages/onboarding.js': ['bublr-onboarding-'],
}

test('every file that uses browser storage is covered by the Privacy Policy', () => {
  const using = sources
    .filter(({ code }) => /(localStorage|sessionStorage)\??\.(getItem|setItem)|storageKey=|document\.cookie\s*=/.test(code))
    .map(({ file }) => file.split(path.sep).join('/'))

  for (const file of using) {
    assert.ok(STORAGE_FILES[file], `${file} uses browser storage: list its keys in src/lib/legal.js and here`)
  }
  for (const [file, keys] of Object.entries(STORAGE_FILES)) {
    const code = read(file)
    for (const key of keys) {
      assert.ok(code.includes(key), `${file} no longer uses ${key}`)
      assert.ok(listed(key), `${key} is missing from BROWSER_STORAGE`)
    }
  }
})

test('key-shaped strings in storage code are all listed', () => {
  for (const file of Object.keys(STORAGE_FILES)) {
    for (const [, key] of read(file).matchAll(/[A-Z_]*(?:KEY|HINT)\s*=\s*['"]([^'"]+)['"]/g)) {
      assert.ok(listed(key), `${file}: ${key} is missing from BROWSER_STORAGE`)
    }
  }
})

test('the documents carry a fixed date, not the day they are read', () => {
  assert.match(LEGAL_UPDATED, /^\d{1,2} [A-Z][a-z]+ \d{4}$/)
  for (const file of ['pages/terms.js', 'pages/privacy.js', 'components/legal/legal-page.js']) {
    assert.doesNotMatch(read(file), /new Date\(/)
  }
})

test('every service the code sends personal data to is named in the Privacy Policy', () => {
  const policy = read('pages/privacy.js') + SERVICE_PROVIDERS.map(p => p.name).join(' ')
  const used = {
    'cloud.umami.is': 'Umami',
    'api.groq.com': 'Groq',
    'api.cloudinary.com': 'Cloudinary',
    'api.vercel.com': 'Vercel',
    'api.creem.io': 'Creem',
    'api.stripe.com': 'Stripe',
    'api.spotify.com': 'Spotify',
    'api.dicebear.com': 'DiceBear',
    'tiles.openfreemap.org': 'OpenFreeMap',
    'photon.komoot.io': 'Photon',
    'api.song.link': 'song.link',
    'api.rss2json.com': 'rss2json',
    'fonts.googleapis.com': 'Google Fonts',
    'fonts.bunny.net': 'Bunny Fonts',
    'cdn-icons-png.flaticon.com': 'Flaticon',
    'assets.codepen.io': 'CodePen',
    'op3.dev': 'OP3',
    'images.pexels.com': 'Pexels',
    'lovable.dev': 'Lovable',
    'google.com/s2/favicons': 'website icons from Google',
  }
  for (const [host, name] of Object.entries(used)) {
    if (sources.some(({ code }) => code.includes(host))) assert.ok(policy.includes(name), `${name} (${host})`)
  }
})

test('the pages give a contact and cannot be claimed as usernames', () => {
  assert.match(CONTACT_EMAIL, /@bublr\.life$/)
  assert.ok(RESERVED_USERNAMES.has('terms'))
  assert.ok(RESERVED_USERNAMES.has('privacy'))
  assert.match(read('pages/terms.js'), /Grievance Officer/)
})

test('visit statistics never receive private draft links or checkout ids', async () => {
  const { scrubAddress, ANALYTICS_SCRUB_SCRIPT, SCRUB_FUNCTION } = await import('../../src/lib/analytics-scrub.js')

  assert.equal(scrubAddress('https://bublr.life/draft/0a1b2c3d4e'), 'https://bublr.life/draft/hidden')
  assert.equal(scrubAddress('/maya/shop/p1?checkout_id=ch_123'), '/maya/shop/p1')
  assert.equal(scrubAddress('/maya/shop/p1?session_id=cs_live_abc&ref=x'), '/maya/shop/p1?ref=x')
  assert.equal(
    scrubAddress('/maya/shop/p1?utm_source=a&checkout_id=ch_1&subscription_id=s&customer_id=c'),
    '/maya/shop/p1?utm_source=a'
  )
  assert.equal(scrubAddress('/explore?q=poems#top'), '/explore?q=poems#top')
  assert.equal(scrubAddress(undefined), undefined)

  // The inline copy that actually ships behaves the same
  const window = {}
  new Function('window', ANALYTICS_SCRUB_SCRIPT)(window)
  const sent = window[SCRUB_FUNCTION]('event', { url: '/draft/secret?checkout_id=1', referrer: '/a?token=2' })
  assert.deepEqual(sent, { url: '/draft/hidden', referrer: '/a' })

  const document = read('pages/_document.js')
  assert.ok(document.includes(`data-before-send={SCRUB_FUNCTION}`), 'pages/_document.js must scrub visits')
})
