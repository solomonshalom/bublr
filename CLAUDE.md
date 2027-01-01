# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build and Development Commands

```bash
npm install --force      # Install dependencies (--force needed due to legacy peer deps)
npm run dev              # Start development server
npm run build            # Production build
npm run start            # Start production server
npm run lint             # Run ESLint
npm test                 # Unit + API route tests (Node built-in runner; run npm install --force first)
```

Tests live in `test/unit/`. A loader hook (`test/unit/loader.mjs`) resolves extensionless imports and swaps `src/lib/firebase.js`, `src/lib/resend.js` and `groq-sdk` for in-memory mocks, so real API handlers run offline. `test/unit/helpers.mjs` signs test Firebase ID tokens.

Note: All npm scripts include `NODE_OPTIONS='--openssl-legacy-provider'` due to the older Next.js version (11.0.1).

## Architecture Overview

Bublr is a minimal writing platform built with Next.js 11, Firebase (Firestore + Auth), and Emotion CSS-in-JS.

### Tech Stack
- **Framework**: Next.js 11 with Pages Router
- **Database**: Firebase Firestore
- **Auth**: Firebase Authentication (Google sign-in)
- **Styling**: Emotion CSS-in-JS with `@emotion/react`
- **Rich Text Editor**: TipTap (for post creation/editing)
- **Theming**: `next-themes` for dark/light mode

### Key Data Models (Firestore Collections)

