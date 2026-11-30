/** @jsxImportSource @emotion/react */
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useState } from 'react'
import { css } from '@emotion/react'

import { useSidebar } from './dashboard-layout'
import { PODCAST_PATH, PODCAST_SECTIONS, PODCAST_SECTION_EVENT, sectionScrollOffset } from './podcast-sections'
import { isOwnerUid, ADMIN_PATH } from '../../lib/admin/access'

/* Rows run edge to edge; their icons and text sit on the sidebar's one gutter (--sb-gutter) */
const navWrapStyle = css`
  display: flex;
  flex-direction: column;
`

const linkStyle = css`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.55rem var(--sb-gutter);
  font-size: 0.9rem;
  color: var(--grey-3);
  text-decoration: none;
  border-top: 1px dashed var(--border-dashed);
  border-bottom: 1px dashed var(--border-dashed);
  margin-top: -1px;
  transition: background 120ms ease, color 120ms ease, border-color 120ms ease;
  cursor: pointer;

  &:hover {
    background: var(--accent-soft);
    color: var(--accent-foreground);
    border-top-style: solid;
    border-bottom-style: solid;
    border-color: var(--accent-border);
  }

  svg {
    flex-shrink: 0;
    color: currentColor;
  }
`

const activeLinkStyle = css`
  background: var(--accent-soft);
  color: var(--accent-foreground);
  border-top-style: solid;
  border-bottom-style: solid;
  border-color: var(--accent-border);
  cursor: default;
  font-weight: 500;

  &:hover {
    background: var(--accent-soft);
    color: var(--accent-foreground);
    border-color: var(--accent-border);
  }
`

/* A quiet label over each group of settings, in the section-title style */
const groupLabelStyle = css`
  margin: 1.1rem 0 0.45rem 0;
  padding: 0 var(--sb-gutter);
  font-size: 0.68rem;
  font-weight: 500;
  color: var(--grey-3);
  text-transform: uppercase;
  letter-spacing: 0.08em;
`

const firstGroupLabelStyle = css`
  margin-top: 0.3rem;
`

/* The chevron sits in an icon-sized box, so "Back to Dashboard" starts where the labels below start */
const backLinkStyle = css`
  display: inline-flex;
  align-self: flex-start;
  align-items: center;
  gap: 0.65rem;
  margin: 0 0 0.65rem 0;
  padding: 0 var(--sb-gutter);
  font-size: 0.78rem;
  color: var(--grey-3);
  text-decoration: none;
  cursor: pointer;
  transition: color 120ms ease;

  &:hover {
    color: var(--accent-foreground);
  }

  svg {
    flex-shrink: 0;
    width: 16px;
  }
`

/* Podcast: a row that opens into its page's sections */
const groupRowStyle = css`
  position: relative;
  display: flex;
  flex-direction: column;
`

const groupLinkStyle = css`
  padding-right: calc(var(--sb-gutter) + 1.6rem);
`

const groupToggleStyle = css`
  position: absolute;
  top: 50%;
  right: calc(var(--sb-gutter) - 0.35rem);
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.5rem;
  height: 1.5rem;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: transparent;
  color: var(--grey-3);
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;

  &:hover {
    background: var(--accent-soft);
    color: var(--accent-foreground);
  }

  svg {
    transition: transform 200ms cubic-bezier(0.32, 0.72, 0, 1);
  }

  &[aria-expanded='true'] svg {
    transform: rotate(90deg);
  }
`

/* Opens by animating the row track from 0 to its height; hidden links can't be tabbed to */
const subWrapStyle = css`
  display: grid;
  grid-template-rows: 0fr;
  visibility: hidden;
  transition: grid-template-rows 220ms cubic-bezier(0.32, 0.72, 0, 1), visibility 0s linear 220ms;

  &[data-open='true'] {
    grid-template-rows: 1fr;
    visibility: visible;
    transition: grid-template-rows 220ms cubic-bezier(0.32, 0.72, 0, 1), visibility 0s;
  }

  & > div {
    min-height: 0;
    overflow: hidden;
  }

  @media (prefers-reduced-motion: reduce) {
    transition: none;
    &[data-open='true'] {
      transition: none;
    }
  }
`

