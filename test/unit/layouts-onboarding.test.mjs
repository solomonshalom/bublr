// Profile layouts (tabs, sidebar, free-flow canvas), themes, the dashboard
// palette, onboarding's forgiving usernames, generated avatars and the
// smaller profile props.
import { test } from 'node:test'
import assert from 'node:assert/strict'

const layout = await import('../../src/lib/profile-layout.js')
const themes = await import('../../src/lib/profile-themes.js')
const palette = await import('../../src/lib/palette.js')
const username = await import('../../src/lib/username.js')
const avatar = await import('../../src/lib/avatar.js')
const posts = await import('../../src/lib/profile-posts.js')
const { withBlockSections, DEFAULT_SECTION_ORDER } = await import('../../src/lib/profile-sections.js')
const { toPublicUser } = await import('../../src/lib/public-user.js')
const { isReservedUsername } = await import('../../src/lib/reserved-usernames.js')

// ---------------------------------------------------------------- layout

test('layout: anything unknown falls back to the original one-page profile', () => {
  for (const raw of [undefined, null, 'tabs', 42, { mode: 'carousel' }]) {
    const out = layout.normalizeLayout(raw)
    assert.equal(out.mode, 'linear')
    assert.equal(out.sidebarTabs, false)
    assert.deepEqual(out.canvas.items, [])
  }
  assert.equal(layout.normalizeLayout({ mode: 'sidebar', sidebarTabs: true }).sidebarTabs, true)
  assert.equal(layout.normalizeLayout({ mode: 'sidebar', sidebarTabs: 'yes' }).sidebarTabs, false)
})

test('layout: canvas items are clamped, deduplicated and limited to real parts', () => {
  const { canvas } = layout.normalizeLayout({
    mode: 'freeflow',
    canvas: {
      items: [
        { id: 'intro', x: -9999, y: 99999, w: 5, z: 3, r: 90 },
        { id: 'intro', x: 10, y: 10, w: 300 },
        { id: 'writing', x: '120', y: '80', w: 'wide' },
        { id: '<script>', x: 1, y: 1, w: 300 },
        { id: 'constructor', x: 1, y: 1, w: 300 },
      ],
      height: 1e9,
      background: 'lava',
      phone: 'zoom',
    },
  })
  assert.deepEqual(canvas.items.map(i => i.id), ['intro', 'writing'])
  const intro = canvas.items[0]
  assert.equal(intro.x, -200)
  assert.equal(intro.y, layout.CANVAS_MAX_HEIGHT - 40)
  assert.equal(intro.w, 160)
  assert.equal(intro.r, 30)
  assert.equal(canvas.items[1].x, 120)
  assert.equal(canvas.items[1].w, 440)
  assert.equal(canvas.height, layout.CANVAS_MAX_HEIGHT)
  assert.equal(canvas.background, 'dots')
  assert.equal(canvas.phone, 'stack')
})

test('layout: a tabs card owns its sections, which then leave the canvas', () => {
  const { canvas } = layout.normalizeLayout({
    mode: 'freeflow',
    canvas: {
      groups: [
        { id: 'g1', kind: 'tabs', sections: ['writing', 'music', 'writing', 'intro', 'nope'] },
        { id: 'g2', kind: 'tabs', sections: ['music'] }, // music already in g1 → empty → dropped
        { id: 'g3', kind: 'carousel', sections: ['gallery'] },
      ],
      items: [
        { id: 'g1', x: 0, y: 0, w: 400 },
        { id: 'g2', x: 0, y: 0, w: 400 },
        { id: 'music', x: 0, y: 0, w: 400 },
        { id: 'gallery', x: 0, y: 0, w: 400 },
      ],
    },
  })
  assert.deepEqual(canvas.groups, [{ id: 'g1', kind: 'tabs', sections: ['writing', 'music'] }])
  assert.deepEqual(canvas.items.map(i => i.id), ['g1', 'gallery'])
})

