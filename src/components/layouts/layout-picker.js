/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import gsap from 'gsap'
import { useEffect, useRef } from 'react'

import { PROFILE_THEMES } from '../../lib/profile-themes'
import { prefersReducedMotion } from '../../lib/animation-config'

/**
 * Picture cards for choosing a layout or a theme. Used by onboarding and by
 * Settings → Layout & Theme, with the onboarding's (Atutsugi) hover grammar:
 * the card lifts with a hair of tilt, the picture wakes up, and the tick
 * springs in when chosen. Every card has a picture *and* words.
 */

export const LAYOUT_OPTIONS = [
  { id: 'linear', title: 'One page', desc: 'Everything on one page, top to bottom. Simple and classic.' },
  { id: 'tabs', title: 'Tabs', desc: 'Your name on top, and a tab for each thing.' },
  { id: 'sidebar', title: 'Sidebar', desc: 'You and a menu on the left, your things on the right.' },
  { id: 'freeflow', title: 'Free-flow', desc: 'A blank canvas. Put things anywhere, draw, add stickers.' },
]

export const MIX_OPTIONS = [
  { id: 'sidebar+tabs', title: 'Sidebar + Tabs', desc: 'The sidebar menu opens one thing at a time.', layout: { mode: 'sidebar', sidebarTabs: true } },
  { id: 'freeflow+tabs', title: 'Free-flow + Tabs', desc: 'A canvas with a tabbed card holding your sections.', layout: { mode: 'freeflow', sidebarTabs: false } },
]

const draw = keyframes`
  from { stroke-dashoffset: 120; }
  to { stroke-dashoffset: 0; }
`

const block = (w, h = 6, extra = '') => css`
  display: block;
  width: ${w};
  height: ${h}px;
  border-radius: 3px;
  background: var(--grey-2);
  ${extra}
`

const dot = css`
  display: block;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: var(--accent);
  opacity: 0.85;
`

function Illustration({ id, compact }) {
  const frame = css`
    position: relative;
    height: 108px;
    border-radius: 10px;
    border: 1px solid var(--border);
    background: var(--grey-1);
    overflow: hidden;
    padding: 12px;
    display: flex;
    gap: 8px;
  `
  if (id === 'linear') {
    return (
      <div css={[frame, css`flex-direction: column;`]} data-illo>
        <span css={dot} />
        <span css={block('55%')} />
        <span css={block('80%', 4, 'opacity: .6;')} />
        <span className="illo-move" css={block('100%', 14, 'margin-top: 4px;')} />
        <span css={block('100%', 14)} />
      </div>
    )
  }
  if (id === 'tabs') {
    return (
      <div css={[frame, css`flex-direction: column;`]} data-illo>
        <span css={dot} />
        <span css={block('50%')} />
        <span css={css`display: flex; gap: 4px; padding: 3px; border-radius: 6px; background: var(--accent-bg-strong); position: relative;`}>
          <span
            className="illo-pill"
            css={css`
              position: absolute;
              top: 3px;
              left: 3px;
              width: calc((100% - 14px) / 3);
              height: 10px;
              border-radius: 4px;
              background: var(--grey-1);
              box-shadow: var(--chord-shadow-sm);
            `}
          />
          {[0, 1, 2].map(i => (
            <span key={i} css={css`flex: 1; height: 10px; position: relative;`} />
          ))}
        </span>
        <span css={block('100%', 26)} />
      </div>
    )
  }
  if (id === 'sidebar') {
    return (
      <div css={frame} data-illo>
        <span css={css`width: 34%; display: flex; flex-direction: column; gap: 6px; padding-right: 8px; border-right: 1px dashed var(--border-dashed);`}>
          <span css={dot} />
          <span css={block('90%')} />
          <span className="illo-move" css={block('70%', 4, 'background: var(--accent); opacity: .7; margin-top: 4px;')} />
          <span css={block('60%', 4)} />
          <span css={block('75%', 4)} />
        </span>
        <span css={css`flex: 1; display: flex; flex-direction: column; gap: 6px;`}>
          <span css={block('100%', 22)} />
          <span css={block('100%', 22)} />
          <span css={block('100%', 22)} />
        </span>
      </div>
    )
  }
  return (
    <div css={frame} data-illo>
      <span css={block('42%', 30, 'position: absolute; left: 12px; top: 14px; transform: rotate(-3deg);')} className="illo-float" />
      <span css={block('38%', 40, 'position: absolute; right: 14px; top: 22px; transform: rotate(4deg); background: var(--accent-soft-strong);')} className="illo-float2" />
      <span css={block('30%', 22, 'position: absolute; left: 30%; bottom: 12px; transform: rotate(2deg);')} />
      <span
        aria-hidden="true"
        css={css`position: absolute; right: 22px; bottom: 8px; font-size: 18px; font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;`}
        className="illo-sticker"
      >
        ⭐
      </span>
      <svg viewBox="0 0 120 40" css={css`position: absolute; left: 8px; bottom: 6px; width: 46%; height: 34px; overflow: visible;`} aria-hidden="true">
        <path
          className="illo-ink"
          d="M4 30 C 20 4, 34 36, 50 18 S 80 4, 96 24 S 112 30, 116 14"
          fill="none"
          stroke="var(--accent)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray="120"
          css={css`
            animation: ${draw} 1.4s cubic-bezier(0.32, 0.72, 0, 1) both;
            @media (prefers-reduced-motion: reduce) {
              animation: none;
            }
          `}
        />
      </svg>
    </div>
  )
}

