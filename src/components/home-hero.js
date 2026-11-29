/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import { useEffect, useState } from 'react'

import { ACCENT_STACK, accentFontHref } from '../lib/accent-font'
import { useStylesheet } from '../lib/use-stylesheet'

/**
 * The home page headline: "A home on the internet for anyone to …", with the
 * end of the sentence swapping between the things a home can hold, the way
 * Substack's headline swaps its word: the changing words are an italic serif
 * (lib/accent-font.js) in the heading's own colour, moving with the page's
 * fade-up easing. The headline keeps two lines on phones and desktops, and
 * the longest phrase holds the space, so nothing below it ever moves.
 *
 * Every phrase is in the HTML for search engines and screen readers. It
 * pauses while hovered or in a background tab, and stays still for people
 * who prefer reduced motion.
 */

export const HERO_LEAD = 'A home on the internet for anyone to'

export const HERO_PHRASES = [
  'write anything!',
  'start a newsletter!',
  'open a little shop!',
  'share their music!',
  'start a podcast!',
  'show off their photos!',
  'pin their favourite places!',
  'draw all over their page!',
]

// The longest phrase holds the space, so the line never reflows
const WIDEST = HERO_PHRASES.reduce((a, b) => (b.length > a.length ? b : a))

const HOLD_MS = 2400
const EASE = 'cubic-bezier(0.25, 0.46, 0.45, 0.94)' // the page's FadeIn curve

const slideIn = keyframes`
  from { opacity: 0; transform: translateY(0.45em); }
  to { opacity: 1; transform: none; }
`

const slideOut = keyframes`
  from { opacity: 1; transform: none; }
  to { opacity: 0; transform: translateY(-0.45em); }
`


const visuallyHidden = css`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`

const phraseStyle = css`
  position: absolute;
  left: 0;
  top: 0;
  white-space: nowrap;
`

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])
  return reduced
}

export default function HomeHero({ className }) {
  const [index, setIndex] = useState(0)
  const [previous, setPrevious] = useState(null)
  const [hovered, setHovered] = useState(false)
  const [hidden, setHidden] = useState(false)
  const reduced = usePrefersReducedMotion()
  // Not render-blocking: the head preloads it, this applies it after first paint
  useStylesheet(accentFontHref(HERO_PHRASES.join('')))

  useEffect(() => {
    const onVisibility = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [])

  useEffect(() => {
    if (reduced || hovered || hidden) return undefined
    const timer = setTimeout(() => {
      setPrevious(index)
      setIndex(i => (i + 1) % HERO_PHRASES.length)
    }, HOLD_MS)
    return () => clearTimeout(timer)
  }, [index, reduced, hovered, hidden])

  return (
    <h1
      className={className}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      css={css`
        font-size: 1.25rem;
        letter-spacing: -0.02rem;
        line-height: 1.35;
        margin-bottom: 1.25rem;
      `}
    >
      {HERO_LEAD}{' '}
      <span css={visuallyHidden}>{HERO_PHRASES.map(p => p.replace(/!$/, '')).join(', ')}.</span>
      <span
        aria-hidden="true"
        css={css`
          position: relative;
          display: inline-block;
          font-family: ${ACCENT_STACK};
          font-style: italic;
          font-weight: 400;
          font-size: 1.22em;
          line-height: 1;
          letter-spacing: -0.005em;
          white-space: nowrap;
          vertical-align: baseline;
        `}
      >
        <span css={css`visibility: hidden;`}>{WIDEST}</span>
        {previous !== null && previous !== index ? (
          <span key={`out-${previous}`} css={[phraseStyle, css`animation: ${slideOut} 0.35s ${EASE} both;`]}>
            {HERO_PHRASES[previous]}
          </span>
        ) : null}
        <span
          key={`in-${index}`}
          css={[
            phraseStyle,
            previous !== null && css`
              animation: ${slideIn} 0.5s ${EASE} 0.12s both;
              @media (prefers-reduced-motion: reduce) {
                animation: none;
              }
            `,
          ]}
        >
          {HERO_PHRASES[index]}
        </span>
      </span>
    </h1>
  )
}
