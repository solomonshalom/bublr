/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { LISTEN_LINKS, episodeLabel, formatDuration, podcastAppLinks } from '../../lib/podcast'
import { SPEEDS } from './use-episode-audio'
import { BackIcon, CloseIcon, ForwardIcon, PauseIcon, PlayIcon } from './icons'

/**
 * The player on an episode's page, drawn with the post page's own parts:
 * the bordered box of the newsletter button, grey text that darkens on
 * hover, the byline's slashes and dotted links. Play, ±15/30 s, a thin
 * scrubber with chapter ticks, speed (0.8× to 3×, remembered per show), a
 * sleep timer, a link to the current moment (?t=), chapters, and every way
 * to follow the show. While it plays and the box is scrolled away, the same
 * box sits at the bottom of the screen.
 *
 * Shortcuts while the player has focus: space/k play, j/← back 15 s,
 * l/→ forward 30 s, , and . slower/faster.
 */

// The newsletter button's box (SubscribeOrSign)
export const box = css`
  font-family: 'Inter', sans-serif;
  font-size: 14px;
  color: var(--grey-3);
  background: var(--grey-1);
  border: 1px solid var(--grey-2);
  border-radius: 6px;
`

// Grey text that darkens on hover, like the post footer
export const quiet = css`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: var(--grey-3);
  cursor: pointer;
  text-decoration: none;
  transition: color 0.2s ease;
  font-variant-numeric: tabular-nums;
  &:hover {
    color: var(--grey-4);
  }
  &:focus-visible {
    outline: 2px solid var(--accent-border);
    outline-offset: 2px;
    border-radius: 3px;
  }
`

// The byline's link: inherit the colour, dotted underline
export const dotted = css`
  color: inherit;
  text-decoration: none;
  border-bottom: 1px dotted var(--grey-2);
  transition: border-color 0.2s ease, color 0.2s ease;
  &:hover {
    color: var(--grey-4);
    border-bottom-color: var(--grey-3);
  }
`

const spin = keyframes`
  to { transform: rotate(360deg); }
`

function PlayButton({ playing, loading, onClick, label, size = 36 }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label || (playing ? 'Pause' : 'Play')}
      css={css`
        position: relative;
        flex-shrink: 0;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: ${size}px;
        height: ${size}px;
        border-radius: 50%;
        border: 1px solid var(--grey-2);
        background: var(--grey-1);
        color: var(--grey-4);
        cursor: pointer;
        transition: border-color 0.2s ease, color 0.2s ease;
        &:hover {
          color: var(--grey-5);
          border-color: var(--grey-4);
        }
        &:focus-visible {
          outline: 2px solid var(--accent-border);
          outline-offset: 2px;
        }
        svg {
          margin-left: ${playing ? '0' : '2px'};
        }
      `}
    >
      {playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
      {loading && playing ? (
        <span
          aria-hidden="true"
          css={css`
            position: absolute;
            inset: -1px;
            border-radius: 50%;
            border: 1px solid transparent;
            border-top-color: var(--grey-4);
            animation: ${spin} 0.9s linear infinite;
            @media (prefers-reduced-motion: reduce) {
              animation: none;
            }
          `}
        />
      ) : null}
    </button>
  )
}

/** A thin line: grey track, darker played part, a dot you can drag, chapter ticks. */
export function Scrubber({ time, duration, buffered = 0, chapters = [], onSeek, label }) {
  const max = Math.max(1, duration || 0)
  const pct = Math.min(100, (time / max) * 100)
  const buf = Math.min(100, (buffered / max) * 100)
  return (
    <div css={css`position: relative; height: 16px; display: flex; align-items: center;`}>
      <div
        aria-hidden="true"
        css={css`
          position: absolute;
          left: 0;
          right: 0;
          height: 2px;
          border-radius: 2px;
          background: linear-gradient(to right, var(--grey-4) ${pct}%, var(--grey-3) ${pct}%, var(--grey-3) ${Math.max(pct, buf)}%, var(--grey-2) ${Math.max(pct, buf)}%);
          opacity: 0.85;
        `}
      />
      {duration
        ? chapters
            .filter(c => c.start > 0 && c.start < duration)
            .map(c => (
              <span
                key={c.start}
                aria-hidden="true"
                css={css`
                  position: absolute;
                  left: calc(${(c.start / max) * 100}% - 1px);
                  width: 2px;
                  height: 6px;
                  background: var(--grey-1);
                  pointer-events: none;
                `}
              />
            ))
        : null}
      <input
        type="range"
        min={0}
        max={Math.round(max)}
        step={1}
        value={Math.round(Math.min(time, max))}
        onChange={event => onSeek(Number(event.target.value))}
        aria-label={label}
        aria-valuetext={`${formatDuration(time)} of ${formatDuration(duration)}`}
        css={css`
          position: relative;
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 100%;
          margin: 0;
          background: transparent;
          cursor: pointer;
          &::-webkit-slider-runnable-track {
            height: 2px;
            background: transparent;
          }
          &::-moz-range-track {
            height: 2px;
            background: transparent;
          }
          &::-webkit-slider-thumb {
            -webkit-appearance: none;
            width: 10px;
            height: 10px;
            margin-top: -4px;
            border-radius: 50%;
            background: var(--grey-4);
            border: 0;
            transition: transform 0.15s ease;
          }
          &::-moz-range-thumb {
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: var(--grey-4);
            border: 0;
          }
          &:hover::-webkit-slider-thumb {
            transform: scale(1.3);
          }
          &:focus-visible {
            outline: none;
          }
          &:focus-visible::-webkit-slider-thumb {
            box-shadow: 0 0 0 3px var(--accent-soft);
          }
        `}
      />
    </div>
  )
}

