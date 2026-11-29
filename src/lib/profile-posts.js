import { htmlToText } from 'html-to-text'

/**
 * What a profile page needs of each published post: the title and a short
 * preview as plain text, worked out on the server. Profiles used to ship
 * every post's full HTML (and the html-to-text library to read it) to each
 * visitor, just to show 150 characters.
 */

const PREVIEW_LENGTH = 150

function plain(html) {
  if (!html) return ''
  try {
    return htmlToText(String(html), { wordwrap: false, selectors: [{ selector: 'img', format: 'skip' }, { selector: 'a', options: { ignoreHref: true } }] })
      .replace(/\s+/g, ' ')
      .trim()
  } catch (_) {
    return String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim()
  }
}

export function toProfilePost(post) {
  const excerpt = plain(post.excerpt)
  const text = excerpt || plain(post.content)
  return {
    id: post.id,
    slug: post.slug || post.id,
    title: plain(post.title),
    preview: text.length > PREVIEW_LENGTH ? `${text.substring(0, PREVIEW_LENGTH)}...` : text,
    lastEdited: post.lastEdited,
    dotColor: post.dotColor || null,
    published: true,
  }
}

export function toProfilePosts(posts) {
  return (Array.isArray(posts) ? posts : []).map(toProfilePost)
}

/**
 * Let Vercel's CDN keep a copy of a public profile for a short while, so
 * visitors get it in milliseconds instead of waiting on Firestore. The cache
 * is per host, so custom domains and bublr.life never share an entry. Writers
 * see their edits within `fresh` seconds; links from the dashboard add a
 * query string, which skips the cache.
 */
export function setProfileCacheHeaders(res, { fresh = 20, stale = 3600 } = {}) {
  if (!res || typeof res.setHeader !== 'function') return
  res.setHeader('Cache-Control', `public, s-maxage=${fresh}, stale-while-revalidate=${stale}`)
}
