/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import { css } from '@emotion/react'

/**
 * Shown only to a home's owner: the way back to the dashboard from their own
 * page. Same pill as the "Decorate" button (profile-canvas/CanvasEditToggle),
 * on the other side.
 */
export default function OwnerEditLink() {
  return (
    <Link href="/dashboard" passHref>
    <a
      css={css`
        position: fixed;
        bottom: 24px;
        left: 24px;
        z-index: 9998;
        display: flex;
        align-items: center;
        gap: 8px;
        min-height: 44px;
        padding: 10px 16px;
        font-family: Inter, sans-serif;
        font-size: 0.85rem;
        font-weight: 500;
        color: var(--grey-4);
        background: var(--grey-1);
        border: 1px solid var(--grey-2);
        border-radius: 50px;
        box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
        text-decoration: none;
        transition: transform 0.2s ease, box-shadow 0.2s ease, background 0.2s ease;
        &:hover {
          transform: translateY(-2px);
          box-shadow: 0 4px 16px rgba(0, 0, 0, 0.15);
          background: var(--grey-2);
        }
        &:active {
          transform: translateY(0);
        }
        @media (max-width: 640px) {
          bottom: 24px;
          left: 16px;
        }
      `}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
      </svg>
      Edit my home
    </a>
    </Link>
  )
}