const SLEEP_STEPS = ['off', '15', '30', '60', 'end']

function sleepLabel(sleep, now) {
  if (sleep.mode === 'off') return 'Sleep timer'
  if (sleep.mode === 'end') return 'Stops at the end'
  const left = Math.max(0, Math.ceil((sleep.until - now) / 60000))
  return `Stops in ${left} min`
}

function useNow(active) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return undefined
    const timer = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(timer)
  }, [active])
  return now
}

/**
 * "Listen on Apple Podcasts / Spotify / other apps / RSS", in the byline's
 * style. "other apps" opens one-tap links for the rest.
 */
export function ListenLine({ links = {}, feedUrl }) {
  const [copied, setCopied] = useState(false)
  const [more, setMore] = useState(false)
  const listed = LISTEN_LINKS.filter(({ key }) => links[key])
  if (!feedUrl && !listed.length) return null
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch (_) {
      window.open(feedUrl, '_blank', 'noopener')
    }
  }
  const sep = <span aria-hidden="true"> / </span>
  return (
    <div css={css`font-family: 'Inter', sans-serif; font-size: 0.85rem; color: var(--grey-3); line-height: 1.7;`}>
      <p css={css`margin: 0;`}>
        Listen on{' '}
        {listed.map(({ key, label }, i) => (
          <span key={key}>
            {i > 0 ? sep : null}
            <a href={links[key]} target="_blank" rel="noopener noreferrer" css={dotted}>
              {label}
            </a>
          </span>
        ))}
        {feedUrl ? (
          <>
            {listed.length ? sep : null}
            <button type="button" css={[quiet, dotted]} onClick={() => setMore(v => !v)} aria-expanded={more}>
              {listed.length ? 'other apps' : 'your podcast app'}
            </button>
            {sep}
            <button type="button" css={[quiet, dotted]} onClick={copy} aria-live="polite">
              {copied ? 'feed link copied' : 'RSS'}
            </button>
          </>
        ) : null}
      </p>
      {more && feedUrl ? (
        <p css={css`margin: 0.35rem 0 0 0;`}>
          Add it to{' '}
          {podcastAppLinks(feedUrl).map((app, i) => (
            <span key={app.key}>
              {i > 0 ? sep : null}
              <a href={app.href} css={dotted}>
                {app.label}
              </a>
            </span>
          ))}
          <span css={css`display: block; font-size: 0.8rem;`}>Opens the app if it’s on this device. Any other app: copy the RSS link and add it by URL.</span>
        </p>
      ) : null}
    </div>
  )
}

/**
 * `episode`: { id, title, src, downloadUrl, duration, image, chapters, kind,
 * videoUrl, season, number, episodeType }. `show`: { title, cover, links,
 * feedUrl }. `pageUrl` is the episode page, for sharing a moment.
 * `player` is useEpisodeAudio()'s state; the caller renders the <audio>.
 */
