import { getServerSideProps as podcastFeed } from '../../[username]/podcast.xml'
import { loadSite } from '../../../lib/site-pages'

/** The writer's podcast feed on their own domain: the same feed as bublr.life/<name>/podcast.xml. */
export default function SitePodcastFeed() {
  return null
}

export async function getServerSideProps(ctx) {
  const { site, result } = await loadSite(ctx, '/podcast.xml')
  if (result) return result
  return podcastFeed({ ...ctx, params: { username: site.username } })
}
