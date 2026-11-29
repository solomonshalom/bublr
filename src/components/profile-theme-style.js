/** @jsxImportSource @emotion/react */
import Head from 'next/head'
import { Global, css } from '@emotion/react'

import { getProfileTheme, themeBarColors, themeFontHref, themePageCss } from '../lib/profile-themes'
import { useStylesheet } from '../lib/use-stylesheet'

/**
 * A writer's profile theme on any of their public pages: the profile, posts
 * and episodes, a shared draft, a shop product, on bublr.life and on their
 * own domain. Puts the palette on the page, loads the theme's fonts after
 * the first paint (preloaded in the head) and tints the browser's bar.
 * Bublr's own look (`default`) renders nothing.
 */
export default function ProfileThemeStyle({ themeId }) {
  const theme = getProfileTheme(themeId)
  const fontHref = theme.light ? themeFontHref(theme) : null
  useStylesheet(fontHref)
  if (!theme.light) return null

  const bar = themeBarColors(theme)
  return (
    <>
      <Global
        styles={css`
          ${themePageCss(theme)}
        `}
      />
      <Head>
        {fontHref ? <link rel="preload" as="style" href={fontHref} /> : null}
        {/* Same keys as _app's, so these replace Bublr's colours */}
        <meta key="theme-color-light" name="theme-color" content={bar.light} media="(prefers-color-scheme: light)" />
        <meta key="theme-color-dark" name="theme-color" content={bar.dark} media="(prefers-color-scheme: dark)" />
      </Head>
    </>
  )
}
