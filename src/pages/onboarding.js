/** @jsxImportSource @emotion/react */
import Head from 'next/head'
import Link from 'next/link'
import gsap from 'gsap'
import { css } from '@emotion/react'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuthState } from 'react-firebase-hooks/auth'

import firebase, { auth, firestore } from '../lib/firebase'
import { userWithNameExists } from '../lib/db'
import { uploadToCloudinary } from '../lib/utils'
import { avatarChoices } from '../lib/avatar'
import { normalizeLayout } from '../lib/profile-layout'
import { ACCENT_STACK, accentFontHref } from '../lib/accent-font'
import { useStylesheet } from '../lib/use-stylesheet'
import { toUsername, toUsernameDraft, usernameAlternatives, usernameProblem } from '../lib/username'
import { prefersReducedMotion } from '../lib/animation-config'

import meta from '../components/meta'
import Kbd from '../components/dashboard/kbd'
import DsButton from '../components/dashboard/ds-button'
import Ep133Button from '../components/onboarding/ep133-button'
import { DsInput, DsTextarea, DsLabel, DsField } from '../components/dashboard/ds-input'
import { LayoutCards, ThemeChips } from '../components/layouts/layout-picker'

/* ---------------------------------------------------------------------------
 * Onboarding: building your home, one question per screen.
 *
 * Ported from Atutsugi — Animated Onboarding (this repo's folder of the same
 * name): the Typeform feel, Enter to advance, the blur-fade step swap, the
 * springy cards and the keyboard grammar are kept as they were; the questions
 * are Bublr's:
 *
 *   intro → name & address → face → what's in your home → look → done
 *
 * Every screen can be skipped, and everything can be changed later. Nothing
 * is saved until the "look" step, in one write.
 * ------------------------------------------------------------------------- */

const STEPS = ['intro', 'name', 'face', 'goals', 'look', 'done']
const SPRITES = '/images/highlight-card-sprites.svg'

const GOALS = [
  { value: 'writing', label: 'Writing', emoji: '✍️', desc: 'Stories, notes, anything.', color: '#5b5bd6', pattern: 'circles-top' },
  { value: 'newsletter', label: 'Newsletter', emoji: '💌', desc: 'Readers get posts by email.', color: '#30a46c', pattern: 'grass-left' },
  { value: 'photos', label: 'Photos', emoji: '📷', desc: 'Albums of your pictures.', color: '#0091ff', pattern: 'circles-corner' },
  { value: 'music', label: 'Music', emoji: '🎵', desc: 'Songs you love.', color: '#d6409f', pattern: 'curves' },
  { value: 'podcast', label: 'Podcast', emoji: '🎙️', desc: 'Talk, record, share.', color: '#f76808', pattern: 'grass-top-down' },
  { value: 'shop', label: 'Shop', emoji: '🛍️', desc: 'Sell things, paid to you.', color: '#e9911f', pattern: 'grass-bottom' },
  { value: 'map', label: 'Map', emoji: '📍', desc: 'Places you love.', color: '#12a594', pattern: 'circles-top' },
  { value: 'guestbook', label: 'Guest book', emoji: '📖', desc: 'Visitors sign hello.', color: '#8e4ec6', pattern: 'curves' },
]

// Where each pick leads once the home exists
const NEXT_STEPS = {
  writing: { label: 'Write your first post', href: '/dashboard' },
  newsletter: { label: 'Write a post (subscribers get it by email)', href: '/dashboard' },
  photos: { label: 'Add your first photos', href: '/dashboard/settings/gallery' },
  music: { label: 'Pick some songs', href: '/dashboard/settings/music' },
  podcast: { label: 'Upload your first episode', href: '/dashboard/settings/podcast' },
  shop: { label: 'Set up your shop', href: '/dashboard/settings/shop' },
  map: { label: 'Pin your first place', href: '/dashboard/settings/map' },
}

/* ---------- styles (Atutsugi's, with Bublr's tokens) ---------- */

const pageStyle = css`
  min-height: 100vh;
  background: var(--grey-1);
  font-family: 'Inter', sans-serif;
`

const progressTrackStyle = css`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  background: var(--accent-bg-strong);
  z-index: 40;
`

const progressFillStyle = css`
  height: 100%;
  background: var(--accent);
  transition: width 500ms cubic-bezier(0.22, 1, 0.36, 1);
`

const brandStyle = css`
  position: fixed;
  top: 1.1rem;
  left: 1.25rem;
  z-index: 40;
  display: inline-flex;
  align-items: center;
  border-radius: 6px;
  transition: transform 150ms ease;
  &:hover {
    transform: scale(1.05);
  }
  img {
    width: 1.85rem;
    height: 1.85rem;
    object-fit: contain;
    display: block;
  }
`

const mainStyle = css`
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 5.5rem 1.5rem 7.5rem 1.5rem;
`

const cardStyle = css`
  width: 100%;
  max-width: 640px;
  will-change: opacity, transform, filter;
`

const eyebrowStyle = css`
  display: flex;
  align-items: center;
  gap: 0.55rem;
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--accent-foreground);
  text-transform: uppercase;
  letter-spacing: 0.09em;
  margin: 0 0 0.9rem 0;
`

const questionStyle = css`
  font-size: 1.65rem;
  font-weight: 500;
  color: var(--grey-5);
  letter-spacing: -0.02rem;
  line-height: 1.25;
  margin: 0 0 0.6rem 0;
  @media (max-width: 720px) {
    font-size: 1.4rem;
  }
`