/* A dashed guide runs down from the Podcast icon; the sub-links line up with the labels */
const subListStyle = css`
  position: relative;
  list-style: none;
  margin: 0;
  padding: 0.3rem 0 0.45rem 0;

  &::before {
    content: '';
    position: absolute;
    top: 0.3rem;
    bottom: 0.45rem;
    left: calc(var(--sb-gutter) + 7.5px);
    border-left: 1px dashed var(--border-dashed);
  }
`

const subLinkStyle = css`
  position: relative;
  display: block;
  padding: 0.3rem var(--sb-gutter) 0.3rem calc(var(--sb-gutter) + 16px + 0.65rem);
  font-size: 0.82rem;
  line-height: 1.4;
  color: var(--grey-3);
  text-decoration: none;
  cursor: pointer;
  transition: background 120ms ease, color 120ms ease;

  &:hover {
    background: var(--accent-soft);
    color: var(--accent-foreground);
  }

  &[aria-current='location'] {
    color: var(--accent-foreground);
    font-weight: 500;
  }

  &[aria-current='location']::before {
    content: '';
    position: absolute;
    top: 0.3rem;
    bottom: 0.3rem;
    left: calc(var(--sb-gutter) + 7px);
    border-left: 2px solid var(--accent-foreground);
    border-radius: 1px;
  }
`

const PostsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M3 9h18" />
    <path d="M9 21V9" />
  </svg>
)

const ListIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
    <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />
  </svg>
)

const UsersIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

const SettingsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
  </svg>
)

const PersonalIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
)

const CustomizationIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="13.5" cy="6.5" r="2.5" />
    <path d="M19 11.5 12 5l-9 9 6.5 6.5L19 11.5z" />
    <path d="M2 22h20" />
  </svg>
)

const AdvancedIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m12 3-1.91 5.86a2 2 0 0 1-1.27 1.27L3 12l5.82 1.87a2 2 0 0 1 1.27 1.27L12 21l1.87-5.82a2 2 0 0 1 1.27-1.27L21 12l-5.82-1.87a2 2 0 0 1-1.27-1.27L12 3z" />
    <path d="M5 3v4" />
    <path d="M19 17v4" />
    <path d="M3 5h4" />
    <path d="M17 19h4" />
  </svg>
)

const DeveloperIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="16 18 22 12 16 6" />
    <polyline points="8 6 2 12 8 18" />
  </svg>
)

const GalleryIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <circle cx="9" cy="9" r="2" />
    <path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21" />
  </svg>
)

const MusicIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 18V5l12-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="18" cy="16" r="3" />
  </svg>
)

const ShopIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
    <path d="M3 6h18" />
    <path d="M16 10a4 4 0 0 1-8 0" />
  </svg>
)

const MapIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 10c0 4.99-5.54 10.19-7.4 11.79a1 1 0 0 1-1.2 0C9.54 20.19 4 14.99 4 10a8 8 0 0 1 16 0" />
    <circle cx="12" cy="10" r="3" />
  </svg>
)

const PodcastIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="2" width="6" height="12" rx="3" />
    <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
    <path d="M12 18v4" />
    <path d="M8 22h8" />
  </svg>
)

const LayoutIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="2" />
    <path d="M9 3v18" />
    <path d="M9 9h12" />
  </svg>
)

const AdminIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    <path d="m9 12 2 2 4-4" />
  </svg>
)

const OverviewIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 3v18h18" />
    <path d="M7 15v2" />
    <path d="M11 11v6" />
    <path d="M15 7v10" />
    <path d="M19 12v5" />
  </svg>
)

const WritersIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
    <circle cx="9" cy="7" r="4" />
    <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
    <path d="M16 3.13a4 4 0 0 1 0 7.75" />
  </svg>
)

const ActivityIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 8v4l3 3" />
    <circle cx="12" cy="12" r="9" />
  </svg>
)

const ChevronRightIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="9 18 15 12 9 6" />
  </svg>
)

const ChevronLeftIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="15 18 9 12 15 6" />
  </svg>
)