test('layout: drawings keep only numbers, stay within the size budget', () => {
  const big = Array.from({ length: layout.MAX_STROKE_NUMBERS + 50 }, (_, i) => i)
  const { canvas } = layout.normalizeLayout({
    canvas: {
      strokes: [
        { id: 's1', points: [1, 2, 3, 4], color: '#E5484D', size: 99, front: true },
        { id: 's2', points: [1, 'x', 3, 4] },
        { id: 's3', points: [5] },
        { id: 's4', points: big, color: 'red;background:url(x)' },
      ],
    },
  })
  assert.equal(canvas.strokes.length, 2)
  assert.deepEqual(canvas.strokes[0], { id: 's1', points: [1, 2, 3, 4], color: '#e5484d', size: 40, front: true })
  assert.equal(canvas.strokes[1].points.length, layout.MAX_STROKE_NUMBERS)
  assert.equal(canvas.strokes[1].color, '#171717')
  assert.equal(canvas.strokes[1].front, false)
})

test('layout: notes need words, stickers need an emoji (no letters or markup)', () => {
  const { canvas } = layout.normalizeLayout({
    canvas: {
      notes: [
        { id: 'n1', text: 'hi!', kind: 'sticky', color: '#fff3a3' },
        { id: 'n2', text: '   ' },
        { id: 'n3', text: 'x'.repeat(5000), kind: 'banner' },
      ],
      stickers: [{ emoji: '🌸' }, { emoji: '<img>' }, { emoji: 'abc' }, { emoji: '⭐', size: 9999 }],
    },
  })
  assert.deepEqual(canvas.notes.map(n => n.id), ['n1', 'n3'])
  assert.equal(canvas.notes[1].text.length, 600)
  assert.equal(canvas.notes[1].kind, 'sticky')
  assert.deepEqual(canvas.stickers.map(s => s.emoji), ['🌸', '⭐'])
  assert.equal(canvas.stickers[1].size, 240)
})

test('layout: a fresh canvas lays the intro and sections out without overlap', () => {
  const items = layout.defaultCanvasItems(['writing', 'gallery', 'music'])
  assert.equal(items[0].id, 'intro')
  assert.deepEqual(items.map(i => i.id), ['intro', 'writing', 'gallery', 'music'])
  for (const item of items) assert.ok(item.x + item.w <= layout.CANVAS_WIDTH)
  // round-trips through normalisation unchanged
  assert.deepEqual(layout.normalizeLayout({ canvas: { items } }).canvas.items, items)
})

test('layout: phones read the canvas top to bottom, then left to right', () => {
  const order = layout.stackOrder([
    { id: 'b', x: 500, y: 40 },
    { id: 'a', x: 40, y: 50 },
    { id: 'c', x: 40, y: 400 },
  ])
  assert.deepEqual(order.map(e => e.id), ['a', 'b', 'c'])
})

test('layout: drawing helpers make smooth, small paths', () => {
  assert.equal(layout.strokePath([]), '')
  assert.match(layout.strokePath([1, 1]), /^M1 1l0\.01 0$/)
  assert.match(layout.strokePath([0, 0, 10, 10, 20, 0, 30, 10]), /^M0 0Q10 10 15 5Q20 0 25 5L30 10$/)
  const line = []
  for (let x = 0; x <= 100; x++) line.push(x, 2 * x + (x % 2 ? 0.1 : -0.1))
  const simple = layout.simplifyPoints(line, 1)
  assert.deepEqual(simple.slice(0, 2), [0, -0.1])
  assert.ok(simple.length <= 6, `a nearly straight line stays short (${simple.length / 2} points)`)
})

// ---------------------------------------------------------------- sections

test('sections: Podcast slots in after Music on older saved orders', () => {
  assert.deepEqual(withBlockSections(['skills', 'writing', 'music', 'guestbook']), ['skills', 'writing', 'gallery', 'music', 'podcast', 'shop', 'map', 'guestbook'])
  assert.equal(DEFAULT_SECTION_ORDER.indexOf('podcast'), DEFAULT_SECTION_ORDER.indexOf('music') + 1)
})

