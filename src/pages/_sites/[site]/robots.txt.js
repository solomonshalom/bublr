import { isAppHost } from '../../../lib/custom-domains'
import { resolveHost } from '../../../lib/custom-domains-server'
import { siteHost } from '../../../lib/site-pages'

/** robots.txt for a writer's domain: everything open, with their sitemap. */
export default function SiteRobots() {
  return null
}

export async function getServerSideProps(ctx) {
  const host = siteHost(ctx)
  // Only on a writer's own domain (not /_sites/… opened on bublr.life)
  const site = host && !isAppHost(ctx.req?.headers?.host) ? await resolveHost(host) : { state: 'unknown' }
  const body =
    site.state === 'live'
      ? `User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: https://${site.domain}/sitemap.xml\n`
      : 'User-agent: *\nDisallow: /\n'
  ctx.res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  ctx.res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  ctx.res.end(body)
  return { props: {} }
}