// Podcast (with its sections) goes right after Posts; see PodcastGroup
const postsLink = { href: '/dashboard', label: 'Posts', icon: <PostsIcon />, matchExact: true }
const mainLinks = [
  { href: '/dashboard/list', label: 'Reading List', icon: <ListIcon /> },
  { href: '/dashboard/subscribers', label: 'Subscribers', icon: <UsersIcon /> },
  { href: '/dashboard/settings', label: 'Customize', icon: <SettingsIcon /> },
]

// Settings in three groups, so the list reads at a glance
const settingsGroups = [
  {
    label: 'Your home',
    links: [
      { href: '/dashboard/settings/personal', label: 'Personal', icon: <PersonalIcon /> },
      { href: '/dashboard/settings/customization', label: 'Profile', icon: <CustomizationIcon /> },
      { href: '/dashboard/settings/layout', label: 'Layout & Theme', icon: <LayoutIcon /> },
    ],
  },
  {
    label: 'Sections',
    links: [
      { href: '/dashboard/settings/gallery', label: 'Gallery', icon: <GalleryIcon /> },
      { href: '/dashboard/settings/music', label: 'Music', icon: <MusicIcon /> },
      { href: '/dashboard/settings/shop', label: 'Shop', icon: <ShopIcon /> },
      { href: '/dashboard/settings/map', label: 'Map', icon: <MapIcon /> },
    ],
  },
  {
    label: 'Account',
    links: [
      { href: '/dashboard/settings/advanced', label: 'Advanced', icon: <AdvancedIcon /> },
      { href: '/dashboard/settings/developer', label: 'Developer', icon: <DeveloperIcon /> },
    ],
  },
]

// The owner's console (lib/admin/access.js). Only the owner sees these links;
// the console's API checks again on the server.
const adminLink = { href: ADMIN_PATH, label: 'Admin', icon: <AdminIcon /> }
const adminLinks = [
  { href: ADMIN_PATH, label: 'Overview', icon: <OverviewIcon /> },
  { href: `${ADMIN_PATH}/posts`, label: 'Posts', icon: <PostsIcon /> },
  { href: `${ADMIN_PATH}/writers`, label: 'Writers', icon: <WritersIcon /> },
  { href: `${ADMIN_PATH}/activity`, label: 'Activity', icon: <ActivityIcon /> },
]