const cardBase = selected => css`
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
  padding: 0.75rem 0.75rem 0.9rem 0.75rem;
  min-height: 44px;
  font: inherit;
  text-align: left;
  background: ${selected ? 'var(--accent-soft)' : 'var(--grey-1)'};
  border: 1px solid ${selected ? 'var(--accent-border)' : 'var(--border)'};
  border-bottom-width: 2px;
  border-radius: 12px;
  box-shadow: var(--chord-shadow-sm);
  cursor: pointer;
  color: inherit;
  transition: background 150ms ease, border-color 150ms ease, box-shadow 450ms cubic-bezier(0.22, 1, 0.36, 1);
  &:hover {
    box-shadow: var(--chord-shadow-md);
  }
  /* A clear ring for keyboard users, unlike the soft "selected" tint */
  &:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
`

const tickStyle = css`
  position: absolute;
  top: 0.55rem;
  right: 0.55rem;
  z-index: 2;
  width: 1.5rem;
  height: 1.5rem;
  border-radius: 999px;
  background: var(--accent);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  transform: scale(0);
  [data-theme='dark'] & {
    color: #15162e;
  }
  svg {
    width: 0.8rem;
    height: 0.8rem;
  }
`

function Tick({ on }) {
  const ref = useRef(null)
  const mounted = useRef(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    if (prefersReducedMotion() || !mounted.current) {
      mounted.current = true
      gsap.set(el, { scale: on ? 1 : 0, rotation: 0 })
      return
    }
    gsap.killTweensOf(el)
    if (on) gsap.fromTo(el, { scale: 0, rotation: -135 }, { scale: 1, rotation: 0, duration: 0.65, ease: 'elastic.out(1, 0.45)' })
    else gsap.to(el, { scale: 0, rotation: 90, duration: 0.25, ease: 'power3.in' })
  }, [on])
  return (
    <span ref={ref} css={tickStyle} aria-hidden="true">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    </span>
  )
}

