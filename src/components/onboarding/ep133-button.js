/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'

/*
 * Ep133Button — a tactile "physical key" button, a direct sibling of DsButton
 * (components/dashboard/ds-button.js). Same chord.so design language:
 * 1px border with a 2px bottom border that collapses to 1px on :active while
 * padding-top grows a compensating 1px — the pressed-key effect. Focus-visible
 * ring uses --accent-soft; disabled drops to opacity .55.
 *
 * Only theme custom properties are used so light/dark swap automatically.
 */

// Pure-CSS spinner shown in the icon slot while `loading`.
const spin = keyframes`
  to {
    transform: rotate(360deg);
  }
`

const spinnerStyle = css`
  display: inline-block;
  width: 1em;
  height: 1em;
  flex-shrink: 0;
  border: 2px solid currentColor;
  border-top-color: transparent;
  border-radius: 50%;
  animation: ${spin} 0.6s linear infinite;
`

// Wraps a leading icon so it lines up with the label; gap comes from baseStyle.
const iconSlotStyle = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
`

const baseStyle = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
  font-family: 'Inter', sans-serif;
  font-weight: 500;
  line-height: 1;
  white-space: nowrap;
  border-radius: 6px;
  cursor: pointer;
  transition: background 150ms ease, color 150ms ease, border-color 150ms ease,
    box-shadow 150ms ease, transform 80ms ease;
  user-select: none;
  position: relative;

  &:focus-visible {
    outline: none;
    box-shadow: 0 0 0 3px var(--accent-soft);
    border-color: var(--accent-border);
  }

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }

  &:active:not(:disabled) {
    transform: translateY(1px);
  }

  svg {
    flex-shrink: 0;
  }
`

// Each size publishes its top padding as --ep-pt so the shared press-collapse
// (padding-top: calc(--ep-pt + 1px)) stays correct across sm/default/lg.
const sizes = {
  sm: css`
    --ep-pt: 0.35rem;
    font-size: 0.75rem;
    padding: 0.35rem 0.65rem;
    height: 1.75rem;
  `,
  default: css`
    --ep-pt: 0.45rem;
    font-size: 0.825rem;
    padding: 0.45rem 0.85rem;
    height: 2.1rem;
  `,
  lg: css`
    --ep-pt: 0.6rem;
    font-size: 0.9rem;
    padding: 0.6rem 1.1rem;
    height: 2.5rem;
  `,
  // Onboarding: 44px tall, comfortable for a thumb or an unsteady hand
  xl: css`
    --ep-pt: 0.7rem;
    font-size: 0.95rem;
    padding: 0.7rem 1.25rem;
    height: auto;
    min-height: 44px;
    min-width: 44px;
  `,
}

// Shared pressed-key collapse for the bordered (2px-bottom) variants.
const pressCollapse = css`
  &:active:not(:disabled) {
    border-bottom-width: 1px;
    padding-top: calc(var(--ep-pt, 0.45rem) + 1px);
  }
`

const variants = {
  // Primary — solid dark key (mirrors DsButton `default`).
  primary: css`
    background: var(--grey-5);
    color: var(--grey-1);
    border: 1px solid var(--grey-5);
    border-bottom-width: 2px;
    box-shadow: var(--chord-shadow-sm);

    &:hover:not(:disabled) {
      background: var(--grey-4);
      border-color: var(--grey-4);
    }

    ${pressCollapse};
  `,

  // Secondary — muted fill (mirrors DsButton `secondary`).
  secondary: css`
    background: var(--accent-bg-strong);
    color: var(--grey-4);
    border: 1px solid var(--border);
    border-bottom-width: 2px;

    &:hover:not(:disabled) {
      background: var(--accent-soft);
      color: var(--accent-foreground);
      border-color: var(--accent-border);
    }

    ${pressCollapse};
  `,

  // Neutral — outline key (mirrors DsButton `outline`).
  neutral: css`
    background: var(--grey-1);
    color: var(--grey-4);
    border: 1px solid var(--border);
    border-bottom-width: 2px;

    &:hover:not(:disabled) {
      background: var(--accent-bg-strong);
      border-color: var(--grey-3);
    }

    ${pressCollapse};
  `,

  // Ghost — transparent, hover fill (mirrors DsButton `ghost`).
  ghost: css`
    background: transparent;
    color: var(--grey-4);
    border: 1px solid transparent;

    &:hover:not(:disabled) {
      background: var(--accent-soft);
      color: var(--accent-foreground);
    }
  `,

  // Subtle — softest treatment: transparent, muted text, faint hover.
  subtle: css`
    background: transparent;
    color: var(--grey-3);
    border: 1px solid transparent;

    &:hover:not(:disabled) {
      background: var(--accent-bg);
      color: var(--grey-4);
    }
  `,

  // Link — text-only accent (mirrors DsButton `link`).
  link: css`
    background: transparent;
    color: var(--accent-foreground);
    border: 1px solid transparent;
    padding-left: 0;
    padding-right: 0;
    height: auto;

    &:hover:not(:disabled) {
      text-decoration: underline;
    }
  `,
}

const blockStyle = css`
  width: 100%;
`

// Anchor branch can't use the native :disabled pseudo, so emulate it.
const anchorDisabledStyle = css`
  opacity: 0.55;
  cursor: not-allowed;
  pointer-events: none;
`

export default function Ep133Button({
  variant = 'primary',
  size = 'default',
  type = 'button',
  href,
  icon,
  loading = false,
  disabled = false,
  block = false,
  children,
  ...rest
}) {
  const isDisabled = disabled || loading

  const composedCss = [
    baseStyle,
    sizes[size] || sizes.default,
    variants[variant] || variants.primary,
  ]
  if (block) composedCss.push(blockStyle)

  // Leading slot: spinner while loading, otherwise the provided icon.
  let leading = null
  if (loading) {
    leading = <span css={spinnerStyle} aria-hidden="true" />
  } else if (icon) {
    leading = (
      <span css={iconSlotStyle} aria-hidden="true">
        {icon}
      </span>
    )
  }

  const content = (
    <>
      {leading}
      {children}
    </>
  )

  // Chord-style polymorphism: render an <a> when href is provided.
  if (href !== undefined) {
    return (
      <a
        href={isDisabled ? undefined : href}
        css={[
          composedCss,
          css`
            text-decoration: none;
          `,
          isDisabled && anchorDisabledStyle,
        ]}
        aria-disabled={isDisabled || undefined}
        aria-busy={loading || undefined}
        tabIndex={isDisabled ? -1 : undefined}
        {...rest}
      >
        {content}
      </a>
    )
  }

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      css={composedCss}
      {...rest}
    >
      {content}
    </button>
  )
}