/** Which of the podcast page's sections is at the top of the window (scroll-spy for the sub-links). */
function useCurrentPodcastSection(active) {
  const [current, setCurrent] = useState(null)

  useEffect(() => {
    if (!active) {
      setCurrent(null)
      return undefined
    }
    let frame = 0
    const update = () => {
      frame = 0
      const present = PODCAST_SECTIONS.map(section => document.getElementById(section.id)).filter(Boolean)
      if (!present.length) return setCurrent(null)
      const line = sectionScrollOffset() + 8
      let found = present[0]
      for (const el of present) if (el.getBoundingClientRect().top <= line) found = el
      // At the bottom of the page the last sections can't reach the line: take the lowest one in view
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2
      if (atBottom) {
        for (const el of present) if (el.getBoundingClientRect().top < window.innerHeight * 0.6) found = el
      }
      setCurrent(found.id)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    // The sections appear once the page has loaded its data
    const main = document.querySelector('main')
    const observer = main && typeof MutationObserver !== 'undefined' ? new MutationObserver(schedule) : null
    observer?.observe(main, { childList: true, subtree: true })
    return () => {
      if (frame) cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      observer?.disconnect()
    }
  }, [active])

  return [current, setCurrent]
}

/** Podcast in the main menu: opens into the sections of the podcast page. */
function PodcastGroup() {
  const router = useRouter()
  const { setOpenMobile } = useSidebar()
  const onPage = router.pathname === PODCAST_PATH
  const [open, setOpen] = useState(onPage)
  const [current, setCurrent] = useCurrentPodcastSection(onPage)

  useEffect(() => {
    if (onPage) setOpen(true)
  }, [onPage])

  const goTo = (event, id) => {
    // On the page already: let it unfold and glide to the section (a plain hash link would jump)
    if (!onPage || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    event.preventDefault()
    setCurrent(id)
    setOpenMobile(false)
    window.dispatchEvent(new CustomEvent(PODCAST_SECTION_EVENT, { detail: id }))
  }

  return (
    <>
      <div css={groupRowStyle}>
        <Link href={PODCAST_PATH}>
          <a css={[linkStyle, groupLinkStyle, onPage && activeLinkStyle]} aria-current={onPage ? 'page' : undefined}>
            <PodcastIcon />
            Podcast
          </a>
        </Link>
        <button
          type="button"
          css={groupToggleStyle}
          aria-expanded={open}
          aria-controls="sidebar-podcast-sections"
          aria-label={open ? 'Hide podcast sections' : 'Show podcast sections'}
          onClick={() => setOpen(value => !value)}
        >
          <ChevronRightIcon />
        </button>
      </div>
      <div css={subWrapStyle} data-open={open ? 'true' : 'false'} id="sidebar-podcast-sections">
        <div>
          <ul css={subListStyle}>
            {PODCAST_SECTIONS.map(section => (
              <li key={section.id}>
                <Link href={`${PODCAST_PATH}#${section.id}`}>
                  <a
                    css={subLinkStyle}
                    aria-current={onPage && current === section.id ? 'location' : undefined}
                    onClick={event => goTo(event, section.id)}
                  >
                    {section.label}
                  </a>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </>
  )
}

export default function SidebarNav({ uid }) {
  const router = useRouter()
  const inSettings = router.pathname.startsWith('/dashboard/settings')
  // Decided after the first render: the server doesn't know who's signed in,
  // and a different first render would leave the links' state stale
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const owner = mounted && isOwnerUid(uid)

  if (owner && router.pathname.startsWith(ADMIN_PATH)) {
    return (
      <nav css={css`display: flex; flex-direction: column;`} aria-label="Admin">
        <Link href="/dashboard">
          <a css={backLinkStyle}>
            <ChevronLeftIcon />
            Back to Dashboard
          </a>
        </Link>
        <p css={[groupLabelStyle, firstGroupLabelStyle]}>Admin</p>
        <div css={navWrapStyle}>
          {adminLinks.map(link => {
            const isActive = router.pathname === link.href
            return (
              <Link key={link.href} href={link.href}>
                <a css={[linkStyle, isActive && activeLinkStyle]} aria-current={isActive ? 'page' : undefined}>
                  {link.icon}
                  {link.label}
                </a>
              </Link>
            )
          })}
        </div>
      </nav>
    )
  }

  if (inSettings) {
    return (
      <nav css={css`display: flex; flex-direction: column;`} aria-label="Customize">
        <Link href="/dashboard">
          <a css={backLinkStyle}>
            <ChevronLeftIcon />
            Back to Dashboard
          </a>
        </Link>
        {settingsGroups.map((group, i) => (
          <div key={group.label} css={css`display: contents;`}>
            <p css={[groupLabelStyle, i === 0 && firstGroupLabelStyle]}>{group.label}</p>
            <div css={navWrapStyle}>
              {group.links.map(link => {
                const isActive = router.pathname === link.href
                return (
                  <Link key={link.href} href={link.href}>
                    <a css={[linkStyle, isActive && activeLinkStyle]} aria-current={isActive ? 'page' : undefined}>
                      {link.icon}
                      {link.label}
                    </a>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
    )
  }

  const mainLink = link => {
    const isActive = link.matchExact
      ? router.pathname === link.href
      : router.pathname.startsWith(link.href)

    return (
      <Link key={link.href} href={link.href}>
        <a css={[linkStyle, isActive && activeLinkStyle]} aria-current={isActive ? 'page' : undefined}>
          {link.icon}
          {link.label}
        </a>
      </Link>
    )
  }

  return (
    <nav css={navWrapStyle} aria-label="Dashboard">
      {mainLink(postsLink)}
      <PodcastGroup />
      {mainLinks.map(mainLink)}
      {owner && mainLink(adminLink)}
    </nav>
  )
}
