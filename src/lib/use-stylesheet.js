import { useEffect } from 'react'

/**
 * Add a stylesheet (a Google Fonts face) after the page has painted, instead
 * of a <link rel="stylesheet"> in the head, which holds the whole page blank
 * until fonts.googleapis.com answers. Text shows in the fallback face first
 * and swaps when the font arrives. Pair it with <link rel="preload" as="style">
 * in the head so the download still starts early.
 */
export function useStylesheet(href) {
  useEffect(() => {
    if (!href || typeof document === 'undefined') return
    const existing = [...document.querySelectorAll('link[data-lazy-style]')].find(link => link.getAttribute('href') === href)
    if (existing) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = href
    link.setAttribute('data-lazy-style', '')
    document.head.appendChild(link)
  }, [href])
}
