import ProductPage from '../../../../components/blocks/product-page'
import SiteNotice from '../../../../components/custom-domain/site-notice'
import { loadProductPageProps } from '../../../../lib/shop-page'
import { tagWriterResponse } from '../../../../lib/cdn-cache'
import { loadSite, notFoundOnSite } from '../../../../lib/site-pages'

/** A product from the writer's shop on their own domain: https://<domain>/shop/<id>. */
export default function SiteProduct(props) {
  if (props.notice) return <SiteNotice {...props.notice} />
  return <ProductPage {...props} />
}

export async function getServerSideProps(ctx) {
  const productId = String(ctx.params.productId || '')
  const { site, result } = await loadSite(ctx, `/shop/${productId}`)
  if (result) return result

  try {
    const props = await loadProductPageProps({ username: site.username, productId, onCustomDomain: true })
    if (!props) return notFoundOnSite(ctx, site)
    ctx.res.setHeader('Cache-Control', 'public, s-maxage=30, stale-while-revalidate=120')
    tagWriterResponse(ctx.res, props.ownerId)
    return { props }
  } catch (error) {
    console.error('Custom-domain product page failed:', error)
    return notFoundOnSite(ctx, site)
  }
}
