/** @jsxImportSource @emotion/react */
import Head from 'next/head'
import { css } from '@emotion/react'
import { safeJsonLd } from '../lib/escape'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/router'
import { getUserByName } from '../lib/db'
import { buildProfileProps } from '../lib/profile-props'
import { setProfileCacheHeaders } from '../lib/profile-posts'
import { useLazyAuth, readSignedInHint } from '../lib/lazy-auth'
import { accentFontHref } from '../lib/accent-font'

import meta from '../components/meta'
import Spinner from '../components/spinner'
import HomeHero, { HERO_PHRASES } from '../components/home-hero'
import { FadeInGroup, FadeInItem } from '../components/fade-in-css'

// Static schema objects for homepage (defined at module level for SSR compatibility)
const SITE_URL = 'https://bublr.life'
const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': `${SITE_URL}/#organization`,
  'name': 'Bublr',
  'url': SITE_URL,
  'logo': {
    '@type': 'ImageObject',
    'url': `${SITE_URL}/images/logo.png`,
    'width': 512,
    'height': 512
  },
  'description': 'An open-source, ultra-minimal community for writers to share their thoughts, stories, and ideas without ads or paywalls.',
  'foundingDate': '2024',
  'sameAs': ['https://github.com/solomonshalom/bublr'],
  'contactPoint': {
    '@type': 'ContactPoint',
    'contactType': 'customer support',
    'url': `${SITE_URL}/about`
  }
}

const webSiteSchema = {
  '@context': 'https://schema.org',
  '@type': 'WebSite',
  '@id': `${SITE_URL}/#website`,
  'url': SITE_URL,
  'name': 'Bublr',
  'description': 'An open-source, ultra-minimal community for writers to share their thoughts, stories, and ideas without ads or paywalls.',
  'publisher': { '@id': `${SITE_URL}/#organization` },
  'inLanguage': 'en-US',
  'potentialAction': {
    '@type': 'SearchAction',
    'target': {
      '@type': 'EntryPoint',
      'urlTemplate': `${SITE_URL}/explore?q={search_term_string}`
    },
    'query-input': 'required name=search_term_string'
  }
}

const siteNavigationSchema = {
  '@context': 'https://schema.org',
  '@type': 'SiteNavigationElement',
  'name': 'Main Navigation',
  'hasPart': [
    { '@type': 'SiteNavigationElement', 'name': 'Home', 'url': SITE_URL },
    { '@type': 'SiteNavigationElement', 'name': 'Explore', 'url': `${SITE_URL}/explore` },
    { '@type': 'SiteNavigationElement', 'name': 'Dashboard', 'url': `${SITE_URL}/dashboard` },
    { '@type': 'SiteNavigationElement', 'name': 'About', 'url': `${SITE_URL}/about` }
  ]
}

import dynamic from 'next/dynamic'
import Container from '../components/container'

// Only custom domains render a profile here; everyone else never loads it
const Profile = dynamic(() => import('./[username]/index'))

// Dynamic import PeepWalk - it uses GSAP (heavy) and only renders on home page
// This keeps it out of the initial bundle, improving First Contentful Paint
const PeepWalk = dynamic(() => import('../components/PeepWalk'), {
  ssr: false,
  loading: () => <div style={{ height: '100%', width: '100%', background: 'transparent' }} />,
})
import CTAButton from '../components/cta-button'
import CTAButtonDashboard from '../components/cta-button-dashboard'
import CTAButtonSignOut from '../components/cta-button-signout'

