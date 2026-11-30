/**
 * The admin console's counting, filtering and sorting, done in the browser
 * from the snapshot (lib/admin/summaries.js shapes). Pure functions, no
 * imports, so they run anywhere and are easy to test.
 */

const WEEK_MS = 7 * 24 * 60 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

export const POST_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'live', label: 'Live' },
  { value: 'draft', label: 'Drafts' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'removed', label: 'Taken down' },
  { value: 'held', label: 'Held' },
  { value: 'episode', label: 'Episodes' },
]

export const POST_SORTS = [
  { value: 'edited', label: 'Edited' },
  { value: 'views', label: 'Views' },
  { value: 'likes', label: 'Likes' },
  { value: 'words', label: 'Length' },
]

export const WRITER_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'writing', label: 'Writing' },
  { value: 'pro', label: 'Pro' },
  { value: 'domain', label: 'Domains' },
  { value: 'suspended', label: 'Suspended' },
  { value: 'empty', label: 'No posts' },
]

export const WRITER_SORTS = [
  { value: 'active', label: 'Active' },
  { value: 'views', label: 'Views' },
  { value: 'posts', label: 'Posts' },
  { value: 'subscribers', label: 'Subscribers' },
]

export const STATUS_LABELS = {
  live: 'Live',
  draft: 'Draft',
  flagged: 'Flagged',
  removed: 'Taken down',
  held: 'Held',
}

export function matchesPostFilter(post, filter) {
  if (!filter || filter === 'all') return true
  if (filter === 'episode') return post.episode
  return post.status === filter
}

export function matchesWriterFilter(writer, filter) {
  switch (filter) {
    case 'writing':
      return writer.live > 0
    case 'pro':
      return Boolean(writer.plan && writer.plan.active)
    case 'domain':
      return Boolean(writer.domain)
    case 'suspended':
      return Boolean(writer.suspended)
    case 'empty':
      return writer.posts === 0
    default:
      return true
  }
}

export function countBy(items, filters, match) {
  const counts = {}
  for (const { value } of filters) counts[value] = 0
  for (const item of items) {
    for (const { value } of filters) if (match(item, value)) counts[value]++
  }
  return counts
}

const fold = value =>
  String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')

/** Every word of the query must appear somewhere in the haystack. */
export function matchesQuery(haystack, query) {
  const words = fold(query).split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  const text = fold(haystack)
  return words.every(word => text.includes(word))
}

export function postHaystack(post, writer) {
  return [post.title, post.slug, post.id, post.excerpt, writer?.name, writer?.displayName].join(' ')
}

export function writerHaystack(writer) {
  return [writer.displayName, writer.name, writer.email, writer.id, writer.domain?.domain].join(' ')
}

const byNumber = key => (a, b) => (b[key] || 0) - (a[key] || 0) || (b.lastEdited || 0) - (a.lastEdited || 0)

export function sortPosts(posts, sort) {
  const list = [...posts]
  switch (sort) {
    case 'views':
      return list.sort(byNumber('views'))
    case 'likes':
      return list.sort(byNumber('likes'))
    case 'words':
      return list.sort(byNumber('words'))
    default:
      return list.sort((a, b) => (b.lastEdited || 0) - (a.lastEdited || 0))
  }
}

export function sortWriters(writers, sort) {
  const list = [...writers]
  const active = (a, b) => (b.lastActive || 0) - (a.lastActive || 0)
  switch (sort) {
    case 'views':
      return list.sort((a, b) => b.views - a.views || active(a, b))
    case 'posts':
      return list.sort((a, b) => b.posts - a.posts || active(a, b))
    case 'subscribers':
      return list.sort((a, b) => b.subscribers - a.subscribers || active(a, b))
    default:
      return list.sort(active)
  }
}

/** Monday 00:00 (local) of the week holding `ms`. */
export function weekStart(ms) {
  const d = new Date(ms)
  d.setHours(0, 0, 0, 0)
  const day = (d.getDay() + 6) % 7 // Monday = 0
  return d.getTime() - day * DAY_MS
}

