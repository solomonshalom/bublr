import { test } from 'node:test'
import assert from 'node:assert/strict'

import { browserImage } from '../../src/lib/image-url.js'
import { sanitizePostHtml } from '../../src/lib/sanitize-post.js'

const base = 'https://res.cloudinary.com/demo/image/upload/v1712/bublr/photo'

test('browserImage asks Cloudinary for a JPEG of formats only Safari shows', () => {
  for (const ext of ['heic', 'HEIC', 'heif', 'tif', 'tiff']) assert.equal(browserImage(`${base}.${ext}`), `${base}.jpg`)
})

test('browserImage leaves everything else alone', () => {
  const same = [
    `${base}.png`,
    `${base}.gif`,
    `${base}.heic.png`,
    'https://example.com/photo.heic',
    'https://res.cloudinary.com/demo/video/upload/v1/bublr/clip.mov',
    'https://res.cloudinary.com/demo/raw/upload/v1/bublr/photo.heic',
    '',
    null,
    undefined,
  ]
  for (const url of same) assert.equal(browserImage(url), url)
})

test('posts already holding a HEIC photo show it as a JPEG, callouts included', () => {
  assert.match(sanitizePostHtml(`<p>Hi</p><img src="${base}.heic" alt="Sea">`), /<img src="[^"]+\/photo\.jpg" alt="Sea" \/>/)
  const inner = `&lt;img src=&quot;${base}.heic&quot;&gt;`
  const callout = sanitizePostHtml(`<span data-type="callout" data-title="t" data-content="${inner}"></span>`)
  assert.match(callout, /photo\.jpg/)
  assert.doesNotMatch(callout, /\.heic/)
  assert.match(sanitizePostHtml('<img src="https://example.com/a.heic">'), /a\.heic/)
  assert.equal(sanitizePostHtml('<img alt="no source">'), '<img alt="no source" />')
})

test('uploadToCloudinary returns an address every browser can show', async t => {
  const { uploadToCloudinary } = await import('../../src/lib/utils.js')
  const sent = []
  t.mock.method(globalThis, 'fetch', async url => {
    sent.push(String(url))
    if (String(url).includes('/api/cloudinary-sign')) {
      return Response.json({ signature: 's', timestamp: 1, apiKey: 'k', cloudName: 'demo', folder: 'bublr' })
    }
    return Response.json({ secure_url: `${base}.heic`, format: 'heic' })
  })
  assert.equal(await uploadToCloudinary(new Blob(['x'], { type: 'image/heic' })), `${base}.jpg`)
  assert.equal(sent.length, 2)
})
