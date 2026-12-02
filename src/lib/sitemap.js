import { firestore } from './firebase'
import { getWritersWithPublishedPosts } from './db'
import { isSuspended, isTakenDown } from './admin/marks'
import { liveSite } from './custom-domains-server'
import { MAIN_ORIGIN, normalizeHost } from './custom-domains'
import { hasVerifiedShopAccess, trustedProducts } from './shop-trust'
import { COMPARE_UPDATED, PLATFORMS } from './comparisons'
import { LEGAL_UPDATED } from './legal'
import { toMillis } from './timestamps'

/**
 * sitemap.xml for bublr.life (src/pages/sitemap.xml.js) and for writers' own
 * domains (siteSitemapXml in site-pages.js). Server only.
 *
 * A sitemap should list only URLs that answer 200 and are their own canonical
 * URL, so it leaves out: drafts, takedowns, suspended writers, and writers
 * whose home is on their own domain (that domain's sitemap lists them).
 */

// The sitemap protocol's limits: 50,000 URLs per file, 2,048 characters per URL
export const MAX_URLS = 50000
const MAX_URL_LENGTH = 2048
// lastmod outside these is a bad clock or bad data, so it's left out
const EARLIEST_LASTMOD = Date.UTC(2000, 0, 1)
const DAY = 24 * 60 * 60 * 1000

// Bublr's own hosts. The sitemap names the host it was asked on: bublr.life
// redirects to www.bublr.life (or the other way round, as Vercel is set up),
// and URLs that redirect, or sit on another host than the sitemap, don't count.
const SITEMAP_HOSTS = ['bublr.life', 'www.bublr.life']

export function sitemapOrigin(hostHeader) {
  const host = normalizeHost(hostHeader)
  return SITEMAP_HOSTS.includes(host) ? `https://${host}` : MAIN_ORIGIN
}

/* ------------------------------------------------------------------ text */

// Characters XML 1.0 can't hold at all (one in a title used to make the whole file unreadable)
// eslint-disable-next-line no-control-regex
const NOT_XML = /[^\u0009\u000A\u000D -퟿-�\u{10000}-\u{10FFFF}]/gu

export function xmlText(value) {
  return String(value ?? '')
    .replace(NOT_XML, '')
    .replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' })[c])
}

/** W3C datetime for <lastmod> ("2026-11-30T12:40:19Z"), or null when there's no believable date. */
export function w3cDate(value, now = Date.now()) {
  const ms = typeof value === 'number' ? value : toMillis(value)
  if (!Number.isFinite(ms) || ms < EARLIEST_LASTMOD || ms > now + DAY) return null
  return new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z')
}

/** A date-only "YYYY-MM-DD" for hand-kept dates ("29 November 2026" or "2026-11-25"). */
function w3cDay(text) {
  const raw = String(text || '').trim()
  const ms = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? Date.parse(`${raw}T00:00:00Z`) : Date.parse(`${raw} UTC`)
  return Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' }

// Attribute values in post HTML are entity-encoded ("?w=1&amp;q=75")
function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,6});/gi, (match, code) => {
    if (code[0] === '#') {
      const n = code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : match
    }
    return ENTITIES[code.toLowerCase()] ?? match
  })
}

/**
 * An absolute http(s) URL, percent-encoded the way the protocol wants it, or
 * null (data: and blob: images, javascript:, junk, anything too long).
 * Relative URLs are resolved against `base`.
 */
export function absoluteHttpUrl(raw, base) {
  if (typeof raw !== 'string') return null
  const text = decodeEntities(raw).trim()
  if (!text || text.length > MAX_URL_LENGTH) return null
  let url
  try {
    url = new URL(text, base)
  } catch (_) {
    return null
  }
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) return null
  url.hash = ''
  return url.href.length <= MAX_URL_LENGTH ? url.href : null
}

