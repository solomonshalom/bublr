import { getUserByName } from '../../lib/db'
import { buildPodcastFeed } from '../../lib/podcast-feed'
import { trustedEpisodePosts, trustedShow } from '../../lib/podcast-trust'

/**
 * A writer's podcast feed (RSS 2.0 with Apple's podcast tags and the
 * Podcasting 2.0 namespace). Paste this address into Apple Podcasts Connect
 * or Spotify for Creators once, and every episode published on Bublr shows
 * up there by itself.
 */

const SITE_URL = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'

export default function PodcastFeed() {
  return null
}

function plain(res, status, message) {
  res.statusCode = status
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.end(message)
}

export async function getServerSideProps({ params, res }) {
  const username = String(params.username || '')
  try {
    let user
    try {
      user = await getUserByName(username)
    } catch (_) {
      plain(res, 404, 'No podcast here yet.')
      return { props: {} }
    }
    // Only what the writer saved through Bublr (lib/podcast-trust.js)
    const posts = trustedEpisodePosts(user, user.posts)
    if (!posts.length) {
      plain(res, 404, 'No podcast here yet.')
      return { props: {} }
    }
    const { podcast, email } = trustedShow(user)
    // Moved to another host: point every app there (the tag inside the feed says it too)
    if (podcast.newFeedUrl) {
      res.statusCode = 301
      res.setHeader('Location', podcast.newFeedUrl)
    }
    const xml = buildPodcastFeed({
      user: { name: user.name, displayName: user.displayName, about: user.about, photo: user.photo },
      podcast,
      posts,
      email,
      baseUrl: SITE_URL,
    })
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8')
    // Podcast apps poll often; a few minutes at the CDN is plenty fresh
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=3600')
    res.end(xml)
  } catch (error) {
    console.error('Podcast feed error:', error)
    plain(res, 500, 'Couldn’t build the feed. Try again in a minute.')
  }
  return { props: {} }
}
