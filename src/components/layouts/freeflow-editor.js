/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import {
  CANVAS_MAX_HEIGHT,
  CANVAS_MIN_HEIGHT,
  CANVAS_WIDTH,
  INK_COLORS,
  MAX_NOTES,
  MAX_STICKERS,
  MAX_STROKES,
  NOTE_COLORS,
  defaultCanvasItems,
  layoutId,
  simplifyPoints,
  strokePath,
} from '../../lib/profile-layout'
import { EASE } from '../blocks/tokens'
import { canvasBackground, cardStyle, noteStyle } from './freeflow-canvas'
import ProfileTabs from './profile-tabs'
import EditorIcon from './editor-icons'

/**
 * The Free-flow canvas editor. It draws the writer's real profile parts and
 * lets them move them anywhere, draw, leave notes and stickers, and drop a
 * Tabs card that holds several sections (Free-flow + Tabs).
 *
 * Everything that can be dragged can also be done with buttons (nudge
 * arrows, wider/narrower, tilt) so nobody has to drag (WCAG 2.5.7), and every
 * tool has a word next to its picture. Undo/redo keep 60 steps.
 *
 * It's rendered by <Profile renderCanvas> so `parts` are the same nodes
 * visitors see. Pointer maths divide by `scale` (the canvas shrinks to fit).
 */

const GRID = 8
const STICKERS = ['🐉', '🏰', '🦖', '🌸', '🌼', '🌈', '⭐', '✨', '💖', '🔥', '🌙', '☀️', '🍀', '🍕', '🍩', '🎨', '🎵', '🎧', '📚', '✏️', '📷', '🎮', '⚽', '🐶', '🐱', '🦄', '🐸', '🐝', '🦋', '🌊', '🏔️', '🚀', '🎈', '🎉', '🧁', '🍓', '☕', '💡', '📍', '❤️', '👋', '😊', '😎', '🥳', '👀']
const SIZES = [3, 6, 12]

const snap = (n, on = true) => (on ? Math.round(n / GRID) * GRID : Math.round(n))
const clamp = (n, min, max) => Math.min(max, Math.max(min, n))

// ------------------------------------------------------------ small UI

const barStyle = css`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: nowrap;
  overflow-x: auto;
  scrollbar-width: none;
  &::-webkit-scrollbar {
    display: none;
  }
  & > * {
    flex-shrink: 0;
  }
`

function ToolButton({ active, onClick, icon, label, shortcut, disabled, danger }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active === undefined ? undefined : active}
      title={shortcut ? `${label} (${shortcut})` : label}
      css={css`
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        min-height: 2.4rem;
        padding: 0 0.75rem;
        border-radius: 8px;
        font: inherit;
        font-size: 0.8rem;
        font-weight: 500;
        cursor: pointer;
        border: 1px solid ${active ? 'var(--accent-border)' : 'var(--border)'};
        border-bottom-width: 2px;
        background: ${active ? 'var(--accent-soft)' : 'var(--grey-1)'};
        color: ${danger ? '#e5484d' : active ? 'var(--accent-foreground)' : 'var(--grey-4)'};
        transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 80ms ease;
        &:hover:not(:disabled) {
          background: ${active ? 'var(--accent-soft-strong)' : 'var(--accent-bg-strong)'};
        }
        &:active:not(:disabled) {
          transform: translateY(1px);
          border-bottom-width: 1px;
        }
        &:disabled {
          opacity: 0.45;
          cursor: not-allowed;
        }
        &:focus-visible {
          outline: none;
          box-shadow: 0 0 0 3px var(--accent-soft);
          border-color: var(--accent-border);
        }
        span[aria-hidden] {
          display: inline-flex;
          line-height: 1;
        }
      `}
    >
      <span aria-hidden="true">{icon}</span>
      {label}
    </button>
  )
}

function Swatch({ color, selected, onClick, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={selected}
      css={css`
        width: 2rem;
        height: 2rem;
        border-radius: 999px;
        border: 2px solid ${selected ? 'var(--accent)' : 'var(--border)'};
        background: ${color};
        box-shadow: inset 0 0 0 2px var(--grey-1);
        cursor: pointer;
        transition: transform 120ms ${EASE};
        &:hover {
          transform: scale(1.08);
        }
      `}
    />
  )
}

// ------------------------------------------------------------ editor

