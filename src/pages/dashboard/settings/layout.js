/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import dynamic from 'next/dynamic'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { firestore } from '../../../lib/firebase'
import { authedFetch } from '../../../lib/authed-fetch'
import { normalizeLayout } from '../../../lib/profile-layout'
import { normalizeThemeId } from '../../../lib/profile-themes'
import { readPalette, savePalette } from '../../../lib/palette'
import { handFontHref } from '../../../lib/hand-font'
import { useStylesheet } from '../../../lib/use-stylesheet'
import { DsSection } from '../../../components/dashboard/ds-section'
import DsButton from '../../../components/dashboard/ds-button'
import { LayoutCards, MixChips, ThemeCards, ThemeChips } from '../../../components/layouts/layout-picker'
import {
  BlockSettingsPage,
  LoadingContainer,
  SaveIndicator,
  Segmented,
  helpText,
  useAutosave,
  useCurrentUserDoc,
  withBlockLayout,
} from '../../../components/dashboard/block-editor-kit'

// The real profile and the canvas editor only load when the canvas opens
const Profile = dynamic(() => import('../../[username]/index'), { ssr: false })
const FreeflowEditor = dynamic(() => import('../../../components/layouts/freeflow-editor'), { ssr: false })

function mixValue(layout) {
  if (layout.mode === 'sidebar' && layout.sidebarTabs) return 'sidebar+tabs'
  if (layout.mode === 'freeflow' && layout.canvas.groups.length) return 'freeflow+tabs'
  return null
}

function CanvasOverlay({ layout, setCanvas, status, onClose, startWithTabs }) {
  const [props, setProps] = useState(null)
  const [error, setError] = useState(null)
  // The tools live up here, outside the themed profile below
  const [toolbarSlot, setToolbarSlot] = useState(null)
  // Notes on the canvas use the hand font; same face as visitors see
  useStylesheet(handFontHref())
  const dialogRef = useRef(null)
  const doneRef = useRef(null)

  useEffect(() => {
    let alive = true
    authedFetch('/api/profile/me')
      .then(async response => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Couldn’t load your profile')
        if (alive) setProps(data)
      })
      .catch(err => alive && setError(err.message))
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Keyboard focus stays in the canvas: the dashboard behind goes inert,
    // Done takes focus, and focus goes back where it was afterwards
    const opener = document.activeElement
    const app = document.getElementById('__next')
    if (app) app.inert = true
    doneRef.current?.focus()
    // The site's smooth scrolling listens on the window and would swallow the
    // wheel; scrolling in here is the browser's own
    const dialog = dialogRef.current
    const stop = event => event.stopPropagation()
    dialog?.addEventListener('wheel', stop, { passive: true })
    dialog?.addEventListener('touchmove', stop, { passive: true })
    return () => {
      document.body.style.overflow = previous
      if (app) app.inert = false
      dialog?.removeEventListener('wheel', stop)
      dialog?.removeEventListener('touchmove', stop)
      if (opener && typeof opener.focus === 'function') opener.focus()
    }
  }, [])

  return createPortal(
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Your canvas"
      data-lenis-prevent
      onKeyDown={event => {
        if (event.key === 'Escape' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) onClose()
      }}
      css={css`
        position: fixed;
        inset: 0;
        z-index: 1000;
        background: var(--grey-1);
        display: flex;
        flex-direction: column;
        font-family: 'Inter', sans-serif;
      `}
    >
      <header
        css={css`
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 0.75rem;
          height: var(--page-header-height, 3.25rem);
          padding: 0 1rem;
          background: var(--muted);
          border-bottom: 1px dashed var(--border-dashed);
          flex-shrink: 0;
        `}
      >
        <div css={css`display: flex; align-items: center; gap: 0.75rem;`}>
          <DsButton ref={doneRef} onClick={onClose}>
            Done
          </DsButton>
          <span css={css`font-size: 0.9rem; font-weight: 500; color: var(--grey-5);`}>Your canvas</span>
        </div>
        <SaveIndicator status={status} />
      </header>
      <div ref={setToolbarSlot} css={css`flex-shrink: 0;`} />
      <div data-lenis-prevent css={css`flex: 1; min-height: 0; overflow: auto;`}>
        {error ? (
          <p css={[helpText, css`padding: 2rem; text-align: center;`]}>{error}</p>
        ) : !props ? (
          <p css={[helpText, css`padding: 2rem; text-align: center;`]}>Getting your things ready…</p>
        ) : (
          <Profile
            {...props}
            user={{ ...props.user, profileLayout: { ...layout, mode: 'freeflow' } }}
            embedded
            renderCanvas={({ parts, sections }) => (
              <FreeflowEditor canvas={layout.canvas} parts={parts} sections={sections} onChange={setCanvas} startWithTabs={startWithTabs} toolbarTarget={toolbarSlot} />
            )}
          />
        )}
      </div>
    </div>,
    document.body
  )
}

