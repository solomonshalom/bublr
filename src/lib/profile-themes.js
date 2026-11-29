/**
 * Opt-in colour themes for a writer's profile, and (just for them) the
 * dashboard. Adapted from the palettes of 1PM Workout
 * (github.com/solomonshalom/opm-workout, public/global.css), softened where
 * the original poster colours would tire readers on long text, and renamed.
 * Contrast of muted/body text against the page is at least 5:1.
 *
 * `default` is Bublr as it has always looked; it sets nothing. Themes with a
 * `dark` palette follow the visitor's light/dark choice; the others keep their
 * one look.
 *
 * Stored as `profileTheme` on the user document. The dashboard palette is a
 * per-device choice in localStorage (`bublr-palette`).
 */

const FONTS = {
  interTight: 'Inter Tight',
  barlow: 'Barlow Condensed',
  serif: 'Source Serif 4',
  bricolage: 'Bricolage Grotesque',
}

/** The faces themes use; the font sanitizer (lib/fonts.js) accepts these too. */
export const THEME_FONT_FAMILIES = Object.values(FONTS)

export const PROFILE_THEMES = [
  {
    id: 'default',
    name: 'Bublr',
    blurb: 'Clean and quiet, the original.',
    // Tokens, so the preview is light or dark with the app
    swatch: ['var(--grey-1)', 'var(--grey-5)', 'var(--accent)'],
  },
  {
    id: 'paper',
    name: 'Paper',
    blurb: 'Warm paper with red ink.',
    swatch: ['#e7e7df', '#111111', '#8f0a12'],
    headingFont: FONTS.interTight,
    light: { bg: '#e7e7df', surface: '#efefe9', line: '#cfcfc8', muted: '#55554f', text: '#111111', heading: '#000000', accent: '#8f0a12', onAccent: '#ffffff' },
    dark: { bg: '#1e1e1e', surface: '#262626', line: '#323232', muted: '#a09a8d', text: '#d1cbbd', heading: '#f4f1eb', accent: '#f6bb50', onAccent: '#1e1e1e' },
  },
  {
    id: 'marigold',
    name: 'Marigold',
    blurb: 'Sunny yellow and bold black.',
    swatch: ['#f6bb50', '#000000', '#8f0a12'],
    headingFont: FONTS.barlow,
    headingUpper: true,
    light: { bg: '#f6bb50', surface: '#f8c96d', line: 'rgba(0, 0, 0, 0.18)', muted: '#503b15', text: '#000000', heading: '#000000', accent: '#8f0a12', onAccent: '#ffffff' },
  },
  {
    id: 'oxblood',
    name: 'Oxblood',
    blurb: 'Deep red with gold letters.',
    swatch: ['#2d0a0a', '#f5d78e', '#d4a017'],
    headingFont: FONTS.barlow,
    bodyFont: FONTS.serif,
    light: { bg: '#2d0a0a', surface: '#3a1111', line: '#4a1a1a', muted: '#b8a58f', text: '#f0e6d3', heading: '#f5d78e', accent: '#d4a017', onAccent: '#2d0a0a' },
    scheme: 'dark',
  },
  {
    id: 'midnight',
    name: 'Midnight',
    blurb: 'Night blue with bright cyan.',
    swatch: ['#0f2640', '#ffffff', '#00b4d8'],
    headingFont: FONTS.interTight,
    light: { bg: '#0f2640', surface: '#14304f', line: '#1a3a5c', muted: '#8fb0cc', text: '#c8ddf0', heading: '#ffffff', accent: '#00b4d8', onAccent: '#0f2640' },
    scheme: 'dark',
  },
  {
    id: 'ember',
    name: 'Ember',
    blurb: 'Charcoal with an orange glow.',
    swatch: ['#1f1f1f', '#f4ede4', '#ff6d00'],
    headingFont: FONTS.barlow,
    headingUpper: true,
    light: { bg: '#1f1f1f', surface: '#272727', line: '#333333', muted: '#9a9083', text: '#d4c8b8', heading: '#f4ede4', accent: '#ff6d00', onAccent: '#1f1f1f' },
    scheme: 'dark',
  },
  {
    id: 'sky',
    name: 'Sky',
    blurb: 'Pale sky blue and forest green.',
    swatch: ['#e5f6fe', '#10262e', '#1b5e20'],
    headingFont: FONTS.interTight,
    band: '#4fc3f7',
    light: { bg: '#e5f6fe', surface: '#f1faff', line: '#b0e4fb', muted: '#3d5c66', text: '#10262e', heading: '#000000', accent: '#1b5e20', onAccent: '#ffffff' },
  },
  {
    id: 'bubblegum',
    name: 'Bubblegum',
    blurb: 'Soft pink and purple.',
    swatch: ['#fde7ef', '#4a148c', '#7b1fa2'],
    headingFont: FONTS.bricolage,
    light: { bg: '#fde7ef', surface: '#fff0f5', line: '#f8b8ce', muted: '#6b3a55', text: '#2a1020', heading: '#4a148c', accent: '#7b1fa2', onAccent: '#ffffff' },
  },
  {
    id: 'meadow',
    name: 'Meadow',
    blurb: 'Pale green and navy, calm.',
    swatch: ['#eef6e4', '#1a237e', '#283593'],
    headingFont: FONTS.interTight,
    light: { bg: '#eef6e4', surface: '#f6fbf0', line: '#cfe3b6', muted: '#46573a', text: '#16220f', heading: '#1a237e', accent: '#283593', onAccent: '#ffffff' },
  },
]