// `toolbarTarget`: a DOM node outside the themed profile to draw the tools
// into, so they always look like the dashboard whatever the profile's theme.
export default function FreeflowEditor({ canvas, parts, sections, onChange, startWithTabs = false, toolbarTarget = null }) {
  const [tool, setTool] = useState('move')
  const [selected, setSelected] = useState(null) // { kind: 'item'|'note'|'sticker'|'stroke', id }
  const [editingNote, setEditingNote] = useState(null)
  const [ink, setInk] = useState({ color: INK_COLORS[1], size: SIZES[1], front: true })
  const [noteKind, setNoteKind] = useState('sticky')
  const [noteColor, setNoteColor] = useState(NOTE_COLORS[0])
  const [scale, setScale] = useState(1)
  const [drag, setDrag] = useState(null) // live transform while dragging
  const [liveStroke, setLiveStroke] = useState(null)
  const [guide, setGuide] = useState(false)
  const [contentBottom, setContentBottom] = useState(0)
  const viewportRef = useRef(null)
  const canvasRef = useRef(null)
  const past = useRef([])
  const future = useRef([])
  const [, force] = useState(0)
  const erasing = useRef(false)

  const height = Math.max(canvas.height, contentBottom + 160, CANVAS_MIN_HEIGHT)

  // A canvas nobody has arranged yet starts with everything laid out in two
  // columns. "Free-flow + Tabs" starts with you on the left and one tabs card
  // holding every section (undo puts the old arrangement back).
  useEffect(() => {
    const ids = sections.map(s => s.id)
    if (startWithTabs && !canvas.groups.length && ids.length) {
      const group = { id: layoutId('g'), kind: 'tabs', sections: ids }
      past.current.push(canvas)
      onChange({
        ...canvas,
        groups: [group],
        items: [
          { id: 'intro', x: 48, y: 56, w: 400, z: 2, r: 0 },
          { id: group.id, x: 480, y: 56, w: 472, z: 1, r: 0 },
        ],
      })
      return
    }
    if (!canvas.items.length && !canvas.groups.length && !canvas.notes.length && !canvas.strokes.length && !canvas.stickers.length) {
      onChange({ ...canvas, items: defaultCanvasItems(ids) })
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------- history

  const commit = useCallback(
    next => {
      past.current.push(canvas)
      if (past.current.length > 60) past.current.shift()
      future.current = []
      onChange(next)
      force(n => n + 1)
    },
    [canvas, onChange]
  )

  const undo = useCallback(() => {
    const prev = past.current.pop()
    if (!prev) return
    future.current.push(canvas)
    onChange(prev)
    setSelected(null)
    force(n => n + 1)
  }, [canvas, onChange])

  const redo = useCallback(() => {
    const next = future.current.pop()
    if (!next) return
    past.current.push(canvas)
    onChange(next)
    setSelected(null)
    force(n => n + 1)
  }, [canvas, onChange])

  // ---------------------------------------------------------- sizing

  useEffect(() => {
    const el = viewportRef.current
    if (!el) return undefined
    const update = () => setScale(clamp((el.clientWidth - 48) / CANVAS_WIDTH, 0.3, 1))
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Grow the canvas to fit whatever is lowest on it. Runs after every render
  // on purpose (content heights change as blocks load); the 4px guard stops loops.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = canvasRef.current
    if (!el) return
    let bottom = 0
    el.querySelectorAll('[data-ff-box]').forEach(node => {
      const top = Number(node.getAttribute('data-ff-top')) || 0
      bottom = Math.max(bottom, top + node.offsetHeight)
    })
    canvas.strokes.forEach(s => {
      for (let i = 1; i < s.points.length; i += 2) bottom = Math.max(bottom, s.points[i])
    })
    canvas.stickers.forEach(s => {
      bottom = Math.max(bottom, s.y + s.size / 2)
    })
    if (Math.abs(bottom - contentBottom) > 4) setContentBottom(bottom)
  })

  const toCanvas = useCallback(
    event => {
      const rect = canvasRef.current.getBoundingClientRect()
      return { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale }
    },
    [scale]
  )

  // The middle of what's on screen right now (below the toolbar), in canvas
  // coordinates, so new things appear where the writer is looking
  const visibleCenter = () => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect) return { x: CANVAS_WIDTH / 2, y: 200 }
    const top = Math.max(rect.top, toolbarTarget?.getBoundingClientRect?.().bottom || 0)
    const bottom = Math.min(rect.bottom, window.innerHeight)
    const left = Math.max(rect.left, 0)
    const right = Math.min(rect.right, window.innerWidth)
    const midX = ((left + right) / 2 - rect.left) / scale
    const midY = ((top + bottom) / 2 - rect.top) / scale
    return { x: clamp(midX, 60, CANVAS_WIDTH - 60), y: clamp(midY, 60, CANVAS_MAX_HEIGHT - 60) }
  }

  // ---------------------------------------------------------- lookups

  const placedIds = useMemo(() => {
    const ids = new Set(canvas.items.map(i => i.id))
    canvas.groups.forEach(g => g.sections.forEach(s => ids.add(s)))
    return ids
  }, [canvas])

  const tray = useMemo(() => {
    const all = ['intro', ...sections.map(s => s.id)]
    return all.filter(id => !placedIds.has(id))
  }, [sections, placedIds])

  const labelOf = id => (id === 'intro' ? 'You (name, photo, bio)' : parts[id]?.label || id)
  const topZ = () => Math.max(1, ...canvas.items.map(i => i.z), ...canvas.notes.map(n => n.z), ...canvas.stickers.map(s => s.z)) + 1

  const updateItem = (id, change) => commit({ ...canvas, items: canvas.items.map(i => (i.id === id ? { ...i, ...change } : i)) })
  const updateNote = (id, change, { record = true } = {}) => {
    const next = { ...canvas, notes: canvas.notes.map(n => (n.id === id ? { ...n, ...change } : n)) }
    if (record) commit(next)
    else onChange(next)
  }
  const updateSticker = (id, change) => commit({ ...canvas, stickers: canvas.stickers.map(s => (s.id === id ? { ...s, ...change } : s)) })

  // ---------------------------------------------------------- adding

  const addPart = id => {
    const { x, y } = visibleCenter()
    const w = id === 'intro' ? 400 : 440
    const item = { id, x: snap(clamp(x - w / 2, 0, CANVAS_WIDTH - w)), y: snap(clamp(y - 120, 24, CANVAS_MAX_HEIGHT - 200)), w, z: topZ(), r: 0 }
    commit({ ...canvas, items: [...canvas.items, item] })
    setSelected({ kind: 'item', id })
    setTool('move')
  }

  const addTabsCard = () => {
    const free = sections.map(s => s.id).filter(id => !placedIds.has(id))
    const pick = free.length ? free : sections.map(s => s.id).filter(id => !canvas.groups.some(g => g.sections.includes(id)))
    if (!pick.length) return
    const group = { id: layoutId('g'), kind: 'tabs', sections: pick.slice(0, 6) }
    const { x, y } = visibleCenter()
    const items = canvas.items.filter(i => !group.sections.includes(i.id))
    commit({
      ...canvas,
      groups: [...canvas.groups, group],
      items: [...items, { id: group.id, x: snap(clamp(x - 240, 0, CANVAS_WIDTH - 480)), y: snap(clamp(y - 160, 24, CANVAS_MAX_HEIGHT - 300)), w: 480, z: topZ(), r: 0 }],
    })
    setSelected({ kind: 'item', id: group.id })
    setTool('move')
  }

  const toggleInGroup = (groupId, sectionId) => {
    const group = canvas.groups.find(g => g.id === groupId)
    if (!group) return
    const has = group.sections.includes(sectionId)
    if (has && group.sections.length === 1) return
    const groups = canvas.groups.map(g => {
      if (g.id === groupId) return { ...g, sections: has ? g.sections.filter(s => s !== sectionId) : [...g.sections, sectionId] }
      return { ...g, sections: g.sections.filter(s => s !== sectionId) }
    })
    const items = canvas.items.filter(i => i.id !== sectionId)
    commit({ ...canvas, groups: groups.filter(g => g.sections.length), items })
  }

  const addNoteAt = point => {
    if (canvas.notes.length >= MAX_NOTES) return
    const note = {
      id: layoutId('n'),
      x: snap(clamp(point.x - 24, 8, CANVAS_WIDTH - 208)),
      y: snap(clamp(point.y - 24, 8, CANVAS_MAX_HEIGHT - 100)),
      w: 200,
      r: noteKind === 'sticky' ? (Math.random() > 0.5 ? 2 : -2) : 0,
      z: topZ(),
      text: '',
      color: noteKind === 'sticky' ? noteColor : ink.color,
      kind: noteKind,
      size: noteKind === 'plain' ? 16 : 22,
    }
    commit({ ...canvas, notes: [...canvas.notes, note] })
    setSelected({ kind: 'note', id: note.id })
    setEditingNote(note.id)
    setTool('move')
  }

  const addSticker = emoji => {
    if (canvas.stickers.length >= MAX_STICKERS) return
    const { x, y } = visibleCenter()
    // Spread out a little so several stickers don't land on the same spot
    const spread = canvas.stickers.length % 6
    const sticker = {
      id: layoutId('k'),
      emoji,
      x: clamp(x + (spread - 2.5) * 44 + (Math.random() * 20 - 10), 40, CANVAS_WIDTH - 40),
      y: clamp(y + (spread % 2 ? 36 : -36) + (Math.random() * 20 - 10), 40, CANVAS_MAX_HEIGHT - 40),
      size: 64,
      r: Math.round(Math.random() * 20 - 10),
      z: topZ(),
    }
    commit({ ...canvas, stickers: [...canvas.stickers, sticker] })
    setSelected({ kind: 'sticker', id: sticker.id })
  }

  const removeSelected = useCallback(() => {
    if (!selected) return
    const { kind, id } = selected
    if (kind === 'item') {
      const group = canvas.groups.find(g => g.id === id)
      commit({ ...canvas, items: canvas.items.filter(i => i.id !== id), groups: group ? canvas.groups.filter(g => g.id !== id) : canvas.groups })
    } else if (kind === 'note') {
      commit({ ...canvas, notes: canvas.notes.filter(n => n.id !== id) })
    } else if (kind === 'sticker') {
      commit({ ...canvas, stickers: canvas.stickers.filter(s => s.id !== id) })
    }
    setSelected(null)
    setEditingNote(null)
  }, [selected, canvas, commit])

  const nudge = useCallback(
    (dx, dy) => {
      if (!selected) return
      const { kind, id } = selected
      if (kind === 'item') {
        const item = canvas.items.find(i => i.id === id)
        if (item) updateItem(id, { x: clamp(item.x + dx, -200, CANVAS_WIDTH - 40), y: clamp(item.y + dy, 0, CANVAS_MAX_HEIGHT - 40) })
      } else if (kind === 'note') {
        const note = canvas.notes.find(n => n.id === id)
        if (note) updateNote(id, { x: clamp(note.x + dx, -100, CANVAS_WIDTH - 40), y: clamp(note.y + dy, 0, CANVAS_MAX_HEIGHT - 40) })
      } else if (kind === 'sticker') {
        const sticker = canvas.stickers.find(s => s.id === id)
        if (sticker) updateSticker(id, { x: sticker.x + dx, y: clamp(sticker.y + dy, 0, CANVAS_MAX_HEIGHT) })
      }
    },
    [selected, canvas] // eslint-disable-line react-hooks/exhaustive-deps
  )

  const layer = dir => {
    if (!selected) return
    const { kind, id } = selected
    const all = [...canvas.items.map(i => i.z), ...canvas.notes.map(n => n.z), ...canvas.stickers.map(s => s.z)]
    const z = dir > 0 ? Math.max(...all) + 1 : Math.max(0, Math.min(...all) - 1)
    if (kind === 'item') updateItem(id, { z })
    if (kind === 'note') updateNote(id, { z })
    if (kind === 'sticker') updateSticker(id, { z })
  }

  // ---------------------------------------------------------- keyboard

  useEffect(() => {
    const onKey = event => {
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)
      const mod = event.metaKey || event.ctrlKey
      if (mod && event.key.toLowerCase() === 'z') {
        if (typing) return
        event.preventDefault()
        if (event.shiftKey) redo()
        else undo()
        return
      }
      if (typing) {
        if (event.key === 'Escape') {
          document.activeElement.blur()
          setEditingNote(null)
        }
        return
      }
      const key = event.key.toLowerCase()
      // A selected note: typing writes in it (instead of switching tools)
      if (selected?.kind === 'note' && !mod && (event.key.length === 1 || key === 'backspace' || key === 'enter')) {
        event.preventDefault()
        const note = canvas.notes.find(n => n.id === selected.id)
        if (note) {
          const text = key === 'backspace' ? note.text.slice(0, -1) : key === 'enter' ? note.text : note.text + event.key
          onChange({ ...canvas, notes: canvas.notes.map(n => (n.id === note.id ? { ...n, text } : n)) })
          setEditingNote(note.id)
        }
        return
      }
      if (key === 'escape') {
        setSelected(null)
        setTool('move')
      } else if (key === 'delete' || key === 'backspace') {
        if (selected) {
          event.preventDefault()
          removeSelected()
        }
      } else if (key.startsWith('arrow') && selected) {
        event.preventDefault()
        const step = event.shiftKey ? 32 : GRID
        nudge(key === 'arrowleft' ? -step : key === 'arrowright' ? step : 0, key === 'arrowup' ? -step : key === 'arrowdown' ? step : 0)
      } else if (!mod) {
        const tools = { v: 'move', p: 'draw', d: 'draw', e: 'erase', n: 'note', s: 'sticker' }
        if (tools[key]) setTool(tools[key])
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [undo, redo, selected, removeSelected, nudge, canvas, onChange])

  // Drawing, erasing and placing notes start fresh: no leftover selection
  useEffect(() => {
    if (tool === 'draw' || tool === 'erase' || tool === 'note') {
      setSelected(null)
      setEditingNote(null)
    }
  }, [tool])

  // ---------------------------------------------------------- dragging

  const startDrag = (event, target, mode = 'move') => {
    if (tool === 'draw' || tool === 'erase' || tool === 'note' || event.button > 0) return
    event.stopPropagation()
    event.preventDefault()
    const el = event.currentTarget
    el.setPointerCapture?.(event.pointerId)
    const start = toCanvas(event)
    setSelected({ kind: target.kind, id: target.id })
    const base = target.kind === 'item' ? canvas.items.find(i => i.id === target.id) : target.kind === 'note' ? canvas.notes.find(n => n.id === target.id) : canvas.stickers.find(s => s.id === target.id)
    if (!base) return
    const state = { ...target, mode, start, base, dx: 0, dy: 0, dw: 0, r: base.r || 0, size: base.size, moved: false }

    const move = e => {
      const point = toCanvas(e)
      const dx = point.x - start.x
      const dy = point.y - start.y
      if (Math.abs(dx) + Math.abs(dy) > 2) state.moved = true
      if (mode === 'move') {
        state.dx = dx
        state.dy = dy
        if (target.kind !== 'sticker') {
          const w = base.w || 0
          const centerX = base.x + dx + w / 2
          const near = Math.abs(centerX - CANVAS_WIDTH / 2) < 10
          setGuide(near)
          if (near) state.dx = CANVAS_WIDTH / 2 - w / 2 - base.x
        }
      } else if (mode === 'resize') {
        if (target.kind === 'sticker') state.size = clamp(base.size + (dx + dy) / 2, 16, 240)
        else state.dw = dx
      } else if (mode === 'rotate') {
        const cx = target.kind === 'sticker' ? base.x : base.x + (base.w || 0) / 2
        const cy = target.kind === 'sticker' ? base.y : base.y + 20
        let angle = (Math.atan2(point.y - cy, point.x - cx) * 180) / Math.PI + 90
        if (angle > 180) angle -= 360
        const limit = target.kind === 'sticker' ? 180 : 30
        angle = clamp(Math.round(angle), -limit, limit)
        state.r = Math.abs(angle) < 3 ? 0 : angle
      }
      setDrag({ ...state })
    }

    const up = e => {
      el.releasePointerCapture?.(e.pointerId)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
      setGuide(false)
      setDrag(null)
      if (!state.moved) return
      const snapOn = !e.altKey
      if (target.kind === 'item') {
        const minW = 160
        const change =
          mode === 'move'
            ? { x: snap(clamp(base.x + state.dx, -200, CANVAS_WIDTH - 40), snapOn), y: snap(clamp(base.y + state.dy, 0, CANVAS_MAX_HEIGHT - 40), snapOn), z: topZ() }
            : mode === 'resize'
              ? { w: snap(clamp(base.w + state.dw, minW, CANVAS_WIDTH - Math.max(0, base.x)), snapOn) }
              : { r: state.r }
        updateItem(target.id, change)
      } else if (target.kind === 'note') {
        const change =
          mode === 'move'
            ? { x: snap(clamp(base.x + state.dx, -100, CANVAS_WIDTH - 40), snapOn), y: snap(clamp(base.y + state.dy, 0, CANVAS_MAX_HEIGHT - 40), snapOn) }
            : mode === 'resize'
              ? { w: snap(clamp(base.w + state.dw, 80, 600), snapOn) }
              : { r: state.r }
        updateNote(target.id, change)
      } else {
        const change =
          mode === 'move' ? { x: Math.round(base.x + state.dx), y: Math.round(clamp(base.y + state.dy, 0, CANVAS_MAX_HEIGHT)) } : mode === 'resize' ? { size: Math.round(state.size) } : { r: state.r }
        updateSticker(target.id, change)
      }
    }

    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
  }

  const liveBox = (kind, entity) => {
    if (!drag || drag.kind !== kind || drag.id !== entity.id) return entity
    if (drag.mode === 'move') return { ...entity, x: entity.x + drag.dx, y: entity.y + drag.dy }
    if (drag.mode === 'resize') return kind === 'sticker' ? { ...entity, size: drag.size } : { ...entity, w: clamp(entity.w + drag.dw, kind === 'note' ? 80 : 160, CANVAS_WIDTH) }
    return { ...entity, r: drag.r }
  }

  // ---------------------------------------------------------- drawing

  const onCanvasPointerDown = event => {
    if (event.button > 0) return
    if (tool === 'draw') {
      if (canvas.strokes.length >= MAX_STROKES) return
      event.preventDefault()
      event.currentTarget.setPointerCapture?.(event.pointerId)
      const p = toCanvas(event)
      setLiveStroke([Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10])
      return
    }
    if (tool === 'erase') {
      erasing.current = true
      return
    }
    if (tool === 'note') {
      // Keep the browser from moving focus off the new note's text box
      event.preventDefault()
      addNoteAt(toCanvas(event))
      return
    }
    if (event.target === event.currentTarget || event.target.hasAttribute?.('data-ff-surface')) {
      setSelected(null)
      setEditingNote(null)
    }
  }

  const onCanvasPointerMove = event => {
    if (tool === 'draw' && liveStroke) {
      const p = toCanvas(event)
      const lx = liveStroke[liveStroke.length - 2]
      const ly = liveStroke[liveStroke.length - 1]
      if (Math.hypot(p.x - lx, p.y - ly) < 1.5) return
      setLiveStroke(points => (points && points.length < 4000 ? [...points, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10] : points))
    }
  }

  const onCanvasPointerUp = event => {
    erasing.current = false
    if (tool === 'draw' && liveStroke) {
      event.currentTarget.releasePointerCapture?.(event.pointerId)
      const points = simplifyPoints(liveStroke, 0.8).slice(0, 1200)
      setLiveStroke(null)
      commit({ ...canvas, strokes: [...canvas.strokes, { id: layoutId('s'), points, color: ink.color, size: ink.size, front: ink.front }] })
    }
  }

  const eraseStroke = id => commit({ ...canvas, strokes: canvas.strokes.filter(s => s.id !== id) })

  // ---------------------------------------------------------- render bits

  const selectedItem = selected?.kind === 'item' ? canvas.items.find(i => i.id === selected.id) : null
  const selectedGroup = selectedItem ? canvas.groups.find(g => g.id === selectedItem.id) : null
  const selectedNote = selected?.kind === 'note' ? canvas.notes.find(n => n.id === selected.id) : null
  const selectedSticker = selected?.kind === 'sticker' ? canvas.stickers.find(s => s.id === selected.id) : null

  const handle = (mode, target, style) => (
    <span
      role="presentation"
      onPointerDown={event => startDrag(event, target, mode)}
      css={css`
        position: absolute;
        z-index: 3;
        width: 18px;
        height: 18px;
        border-radius: 999px;
        background: var(--grey-1);
        border: 2px solid var(--accent);
        box-shadow: var(--chord-shadow-sm);
        touch-action: none;
        cursor: ${mode === 'resize' ? 'ew-resize' : 'grab'};
        ${style}
      `}
    />
  )

  const selectionChrome = (target, { resizable = true, rotatable = true } = {}) => (
    <>
      <span
        aria-hidden="true"
        css={css`
          position: absolute;
          inset: -6px;
          border: 2px solid var(--accent);
          border-radius: 18px;
          pointer-events: none;
        `}
      />
      {rotatable ? handle('rotate', target, 'top: -34px; left: calc(50% - 9px);') : null}
      {resizable ? handle('resize', target, target.kind === 'sticker' ? 'right: -12px; bottom: -12px; cursor: nwse-resize;' : 'right: -12px; top: calc(50% - 9px);') : null}
    </>
  )

  const strokeList = front => canvas.strokes.filter(s => Boolean(s.front) === front)
  const renderStrokes = front => (
    <svg
      width={CANVAS_WIDTH}
      height={height}
      viewBox={`0 0 ${CANVAS_WIDTH} ${height}`}
      css={css`
        position: absolute;
        inset: 0;
        overflow: visible;
        z-index: ${front ? 6000 : 0};
        pointer-events: none;
      `}
    >
      {strokeList(front).map(stroke => {
        const d = strokePath(stroke.points)
        return (
          <g key={stroke.id}>
            <path d={d} fill="none" stroke={stroke.color} strokeWidth={stroke.size} strokeLinecap="round" strokeLinejoin="round" />
            {tool === 'erase' ? (
              <path
                d={d}
                fill="none"
                stroke="transparent"
                strokeWidth={Math.max(18, stroke.size + 12)}
                strokeLinecap="round"
                style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                onPointerDown={event => {
                  event.stopPropagation()
                  erasing.current = true
                  eraseStroke(stroke.id)
                }}
                onPointerEnter={() => {
                  if (erasing.current) eraseStroke(stroke.id)
                }}
              />
            ) : null}
          </g>
        )
      })}
      {liveStroke && Boolean(ink.front) === front ? <path d={strokePath(liveStroke)} fill="none" stroke={ink.color} strokeWidth={ink.size} strokeLinecap="round" strokeLinejoin="round" /> : null}
    </svg>
  )

  const cursor = tool === 'draw' ? 'crosshair' : tool === 'erase' ? 'cell' : tool === 'note' ? 'copy' : 'default'

  // ---------------------------------------------------------- toolbar

  const toolbar = (
    <div
      css={css`
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        padding: 0.6rem 1rem;
        border-bottom: 1px dashed var(--border-dashed);
        background: var(--grey-1);
        position: sticky;
        top: 0;
        z-index: 10;
      `}
    >
      <div css={[barStyle, css`justify-content: space-between;`]}>
        <div css={barStyle} role="toolbar" aria-label="Tools">
          <ToolButton icon={<EditorIcon name="move" />} label="Move" shortcut="V" active={tool === 'move'} onClick={() => setTool('move')} />
          <ToolButton icon={<EditorIcon name="draw" />} label="Draw" shortcut="P" active={tool === 'draw'} onClick={() => setTool('draw')} />
          <ToolButton icon={<EditorIcon name="erase" />} label="Erase" shortcut="E" active={tool === 'erase'} onClick={() => setTool('erase')} />
          <ToolButton icon={<EditorIcon name="note" />} label="Note" shortcut="N" active={tool === 'note'} onClick={() => setTool('note')} />
          <ToolButton icon={<EditorIcon name="sticker" />} label="Sticker" shortcut="S" active={tool === 'sticker'} onClick={() => setTool('sticker')} />
          <ToolButton icon={<EditorIcon name="tabs" />} label="Tabs card" onClick={addTabsCard} disabled={sections.length < 2} />
        </div>
        <div css={barStyle}>
          <ToolButton icon={<EditorIcon name="undo" />} label="Undo" shortcut="⌘Z" onClick={undo} disabled={!past.current.length} />
          <ToolButton icon={<EditorIcon name="redo" />} label="Redo" shortcut="⇧⌘Z" onClick={redo} disabled={!future.current.length} />
        </div>
      </div>

      {/* What the current tool or selection can do. Always in the same place. */}
      <div css={[barStyle, css`height: 2.6rem;`]} aria-live="polite">
        {tool === 'draw' ? (
          <>
            {INK_COLORS.map(color => (
              <Swatch key={color} color={color} label={`Ink ${color}`} selected={ink.color === color} onClick={() => setInk(v => ({ ...v, color }))} />
            ))}
            <span css={css`width: 1px; height: 1.6rem; background: var(--border); margin: 0 0.2rem;`} />
            {SIZES.map(size => (
              <ToolButton key={size} icon={<span css={css`display: inline-block; width: ${size + 4}px; height: ${size + 4}px; border-radius: 99px; background: currentColor;`} />} label={size === 3 ? 'Thin' : size === 6 ? 'Medium' : 'Thick'} active={ink.size === size} onClick={() => setInk(v => ({ ...v, size }))} />
            ))}
            <span css={css`width: 1px; height: 1.6rem; background: var(--border); margin: 0 0.2rem;`} />
            <ToolButton icon={<EditorIcon name="front" />} label="Over the cards" active={ink.front} onClick={() => setInk(v => ({ ...v, front: true }))} />
            <ToolButton icon={<EditorIcon name="back" />} label="Behind the cards" active={!ink.front} onClick={() => setInk(v => ({ ...v, front: false }))} />
          </>
        ) : tool === 'note' ? (
          <>
            <ToolButton icon={<EditorIcon name="sticky" />} label="Sticky" active={noteKind === 'sticky'} onClick={() => setNoteKind('sticky')} />
            <ToolButton icon={<EditorIcon name="hand" />} label="Handwriting" active={noteKind === 'hand'} onClick={() => setNoteKind('hand')} />
            <ToolButton icon={<EditorIcon name="text" />} label="Plain text" active={noteKind === 'plain'} onClick={() => setNoteKind('plain')} />
            {noteKind === 'sticky'
              ? NOTE_COLORS.map(color => <Swatch key={color} color={color} label={`Note colour ${color}`} selected={noteColor === color} onClick={() => setNoteColor(color)} />)
              : INK_COLORS.map(color => <Swatch key={color} color={color} label={`Text colour ${color}`} selected={ink.color === color} onClick={() => setInk(v => ({ ...v, color }))} />)}
            <span css={css`font-size: 0.8rem; color: var(--grey-3);`}>Now tap anywhere on the canvas.</span>
          </>
        ) : tool === 'sticker' ? (
          <div css={css`display: flex; flex-wrap: wrap; gap: 0.2rem;`}>
            {STICKERS.map(emoji => (
              <button
                key={emoji}
                type="button"
                onClick={() => addSticker(emoji)}
                aria-label={`Add sticker ${emoji}`}
                css={css`
                  width: 2.4rem;
                  height: 2.4rem;
                  font-size: 1.35rem;
                  font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
                  border-radius: 8px;
                  border: 1px solid transparent;
                  background: transparent;
                  cursor: pointer;
                  transition: transform 120ms ${EASE}, background 120ms ease;
                  &:hover {
                    background: var(--accent-bg-strong);
                    transform: scale(1.15) rotate(-6deg);
                  }
                `}
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : tool === 'erase' ? (
          <span css={css`font-size: 0.85rem; color: var(--grey-3);`}>Tap a drawing to rub it out, or drag across several.</span>
        ) : selected ? (
          <>
            <span css={css`font-size: 0.8rem; color: var(--grey-3); margin-right: 0.2rem;`}>
              {selectedGroup ? 'Tabs card' : selectedItem ? labelOf(selectedItem.id) : selectedNote ? 'Note' : selectedSticker ? `Sticker ${selectedSticker.emoji}` : ''}
            </span>
            <ToolButton icon={<EditorIcon name="left" />} label="Left" onClick={() => nudge(-GRID * 4, 0)} />
            <ToolButton icon={<EditorIcon name="up" />} label="Up" onClick={() => nudge(0, -GRID * 4)} />
            <ToolButton icon={<EditorIcon name="down" />} label="Down" onClick={() => nudge(0, GRID * 4)} />
            <ToolButton icon={<EditorIcon name="right" />} label="Right" onClick={() => nudge(GRID * 4, 0)} />
            {selectedItem || selectedNote ? (
              <>
                <ToolButton icon={<EditorIcon name="narrower" />} label="Narrower" onClick={() => (selectedItem ? updateItem(selectedItem.id, { w: clamp(selectedItem.w - 40, 160, CANVAS_WIDTH) }) : updateNote(selectedNote.id, { w: clamp(selectedNote.w - 40, 80, 600) }))} />
                <ToolButton icon={<EditorIcon name="wider" />} label="Wider" onClick={() => (selectedItem ? updateItem(selectedItem.id, { w: clamp(selectedItem.w + 40, 160, CANVAS_WIDTH) }) : updateNote(selectedNote.id, { w: clamp(selectedNote.w + 40, 80, 600) }))} />
              </>
            ) : null}
            {selectedSticker ? (
              <>
                <ToolButton icon={<EditorIcon name="smaller" />} label="Smaller" onClick={() => updateSticker(selectedSticker.id, { size: clamp(selectedSticker.size - 12, 16, 240) })} />
                <ToolButton icon={<EditorIcon name="bigger" />} label="Bigger" onClick={() => updateSticker(selectedSticker.id, { size: clamp(selectedSticker.size + 12, 16, 240) })} />
              </>
            ) : null}
            <ToolButton
              icon={<EditorIcon name="tilt" />}
              label="Tilt"
              onClick={() => {
                const current = (selectedItem || selectedNote || selectedSticker).r || 0
                const next = current >= 6 ? -6 : current + 3
                if (selectedItem) updateItem(selectedItem.id, { r: next })
                else if (selectedNote) updateNote(selectedNote.id, { r: next })
                else updateSticker(selectedSticker.id, { r: next })
              }}
            />
            <ToolButton icon={<EditorIcon name="front" />} label="To front" onClick={() => layer(1)} />
            <ToolButton icon={<EditorIcon name="back" />} label="To back" onClick={() => layer(-1)} />
            <ToolButton icon={<EditorIcon name="trash" />} label={selectedItem && !selectedGroup ? 'Take off canvas' : 'Delete'} danger onClick={removeSelected} />
          </>
        ) : (
          <span css={css`font-size: 0.85rem; color: var(--grey-3);`}>Drag anything to move it, or tap it for move buttons (arrow keys work too). Pick a tool above to draw, write or stick.</span>
        )}
      </div>

      {/* One more row, always the same height: the tabs card's sections when
          one is selected, otherwise what isn't on the canvas yet */}
      <div css={[barStyle, css`height: 2.6rem;`]}>
        {selectedGroup ? (
          <>
            <span css={css`font-size: 0.8rem; color: var(--grey-3);`}>In this card:</span>
            {sections.map(section => {
              const on = selectedGroup.sections.includes(section.id)
              return <ToolButton key={section.id} icon={<EditorIcon name={on ? 'check' : 'plus'} />} label={section.label} active={on} onClick={() => toggleInGroup(selectedGroup.id, section.id)} />
            })}
          </>
        ) : tray.length ? (
          <>
            <span css={css`font-size: 0.8rem; color: var(--grey-3);`}>Not on your canvas yet:</span>
            {tray.map(id => (
              <ToolButton key={id} icon={<EditorIcon name="plus" />} label={labelOf(id)} onClick={() => addPart(id)} />
            ))}
          </>
        ) : (
          <span css={css`font-size: 0.8rem; color: var(--grey-3);`}>Everything is on your canvas.</span>
        )}
      </div>
    </div>
  )

  // ---------------------------------------------------------- layout

  return (
    <div css={css`display: flex; flex-direction: column; min-height: 100%;`}>
      {toolbarTarget ? createPortal(toolbar, toolbarTarget) : toolbar}
      <div css={css`display: flex; flex: 1; min-height: 0;`}>
        {/* Not a scroller itself: the dialog around it scrolls (a nested
            scroll box here used to swallow mouse-wheel scrolling) */}
        <div
          ref={viewportRef}
          css={css`
            flex: 1;
            min-width: 0;
            overflow-x: auto;
            overflow-y: visible;
            overscroll-behavior: auto;
            padding: 24px;
            background: var(--accent-bg);
          `}
        >
          <div css={css`width: ${CANVAS_WIDTH * scale}px; height: ${height * scale}px; margin: 0 auto; position: relative;`}>
            <div
              ref={canvasRef}
              data-ff-surface
              onPointerDown={onCanvasPointerDown}
              onPointerMove={onCanvasPointerMove}
              onPointerUp={onCanvasPointerUp}
              onPointerLeave={() => {
                erasing.current = false
              }}
              css={[
                css`
                  position: absolute;
                  top: 0;
                  left: 0;
                  width: ${CANVAS_WIDTH}px;
                  height: ${height}px;
                  transform: scale(${scale});
                  transform-origin: top left;
                  border-radius: 24px;
                  background-color: var(--profile-bg, var(--grey-1));
                  box-shadow: 0 0 0 1px var(--border), 0 12px 40px rgba(0, 0, 0, 0.08);
                  cursor: ${cursor};
                  touch-action: ${tool === 'move' ? 'pan-y' : 'none'};
                  user-select: none;
                `,
                canvasBackground(canvas.background),
              ]}
            >
              {guide ? (
                <span
                  aria-hidden="true"
                  css={css`
                    position: absolute;
                    top: 0;
                    bottom: 0;
                    left: ${CANVAS_WIDTH / 2}px;
                    width: 1px;
                    background: #e5484d;
                    z-index: 7000;
                  `}
                />
              ) : null}

              {renderStrokes(false)}

              {canvas.items.map(raw => {
                const item = liveBox('item', raw)
                const group = canvas.groups.find(g => g.id === item.id)
                const isSelected = selected?.kind === 'item' && selected.id === item.id
                let content = null
                if (group) {
                  const tabs = group.sections.filter(s => parts[s]).map(s => ({ id: s, label: parts[s].label, node: parts[s].node }))
                  content = tabs.length ? <ProfileTabs tabs={tabs} idPrefix={`edit-${item.id}`} hash={false} compact inCard /> : <p css={css`color: var(--grey-3);`}>Empty tabs card</p>
                } else if (item.id === 'intro') content = parts.intro
                else if (parts[item.id]) content = parts[item.id].node
                else return null
                return (
                  <div
                    key={item.id}
                    data-ff-box
                    data-ff-top={raw.y}
                    style={{ left: item.x, top: item.y, width: item.w, zIndex: item.z, transform: item.r ? `rotate(${item.r}deg)` : undefined }}
                    css={[css`position: absolute;`, cardStyle]}
                  >
                    {/* Display only while arranging: links and players inside don't fire */}
                    <div css={css`pointer-events: none;`}>{content}</div>
                    {/* Catches the pointer for moving */}
                    <div
                      role="button"
                      tabIndex={0}
                      aria-label={`${group ? 'Tabs card' : labelOf(item.id)}. Tap for move buttons.`}
                      onPointerDown={event => startDrag(event, { kind: 'item', id: item.id })}
                      onKeyDown={event => {
                        if (event.key === 'Enter' || event.key === ' ') setSelected({ kind: 'item', id: item.id })
                      }}
                      css={css`
                        position: absolute;
                        inset: 0;
                        border-radius: 16px;
                        cursor: ${tool === 'move' ? 'grab' : 'inherit'};
                        touch-action: none;
                        pointer-events: ${tool === 'move' ? 'auto' : 'none'};
                        &:hover {
                          background: ${isSelected ? 'transparent' : 'var(--accent-soft)'};
                        }
                        &:active {
                          cursor: grabbing;
                        }
                      `}
                    />
                    {isSelected ? selectionChrome({ kind: 'item', id: item.id }) : null}
                  </div>
                )
              })}

              {canvas.notes.map(raw => {
                const note = liveBox('note', raw)
                const isSelected = selected?.kind === 'note' && selected.id === note.id
                const editing = editingNote === note.id
                return (
                  <div
                    key={note.id}
                    data-ff-box
                    data-ff-top={raw.y}
                    style={{ left: note.x, top: note.y, width: note.w, zIndex: note.z, transform: note.r ? `rotate(${note.r}deg)` : undefined }}
                    css={[css`position: absolute; min-height: 2.5rem;`, noteStyle(note)]}
                    onPointerDown={event => {
                      if (editing) return
                      startDrag(event, { kind: 'note', id: note.id })
                    }}
                    onDoubleClick={() => setEditingNote(note.id)}
                  >
                    {editing ? (
                      <textarea
                        autoFocus
                        ref={el => {
                          if (el && document.activeElement !== el) requestAnimationFrame(() => el.focus())
                        }}
                        value={note.text}
                        maxLength={600}
                        placeholder="Write something…"
                        onChange={event => updateNote(note.id, { text: event.target.value }, { record: false })}
                        onBlur={() => {
                          setEditingNote(null)
                          if (!note.text.trim()) commit({ ...canvas, notes: canvas.notes.filter(n => n.id !== note.id) })
                        }}
                        css={css`
                          display: block;
                          width: 100%;
                          min-height: 4rem;
                          border: 0;
                          outline: none;
                          resize: none;
                          background: transparent;
                          font: inherit;
                          color: inherit;
                          line-height: inherit;
                          field-sizing: content;
                        `}
                      />
                    ) : (
                      <span css={css`cursor: ${tool === 'move' ? 'grab' : 'inherit'};`}>{note.text || 'Write something…'}</span>
                    )}
                    {isSelected && !editing ? (
                      <button
                        type="button"
                        onPointerDown={event => event.stopPropagation()}
                        onClick={() => setEditingNote(note.id)}
                        css={css`
                          position: absolute;
                          left: 50%;
                          bottom: -2.6rem;
                          transform: translateX(-50%);
                          font: 500 0.75rem Inter, sans-serif;
                          padding: 0.45rem 0.7rem;
                          border-radius: 999px;
                          border: 1px solid var(--accent-border);
                          background: var(--grey-1);
                          color: var(--accent-foreground);
                          white-space: nowrap;
                          cursor: pointer;
                        `}
                      >
                        ✏️ Edit text
                      </button>
                    ) : null}
                    {isSelected ? selectionChrome({ kind: 'note', id: note.id }) : null}
                  </div>
                )
              })}

              {canvas.stickers.map(raw => {
                const sticker = liveBox('sticker', raw)
                const isSelected = selected?.kind === 'sticker' && selected.id === sticker.id
                return (
                  <span
                    key={sticker.id}
                    style={{ left: sticker.x, top: sticker.y, zIndex: sticker.z, fontSize: sticker.size, transform: `translate(-50%, -50%) rotate(${sticker.r}deg)` }}
                    onPointerDown={event => startDrag(event, { kind: 'sticker', id: sticker.id })}
                    css={css`
                      position: absolute;
                      line-height: 1;
                      user-select: none;
                      touch-action: none;
                      cursor: ${tool === 'move' ? 'grab' : 'inherit'};
                      font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
                    `}
                  >
                    {sticker.emoji}
                    {isSelected ? selectionChrome({ kind: 'sticker', id: sticker.id }) : null}
                  </span>
                )
              })}

              {renderStrokes(true)}
            </div>
          </div>
          <div css={css`display: flex; justify-content: center; margin-top: 16px;`}>
            <ToolButton icon={<EditorIcon name="room" />} label="More room at the bottom" onClick={() => commit({ ...canvas, height: clamp(height + 400, CANVAS_MIN_HEIGHT, CANVAS_MAX_HEIGHT) })} disabled={height >= CANVAS_MAX_HEIGHT} />
          </div>
        </div>
      </div>
    </div>
  )
}
