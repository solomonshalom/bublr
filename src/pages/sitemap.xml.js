import { loadSitemapWriters, mainSitemapXml, sitemapOrigin } from '../lib/sitemap'

// Crawlers give up on a slow sitemap; better to say "try later" than to hang
const TIME_LIMIT_MS = 20000

function withTimeLimit(promise, ms) {
  let timer
  const limit = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`timed out after ${ms} ms`)), ms)
  })
  return Promise.race([promise, limit]).finally(() => clearTimeout(timer))
}

/**
 * bublr.life/sitemap.xml: Bublr's pages and every writer's home, posts and
 * shop (src/lib/sitemap.js). Writers' own domains have their own
 * (src/pages/_sites/[site]/sitemap.xml.js).
 */
export async function getServerSideProps({ req, res }) {
  const origin = sitemapOrigin(req?.headers?.host)
  let xml
  try {
    const writers = await withTimeLimit(loadSitemapWriters(), TIME_LIMIT_MS)
    xml = mainSitemapXml(origin, writers)
  } catch (error) {
    console.error('Could not build sitemap.xml:', error)
    // Not a near-empty sitemap: that would tell search engines every page is gone
    res.statusCode = 503
    res.setHeader('Retry-After', '300')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'text/plain; charset=utf-8')
    res.end('The sitemap is unavailable right now. Please try again in a few minutes.\n')
    return { props: {} }
  }

  res.setHeader('Content-Type', 'application/xml; charset=utf-8')
  res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
  res.end(xml)
  return { props: {} }
}

export default function Sitemap() {
  return null
}
