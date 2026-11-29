import { getUserByName } from '../../lib/db'
import { liveSite } from '../../lib/custom-domains-server'
import { emptyFeedXml, escapeXml, loadFeedPosts, userFeedXml } from '../../lib/user-feed'

const SITE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'

// bublr.life/<name>/feed.xml. Posts link to the writer's custom domain when
// it's live (lib/user-feed.js); the feed itself stays here.
export async function getServerSideProps({ params, res }) {
  const { username } = params

  try {
    const user = await getUserByName(username)

    if (!user) {
      res.statusCode = 404
      res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
      res.write(emptyFeedXml('User Not Found', SITE_URL, 'The requested user was not found.'))
      res.end()
      return { props: {} }
    }

    const posts = await loadFeedPosts(user)
    const site = liveSite(user)
    const feed = userFeedXml(user, posts, {
      origin: site ? site.origin : null,
      feedUrl: `${SITE_URL}/${user.name}/feed.xml`,
    })

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
    res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=86400')
    res.write(feed)
    res.end()

    return { props: {} }
  } catch (error) {
    console.error('Error generating user RSS feed:', error)

    if (error.code === 'user/not-found') {
      res.statusCode = 404
    }

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
    res.write(emptyFeedXml(`${username} on Bublr`, `${SITE_URL}/${escapeXml(username)}`, `Posts by ${username}`))
    res.end()

    return { props: {} }
  }
}

export default function UserRssFeed() {
  return null
}
