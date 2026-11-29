// Profile themes on every page of a writer, and dropping the CDN's old
// copies of a writer's pages when their look changes.
import { test, beforeEach } from 'node:test'
import assert from 'node:assert/strict'

import { installTestCerts, authHeader, call } from './helpers.mjs'
import { resetStore } from './mocks/firebase.mjs'
import { sanitizeFontFamily } from '../../src/lib/fonts.js'
import {
  PROFILE_THEMES,
  THEME_FONT_FAMILIES,
  getProfileTheme,
  themeBarColors,
  themeHeadingCss,
  themePageCss,
  themeScopeCss,
} from '../../src/lib/profile-themes.js'
import { profileLook } from '../../src/lib/owner-freshness.js'
import { toPublicUser } from '../../src/lib/public-user.js'
import { dropWriterPages, tagWriterResponse, writerCacheTag } from '../../src/lib/cdn-cache.js'
import { setProfileCacheHeaders } from '../../src/lib/profile-posts.js'

const refresh = (await import('../../src/pages/api/profile/refresh.js')).default

beforeEach(() => {
  installTestCerts()
  resetStore()
  delete process.env.VERCEL_TOKEN
  delete process.env.VERCEL_PROJECT_ID
})

// ---- themes

test('themes: the font sanitizer keeps the themes’ faces and still refuses anything else', () => {
  for (const family of THEME_FONT_FAMILIES) assert.equal(sanitizeFontFamily(family, 'Inter'), family)
  assert.equal(sanitizeFontFamily("Inter'; } body { x", 'Inter'), 'Inter')
  for (const theme of PROFILE_THEMES) {
    for (const font of [theme.headingFont, theme.bodyFont].filter(Boolean)) assert.ok(THEME_FONT_FAMILIES.includes(font), font)
  }
})

test('themes: Bublr’s own look sets nothing on the page', () => {
  const plain = getProfileTheme('default')
  assert.equal(themePageCss(plain), '')
  assert.equal(themeScopeCss(plain), '')
  assert.equal(themeHeadingCss(plain), '')
  assert.equal(themeBarColors(plain), null)
  assert.equal(getProfileTheme('no-such-theme').id, 'default')
})

