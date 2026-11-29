import { firestore } from './firebase'
import { extractFirstImage, generateMetaDescription, cleanTitle } from './seo-utils'
import { toMillis } from './timestamps'

/**
 * A writer's RSS feed, served at bublr.life/<name>/feed.xml and, when they
 * have a live custom domain, at https://<domain>/feed.xml. Item links point
 * at the domain when there is one; item GUIDs stay on bublr.life so feed
 * readers never see a post twice when a domain comes or goes.
 */

const MAIN_URL = (process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life').replace(/\/+$/, '')

export function escapeXml(str) {
  if (!str) return ''
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function stripHtml(html) {
  if (!html) return ''
  return html
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** The writer's published posts with their content, newest first. */
export async function loadFeedPosts(user) {
  const published = []
  for (const post of user.posts || []) {
    // user.posts is IDs (raw document) or loaded posts (getUserByName/getUserByID)
    const id = typeof post === 'string' ? post : post?.id
    if (!id || (typeof post === 'object' && !post.published)) continue
    try {
      const doc = await firestore.collection('posts').doc(id).get()
      if (!doc.exists) continue
      const data = doc.data()
      if (!data.published) continue
      published.push({
        id,
        slug: data.slug || post.slug,
        title: data.title,
        content: data.content,
        excerpt: data.excerpt,
        lastEdited: toMillis(data.lastEdited) || Date.now(),
      })
    } catch (err) {
      console.error(`Error fetching post ${id}:`, err)
    }
  }
  return published.sort((a, b) => b.lastEdited - a.lastEdited)
}

/**
 * RSS 2.0 for a writer. `origin` is their live domain ("https://example.com")
 * or null for bublr.life/<name>; `feedUrl` is where this copy is served.
 */
export function userFeedXml(user, posts, { origin = null, feedUrl = null } = {}) {
  const displayName = user.displayName || user.name
  const mainHome = `${MAIN_URL}/${user.name}`
  const home = origin || mainHome
  const selfUrl = feedUrl || `${home}/feed.xml`
  const pubDate = new Date().toUTCString()
  const lastBuildDate = posts.length > 0 ? new Date(Math.max(...posts.map(p => p.lastEdited))).toUTCString() : pubDate

  const description = user.about
    ? stripHtml(user.about).slice(0, 200)
    : origin
      ? `Posts by ${displayName}.`
      : `Posts by ${displayName} on Bublr - a minimal writing community.`

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"
     xmlns:atom="http://www.w3.org/2005/Atom"
     xmlns:dc="http://purl.org/dc/elements/1.1/"
     xmlns:content="http://purl.org/rss/1.0/modules/content/"
     xmlns:media="http://search.yahoo.com/mrss/">
  <channel>
    <title>${escapeXml(origin ? displayName : `${displayName} on Bublr`)}</title>
    <link>${escapeXml(home)}</link>
    <description>${escapeXml(description)}</description>
    <language>en-us</language>
    <copyright>Copyright ${new Date().getFullYear()} ${escapeXml(displayName)}</copyright>
    <pubDate>${pubDate}</pubDate>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
    <generator>Bublr RSS Generator</generator>
    <docs>https://www.rssboard.org/rss-specification</docs>
    <ttl>60</ttl>
    <managingEditor>${escapeXml(displayName)}</managingEditor>
    <webMaster>support@bublr.life (Bublr Support)</webMaster>
    ${user.photo ? `<image>
      <url>${escapeXml(user.photo)}</url>
      <title>${escapeXml(displayName)}</title>
      <link>${escapeXml(home)}</link>
      <width>144</width>
      <height>144</height>
    </image>` : ''}
    <atom:link href="${escapeXml(selfUrl)}" rel="self" type="application/rss+xml"/>
    <atom:link href="${escapeXml(home)}" rel="alternate" type="text/html"/>
${posts.map(post => {
  const postUrl = `${home}/${post.slug}`
  const guid = `${mainHome}/${post.slug}`
  const pubDateStr = new Date(post.lastEdited).toUTCString()
  const summary = generateMetaDescription(post.excerpt, post.content, 300)
  const plainSummary = stripHtml(summary)
  const title = cleanTitle(post.title) || 'Untitled'
  const image = extractFirstImage(post.content) || user.photo

  return `    <item>
      <title>${escapeXml(title)}</title>
      <link>${escapeXml(postUrl)}</link>
      <guid isPermaLink="true">${escapeXml(guid)}</guid>
      <pubDate>${pubDateStr}</pubDate>
      <dc:creator>${escapeXml(displayName)}</dc:creator>
      <description><![CDATA[${plainSummary}]]></description>
      <content:encoded><![CDATA[${post.content || ''}]]></content:encoded>
      <category>Writing</category>
      ${image ? `<media:content url="${escapeXml(image)}" medium="image"/>
      <media:thumbnail url="${escapeXml(image)}"/>` : ''}
      ${image ? `<enclosure url="${escapeXml(image)}" type="image/jpeg" length="0"/>` : ''}
    </item>`
}).join('\n')}
  </channel>
</rss>`
}

export function emptyFeedXml(title, link, description) {
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(title)}</title>
    <link>${escapeXml(link)}</link>
    <description>${escapeXml(description)}</description>
  </channel>
</rss>`
}
