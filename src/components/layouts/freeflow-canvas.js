/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useRef, useState } from 'react'

import { CANVAS_WIDTH, stackOrder, strokePath } from '../../lib/profile-layout'
import { HAND_STACK } from '../../lib/hand-font'
import ProfileTabs from './profile-tabs'

/**
 * Public rendering of a Free-flow canvas. Wide screens get the canvas exactly
 * as the writer arranged it. Under 1040px the writer's `phone` choice applies:
 *   'stack' → the parts and notes in reading order, one column (pure CSS, so
 *             nothing jumps after the page loads); drawings and stickers hide
 *   'fit'   → the whole canvas shrinks to the screen
 */

export const CANVAS_BREAKPOINT = 1040

export function canvasBackground(kind) {
  switch (kind) {
    case 'dots':
      return css`
        background-image: radial-gradient(var(--profile-dots) 1.1px, transparent 1.2px);
        background-size: 22px 22px;
      `
    case 'grid':
      return css`
        background-image: linear-gradient(var(--profile-dots) 1px, transparent 1px), linear-gradient(90deg, var(--profile-dots) 1px, transparent 1px);
        background-size: 32px 32px;
      `
    case 'paper':
      return css`
        background-image: linear-gradient(transparent 31px, var(--profile-dots) 32px);
        background-size: 100% 32px;
      `
    default:
      return null
  }
}

export const cardStyle = css`
  background: var(--profile-bg);
  border: 1px solid var(--profile-border);
  border-radius: 16px;
  padding: 22px 24px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04), 0 8px 24px rgba(0, 0, 0, 0.05);
  & > div > hr:first-of-type {
    display: none;
  }
  & > div > div:first-of-type[data-spacer] {
    display: none;
  }
`

export function noteStyle(note) {
  const sticky = note.kind === 'sticky'
  return css`
    font-family: ${note.kind === 'plain' ? 'Inter, sans-serif' : HAND_STACK};
    font-size: ${note.size}px;
    line-height: 1.25;
    color: ${sticky ? '#1f1f1f' : note.color};
    white-space: pre-wrap;
    word-break: break-word;
    ${sticky
      ? `background: ${note.color}; padding: 16px 16px 20px 16px; border-radius: 4px 4px 14px 4px;
         box-shadow: 0 1px 1px rgba(0,0,0,0.06), 0 10px 22px -8px rgba(0,0,0,0.25);`
      : ''}
  `
}

