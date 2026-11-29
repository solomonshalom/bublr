/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import { Children, cloneElement, isValidElement } from 'react'

/**
 * The same staggered fade-up as components/fade-in.js (FadeInGroup and
 * FadeInItem: 15px rise, 0.4s, the "premium" curve, 0.1s apart), done in CSS.
 * It starts with the first paint instead of after the JavaScript loads, and
 * keeps framer-motion (about 70 kB) off pages that only need this.
 */

const fadeUp = keyframes`
  from {
    opacity: 0;
    transform: translateY(15px);
  }
  to {
    opacity: 1;
    transform: none;
  }
`

const itemStyle = css`
  animation: ${fadeUp} 0.4s cubic-bezier(0.25, 0.46, 0.45, 0.94) both;
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

export function FadeInGroup({ children, staggerDelay = 0.1, delayChildren = 0, className }) {
  let index = 0
  return (
    <div className={className}>
      {Children.map(children, child => {
        if (!isValidElement(child) || child.type !== FadeInItem) return child
        const delay = delayChildren + staggerDelay * index++
        return cloneElement(child, { delay })
      })}
    </div>
  )
}

export function FadeInItem({ children, delay = 0, className }) {
  return (
    <div className={className} css={itemStyle} style={delay ? { animationDelay: `${delay}s` } : undefined}>
      {children}
    </div>
  )
}
