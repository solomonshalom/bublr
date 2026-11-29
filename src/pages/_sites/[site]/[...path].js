import SiteNotice from '../../../components/custom-domain/site-notice'
import { APP_ROUTES, MAIN_ORIGIN } from '../../../lib/custom-domains'
import { loadSite, notFoundOnSite, redirectTo } from '../../../lib/site-pages'

/**
 * Every deeper path on a writer's domain. Their bublr.life-style addresses
 * (/<name>/<slug>, /<name>/shop/<id>, /<name>/feed.xml) move to the short
 * ones, Bublr's own pages go to bublr.life, and anything else is a 404 in the
 * writer's name.
 */
export default function SitePath(props) {
  return <SiteNotice {...(props.notice || {})} />
}

export async function getServerSideProps(ctx) {
  const parts = [].concat(ctx.params.path || []).map(String).filter(Boolean)
  const path = `/${parts.join('/')}`
  const { site, result } = await loadSite(ctx, path)
  if (result) return result

  const [first, ...rest] = parts
  if ((first === site.username || first === `@${site.username}`) && rest.length) {
    return redirectTo(`/${rest.map(encodeURIComponent).join('/')}`, 308)
  }
  if (APP_ROUTES.includes(first)) return redirectTo(`${MAIN_ORIGIN}${path}`)
  return notFoundOnSite(ctx, site)
}
