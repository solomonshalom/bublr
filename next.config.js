// Hosts that are Bublr itself. Any other host that reaches the app is a
// writer's custom domain, and is rewritten to src/pages/_sites/[site] (their
// home, posts at /<slug>, shop, feeds, sitemap). Keep in step with APP_HOSTS
// and APP_HOST_SUFFIXES in src/lib/custom-domains.js (a test checks).
const APP_HOSTS = ['bublr.life', 'www.bublr.life', 'localhost', '127.0.0.1']
const APP_HOST_SUFFIXES = ['.bublr.life', '.vercel.app']

function appHosts() {
  const extra = String(process.env.NEXT_PUBLIC_APP_HOSTS || '')
    .split(',')
    .map(h => h.trim().toLowerCase())
    .filter(Boolean)
  try {
    if (process.env.NEXT_PUBLIC_BASE_URL) extra.push(new URL(process.env.NEXT_PUBLIC_BASE_URL).hostname)
  } catch (_) {
    // not a URL
  }
  return [...new Set([...APP_HOSTS, ...extra])]
}

const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

// Matches (and captures as :site) every host that isn't Bublr's. Next.js
// compares it with the lowercased hostname, port removed, anchored at both ends.
function customDomainHost() {
  const exact = appHosts().map(escapeRegex)
  const suffixes = APP_HOST_SUFFIXES.map(suffix => `.*${escapeRegex(suffix)}`)
  // "bublr.life." (a trailing dot) is Bublr too
  return `(?!(?:${[...exact, ...suffixes].join('|')})\\.?$)(?<site>[a-z0-9][a-z0-9.-]*)`
}

// What a writer's domain serves from the app itself, untouched: Next's files,
// the API (newsletter, guest book, likes, checkout), the map proxies, the
// public folder's images and root files, and /.well-known. Everything else,
// dots or not, goes to the writer's pages, so no Bublr page can open there.
const SITE_FILES = 'robots\\.txt|sitemap\\.xml|feed\\.xml|podcast\\.xml'
// Where feed readers look for a feed, besides /feed.xml
const FEED_ALIASES = 'rss\\.xml|atom\\.xml|index\\.xml'
const PUBLIC_ROOT_FILES = ['favicon.ico', 'manifest.json', 'llms.txt', 'vercel.svg']
const SITE_PATHS = `(?!_next/|api/|_sites/|map-tiles/|map-search/|images/|\\.well-known/)(?!(?:${PUBLIC_ROOT_FILES.map(escapeRegex).join('|')})$).+`

function customDomainRewrites() {
  const has = [{ type: 'host', value: customDomainHost() }]
  return [
    { source: '/', has, destination: '/_sites/:site' },
    { source: `/:file(${SITE_FILES})`, has, destination: '/_sites/:site/:file' },
    { source: `/:file(${FEED_ALIASES})`, has, destination: '/_sites/:site/feed.xml' },
    { source: `/:path(${SITE_PATHS})`, has, destination: '/_sites/:site/:path' },
  ]
}

module.exports = {
  async redirects() {
    return [
      {
        source: '/@:username',
        destination: '/:username',
        permanent: true,
      },
      // Old links land on the relaunch announcement
      {
        source: '/for-sale',
        destination: '/comeback',
        permanent: false,
      },
      // The podcast moved out of settings, into the main sidebar under Posts
      {
        source: '/dashboard/settings/podcast',
        destination: '/dashboard/podcast',
        permanent: false,
      },
    ]
  },
  // Same-origin routes to the map's tile and search services. The map tries
  // the services directly first and falls back to these when a visitor's
  // network or browser can't reach them (src/components/blocks/map).
  async rewrites() {
    return {
      // Before pages and public files, so a writer's domain never shows Bublr's own pages
      beforeFiles: customDomainRewrites(),
      afterFiles: [
        { source: '/map-tiles/:path*', destination: 'https://tiles.openfreemap.org/:path*' },
        { source: '/map-search/:path*', destination: 'https://photon.komoot.io/:path*' },
      ],
      fallback: [],
    }
  },
  reactStrictMode: true,
  // Enable features for improved SEO and performance
  experimental: {
    optimizeFonts: true
  },
  // Configure image optimization
  images: {
    domains: ['lh3.googleusercontent.com', 'avatars.githubusercontent.com', 'api.dicebear.com']
  },
  // Enable compression for better performance
  compress: true,
  // Add poweredByHeader false to remove X-Powered-By header for security
  poweredByHeader: false,
  // Configure headers for better SEO and security
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Access-Control-Allow-Origin',
            value: '*',
          },
          // Content Security Policy - E-E-A-T security signal
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://cloud.umami.is https://fonts.googleapis.com https://fonts.bunny.net https://apis.google.com https://accounts.google.com https://*.firebaseapp.com",
              "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://fonts.bunny.net",
              "img-src 'self' data: blob: https: http:",
              "font-src 'self' https://fonts.gstatic.com https://fonts.bunny.net",
              // api.cloudinary.com: direct image uploads from the editor/profile
              // *.umami.is: the analytics script reports to gateway.umami.is
              // tiles.openfreemap.org: profile map tiles and fonts (OpenStreetMap)
              // photon.komoot.io: place search in the map editor
              "connect-src 'self' https://*.firebaseio.com https://*.googleapis.com https://firestore.googleapis.com wss://*.firebaseio.com https://api.dicebear.com https://cloud.umami.is https://*.umami.is https://api.cloudinary.com https://api.imgbb.com https://api.groq.com https://api.resend.com https://api.vercel.com https://tiles.openfreemap.org https://photon.komoot.io",
              // The map draws in a web worker started from a blob: URL
              "worker-src 'self' blob:",
              "child-src 'self' blob:",
              "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com",
              "media-src 'self' https:",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
              "upgrade-insecure-requests"
            ].join('; ')
          },
          // Permissions Policy - limit browser features for security
          {
            key: 'Permissions-Policy',
            // microphone=(self): the editor's voice input records on our own pages
            // geolocation=(self): the map's "find my location" button
            value: 'camera=(), microphone=(self), geolocation=(self), interest-cohort=()'
          },
          // Strict Transport Security - force HTTPS
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=31536000; includeSubDomains; preload'
          },
        ],
      },
      // On a writer's own domain, HTTPS for that host only: includeSubDomains
      // would force HTTPS on every other subdomain they have (their mail, an
      // old site), and that's not Bublr's call. Later rules win for the same key.
      {
        source: '/(.*)',
        has: [{ type: 'host', value: customDomainHost() }],
        headers: [{ key: 'Strict-Transport-Security', value: 'max-age=31536000' }],
      },
    ]
  },
  // Custom domain support
  trailingSlash: false,
}

// For tests (test/unit/custom-domains.test.mjs)
module.exports._customDomainHost = customDomainHost
module.exports._appHosts = { APP_HOSTS, APP_HOST_SUFFIXES }