// The home page's accent: Instrument Serif italic in the heading's colour
const handStyle = css`
  font-family: ${ACCENT_STACK};
  font-style: italic;
  font-weight: 400;
  font-size: 1.12em;
  letter-spacing: -0.005em;
`

const descStyle = css`
  font-size: 1rem;
  color: var(--grey-3);
  line-height: 1.6;
  margin: 0 0 1.75rem 0;
  max-width: 54ch;
`

const actionsRowStyle = css`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.85rem;
  margin-top: 1.7rem;
`

const enterHintStyle = css`
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-size: 0.75rem;
  color: var(--grey-3);
  /* Phones and tablets have no Enter key to press */
  @media (max-width: 720px), (hover: none) {
    display: none;
  }
`

const errorStyle = css`
  margin: 0.85rem 0 0 0;
  font-size: 0.85rem;
  color: #e5484d;
`

const footerStyle = css`
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.7rem 1.25rem;
  background: var(--muted);
  border-top: 1px dashed var(--border-dashed);
`

const stepCountStyle = css`
  font-size: 0.75rem;
  color: var(--grey-3);
  font-variant-numeric: tabular-nums;
  letter-spacing: 0.04em;
`

const addressRowStyle = css`
  display: flex;
  align-items: stretch;
  border: 1px solid var(--border);
  border-radius: 6px;
  overflow: hidden;
  background: var(--grey-1);
  transition: border-color 150ms ease, box-shadow 150ms ease;
  &:focus-within {
    border-color: var(--accent-border);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
  span {
    display: flex;
    align-items: center;
    padding: 0 0.1rem 0 0.75rem;
    font-size: 0.95rem;
    color: var(--grey-3);
    background: var(--accent-bg);
    border-right: 1px solid var(--border);
    padding-right: 0.6rem;
    white-space: nowrap;
  }
  input {
    flex: 1;
    min-width: 0;
    border: 0;
    outline: none;
    background: transparent;
    font: inherit;
    font-size: 0.95rem;
    padding: 0.7rem 0.75rem;
    color: var(--grey-5);
  }
`

/* ---------- icons ---------- */

const ChevronUpIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="18 15 12 9 6 15" />
  </svg>
)

const ChevronDownIcon = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="6 9 12 15 18 9" />
  </svg>
)

/* ---------- avatar choice (Atutsugi's role-card hover, on the face) ---------- */

function AvatarChoice({ src, selected, onSelect, index, label }) {
  const cardRef = useRef(null)
  const imgRef = useRef(null)
  const tilt = index % 2 ? 1 : -1

  const enter = () => {
    if (prefersReducedMotion()) return
    gsap.killTweensOf([cardRef.current, imgRef.current])
    gsap.to(cardRef.current, { y: -5, rotation: 0.8 * tilt, scale: 1.03, duration: 0.45, ease: 'power3.out' })
    gsap.timeline().to(imgRef.current, { rotation: -14 * tilt, scale: 1.12, duration: 0.18, ease: 'power2.out' }).to(imgRef.current, { rotation: 0, duration: 0.85, ease: 'elastic.out(1, 0.35)' })
  }
  const leave = () => {
    if (prefersReducedMotion()) return
    gsap.killTweensOf([cardRef.current, imgRef.current])
    gsap.to([cardRef.current, imgRef.current], { y: 0, rotation: 0, scale: 1, duration: 0.35, ease: 'power3.out', clearProps: 'transform' })
  }
  const press = () => {
    onSelect(src)
    if (prefersReducedMotion()) return
    gsap.timeline().to(cardRef.current, { scale: 0.92, duration: 0.09, ease: 'power2.in' }).to(cardRef.current, { scale: 1.03, y: -5, duration: 0.6, ease: 'elastic.out(1.1, 0.4)' })
  }

  return (
    <button
      ref={cardRef}
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={press}
      onMouseEnter={enter}
      onMouseLeave={leave}
      css={css`
        position: relative;
        aspect-ratio: 1 / 1;
        padding: 0.5rem;
        border-radius: 16px;
        border: 1px solid ${selected ? 'var(--accent-border)' : 'var(--border)'};
        border-bottom-width: 2px;
        background: ${selected ? 'var(--accent-soft)' : 'var(--grey-1)'};
        box-shadow: ${selected ? '0 0 0 3px var(--accent-soft), var(--chord-shadow-md)' : 'var(--chord-shadow-sm)'};
        cursor: pointer;
        transition: background 150ms ease, border-color 150ms ease, box-shadow 300ms ease;
        &:focus-visible {
          outline: none;
          box-shadow: 0 0 0 3px var(--accent-soft);
          border-color: var(--accent-border);
        }
      `}
    >
      <img ref={imgRef} src={src} alt="" width={96} height={96} css={css`width: 100%; height: 100%; border-radius: 999px; object-fit: cover; display: block; background: var(--accent-bg-strong);`} />
      {selected ? (
        <span
          aria-hidden="true"
          css={css`
            position: absolute;
            top: 0.35rem;
            right: 0.35rem;
            width: 1.5rem;
            height: 1.5rem;
            border-radius: 999px;
            background: var(--accent);
            color: #fff;
            display: flex;
            align-items: center;
            justify-content: center;
            font-size: 0.8rem;
            box-shadow: 0 0 0 2px var(--grey-1);
            [data-theme='dark'] & {
              color: #15162e;
            }
          `}
        >
          ✓
        </span>
      ) : null}
    </button>
  )
}