/**
 * Totals, a weekly activity series and the short lists the Overview shows.
 * @param {{ posts: object[], users: object[] }} snapshot
 */
export function buildOverview({ posts = [], users = [] } = {}, { now = Date.now(), weeks = 26 } = {}) {
  const totals = {
    writers: users.length,
    writing: 0,
    suspended: 0,
    onboarded: 0,
    pro: 0,
    shop: 0,
    domains: 0,
    domainsPending: 0,
    subscribers: 0,
    pendingSubscribers: 0,
    posts: posts.length,
    live: 0,
    draft: 0,
    flagged: 0,
    removed: 0,
    held: 0,
    episodes: 0,
    shared: 0,
    views: 0,
    likes: 0,
    words: 0,
    activeWriters30: 0,
  }

  for (const post of posts) {
    if (totals[post.status] != null) totals[post.status]++
    if (post.episode) totals.episodes++
    if (post.shared) totals.shared++
    totals.views += post.views || 0
    totals.likes += post.likes || 0
    totals.words += post.words || 0
  }

  const monthAgo = now - 30 * DAY_MS
  for (const writer of users) {
    if (writer.live > 0) totals.writing++
    if (writer.suspended?.signed) totals.suspended++
    if (writer.onboarded) totals.onboarded++
    if (writer.plan && writer.plan.active) {
      totals.pro++
      if (writer.plan.tier === 'shop') totals.shop++
    }
    if (writer.domain) {
      if (writer.domain.status === 'verified') totals.domains++
      else totals.domainsPending++
    }
    totals.subscribers += writer.subscribers || 0
    totals.pendingSubscribers += writer.pendingSubscribers || 0
    if (writer.lastActive && writer.lastActive >= monthAgo) totals.activeWriters30++
  }

  // Posts written or edited each week (by their last edit), and how many of those are live now
  const thisWeek = weekStart(now)
  const series = []
  for (let i = weeks - 1; i >= 0; i--) {
    series.push({ start: weekStart(thisWeek - i * WEEK_MS + DAY_MS), edited: 0, live: 0 })
  }
  const first = series[0].start
  for (const post of posts) {
    if (!post.lastEdited || post.lastEdited < first || post.lastEdited > now + DAY_MS) continue
    const start = weekStart(post.lastEdited)
    const bucket = series.find(w => w.start === start)
    if (!bucket) continue
    bucket.edited++
    if (post.status === 'live') bucket.live++
  }

  const recentFirst = (a, b) => (b.lastEdited || 0) - (a.lastEdited || 0)
  const review = posts
    .filter(p => p.status === 'flagged' || p.status === 'removed' || (p.published && p.takenDown))
    .sort((a, b) => (b.moderation?.at || b.takenDown?.at || b.lastEdited || 0) - (a.moderation?.at || a.takenDown?.at || a.lastEdited || 0))

  return {
    totals,
    series,
    review,
    topPosts: posts.filter(p => p.status === 'live' && p.views > 0).sort(byNumber('views')).slice(0, 8),
    recent: posts.filter(p => p.status === 'live').sort(recentFirst).slice(0, 8),
    topWriters: users
      .filter(w => w.live > 0)
      .sort((a, b) => b.views - a.views || b.subscribers - a.subscribers)
      .slice(0, 8),
    suspended: users.filter(w => w.suspended?.signed),
  }
}

/** A CSV file's text. Cells that a spreadsheet would run as a formula are quoted with a leading apostrophe. */
export function toCsv(rows, columns) {
  const cell = value => {
    let text = value == null ? '' : String(value)
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
    return `"${text.replace(/"/g, '""')}"`
  }
  const header = columns.map(c => cell(c.label)).join(',')
  const body = rows.map(row => columns.map(c => cell(c.value(row))).join(',')).join('\n')
  return `${header}\n${body}`
}
