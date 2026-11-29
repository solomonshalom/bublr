/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useRef, useState } from 'react'

import { EASE } from '../blocks/tokens'
import { useSmoothScroll } from '../smooth-scroll'
import { TabBar, TabPanels, usePersistentTab } from './profile-tabs'

/**
 * The Sidebar layout: the writer's intro and a menu on the left, their
 * sections on the right. With `tabs` (Sidebar + Tabs) the menu shows one
 * section at a time; without, every section is on the page and the menu
 * follows along as you scroll.
 *
 * On screens under 960px it folds into one column: the intro, then the menu
 * as a sticky row of tabs.
 */

const BREAKPOINT = 960

function scrollToSection(id, lenis) {
  const el = document.getElementById(`sidebar-section-${id}`)
  if (!el) return
  const top = el.getBoundingClientRect().top + window.scrollY - 24
  if (lenis?.scrollTo) lenis.scrollTo(top, { duration: 0.9 })
  else window.scrollTo({ top, behavior: 'smooth' })
}

export default function ProfileSidebar({ intro, footer, sections, tabs = false }) {
  const ids = sections.map(s => s.id)
  const [active, setActive] = usePersistentTab(ids, { hash: tabs })
  const lenis = useSmoothScroll()
  const spying = useRef(true)

  // Scroll spy for the stacked version
  useEffect(() => {
    if (tabs || typeof IntersectionObserver === 'undefined') return undefined
    const elements = ids.map(id => document.getElementById(`sidebar-section-${id}`)).filter(Boolean)
    const visible = new Map()
    const observer = new IntersectionObserver(
      entries => {
        entries.forEach(entry => visible.set(entry.target.id, entry.intersectionRatio))
        if (!spying.current) return
        // At the very top, the first section is the one being read
        if (window.scrollY < 80) {
          setActive(ids[0])
          return
        }
        let best = null
        let bestRatio = 0
        for (const [id, ratio] of visible) {
          if (ratio > bestRatio) {
            best = id
            bestRatio = ratio
          }
        }
        if (best) setActive(best.replace('sidebar-section-', ''))
      },
      { rootMargin: '-20% 0px -55% 0px', threshold: [0, 0.25, 0.5, 1] }
    )
    elements.forEach(el => observer.observe(el))
    return () => observer.disconnect()
  }, [tabs, ids.join('|')]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = id => {
    setActive(id)
    if (!tabs) {
      spying.current = false
      scrollToSection(id, lenis)
      setTimeout(() => {
        spying.current = true
      }, 1000)
    }
  }

  const tabList = sections.map(s => ({ id: s.id, label: s.label, icon: s.icon }))

  const content = tabs ? (
    <TabPanels tabs={sections} active={active} idPrefix="sidebar" />
  ) : (
    sections.map((section, index) => (
      <section
        key={section.id}
        id={`sidebar-section-${section.id}`}
        aria-label={section.label}
        css={css`
          scroll-margin-top: 24px;
          ${index === 0 ? '& > div > hr:first-of-type { display: none; }' : ''}
        `}
      >
        {section.node}
      </section>
    ))
  )

  return (
    <div
      css={css`
        max-width: 1100px;
        margin: 0 auto;
        /* Phones: the same margins as the One page layout */
        padding: 3rem 2.25rem 3rem 2.25rem;

        @media (min-width: ${BREAKPOINT}px) {
          display: grid;
          grid-template-columns: 320px minmax(0, 1fr);
          gap: 64px;
          padding: 3rem 2.5rem;
        }
      `}
    >
      <aside
        css={css`
          @media (min-width: ${BREAKPOINT}px) {
            position: sticky;
            top: 2rem;
            align-self: start;
            max-height: calc(100vh - 4rem);
            overflow-y: auto;
            scrollbar-width: none;
            padding-bottom: 1rem;
            /* The global rule for data-lenis-prevent sets "contain"; here a
               wheel that the sidebar can't use must carry on to the page */
            overscroll-behavior: auto !important;
            &::-webkit-scrollbar {
              display: none;
            }
          }
        `}
        data-lenis-prevent
      >
        {intro}
        {sections.length > 1 ? (
          <nav
            aria-label="Sections"
            css={css`
              margin-top: 28px;
              @media (max-width: ${BREAKPOINT - 1}px) {
                display: none;
              }
            `}
          >
            {tabs ? (
              <TabBar tabs={tabList} active={active} onChange={choose} idPrefix="sidebar" vertical label="Sections" />
            ) : (
              <SpyMenu items={tabList} active={active} onChoose={choose} />
            )}
          </nav>
        ) : null}
      </aside>

      <div css={css`min-width: 0;`}>
        {/* Phones and narrow windows: the menu becomes a sticky row of tabs */}
        {sections.length > 1 ? (
          <div
            css={css`
              @media (min-width: ${BREAKPOINT}px) {
                display: none;
              }
              position: sticky;
              top: 0;
              z-index: 20;
              margin: 24px -2.25rem 8px -2.25rem;
              padding: 8px 2.25rem;
              background: color-mix(in srgb, var(--profile-bg) 88%, transparent);
              backdrop-filter: blur(10px);
              -webkit-backdrop-filter: blur(10px);
            `}
          >
            <TabBar tabs={tabList} active={active} onChange={choose} idPrefix="sidebar-m" panelIdPrefix="sidebar" compact label="Sections" />
          </div>
        ) : null}
        {content}
        {footer}
      </div>
    </div>
  )
}

/** The stacked sidebar's menu: a plain list with a sliding marker. */
function SpyMenu({ items, active, onChoose }) {
  const listRef = useRef(null)
  const [marker, setMarker] = useState(null)
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-id="${CSS.escape(active)}"]`)
    if (el) setMarker({ y: el.offsetTop, h: el.offsetHeight })
  }, [active, items.length])
  return (
    <ul
      ref={listRef}
      css={css`
        position: relative;
        list-style: none;
        margin: 0;
        padding: 0 0 0 14px;
        border-left: 1px solid var(--profile-border);
      `}
    >
      <span
        aria-hidden="true"
        css={css`
          position: absolute;
          left: -1px;
          top: 0;
          width: 2px;
          border-radius: 2px;
          background: var(--profile-text);
          opacity: ${marker ? 1 : 0};
          transition: transform 0.32s ${EASE}, height 0.32s ${EASE};
          @media (prefers-reduced-motion: reduce) {
            transition: none;
          }
        `}
        style={marker ? { transform: `translateY(${marker.y}px)`, height: marker.h } : undefined}
      />
      {items.map(item => (
        <li key={item.id} data-id={item.id}>
          <button
            type="button"
            onClick={() => onChoose(item.id)}
            aria-current={item.id === active ? 'true' : undefined}
            css={css`
              display: flex;
              align-items: center;
              gap: 8px;
              width: 100%;
              border: 0;
              background: none;
              font: inherit;
              font-size: 13px;
              padding: 6px 0;
              text-align: left;
              cursor: pointer;
              color: ${item.id === active ? 'var(--profile-text)' : 'var(--profile-muted)'};
              font-weight: ${item.id === active ? 500 : 400};
              transition: color 0.18s ${EASE};
              &:hover {
                color: var(--profile-text);
              }
              &:focus-visible {
                outline: 2px solid var(--profile-ring);
                outline-offset: 2px;
                border-radius: 4px;
              }
            `}
          >
            {item.icon ? <span aria-hidden="true">{item.icon}</span> : null}
            {item.label}
          </button>
        </li>
      ))}
    </ul>
  )
}