/* ---------- goal cards (Atutsugi's highlight cards) ---------- */

const darken = (hex, factor = 0.22) => {
  const n = parseInt(hex.slice(1), 16)
  const ch = shift => Math.round(((n >> shift) & 255) * (1 - factor))
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`
}

function GoalCard({ goal, active, onToggle, index }) {
  const cardRef = useRef(null)
  const bgRef = useRef(null)
  const badgeRef = useRef(null)
  const mountedRef = useRef(false)
  const tiltDir = index % 2 ? 1 : -1

  useEffect(() => {
    const badge = badgeRef.current
    if (!badge) return
    if (prefersReducedMotion()) {
      gsap.set(badge, { scale: active ? 1 : 0, rotation: 0 })
      return
    }
    if (!mountedRef.current) {
      mountedRef.current = true
      if (!active) return
    }
    gsap.killTweensOf(badge)
    if (active) gsap.fromTo(badge, { scale: 0, rotation: -135 }, { scale: 1, rotation: 0, duration: 0.65, ease: 'elastic.out(1, 0.45)' })
    else gsap.to(badge, { scale: 0, rotation: 90, duration: 0.25, ease: 'power3.in' })
  }, [active])

  const enter = () => {
    if (prefersReducedMotion()) return
    gsap.killTweensOf([cardRef.current, bgRef.current])
    gsap.to(cardRef.current, { y: -5, scale: 1.03, rotation: 0.8 * tiltDir, duration: 0.4, ease: 'power3.out' })
    gsap.to(bgRef.current, { scale: 1.1, rotation: 2 * tiltDir, duration: 0.9, ease: 'power3.out', transformOrigin: '50% 50%' })
  }
  const leave = () => {
    if (prefersReducedMotion()) return
    gsap.killTweensOf([cardRef.current, bgRef.current])
    gsap.to([cardRef.current, bgRef.current], { y: 0, scale: 1, rotation: 0, duration: 0.35, ease: 'power3.out', clearProps: 'transform' })
  }
  const press = () => {
    onToggle(goal.value)
    if (prefersReducedMotion()) return
    gsap.killTweensOf(cardRef.current)
    gsap.timeline().to(cardRef.current, { scale: 0.94, duration: 0.09, ease: 'power2.in' }).to(cardRef.current, { scale: 1.03, y: -5, rotation: 0.8 * tiltDir, duration: 0.6, ease: 'elastic.out(1.1, 0.4)' })
  }

  return (
    <button
      ref={cardRef}
      type="button"
      aria-pressed={active}
      onClick={press}
      onMouseEnter={enter}
      onMouseLeave={leave}
      css={css`
        position: relative;
        aspect-ratio: 1 / 1;
        min-height: 96px;
        display: flex;
        flex-direction: column;
        justify-content: flex-end;
        align-items: flex-start;
        padding: 0.8rem 0.85rem;
        font-family: 'Inter', sans-serif;
        text-align: left;
        background: ${goal.color};
        color: ${darken(goal.color)};
        border: none;
        border-radius: 14px;
        overflow: hidden;
        cursor: pointer;
        user-select: none;
        will-change: transform;
        box-shadow: ${active ? 'inset 0 0 0 4px rgba(255, 255, 255, 0.95), 0 0 0 3px var(--accent), var(--chord-shadow-md)' : 'var(--chord-shadow-sm)'};
        transition: box-shadow 300ms ease;
        &:focus-visible {
          outline: none;
          box-shadow: inset 0 0 0 3px rgba(255, 255, 255, 0.92), 0 0 0 3px ${goal.color}55;
        }
      `}
    >
      <svg ref={bgRef} aria-hidden="true" css={css`position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none;`}>
        <use href={`${SPRITES}#${goal.pattern}`} />
      </svg>
      <span
        ref={badgeRef}
        aria-hidden="true"
        css={css`
          position: absolute;
          top: 0.65rem;
          right: 0.65rem;
          width: 1.35rem;
          height: 1.35rem;
          color: #fff;
          transform: scale(0);
          filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.22));
          svg {
            display: block;
            width: 100%;
            height: 100%;
          }
        `}
      >
        <svg>
          <use href={`${SPRITES}#check`} />
        </svg>
      </span>
      {/* A soft shade behind the words keeps white text readable on every colour */}
      <span
        aria-hidden="true"
        css={css`
          position: absolute;
          inset: 40% 0 0 0;
          background: linear-gradient(to bottom, transparent, rgba(0, 0, 0, 0.32));
          pointer-events: none;
        `}
      />
      <span aria-hidden="true" css={css`position: absolute; top: 0.6rem; left: 0.7rem; font-size: 1.5rem; line-height: 1; font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;`}>
        {goal.emoji}
      </span>
      <span css={css`position: relative; font-size: 0.95rem; font-weight: 500; color: #fff; margin: 0 0 0.15rem 0;`}>{goal.label}</span>
      {/* Two lines kept for every caption, so the titles all sit at one height */}
      <span css={css`position: relative; display: block; min-height: 2.7em; font-size: 0.8rem; font-weight: 500; color: #fff; line-height: 1.35; text-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);`}>{goal.desc}</span>
    </button>
  )
}

