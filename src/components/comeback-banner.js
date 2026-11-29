/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import { css } from '@emotion/react'
import { useEffect, useState } from 'react'

// Hosts that belong to us. Writer-owned custom domains never show the banner —
// the comeback is Bublr's news, not theirs. Pages rendered with getServerSideProps
// are filtered in _app.js; statically generated post pages can't know the host
// at build time, so they fall back to this check after hydration.
const MAIN_HOSTS = ['bublr.life', 'www.bublr.life', 'localhost']

const bannerStyle = css`
  position: sticky;
  top: 0;
  z-index: 50;
  background: #15803d;
  transition: background 200ms ease;

  &:hover {
    background: #166534;
  }

  a {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    padding: 0.6rem 1rem;
    font-family: 'Inter', sans-serif;
    font-size: 0.875rem;
    font-weight: 500;
    line-height: 1.4;
    color: #ffffff;
    text-align: center;
    text-decoration: none;
  }

  @media (max-width: 420px) {
    a {
      gap: 0.4rem;
      padding: 0.55rem 0.75rem;
      font-size: 0.8125rem;
    }
  }
`

const detailStyle = css`
  opacity: 0.85;
  text-decoration: underline;
  text-underline-offset: 2px;
  white-space: nowrap;
`

export default function ComebackBanner() {
  const [onCustomDomain, setOnCustomDomain] = useState(false)

  useEffect(() => {
    const host = window.location.hostname
    const isOurs = MAIN_HOSTS.includes(host) || host.endsWith('.vercel.app')
    setOnCustomDomain(!isOurs)
  }, [])

  if (onCustomDomain) return null

  return (
    <div css={bannerStyle}>
      <Link href="/comeback">
        <a aria-label="We're back: Bublr relaunched on 29th November. See what's new">
          {/* The emoji in an emoji font: asking Inter for ✨ made every page
              download the whole 140 kB Inter fallback file */}
          <span>
            We&apos;re back{' '}
            <span css={css`font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;`}>✨</span>
          </span>
          <span css={detailStyle}>See what&apos;s new</span>
        </a>
      </Link>
    </div>
  )
}
