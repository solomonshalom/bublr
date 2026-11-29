import { getUserByID } from '../../../lib/db'
import { loadFeedPosts, userFeedXml } from '../../../lib/user-feed'
import { loadSite } from '../../../lib/site-pages'

/** The writer's RSS feed on their own domain (also answers /rss.xml, /atom.xml and /index.xml). */
export default function SiteFeed() {
  return null
}

export async function getServerSideProps(ctx) {
  const { site, result } = await loadSite(ctx, '/feed.xml')
  if (result) return result
  const user = await getUserByID(site.uid)
  const origin = `https://${site.domain}`
  const posts = await loadFeedPosts(user)
  ctx.res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
  ctx.res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400')
  ctx.res.end(userFeedXml(user, posts, { origin, feedUrl: `${origin}/feed.xml` }))
  return { props: {} }
}