function GoalCards({ selected, onToggle }) {
  const gridRef = useRef(null)
  useEffect(() => {
    if (prefersReducedMotion() || !gridRef.current) return
    gsap.fromTo(
      gridRef.current.children,
      { y: 16, opacity: 0, scale: 0.9, rotation: i => (i % 2 ? 2 : -2) },
      { y: 0, opacity: 1, scale: 1, rotation: 0, duration: 0.55, stagger: 0.055, ease: 'back.out(1.7)', clearProps: 'transform,opacity' }
    )
  }, [])
  return (
    <div
      ref={gridRef}
      css={css`
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 0.55rem;
        @media (max-width: 720px) {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
      `}
    >
      {GOALS.map((goal, i) => (
        <GoalCard key={goal.value} goal={goal} index={i} active={selected.includes(goal.value)} onToggle={onToggle} />
      ))}
    </div>
  )
}

/* ---------- confetti for the last step ---------- */

function Confetti() {
  const ref = useRef(null)
  useEffect(() => {
    const root = ref.current
    if (!root || prefersReducedMotion()) return undefined
    const colors = ['#5b5bd6', '#30a46c', '#0091ff', '#d6409f', '#f76808', '#e9911f', '#12a594', '#ffb224']
    const pieces = Array.from({ length: 36 }, (_, i) => {
      const el = document.createElement('span')
      el.style.cssText = `position:absolute;left:50%;top:38%;width:${6 + (i % 3) * 2}px;height:${10 + (i % 4) * 3}px;border-radius:2px;background:${colors[i % colors.length]};pointer-events:none;`
      root.appendChild(el)
      return el
    })
    const tl = gsap.timeline()
    pieces.forEach((el, i) => {
      const angle = (i / pieces.length) * Math.PI * 2
      const dist = 180 + Math.random() * 260
      tl.fromTo(
        el,
        { x: 0, y: 0, rotation: 0, opacity: 1, scale: 0.4 },
        { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist * 0.6 + 260, rotation: Math.random() * 720 - 360, opacity: 0, scale: 1, duration: 1.6 + Math.random() * 0.6, ease: 'power3.out' },
        0
      )
    })
    return () => {
      tl.kill()
      pieces.forEach(el => el.remove())
    }
  }, [])
  return <div ref={ref} aria-hidden="true" css={css`position: fixed; inset: 0; pointer-events: none; z-index: 50; overflow: hidden;`} />
}

/* ---------- the page ---------- */

