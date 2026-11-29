import Post, { getStaticProps as postPageProps } from '../../[username]/[slug]'
import SiteNotice from '../../../components/custom-domain/site-notice'
import { APP_ROUTES, MAIN_ORIGIN } from '../../../lib/custom-domains'
import { loadSite, notFoundOnSite, rebaseUrls, redirectTo, withoutBublrSuffix } from '../../../lib/site-pages'

/**
 * A post on the writer's own domain: https://<domain>/<slug>. The same page
 * as bublr.life/<name>/<slug>, with its canonical URL, structured data and
 * links moved to the domain.
 */
export default function SitePost(props) {
  if (props.notice) return <SiteNotice {...props.notice} />
  return <Post {...props} />
}

export async function getServerSideProps(ctx) {
  const slug = String(ctx.params.slug || '')
  const { site, result } = await loadSite(ctx, `/${slug}`)
  if (result) return result

  const username = site.username
  // Their bublr.life address on their own domain is just the home page
  if (slug === username || slug === `@${username}`) return redirectTo('/', 308)
  // Bublr's own pages (the dashboard, sign-up…) live on bublr.life
  if (APP_ROUTES.includes(slug)) return redirectTo(`${MAIN_ORIGIN}/${slug}`)

  let page
  try {
    page = await postPageProps({ params: { username, slug } })
  } catch (error) {
    console.error('Custom-domain post failed for', site.domain, slug, error)
    page = { notFound: true }
  }

  if (!page || page.notFound || !page.props) {
    if (slug === 'feed' || slug === 'rss') return redirectTo('/feed.xml', 308)
    return notFoundOnSite(ctx, site)
  }
  if (page.redirect) return page

  const origin = `https://${site.domain}`
  const props = rebaseUrls(page.props, { username, origin })
  if (props.seo) {
    props.seo.title = withoutBublrSuffix(props.seo.title)
    // og:url and the like: absolute, or meta() would put bublr.life in front
    props.seo.url = props.seo.canonicalUrl || `${origin}/${slug}`
  }

  ctx.res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=86400')
  return {
    props: {
      ...props,
      onCustomDomain: true,
      site: { domain: site.domain, origin, profileHref: '/' },
    },
  }
}
