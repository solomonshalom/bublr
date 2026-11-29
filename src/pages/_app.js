import 'modern-normalize'
import Head from 'next/head'
import { ThemeProvider } from 'next-themes'
import { Global, css } from '@emotion/react'
import { IdProvider } from '@radix-ui/react-id'
import { useRouter } from 'next/router'
import { I18nProvider } from '../lib/i18n'
import { SmoothScrollProvider } from '../components/smooth-scroll'
import { PageTransition } from '../components/page-transition'
import ComebackBanner from '../components/comeback-banner'
import PaletteStyles from '../components/palette-styles'
import { useEffect, useState } from 'react'
import { applyPalette, paletteApplies, readPalette } from '../lib/palette'
import { getProfileTheme, themeFontHref } from '../lib/profile-themes'
import { useStylesheet } from '../lib/use-stylesheet'

const App = ({ Component, pageProps }) => {
  const getLayout = Component.getLayout || ((page) => page)
  const router = useRouter()

  // The dashboard's look (Customize → Layout & Theme), only on app pages
  const [paletteFont, setPaletteFont] = useState(null)
  useStylesheet(paletteFont)
  useEffect(() => {
    const id = readPalette()
    applyPalette(id, router.pathname)
    setPaletteFont(paletteApplies(router.pathname) ? themeFontHref(getProfileTheme(id)) : null)
  }, [router.pathname])

  // The "we're making a comeback" banner rides on top of the public site only:
  // the dashboard has its own fixed chrome, /comeback is where the banner points,
  // and writer-owned custom domains aren't ours to announce on.
  const onCustomDomain = Boolean(
    pageProps?.customDomainUser || pageProps?.user?.isCustomDomain || pageProps?.onCustomDomain
  )
  // Writers' own pages (homes, posts, shared drafts, shop items) are theirs,
  // not a place for Bublr's news
  const onWritersPage = /^\/(\[username\]|draft|shop)(\/|$)/.test(router.pathname)
  const showComebackBanner =
    !router.pathname.startsWith('/dashboard') &&
    router.pathname !== '/comeback' &&
    router.pathname !== '/onboarding' &&
    !onWritersPage &&
    !onCustomDomain

  return (
    <>
      <Head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        {/* Keyed: without keys next/head keeps only the last meta of a name. Themed pages replace them (profile-theme-style.js) */}
        <meta key="theme-color-light" name="theme-color" content="#FCFCFC" media="(prefers-color-scheme: light)" />
        <meta key="theme-color-dark" name="theme-color" content="#171717" media="(prefers-color-scheme: dark)" />
        <link rel="icon" href="/favicon.ico" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500&display=swap"
          rel="stylesheet"
        />
        {/* SEO Meta Tags */}
        <meta name="author" content="Bublr" />
        <meta name="robots" content="index, follow, max-image-preview:large" />
        <meta httpEquiv="Content-Language" content="en" />
        
        {/* Open Graph default fallback values */}
        {!router.pathname.includes('[') && (
          <>
            <meta property="og:site_name" content="Bublr" />
            <meta property="twitter:site" content="@bublr" />
            <meta property="og:locale" content="en_US" />
          </>
        )}
      </Head>
      <Global
        styles={css`
          :root {
            --grey-1: #fcfcfc;
            --grey-2: #c7c7c7;
            --grey-3: #6f6f6f;
            --grey-4: #2e2e2e;
            --grey-5: #171717;
            --text: #2B3044;
            --line: #BBC1E1;
            --line-active: #275EFE;
            --code-bg: #f5f5f5;
            --code-text: #374151;
            --border: rgb(222, 223, 223);

            /* Dashboard system tokens (chord.so-inspired, Bublr-toned) */
            --muted: #f6f6f6;
            --accent-bg: rgba(0, 0, 0, 0.025);
            --accent-bg-strong: rgba(0, 0, 0, 0.05);
            --sidebar-bg: rgba(0, 0, 0, 0.018);
            --border-dashed: rgba(0, 0, 0, 0.16);
            --sidebar-width: 17rem;
            --page-header-height: 3.25rem;

            /* Chord.so iris accent (Radix iris scale) */
            --accent: #5b5bd6;
            --accent-hover: #4747b8;
            --accent-soft: rgba(91, 91, 214, 0.08);
            --accent-soft-strong: rgba(91, 91, 214, 0.14);
            --accent-border: rgba(91, 91, 214, 0.32);
            --accent-foreground: #5b5bd6;

            /* Green — used for "on" toggle states (Radix green-9) */
            --green: #30a46c;
            --green-hover: #2b9a66;
            --green-border: #2b9a66;
            --green-soft: rgba(48, 164, 108, 0.1);

            /* Chord elevation tokens (chord.so design language) */
            --chord-shadow-sm: 2px 2px 4px rgba(0, 0, 0, 0.02), 0 1px 2px rgba(0, 0, 0, 0.03);
            --chord-shadow-md: 0 4px 16px 0 rgba(0, 0, 0, 0.06), 0 1.5px 6px 0 rgba(0, 0, 0, 0.04);
          }

          [data-theme='dark'] {
            --grey-1: #171717;
            --grey-2: #2e2e2e;
            --grey-4: #c7c7c7;
            --grey-5: #fcfcfc;
            --code-bg: #262626;
            --code-text: #e5e7eb;
            --border: rgba(255, 255, 255, 0.15);

            /* Dashboard system tokens (dark) */
            --muted: #1c1c1c;
            --accent-bg: rgba(255, 255, 255, 0.035);
            --accent-bg-strong: rgba(255, 255, 255, 0.06);
            --sidebar-bg: rgba(255, 255, 255, 0.022);
            --border-dashed: rgba(255, 255, 255, 0.18);

            /* Chord.so iris accent (dark) */
            --accent: #9b9ef0;
            --accent-hover: #b1b4f5;
            --accent-soft: rgba(155, 158, 240, 0.1);
            --accent-soft-strong: rgba(155, 158, 240, 0.18);
            --accent-border: rgba(155, 158, 240, 0.35);
            --accent-foreground: #b1b4f5;

            /* Green (dark) */
            --green: #3dd68c;
            --green-hover: #46d68c;
            --green-border: #2b9a66;
            --green-soft: rgba(61, 214, 140, 0.15);

            /* Chord elevation tokens (dark) */
            --chord-shadow-sm: 2px 2px 4px rgba(0, 0, 0, 0.2), 0 1px 2px rgba(0, 0, 0, 0.3);
            --chord-shadow-md: 0 4px 16px 0 rgba(0, 0, 0, 0.35), 0 1.5px 6px 0 rgba(0, 0, 0, 0.25);
          }

          *,
          *::before,
          *::after {
            margin: 0;
            padding: 0;
          }

          /* Global cursor policy — interactive elements get the hand cursor */
          button,
          a,
          summary,
          label[for],
          select,
          [role='button'],
          [role='link'],
          [role='tab'],
          [role='menuitem'],
          [role='option'],
          [role='checkbox'],
          [role='radio'],
          [role='switch'],
          [data-clickable='true'] {
            cursor: pointer;
          }

          button:disabled,
          [aria-disabled='true'],
          [disabled] {
            cursor: not-allowed;
          }

          input[type='text'],
          input[type='email'],
          input[type='password'],
          input[type='search'],
          input[type='url'],
          input[type='number'],
          input[type='tel'],
          textarea,
          [contenteditable='true'] {
            cursor: text;
          }

          /* Hide scrollbar globally while keeping scroll functionality */
          * {
            scrollbar-width: none; /* Firefox */
            -ms-overflow-style: none; /* IE and Edge */
          }

          *::-webkit-scrollbar {
            display: none; /* Chrome, Safari, Opera */
          }

          html {
            font-size: 100%;
            color: var(--grey-4);
          }

          /* App-wide: images (including avatars) never carry a background fill */
          img {
            background: transparent;
          }

          /* Settings sub-page slicing — when a parent has data-settings-active set,
             only descendants whose data-settings-section matches are shown. Used by
             /dashboard/settings/[section] to drill into Personal/Customization/Advanced
             without splitting the 5000-line ProfileEditor render. */
          [data-settings-active] [data-settings-section] {
            display: none;
          }
          [data-settings-active='personal'] [data-settings-section='personal'],
          [data-settings-active='customization'] [data-settings-section='customization'],
          [data-settings-active='advanced'] [data-settings-section='advanced'] {
            display: block;
          }

          /* PFP/avatar transparency: hide baked-in dark bg pixels in dark mode by
             blending lighter pixels through. Light mode keeps default rendering. */
          [data-theme='dark'] [data-pfp='true'] img,
          [data-theme='dark'] img[data-pfp='true'],
          [data-theme='dark'] img[alt='Profile'],
          [data-theme='dark'] img[alt='Profile picture'],
          [data-theme='dark'] img[alt='Avatar preview'] {
            mix-blend-mode: lighten;
          }

          body {
            background: var(--grey-1);
            font-family: 'Inter', sans-serif;
          }

          h1,
          h2,
          h3,
          h4,
          h5,
          h6 {
            color: var(--grey-5);
            font-weight: 500;
          }

          @media (max-width: 420px) {
            html {
              font-size: 90%;
            }
          }

          // Proesemirror
          .ProseMirror-focused {
            outline: none;
          }

          .ProseMirror .is-editor-empty:first-of-type::before {
            content: attr(data-placeholder);
            float: left;
            color: inherit;
            opacity: 0.5;
            pointer-events: none;
            height: 0;
          }

          .ProseMirror img {
            max-width: 100%;
            height: auto;
          }

          .ProseMirror img.ProseMirror-selectednode {
            box-shadow: 0 0 1rem var(--grey-2);
          }

          /* Tippy.js Slash Command Theme (chord.so-aligned) */
          .tippy-box[data-theme~='slash-command'] {
            background-color: var(--grey-1);
            border: 1px solid var(--border);
            border-radius: 8px;
            box-shadow: 0 6px 24px rgba(0, 0, 0, 0.1), 0 1px 2px rgba(0, 0, 0, 0.04);
            font-family: 'Inter', sans-serif;
            min-width: 260px;
            max-width: 320px;
            max-height: none;
            overflow: visible;
          }

          .tippy-box[data-theme~='slash-command'] .tippy-content {
            padding: 0;
            max-height: 260px;
            overflow-y: auto;
            overflow-x: hidden;
          }

          [data-theme='dark'] .tippy-box[data-theme~='slash-command'] {
            box-shadow: 0 8px 32px rgba(0, 0, 0, 0.4), 0 1px 2px rgba(0, 0, 0, 0.2);
          }

          /* ProseMirror Gapcursor */
          .ProseMirror-gapcursor {
            position: relative;
          }

          .ProseMirror-gapcursor:after {
            content: '';
            display: block;
            position: absolute;
            top: -2px;
            width: 20px;
            border-top: 1px solid var(--grey-4);
            animation: ProseMirror-gapcursor-blink 1.1s steps(2, start) infinite;
          }

          @keyframes ProseMirror-gapcursor-blink {
            to {
              visibility: hidden;
            }
          }

          /* Placeholder styles for TipTap */
          .ProseMirror p.is-editor-empty:first-of-type::before {
            content: attr(data-placeholder);
            float: left;
            color: var(--grey-3);
            pointer-events: none;
            height: 0;
          }

          /* Reduced motion support */
          @media (prefers-reduced-motion: reduce) {
            *, *::before, *::after {
              animation-duration: 0.01ms !important;
              animation-iteration-count: 1 !important;
              transition-duration: 0.01ms !important;
            }
          }

          /* Lenis smooth scroll */
          html.lenis {
            height: auto;
          }

          .lenis.lenis-smooth {
            scroll-behavior: auto !important;
          }

          .lenis.lenis-smooth [data-lenis-prevent] {
            overscroll-behavior: contain;
          }
        `}
      />
      <PaletteStyles />
      <IdProvider>
        <I18nProvider>
          <ThemeProvider defaultTheme="system" attribute="data-theme" enableSystem={true} storageKey="theme" disableTransitionOnChange>
            <SmoothScrollProvider>
              {/* Sits outside PageTransition so it doesn't fade on every navigation */}
              {showComebackBanner && <ComebackBanner />}
              {/* Dashboard owns its own scoped fade (only animates main area, not sidebar) */}
              {router.pathname.startsWith('/dashboard') ? (
                getLayout(<Component {...pageProps} />, pageProps)
              ) : (
                <PageTransition>
                  {getLayout(<Component {...pageProps} />, pageProps)}
                </PageTransition>
              )}
            </SmoothScrollProvider>
          </ThemeProvider>
        </I18nProvider>
      </IdProvider>
    </>
  )
}

export default App