export default function Onboarding() {
  const router = useRouter()
  const [authUser, authLoading] = useAuthState(auth)
  useStylesheet(accentFontHref())
  const [doc, setDoc] = useState(null)
  const [stepIndex, setStepIndex] = useState(0)

  // Answers
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [usernameTouched, setUsernameTouched] = useState(false)
  const [bio, setBio] = useState('')
  const [photo, setPhoto] = useState(null)
  const [faceRound, setFaceRound] = useState(0)
  const [goals, setGoals] = useState([])
  const [layoutMode, setLayoutMode] = useState('linear')
  const [theme, setTheme] = useState('default')

  // Username check
  const [nameState, setNameState] = useState({ status: 'idle', message: null, suggestion: null })
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [copied, setCopied] = useState(false)

  const cardRef = useRef(null)
  const animatingRef = useRef(false)
  const aliveRef = useRef(true)
  const fileRef = useRef(null)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  // Signed out → sign up first
  useEffect(() => {
    if (!authLoading && !authUser) router.replace('/signup')
  }, [authLoading, authUser, router])

  // Load the home that signing up created
  useEffect(() => {
    if (!authUser) return
    let alive = true
    firestore
      .collection('users')
      .doc(authUser.uid)
      .get()
      .then(snapshot => {
        if (!alive) return
        const data = snapshot.exists ? { id: snapshot.id, ...snapshot.data() } : { id: authUser.uid }
        setDoc(data)
        const name = data.displayName && data.displayName !== 'Anonymous' ? data.displayName : authUser.displayName || ''
        setDisplayName(name)
        const hasRealUsername = data.name && data.name !== authUser.uid
        setUsername(hasRealUsername ? data.name : toUsername(name || (authUser.email || '').split('@')[0]))
        setUsernameTouched(Boolean(hasRealUsername))
        setBio(data.about && data.about !== 'Nothing to say about you.' ? data.about : '')
        setPhoto(data.photo || null)
        setGoals(Array.isArray(data.onboarding?.goals) ? data.onboarding.goals : [])
        setLayoutMode(data.profileLayout?.mode || 'linear')
        setTheme(data.profileTheme || 'default')
        // Picking up where they left off (a reload, or the phone switched apps)
        try {
          const saved = JSON.parse(window.sessionStorage.getItem(`bublr-onboarding-${authUser.uid}`) || 'null')
          if (saved && typeof saved === 'object') {
            if (typeof saved.displayName === 'string') setDisplayName(saved.displayName)
            if (typeof saved.username === 'string') setUsername(saved.username)
            if (saved.usernameTouched) setUsernameTouched(true)
            if (typeof saved.bio === 'string') setBio(saved.bio)
            if (typeof saved.photo === 'string') setPhoto(saved.photo)
            if (Array.isArray(saved.goals)) setGoals(saved.goals.filter(g => typeof g === 'string'))
            if (typeof saved.layoutMode === 'string') setLayoutMode(saved.layoutMode)
            if (typeof saved.theme === 'string') setTheme(saved.theme)
            if (Number.isInteger(saved.stepIndex) && saved.stepIndex > 0 && saved.stepIndex < STEPS.length - 1) setStepIndex(saved.stepIndex)
          }
        } catch (_) {
          // nothing saved, or private mode
        }
      })
      .catch(() => alive && setDoc({ id: authUser.uid }))
    return () => {
      alive = false
    }
  }, [authUser])

  // Keep the answers in this tab until the home is built
  useEffect(() => {
    if (!doc || !authUser) return
    try {
      const key = `bublr-onboarding-${authUser.uid}`
      if (STEPS[stepIndex] === 'done') window.sessionStorage.removeItem(key)
      else window.sessionStorage.setItem(key, JSON.stringify({ stepIndex, displayName, username, usernameTouched, bio, photo, goals, layoutMode, theme }))
    } catch (_) {
      // private mode: answers just aren't kept
    }
  }, [doc, authUser, stepIndex, displayName, username, usernameTouched, bio, photo, goals, layoutMode, theme])

  // Suggest an address from the name until they type their own
  useEffect(() => {
    if (!usernameTouched) setUsername(toUsername(displayName))
  }, [displayName, usernameTouched])

  // Is the address free? (debounced, forgiving)
  useEffect(() => {
    if (!doc) return undefined
    const name = username.replace(/-+$/, '')
    const problem = usernameProblem(name)
    if (problem) {
      setNameState({ status: 'invalid', message: problem, suggestion: null })
      return undefined
    }
    if (name === doc.name) {
      setNameState({ status: 'ok', message: 'That’s yours.', suggestion: null })
      return undefined
    }
    setNameState(s => ({ ...s, status: 'checking', message: 'Checking…' }))
    const timer = setTimeout(async () => {
      try {
        const taken = await userWithNameExists(name)
        if (!aliveRef.current) return
        if (!taken) {
          setNameState({ status: 'ok', message: 'It’s free!', suggestion: null })
          return
        }
        let suggestion = null
        for (const alt of usernameAlternatives(name)) {
          if (!(await userWithNameExists(alt))) {
            suggestion = alt
            break
          }
        }
        if (aliveRef.current) setNameState({ status: 'taken', message: 'Someone already has that one.', suggestion })
      } catch (_) {
        if (aliveRef.current) setNameState({ status: 'ok', message: null, suggestion: null })
      }
    }, 400)
    return () => clearTimeout(timer)
  }, [username, doc])

  const faces = useMemo(() => avatarChoices(username || displayName || authUser?.uid, 7, faceRound), [username, displayName, authUser, faceRound])

  const step = STEPS[stepIndex]
  const progress = stepIndex / (STEPS.length - 1)

  // First paint — the card lands with the same settle the step swaps use.
  useEffect(() => {
    if (!doc || !cardRef.current || prefersReducedMotion()) return
    gsap.fromTo(cardRef.current, { opacity: 0, y: 10, scale: 0.985, filter: 'blur(3px)' }, { opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 0.45, ease: 'power3.out', clearProps: 'transform,filter' })
  }, [doc])

  /** Exit → swap → settle (Atutsugi), direction-aware. */
  const transitionTo = useCallback(
    nextIndex => {
      if (animatingRef.current || !aliveRef.current) return
      const el = cardRef.current
      setError(null)
      if (!el || prefersReducedMotion()) {
        window.scrollTo(0, 0)
        setStepIndex(nextIndex)
        return
      }
      const dir = nextIndex >= stepIndex ? 1 : -1
      animatingRef.current = true
      gsap.to(el, {
        opacity: 0,
        y: dir > 0 ? -12 : 12,
        scale: 0.99,
        filter: 'blur(4px)',
        duration: 0.18,
        ease: 'power2.in',
        onComplete: () => {
          if (!aliveRef.current) return
          gsap.set(el, { opacity: 0, y: dir > 0 ? 16 : -16, scale: 0.985, filter: 'blur(3px)' })
          // Each question starts at the top, even if the last one was scrolled
          window.scrollTo(0, 0)
          setStepIndex(nextIndex)
          requestAnimationFrame(() => {
            if (!aliveRef.current || !cardRef.current) return
            gsap.to(cardRef.current, {
              opacity: 1,
              y: 0,
              scale: 1,
              filter: 'blur(0px)',
              duration: 0.45,
              ease: 'power3.out',
              clearProps: 'transform,filter',
              onComplete: () => {
                animatingRef.current = false
              },
            })
          })
        },
      })
    },
    [stepIndex]
  )

  const nameValid = displayName.trim().length > 0 && (nameState.status === 'ok' || nameState.status === 'checking')
  const stepValid = step !== 'name' || nameValid

  /** One write with everything they picked. */
  const save = useCallback(async () => {
    if (!authUser || !doc) return false
    setSaving(true)
    setError(null)
    try {
      const updates = {
        displayName: displayName.trim().slice(0, 50) || doc.displayName || 'Anonymous',
        about: bio.trim().slice(0, 300),
        profileLayout: normalizeLayout({ ...(doc.profileLayout || {}), mode: layoutMode, sidebarTabs: false }),
        profileTheme: theme,
        onboarding: { completedAt: firebase.firestore.Timestamp.now(), goals },
      }
      if (photo) updates.photo = photo
      if (goals.includes('newsletter')) updates.buttonsVisibility = { ...(doc.buttonsVisibility || { follow: false }), newsletter: true }
      if (goals.includes('guestbook')) updates.guestbookVisibility = true
      const finalName = username.replace(/-+$/, '')
      if (finalName && finalName !== doc.name && !usernameProblem(finalName)) {
        if (await userWithNameExists(finalName)) {
          setSaving(false)
          setError('Someone just took that address. Go back one step and pick another.')
          return false
        }
        updates.name = finalName
      }
      await firestore.collection('users').doc(authUser.uid).update(updates)
      setDoc(current => ({ ...current, ...updates }))
      setSaving(false)
      return true
    } catch (err) {
      console.error('Onboarding save failed', err)
      setSaving(false)
      setError('Couldn’t save that — check your connection and try again.')
      return false
    }
  }, [authUser, doc, displayName, bio, layoutMode, theme, goals, photo, username])

  const finish = useCallback(
    where => {
      router.push(where || '/dashboard')
    },
    [router]
  )

  const skipAll = useCallback(async () => {
    if (authUser) {
      try {
        await firestore.collection('users').doc(authUser.uid).update({ onboarding: { skippedAt: firebase.firestore.Timestamp.now(), goals: [] } })
      } catch (_) {
        // not fatal: they can come back here from the dashboard
      }
    }
    router.push('/dashboard')
  }, [authUser, router])

  const advance = useCallback(async () => {
    if (animatingRef.current || saving) return
    if (step === 'name' && !nameValid) return
    if (step === 'look') {
      if (await save()) transitionTo(stepIndex + 1)
      return
    }
    if (step === 'done') {
      finish(`/${doc?.name || ''}`)
      return
    }
    transitionTo(stepIndex + 1)
  }, [step, stepIndex, nameValid, saving, save, transitionTo, finish, doc])

  const goBack = useCallback(() => {
    if (animatingRef.current || saving) return
    if (step === 'done' || stepIndex === 0) return
    transitionTo(stepIndex - 1)
  }, [step, stepIndex, saving, transitionTo])

  // Atutsugi's keyboard grammar: Enter advances (Shift+Enter for new lines),
  // arrows page between questions when focus is outside a field.
  useEffect(() => {
    const onKeyDown = event => {
      if (event.isComposing || event.keyCode === 229) return
      const el = document.activeElement
      const inTextarea = el && el.tagName === 'TEXTAREA'
      const inInput = el && el.tagName === 'INPUT'
      if (event.key === 'Enter') {
        if (inTextarea && event.shiftKey) return
        if (el && el.tagName === 'BUTTON' && !inInput) return
        event.preventDefault()
        // On the name step, Enter (or an iPad's return key) goes to the next box first
        const order = ['onboarding-name', 'onboarding-username', 'onboarding-bio']
        const at = el ? order.indexOf(el.id) : -1
        if (at >= 0 && at < order.length - 1) {
          document.getElementById(order[at + 1])?.focus()
          return
        }
        advance()
        return
      }
      if (!inTextarea && !inInput) {
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          goBack()
        } else if (event.key === 'ArrowDown') {
          event.preventDefault()
          advance()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [advance, goBack])

  const enterHint = (
    <span css={enterHintStyle}>
      press <Kbd>Enter ↵</Kbd>
    </span>
  )

  const skipButton = (
    <Ep133Button variant="subtle" size="xl" onClick={advance}>
      Skip
    </Ep133Button>
  )

  const address = `bublr.life/${doc?.name && step === 'done' ? doc.name : username || 'you'}`

  let content = null

  if (step === 'intro') {
    content = (
      <>
        <p css={eyebrowStyle}>Welcome to Bublr 🍱</p>
        <h1 css={questionStyle}>
          Let’s build your <span css={handStyle}>tiny home</span> on the internet.
        </h1>
        <p css={descStyle}>A few quick questions, about a minute. Skip anything you like — you can change all of it later.</p>
        <div css={actionsRowStyle}>
          <Ep133Button variant="primary" size="xl" onClick={advance}>
            Let’s go
          </Ep133Button>
          <Ep133Button variant="subtle" size="xl" onClick={skipAll}>
            Skip setup
          </Ep133Button>
          {enterHint}
        </div>
      </>
    )
  } else if (step === 'name') {
    content = (
      <>
        <p css={eyebrowStyle}>You</p>
        <h1 css={questionStyle}>What should we call you?</h1>
        <p css={descStyle}>Your name goes at the top of your home. The address is how people find it.</p>
        <DsField>
          <DsLabel htmlFor="onboarding-name">Your name</DsLabel>
          <DsInput
            id="onboarding-name"
            autoFocus
            placeholder="Grace Hopper"
            maxLength={50}
            value={displayName}
            onFocus={e => e.target.select()}
            onChange={e => setDisplayName(e.target.value)}
            enterKeyHint="next"
            css={css`font-size: 0.95rem; padding: 0.7rem 0.75rem;`}
          />
        </DsField>
        <DsField>
          <DsLabel htmlFor="onboarding-username">Your home’s address</DsLabel>
          <div css={addressRowStyle}>
            <span>bublr.life/</span>
            <input
              id="onboarding-username"
              value={username}
              placeholder="grace"
              maxLength={40}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={e => {
                setUsernameTouched(true)
                setUsername(toUsernameDraft(e.target.value))
              }}
              aria-describedby="onboarding-username-state"
            />
          </div>
          <p
            id="onboarding-username-state"
            aria-live="polite"
            css={css`
              margin-top: 0.45rem;
              font-size: 0.85rem;
              color: ${nameState.status === 'ok' ? 'var(--green)' : nameState.status === 'checking' ? 'var(--grey-3)' : '#e5484d'};
            `}
          >
            {nameState.message}
            {nameState.suggestion ? (
              <>
                {' '}
                <button
                  type="button"
                  onClick={() => setUsername(nameState.suggestion)}
                  css={css`
                    display: inline-flex;
                    align-items: center;
                    min-height: 44px;
                    margin: -0.7rem 0;
                    padding: 0 0.35rem;
                    border: 0;
                    background: none;
                    font: inherit;
                    color: var(--accent-foreground);
                    text-decoration: underline;
                    cursor: pointer;
                  `}
                >
                  Use {nameState.suggestion}?
                </button>
              </>
            ) : null}
          </p>
        </DsField>
        <DsField>
          <DsLabel htmlFor="onboarding-bio" hint="Optional">
            Say hello in one line
          </DsLabel>
          <DsTextarea id="onboarding-bio" rows={2} maxLength={300} placeholder="I grow tomatoes and write about it." value={bio} onChange={e => setBio(e.target.value)} />
        </DsField>
        <div css={actionsRowStyle}>
          <Ep133Button variant="primary" size="xl" onClick={advance} disabled={!stepValid}>
            Continue
          </Ep133Button>
          <Ep133Button
            variant="subtle"
            size="xl"
            onClick={() => {
              // Keep whatever the home has now; it can be changed in settings
              setUsername(doc?.name || '')
              setUsernameTouched(true)
              transitionTo(stepIndex + 1)
            }}
          >
            Skip
          </Ep133Button>
          {enterHint}
        </div>
      </>
    )
  } else if (step === 'face') {
    const googlePhoto = authUser?.photoURL || null
    content = (
      <>
        <p css={eyebrowStyle}>Your face</p>
        <h1 css={questionStyle}>Pick a face for your home.</h1>
        <p css={descStyle}>Choose a friendly face, or use a photo of you.</p>
        <div
          role="radiogroup"
          aria-label="Your picture"
          css={css`
            display: grid;
            grid-template-columns: repeat(4, minmax(0, 1fr));
            gap: 0.6rem;
            max-width: 480px;
            @media (max-width: 480px) {
              grid-template-columns: repeat(3, minmax(0, 1fr));
            }
          `}
        >
          {faces.map((src, i) => (
            <AvatarChoice key={src} src={src} index={i} label={`Face ${i + 1}`} selected={photo === src} onSelect={setPhoto} />
          ))}
          {googlePhoto ? <AvatarChoice key="google" src={googlePhoto} index={7} label="Your Google photo" selected={photo === googlePhoto} onSelect={setPhoto} /> : null}
          {photo && !faces.includes(photo) && photo !== googlePhoto ? <AvatarChoice key="mine" src={photo} index={8} label="Your photo" selected onSelect={setPhoto} /> : null}
        </div>
        <div css={actionsRowStyle}>
          <Ep133Button variant="neutral" size="xl" onClick={() => setFaceRound(r => r + 1)}>
            🎲 More faces
          </Ep133Button>
          <Ep133Button variant="neutral" size="xl" loading={uploading} onClick={() => fileRef.current?.click()}>
            📷 Use a photo
          </Ep133Button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={async event => {
              const file = event.target.files?.[0]
              event.target.value = ''
              if (!file) return
              setUploading(true)
              const url = await uploadToCloudinary(file)
              setUploading(false)
              if (url) setPhoto(url)
              else setError('Couldn’t upload that photo. Try another one.')
            }}
          />
        </div>
        {error ? <p css={errorStyle}>{error}</p> : null}
        <div css={actionsRowStyle}>
          <Ep133Button variant="primary" size="xl" onClick={advance}>
            Continue
          </Ep133Button>
          {skipButton}
          {enterHint}
        </div>
      </>
    )
  } else if (step === 'goals') {
    content = (
      <>
        <p css={eyebrowStyle}>Your home</p>
        <h1 css={questionStyle}>What do you want in your home?</h1>
        <p css={descStyle}>Pick as many as you like. We’ll show you where each one goes.</p>
        <GoalCards selected={goals} onToggle={value => setGoals(prev => (prev.includes(value) ? prev.filter(v => v !== value) : [...prev, value]))} />
        <div css={actionsRowStyle}>
          <Ep133Button variant="primary" size="xl" onClick={advance}>
            Continue
          </Ep133Button>
          {skipButton}
          {enterHint}
        </div>
      </>
    )
  } else if (step === 'look') {
    content = (
      <>
        <p css={eyebrowStyle}>Last one</p>
        <h1 css={questionStyle}>Pick a look.</h1>
        <p css={descStyle}>How your home is laid out, and its colours. Both can change any time.</p>
        <LayoutCards value={layoutMode} onChange={setLayoutMode} columns={2} compact />
        <p css={css`font-size: 0.85rem; font-weight: 500; color: var(--grey-4); margin: 1.4rem 0 0.6rem 0;`}>Colours</p>
        <ThemeChips value={theme} onChange={setTheme} />
        {error ? <p css={errorStyle}>{error}</p> : null}
        <div css={actionsRowStyle}>
          <Ep133Button variant="primary" size="xl" onClick={advance} loading={saving}>
            {saving ? 'Building…' : 'Build my home'}
          </Ep133Button>
          {enterHint}
        </div>
      </>
    )
  } else if (step === 'done') {
    const nextSteps = goals.map(g => NEXT_STEPS[g]).filter(Boolean).filter((s, i, a) => a.findIndex(x => x.href === s.href) === i)
    if (goals.includes('guestbook')) nextSteps.push({ label: 'Your guest book is on: share your address so people can sign it', href: `/${doc?.name || ''}` })
    content = (
      <>
        <Confetti />
        <p css={eyebrowStyle}>All set</p>
        <h1 css={questionStyle}>
          Your home is <span css={handStyle}>ready!</span>
        </h1>
        <p css={descStyle}>This is your address. Anyone can visit it. Drafts stay private until you publish them.</p>
        <div
          css={css`
            display: flex;
            align-items: center;
            gap: 0.75rem;
            flex-wrap: wrap;
            padding: 1rem 1.1rem;
            border-radius: 14px;
            border: 1px solid var(--accent-border);
            background: var(--accent-soft);
            /* Phones: Copy link drops below so the address gets the whole width */
            @media (max-width: 480px) {
              & > button {
                width: 100%;
              }
            }
          `}
        >
          {photo ? <img src={photo} alt="" width={48} height={48} css={css`border-radius: 999px; background: var(--grey-1);`} /> : null}
          <span css={css`flex: 1; min-width: 0;`}>
            <span
              css={css`
                display: block;
                font-size: 1.35rem;
                font-weight: 500;
                color: var(--grey-5);
                overflow-wrap: anywhere;
                @media (max-width: 480px) {
                  font-size: 1.1rem;
                }
              `}
            >
              bublr.life/<wbr />
              {address.split('/')[1]}
            </span>
            <span css={css`display: block; font-size: 0.8rem; color: var(--grey-3); margin-top: 0.15rem;`}>
              Say it like “bubbler dot life slash {address.split('/')[1]}”
            </span>
          </span>
          <DsButton
            variant="outline"
            size="lg"
            css={css`min-height: 44px;`}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(`https://${address}`)
                setCopied(true)
                setTimeout(() => setCopied(false), 1600)
              } catch (_) {
                // clipboard blocked: the address is on screen to copy by hand
              }
            }}
          >
            {copied ? 'Copied!' : 'Copy link'}
          </DsButton>
        </div>
        <div css={actionsRowStyle}>
          <Ep133Button variant="primary" size="xl" onClick={() => finish(`/${doc?.name || ''}`)}>
            Open my home
          </Ep133Button>
          <Ep133Button variant="neutral" size="xl" onClick={() => finish('/dashboard')}>
            Go to my dashboard
          </Ep133Button>
          {enterHint}
        </div>
        {nextSteps.length ? (
          <div css={css`margin-top: 2rem;`}>
            <p css={css`font-size: 0.8rem; font-weight: 500; color: var(--grey-3); text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 0.6rem;`}>Next, when you’re ready</p>
            <ul css={css`list-style: none; display: flex; flex-direction: column; gap: 0.4rem;`}>
              {nextSteps.map(s => (
                <li key={s.href + s.label}>
                  <a
                    href={s.href}
                    css={css`
                      display: flex;
                      align-items: center;
                      gap: 0.6rem;
                      min-height: 44px;
                      padding: 0 0.85rem;
                      border-radius: 8px;
                      border: 1px solid var(--border);
                      color: var(--grey-4);
                      text-decoration: none;
                      font-size: 0.95rem;
                      transition: border-color 150ms ease, background 150ms ease;
                      &:hover {
                        border-color: var(--accent-border);
                        background: var(--accent-soft);
                      }
                    `}
                  >
                    <span aria-hidden="true">○</span>
                    {s.label}
                    <span aria-hidden="true" css={css`margin-left: auto; color: var(--grey-3);`}>→</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </>
    )
  }

  return (
    <div css={pageStyle}>
      <Head>
        {meta({ title: 'Build your home | Bublr', description: 'Set up your tiny home on the internet.', url: '/onboarding' })}
        <meta name="robots" content="noindex" />
        <link rel="preload" as="style" href={accentFontHref()} />
      </Head>
      <div css={progressTrackStyle} aria-hidden="true">
        <div css={progressFillStyle} style={{ width: `${progress * 100}%` }} />
      </div>

      <Link href="/" passHref>
        <a css={brandStyle} aria-label="Bublr home">
          <img src="/images/logo-bento-emoji.png" alt="Bublr" />
        </a>
      </Link>

      <main css={mainStyle}>
        <div ref={cardRef} css={cardStyle}>
          {doc ? <div key={step}>{content}</div> : <p css={descStyle}>Getting your home ready…</p>}
        </div>
      </main>

      <footer css={footerStyle}>
        <span css={stepCountStyle}>
          {Math.min(stepIndex + 1, STEPS.length)} / {STEPS.length}
        </span>
        {step !== 'done' ? (
          <div css={css`display: flex; align-items: center; gap: 0.4rem;`}>
            <DsButton variant="outline" size="icon" onClick={goBack} disabled={stepIndex === 0 || saving} aria-label="Previous question">
              <ChevronUpIcon />
            </DsButton>
            <DsButton variant="outline" size="icon" onClick={advance} disabled={!stepValid || saving} aria-label="Next question">
              <ChevronDownIcon />
            </DsButton>
          </div>
        ) : null}
      </footer>
    </div>
  )
}
