/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { cueIndexAt, isTimed, paragraphs, shortClock } from '../../lib/podcast-transcript'
import { box, quiet } from './episode-player'
import { TextIcon } from './icons'

/**
 * The episode's transcript under the show notes. Closed, it's one line in
 * the style of the newsletter button; open, it reads like the post: plain
 * paragraphs, who's speaking, a time you can click to play from there.
 * While the episode plays, the line being said darkens and stays in view
 * (until the reader scrolls it themselves). Search finds every mention.
 */

function highlight(text, query) {
  if (!query) return text
  const lower = text.toLowerCase()
  const q = query.toLowerCase()
  const parts = []
  let from = 0
  let at = lower.indexOf(q)
  while (at !== -1) {
    if (at > from) parts.push(text.slice(from, at))
    parts.push(
      <mark key={at} css={css`background: var(--accent-bg-strong); color: var(--grey-5); border-bottom: 1px solid var(--grey-3);`}>
        {text.slice(at, at + q.length)}
      </mark>
    )
    from = at + q.length
    at = lower.indexOf(q, from)
  }
  if (from < text.length) parts.push(text.slice(from))
  return parts
}

const openButton = css`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  padding: 12px 16px;
  background: var(--grey-1);
  color: var(--grey-3);
  border: 1px solid var(--grey-2);
  border-radius: 6px;
  font-size: 14px;
  font-family: Inter, sans-serif;
  cursor: pointer;
  transition: all 0.2s ease;
  &:hover {
    color: var(--grey-4);
    border-color: var(--grey-4);
  }
`

export default function TranscriptView({ cues, player, language, downloadBase }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [matchIndex, setMatchIndex] = useState(0)
  const boxRef = useRef(null)
  const lastUserScroll = useRef(0)
  const timed = isTimed(cues)
  const paras = useMemo(() => paragraphs(cues), [cues])
  const current = timed && player.started ? cueIndexAt(cues, player.time + 0.15) : -1

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (q.length < 2) return []
    const out = []
    paras.forEach((p, i) => {
      if (p.text.toLowerCase().includes(q)) out.push(i)
    })
    return out
  }, [paras, query])

  // Keep the spoken line in view, unless the reader scrolled in the last 6 s
  useEffect(() => {
    if (!open || current < 0 || !player.playing) return
    if (Date.now() - lastUserScroll.current < 6000) return
    const scroller = boxRef.current
    const node = scroller?.querySelector(`[data-cue="${current}"]`)
    if (!scroller || !node) return
    const top = node.offsetTop - scroller.offsetTop
    if (top < scroller.scrollTop + 40 || top > scroller.scrollTop + scroller.clientHeight - 80) {
      scroller.scrollTo({ top: Math.max(0, top - scroller.clientHeight / 3), behavior: 'smooth' })
    }
  }, [current, open, player.playing])

  useEffect(() => {
    if (!matches.length) return
    const scroller = boxRef.current
    const node = scroller?.querySelector(`[data-para="${matches[matchIndex % matches.length]}"]`)
    if (scroller && node) scroller.scrollTo({ top: Math.max(0, node.offsetTop - scroller.offsetTop - 24), behavior: 'smooth' })
  }, [matchIndex, matches])

  if (!cues.length) return null
  const q = query.trim()

  if (!open) {
    return (
      <div css={css`margin: 0 0 2rem 0;`}>
        <button type="button" css={openButton} onClick={() => setOpen(true)} aria-expanded="false">
          <TextIcon size={16} />
          Read the transcript
        </button>
      </div>
    )
  }

  return (
    <section aria-label="Transcript" lang={language || undefined} css={[box, css`margin: 0 0 2rem 0;`]}>
      <div css={css`display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 10px 16px; border-bottom: 1px solid var(--grey-2);`}>
        <span css={css`color: var(--grey-4);`}>Transcript</span>
        <input
          type="search"
          value={query}
          onChange={event => {
            setQuery(event.target.value)
            setMatchIndex(0)
          }}
          onKeyDown={event => {
            if (event.key === 'Enter' && matches.length) setMatchIndex(i => (i + (event.shiftKey ? matches.length - 1 : 1)) % matches.length)
          }}
          placeholder="Search"
          aria-label="Search the transcript"
          css={css`
            flex: 1;
            min-width: 8rem;
            font: inherit;
            font-size: 13px;
            padding: 6px 10px;
            border-radius: 6px;
            border: 1px solid var(--grey-2);
            background: var(--grey-1);
            color: var(--grey-4);
            outline: none;
            &:focus {
              border-color: var(--grey-3);
            }
          `}
        />
        {q.length >= 2 ? (
          <button
            type="button"
            css={[quiet, css`font-size: 13px;`]}
            onClick={() => matches.length && setMatchIndex(i => (i + 1) % matches.length)}
            aria-live="polite"
            disabled={!matches.length}
          >
            {matches.length ? `${(matchIndex % matches.length) + 1} of ${matches.length}${matches.length > 1 ? ' ↓' : ''}` : 'No matches'}
          </button>
        ) : null}
        {downloadBase ? (
          <a href={`${downloadBase}.txt`} css={[quiet, css`font-size: 13px;`]} target="_blank" rel="noopener noreferrer">
            Text file
          </a>
        ) : null}
        <button type="button" css={[quiet, css`font-size: 13px;`]} onClick={() => setOpen(false)}>
          Close
        </button>
      </div>
      <div
        ref={boxRef}
        data-lenis-prevent
        onWheel={() => (lastUserScroll.current = Date.now())}
        onTouchMove={() => (lastUserScroll.current = Date.now())}
        css={css`max-height: 28rem; overflow-y: auto; padding: 8px 16px 16px; overscroll-behavior: contain;`}
      >
        {paras.map((para, pi) => (
          <div key={pi} data-para={pi} css={css`display: flex; gap: 14px; padding: 8px 0;`}>
            {para.start !== null ? (
              <button
                type="button"
                onClick={() => player.playFrom(para.start)}
                aria-label={`Play from ${shortClock(para.start)}`}
                css={[quiet, css`flex-shrink: 0; width: 3.1rem; align-self: flex-start; padding-top: 3px; font-size: 12px;`]}
              >
                {shortClock(para.start)}
              </button>
            ) : null}
            <div css={css`flex: 1; min-width: 0;`}>
              {para.speaker ? <p css={css`margin: 0 0 2px 0; font-size: 12px; color: var(--grey-3);`}>{para.speaker}</p> : null}
              <p css={css`margin: 0; font-size: 1rem; line-height: 1.7; color: var(--grey-4);`}>
                {para.cues.map((cueIndex, ci) => {
                  const cue = cues[cueIndex]
                  const active = cueIndex === current
                  return (
                    <span
                      key={cueIndex}
                      data-cue={cueIndex}
                      onClick={timed ? () => player.playFrom(cue.start) : undefined}
                      css={css`
                        cursor: ${timed ? 'pointer' : 'text'};
                        transition: color 0.2s ease, background 0.2s ease;
                        color: ${active ? 'var(--grey-5)' : 'inherit'};
                        background: ${active ? 'var(--accent-bg-strong)' : 'transparent'};
                        border-radius: 3px;
                        &:hover {
                          color: ${timed ? 'var(--grey-5)' : 'inherit'};
                        }
                      `}
                    >
                      {highlight(cue.text, q.length >= 2 ? q : '')}
                      {ci < para.cues.length - 1 ? ' ' : ''}
                    </span>
                  )
                })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
