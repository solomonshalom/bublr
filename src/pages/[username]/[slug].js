/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import Head from 'next/head'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/router'
import { css } from '@emotion/react'
import { safeJsonLd } from '../../lib/escape'
import { toPostAuthor, toPostNewsletter, toPublicPost } from '../../lib/public-user'
import { toMillis } from '../../lib/timestamps'
import { sanitizePostHtml } from '../../lib/sanitize-post'
import { htmlToText } from 'html-to-text'
import { useState, useEffect, useRef } from 'react'
import { useAuthState } from 'react-firebase-hooks/auth'

import firebase, { firestore, auth } from '../../lib/firebase'
import { getPostByUsernameAndSlug, getUserByID } from '../../lib/db'
import {
  extractFirstImage,
  calculateReadingTime,
  getWordCount,
  generateMetaDescription,
  generateKeywords,
  cleanTitle,
  generateEnhancedBlogPostingSchema,
  generateBreadcrumbSchema,
  extractFAQsFromContent,
  generateFAQSchema
} from '../../lib/seo-utils'
import { sanitizeFontFamily } from '../../lib/fonts'
import { parseTimestamp, humanDuration } from '../../lib/podcast'
import { episodePageProps, episodeSchema } from '../../lib/podcast-page'
import { audioIsTrusted } from '../../lib/podcast-trust'
import { liveSite } from '../../lib/custom-domains-server'
import { getProfileTheme, normalizeThemeId, themeHeadingCss } from '../../lib/profile-themes'
import ProfileThemeStyle from '../../components/profile-theme-style'

// Only episodes (posts with audio) load the player
const EpisodeExperience = dynamic(() => import('../../components/podcast/episode-experience'))

// Static Organization schema for posts (defined at module level for SSR compatibility)
const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': 'https://bublr.life/#organization',
  'name': 'Bublr',
  'url': 'https://bublr.life',
  'logo': {
    '@type': 'ImageObject',
    'url': 'https://bublr.life/images/logo.png',
    'width': 512,
    'height': 512
  },
  'description': 'An open-source, ultra-minimal community for writers to share their thoughts, stories, and ideas without ads or paywalls.',
  'foundingDate': '2024',
  'sameAs': ['https://github.com/solomonshalom/bublr'],
  'contactPoint': {
    '@type': 'ContactPoint',
    'contactType': 'customer support',
    'url': 'https://bublr.life/about'
  }
}

import meta from '../../components/meta'
import Container from '../../components/container'
import { IconButton } from '../../components/button'
import PostContainer from '../../components/post-container'
import { authedFetch } from '../../lib/authed-fetch'
import ThemeToggle from '../../components/theme-toggle'
import TranslateModal from '../../components/translate-modal'
import SubscribeOrSign from '../../components/guestbook/SubscribeOrSign'

// The site's own theme colours, so the sign-up matches the post in both modes
const NEWSLETTER_COLORS = {
  bg: 'var(--grey-1)',
  text: 'var(--grey-4)',
  muted: 'var(--grey-3)',
  mutedLight: 'var(--grey-2)',
  border: 'var(--grey-2)',
  hoverText: 'var(--grey-4)',
  hoverIcon: 'var(--grey-5)',
}

const SITE_URL = 'https://bublr.life'

function ViewCounter({ postId, initialViews }) {
  const [views, setViews] = useState(initialViews || 0)
  const didLogViewRef = useRef(false)

  useEffect(() => {
    // Only increment view once per page load
    if (!didLogViewRef.current) {
      fetch(`/api/views/${postId}`, { method: 'POST' })
        .then(res => res.json())
        .then(data => {
          if (data.views) setViews(data.views)
        })
        .catch(console.error)
      didLogViewRef.current = true
    }
  }, [postId])

  return (
    <span
      css={css`
        display: flex;
        align-items: center;
        gap: 0.35rem;
        color: var(--grey-3);
        font-size: 0.85rem;
      `}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="1.1rem"
        height="1.1rem"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
        <circle cx="12" cy="12" r="3"></circle>
      </svg>
      {views}
    </span>
  )
}

