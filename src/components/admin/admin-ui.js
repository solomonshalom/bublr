/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { avatarUrl } from '../../lib/avatar'

/**
 * The admin console's small parts. Everything here is the dashboard's own
 * language (tokens from _app, the Subscribers table, the post list's Draft
 * badge, DsTray/DsTile surfaces, the Search field), so the console reads as
 * part of Bublr rather than a tool bolted on.
 */

/* ------------------------------------------------------------ formatting */

const numberFormat = typeof Intl !== 'undefined' ? new Intl.NumberFormat('en-US') : null
const compactFormat = typeof Intl !== 'undefined' ? new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 }) : null

export const fmtNum = n => (numberFormat ? numberFormat.format(n || 0) : String(n || 0))
export const fmtCompact = n => ((n || 0) < 10000 ? fmtNum(n) : compactFormat ? compactFormat.format(n) : String(n))

export function fmtDate(ms, { time = false } = {}) {
  if (!ms) return '—'
  const options = { year: 'numeric', month: 'short', day: 'numeric' }
  if (time) Object.assign(options, { hour: 'numeric', minute: '2-digit' })
  return new Date(ms).toLocaleDateString('en-US', options)
}

export function fmtRelative(ms, now = Date.now()) {
  if (!ms) return '—'
  const diff = Math.max(0, now - ms)
  const minute = 60 * 1000
  const hour = 60 * minute
  const day = 24 * hour
  if (diff < minute) return 'just now'
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`
  if (diff < day) return `${Math.floor(diff / hour)}h ago`
  if (diff < 30 * day) return `${Math.floor(diff / day)}d ago`
  return fmtDate(ms)
}

export const plural = (n, one, many = `${one}s`) => `${fmtNum(n)} ${n === 1 ? one : many}`

/* ----------------------------------------------------------------- icons */

const icon = paths =>
  function Icon({ size = 14 }) {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {paths}
      </svg>
    )
  }

export const ExternalIcon = icon(
  <>
    <path d="M15 3h6v6" />
    <path d="M10 14 21 3" />
    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
  </>
)
export const CloseIcon = icon(
  <>
    <path d="M18 6 6 18" />
    <path d="m6 6 12 12" />
  </>
)
export const RefreshIcon = icon(
  <>
    <path d="M21 12a9 9 0 1 1-2.64-6.36" />
    <path d="M21 3v6h-6" />
  </>
)
export const DownloadIcon = icon(
  <>
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="7 10 12 15 17 10" />
    <line x1="12" y1="15" x2="12" y2="3" />
  </>
)
export const SearchIcon = icon(
  <>
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </>
)
export const ShieldIcon = icon(
  <>
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </>
)
export const LockIcon = icon(
  <>
    <rect x="4" y="11" width="16" height="10" rx="2" />
    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
  </>
)

/* ---------------------------------------------------------------- layout */

export const wideBodyStyle = css`
  max-width: 1120px;
  margin: 0 auto;
  padding: 1.75rem 1.5rem 4rem 1.5rem;

  @media (max-width: 720px) {
    padding: 1.25rem 1rem 3rem 1rem;
  }
`

export const sectionTitleStyle = css`
  font-family: 'Inter', sans-serif;
  font-size: 0.78rem;
  font-weight: 500;
  color: var(--grey-3);
  text-transform: uppercase;
  letter-spacing: 0.08em;
  margin: 0;
`

export const mutedStyle = css`
  color: var(--grey-3);
  font-size: 0.8rem;
  line-height: 1.5;
`

export const headerButtonStyle = css`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  color: var(--grey-4);
  background: var(--grey-1);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0.4rem 0.65rem;
  cursor: pointer;
  text-decoration: none;
  transition: background 150ms ease, border-color 150ms ease;

  &:hover:not(:disabled) {
    background: var(--accent-bg);
    border-color: var(--grey-3);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  @media (max-width: 560px) {
    span {
      display: none;
    }
  }
`

const spin = keyframes`
  to { transform: rotate(360deg); }
`
export const spinningStyle = css`
  svg {
    animation: ${spin} 0.9s linear infinite;
  }
  @media (prefers-reduced-motion: reduce) {
    svg {
      animation: none;
    }
  }
`

export const emptyStateStyle = css`
  border: 1px dashed var(--border-dashed);
  border-radius: 6px;
  padding: 2.25rem 1.5rem;
  text-align: center;
  color: var(--grey-3);
  font-size: 0.9rem;
  line-height: 1.55;
  background: var(--accent-bg);
`

/* ----------------------------------------------------------------- badges */

const badgeStyle = css`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.65rem;
  font-weight: 500;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--grey-3);
  background: var(--accent-bg-strong);
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0.05rem 0.35rem;
  line-height: 1.4;
  white-space: nowrap;
  flex-shrink: 0;
`

const DOTS = {
  live: 'var(--green)',
  flagged: '#d97706',
  removed: '#e5484d',
  held: 'var(--grey-3)',
  accent: 'var(--accent)',
  danger: '#e5484d',
  warn: '#d97706',
  ok: 'var(--green)',
}

/** The post list's Draft badge, with an optional coloured dot for state. */
export function Badge({ tone, children, title }) {
  const dot = DOTS[tone]
  return (
    <span css={badgeStyle} title={title}>
      {dot && (
        <span
          aria-hidden="true"
          css={css`
            width: 6px;
            height: 6px;
            border-radius: 50%;
            background: ${dot};
          `}
        />
      )}
      {children}
    </span>
  )
}

/* ----------------------------------------------------------------- avatar */

export function Avatar({ src, seed, size = 22, alt = '' }) {
  const [failed, setFailed] = useState(false)
  const url = !src || failed ? avatarUrl(seed || 'bublr') : src
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={alt}
      width={size}
      height={size}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      css={css`
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        object-fit: cover;
        flex-shrink: 0;
        background: var(--accent-bg-strong);
        border: 1px solid var(--border);
      `}
    />
  )
}

/* ------------------------------------------------------------- stat tiles */

export const statGridStyle = css`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.4rem;

  @media (max-width: 900px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`

export function StatTile({ label, value, sub, onClick, active }) {
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      css={css`
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
        text-align: left;
        font: inherit;
        background: var(--grey-1);
        border: 1px solid ${active ? 'var(--accent-border)' : 'var(--border)'};
        border-radius: 7px;
        padding: 0.85rem 1rem;
        box-shadow: var(--chord-shadow-sm);
        min-width: 0;
        transition: border-color 150ms ease, background 150ms ease;
        ${onClick
          ? `cursor: pointer;
             &:hover { border-color: var(--grey-3); background: var(--accent-bg-strong); }
             &:focus-visible { outline: none; box-shadow: 0 0 0 3px var(--accent-soft); border-color: var(--accent-border); }`
          : ''}
      `}
    >
      <span
        css={css`
          font-size: 0.68rem;
          font-weight: 500;
          color: var(--grey-3);
          text-transform: uppercase;
          letter-spacing: 0.08em;
        `}
      >
        {label}
      </span>
      <span
        css={css`
          font-size: 1.55rem;
          font-weight: 500;
          color: var(--grey-5);
          font-variant-numeric: tabular-nums;
          letter-spacing: -0.02em;
          line-height: 1.1;
        `}
      >
        {value}
      </span>
      {sub && (
        <span
          css={css`
            font-size: 0.75rem;
            color: var(--grey-3);
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
          `}
        >
          {sub}
        </span>
      )}
    </Tag>
  )
}

/* ---------------------------------------------------------------- toolbar */

export const toolbarStyle = css`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.6rem 0.75rem;
  margin: 0 0 1.1rem 0;
`

const searchWrap = css`
  position: relative;
  flex: 1 1 260px;
  min-width: 200px;
`

const searchInput = css`
  display: block;
  width: 100%;
  padding: 0.5rem 2.6rem 0.5rem 2.15rem;
  background: var(--accent-bg);
  border: 1px dashed var(--border-dashed);
  outline: none;
  border-radius: 6px;
  font-family: 'Inter', sans-serif;
  font-size: 0.875rem;
  color: var(--grey-4);
  transition: border-color 150ms ease, background 150ms ease, box-shadow 150ms ease;

  &::placeholder {
    color: var(--grey-3);
  }
  &:hover {
    border-color: var(--border);
  }
  &:focus {
    background: var(--grey-1);
    border: 1px solid var(--accent-border);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
  &::-webkit-search-cancel-button {
    display: none;
  }
`

/** The dashboard's search field. Press / anywhere on the page to jump into it. */
export function SearchField({ value, onChange, placeholder, label }) {
  const ref = useRef(null)
  useEffect(() => {
    const onKey = event => {
      if (event.key !== '/' || event.metaKey || event.ctrlKey || event.altKey) return
      const el = document.activeElement
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable)) return
      if (document.querySelector('[aria-modal="true"]')) return
      event.preventDefault()
      ref.current?.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div css={searchWrap}>
      <span
        css={css`
          position: absolute;
          left: 0.7rem;
          top: 50%;
          transform: translateY(-50%);
          color: var(--grey-3);
          display: inline-flex;
          pointer-events: none;
        `}
      >
        <SearchIcon />
      </span>
      <input
        ref={ref}
        type="search"
        css={searchInput}
        value={value}
        placeholder={placeholder}
        aria-label={label || placeholder}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => {
          if (e.key === 'Escape' && value) {
            e.stopPropagation()
            onChange('')
          }
        }}
        spellCheck={false}
        autoComplete="off"
      />
      <kbd
        aria-hidden="true"
        css={css`
          position: absolute;
          right: 0.55rem;
          top: 50%;
          transform: translateY(-50%);
          font-family: 'Inter', sans-serif;
          font-size: 0.68rem;
          color: var(--grey-3);
          border: 1px solid var(--border);
          border-bottom-width: 2px;
          border-radius: 4px;
          padding: 0 0.3rem;
          line-height: 1.35;
          background: var(--grey-1);
          @media (hover: none) {
            display: none;
          }
        `}
      >
        /
      </kbd>
    </div>
  )
}

export const selectStyle = css`
  font-family: 'Inter', sans-serif;
  font-size: 0.8rem;
  color: var(--grey-4);
  background: var(--grey-1);
  border: 1px solid var(--border);
  border-radius: 6px;
  padding: 0.42rem 1.7rem 0.42rem 0.6rem;
  cursor: pointer;
  appearance: none;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236f6f6f' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
  background-repeat: no-repeat;
  background-position: right 0.5rem center;

  &:hover {
    border-color: var(--grey-3);
  }
  &:focus-visible {
    outline: none;
    border-color: var(--accent-border);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
`

/** Filters as the dashboard's segmented control, with counts. Scrolls sideways on phones. */
export function FilterTabs({ value, options, counts, onChange, label }) {
  return (
    <div
      role="tablist"
      aria-label={label}
      css={css`
        display: inline-flex;
        max-width: 100%;
        overflow-x: auto;
        padding: 3px;
        gap: 2px;
        border-radius: 8px;
        background: var(--accent-bg-strong);
        border: 1px solid var(--border);
        scrollbar-width: none;
        &::-webkit-scrollbar {
          display: none;
        }
      `}
    >
      {options.map(option => {
        const selected = option.value === value
        const count = counts ? counts[option.value] : null
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={selected}
            onClick={() => onChange(option.value)}
            css={css`
              display: inline-flex;
              align-items: center;
              gap: 0.35rem;
              border: 0;
              font: inherit;
              font-size: 0.8rem;
              padding: 0.35rem 0.7rem;
              border-radius: 6px;
              white-space: nowrap;
              cursor: pointer;
              color: ${selected ? 'var(--grey-5)' : 'var(--grey-3)'};
              background: ${selected ? 'var(--grey-1)' : 'transparent'};
              box-shadow: ${selected ? 'var(--chord-shadow-sm)' : 'none'};
              font-weight: ${selected ? 500 : 400};
              transition: background 150ms ease, color 150ms ease, box-shadow 150ms ease;
              &:hover {
                color: var(--grey-5);
              }
              &:focus-visible {
                outline: none;
                box-shadow: 0 0 0 2px var(--accent-border);
              }
            `}
          >
            {option.label}
            {count != null && (
              <span
                css={css`
                  font-size: 0.7rem;
                  color: var(--grey-3);
                  font-variant-numeric: tabular-nums;
                `}
              >
                {fmtCompact(count)}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/* ----------------------------------------------------------------- tables */

export const tableWrapStyle = css`
  width: 100%;
  overflow-x: auto;
`

export const tableStyle = css`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
  table-layout: auto;
`

export const thStyle = css`
  text-align: left;
  font-weight: 500;
  font-size: 0.7rem;
  color: var(--grey-3);
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 0.55rem 0.6rem;
  border-bottom: 1px dashed var(--border-dashed);
  white-space: nowrap;

  &:first-of-type {
    padding-left: 0;
  }
  &:last-of-type {
    padding-right: 0;
  }
`

export const thNumStyle = css`
  ${thStyle};
  text-align: right;
`

export const rowStyle = css`
  cursor: pointer;
  transition: background 120ms ease;

  &:hover,
  &:focus-visible {
    background: var(--accent-soft);
    outline: none;
  }
  &[aria-selected='true'] {
    background: var(--accent-soft);
  }
`

export const tdStyle = css`
  padding: 0.7rem 0.6rem;
  border-bottom: 1px dashed var(--border-dashed);
  color: var(--grey-4);
  vertical-align: middle;

  &:first-of-type {
    padding-left: 0;
  }
  &:last-of-type {
    padding-right: 0;
  }
`

export const tdNumStyle = css`
  ${tdStyle};
  text-align: right;
  color: var(--grey-3);
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
`

export const checkboxCell = css`
  ${tdStyle};
  width: 2rem;
  padding-right: 0;

  input {
    width: 14px;
    height: 14px;
    accent-color: var(--accent);
    cursor: pointer;
    vertical-align: middle;
  }
`

export const showMoreStyle = css`
  display: flex;
  justify-content: center;
  margin-top: 1.25rem;
`

/* ----------------------------------------------------------------- notice */

export function Notice({ tone = 'neutral', title, children }) {
  const edge = tone === 'danger' ? 'rgba(229, 72, 77, 0.45)' : tone === 'warn' ? 'rgba(217, 119, 6, 0.45)' : 'var(--border-dashed)'
  return (
    <div
      role={tone === 'danger' ? 'alert' : undefined}
      css={css`
        background: var(--accent-bg);
        border: 1px dashed ${edge};
        border-radius: 6px;
        padding: 0.7rem 0.9rem;
        font-size: 0.85rem;
        color: var(--grey-4);
        line-height: 1.5;
      `}
    >
      {title && (
        <p
          css={css`
            font-size: 0.68rem;
            font-weight: 500;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: ${tone === 'danger' ? '#e5484d' : tone === 'warn' ? '#d97706' : 'var(--grey-3)'};
            margin-bottom: 0.25rem;
          `}
        >
          {title}
        </p>
      )}
      {children}
    </div>
  )
}

/* ------------------------------------------------------------- meta list */

export function MetaList({ rows }) {
  return (
    <dl
      css={css`
        display: grid;
        grid-template-columns: minmax(7.5rem, max-content) 1fr;
        gap: 0;
        margin: 0;
        font-size: 0.84rem;

        dt,
        dd {
          padding: 0.5rem 0;
          border-bottom: 1px dashed var(--border-dashed);
          margin: 0;
        }
        dt {
          color: var(--grey-3);
          padding-right: 1rem;
        }
        dd {
          color: var(--grey-4);
          min-width: 0;
          overflow-wrap: anywhere;
          font-variant-numeric: tabular-nums;
        }
        a {
          color: var(--accent-foreground);
          text-decoration: none;
        }
        a:hover {
          text-decoration: underline;
        }
        code {
          font-family: 'JetBrains Mono', ui-monospace, monospace;
          font-size: 0.75rem;
        }
      `}
    >
      {rows
        .filter(Boolean)
        .map(([label, value]) => (
          <div key={label} css={css`display: contents;`}>
            <dt>{label}</dt>
            <dd>{value ?? '—'}</dd>
          </div>
        ))}
    </dl>
  )
}

/* ------------------------------------------------------------------ panel */

const panelIn = keyframes`
  from { transform: translateX(24px); opacity: 0; }
  to { transform: translateX(0); opacity: 1; }
`
const fadeIn = keyframes`
  from { opacity: 0; }
  to { opacity: 1; }
`

/**
 * A sheet that slides in from the right, over the page. Portaled to <body>
 * (the dashboard's page transition would otherwise pin it to the page).
 * aria-modal turns the dashboard's single-key shortcuts off while it's open.
 */
export function Panel({ label, onClose, header, children }) {
  const [mounted, setMounted] = useState(false)
  const sheetRef = useRef(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!mounted) return undefined
    const previous = document.activeElement
    sheetRef.current?.focus({ preventScroll: true })
    const onKey = event => {
      if (event.key === 'Escape') {
        const el = document.activeElement
        // Escape in a field clears or leaves the field first
        if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') && el.value) return
        event.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (previous && typeof previous.focus === 'function') previous.focus({ preventScroll: true })
    }
  }, [mounted, onClose])

  if (!mounted) return null

  return createPortal(
    <div
      css={css`
        position: fixed;
        inset: 0;
        z-index: 60;
        font-family: 'Inter', sans-serif;
      `}
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        css={css`
          position: absolute;
          inset: 0;
          background: rgba(0, 0, 0, 0.28);
          animation: ${fadeIn} 180ms ease;
          @media (prefers-reduced-motion: reduce) {
            animation: none;
          }
        `}
      />
      <div
        ref={sheetRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        data-lenis-prevent
        css={css`
          position: absolute;
          top: 0;
          right: 0;
          bottom: 0;
          width: min(600px, 100vw);
          display: flex;
          flex-direction: column;
          background: var(--grey-1);
          border-left: 1px dashed var(--border-dashed);
          box-shadow: var(--chord-shadow-md), 0 18px 48px rgba(0, 0, 0, 0.12);
          outline: none;
          animation: ${panelIn} 260ms cubic-bezier(0.32, 0.72, 0, 1);
          @media (prefers-reduced-motion: reduce) {
            animation: none;
          }
        `}
      >
        <div
          css={css`
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            min-height: var(--page-header-height);
            padding: 0 1rem 0 1.25rem;
            background: var(--muted);
            border-bottom: 1px dashed var(--border-dashed);
            flex-shrink: 0;
          `}
        >
          <div css={css`display: flex; align-items: center; gap: 0.5rem; min-width: 0; flex-wrap: wrap;`}>{header}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            title="Close (Esc)"
            css={css`
              display: inline-flex;
              align-items: center;
              justify-content: center;
              width: 1.75rem;
              height: 1.75rem;
              padding: 0;
              background: transparent;
              border: 1px solid transparent;
              border-radius: 4px;
              color: var(--grey-3);
              cursor: pointer;
              flex-shrink: 0;
              transition: background 150ms ease, color 150ms ease, border-color 150ms ease;
              &:hover {
                background: var(--accent-soft);
                color: var(--accent-foreground);
                border-color: var(--accent-border);
              }
            `}
          >
            <CloseIcon />
          </button>
        </div>
        <div
          css={css`
            flex: 1;
            overflow-y: auto;
            overscroll-behavior: contain;
            padding: 1.25rem 1.25rem 3rem 1.25rem;
          `}
        >
          {children}
        </div>
      </div>
    </div>,
    document.body
  )
}

export const panelSectionStyle = css`
  margin-top: 1.6rem;
  padding-top: 1.4rem;
  border-top: 1px dashed var(--border-dashed);

  & > h3 {
    font-family: 'Inter', sans-serif;
    font-size: 0.72rem;
    font-weight: 500;
    color: var(--grey-3);
    text-transform: uppercase;
    letter-spacing: 0.08em;
    margin: 0 0 0.85rem 0;
  }
`

export const actionRowStyle = css`
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
`

export const linkButtonStyle = css`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.8rem;
  color: var(--grey-3);
  text-decoration: none;
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  font-family: inherit;
  border-bottom: 1px dotted var(--grey-2);
  transition: color 120ms ease, border-color 120ms ease;

  &:hover {
    color: var(--grey-5);
    border-bottom-color: var(--grey-3);
  }
`