function LayoutEditor({ user }) {
  const [layout, setLayout] = useState(() => normalizeLayout(user.profileLayout))
  const [theme, setTheme] = useState(() => normalizeThemeId(user.profileTheme))
  const [palette, setPalette] = useState('default')
  const [canvasOpen, setCanvasOpen] = useState(false)
  const [startWithTabs, setStartWithTabs] = useState(false)

  useEffect(() => {
    setPalette(readPalette())
  }, [])

  const saveNow = useCallback(
    async value => {
      await firestore.collection('users').doc(user.id).update({
        profileLayout: normalizeLayout(value.layout),
        profileTheme: normalizeThemeId(value.theme),
      })
      // Drop the CDN's old copies of the profile, so the new look is what everyone gets next
      authedFetch('/api/profile/refresh', { method: 'POST' }).catch(() => {})
    },
    [user.id]
  )
  const status = useAutosave({ layout, theme }, saveNow, { delay: 800 })

  const setCanvas = useCallback(canvas => setLayout(current => ({ ...current, canvas })), [])

  const chooseMode = mode => {
    setLayout(current => ({ ...current, mode, sidebarTabs: mode === 'sidebar' ? current.sidebarTabs : false }))
    // Free-flow adds a "Your canvas" section below; bring it into view
    if (mode === 'freeflow') {
      setTimeout(() => document.getElementById('your-canvas')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120)
    }
  }

  const chooseMix = id => {
    if (id === 'sidebar+tabs') setLayout(current => ({ ...current, mode: 'sidebar', sidebarTabs: true }))
    else if (id === 'freeflow+tabs') {
      setLayout(current => ({ ...current, mode: 'freeflow', sidebarTabs: false }))
      setStartWithTabs(true)
      setCanvasOpen(true)
    } else {
      setLayout(current => ({
        ...current,
        sidebarTabs: false,
        canvas: current.mode === 'freeflow' ? { ...current.canvas, groups: [] } : current.canvas,
      }))
    }
  }

  const profileHref = user.name ? `/${user.name}?v=${Date.now().toString(36)}` : null

  return (
    <>
      <DsSection
        title="Layout"
        description="How your home is arranged. You can switch any time; nothing you've added is lost."
        action={<SaveIndicator status={status} />}
      >
        <LayoutCards value={layout.mode} onChange={chooseMode} />
        <p css={[helpText, css`margin: 1.1rem 0 0.5rem 0; font-weight: 500; color: var(--grey-4);`]}>Mix two layouts</p>
        <MixChips value={mixValue(layout)} onChange={chooseMix} />
      </DsSection>

      {layout.mode === 'freeflow' ? (
        <DsSection id="your-canvas" title="Your canvas" description="Move your things anywhere, draw on it, leave notes and stickers.">
          <div css={css`display: flex; flex-wrap: wrap; gap: 1.25rem; align-items: flex-end;`}>
            <DsButton
              size="lg"
              onClick={() => {
                setStartWithTabs(false)
                setCanvasOpen(true)
              }}
            >
              ✏️ Open the canvas
            </DsButton>
            <div>
              <p css={[helpText, css`margin-bottom: 0.35rem;`]}>Background</p>
              <Segmented
                label="Canvas background"
                value={layout.canvas.background}
                onChange={background => setCanvas({ ...layout.canvas, background })}
                options={[
                  { value: 'plain', label: 'Plain' },
                  { value: 'dots', label: 'Dots' },
                  { value: 'grid', label: 'Grid' },
                  { value: 'paper', label: 'Lined' },
                ]}
              />
            </div>
            <div>
              <p css={[helpText, css`margin-bottom: 0.35rem;`]}>On phones</p>
              <Segmented
                label="On phones"
                value={layout.canvas.phone}
                onChange={phone => setCanvas({ ...layout.canvas, phone })}
                options={[
                  { value: 'stack', label: 'Stack it neatly' },
                  { value: 'fit', label: 'Shrink the canvas' },
                ]}
              />
            </div>
          </div>
          <p css={[helpText, css`margin-top: 0.75rem;`]}>
            Phones are narrow, so “Stack it neatly” lines your things up one under another, easy to read (drawings and stickers hide). “Shrink the canvas” keeps your whole drawing, but on a phone the words get very small.
          </p>
        </DsSection>
      ) : null}

      <DsSection title="Theme" description="Colours and type for your home, your posts and episodes, and your shop. Visitors see it; it doesn't change your words.">
        <ThemeCards value={theme} onChange={setTheme} label="Profile theme" />
      </DsSection>

      <DsSection title="Your dashboard's look" description="Just for you, on this device. Visitors never see it.">
        <ThemeChips
          value={palette}
          label="Dashboard look"
          onChange={id => {
            setPalette(id)
            savePalette(id)
          }}
        />
      </DsSection>

      {profileHref ? (
        <div css={css`display: flex; gap: 0.5rem;`}>
          <DsButton variant="outline" href={profileHref} target="_blank" rel="noreferrer">
            View my home
          </DsButton>
        </div>
      ) : null}

      {canvasOpen ? (
        <CanvasOverlay
          layout={layout}
          setCanvas={setCanvas}
          status={status}
          startWithTabs={startWithTabs}
          onClose={() => {
            // Save straight away, so a stroke made just before Done isn't lost
            saveNow({ layout, theme }).catch(() => {})
            setCanvasOpen(false)
            setStartWithTabs(false)
          }}
        />
      ) : null}
    </>
  )
}

function LayoutSettings() {
  const { user, loading } = useCurrentUserDoc()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (user) setReady(true)
  }, [user])
  return (
    <BlockSettingsPage title="Layout & Theme">
      <LoadingContainer isLoading={loading || !ready}>{ready && user ? <LayoutEditor user={user} /> : null}</LoadingContainer>
    </BlockSettingsPage>
  )
}

export default withBlockLayout(LayoutSettings, 'Layout & Theme')