function LikeButton({ postId, postTitle, postSlug, authorId, authorUsername, userId, userInfo, initialLikes, initialLiked }) {
  const [likes, setLikes] = useState(initialLikes || 0)
  const [liked, setLiked] = useState(initialLiked || false)
  const [isLoading, setIsLoading] = useState(false)

  // Fetch initial like state on mount if user is logged in
  useEffect(() => {
    if (userId) {
      fetch(`/api/likes/${postId}?userId=${userId}`)
        .then(res => res.json())
        .then(data => {
          setLikes(data.likes || 0)
          setLiked(data.liked || false)
        })
        .catch(console.error)
    }
  }, [postId, userId])

  const handleLike = async () => {
    if (!userId || isLoading) return

    setIsLoading(true)
    const wasLiked = liked

    // Optimistic update
    setLiked(!liked)
    setLikes(prev => liked ? prev - 1 : prev + 1)

    try {
      const response = await authedFetch(`/api/likes/${postId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      })

      const data = await response.json()

      if (!response.ok) {
        // Revert on error
        setLiked(wasLiked)
        setLikes(prev => wasLiked ? prev + 1 : prev - 1)
        throw new Error(data.error || 'Failed to update like')
      }

      // The server notifies the author when a post is liked
      setLikes(data.likes)
      setLiked(data.liked)
    } catch (err) {
      console.error('Like error:', err)
    } finally {
      setIsLoading(false)
    }
  }

  const likeColor = '#E53E3E'

  return (
    <button
      onClick={handleLike}
      disabled={!userId || isLoading}
      css={css`
        display: flex;
        align-items: center;
        gap: 0.35rem;
        color: ${liked ? likeColor : 'var(--grey-3)'};
        font-size: 0.85rem;
        background: none;
        border: none;
        padding: 0;
        cursor: ${userId ? 'pointer' : 'default'};
        transition: all 0.2s ease;

        &:hover:not(:disabled) {
          color: ${liked ? likeColor : 'var(--grey-4)'};
        }

        &:disabled {
          opacity: ${userId ? 0.6 : 1};
        }
      `}
      title={userId ? (liked ? 'Unlike' : 'Like') : 'Sign in to like'}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="1.1rem"
        height="1.1rem"
        viewBox="0 0 24 24"
        fill={liked ? likeColor : 'none'}
        stroke={liked ? likeColor : 'currentColor'}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        css={css`
          transition: all 0.2s ease;
          ${liked && `
            transform: scale(1.1);
          `}
        `}
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
      </svg>
      {likes}
    </button>
  )
}

function AddToReadingListButton({ uid, pid }) {
  const [user, setUser] = useState({ readingList: [] })
  const [inList, setInList] = useState(false)

  useEffect(() => {
    ;(async () => {
      const data = await getUserByID(uid)
      setUser(data)
    })()
  }, [uid])

  useEffect(() => {
    setInList(user.readingList.includes(pid))
  }, [pid, user])

  return (
    <button
      css={css`
        background: none;
        border: none;
        padding: 0;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
      `}
      onClick={async () => {
        const arrayAdd = firebase.firestore.FieldValue.arrayUnion
        const arrayRemove = firebase.firestore.FieldValue.arrayRemove

        await firestore
          .collection('users')
          .doc(uid)
          .update({
            readingList: inList ? arrayRemove(pid) : arrayAdd(pid),
          })

        setUser({
          ...user,
          readingList: inList
            ? user.readingList.filter(id => id != pid)
            : [...user.readingList, pid],
        })
      }}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        width="1.1rem"
        height="1.1rem"
        fill="var(--grey-3)"
        viewBox="0 0 256 256"
        css={css`display: block;`}
      >
        <rect width="256" height="256" fill="none"></rect>
        {inList ? (
          // Outline reading list icon
          <path d="M192,24H96A16.01833,16.01833,0,0,0,80,40V56H64A16.01833,16.01833,0,0,0,48,72V224a8.00026,8.00026,0,0,0,12.65039,6.50977l51.34277-36.67872,51.35743,36.67872A7.99952,7.99952,0,0,0,176,224V184.6897l19.35059,13.82007A7.99952,7.99952,0,0,0,208,192V40A16.01833,16.01833,0,0,0,192,24Zm0,152.45508-16-11.42676V72a16.01833,16.01833,0,0,0-16-16H96V40h96Z"></path>
        ) : (
          // Filled in reading list icon
          <>
            <path
              d="M168,224l-56.0074-40L56,224V72a8,8,0,0,1,8-8h96a8,8,0,0,1,8,8Z"
              fill="none"
              stroke="var(--grey-3)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="16"
            ></path>
            <path
              d="M88,64V40a8,8,0,0,1,8-8h96a8,8,0,0,1,8,8V192l-32-22.85412"
              fill="none"
              stroke="var(--grey-3)"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="16"
            ></path>
          </>
        )}
      </svg>
    </button>
  )
}

export default function Post({ post, seo, fontSettings, customFonts, newsletter, podcast = null, site = null, theme = 'default', themeTitle = false }) {
  const [user, _loading, _error] = useAuthState(auth)
  const [userInfo, setUserInfo] = useState(null)
  const router = useRouter()
  // A shared moment: /<name>/<slug>?t=754 (or 12:34) starts the episode there
  const startAt = podcast && router.isReady ? parseTimestamp(router.query.t) : 0

  // Fetch current user info for notifications
  useEffect(() => {
    if (user) {
      getUserByID(user.uid).then(setUserInfo).catch(console.error)
    }
  }, [user])

  const formattedDate = new Date(post.lastEdited).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric'
  })

  // The writer's profile theme follows readers onto their posts
  const titleCss = themeTitle ? themeHeadingCss(getProfileTheme(theme)) : ''

  return (
    <Container maxWidth="640px">
      <ProfileThemeStyle themeId={theme} />

      <Head>
        {meta({
          title: seo.title,
          description: seo.description,
          url: seo.url,
          image: seo.image,
          type: 'article',
          keywords: seo.keywords,
          author: seo.authorUrl,
          authorName: post.author.displayName,
          publishedTime: seo.publishedTime,
          modifiedTime: seo.modifiedTime,
          readingTime: seo.readingTime,
          wordCount: seo.wordCount,
          section: 'Blog',
          // GEO-specific fields for AI citation
          citationTitle: seo.cleanTitle,
          citationAuthor: post.author.displayName,
          citationDate: seo.publishedTime
        })}

        {/* Canonical URL */}
        <link rel="canonical" href={seo.canonicalUrl} />
        {/* Let feed readers find the writer's RSS from any of their posts */}
        <link rel="alternate" type="application/rss+xml" title={`${post.author.displayName}'s RSS Feed`} href={site ? `${site.origin}/feed.xml` : `${SITE_URL}/${post.author.name}/feed.xml`} />

        {/* Preload fonts for better LCP */}
        <link
          rel="preload"
          href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,600;1,400;1,600&display=swap"
          as="style"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Newsreader:ital,wght@0,400;0,600;1,400;1,600&display=swap"
          rel="stylesheet"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=JetBrains+Mono&display=swap"
          rel="stylesheet"
        />

        {/* Organization schema - critical for E-E-A-T */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationSchema) }}
        />

        {/* BlogPosting structured data with Speakable for voice search and AI */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(seo.blogPostingSchema) }}
        />

        {seo.episodeSchema && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: safeJsonLd(seo.episodeSchema) }}
          />
        )}
        {podcast && <meta property="og:audio" content={`${SITE_URL}${podcast.episode.src}`} />}
        {podcast && <meta property="og:audio:type" content="audio/mpeg" />}
        {podcast?.show.feedUrl && (
          <link rel="alternate" type="application/rss+xml" title={`${podcast.show.title} (podcast)`} href={podcast.show.feedUrl} />
        )}

        {/* Breadcrumb structured data for navigation */}
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLd(seo.breadcrumbSchema) }}
        />

        {/* FAQ schema if content contains Q&A patterns */}
        {seo.faqSchema && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: safeJsonLd(seo.faqSchema) }}
          />
        )}

        {/* Load custom Google Fonts if needed */}
        {customFonts && customFonts.length > 0 && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
            <link
              href={`https://fonts.googleapis.com/css2?${customFonts.map(f =>
                `family=${encodeURIComponent(f)}:wght@400;500;600;700`
              ).join('&')}&display=swap`}
              rel="stylesheet"
            />
          </>
        )}
      </Head>

      {/* Semantic article structure for SEO */}
      <article itemScope itemType="https://schema.org/BlogPosting">
        <header>
          <h1
            itemProp="headline"
            css={css`
              font-size: 1.75rem;
              letter-spacing: -0.02em;
              line-height: 1.35;
              margin-bottom: 1rem;
              ${titleCss}
            `}
          >
            {seo.cleanTitle}
          </h1>
        </header>

        <div
          css={css`
            display: flex;
            align-items: center;
            color: var(--grey-3);
            margin-bottom: 2rem;
          `}
        >
          <img
            src={post.author.photo}
            alt={`${post.author.displayName}'s profile picture`}
            width="32"
            height="32"
            loading="eager"
            itemProp="image"
            css={css`
              width: 2rem;
              height: 2rem;
              border-radius: 1rem;
              margin-right: 1rem;
              object-fit: cover;
            `}
          />
          <p>
            <span itemProp="author" itemScope itemType="https://schema.org/Person">
              <Link href={site?.profileHref || `/${post.author.name}`}>
                <a
                  itemProp="url"
                  style={{
                    color: 'inherit',
                    textDecoration: 'none',
                    borderBottom: `1px dotted var(--grey-2)`,
                  }}
                >
                  <span itemProp="name">{post.author.displayName}</span>
                </a>
              </Link>
            </span>{' '}
            / <time itemProp="datePublished" dateTime={seo.publishedTime}>{formattedDate}</time>
            {' '} / {podcast && podcast.episode.duration ? `${humanDuration(podcast.episode.duration)} listen` : `${seo.readingTime} min read`}
          </p>
          <meta itemProp="dateModified" content={seo.modifiedTime} />
        </div>

        {podcast ? (
          <EpisodeExperience
            episode={podcast.episode}
            show={podcast.show}
            author={post.author.displayName}
            pageUrl={seo.canonicalUrl}
            startAt={startAt}
            transcript={podcast.transcript}
          >
            <PostContainer
              itemProp="articleBody"
              textDirection={post.textDirection || 'auto'}
              fontSettings={fontSettings}
              dangerouslySetInnerHTML={{
                __html: sanitizePostHtml(post.content),
              }}
              css={css`
                margin-bottom: 2rem;
              `}
            />
          </EpisodeExperience>
        ) : (
          <PostContainer
            itemProp="articleBody"
            textDirection={post.textDirection || 'auto'}
            fontSettings={fontSettings}
            dangerouslySetInnerHTML={{
              __html: sanitizePostHtml(post.content),
            }}
            css={css`
              margin-bottom: 2rem;
            `}
          />
        )}
      </article>

      {/* Readers mostly arrive on a post, not the profile, so offer the
          newsletter here too (unless the writer turned it off, or it's theirs) */}
      {newsletter?.enabled && user?.uid !== post.authorId && (
        <div css={css`margin-bottom: 2rem;`}>
          <SubscribeOrSign
            authorUsername={post.author.name}
            authorDisplayName={post.author.displayName}
            colors={NEWSLETTER_COLORS}
            enableNewsletter={true}
            enableGuestbook={false}
            newsletterButtonText={newsletter.buttonText}
          />
        </div>
      )}

      {/* Footer with views and likes on left, theme toggle and bookmark on right */}
      <footer
        css={css`
          display: flex;
          align-items: center;
          justify-content: space-between;
          margin-bottom: 1rem;
          padding-top: 1rem;
          border-top: 1px solid var(--grey-2);
        `}
      >
        <div css={css`display: flex; align-items: center; gap: 1rem;`}>
          <ViewCounter postId={post.id} initialViews={post.views} />
          <LikeButton
            postId={post.id}
            postTitle={post.title}
            postSlug={post.slug}
            authorId={post.authorId}
            authorUsername={post.author.name}
            userId={user?.uid}
            userInfo={userInfo}
            initialLikes={post.likes || 0}
            initialLiked={false}
          />
        </div>
        <div css={css`display: flex; align-items: center; gap: 0.75rem;`}>
          <ThemeToggle />
          <TranslateModal postId={post.id} />
          {user && <AddToReadingListButton uid={user.uid} pid={post.id} />}
        </div>
      </footer>
    </Container>
  )
}

