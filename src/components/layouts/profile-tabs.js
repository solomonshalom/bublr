/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'

import { EASE, panelIn } from '../blocks/tokens'

/**
 * The Tabs layout's tab bar and panels. Also used inside the Sidebar layout
 * (on phones) and for a Tabs card on a Free-flow canvas.
 *
 * Colours come from the profile's CSS variables (--profile-text, --profile-muted,
 * --profile-border, --profile-soft) so themes follow along. The active pill
 * slides between tabs with the blocks' easing. Panels stay in the HTML
 * (hidden), so search engines and in-page links still see every section; the
 * URL hash (#music) opens a tab directly.
 */

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

export function usePersistentTab(ids, { hash = true } = {}) {
  const [active, setActive] = useState(ids[0])
  useEffect(() => {
    if (!hash) return undefined
    const fromHash = () => {
      const id = decodeURIComponent(window.location.hash.replace(/^#/, ''))
      if (id && ids.includes(id)) setActive(id)
    }
    fromHash()
    window.addEventListener('hashchange', fromHash)
    return () => window.removeEventListener('hashchange', fromHash)
  }, [ids.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!ids.includes(active)) setActive(ids[0])
  }, [ids.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps
  const choose = useCallback(
    id => {
      setActive(id)
      if (hash) {
        try {
          window.history.replaceState(window.history.state, '', `#${encodeURIComponent(id)}`)
        } catch (_) {
          // sandboxed frames
        }
      }
    },
    [hash]
  )
  return [active, choose]
}

export function TabBar({ tabs, active, onChange, idPrefix = 'tab', panelIdPrefix, vertical = false, compact = false, label = 'Sections' }) {
  const panelPrefix = panelIdPrefix || idPrefix
  const listRef = useRef(null)
  const [pill, setPill] = useState(null)
  // When tabs scroll sideways, fade the edge that has more, so a cut-off
  // word isn't the only hint
  const [more, setMore] = useState({ left: false, right: false })
  const checkOverflow = useCallback(() => {
    const list = listRef.current
    if (!list || vertical) return
    const left = list.scrollLeft > 2
    const right = list.scrollLeft + list.clientWidth < list.scrollWidth - 2
    setMore(m => (m.left === left && m.right === right ? m : { left, right }))
  }, [vertical])

  const measure = useCallback(() => {
    const list = listRef.current
    if (!list) return
    const button = list.querySelector(`[data-tab-id="${CSS.escape(active)}"]`)
    if (!button) return
    setPill({ x: button.offsetLeft, y: button.offsetTop, w: button.offsetWidth, h: button.offsetHeight })
  }, [active])

  useIsoLayoutEffect(() => {
    measure()
  }, [measure, tabs.length])

  useEffect(() => {
    const list = listRef.current
    if (!list || typeof ResizeObserver === 'undefined') return undefined
    const observer = new ResizeObserver(() => {
      measure()
      checkOverflow()
    })
    observer.observe(list)
    list.addEventListener('scroll', checkOverflow, { passive: true })
    return () => {
      observer.disconnect()
      list.removeEventListener('scroll', checkOverflow)
    }
  }, [measure, checkOverflow])

  // Keep the active tab in view when the bar scrolls sideways
  useEffect(() => {
    const list = listRef.current
    const button = list?.querySelector(`[data-tab-id="${CSS.escape(active)}"]`)
    if (!list || !button || vertical) return
    const left = button.offsetLeft - 16
    const right = button.offsetLeft + button.offsetWidth + 16
    if (left < list.scrollLeft) list.scrollTo({ left, behavior: 'smooth' })
    else if (right > list.scrollLeft + list.clientWidth) list.scrollTo({ left: right - list.clientWidth, behavior: 'smooth' })
  }, [active, vertical])

  const onKeyDown = event => {
    const index = tabs.findIndex(t => t.id === active)
    // Both arrow pairs work in either direction, so nobody has to guess
    const next = {
      ArrowDown: (index + 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      ArrowUp: (index - 1 + tabs.length) % tabs.length,
      ArrowLeft: (index - 1 + tabs.length) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    onChange(tabs[next].id)
    listRef.current?.querySelector(`[data-tab-id="${CSS.escape(tabs[next].id)}"]`)?.focus()
  }

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      onKeyDown={onKeyDown}
      css={css`
        position: relative;
        display: flex;
        flex-direction: ${vertical ? 'column' : 'row'};
        gap: 2px;
        padding: 4px;
        border-radius: 12px;
        border: 1px solid var(--profile-border);
        background: var(--profile-soft);
        overflow-x: ${vertical ? 'visible' : 'auto'};
        scrollbar-width: none;
        ${more.left || more.right
          ? `mask-image: linear-gradient(to right, ${more.left ? 'transparent 0, black 28px' : 'black 0'}, ${more.right ? 'black calc(100% - 36px), transparent 100%' : 'black 100%'});
             -webkit-mask-image: linear-gradient(to right, ${more.left ? 'transparent 0, black 28px' : 'black 0'}, ${more.right ? 'black calc(100% - 36px), transparent 100%' : 'black 100%'});`
          : ''}
        &::-webkit-scrollbar {
          display: none;
        }
      `}
    >
      <span
        aria-hidden="true"
        css={css`
          position: absolute;
          top: 0;
          left: 0;
          border-radius: 9px;
          background: var(--profile-bg);
          box-shadow: 0 1px 2px rgba(0, 0, 0, 0.06), 0 2px 8px rgba(0, 0, 0, 0.05);
          border: 1px solid var(--profile-border);
          opacity: ${pill ? 1 : 0};
          transition: transform 0.32s ${EASE}, width 0.32s ${EASE}, height 0.32s ${EASE}, opacity 0.2s ease;
          pointer-events: none;
          @media (prefers-reduced-motion: reduce) {
            transition: none;
          }
        `}
        style={pill ? { transform: `translate(${pill.x}px, ${pill.y}px)`, width: pill.w, height: pill.h } : undefined}
      />
      {tabs.map(tab => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${tab.id}`}
            data-tab-id={tab.id}
            aria-selected={selected}
            aria-controls={`${panelPrefix}-panel-${tab.id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            css={css`
              position: relative;
              z-index: 1;
              flex-shrink: 0;
              display: inline-flex;
              align-items: center;
              justify-content: ${vertical ? 'flex-start' : 'center'};
              gap: 8px;
              border: 0;
              background: transparent;
              font: inherit;
              font-size: ${compact ? '12.5px' : '13px'};
              font-weight: ${selected ? 500 : 400};
              color: ${selected ? 'var(--profile-text)' : 'var(--profile-muted)'};
              padding: ${compact ? '6px 10px' : vertical ? '9px 12px' : '7px 14px'};
              border-radius: 9px;
              cursor: pointer;
              white-space: nowrap;
              text-align: left;
              transition: color 0.18s ${EASE};
              -webkit-tap-highlight-color: transparent;
              &:hover {
                color: var(--profile-text);
              }
              &:focus-visible {
                outline: 2px solid var(--profile-ring);
                outline-offset: 1px;
              }
            `}
          >
            {tab.icon ? <span aria-hidden="true" css={css`font-size: 14px; line-height: 1;`}>{tab.icon}</span> : null}
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}

export function TabPanels({ tabs, active, idPrefix = 'tab' }) {
  return tabs.map(tab => {
    const selected = tab.id === active
    return (
      <div
        key={tab.id}
        role="tabpanel"
        id={`${idPrefix}-panel-${tab.id}`}
        aria-labelledby={`${idPrefix}-tab-${tab.id}`}
        hidden={!selected}
        tabIndex={0}
        css={css`
          outline: none;
          animation: ${panelIn} 0.4s ${EASE} both;
          @media (prefers-reduced-motion: reduce) {
            animation: none;
          }
        `}
      >
        {tab.node}
      </div>
    )
  })
}

// `inCard`: inside a Free-flow card, which has its own padding
export default function ProfileTabs({ tabs, idPrefix = 'profile', hash = true, compact = false, inCard = false }) {
  const ids = tabs.map(t => t.id)
  const [active, setActive] = usePersistentTab(ids, { hash })
  if (!tabs.length) return null
  if (tabs.length === 1) return <div>{tabs[0].node}</div>
  return (
    <div>
      <div css={css`margin: ${inCard ? '0 0 16px 0' : '28px 0 20px 0'};`}>
        <TabBar tabs={tabs} active={active} onChange={setActive} idPrefix={idPrefix} compact={compact} />
      </div>
      <TabPanels tabs={tabs} active={active} idPrefix={idPrefix} />
    </div>
  )
}
