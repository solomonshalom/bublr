import { getUserByID } from '../../../lib/db'
import { loadSite, siteSitemapXml } from '../../../lib/site-pages'

/** sitemap.xml for a writer's domain: their home, posts and shop. */
export default function SiteSitemap() {
  return null
}

export async function getServerSideProps(ctx) {
  const { site, result } = await loadSite(ctx, '/sitemap.xml')
  if (result) return result
  const user = await getUserByID(site.uid)
  ctx.res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  ctx.res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  ctx.res.end(siteSitemapXml(`https://${site.domain}`, { ...user, id: site.uid }))
  return { props: {} }
}
