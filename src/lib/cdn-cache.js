/**
 * Vercel's CDN keeps copies of a writer's public pages for a while
 * (setProfileCacheHeaders). Each copy is tagged with its writer, on every
 * host (bublr.life, www, their own domain), so when a writer changes how
 * their pages look we can drop all of them at once and the next visitor gets
 * a fresh page instead of the old copy.
 *
 * Server only. Uses the same Vercel token and project as custom domains.
 */

const TIMEOUT_MS = 5000

export function writerCacheTag(uid) {
  const id = String(uid || '').replace(/[^A-Za-z0-9_-]/g, '')
  return id ? `writer-${id}` : ''
}

/** Tag a response (alongside its Cache-Control) as one of the writer's pages. */
export function tagWriterResponse(res, uid) {
  const tag = writerCacheTag(uid)
  if (tag && res && typeof res.setHeader === 'function') res.setHeader('Vercel-Cache-Tag', tag)
}

/**
 * Drop every cached copy of the writer's pages. Deleting makes the next
 * request build a fresh page; if Vercel won't delete, marking them stale is
 * the fallback (the next visitor still gets the old copy once). Never throws.
 */
export async function dropWriterPages(uid, { fetchImpl = globalThis.fetch, env = process.env } = {}) {
  const tag = writerCacheTag(uid)
  const token = env.VERCEL_TOKEN
  const project = env.VERCEL_PROJECT_ID
  if (!tag || !token || !project || typeof fetchImpl !== 'function') return { ok: false, skipped: true }

  const base = (env.VERCEL_API_BASE || 'https://api.vercel.com').replace(/\/+$/, '')
  const query = new URLSearchParams({ projectIdOrName: project })
  if (env.VERCEL_TEAM_ID) query.set('teamId', env.VERCEL_TEAM_ID)

  for (const action of ['dangerously-delete-by-tags', 'invalidate-by-tags']) {
    const controller = typeof AbortController === 'function' ? new AbortController() : null
    const timer = controller ? setTimeout(() => controller.abort(), TIMEOUT_MS) : null
    try {
      const response = await fetchImpl(`${base}/v1/edge-cache/${action}?${query}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ tags: [tag] }),
        ...(controller ? { signal: controller.signal } : {}),
      })
      if (response.ok) return { ok: true, action }
      console.warn(`Vercel ${action} answered ${response.status} for ${tag}`)
    } catch (error) {
      console.warn(`Vercel ${action} failed for ${tag}:`, error?.message || error)
    } finally {
      if (timer) clearTimeout(timer)
    }
  }
  return { ok: false }
}