export default function Home({ customDomainUser, organizationSchema: orgSchema, profilePageSchema, newsletterSchema, customFonts, guestbookEntries }) {
  // First-time visitors never download Firebase; returning ones load it once idle
  const { user, loading, auth } = useLazyAuth({ onlyIfSignedInBefore: true })
  const [signedInHint, setSignedInHint] = useState(false)
  const router = useRouter()

  useEffect(() => {
    setSignedInHint(readSignedInHint())
  }, [])

  // The walking crowd fills whatever room is left under the page, up to its
  // full 350px. When there isn't enough room (short windows, the signed-in
  // buttons), it moves below the content instead of covering it.
  const contentRef = useRef(null)
  const [crowd, setCrowd] = useState(null)
  useEffect(() => {
    if (customDomainUser) return undefined
    const measure = () => {
      const el = contentRef.current
      if (!el) return
      const bottom = el.getBoundingClientRect().bottom + window.scrollY
      const room = window.innerHeight - bottom - 32
      setCrowd(room >= 120 ? { fixed: true, height: Math.min(350, Math.round(room)) } : { fixed: false, height: 220 })
    }
    measure()
    // Again once the fade-in has settled and fonts have loaded
    const settle = setTimeout(measure, 700)
    document.fonts?.ready?.then(measure).catch(() => {})
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    if (observer && contentRef.current) observer.observe(contentRef.current)
    window.addEventListener('resize', measure)
    return () => {
      clearTimeout(settle)
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [customDomainUser])

  // If this is a custom domain request, render the Profile component directly
  if (customDomainUser) {
    return (
      <Profile
        user={customDomainUser}
        organizationSchema={orgSchema}
        profilePageSchema={profilePageSchema}
        newsletterSchema={newsletterSchema}
        customFonts={customFonts}
        guestbookEntries={guestbookEntries}
      />
    )
  }

  return (
    <div
      css={css`
        /* Short laptop screens: sit higher so the crowd below never covers the button */
        @media (min-width: 721px) and (max-height: 820px) {
          margin-top: -5rem;
        }
        @media (min-width: 721px) and (max-height: 600px) {
          margin-top: -7.5rem;
        }
      `}
    >
      <div ref={contentRef}>
      <FadeInGroup staggerDelay={0.1}>
        <FadeInItem>
          <div
            css={css`
              margin-top: 0rem;
              margin-bottom: 1.5rem;
              font-size: 4.5rem;
              font-family: "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji", emoji, sans-serif;
              -webkit-font-feature-settings: "liga" off, "calt" off;
              font-feature-settings: "liga" off, "calt" off;

              @media (max-width: 720px) {
                margin-bottom: 1.5rem;
              }
            `}
          >
            🍱
          </div>
        </FadeInItem>
        <FadeInItem>
          <HomeHero />
        </FadeInItem>
        <FadeInItem>
          <ul
            css={css`
              list-style: none;
              color: var(--grey-3);
              margin-bottom: 2rem;

              li {
                margin: 0.75rem 0;
              }

              li::before {
                display: inline-block;
                content: '';
                font-size: 0.9rem;
                margin-right: 0.5rem;
              }
            `}
          >
            No Ads, Paywalls, & It's Open-Source!
          </ul>
        </FadeInItem>
        <FadeInItem>
      {loading && signedInHint ? (
          <Spinner />
      ) : user ? (
        <div
          css={css`
            display: inline-flex;
            flex-direction: column;
            gap: 0.6rem;
          `}
        >
          <CTAButtonDashboard
            onClick={() => {
              window.location.href = '/dashboard'
            }}
          />
          <CTAButtonSignOut
            onClick={() => {
              auth?.signOut()
            }}
          />
        </div>
      ) : (
        <div
          css={css`
            display: inline-flex;
            flex-direction: column;
            gap: 0.6rem;
          `}
        >
          <CTAButton onClick={() => router.push('/signup')}>
            Get Started
          </CTAButton>
        </div>
      )}
        </FadeInItem>
      </FadeInGroup>
      </div>
      {crowd ? (
        <div
          css={
            crowd.fixed
              ? css`
                  position: fixed;
                  bottom: 0;
                  left: 0;
                  right: 0;
                  z-index: -1;
                  overflow: hidden;
                `
              : css`
                  position: relative;
                  width: 100vw;
                  margin: 3rem 0 0 calc(50% - 50vw);
                  overflow: hidden;
                `
          }
        >
          <div style={{ height: crowd.height }}>
            <PeepWalk height="100%" width="100%" />
          </div>
        </div>
      ) : null}
    </div>
  )
}

Home.getLayout = function HomeLayout(page, pageProps) {
  // For custom domain requests, don't wrap in Container (Profile has its own layout)
  if (pageProps?.customDomainUser) {
    return page
  }

  return (
    <Container maxWidth="420px">
      <Head>
        {meta({
          title: 'Bublr - A Minimal Writing Community',
          description:
            'Bublr is an open-source, ultra-minimal community for writers to share their thoughts, stories, and ideas without ads or paywalls.',
          url: '/',
          image: '/images/socials.png',
        })}
        <link rel="canonical" href="https://bublr.life/" />
        {/* The headline's italic serif, just the letters it uses (a few kB) */}
        <link rel="preload" as="style" href={accentFontHref(HERO_PHRASES.join(''))} />

        {/* Organization schema - critical for E-E-A-T and AI citation */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{
          __html: safeJsonLd(organizationSchema)
        }} />

        {/* WebSite schema with SearchAction for sitelinks */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{
          __html: safeJsonLd(webSiteSchema)
        }} />

        {/* SiteNavigationElement for site structure */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{
          __html: safeJsonLd(siteNavigationSchema)
        }} />
      </Head>
      {page}
    </Container>
  )
}

// Check for custom domain and render profile directly (no redirect)
export async function getServerSideProps({ req, res }) {
  const host = req.headers.host || ''

  // List of main domains that should show the home page
  const mainDomains = ['bublr.life', 'www.bublr.life', 'localhost', 'localhost:3000']
  const hostWithoutPort = host.split(':')[0]

  // Check if it's a main domain or Vercel preview
  const isMainDomain = mainDomains.some(domain => {
    const domainWithoutPort = domain.split(':')[0]
    return hostWithoutPort === domainWithoutPort
  })
  const isVercelPreview = host.includes('.vercel.app')

  if (isMainDomain || isVercelPreview) {
    // The home page is the same for everyone: let the CDN serve it
    res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400')
    return { props: {} }
  }

  // This might be a custom domain - look up the user and render profile directly
  try {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'
    const lookup = await fetch(`${baseUrl}/api/domain/lookup?domain=${encodeURIComponent(host)}`)

    if (lookup.ok) {
      const data = await lookup.json()
      const user = await getUserByName(data.userName)
      if (!user.customBranding && data.customBranding) user.customBranding = data.customBranding
      // Same props as the profile page (lib/profile-props.js)
      const { props } = await buildProfileProps(user, { hostWithoutPort, forceCustomDomain: true })
      setProfileCacheHeaders(res, { writerId: user.id })
      return {
        props: {
          customDomainUser: props.user,
          organizationSchema: props.organizationSchema,
          profilePageSchema: props.profilePageSchema,
          newsletterSchema: props.newsletterSchema,
          customFonts: props.customFonts,
          guestbookEntries: props.guestbookEntries,
        },
      }
    }
  } catch (error) {
    console.error('Custom domain lookup error:', error)
  }

  // Domain not found or error - show home page
  return { props: {} }
}
