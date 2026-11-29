/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'

/**
 * What a brand-new home shows before anything is in it. The owner gets a
 * card of next steps (only they see it); visitors get a friendly line
 * instead of an empty page.
 */

const emojiFont = css`
  font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
`

const STEPS = [
  { emoji: '✍️', label: 'Write a post', href: '/dashboard' },
  { emoji: '📷', label: 'Add photos', href: '/dashboard/settings/gallery' },
  { emoji: '🎵', label: 'Add music', href: '/dashboard/settings/music' },
  { emoji: '🎙️', label: 'Start a podcast', href: '/dashboard/settings/podcast' },
  { emoji: '📍', label: 'Pin places', href: '/dashboard/settings/map' },
  { emoji: '🎨', label: 'Layout & colours', href: '/dashboard/settings/layout' },
]

// The same rule the profile draws between sections
const Divider = ({ color }) => <hr css={css`opacity: 0.15; margin-top: 20px; margin-bottom: 32px; border-color: ${color || 'currentColor'};`} />

export default function EmptyHome({ isOwner, dividerColor }) {
  if (!isOwner) {
    return (
      <>
        <Divider color={dividerColor} />
        <p css={css`color: var(--profile-muted); font-size: 14px;`}>
          <span aria-hidden="true" css={emojiFont}>📦</span> Just moved in. Check back soon!
        </p>
      </>
    )
  }
  return (
    <>
    <Divider color={dividerColor} />
    <div
      css={css`
        padding: 18px;
        border-radius: 14px;
        border: 1px dashed var(--profile-border);
        background: var(--profile-soft);
      `}
    >
      <p css={css`font-weight: 500; color: var(--profile-text); margin: 0 0 4px 0;`}>
        <span aria-hidden="true" css={emojiFont}>🏡</span> Your home is ready. What goes in first?
      </p>
      <p css={css`font-size: 13px; color: var(--profile-muted); margin: 0 0 14px 0;`}>Only you can see this box.</p>
      <div
        css={css`
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 8px;
        `}
      >
        {STEPS.map(step => (
          <a
            key={step.href + step.label}
            href={step.href}
            css={css`
              display: flex;
              align-items: center;
              gap: 8px;
              min-height: 44px;
              padding: 0 12px;
              border-radius: 10px;
              border: 1px solid var(--profile-border);
              background: var(--profile-bg);
              color: var(--profile-text);
              text-decoration: none;
              font-size: 14px;
              transition: transform 0.12s ease, border-color 0.15s ease;
              &:hover {
                border-color: var(--profile-ring);
              }
              &:active {
                transform: scale(0.98);
              }
            `}
          >
            <span aria-hidden="true" css={emojiFont}>{step.emoji}</span>
            {step.label}
          </a>
        ))}
            </div>
    </div>
    </>
  )
}