/** Hover: lift with a hair of tilt, the picture springs. Mouse only. */
function useWakeOnHover(tilt = 1) {
  const ref = useRef(null)
  const enter = () => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return
    const illo = el.querySelector('[data-illo]')
    gsap.killTweensOf([el, illo])
    gsap.to(el, { y: -4, rotation: 0.5 * tilt, scale: 1.012, duration: 0.45, ease: 'power3.out' })
    if (illo) {
      gsap.timeline().to(illo, { scale: 1.035, rotation: -1.2 * tilt, duration: 0.18, ease: 'power2.out' }).to(illo, { rotation: 0, duration: 0.85, ease: 'elastic.out(1, 0.35)' })
      const pill = illo.querySelector('.illo-pill')
      if (pill) gsap.fromTo(pill, { x: 0 }, { x: '100%', duration: 0.5, ease: 'power3.inOut', yoyo: true, repeat: 1 })
      const move = illo.querySelector('.illo-move')
      if (move) gsap.fromTo(move, { y: 0 }, { y: -3, duration: 0.3, ease: 'back.out(3)', yoyo: true, repeat: 1 })
      const ink = illo.querySelector('.illo-ink')
      if (ink) gsap.fromTo(ink, { strokeDashoffset: 120 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power2.out' })
      const sticker = illo.querySelector('.illo-sticker')
      if (sticker) gsap.fromTo(sticker, { scale: 0.6, rotation: -40 }, { scale: 1, rotation: 0, duration: 0.7, ease: 'elastic.out(1, 0.4)' })
    }
  }
  const leave = () => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return
    const illo = el.querySelector('[data-illo]')
    gsap.killTweensOf([el, illo])
    gsap.to([el, illo].filter(Boolean), { y: 0, rotation: 0, scale: 1, duration: 0.35, ease: 'power3.out', clearProps: 'transform' })
  }
  const press = () => {
    const el = ref.current
    if (!el || prefersReducedMotion()) return
    gsap.timeline().to(el, { scale: 0.97, duration: 0.08, ease: 'power2.in' }).to(el, { scale: 1, duration: 0.5, ease: 'elastic.out(1.1, 0.45)' })
  }
  return { ref, enter, leave, press }
}

function LayoutCard({ option, selected, onSelect, index, compact }) {
  const { ref, enter, leave, press } = useWakeOnHover(index % 2 ? 1 : -1)
  return (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => {
        press()
        onSelect(option.id)
      }}
      onMouseEnter={enter}
      onMouseLeave={leave}
      css={[
        cardBase(selected),
        compact &&
          css`
            flex-direction: row;
            align-items: center;
            gap: 0.85rem;
            padding: 0.6rem 2.4rem 0.6rem 0.6rem;
          `,
      ]}
    >
      <Tick on={selected} />
      {compact ? (
        // The same picture, shrunk as a whole so nothing inside is cut off
        <span css={css`flex-shrink: 0; width: 132px; zoom: 0.72;`}>
          <Illustration id={option.id} />
        </span>
      ) : (
        <Illustration id={option.id} />
      )}
      <span css={css`min-width: 0;`}>
        <span css={css`display: block; font-size: 0.95rem; font-weight: 500; color: var(--grey-5);`}>{option.title}</span>
        <span css={css`display: block; font-size: 0.8rem; color: var(--grey-3); line-height: 1.5; margin-top: 0.2rem;`}>{option.desc}</span>
      </span>
    </button>
  )
}

export function LayoutCards({ value, onChange, columns = 4, compact = false }) {
  return (
    <div
      role="radiogroup"
      aria-label="Layout"
      css={css`
        display: grid;
        grid-template-columns: repeat(${columns}, minmax(0, 1fr));
        gap: 0.6rem;
        @media (max-width: 900px) {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        @media (max-width: 460px) {
          grid-template-columns: 1fr;
        }
      `}
    >
      {LAYOUT_OPTIONS.map((option, index) => (
        <LayoutCard key={option.id} option={option} index={index} compact={compact} selected={value === option.id} onSelect={onChange} />
      ))}
    </div>
  )
}

export function MixChips({ value, onChange }) {
  return (
    <div css={css`display: flex; flex-wrap: wrap; gap: 0.5rem;`}>
      {MIX_OPTIONS.map(option => {
        const on = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? null : option.id)}
            css={css`
              display: inline-flex;
              flex-direction: column;
              align-items: flex-start;
              gap: 0.15rem;
              min-height: 44px;
              padding: 0.55rem 0.85rem;
              border-radius: 10px;
              font: inherit;
              text-align: left;
              cursor: pointer;
              border: 1px solid ${on ? 'var(--accent-border)' : 'var(--border)'};
              border-bottom-width: 2px;
              background: ${on ? 'var(--accent-soft)' : 'var(--grey-1)'};
              transition: background 150ms ease, border-color 150ms ease, transform 80ms ease;
              &:hover {
                border-color: var(--accent-border);
              }
              &:active {
                transform: translateY(1px);
              }
            `}
          >
            <span css={css`font-size: 0.85rem; font-weight: 500; color: ${on ? 'var(--accent-foreground)' : 'var(--grey-5)'};`}>
              {on ? '✓ ' : '+ '}
              {option.title}
            </span>
            <span css={css`font-size: 0.75rem; color: var(--grey-3);`}>{option.desc}</span>
          </button>
        )
      })}
    </div>
  )
}

