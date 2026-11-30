import { firestore } from '../firebase'
import { summarizeAll } from './summaries'

/**
 * Every user and post, read in one go for the admin console. Server only.
 *
 * Bublr has about a thousand of each, so reading them whole (two queries) is
 * simpler and quicker than paging, and lets the console search and sort
 * instantly in the browser. The summaries are kept for a few seconds per
 * server instance so moving between the console's pages doesn't read
 * everything again; any admin action clears them.
 */

const TTL_MS = 15 * 1000

let cached = null // { at, value }
let inFlight = null

export async function loadEverything() {
  const [usersSnap, postsSnap] = await Promise.all([
    firestore.collection('users').get(),
    firestore.collection('posts').get(),
  ])
  const users = usersSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }))
  const posts = postsSnap.docs.map(doc => ({ id: doc.id, ...doc.data() }))
  return { users, posts }
}

/** { generatedAt, users: [...summaries], posts: [...summaries] } */
export async function getSnapshot({ fresh = false, now = Date.now() } = {}) {
  if (!fresh && cached && now - cached.at < TTL_MS) return cached.value
  if (!fresh && inFlight) return inFlight
  const run = (async () => {
    const { users, posts } = await loadEverything()
    const value = { generatedAt: Date.now(), ...summarizeAll(users, posts) }
    cached = { at: Date.now(), value }
    return value
  })()
  inFlight = run
  try {
    return await run
  } finally {
    if (inFlight === run) inFlight = null
  }
}

export function invalidateSnapshot() {
  cached = null
}