/** The first usable image in post HTML. Reads tag by tag, so odd HTML can't make it slow. */
export function firstImage(html, base) {
  if (typeof html !== 'string' || !html) return null
  const tags = /<img\b/gi
  let match
  for (let seen = 0; seen < 20 && (match = tags.exec(html)); seen++) {
    const end = html.indexOf('>', match.index)
    if (end === -1) break
    const tag = html.slice(match.index, Math.min(end, match.index + 4096))
    const src = /\ssrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag)
    const url = src ? absoluteHttpUrl(src[1] ?? src[2] ?? src[3], base) : null
    if (url) return url
    tags.lastIndex = end + 1
  }
  return null
}

// The generated faces (lib/avatar.js) aren't pictures of anyone
const isGeneratedAvatar = url => /^https:\/\/api\.dicebear\.com\//i.test(url)

const segment = value => encodeURIComponent(String(value))

/* ----------------------------------------------------------- what counts */

/**
 * The writer's posts that have a page, in their order: listed in `ids`
 * (their `posts`), published, not taken down, with a slug. A slug belongs to
 * the first post that has it, as on the post page (which finds posts by slug).
 * `skipSlug(slug)` drops slugs that redirect somewhere else.
 */
export function listedPosts(ids, posts, { skipSlug } = {}) {
  const byId = new Map((Array.isArray(posts) ? posts : []).filter(p => p && typeof p.id === 'string').map(p => [p.id, p]))
  const taken = new Set()
  const out = []
  for (const id of Array.isArray(ids) ? ids : []) {
    const post = byId.get(id)
    if (!post) continue
    const slug = typeof post.slug === 'string' ? post.slug : ''
    if (!slug.trim() || taken.has(slug)) continue
    taken.add(slug)
    if (post.published !== true || isTakenDown(post, id) || (skipSlug && skipSlug(slug))) continue
    out.push(post)
  }
  return out
}

/** Products with a page: the writer's shop is open, and the catalogue is the one the server signed. */
export function listedProducts(user) {
  if (!hasVerifiedShopAccess(user)) return []
  return trustedProducts(user).filter(p => p && typeof p.id === 'string' && p.id && p.active !== false)
}

/* ---------------------------------------------------------------- entries */

/**
 * A writer's URLs: home, posts (newest first), products. `base` is what post
 * and product paths go under; `home` is the home page's own URL.
 */
export function writerEntries({ home, base }, user, posts, products, now = Date.now()) {
  const postEntries = posts
    .map(post => {
      const loc = `${base}/${segment(post.slug)}`
      const image = firstImage(post.content, loc)
      return { loc, at: toMillis(post.lastEdited) || 0, lastmod: w3cDate(post.lastEdited, now), images: image ? [image] : [] }
    })
    .sort((a, b) => b.at - a.at)

  const photo = absoluteHttpUrl(user?.photo, home)
  const homeEntry = {
    loc: home,
    // A home changes when a post does; there's no date for edits to the rest of it
    lastmod: postEntries.map(entry => entry.lastmod).find(Boolean) || null,
    images: photo && !isGeneratedAvatar(photo) ? [photo] : [],
  }

  const productEntries = products.map(product => {
    const loc = `${base}/shop/${segment(product.id)}`
    const image = absoluteHttpUrl(Array.isArray(product.images) ? product.images[0] : null, loc)
    return { loc, lastmod: null, images: image ? [image] : [] }
  })

  return [homeEntry, ...postEntries, ...productEntries]
}

/** Bublr's own pages that are worth finding (not sign-up, the dashboard or onboarding). */
export function staticEntries(origin, { newestPost = null } = {}) {
  const compared = w3cDay(COMPARE_UPDATED)
  const legal = w3cDay(LEGAL_UPDATED)
  return [
    { loc: `${origin}/` },
    // Explore lists the newest posts, so it changes when they do
    { loc: `${origin}/explore`, lastmod: newestPost },
    { loc: `${origin}/compare`, lastmod: compared },
    ...PLATFORMS.map(p => ({ loc: `${origin}/compare/${segment(p.slug)}`, lastmod: compared })),
    { loc: `${origin}/about` },
    { loc: `${origin}/docs` },
    { loc: `${origin}/docs/newsletter` },
    { loc: `${origin}/changelog` },
    { loc: `${origin}/comeback` },
    { loc: `${origin}/terms`, lastmod: legal },
    { loc: `${origin}/privacy`, lastmod: legal },
  ]
}

