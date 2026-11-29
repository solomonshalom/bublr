/**
 * A smaller, modern-format copy of an image the writer uploaded to
 * Cloudinary: `f_auto,q_auto` (WebP/AVIF at a sensible quality) and no wider
 * than `width`. Profiles used to download every photo at its original size
 * (a 2.9 MB PNG for a 300px tile). Anything that isn't a plain Cloudinary
 * image upload, or already has transformations, comes back unchanged.
 */
const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/([^/]+)\/image\/upload\/(.+)$/

export function sizedImage(url, width) {
  if (typeof url !== 'string' || !width) return url
  const match = CLOUDINARY.exec(url)
  if (!match) return url
  const [, cloud, rest] = match
  const first = rest.split('/')[0]
  // Already transformed (e.g. "w_800,c_fill/…"); a version segment is "v123"
  if (/^[a-z]{1,4}_[^/]*$/.test(first) && !/^v\d+$/.test(first)) return url
  const w = Math.min(4000, Math.max(16, Math.round(width)))
  return `https://res.cloudinary.com/${cloud}/image/upload/f_auto,q_auto,c_limit,w_${w}/${rest}`
}