export default function EpisodePlayer({ episode, show, pageUrl, player, startAt = 0 }) {
  const chapters = useMemo(() => episode.chapters || [], [episode.chapters])
  const { playing, loading, time, duration, buffered, rate, setRate, sleep, setSleep, toggle, seek, skip, playFrom, error, started, resumeAt } = player
  const [watch, setWatch] = useState(false)
  const [shared, setShared] = useState(false)
  const [showMini, setShowMini] = useState(false)
  const [miniClosed, setMiniClosed] = useState(false)
  const [chaptersOpen, setChaptersOpen] = useState(false)
  const boxRef = useRef(null)
  const now = useNow(sleep.mode !== 'off' && sleep.mode !== 'end')

  const currentChapter = useMemo(() => {
    let index = -1
    chapters.forEach((c, i) => {
      if (c.start <= time + 0.25) index = i
    })
    return index
  }, [chapters, time])

  useEffect(() => {
    const node = boxRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(([entry]) => setShowMini(!entry.isIntersecting), { threshold: 0 })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (playing) setMiniClosed(false)
  }, [playing])

  // Leave room at the bottom of the page for the floating player
  const miniVisible = showMini && started && !miniClosed
  useEffect(() => {
    if (!miniVisible) return undefined
    const previous = document.body.style.paddingBottom
    document.body.style.paddingBottom = '96px'
    return () => {
      document.body.style.paddingBottom = previous
    }
  }, [miniVisible])

  const nextSpeed = () => setRate(SPEEDS[(SPEEDS.indexOf(rate) + 1) % SPEEDS.length])
  const nextSleep = () => setSleep(SLEEP_STEPS[(SLEEP_STEPS.indexOf(sleep.mode) + 1) % SLEEP_STEPS.length])

  const onKeyDown = event => {
    if (event.target.closest('input, textarea, [contenteditable="true"]')) return
    const key = event.key
    if (key === ' ' || key === 'k') {
      event.preventDefault()
      toggle()
    } else if (key === 'j' || key === 'ArrowLeft') {
      event.preventDefault()
      skip(-15)
    } else if (key === 'l' || key === 'ArrowRight') {
      event.preventDefault()
      skip(30)
    } else if (key === ',' || key === '.') {
      const i = SPEEDS.indexOf(rate)
      setRate(SPEEDS[Math.max(0, Math.min(SPEEDS.length - 1, i + (key === '.' ? 1 : -1)))])
    }
  }

  const share = async () => {
    const url = `${pageUrl}${pageUrl.includes('?') ? '&' : '?'}t=${Math.floor(time)}`
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
        await navigator.share({ title: episode.title, url })
      } else {
        await navigator.clipboard.writeText(url)
        setShared(true)
        setTimeout(() => setShared(false), 2000)
      }
    } catch (_) {
      // dismissed
    }
  }

  const label = episodeLabel(episode)
  const remaining = Math.max(0, (duration || 0) - time)
  const isVideo = episode.kind === 'video' && episode.videoUrl
  const showTime = started || resumeAt > 0

  return (
    <>
      <section ref={boxRef} css={[box, css`margin: 0 0 1rem 0; outline: none;`]} tabIndex={-1} onKeyDown={onKeyDown} aria-label="Episode player">
        {isVideo && watch ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video src={episode.videoUrl} controls playsInline poster={episode.image || show.cover || undefined} css={css`width: 100%; display: block; border-radius: 5px 5px 0 0; background: #000;`} />
        ) : null}
        <div css={css`padding: 12px 16px;`}>
          <div css={css`display: flex; align-items: center; gap: 12px;`}>
            <PlayButton
              playing={playing}
              loading={loading}
              onClick={toggle}
              label={playing ? 'Pause' : resumeAt && !started ? `Play from ${formatDuration(resumeAt)}` : 'Play episode'}
            />
            <div css={css`flex: 1; min-width: 0;`}>
              <p css={css`margin: 0; color: var(--grey-4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>
                {[show.title, label].filter(Boolean).join(' · ') || 'Listen'}
              </p>
              <p css={css`margin: 0; font-size: 13px; font-variant-numeric: tabular-nums;`}>
                {showTime ? `${formatDuration(time)} / ${formatDuration(duration)}` : duration ? `${Math.max(1, Math.round(duration / 60))} min` : ''}
                {!started && resumeAt > 0 ? (startAt > 0 ? ' · from the shared moment' : ' · picks up where you left off') : started && duration ? ` · ${formatDuration(remaining)} left` : ''}
              </p>
            </div>
            <button type="button" css={quiet} onClick={() => skip(-15)} aria-label="Back 15 seconds">
              <BackIcon size={20} />
            </button>
            <button type="button" css={quiet} onClick={() => skip(30)} aria-label="Forward 30 seconds">
              <ForwardIcon size={20} />
            </button>
          </div>

          <div css={css`margin-top: 10px;`}>
            <Scrubber time={time} duration={duration} buffered={buffered} chapters={chapters} onSeek={seek} label={`Position in ${episode.title}`} />
          </div>

          <div css={css`margin-top: 6px; display: flex; flex-wrap: wrap; gap: 4px 16px; font-size: 13px;`}>
            <button type="button" css={quiet} onClick={nextSpeed} aria-label={`Speed ${rate}×. Change speed`} title="Speed (, and . on the keyboard)">
              {rate}×
            </button>
            <button type="button" css={quiet} onClick={nextSleep} aria-label={`${sleepLabel(sleep, now)}. Change sleep timer`}>
              {sleepLabel(sleep, now)}
            </button>
            <button type="button" css={quiet} onClick={share} aria-live="polite" title="Copy a link that starts here">
              {shared ? 'Link copied' : `Share from ${formatDuration(time)}`}
            </button>
            {episode.downloadUrl ? (
              <a href={episode.downloadUrl} css={quiet} download>
                Download
              </a>
            ) : null}
            {isVideo ? (
              <button type="button" css={quiet} onClick={() => setWatch(v => !v)} aria-pressed={watch}>
                {watch ? 'Hide video' : 'Watch video'}
              </button>
            ) : null}
            {chapters.length ? (
              <button type="button" css={[quiet, css`margin-left: auto;`]} onClick={() => setChaptersOpen(v => !v)} aria-expanded={chaptersOpen}>
                {currentChapter >= 0 && started ? chapters[currentChapter].title : `${chapters.length} chapters`} {chaptersOpen ? '−' : '+'}
              </button>
            ) : null}
          </div>

          {error ? (
            <p role="alert" css={css`margin: 8px 0 0 0; font-size: 13px; color: #dc2626;`}>
              {error}
            </p>
          ) : null}
        </div>

        {chapters.length && chaptersOpen ? (
          <ol css={css`list-style: none; margin: 0; padding: 6px 16px 10px; border-top: 1px solid var(--grey-2);`}>
            {chapters.map((chapter, index) => {
              const isCurrent = index === currentChapter && started
              return (
                <li key={chapter.start}>
                  <button
                    type="button"
                    onClick={() => playFrom(chapter.start)}
                    aria-current={isCurrent ? 'true' : undefined}
                    css={[
                      quiet,
                      css`
                        width: 100%;
                        gap: 12px;
                        padding: 5px 0;
                        text-align: left;
                        color: ${isCurrent ? 'var(--grey-5)' : 'var(--grey-3)'};
                      `,
                    ]}
                  >
                    <span css={css`min-width: 3.25rem;`}>{formatDuration(chapter.start)}</span>
                    <span css={css`flex: 1; color: ${isCurrent ? 'var(--grey-5)' : 'var(--grey-4)'}; font-weight: ${isCurrent ? 500 : 400};`}>{chapter.title}</span>
                  </button>
                </li>
              )
            })}
          </ol>
        ) : null}
      </section>

      <div css={css`margin: 0 0 2rem 0;`}>
        <ListenLine links={show.links} feedUrl={show.feedUrl} />
      </div>

      {miniVisible && typeof document !== 'undefined'
        ? createPortal(
            <MiniPlayer
              title={episode.title}
              playing={playing}
              loading={loading}
              time={time}
              duration={duration}
              onToggle={toggle}
              onSeek={seek}
              onSkip={skip}
              onClose={() => {
                player.pause()
                setMiniClosed(true)
              }}
              onJump={() => boxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
            />,
            document.body
          )
        : null}
    </>
  )
}