/** The <urlset>. Entries are { loc, lastmod?, images? }; duplicates and overlong URLs are dropped. */
export function urlsetXml(entries) {
  const seen = new Set()
  const blocks = []
  for (const entry of entries) {
    const loc = entry?.loc
    if (typeof loc !== 'string' || !loc || loc.length > MAX_URL_LENGTH || seen.has(loc)) continue
    seen.add(loc)
    if (blocks.length === MAX_URLS) {
      console.warn(`sitemap: more than ${MAX_URLS} URLs; the rest are left out (time for a sitemap index)`)
      break
    }
    const lines = ['  <url>', `    <loc>${xmlText(loc)}</loc>`]
    if (entry.lastmod) lines.push(`    <lastmod>${xmlText(entry.lastmod)}</lastmod>`)
    for (const image of entry.images || []) {
      lines.push(`    <image:image><image:loc>${xmlText(image)}</image:loc></image:image>`)
    }
    lines.push('  </url>')
    blocks.push(lines.join('\n'))
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...blocks,
    '</urlset>',
    '',
  ].join('\n')
}

/* ------------------------------------------------------------- bublr.life */

/**
 * bublr.life's sitemap from loaded writers ([{ user, posts }], see
 * loadSitemapWriters): Bublr's pages, then each writer's home, posts and shop.
 */
export function mainSitemapXml(origin, writers, { now = Date.now() } = {}) {
  const groups = []
  for (const { user, posts } of Array.isArray(writers) ? writers : []) {
    if (!user?.id || typeof user.name !== 'string' || !user.name.trim()) continue
    // Their profile is a 404; or it lives on their own domain, whose sitemap lists it
    if (isSuspended(user, user.id) || liveSite(user)) continue
    const pages = listedPosts(user.posts, posts)
    const products = listedProducts(user)
    if (pages.length === 0 && products.length === 0) continue
    const base = `${origin}/${segment(user.name)}`
    const entries = writerEntries({ home: base, base }, user, pages, products, now)
    const newest = pages.reduce((max, p) => Math.max(max, toMillis(p.lastEdited) || 0), 0)
    groups.push({ newest, name: user.name, entries })
  }
  // Most recently active writers first, so they're kept if the file ever fills up
  groups.sort((a, b) => b.newest - a.newest || a.name.localeCompare(b.name))

  // The newest believable post date anywhere (a home's lastmod is its newest one); ISO strings sort by time
  const newestPost = groups.map(group => group.entries[0].lastmod).filter(Boolean).sort().pop() || null
  return urlsetXml([...staticEntries(origin, { newestPost }), ...groups.flatMap(group => group.entries)])
}

/**
 * Everyone who might have pages: writers with published posts, plus writers
 * on the shop plan (a shop is a page even without posts).
 */
export async function loadSitemapWriters() {
  const [withPosts, shops] = await Promise.all([getWritersWithPublishedPosts(), writersWithShops()])
  const known = new Set(withPosts.map(writer => writer.user.id))
  return [...withPosts, ...shops.filter(user => !known.has(user.id)).map(user => ({ user, posts: [] }))]
}

async function writersWithShops() {
  try {
    const snapshot = await firestore.collection('users').where('hasShopAccess', '==', true).get()
    return snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id }))
  } catch (error) {
    // Only product pages depend on this; the rest of the sitemap can go out without them
    console.error('sitemap: could not list writers with a shop', error)
    return []
  }
}