function ThemeCard({ theme, selected, onSelect, index }) {
  const { ref, enter, leave, press } = useWakeOnHover(index % 2 ? 1 : -1)
  const [bg, ink, accent] = theme.swatch
  return (
    <button
      ref={ref}
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={() => {
        press()
        onSelect(theme.id)
      }}
      onMouseEnter={enter}
      onMouseLeave={leave}
      css={cardBase(selected)}
    >
      <Tick on={selected} />
      <div
        data-illo
        css={css`
          height: 84px;
          border-radius: 10px;
          border: 1px solid rgba(0, 0, 0, 0.08);
          background: ${bg};
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 6px;
          ${theme.band ? `border-top: 5px solid ${theme.band};` : ''}
        `}
      >
        <span css={css`width: 14px; height: 14px; border-radius: 99px; background: ${accent};`} />
        <span css={css`width: 60%; height: 7px; border-radius: 3px; background: ${ink};`} />
        <span css={css`width: 85%; height: 4px; border-radius: 3px; background: ${ink}; opacity: 0.35;`} />
        <span css={css`width: 70%; height: 4px; border-radius: 3px; background: ${ink}; opacity: 0.35;`} />
      </div>
      <span>
        <span css={css`display: block; font-size: 0.9rem; font-weight: 500; color: var(--grey-5);`}>{theme.name}</span>
        <span css={css`display: block; font-size: 0.75rem; color: var(--grey-3); line-height: 1.45; margin-top: 0.15rem;`}>{theme.blurb}</span>
      </span>
    </button>
  )
}

export function ThemeCards({ value, onChange, label = 'Theme' }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      css={css`
        display: grid;
        /* Nine themes: three by three, two across on phones */
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.6rem;
        @media (max-width: 520px) {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      `}
    >
      {PROFILE_THEMES.map((theme, index) => (
        <ThemeCard key={theme.id} theme={theme} index={index} selected={value === theme.id} onSelect={onChange} />
      ))}
    </div>
  )
}

/**
 * Themes as compact chips (a two-colour dot and the name), for onboarding
 * and the dashboard's own look, so they don't read as a second copy of the
 * profile theme cards.
 */
export function ThemeChips({ value, onChange, label = 'Colours' }) {
  return (
    <div role="radiogroup" aria-label={label} css={css`display: flex; flex-wrap: wrap; gap: 0.45rem;`}>
      {PROFILE_THEMES.map(theme => {
        const on = value === theme.id
        return (
          <button
            key={theme.id}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(theme.id)}
            css={css`
              display: inline-flex;
              align-items: center;
              gap: 0.45rem;
              min-height: 44px;
              padding: 0 0.85rem 0 0.45rem;
              border-radius: 999px;
              font: inherit;
              font-size: 0.85rem;
              cursor: pointer;
              color: ${on ? 'var(--accent-foreground)' : 'var(--grey-4)'};
              background: ${on ? 'var(--accent-soft)' : 'var(--grey-1)'};
              border: 1px solid ${on ? 'var(--accent-border)' : 'var(--border)'};
              transition: background 150ms ease, border-color 150ms ease, transform 80ms ease;
              &:active {
                transform: translateY(1px);
              }
              &:focus-visible {
                outline: 2px solid var(--accent);
                outline-offset: 2px;
              }
            `}
          >
            <span
              aria-hidden="true"
              css={css`
                width: 1.8rem;
                height: 1.8rem;
                border-radius: 999px;
                background: linear-gradient(135deg, ${theme.swatch[0]} 0 50%, ${theme.swatch[2]} 50% 100%);
                box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.12);
              `}
            />
            {on ? '✓ ' : ''}
            {theme.name}
          </button>
        )
      })}
    </div>
  )
}
