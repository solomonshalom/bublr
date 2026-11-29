/**
 * The facts the Terms (/terms) and Privacy Policy (/privacy) are built from.
 *
 * Keep them true. When a feature starts sending data somewhere new, or keeps
 * something new in the browser, add it here and move LEGAL_UPDATED. A test
 * (test/unit/legal.test.mjs) fails if the code uses a browser storage key
 * that the Privacy Policy doesn't list.
 */

// A fixed date, changed by hand when the documents change. Never `new Date()`:
// that told readers the terms had been rewritten every day.
export const LEGAL_UPDATED = '29 November 2026'

export const OPERATOR_NAME = 'Solomon Shalom Lijo'
export const OPERATOR_TRADE_NAME = 'Solomon Studios'
export const OPERATOR_COUNTRY = 'India'
export const CONTACT_EMAIL = 'solomon@bublr.life'
export const MINIMUM_AGE = 13

export const CREEM_BUYER_TERMS = 'https://creem.io/buyer-terms'
export const CREEM_PRIVACY = 'https://creem.io/privacy'
export const GRIEVANCE_APPEALS_URL = 'https://gac.gov.in'

// Companies that handle personal data so Bublr can run
export const SERVICE_PROVIDERS = [
  { name: 'Google Firebase', does: 'Sign-in and the database', gets: 'your account, and everything you save on Bublr' },
  { name: 'Vercel', does: 'Hosting, and connecting custom domains', gets: 'requests to Bublr (including IP address and browser), and the domain names writers connect' },
  { name: 'Cloudinary', does: 'Storing and resizing uploads', gets: 'images, audio and video that writers upload' },
  { name: 'Resend', does: 'Sending email', gets: 'email addresses and the contents of the emails Bublr sends' },
  { name: 'Zoho Mail', does: 'The mailbox you write to us at', gets: 'your messages to us' },
  { name: 'Groq', does: 'AI moderation, translation and transcription', gets: 'the text or audio described under “AI features”' },
  { name: 'Creem', does: 'Selling Bublr’s paid plans as merchant of record', gets: 'your account email, what you enter at checkout, and your subscription' },
  { name: 'Umami', does: 'Visit statistics, without cookies', gets: 'the pages viewed, the referring page, browser, device type and approximate location' },
]

// Everything the app itself keeps in a visitor's browser. `key` is the real
// storage key (a prefix where the full key ends in an id).
export const BROWSER_STORAGE = [
  { key: 'theme', what: 'Light or dark mode' },
  { key: 'bublr-language', what: 'The language you picked' },
  { key: 'bublr-palette', what: 'The look of your dashboard on this device' },
  { key: 'bublr-signed-in', what: 'Whether this browser is signed in, so pages can load faster for people who aren’t' },
  { key: 'bublr.dashboard.sidebar.open', what: 'Whether the dashboard sidebar is open' },
  { key: 'bublr-onboarding-', what: 'Your answers while you set up your home (cleared when you finish or close the tab)' },
  { key: 'bublr-podcast-pos', what: 'Where you stopped in each episode' },
  { key: 'bublr-podcast-speed', what: 'Your playback speed for each show' },
  { key: 'preferred-music-platform', what: 'Which music app you like links to open in' },
  { key: 'bublr:map-tiles-route', what: 'Which route loads maps on your network (3 days)' },
  { key: 'bublr-shop-checkout', what: 'The delivery details you typed in a shop, so you don’t type them again' },
]
