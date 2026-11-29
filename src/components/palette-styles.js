import { Global, css } from '@emotion/react'

import { PROFILE_THEMES, paletteVars } from '../lib/profile-themes'

/**
 * Token overrides for the dashboard palettes ([data-palette] on <html>, see
 * lib/palette.js). Themes with a dark palette follow light/dark; the rest
 * keep their one look.
 */
const rules = PROFILE_THEMES.filter(theme => theme.light)
  .map(theme => {
    const light = `[data-palette='${theme.id}'] { ${paletteVars(theme.light)} --sidebar-bg: color-mix(in srgb, ${theme.light.text} 3%, transparent); color-scheme: ${theme.scheme || 'light'}; }`
    const dark = theme.dark
      ? `[data-theme='dark'][data-palette='${theme.id}'] { ${paletteVars(theme.dark)} --sidebar-bg: color-mix(in srgb, ${theme.dark.text} 3%, transparent); color-scheme: dark; }`
      : ''
    const fonts = theme.headingFont ? `[data-palette='${theme.id}'] h1, [data-palette='${theme.id}'] h2 { font-family: '${theme.headingFont}', Inter, sans-serif; }` : ''
    return `${light}\n${dark}\n${fonts}`
  })
  .join('\n')

export default function PaletteStyles() {
  return (
    <Global
      styles={css`
        ${rules}
      `}
    />
  )
}
