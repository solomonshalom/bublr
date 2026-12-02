import { getUserByID } from '../../../lib/db'
import { isSuspended } from '../../../lib/admin/marks'
import { loadSite, siteSitemapXml } from '../../../lib/site-pages'

/** sitemap.xml for a writer's domain: their home, posts and shop. */
export default function SiteSitemap() {
  return null
}

function sendText(res, status, body, cacheControl) {
  res.statusCode = status
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', cacheControl)
  res.end(body)
}

export async function getServerSideProps(ctx) {
  const { site, result } = await loadSite(ctx, '/sitemap.xml')
  if (result) return result

  let user
  try {
    user = await getUserByID(site.uid)
  } catch (error) {
    console.error('Custom-domain sitemap failed for', site.domain, error)
    ctx.res.setHeader('Retry-After', '300')
    sendText(ctx.res, 503, 'The sitemap is unavailable right now. Please try again in a few minutes.\n', 'no-store')
    return { props: {} }
  }
  // Suspended from the admin console: the home page is a 404, so is this
  if (isSuspended(user, site.uid)) {
    sendText(ctx.res, 404, 'Not found\n', 'public, s-maxage=60, stale-while-revalidate=600')
    return { props: {} }
  }

  ctx.res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  ctx.res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  ctx.res.end(siteSitemapXml(`https://${site.domain}`, { ...user, id: site.uid }))
  return { props: {} }
}