// ---------------------------------------------------------------- themes

test('themes: unknown themes are the default; palettes are complete', () => {
  assert.equal(themes.normalizeThemeId('lava'), 'default')
  assert.equal(themes.normalizeThemeId('marigold'), 'marigold')
  assert.equal(themes.themePalette(themes.getProfileTheme('default'), false), null)
  for (const theme of themes.PROFILE_THEMES.filter(t => t.id !== 'default')) {
    for (const p of [theme.light, theme.dark].filter(Boolean)) {
      for (const key of ['bg', 'surface', 'line', 'muted', 'text', 'heading', 'accent', 'onAccent']) assert.ok(p[key], `${theme.id}.${key}`)
    }
    const vars = themes.paletteVars(themes.themePalette(theme, false))
    assert.match(vars, /--grey-1: /)
    assert.match(vars, /--pf-fg: /)
  }
  // Paper follows dark mode; Marigold keeps its one look
  assert.equal(themes.themePalette(themes.getProfileTheme('paper'), true).bg, '#1e1e1e')
  assert.equal(themes.themePalette(themes.getProfileTheme('marigold'), true).bg, '#f6bb50')
})

test('themes: only the fonts a theme needs are requested', () => {
  assert.equal(themes.themeFontHref(themes.getProfileTheme('default')), null)
  const href = themes.themeFontHref(themes.getProfileTheme('oxblood'))
  assert.match(href, /family=Barlow%20Condensed/)
  assert.match(href, /family=Source%20Serif%204/)
})

test('dashboard palette: only on app pages, never on writers’ profiles', () => {
  assert.equal(palette.paletteApplies('/dashboard'), true)
  assert.equal(palette.paletteApplies('/dashboard/settings/layout'), true)
  assert.equal(palette.paletteApplies('/onboarding'), true)
  assert.equal(palette.paletteApplies('/grace'), false)
  assert.equal(palette.paletteApplies('/dashboards'), false)
  assert.match(palette.PALETTE_BOOT_SCRIPT, /dashboard\|onboarding/)
})

// ---------------------------------------------------------------- onboarding

test('username: whatever people type becomes a valid address', () => {
  assert.equal(username.toUsername('@Grace Smith'), 'grace-smith')
  assert.equal(username.toUsername('  José_Álvarez!! '), 'jose-alvarez')
  assert.equal(username.toUsername('--a..b--'), 'a-b')
  assert.equal(username.toUsername('x'.repeat(80)).length, 30)
  assert.equal(username.toUsername('🌸🌸'), '')
})

test('username: problems are explained in plain words', () => {
  assert.match(username.usernameProblem(''), /Type a name/)
  assert.match(username.usernameProblem('a'), /at least 2/)
  assert.match(username.usernameProblem('dashboard'), /belongs to Bublr/)
  assert.match(username.usernameProblem('onboarding'), /belongs to Bublr/)
  assert.equal(username.usernameProblem('grace'), null)
  const alts = username.usernameAlternatives('Grace!')
  assert.ok(alts.length >= 4)
  assert.ok(alts.every(a => /^[a-z0-9-]+$/.test(a) && a.startsWith('grace')))
})

test('onboarding is a reserved username', () => {
  assert.ok(isReservedUsername('onboarding'))
})

test('avatars: dylan faces on Bublr’s palette, stable per seed', () => {
  const url = avatar.avatarUrl('grace')
  assert.match(url, /^https:\/\/api\.dicebear\.com\/9\.x\/dylan\/svg\?/)
  assert.match(url, /seed=grace/)
  assert.match(url, /backgroundColor=e9e1ff/)
  assert.equal(avatar.avatarUrl('grace'), url)
  const choices = avatar.avatarChoices('Grace Hopper', 7)
  assert.equal(choices.length, 7)
  assert.equal(new Set(choices).size, 7)
  assert.notDeepEqual(avatar.avatarChoices('Grace Hopper', 7, 1), choices)
  assert.ok(avatar.isGeneratedAvatar(url))
  assert.ok(!avatar.isGeneratedAvatar('https://example.com/me.png'))
})