export function StrokeLayer({ strokes, height, front }) {
  const list = strokes.filter(s => Boolean(s.front) === front)
  if (!list.length) return null
  return (
    <svg
      className="ff-ink"
      width={CANVAS_WIDTH}
      height={height}
      viewBox={`0 0 ${CANVAS_WIDTH} ${height}`}
      aria-hidden="true"
      css={css`
        position: absolute;
        inset: 0;
        pointer-events: none;
        overflow: visible;
        z-index: ${front ? 6000 : 0};
      `}
    >
      {list.map(stroke => (
        <path key={stroke.id} d={strokePath(stroke.points)} fill="none" stroke={stroke.color} strokeWidth={stroke.size} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </svg>
  )
}

function useFitScale(enabled) {
  const ref = useRef(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    if (!enabled || !ref.current) return undefined
    const el = ref.current
    const update = () => {
      const available = el.clientWidth
      setScale(available < CANVAS_WIDTH ? available / CANVAS_WIDTH : 1)
    }
    update()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null
    observer?.observe(el)
    window.addEventListener('resize', update)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [enabled])
  return [ref, scale]
}

/**
 * `parts`: { intro: node, [section]: { label, node } } for every part that has
 * content. Items for parts without content are skipped.
 */
export default function FreeflowCanvas({ canvas, parts, footer }) {
  const fit = canvas.phone === 'fit'
  const [wrapRef, scale] = useFitScale(fit)

  const entries = []
  for (const item of canvas.items) {
    const group = canvas.groups.find(g => g.id === item.id)
    if (group) {
      const tabs = group.sections.filter(s => parts[s]).map(s => ({ id: s, label: parts[s].label, node: parts[s].node }))
      if (tabs.length) entries.push({ kind: 'group', item, tabs, y: item.y, x: item.x })
      continue
    }
    if (item.id === 'intro' ? !parts.intro : !parts[item.id]) continue
    entries.push({ kind: 'part', item, y: item.y, x: item.x })
  }
  for (const note of canvas.notes) entries.push({ kind: 'note', note, y: note.y, x: note.x })
  const order = new Map(stackOrder(entries).map((entry, index) => [entry, index]))

  return (
    <div
      ref={wrapRef}
      css={css`
        width: 100%;
        overflow: hidden;
        padding: 2.5rem 0 1rem 0;
        @media (max-width: ${CANVAS_BREAKPOINT - 1}px) {
          padding: ${fit ? '1.5rem 0' : '2.25rem 0 1.5rem 0'};
        }
      `}
    >
      <div
        style={fit && scale < 1 ? { height: canvas.height * scale } : undefined}
        css={css`
          position: relative;
          width: ${CANVAS_WIDTH}px;
          max-width: ${fit ? 'none' : '100%'};
          margin: 0 auto;
        `}
      >
        <div
          className="ff-canvas"
          style={fit && scale < 1 ? { transform: `scale(${scale})` } : undefined}
          css={[
            css`
              position: relative;
              width: ${CANVAS_WIDTH}px;
              height: ${canvas.height}px;
              border-radius: 24px;
              transform-origin: top left;
            `,
            canvasBackground(canvas.background),
            !fit &&
              css`
                @media (max-width: ${CANVAS_BREAKPOINT - 1}px) {
                  width: auto;
                  max-width: 550px;
                  height: auto !important;
                  margin: 0 auto;
                  padding: 0 0.75rem;
                  display: flex;
                  flex-direction: column;
                  gap: 16px;
                  background-image: none;
                  .ff-ink,
                  .ff-sticker {
                    display: none;
                  }
                  .ff-pos {
                    position: static !important;
                    width: auto !important;
                    transform: none !important;
                  }
                }
              `,
          ]}
        >
          <StrokeLayer strokes={canvas.strokes} height={canvas.height} front={false} />

          {entries.map(entry => {
            if (entry.kind === 'note') {
              const { note } = entry
              return (
                <div
                  key={note.id}
                  className="ff-pos"
                  style={{ left: note.x, top: note.y, width: note.w, zIndex: note.z, transform: note.r ? `rotate(${note.r}deg)` : undefined, order: order.get(entry) }}
                  css={[css`position: absolute;`, noteStyle(note)]}
                >
                  {note.text}
                </div>
              )
            }
            const { item } = entry
            return (
              <div
                key={item.id}
                className="ff-pos"
                style={{ left: item.x, top: item.y, width: item.w, zIndex: item.z, transform: item.r ? `rotate(${item.r}deg)` : undefined, order: order.get(entry) }}
                css={[css`position: absolute;`, cardStyle]}
              >
                {entry.kind === 'group' ? (
                  <ProfileTabs tabs={entry.tabs} idPrefix={`group-${item.id}`} hash={false} compact inCard />
                ) : item.id === 'intro' ? (
                  parts.intro
                ) : (
                  parts[item.id].node
                )}
              </div>
            )
          })}

          {canvas.stickers.map(sticker => (
            <span
              key={sticker.id}
              className="ff-sticker"
              aria-hidden="true"
              style={{ left: sticker.x, top: sticker.y, zIndex: sticker.z, fontSize: sticker.size, transform: `translate(-50%, -50%) rotate(${sticker.r}deg)` }}
              css={css`
                position: absolute;
                line-height: 1;
                pointer-events: none;
                user-select: none;
                font-family: 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif;
              `}
            >
              {sticker.emoji}
            </span>
          ))}

          <StrokeLayer strokes={canvas.strokes} height={canvas.height} front />
        </div>
      </div>
      {footer ? <div css={css`max-width: 550px; margin: 0 auto; padding: 0 2.25rem;`}>{footer}</div> : null}
    </div>
  )
}
