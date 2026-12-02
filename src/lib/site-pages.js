import { APP_ROUTES, MAIN_ORIGIN, isAppHost, mainSitePath, normalizeHost } from './custom-domains'
import { resolveHost } from './custom-domains-server'
import { listedPosts, listedProducts, urlsetXml, writerEntries } from './sitemap'

/**
 * Shared by the pages in src/pages/_sites/[site], which serve writers' own
 * domains (next.config.js rewrites every non-Bublr host there).
 */

/** The writer's domain this request is for. */
export function siteHost({ params, req }) {
  const header = normalizeHost(req?.headers?.host)
  return isAppHost(header) ? normalizeHost(params?.site) : header
}

export function redirectTo(destination, statusCode = 307) {
  // Never a protocol-relative "//elsewhere" (or "/\elsewhere", which browsers read the same way)
  const text = String(destination)
  const safe = /^[/\\]/.test(text) ? `/${text.replace(/^[/\\]+/, '')}` : text
  return { redirect: { destination: safe, statusCode } }
}

function cache(res, value) {
  if (res && typeof res.setHeader === 'function') res.setHeader('Cache-Control', value)
}

/**
 * Work out whose domain this is. Returns { site } when the domain is live,
 * otherwise { result } to return from getServerSideProps as is:
 *   - www twin -> the primary domain
 *   - subscription ended -> the same page on bublr.life
 *   - DNS or HTTPS still being set up -> an "almost ready" notice
 *   - a host no writer has -> bublr.life (aliases of the app keep working)
 * `path` is the path the visitor asked for on the domain.
 */
export async function loadSite(ctx, path = '/') {
  const { req, res } = ctx
  const host = siteHost(ctx)
  if (!host) return { result: redirectTo(MAIN_ORIGIN) }

  // /_sites/<domain>/… opened on bublr.life itself isn't a page (and must not
  // become a redirect to whatever host is in the URL)
  if (isAppHost(req?.headers?.host) && process.env.NODE_ENV === 'production') {
    return { result: { notFound: true } }
  }

  const site = await resolveHost(host)
  switch (site.state) {
    case 'live':
      return { site }
    case 'twin':
      cache(res, 'public, s-maxage=300, stale-while-revalidate=600')
      return { result: redirectTo(`https://${site.domain}${path}`, 308) }
    case 'paused':
      cache(res, 'public, s-maxage=60, stale-while-revalidate=300')
      return { result: redirectTo(`${MAIN_ORIGIN}${mainSitePath(site.username, path)}`) }
    case 'pending':
      cache(res, 'no-store')
      if (res) {
        res.statusCode = 503
        res.setHeader('Retry-After', '120')
      }
      return { result: { props: { onCustomDomain: true, notice: { kind: 'pending', domain: host } } } }
    default:
      cache(res, 'public, s-maxage=300, stale-while-revalidate=600')
      return { result: redirectTo(`${MAIN_ORIGIN}${path === '/' ? '' : path}`) }
  }
}

/** A 404 in the writer's name, on their domain. */
export function notFoundOnSite(ctx, site) {
  if (ctx.res) {
    ctx.res.statusCode = 404
    cache(ctx.res, 'public, s-maxage=60, stale-while-revalidate=600')
  }
  return {
    props: {
      onCustomDomain: true,
      notice: {
        kind: 'not-found',
        domain: site.domain,
        name: site.user?.displayName || site.username || '',
        photo: site.user?.photo || '',
      },
    },
  }
}

/**
 * Point a page's bublr.life URLs at the writer's domain:
 * "https://bublr.life/<name>/a-post" -> "https://<domain>/a-post",
 * "https://bublr.life/<name>" -> "https://<domain>", "/<name>/a-post" -> "/a-post".
 * Post HTML (`content`) is left alone.
 */
export function rebaseUrls(value, { username, origin, skipKeys = ['content'] }) {
  const prefixes = [`${MAIN_ORIGIN}/${username}`, `https://www.bublr.life/${username}`]
  const relative = `/${username}`
  const mapString = text => {
    for (const prefix of prefixes) {
      if (text === prefix) return origin
      if (text.startsWith(`${prefix}/`) || text.startsWith(`${prefix}?`) || text.startsWith(`${prefix}#`)) {
        const rest = text.slice(prefix.length)
        return `${origin}${rest.startsWith('/') ? rest : `/${rest}`}`
      }
    }
    if (text === relative) return '/'
    if (text.startsWith(`${relative}/`)) return text.slice(relative.length)
    return text
  }
  const walk = (node, key) => {
    if (typeof node === 'string') return skipKeys.includes(key) ? node : mapString(node)
    if (Array.isArray(node)) return node.map(item => walk(item, key))
    if (node && typeof node === 'object') {
      const out = {}
      for (const [k, v] of Object.entries(node)) out[k] = walk(v, k)
      return out
    }
    return node
  }
  return walk(value, '')
}

/** "A post - Grace | Bublr" -> "A post - Grace": a writer's domain is theirs. */
export function withoutBublrSuffix(title) {
  return String(title || '').replace(/\s*\|\s*Bublr\s*$/, '')
}

/**
 * sitemap.xml for a writer's domain: their home, published posts and shop.
 * `user.posts` are loaded posts (drafts included, as getUserByID gives them),
 * so a slug goes to the same post the post page would find.
 */
export function siteSitemapXml(origin, user, { now = Date.now() } = {}) {
  const loaded = (Array.isArray(user?.posts) ? user.posts : []).filter(p => p && typeof p === 'object')
  const username = user?.name
  // Slugs that redirect on the domain: their bublr.life address (the home page) and Bublr's own pages
  const skipSlug = slug => slug === username || slug === `@${username}` || APP_ROUTES.includes(slug)
  const posts = listedPosts(loaded.map(p => p.id), loaded, { skipSlug })
  return urlsetXml(writerEntries({ home: `${origin}/`, base: origin }, user, posts, listedProducts(user), now))
}