**users**
- `name`: unique username/ID used in URLs
- `displayName`: user's display name
- `photo`: profile picture URL (DiceBear avatars for new users)
- `posts`: array of post IDs authored by user
- `readingList`: array of saved post IDs
- `about`: user bio
- `subscribers`: array of newsletter subscriber objects (`{ email, subscribedAt }`)
- `subscription`: object containing Creem subscription data (`{ id, status, customerId, productId, currentPeriodStart, currentPeriodEnd, cancelAtPeriodEnd, lastEventAt }`). Records written before the move to Creem have Polar IDs (UUIDs, not `sub_`/`cust_`)
- `hasCustomDomainAccess`: boolean flag for active custom domain subscription
- `customDomain`: the writer's domain (`{ domain, twin, status: 'pending'|'verified', addedAt, verifiedAt, checkedAt, verification, health, claimSig, sig }`); `twin` is the www/apex partner that redirects to `domain`. Only `domain` and `status` reach pages (`toPublicUser`)
- `customBranding`: object for custom branding (`{ footerText, updatedAt }`)
- `hasShopAccess`: boolean, set by the subscription webhook when the subscription is on the Pro + Shop plan
- `gallery`: `{ layout: 'albums'|'grid', albums: [{ id, title, cover, items: [{ id, src, alt, type, poster }] }] }` (`src/lib/gallery.js`)
- `music`: `{ mode: 'list'|'spotify', tracks: [...], showRecent, disc }` (`src/lib/music.js`); tracks may carry Apple's 30-second `previewUrl`
- `podcast`: the show only (`src/lib/podcast.js`): `{ title, description, author, cover, category, subcategory, explicit, language, type: 'episodic'|'serial', copyright, links: { apple, spotify, youtube, overcast, pocketcasts, amazon }, funding, newFeedUrl, complete, guid, locked, appleVerify, op3, trackingPrefix, disc }`. Episodes are posts (see Podcasts). `podcastEmail` is the owner email for the feed (private; `toPublicUser` drops it)
- `disc` (on `music` and `podcast`): `{ style: 'list'|'cd', cover: 'art'|'silver'|'custom', image, controls }` (`src/lib/disc.js`)
- `shop.products`: the writer's catalogue (`src/lib/shop.js`); saved only through `PUT /api/shop/products`
- `shopOrders`: paid shop orders, newest first (up to 200); buyer details and the checkout ID are sealed, only `checkoutHash` is in the open
- `shopGrant`: server signature over the Pro + Shop subscription (see Shop trust)
- `integrations`: `{ payments, spotify }` with the writer's own Stripe/Creem key and Spotify app secret/refresh token, sealed with `src/lib/secret-box.js`
- `map`: `{ style: 'auto'|'streets'|'outdoors'|'light'|'dark', places: [{ id, name, address, lat, lng, note, color, link, photo, osm }], view: { lat, lng, zoom, bearing, pitch } | null, showList, connect }` (`src/lib/map.js`); `view: null` fits every place, `connect` draws a trip line through them in order
- `gallerySectionTitle`, `musicSectionTitle`, `shopSectionTitle`, `mapSectionTitle`, `podcastSectionTitle`: optional section titles
- `profileLayout`: `{ mode: 'linear'|'tabs'|'sidebar'|'freeflow', sidebarTabs, canvas }` (`src/lib/profile-layout.js`); `canvas` is the Free-flow canvas: `{ height, background, phone: 'stack'|'fit', items: [{ id, x, y, w, z, r }], groups: [{ id, kind: 'tabs', sections }], strokes: [{ id, points, color, size, front }], notes, stickers }` in a 1000px-wide design space
- `profileTheme`: one of the ids in `src/lib/profile-themes.js` (`default` = Bublr's own look)
- `onboarding`: `{ completedAt | skippedAt, goals }` (private; `toPublicUser` drops it)

**posts**
- `title`, `content`, `excerpt`: post content (HTML from TipTap)
- `slug`: URL-friendly identifier
- `author`: user ID
- `published`: boolean visibility flag
- `lastEdited`: Firestore timestamp
- `searchQueries`: array of tokenized terms for fuzzy search
- `dotColor`: optional custom color for the post (hex string, e.g. `#4D96FF`)
- `shareToken`: optional 48-char hex token for a draft's private link (`/draft/<token>`); never send it to public pages

### Page Structure (`src/pages/`)

- `/` - Landing page with Google sign-in
- `/dashboard` - User's post management (create, edit, list)
- `/dashboard/[pid]` - Post editor with TipTap
- `/dashboard/list` - Reading list
- `/dashboard/settings/*` - "Customize" in the sidebar (Personal, Profile = `customization`, Layout & Theme, the blocks, Advanced, Developer). Everything in the sidebar sits on one left edge, `--sb-gutter` on the `<aside>`
- `/dashboard/settings/advanced` - Theme, export (Markdown + JSON .zip), language, custom domain, delete account
- `/explore` - Global post discovery with search (public; no account needed)
- `/draft/[token]` - A draft shared by private link (SSR, noindex; redirects to the live post once published)
- `/[username]` - User profile page
- `/[username]/[slug]` - Published post view (SSG with ISR)
- `/[username]/shop/[productId]` - A product from a writer's shop (SSR); on a custom domain it's `/shop/[productId]`
- `/dashboard/settings/gallery`, `/music`, `/shop`, `/map` - Editors for the profile blocks
- `/dashboard/podcast` - The show, its episodes and listens, getting listed, import, export. In the main sidebar under Posts, opening into the page's sections (`components/dashboard/podcast-sections.js`: the section ids, shared by the page and the sidebar); `/dashboard/settings/podcast` redirects here
- `/[username]/podcast.xml` - The writer's podcast feed (SSR)
- `/dashboard/settings/layout` - Layout & Theme: layout cards, "Mix two layouts", the Free-flow canvas editor, profile theme and the dashboard's own palette
- `/dashboard/admin` (+ `/posts`, `/writers`, `/activity`) - The owner's admin console (see Admin console below). Only the owner sees the sidebar link (`g a`)
- `/onboarding` - New sign-ups land here (Atutsugi's animated one-question-per-screen flow): name + `bublr.life/` address, face, what goes in the home, layout + colours, "your home is ready"

### Important Patterns

**Layout Pattern**: Pages use `getLayout` function for per-page layouts:
```javascript
PageComponent.getLayout = function PageLayout(page) {
  return <Container>{page}</Container>
}
```

**Firebase Hooks**: Uses `react-firebase-hooks` for real-time data:
- `useAuthState(auth)` for authentication state
- `useDocumentData`, `useCollectionData` for Firestore queries

**Search**: Client-side fuzzy search with Levenshtein distance in `src/lib/db.js`, scored over the 100 most recently edited published posts.

**Sitemaps**: `src/lib/sitemap.js` builds `/sitemap.xml` for bublr.life and, through `siteSitemapXml` (`site-pages.js`), for each writer's domain. It lists only URLs that answer 200 and are their own canonical URL: published posts in the writer's `posts` list (a slug belongs to the first post that has it, as on the post page), no takedowns, no suspended writers, no writer with a `liveSite` (their domain's sitemap lists them), and shop products only through `listedProducts`. Bublr's own pages are `staticEntries`; add new public pages there. URLs use the Bublr host the sitemap was requested on (Vercel currently redirects bublr.life to www.bublr.life, and URLs that redirect don't count). The data comes from `getWritersWithPublishedPosts` in `db.js`: one query for published posts, then each author's document. The site-wide feeds use it too. Never read the whole `users` collection for these; that took 90 s per regeneration. If Firestore fails, the page answers 503 with `Retry-After`, never a shortened sitemap.

**API route auth**: API routes run the Firebase *client* SDK (no admin credentials), so they must verify who is calling. The browser sends the Firebase ID token with `authedFetch` (`src/lib/authed-fetch.js`), and routes check it with `requireAuth(req, res)` / `requireSelf(req, res, claimedUserId)` from `src/lib/server-auth.js`. Never trust a `userId` from the request body. Shared-secret routes use `hasSharedSecret`. The public developer API (`/api/v1/*`) authenticates with `bublr_sk_` API keys instead (`src/lib/api-auth.js`).

**Public page props**: Everything in `getServerSideProps`/`getStaticProps` props is public. Pass users through `toPublicUser` / `toPostAuthor` and posts through `toPublicPost` (`src/lib/public-user.js`); never pass a raw user document.

**Rendering post HTML**: Always use `sanitizePostHtml` (`src/lib/sanitize-post.js`). It keeps what the editor produces (callouts, task lists, highlights) and marks links `nofollow ugc`. Inline JSON-LD goes through `safeJsonLd` (`src/lib/escape.js`).

**Uploaded images**: `uploadToCloudinary` (`src/lib/utils.js`) passes addresses through `browserImage` (`src/lib/image-url.js`), which asks Cloudinary for HEIC/HEIF/TIFF uploads as `.jpg`, since only Safari shows those formats. `sanitizePostHtml` does the same for images in older posts. New upload paths must use it too.

**Publishing**: `setPostPublished` in `src/lib/publishing.js` runs moderation and, on the first successful publish only, notifies followers and emails subscribers. Both `/api/posts/publish` (dashboard) and `/api/v1/posts` (API) call it directly.

**Editor sync**: TipTap reads `content` once, so `/dashboard/[pid]` pushes changes made elsewhere (another tab or device, the API) into the open editors with `fieldsToRefresh` / `refreshEditor` (`src/lib/editor-sync.js`). Text typed there and not saved, or refused by the server, is never replaced. Anything that sets an editor's content without `onUpdate` must also set `typedRef.current[field]`. Leaving during autosave's 1.5 s pause saves at once (unmount, tab hidden), and `beforeunload` asks only while `hasUnsavedWords` is true; deleting the post sets `deletingRef` so none of that runs.

**Draft sharing**: `POST /api/posts/share` (`{ postId, enabled }`, author only) sets or deletes `shareToken`; `getSharedDraft` in `src/lib/draft-share.js` returns only what the `/draft/[token]` page shows. `toPublicPost` strips the token.

**Account deletion**: `POST /api/account/delete` (`{ confirm: "delete my account" }`) needs a sign-in from the last 10 minutes (`auth_time`), refuses while a subscription would renew, then runs `deleteAccountData` in `src/lib/delete-account.js`. Anything new that stores a writer's data (a collection, or their uid in someone else's document) must be removed there too. The browser deletes the Firebase sign-in record afterwards.

**Admin console**: `/dashboard/admin` is for the owner only: `OWNER_UIDS` in `src/lib/admin/access.js` (one uid, in code on purpose; no env var widens it). Every `/api/admin/*` route starts with `requireOwner` (`src/lib/admin/guard.js`): verified ID token, owner uid, and `auth_time` within 12 hours (10 minutes for deleting); anyone else gets a plain 404, failures are rate-limited per address (a token naming the owner is always checked), responses are `no-store`. The browser reads one snapshot of every post and writer (`/api/admin/snapshot`, summaries from `src/lib/admin/summaries.js`, no secrets, cached 15 s per instance) and searches/sorts it client-side (`src/lib/admin/overview.js`); side panels load one post or writer (`details.js`). Actions are in `src/lib/admin/actions.js`: posts `live | unpublish | takedown | restore | unshare | check | delete` (bulk, up to 200; `check` up to 20) and edits to title/slug/excerpt/colour (stored escaped, like the editor); writers `suspend | unsuspend | unpublish-all | profile | reset-photo | delete`. Takedowns (`takenDownAt`…`takedownSig`), suspensions (`suspended`…`suspensionSig`) and the holds a suspension puts on live posts (`heldBySuspension` + `holdSig`) are HMAC-signed (`src/lib/admin/marks.js`) because anyone can write those fields; only signed marks count. Use `isSuspended(user)` / `isTakenDown(post, id)`: `setPostPublished`, the profile pages (404), draft links, the shop (`hasVerifiedShopAccess`) and podcast import honour them; unsuspending restores only posts that suspension signed a hold for. The fields are private (`public-user.js`, `SERVER_MANAGED_USER_FIELDS`). Each action is logged to `adminLog` (`src/lib/admin/audit.js`), sealed with `secret-box` and bound to its document id, time and subjects, with keyed hashes of the writers it touched so `deleteAccountData` can remove them. The UI is `src/components/admin/*`, built from the dashboard's own parts; post content is edited in the normal editor (`/dashboard/<id>` opens any post).

**Creem billing**: `src/lib/creem.js` calls Creem's REST API with `fetch` (start a checkout, open the billing portal); there is no SDK. `/api/subscription/webhook` checks and reads deliveries with `validateEvent` from `src/lib/creem-webhook.js` (hex HMAC-SHA256 of the raw body in the `creem-signature` header) and answers 200 to everything it has no use for, because Creem retries anything else. Creem has no cancel-at-period-end flag: status `scheduled_cancel` or `canceled` sets `cancelAtPeriodEnd`, and access lasts until `currentPeriodEnd`. The record is written in a transaction, and an event older than `lastEventAt` is skipped (Creem retries for up to a day, so deliveries arrive out of order). In Creem, the endpoint URL must be `https://www.bublr.life/api/subscription/webhook` (the bare domain redirects). Events about products other than the custom domain plans are acknowledged and ignored, so the Creem store can be shared with other apps.

**Profile blocks (Gallery, Music, Shop)**: `src/components/blocks/` holds the profile sections ported from jeremybosma.nl (no licence on that repo; credited in each file). They share `tokens.js` (the reference's palette mapped onto Bublr's profile colours, its `cubic-bezier(0.32, 0.72, 0, 1)` easing, and the view-transition CSS in `<BlockStyles />`). Morphs use `document.startViewTransition` with `flushSync`; browsers without it just swap state. `navigateWithTransition` (`vt-navigation.js`) wraps `router.push` for the shop's grid-to-product morph and tells `PageTransition` to skip its GSAP fade for that one navigation. Section order goes through `withBlockSections` (`src/lib/profile-sections.js`), which slots the block sections into older saved orders (each after the block section before it, so Map lands after Shop). The profile editor (`profile-settings-modal.js`) must never write these fields; they're in `SERVER_MANAGED_USER_FIELDS`.

**Profile map**: `src/components/blocks/map/map-block.js` draws the writer's places with MapLibre GL (BSD fork of Mapbox GL JS v1, so the controls, marker and popup are Mapbox's) on OpenStreetMap data, with Mapbox's UI: navigation/compass, geolocate, fullscreen, scale, compact attribution, cooperative gestures (off in the editor and in fullscreen), a geocoder laid out like `mapbox-gl-geocoder` and a basemap picker (`map-controls.js`, rendered into MapLibre control slots through `PortalControl` portals), plus a store-locator list that becomes a sidebar in fullscreen. MapLibre (~1 MB) is `import()`ed only when the block nears the viewport. The basemap styles are written in `src/lib/map-style.js` (Streets/Outdoors/Light/Dark palettes after Mapbox's, globe projection, sky, 3D buildings) on the OpenMapTiles schema served by OpenFreeMap (`tiles.openfreemap.org`, no key, also serves the Noto Sans glyphs); no sprite is loaded, POI icons are drawn on a canvas in `map-icons.js` when MapLibre asks for `poi-<base>-<group>` etc. Search is Photon (`photon.komoot.io`, OpenStreetMap, allows search-as-you-type): the editor searches the world and reverse-geocodes dropped pins; visitors' search only filters the writer's own places, client-side. Both hosts are in the CSP `connect-src`; the map's worker needs `worker-src blob:`; geolocate needs `geolocation=(self)`. Some networks and browser filters can't reach `tiles.openfreemap.org`, so `next.config.js` rewrites `/map-tiles/*` to it and `/map-search/*` to Photon: the map's `transformRequest` switches to `/map-tiles` when the TileJSON fails or hasn't arrived in 8 s (remembered in `localStorage` for 3 days), `fetchPhoton` retries search through `/map-search`, and if both routes fail the map says so with a retry button instead of showing an empty globe. Photon URLs use `/api?` (no slash), since `trailingSlash: false` would redirect `/map-search/api/`. The Dark basemap is a night palette (navy, coloured POIs, stars behind the globe), not Mapbox's flat grey. Popups are built with `textContent` only. `npm test` validates every style with `@maplibre/maplibre-gl-style-spec`.

**Podcasts**: an episode is a post with `post.audio` (`normalizeAudio` in `src/lib/podcast.js`: `{ url, type, size, duration, kind, image, season, number, episodeType, explicit, inFeed, guid, date, chapters, soundbites, transcript: { cues, language, source }, transcriptUrl, chaptersUrl, guests }`), the way Substack does it: the post is the show notes and the episode page, `setPostPublished` emails it (with a Listen button; `post.emailSubscribers === false` makes it web-only) and `inFeed: false` makes it a narrated post that stays out of the feed. `post.podcastStats` holds download counts (private). Transcripts are stored compactly as `cues` (one `start\tend\tspeaker\ttext` line per cue, `src/lib/podcast-transcript.js`, which also reads/writes VTT, SRT, Podcasting 2.0 JSON and HTML). The feed (`src/lib/podcast-feed.js`, server only) is RSS 2.0 + itunes + Podcasting 2.0 (transcripts, JSON and Podlove chapters, person, funding, guid, locked, txt, alternateEnclosure for video); enclosures go through `/api/podcast/e/<postId>/episode.<ext>`, which counts a download (once per listener per episode per day, bots and range probes ignored, no IP stored) and redirects to the file; non-Apple formats (WAV, WebM recordings) are served as MP3 by Cloudinary. `/api/podcast/transcript/<id>.<vtt|srt|json|html|txt>` and `/api/podcast/chapters/<id>.json` serve published episodes only. Writer routes: `transcribe` (Groq Whisper in 10-minute parts that Cloudinary cuts and shrinks; the browser calls part by part), `assist` (chapters or show notes from the transcript), `extras` (bring an imported episode's transcript/chapters over), `import` (preview a feed) and `import-commit` (episodes become published posts keeping their GUIDs and dates, nobody emailed; respects `podcast:locked`). The profile gets episodes through `withPodcastEpisodes` in `buildProfileProps`. Public pages use Bublr's own parts (the post page's bordered box, byline links, the Music block's rows); the editor's episode settings live in the Post Settings sidebar. Recording (`components/podcast/recorder.js`) can read the post aloud a paragraph per take, then joins the takes into a WAV with chapters from the headings and the post's text as a timed transcript.

**CD style (Podcast and Music)**: `components/blocks/cd-player.js`, ported from the owner's JABP (github.com/solomonshalom/JABP): spin the disc to scrub (faster spins go further; a flick carries on), hold it to stop, tap to play, double-tap for another disc. The rAF loop only runs while the disc moves and is on screen; seeks are throttled. Covers: the track's art printed on a CSS disc, the silver CD (`public/images/disc/cd-silver.webp`), or the writer's upload. Music plays Apple's previews (`/api/music/preview` looks up older picks). JABP's second disc image is a scan of a commercial album and was deliberately not brought over.

**Secrets in user documents**: user documents are readable by anyone, so writers' secrets (payment keys, Spotify client secret and refresh token, buyer details on orders, digital download links) are sealed with `seal`/`open` from `src/lib/secret-box.js` (AES-256-GCM keyed by `INTEGRATIONS_SECRET`, bound to `<uid>:<purpose>` so a copied value won't open elsewhere). `toPublicUser` strips `integrations`, `shopOrders`, `shopGrant` and the raw `shop`; products go to pages through `shopProducts`.

**Shop trust**: user documents can also be *written* without signing in (server routes use the unauthenticated client SDK, so the rules must allow it). So the shop never trusts plain fields: `src/lib/shop-trust.js` checks `shopGrant` (HMAC the subscription webhook writes over the Pro + Shop subscription; `hasVerifiedShopAccess`), `shop.sig` (HMAC over the catalogue written by `PUT /api/shop/products`; `trustedProducts`), and a signature on each cached Creem product ID. Use these on the server, never `hasActiveShopAccess`/`shop.products` directly. Orders store only a hash of the checkout ID (the ID works like a receipt); checkout-complete compares the amount and currency actually paid with `bublr_amount`/`bublr_currency` in the checkout metadata. Only Stripe restricted keys (`rk_`) are accepted. With a test key (`mode: 'test'`) only the signed-in writer can buy.

**Shop payments**: buyers pay the writer directly. `src/lib/shop-payments.js` talks to Stripe (Checkout Sessions with inline prices; a restricted key with "Checkout Sessions: Write" is enough) or Creem (digital only: Creem doesn't allow physical goods; one Creem product is created per item and price and cached in `integrations.payments.creemProducts`) with the writer's own key. `/api/shop/checkout` takes the price from the saved product, never the request. `/api/shop/checkout-complete` asks the provider whether the checkout was paid and records the order once (transaction), then emails the writer (`sendShopOrderEmail`). The shop needs the Pro + Shop plan (`hasActiveShopAccess`); `/api/subscription/upgrade` moves a renewing Pro subscription to it via Creem's upgrade endpoint (the Creem key needs subscriptions write).

**Spotify ("live" music)**: each writer creates their own Spotify app (development mode allows the owner, who must have Premium) and pastes its Client ID/Secret; `/api/integrations/spotify/connect` checks them with a client-credentials call, seals the secret and returns the authorize URL with a signed `state`; `/callback` stores the sealed refresh token. `/api/music/now-playing?user=` is public and returns only titles, artists, covers and links (cached 15s per writer). `invalid_grant` marks the connection `expired` so settings shows Reconnect. The redirect URI is `${NEXT_PUBLIC_BASE_URL}/api/integrations/spotify/callback` (override with `SPOTIFY_REDIRECT_BASE`).

**Profile layouts**: `src/pages/[username]/index.js` builds the intro (`introNode`), each section (`renderSection(type, { divider })`) and the footer once, then arranges them by `profileLayout.mode`: One page (the original markup, unchanged), Tabs (`components/layouts/profile-tabs.js`; panels stay in the HTML, `#section` opens a tab), Sidebar (`profile-sidebar.js`; CSS-only switch to a sticky tab row under 960px; `sidebarTabs` = Sidebar + Tabs) or Free-flow (`freeflow-canvas.js`; under 1040px the canvas stacks in reading order with pure CSS, or shrinks with `phone: 'fit'`). A home with nothing in it renders as One page with `EmptyHome` (owner-only next steps). The canvas editor (`freeflow-editor.js`) is rendered through `<Profile embedded renderCanvas>` with props from `/api/profile/me`, so it shows the real sections; its toolbar is portaled outside the themed profile. Everything draggable must also work with buttons (nudge, wider/narrower, tilt) and the dashboard's single-key shortcuts are off while an `aria-modal` editor is open.

**Profile props**: `buildProfileProps(user, { hostWithoutPort, forceCustomDomain })` in `src/lib/profile-props.js` is the one place that turns a user record into profile-page props (used by `[username]`, the custom-domain home page and `/api/profile/me`). Posts reach the page as `{ id, slug, title, preview, lastEdited, dotColor }` only (`toProfilePosts`); never ship post HTML or `html-to-text` to the profile.

**Themes and palettes**: profile themes come from 1PM Workout's palettes (`src/lib/profile-themes.js`); `paletteVars()` sets the app tokens plus `--pf-*`, which `components/blocks/tokens.js` reads with the old values as fallbacks, so blocks follow a theme. A writer's theme is on all their public pages: `<ProfileThemeStyle themeId>` (`components/profile-theme-style.js`: palette on `<html>`, fonts, browser bar colour) on the profile, posts/episodes (`theme` prop from `getStaticProps`; fonts the writer hasn't chosen come from the theme), shared drafts and shop products, on bublr.life and custom domains. Palettes are pure CSS keyed on `data-theme` (`themePageCss`/`themeScopeCss`), never on JS `isDark`, so a theme's dark palette is there on the first paint; on the profile, themed colours are `var(--grey-*)`. The theme fonts are allowed by `sanitizeFontFamily` (`THEME_FONT_FAMILIES`). `_app`'s `theme-color` metas are keyed (`theme-color-light`/`-dark`) so pages can replace them. The dashboard palette is per device (`localStorage['bublr-palette']`, `src/lib/palette.js`) and applies only on `/dashboard` and `/onboarding` (`data-palette` on `<html>`, set before paint by the script in `_document.js`); never on profiles.

**Avatars and hand font**: generated faces are DiceBear `dylan` on Bublr's palette (`avatarUrl()` in `src/lib/avatar.js`); use it for any fallback avatar. The one handwritten face is Gochi Hand (`src/lib/hand-font.js`; pass the text to `handFontHref()` to load only those letters).

**Speed rules**: public pages must not load Firebase up front. Use `useLazyAuth({ onlyIfSignedInBefore: true })` (`src/lib/lazy-auth.js`) and `await import('../lib/firebase')` inside handlers; `authedFetch` already imports Firebase lazily, and `lib/firebase.js` keeps the `bublr-signed-in` hint up to date. Blocks and the bigger layouts are `next/dynamic` imports. SSR profiles send `Cache-Control: public, s-maxage=20, stale-while-revalidate=3600` (`setProfileCacheHeaders`), the main-domain home page an hour; Vercel's CDN keys on the host, so custom domains never share entries. Because of stale-while-revalidate the first visit after a quiet spell gets the old copy, so profile and shop responses carry `Vercel-Cache-Tag: writer-<uid>` (`src/lib/cdn-cache.js`), and `POST /api/profile/refresh` (signed in; the Layout & Theme page calls it after each save) deletes that tag through Vercel's API (`VERCEL_TOKEN`/`VERCEL_PROJECT_ID`, falling back to invalidate). When the writer opens their own profile and it's older than their saved theme/layout/name/bio/photo, `useFreshForOwner` (`src/lib/owner-freshness.js`) refreshes it and reloads past the cache. Dashboard links to a profile add `?v=<time>` to skip the cache; the profile takes `?v=` out of the address bar once loaded. Firestore uses `experimentalAutoDetectLongPolling` (forcing long polling slowed everyone down). `components/fade-in-css.js` is the CSS twin of `fade-in.js` for pages that shouldn't load framer-motion.

**Timestamps**: Read `lastEdited` with `toMillis` (`src/lib/timestamps.js`). Older API-created posts stored `{ _seconds }` maps; write `firebase.firestore.Timestamp` values.

**Reserved usernames**: Any new top-level page must be added to `src/lib/reserved-usernames.js` (a test enforces this).

**Custom domains**: `next.config.js` rewrites every host that isn't Bublr's (`APP_HOSTS`/`APP_HOST_SUFFIXES`, plus `NEXT_PUBLIC_APP_HOSTS` and the `NEXT_PUBLIC_BASE_URL` host; keep the lists in step with `src/lib/custom-domains.js`, a test checks) to `src/pages/_sites/[site]/*` with `has: host` `beforeFiles` rewrites. Paths with a dot, `/_next`, `/api`, `/images` and the map proxies are left alone. There the writer's home is `/`, posts are `/<slug>`, the shop is `/shop/<id>`, plus `feed.xml` (also `rss.xml`/`atom.xml`), `sitemap.xml`, `robots.txt` and `podcast.xml`; `/<name>/…` 308s to the short path and Bublr's own routes (`APP_ROUTES`) go to bublr.life. Those pages reuse `Profile`, `Post` (its `getStaticProps`, URLs moved with `rebaseUrls`) and `ProductPage`, and call `loadSite(ctx, path)` (`src/lib/site-pages.js`), which handles every state: a www twin 308s to the primary domain, a paused domain (subscription ended) 307s to the same page on bublr.life, a pending one shows "almost ready" (503), and an unknown host 307s to bublr.life. `resolveHost` (`src/lib/custom-domains-server.js`, server-only: it imports `dns`, so never import it from anything a client component imports) finds the writer by `customDomain.domain` with a 30 s per-instance cache. Vercel verifies domains per project, not per writer, and user docs are world-writable *and deletable*, so the only thing an attacker can't fake is the domain's DNS: a claim is signed (`sig`, the only thing that routes a domain) only when the domain has the writer's own TXT record, `_bublr.<domain>` = `ownershipToken(uid, domain)`. `claimSig` marks a claim `connectDomain` accepted; connecting a domain another account holds, or one already on the Vercel project that isn't the caller's, needs that TXT record first (`takeover`). Vercel is only ever asked to change a host from the caller's own trusted claim (`claimStanding`, `releasableHosts`), and `isManageableHost` refuses Bublr's own hosts outright. Claims verified by the old code (`'legacy'`) route until `LEGACY_ROUTING_ENDS` (2027-01-01) when Vercel shows the domain was attached before `LEGACY_CLAIM_CUTOFF`; they're signed once their TXT record is in (Customize → Advanced asks for it, and `setup-nudge.js` on the Posts page reminds them through `src/lib/domain-nudge.js`; after the date the domain has to be removed and connected again). Changing `INTEGRATIONS_SECRET` unsigns every claim, so every custom domain stops until its writer presses Check again (their TXT record re-signs it). `refreshDomain` (behind `/api/domain/verify`, which the dashboard polls while a domain isn't live) asks Vercel, reads DNS straight from the domain's nameservers (DNS-over-HTTPS as fallback) and fetches `https://<domain>/api/domain/ping`, all in parallel with time limits. Then `diagnose` (pure, in `custom-domains.js`) turns what it found into per-record states and fixes: wrong or extra A records, AAAA records (Vercel has no IPv6), Cloudflare's proxy, CNAMEs with the domain glued on, names typed in full, CAA records without Let's Encrypt. `detectProvider` names about 30 DNS providers with their steps. Recommended A/CNAME values come from Vercel's `recommendedIPv4`/`recommendedCNAME` (project-specific), never from `aValues`/`cnames` (those are the current records). Use `liveSite(user)` for a writer's canonical URLs (feeds, profile `user.site`); it's null unless the claim is signed and the subscription active. On writers' domains HSTS is sent without `includeSubDomains`. The dashboard UI is `components/custom-domain/custom-domain-settings.js` (inside Customize → Advanced); `site-notice.js` is the 404 and "almost ready" page on writers' domains.

**Legal pages**: `/terms` and `/privacy` share `components/legal/legal-page.js`; their facts (date, operator, contact, services, browser storage keys) are in `src/lib/legal.js`. A feature that sends personal data somewhere new, takes new data or adds a `localStorage` key must update the Privacy Policy and `LEGAL_UPDATED` (`test/unit/legal.test.mjs` checks keys and hosts). Never promise in these pages something the code doesn't do. Umami visits pass through `scrubAddress` (`src/lib/analytics-scrub.js`) so draft links and checkout ids aren't recorded; add any new secret URL parameter there.

### Environment Variables

Required in `.env.local`:
- Firebase config (see `src/lib/firebase-config.js`)
- `CLOUDINARY_CLOUD_NAME` - Cloudinary cloud name for image/video uploads
- `CLOUDINARY_API_KEY` - Cloudinary API key
- `CLOUDINARY_API_SECRET` - Cloudinary API secret (server-side only; used by `/api/cloudinary-sign` to sign direct uploads)
- `GROQ_API_KEY` - Groq API key for AI content moderation
- `MODERATION_SECRET_KEY` - Secret key for moderation API endpoints
- `RESEND_API_KEY` - Resend API key for newsletter email notifications
- `UNSUBSCRIBE_SECRET` - (Optional) Signs newsletter unsubscribe links (falls back to `RESEND_API_KEY`)
- `RESEND_FROM_EMAIL` - (Optional) Sender email for newsletters (default: `Bublr <notifications@bublr.life>`)
- `NEXT_PUBLIC_BASE_URL` - (Optional) Base URL for the app (default: `https://bublr.life`)

**Custom Domain Feature (Creem + Vercel):**
- `CREEM_API_KEY` - Creem API key (Settings → API keys; needs Checkouts and Customers read/write). A `creem_test_` key uses the test API
- `CREEM_CUSTOM_DOMAIN_PRODUCT_ID` - Product ID for the $2/month custom domain subscription
- `CREEM_CUSTOM_DOMAIN_YEARLY_PRODUCT_ID` - (Optional) Product ID for the yearly plan, so its webhook events are recognised
- `CREEM_WEBHOOK_SECRET` - Signing secret of the Creem webhook endpoint
- `CREEM_SHOP_PRODUCT_ID` - Product ID of the $3/month Pro + Shop plan (custom domain + shop). Moving a Pro subscriber to it (`/api/subscription/upgrade`) needs a `CREEM_API_KEY` that may write subscriptions

**Profile blocks:**
- `INTEGRATIONS_SECRET` - At least 32 random characters. Seals writers' payment keys, Spotify tokens, order buyer details and download links. Changing it makes everything already sealed unreadable (writers reconnect)
- `SPOTIFY_REDIRECT_BASE` - (Optional) Base URL for the Spotify callback, if it must differ from `NEXT_PUBLIC_BASE_URL`
- `VERCEL_TOKEN` - Vercel API token for domain management
- `VERCEL_PROJECT_ID` - Your Vercel project ID
- `VERCEL_TEAM_ID` - (Optional) Vercel team ID if using team account
- `NEXT_PUBLIC_APP_HOSTS` - (Optional) comma-separated extra hosts that serve Bublr itself (any other host is treated as a writer's custom domain). bublr.life, www.bublr.life, *.bublr.life, *.vercel.app and localhost are built in
- `VERCEL_API_BASE` - (Tests only) a stand-in for `https://api.vercel.com`