export const THEME_IDS = PROFILE_THEMES.map(t => t.id)

export function getProfileTheme(id) {
  return PROFILE_THEMES.find(t => t.id === id) || PROFILE_THEMES[0]
}

export function normalizeThemeId(id) {
  return THEME_IDS.includes(id) ? id : 'default'
}

/** The palette to use for a theme given the visitor's light/dark mode. */
export function themePalette(theme, isDark) {
  if (!theme || theme.id === 'default' || !theme.light) return null
  return isDark && theme.dark ? theme.dark : theme.light
}

/** Google Fonts a theme needs (beyond Inter, which is always loaded). */
export function themeFonts(theme) {
  return [theme?.headingFont, theme?.bodyFont].filter(Boolean).filter((f, i, a) => a.indexOf(f) === i)
}

export function themeFontHref(theme) {
  const fonts = themeFonts(theme)
  if (!fonts.length) return null
  return `https://fonts.googleapis.com/css2?${fonts.map(f => `family=${encodeURIComponent(f)}:wght@400;500;600;700`).join('&')}&display=swap`
}

/**
 * CSS for an element carrying a theme (`&` in Emotion): the light palette,
 * then the dark one for visitors in dark mode (themes that have one). Plain
 * CSS keyed on next-themes' data-theme, so the right palette is there on the
 * first paint, before any script has worked out which mode the visitor uses.
 */
export function themeScopeCss(theme) {
  if (!theme || !theme.light) return ''
  return `
    ${paletteVars(theme.light)}
    color-scheme: ${theme.scheme || 'light'};
    ${theme.dark ? `[data-theme='dark'] & { ${paletteVars(theme.dark)} color-scheme: dark; }` : ''}
  `
}

/**
 * The same for a whole page: the palette goes on <html>, so everything on
 * the page (and the page behind it) follows the writer's theme. Beats the
 * app's own :root and [data-theme='dark'] tokens.
 */
export function themePageCss(theme) {
  if (!theme || !theme.light) return ''
  return `
    html:root, html:root[data-theme] { ${paletteVars(theme.light)} color-scheme: ${theme.scheme || 'light'}; }
    ${theme.dark ? `html:root[data-theme='dark'] { ${paletteVars(theme.dark)} color-scheme: dark; }` : ''}
    html, body { background: var(--grey-1); }
  `
}

/** A theme's heading face (the profile name, a post's title), or '' for Bublr's own. */
export function themeHeadingCss(theme) {
  if (!theme || !theme.headingFont) return ''
  return `
    font-family: '${theme.headingFont}', Inter, sans-serif;
    ${theme.headingUpper ? 'text-transform: uppercase; letter-spacing: 0.02em; font-weight: 700;' : 'font-weight: 600;'}
  `
}

/** The browser's bar colour on a themed page, for light and dark visitors. */
export function themeBarColors(theme) {
  if (!theme || !theme.light) return null
  return { light: theme.light.bg, dark: (theme.dark || theme.light).bg }
}

/**
 * CSS custom properties for a palette: the app tokens (--grey-*, --border,
 * --accent) so shared components follow along, and --pf-* for the profile
 * blocks (components/blocks/tokens.js reads them).
 */
export function paletteVars(p) {
  if (!p) return ''
  return `
    --grey-1: ${p.bg};
    --grey-2: ${p.line};
    --grey-3: ${p.muted};
    --grey-4: ${p.text};
    --grey-5: ${p.heading};
    --border: ${p.line};
    --muted: ${p.surface};
    --accent: ${p.accent};
    --accent-hover: ${p.accent};
    --accent-foreground: ${p.accent};
    --accent-soft: color-mix(in srgb, ${p.accent} 12%, transparent);
    --accent-soft-strong: color-mix(in srgb, ${p.accent} 20%, transparent);
    --accent-border: color-mix(in srgb, ${p.accent} 40%, transparent);
    --accent-bg: color-mix(in srgb, ${p.text} 4%, transparent);
    --accent-bg-strong: color-mix(in srgb, ${p.text} 7%, transparent);
    --border-dashed: color-mix(in srgb, ${p.text} 22%, transparent);
    --pf-fg: ${p.text};
    --pf-muted: color-mix(in srgb, ${p.text} 62%, transparent);
    --pf-secondary: color-mix(in srgb, ${p.text} 6%, transparent);
    --pf-secondary-strong: color-mix(in srgb, ${p.text} 11%, transparent);
    --pf-highlight: color-mix(in srgb, ${p.text} 5%, transparent);
    --pf-border: ${p.line};
    --pf-ring: color-mix(in srgb, ${p.text} 22%, transparent);
    --pf-bg: ${p.bg};
  `
}