export async function getStaticPaths() {
  return {
    paths: [],
    fallback: 'blocking',
  }
}

export async function getStaticProps({ params }) {
  const { username, slug } = params

  try {
    const post = await getPostByUsernameAndSlug(username, slug)
    if (!post.published) {
      return { notFound: true }
    }
    // Preserve author ID before overwriting with full author data
    const authorId = post.author
    const rawPost = { ...post }
    const userDoc = await firestore.collection('users').doc(authorId).get()
    const userData = userDoc.data()
    // Only the byline goes to the page. The full user record (subscriber
    // emails, API key hashes, billing details) used to be baked into this
    // statically generated page's public JSON.
    post.author = toPostAuthor(userData)
    post.authorId = authorId

    // toMillis also reads the { _seconds } maps the public API used to write
    const lastEditedTime = toMillis(post.lastEdited) || Date.now()
    post.lastEdited = lastEditedTime

    // Merge user font settings with post overrides (with sanitization for security).
    // Fonts the writer hasn't chosen come from their profile theme, if it has any.
    const theme = normalizeThemeId(userData?.profileTheme)
    const themeFonts = getProfileTheme(theme)
    const userFontSettings = userData?.fontSettings || {}
    const postFontOverrides = post.fontOverrides || {}
    const ownHeadingFont = sanitizeFontFamily(postFontOverrides.headingFont || userFontSettings.headingFont, null)
    const ownBodyFont = sanitizeFontFamily(postFontOverrides.bodyFont || userFontSettings.bodyFont, null)
    const fontSettings = {
      headingFont: ownHeadingFont || themeFonts.headingFont || 'Inter',
      bodyFont: ownBodyFont || themeFonts.bodyFont || 'Inter',
      codeFont: sanitizeFontFamily(postFontOverrides.codeFont || userFontSettings.codeFont, 'JetBrains Mono'),
    }

    // Filter out default fonts that are already loaded globally
    const defaultFonts = ['Inter', 'Newsreader', 'JetBrains Mono']
    const customFonts = [fontSettings.headingFont, fontSettings.bodyFont, fontSettings.codeFont]
      .filter(f => f && !defaultFonts.includes(f))
      .filter((f, i, arr) => arr.indexOf(f) === i) // Remove duplicates

    // Generate comprehensive SEO data
    const postTitle = cleanTitle(post.title)
    // On the writer's own domain when it's live
    const site = liveSite({ id: authorId, ...userData })
    const authorUrl = site ? site.origin : `${SITE_URL}/${post.author.name}`
    const postUrl = `${authorUrl}/${post.slug}`
    const publishedTime = new Date(lastEditedTime).toISOString()
    const readingTime = calculateReadingTime(post.content)
    const wordCount = getWordCount(post.content)
    const description = generateMetaDescription(post.excerpt, post.content)
    const keywords = generateKeywords(post.title, post.content, post.author.displayName)

    // A podcast episode: the player, the show and the transcript
    // Only audio its author saved through Bublr gets the player
    const podcast = audioIsTrusted(rawPost) ? episodePageProps({ post: rawPost, user: { ...userData, id: authorId }, siteUrl: SITE_URL }) : null
    delete post.audio
    delete post.podcastStats
    delete post.emailSubscribers

    // Extract first image from content, or fall back to author photo
    const firstImage = extractFirstImage(post.content)
    const ogImage = firstImage || (podcast && (podcast.episode.image || podcast.show.cover)) || post.author.photo

    // Generate structured data schemas with GEO optimizations
    const blogPostingSchema = generateEnhancedBlogPostingSchema({
      title: postTitle,
      description,
      content: post.content,
      url: postUrl,
      imageUrl: ogImage,
      authorName: post.author.displayName,
      authorUrl,
      authorImage: post.author.photo,
      datePublished: publishedTime,
      dateModified: publishedTime,
      wordCount,
      readingTime,
      keywords
    })

    const breadcrumbSchema = generateBreadcrumbSchema([
      { name: 'Home', url: SITE_URL },
      { name: post.author.displayName, url: authorUrl },
      { name: postTitle, url: postUrl }
    ])

    // Extract FAQs from content for FAQ schema (GEO optimization)
    const faqs = extractFAQsFromContent(post.content)
    const faqSchema = faqs.length > 0 ? generateFAQSchema(faqs) : null

    const seo = {
      title: `${postTitle} - ${post.author.displayName} | Bublr`,
      cleanTitle: postTitle,
      description,
      keywords,
      url: `/${post.author.name}/${post.slug}`,
      canonicalUrl: postUrl,
      image: ogImage,
      authorUrl,
      publishedTime,
      modifiedTime: publishedTime,
      readingTime,
      wordCount,
      blogPostingSchema,
      breadcrumbSchema,
      faqSchema,
      episodeSchema: episodeSchema({ props: podcast, pageUrl: postUrl, siteUrl: SITE_URL, authorName: post.author.displayName, profileUrl: authorUrl }),
    }

    return {
      props: { post: toPublicPost(post), seo, fontSettings, customFonts, newsletter: toPostNewsletter(userData), podcast, theme, themeTitle: !ownHeadingFont && Boolean(themeFonts.headingFont) },
      revalidate: 60, // Revalidate at most once per minute
    }
  } catch (err) {
    console.log(err)
    return { notFound: true }
  }
}
