import Profile from '../../[username]'
import SiteNotice from '../../../components/custom-domain/site-notice'
import { getUserByID } from '../../../lib/db'
import { buildProfileProps } from '../../../lib/profile-props'
import { isSuspended } from '../../../lib/admin/marks'
import { setProfileCacheHeaders } from '../../../lib/profile-posts'
import { loadSite, notFoundOnSite, rebaseUrls } from '../../../lib/site-pages'

/**
 * A writer's home on their own domain (https://<domain>/). Same page and
 * props as bublr.life/<name>, with links kept on the domain.
 */
export default function SiteHome(props) {
  if (props.notice) return <SiteNotice {...props.notice} />
  return <Profile {...props} />
}

export async function getServerSideProps(ctx) {
  const { site, result } = await loadSite(ctx, '/')
  if (result) return result

  try {
    const user = await getUserByID(site.uid)
    // Suspended from the admin console (lib/admin/actions.js)
    if (isSuspended(user, site.uid)) return notFoundOnSite(ctx, site)
    // Where the page lives, for its canonical URL and links (public)
    user.site = { domain: site.domain, origin: `https://${site.domain}` }
    const { props } = await buildProfileProps(user, { forceCustomDomain: true })
    // Structured data names the domain, not bublr.life/<name>
    const origin = user.site.origin
    for (const key of ['profilePageSchema', 'breadcrumbSchema', 'newsletterSchema']) {
      if (props[key]) props[key] = rebaseUrls(props[key], { username: site.username, origin })
    }
    setProfileCacheHeaders(ctx.res, { writerId: user.id || site.uid })
    return { props: { ...props, onCustomDomain: true } }
  } catch (error) {
    console.error('Custom-domain home failed for', site.domain, error)
    return notFoundOnSite(ctx, site)
  }
}