test('themes: a theme with a dark palette has it ready in CSS (no switch after load)', () => {
  const paper = getProfileTheme('paper')
  const page = themePageCss(paper)
  assert.match(page, /html:root, html:root\[data-theme\] \{[^}]*--grey-1: #e7e7df/)
  assert.match(page, /html:root\[data-theme='dark'\] \{[^}]*--grey-1: #1e1e1e[^}]*color-scheme: dark/)
  assert.match(themeScopeCss(paper), /\[data-theme='dark'\] & \{[^}]*--grey-1: #1e1e1e/)
  assert.deepEqual(themeBarColors(paper), { light: '#e7e7df', dark: '#1e1e1e' })
})

test('themes: one-look themes keep their palette for dark-mode visitors too', () => {
  const gum = getProfileTheme('bubblegum')
  const page = themePageCss(gum)
  assert.match(page, /html:root\[data-theme\] \{[^}]*--grey-1: #fde7ef/)
  assert.doesNotMatch(page, /data-theme='dark'/)
  assert.deepEqual(themeBarColors(gum), { light: '#fde7ef', dark: '#fde7ef' })
  assert.match(themeHeadingCss(gum), /Bricolage Grotesque/)
  assert.match(themeHeadingCss(getProfileTheme('marigold')), /uppercase/)
})

// ---- the writer's own visit

test('owner check: a profile’s props look the same as the saved document they came from', () => {
  const saved = {
    id: 'u1',
    name: 'ada',
    displayName: 'Ada',
    about: 'Hello',
    photo: 'https://x/a.png',
    profileTheme: 'paper',
    profileLayout: { mode: 'tabs' },
    followers: ['b'],
  }
  assert.equal(profileLook(toPublicUser(saved)), profileLook(saved))
  assert.equal(profileLook(toPublicUser({ ...saved, profileTheme: 'nonsense', profileLayout: null })), profileLook({ ...saved, profileTheme: undefined, profileLayout: undefined }))
  assert.notEqual(profileLook(saved), profileLook({ ...saved, profileTheme: 'midnight' }))
  assert.notEqual(profileLook(saved), profileLook({ ...saved, profileLayout: { mode: 'sidebar' } }))
})

// ---- CDN cache

const fakeRes = () => {
  const headers = {}
  return { headers, setHeader: (k, v) => (headers[k.toLowerCase()] = v) }
}

test('cache: profile pages are tagged with their writer', () => {
  const res = fakeRes()
  setProfileCacheHeaders(res, { writerId: 'abc123' })
  assert.equal(res.headers['cache-control'], 'public, s-maxage=20, stale-while-revalidate=3600')
  assert.equal(res.headers['vercel-cache-tag'], 'writer-abc123')
  const untagged = fakeRes()
  setProfileCacheHeaders(untagged)
  assert.equal(untagged.headers['vercel-cache-tag'], undefined)
  assert.equal(writerCacheTag('a,b c/d'), 'writer-abcd')
  tagWriterResponse(untagged, '')
  assert.equal(untagged.headers['vercel-cache-tag'], undefined)
})

test('cache: dropping a writer’s pages deletes by tag, and falls back to marking them stale', async () => {
  const env = { VERCEL_TOKEN: 'tok', VERCEL_PROJECT_ID: 'prj', VERCEL_TEAM_ID: 'team' }
  const calls = []
  const answer = statuses => async (url, options) => {
    calls.push({ url, options })
    return { ok: statuses[calls.length - 1] < 300, status: statuses[calls.length - 1] }
  }

  let result = await dropWriterPages('u1', { env, fetchImpl: answer([200]) })
  assert.deepEqual(result, { ok: true, action: 'dangerously-delete-by-tags' })
  assert.equal(calls[0].url, 'https://api.vercel.com/v1/edge-cache/dangerously-delete-by-tags?projectIdOrName=prj&teamId=team')
  assert.equal(calls[0].options.method, 'POST')
  assert.equal(calls[0].options.headers.Authorization, 'Bearer tok')
  assert.deepEqual(JSON.parse(calls[0].options.body), { tags: ['writer-u1'] })

  calls.length = 0
  result = await dropWriterPages('u1', { env, fetchImpl: answer([403, 200]) })
  assert.deepEqual(result, { ok: true, action: 'invalidate-by-tags' })
  assert.match(calls[1].url, /\/v1\/edge-cache\/invalidate-by-tags\?projectIdOrName=prj/)

  result = await dropWriterPages('u1', { env, fetchImpl: async () => { throw new Error('offline') } })
  assert.deepEqual(result, { ok: false })

  calls.length = 0
  result = await dropWriterPages('u1', { env: {}, fetchImpl: answer([200]) })
  assert.equal(result.skipped, true)
  assert.equal(calls.length, 0)
})

test('cache: /api/profile/refresh needs a sign-in and only ever drops the caller’s own pages', async () => {
  const unsigned = await call(refresh, { method: 'POST', headers: {}, body: {} })
  assert.equal(unsigned.statusCode, 401)

  const wrongMethod = await call(refresh, { method: 'GET', headers: authHeader('alice'), body: {} })
  assert.equal(wrongMethod.statusCode, 405)

  process.env.VERCEL_TOKEN = 'tok'
  process.env.VERCEL_PROJECT_ID = 'prj'
  const seen = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (url, options) => {
    seen.push(JSON.parse(options.body).tags)
    return { ok: true, status: 200 }
  }
  try {
    const res = await call(refresh, { method: 'POST', headers: authHeader('alice'), body: { userId: 'bob' } })
    assert.equal(res.statusCode, 200)
    assert.deepEqual(res.body, { ok: true })
    assert.deepEqual(seen, [['writer-alice']])
  } finally {
    globalThis.fetch = realFetch
  }
})
