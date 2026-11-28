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
    ]
  },
  // Same-origin routes to the map's tile and search services. The map tries
  // the services directly first and falls back to these when a visitor's
  // network or browser can't reach them (src/components/blocks/map).
  async rewrites() {
    return [
      { source: '/map-tiles/:path*', destination: 'https://tiles.openfreemap.org/:path*' },
      { source: '/map-search/:path*', destination: 'https://photon.komoot.io/:path*' },
    ]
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
    ]
  },
  // Custom domain support
  trailingSlash: false,
}