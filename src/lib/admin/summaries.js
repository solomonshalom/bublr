import { toMillis } from '../timestamps'
import { hasActiveAccess } from '../subscription'
import { suspensionOf, takedownOf } from './marks'

/**
 * What the admin console shows about each post and writer, made from the raw
 * Firestore documents. Server only (the console gets these through
 * /api/admin/snapshot, never the raw documents): no sealed secrets, no API
 * key hashes, no subscriber lists, no draft tokens.
 */

// Categories the AI moderation (lib/publishing.js) gives when it removes a post
export const AI_FLAGS = new Set(['spam', 'nsfw', 'hate', 'scam'])

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'" }

/** Plain text of a bit of post HTML (titles, excerpts, content), whitespace collapsed. */
export function textOf(html) {
  if (html == null) return ''
  return String(html)
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|[a-z0-9]+);/gi, (match, name) => {
      const key = name.toLowerCase()
      if (ENTITIES[key] != null) return ENTITIES[key]
      if (key.startsWith('#x')) return String.fromCodePoint(parseInt(key.slice(2), 16) || 32)
      if (key.startsWith('#')) return String.fromCodePoint(parseInt(key.slice(1), 10) || 32)
      return match
    })
    .replace(/\s+/g, ' ')
    .trim()
}

export function clip(text, length) {
  const value = String(text || '')
  return value.length > length ? `${value.slice(0, length - 1).trimEnd()}…` : value
}

// Post colours end up in the console's CSS; anyone can write the field
const HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

const num = value => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0)
const millis = value => {
  const ms = toMillis(value)
  return ms == null ? null : ms
}

/**
 * Where a post stands. Published wins: a post someone put back live by hand is
 * live, whatever it carries (the console flags that separately).
 */
export function postStatus(post) {
  if (post.published === true) return 'live'
  if (post.takenDownAt) return 'removed'
  if (post.heldBySuspension) return 'held'
  if (AI_FLAGS.has(post.moderationCategory)) return 'flagged'
  return 'draft'
}

export function summarizePost(id, post) {
  const p = post || {}
  const text = textOf(p.content)
  const audio = p.audio && typeof p.audio === 'object' && p.audio.url ? p.audio : null
  return {
    id,
    title: clip(textOf(p.title), 200),
    slug: typeof p.slug === 'string' ? p.slug : id,
    author: typeof p.author === 'string' ? p.author : '',
    status: postStatus(p),
    published: p.published === true,
    lastEdited: millis(p.lastEdited),
    createdAt: millis(p.createdAt),
    announcedAt: millis(p.announcedAt),
    views: num(p.views),
    likes: num(p.likes),
    words: text ? text.split(' ').length : 0,
    excerpt: clip(textOf(p.excerpt) || text, 180),
    dotColor: typeof p.dotColor === 'string' && HEX_COLOR.test(p.dotColor) ? p.dotColor : '',
    episode: Boolean(audio),
    shared: typeof p.shareToken === 'string' && p.shareToken.length > 0,
    moderation:
      p.moderationCategory && p.moderationCategory !== 'none'
        ? { category: String(p.moderationCategory), reason: clip(p.moderationReason || '', 300), at: millis(p.moderatedAt) }
        : null,
    takenDown: (() => {
      const t = takedownOf(p, id)
      // `signed`: made by the console (only then enforced); otherwise someone wrote the fields by hand
      return t ? { at: millis(t.at), reason: clip(t.reason, 300), signed: t.signed } : null
    })(),
    held: Boolean(p.heldBySuspension),
  }
}

function planOf(user) {
  const sub = user.subscription && typeof user.subscription === 'object' ? user.subscription : null
  if (!user.hasCustomDomainAccess && !sub) return null
  return {
    tier: user.hasShopAccess === true ? 'shop' : 'pro',
    active: hasActiveAccess(user),
    status: sub?.status || null,
    periodEnd: millis(sub?.currentPeriodEnd),
    cancelAtPeriodEnd: Boolean(sub?.cancelAtPeriodEnd),
  }
}

/** Per-writer totals from their posts (summaries), keyed by author uid. */
export function statsByAuthor(postSummaries) {
  const stats = new Map()
  for (const post of postSummaries) {
    if (!post.author) continue
    let s = stats.get(post.author)
    if (!s) {
      s = { posts: 0, live: 0, views: 0, likes: 0, episodes: 0, flagged: 0, lastActive: null }
      stats.set(post.author, s)
    }
    s.posts++
    if (post.status === 'live') s.live++
    if (post.status === 'flagged' || post.status === 'removed') s.flagged++
    if (post.episode) s.episodes++
    s.views += post.views
    s.likes += post.likes
    if (post.lastEdited && (!s.lastActive || post.lastEdited > s.lastActive)) s.lastActive = post.lastEdited
  }
  return stats
}

const EMPTY_STATS = { posts: 0, live: 0, views: 0, likes: 0, episodes: 0, flagged: 0, lastActive: null }

export function summarizeUser(id, user, stats = EMPTY_STATS) {
  const u = user || {}
  const subscribers = Array.isArray(u.subscribers) ? u.subscribers : []
  const pending = subscribers.filter(s => s && s.pending === true).length
  const domain = u.customDomain && typeof u.customDomain === 'object' && u.customDomain.domain ? u.customDomain : null
  return {
    id,
    name: typeof u.name === 'string' ? u.name : id,
    displayName: clip(textOf(u.displayName) || u.name || '', 120),
    photo: typeof u.photo === 'string' ? u.photo : '',
    email: typeof u.email === 'string' ? u.email : '',
    about: clip(textOf(u.about), 160),
    posts: stats.posts,
    live: stats.live,
    views: stats.views,
    likes: stats.likes,
    episodes: stats.episodes,
    flagged: stats.flagged,
    lastActive: stats.lastActive,
    listed: Array.isArray(u.posts) ? u.posts.length : 0,
    subscribers: subscribers.length - pending,
    pendingSubscribers: pending,
    followers: Array.isArray(u.followers) ? u.followers.length : 0,
    following: Array.isArray(u.following) ? u.following.length : 0,
    plan: planOf(u),
    domain: domain ? { domain: String(domain.domain), status: domain.status || 'pending', signed: Boolean(domain.sig) } : null,
    suspended: (() => {
      const s = suspensionOf(u, id)
      return s ? { at: s.at, reason: clip(s.reason, 300), signed: s.signed } : null
    })(),
    onboarded: Boolean(u.onboarding && (u.onboarding.completedAt || u.onboarding.skippedAt)),
    theme: typeof u.profileTheme === 'string' ? u.profileTheme : 'default',
    layout: (u.profileLayout && u.profileLayout.mode) || 'linear',
    apiKeys: Array.isArray(u.apiKeys) ? u.apiKeys.length : 0,
  }
}

/** Every post and writer, summarized. `users`/`posts` are [{ id, ...data }]. */
export function summarizeAll(users, posts) {
  const postSummaries = posts.map(p => summarizePost(p.id, p))
  const stats = statsByAuthor(postSummaries)
  const userSummaries = users.map(u => summarizeUser(u.id, u, stats.get(u.id)))
  return { posts: postSummaries, users: userSummaries }
}