// ---------------------------------------------------------------- props

test('profile posts: only a title and a short preview reach the page', () => {
  const [post] = posts.toProfilePosts([
    {
      id: 'p1',
      slug: 'hello',
      title: '<p>Hello <b>there</b></p>',
      excerpt: '',
      content: `<p>${'word '.repeat(100)}</p><img src="x.png">`,
      lastEdited: 5,
      likedBy: ['a'],
      shareToken: 'secret',
    },
  ])
  assert.equal(post.title, 'Hello there')
  assert.ok(post.preview.endsWith('...'))
  assert.ok(post.preview.length <= 153)
  assert.ok(!('content' in post))
  assert.ok(!('shareToken' in post))
  assert.equal(post.slug, 'hello')
})

test('profile cache: public pages get a short CDN lifetime', () => {
  const headers = {}
  posts.setProfileCacheHeaders({ setHeader: (k, v) => (headers[k] = v) })
  assert.match(headers['Cache-Control'], /^public, s-maxage=\d+, stale-while-revalidate=\d+$/)
})

test('public user: layout and theme are cleaned, onboarding answers stay private', () => {
  const out = toPublicUser({
    name: 'grace',
    profileLayout: { mode: 'freeflow', canvas: { items: [{ id: 'nope' }] } },
    profileTheme: '<evil>',
    onboarding: { goals: ['shop'] },
  })
  assert.equal(out.profileLayout.mode, 'freeflow')
  assert.deepEqual(out.profileLayout.canvas.items, [])
  assert.equal(out.profileTheme, 'default')
  assert.ok(!('onboarding' in out))
})

test('layout: a drawn circle stays a circle after simplifying', () => {
  const circle = []
  for (let i = 0; i <= 40; i++) {
    const a = (i / 40) * Math.PI * 2
    circle.push(Math.round((100 + 50 * Math.cos(a)) * 10) / 10, Math.round((100 + 50 * Math.sin(a)) * 10) / 10)
  }
  const simple = layout.simplifyPoints(circle, 1.2)
  assert.ok(simple.length >= 16, `kept ${simple.length / 2} points`)
  const xs = simple.filter((_, i) => i % 2 === 0)
  assert.ok(Math.max(...xs) - Math.min(...xs) > 90, 'still about 100 wide')
})

test('images: Cloudinary uploads are fetched small and in a modern format', async () => {
  const { sizedImage } = await import('../../src/lib/image-url.js')
  const raw = 'https://res.cloudinary.com/demo/image/upload/v1712/bublr/photo.png'
  assert.equal(sizedImage(raw, 640), 'https://res.cloudinary.com/demo/image/upload/f_auto,q_auto,c_limit,w_640/v1712/bublr/photo.png')
  const noVersion = 'https://res.cloudinary.com/demo/image/upload/bublr/photo.png'
  assert.match(sizedImage(noVersion, 100), /\/upload\/f_auto,q_auto,c_limit,w_100\/bublr\/photo\.png$/)
  // already transformed, videos, other hosts and junk stay as they are
  const done = 'https://res.cloudinary.com/demo/image/upload/w_300,c_fill/v1/x.jpg'
  assert.equal(sizedImage(done, 640), done)
  const video = 'https://res.cloudinary.com/demo/video/upload/v1/clip.mp4'
  assert.equal(sizedImage(video, 640), video)
  assert.equal(sizedImage('https://i.ibb.co/x.png', 640), 'https://i.ibb.co/x.png')
  assert.equal(sizedImage(undefined, 640), undefined)
})

test('avatars: an email used as a seed never reaches DiceBear', () => {
  const url = avatar.avatarUrl('reader@example.com')
  assert.ok(!url.includes('example.com'), url)
  assert.ok(!url.includes('%40'), url)
  assert.equal(avatar.avatarUrl('Reader@Example.com'), url, 'same person, same face')
  assert.notEqual(avatar.avatarUrl('someone@example.com'), url)
})
