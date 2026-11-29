import { canSeal, signValues, verifyValues } from './secret-box'
import { cleanEmail, normalizePodcast, postAudio, withPodcastEpisodes } from './podcast'

/**
 * What the podcast feed can trust. User and post documents can be written
 * without signing in (see CLAUDE.md, "Shop trust"), and a feed is powerful:
 * podcast apps follow `itunes:new-feed-url` for good, Apple and Spotify hand
 * a show to whoever controls its owner email, and every listener's app
 * fetches the enclosure. So, like the shop, the server signs what it saved:
 *
 *  - `podcastSig`: the show's sensitive settings (moving the feed, Apple's
 *    verification code, measurement prefixes, OP3, locking, the GUID) and
 *    the owner email, signed by PUT /api/podcast/show or the importer.
 *    If it doesn't check out, the feed leaves them all out.
 *  - `audio.sig`: an episode's file, bound to the post and its author,
 *    signed by /api/podcast/sign-audio (only the author can call it) or the
 *    importer. Unsigned or altered episodes, and posts by someone else that
 *    were slipped into a writer's list, stay out of the feed, the profile's
 *    Podcast section, the episode player and the download counter.
 *
 * Server only (secret-box uses INTEGRATIONS_SECRET); without the secret
 * nothing verifies, so nothing is trusted.
 */

function showValues(uid, podcast, email) {
  const show = normalizePodcast(podcast)
  return [uid, show.newFeedUrl || '', show.appleVerify, show.trackingPrefix, show.op3, show.locked, show.guid, cleanEmail(email)]
}

export function signShow(uid, podcast, email) {
  if (!canSeal()) return null
  return signValues('podcast-show', showValues(uid, podcast, email))
}

/** The show as the feed should use it, and the owner email if it was signed. */
export function trustedShow(user) {
  const show = normalizePodcast(user?.podcast)
  const ok = Boolean(user?.id) && verifyValues('podcast-show', showValues(user.id, user.podcast, user.podcastEmail), user.podcastSig)
  if (ok) return { podcast: { ...show, episodes: [] }, email: cleanEmail(user.podcastEmail), verified: true }
  return {
    podcast: { ...show, episodes: [], newFeedUrl: null, appleVerify: '', trackingPrefix: '', op3: false, locked: false, guid: '' },
    email: '',
    verified: false,
  }
}

function audioValues(postId, author, url) {
  return [postId, author, url]
}

export function signAudio(postId, author, url) {
  if (!canSeal() || !postId || !author || !url) return null
  return signValues('podcast-audio', audioValues(postId, author, url))
}

/** This post's audio was saved by its author through Bublr. */
export function audioIsTrusted(post, audio = postAudio(post)) {
  if (!post?.id || !post.author || !audio) return false
  return verifyValues('podcast-audio', audioValues(post.id, post.author, audio.url), audio.sig)
}

/** A writer's episodes that can go out: theirs, published, signed. */
export function trustedEpisodePosts(user, posts) {
  return (Array.isArray(posts) ? posts : []).filter(post => post && typeof post === 'object' && post.published === true && post.author === user?.id && audioIsTrusted(post))
}

/** The profile's Podcast section: like withPodcastEpisodes, with only trusted episodes. */
export function podcastForProfile(user, posts = user?.posts) {
  return withPodcastEpisodes(user?.podcast, trustedEpisodePosts(user, posts))
}