function MiniPlayer({ title, playing, loading, time, duration, onToggle, onSeek, onSkip, onClose, onJump }) {
  return (
    <div
      role="region"
      aria-label="Now playing"
      css={[
        box,
        css`
          position: fixed;
          left: 50%;
          bottom: max(16px, env(safe-area-inset-bottom));
          transform: translateX(-50%);
          z-index: 60;
          width: min(640px, calc(100vw - 32px));
          padding: 10px 14px 6px;
          box-shadow: var(--chord-shadow-md);
        `,
      ]}
    >
      <div css={css`display: flex; align-items: center; gap: 10px;`}>
        <PlayButton size={30} playing={playing} loading={loading} onClick={onToggle} />
        <button type="button" onClick={onJump} css={[quiet, css`flex: 1; min-width: 0; display: block; text-align: left;`]} aria-label={`${title}: back to the player`}>
          <span css={css`display: block; color: var(--grey-4); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{title}</span>
          <span css={css`display: block; font-size: 12px;`}>
            {formatDuration(time)} / {formatDuration(duration)}
          </span>
        </button>
        <button type="button" css={quiet} onClick={() => onSkip(-15)} aria-label="Back 15 seconds">
          <BackIcon size={18} />
        </button>
        <button type="button" css={quiet} onClick={() => onSkip(30)} aria-label="Forward 30 seconds">
          <ForwardIcon size={18} />
        </button>
        <button type="button" css={quiet} onClick={onClose} aria-label="Stop and close">
          <CloseIcon />
        </button>
      </div>
      <Scrubber time={time} duration={duration} onSeek={onSeek} label="Position" />
    </div>
  )
}
