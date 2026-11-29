/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { LISTEN_LINKS, episodeLabel, formatDuration, humanDuration, liveEpisodes, normalizePodcast, podcastAppLinks } from '../../lib/podcast'
import { BackIcon, ForwardIcon, PauseIcon, PlayIcon } from '../podcast/icons'
import CdPlayer from './cd-player'
import { savePosition, savedPosition } from '../podcast/use-episode-audio'
import HoverSlideList from './hover-slide-list'
import { EASE, blockTokens, panelIn } from './tokens'

/**
 * Podcast block, drawn like the Music block: a row per episode with its
 * square art (the show's cover unless the episode has its own), the title
 * and two quiet lines; click a row to play it, the art tilts on hover and
 * the sliding highlight follows. One small player appears under the list
 * while something plays. Each episode's page (show notes, chapters,
 * transcript) is one click away, and visitors pick up where they left off
 * (saved on their device, shared with the episode pages).
 */

const INITIAL_VISIBLE = 8
const SPEEDS = [1, 1.2, 1.5, 2, 0.8]
const SITE = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'

const PLACEHOLDER =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" fill="#ececec"/><circle cx="32" cy="27" r="9" fill="none" stroke="#9a9a9a" stroke-width="3"/><path d="M32 36v10M24 46h16" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round"/><path d="M18 27a14 14 0 0 1 28 0" fill="none" stroke="#9a9a9a" stroke-width="3" stroke-linecap="round"/></svg>'
  )

function formatDate(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  const sameYear = d.getFullYear() === new Date().getFullYear()
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) })
}

const equalizer = keyframes`
  0%, 100% { transform: scaleY(0.35); }
  50% { transform: scaleY(1); }
`

function Bars({ playing }) {
  return (
    <span
      aria-hidden="true"
      css={css`
        display: inline-flex;
        gap: 2px;
        align-items: flex-end;
        height: 10px;
        margin-left: 8px;
        span {
          width: 2px;
          height: 10px;
          border-radius: 1px;
          background: currentColor;
          transform-origin: bottom;
          animation: ${equalizer} 0.9s ${EASE} infinite;
          animation-play-state: ${playing ? 'running' : 'paused'};
        }
        span:nth-of-type(2) {
          animation-delay: -0.3s;
        }
        span:nth-of-type(3) {
          animation-delay: -0.6s;
        }
        @media (prefers-reduced-motion: reduce) {
          span {
            animation: none;
          }
        }
      `}
    >
      <span />
      <span />
      <span />
    </span>
  )
}

// The Music block's row
const rowStyle = css`
  display: flex;
  gap: 16px;
  align-items: center;
  padding: 14px 16px;
  border-radius: 10px;
  margin: 0 -16px;
  width: calc(100% + 32px);
  text-align: left;
  border: 0;
  background: none;
  font: inherit;
  color: inherit;
  touch-action: manipulation;
  cursor: pointer;
`

const textCol = css`
  display: flex;
  flex-direction: column;
  min-width: 0;
  flex: 1;
  line-height: 1.4;
  h3 {
    display: flex;
    align-items: center;
    font-size: 14px;
    font-weight: 500;
    margin: 0;
    color: inherit;
    min-width: 0;
  }
  h3 > span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  p {
    font-size: 13px;
    color: var(--blk-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    margin: 0;
  }
`

function Art({ src }) {
  return (
    <img
      src={src || PLACEHOLDER}
      alt=""
      loading="lazy"
      width={96}
      height={96}
      onError={event => {
        if (event.currentTarget.src !== PLACEHOLDER) event.currentTarget.src = PLACEHOLDER
      }}
      css={css`
        width: 48px;
        height: 48px;
        flex-shrink: 0;
        object-fit: cover;
        pointer-events: none;
        transition: transform 0.3s ${EASE};
        .hover-slide-item:hover & {
          transform: scale(0.9) rotate(3deg);
        }
        @media (prefers-reduced-motion: reduce) {
          transition: none;
        }
      `}
    />
  )
}

// Muted text that darkens on hover (the profile footer's links)
const quiet = css`
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: var(--blk-muted);
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: var(--blk-border);
  text-underline-offset: 3px;
  font-variant-numeric: tabular-nums;
  transition: color 0.2s ease;
  &:hover {
    color: var(--blk-fg);
  }
  &:focus-visible {
    outline: 2px solid var(--blk-ring);
    outline-offset: 2px;
    border-radius: 3px;
  }
`

const iconBtn = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: 0;
  background: transparent;
  color: var(--blk-fg);
  cursor: pointer;
  transition: background 0.2s ${EASE}, transform 0.12s ${EASE};
  &:hover {
    background: var(--blk-secondary);
  }
  &:active {
    transform: scale(0.94);
  }
`

function Scrubber({ value, max, onSeek, label }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0
  return (
    <input
      type="range"
      min={0}
      max={Math.max(1, Math.round(max))}
      step={1}
      value={Math.round(value)}
      onChange={event => onSeek(Number(event.target.value))}
      aria-label={label}
      aria-valuetext={`${formatDuration(value)} of ${formatDuration(max)}`}
      css={css`
        -webkit-appearance: none;
        appearance: none;
        width: 100%;
        height: 16px;
        background: transparent;
        cursor: pointer;
        margin: 0;
        &::-webkit-slider-runnable-track {
          height: 2px;
          border-radius: 2px;
          background: linear-gradient(to right, var(--blk-fg) ${pct}%, var(--blk-secondary-strong) ${pct}%);
        }
        &::-moz-range-track {
          height: 2px;
          background: var(--blk-secondary-strong);
        }
        &::-moz-range-progress {
          height: 2px;
          background: var(--blk-fg);
        }
        &::-webkit-slider-thumb {
          -webkit-appearance: none;
          width: 10px;
          height: 10px;
          margin-top: -4px;
          border-radius: 50%;
          background: var(--blk-fg);
          border: 0;
        }
        &::-moz-range-thumb {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          background: var(--blk-fg);
          border: 0;
        }
        &:focus-visible {
          outline: 2px solid var(--blk-ring);
          outline-offset: 2px;
          border-radius: 4px;
        }
      `}
    />
  )
}

export default function PodcastBlock({ podcast: rawPodcast, username, displayName, onCustomDomain = false }) {
  const podcast = useMemo(() => normalizePodcast(rawPodcast), [rawPodcast])
  const [now] = useState(() => Date.now())
  const allEpisodes = useMemo(() => liveEpisodes(podcast, now), [podcast, now])
  const [oldestFirst, setOldestFirst] = useState(podcast.type === 'serial')
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const [currentId, setCurrentId] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [speedIndex, setSpeedIndex] = useState(0)
  const [copied, setCopied] = useState(false)
  const [moreApps, setMoreApps] = useState(false)
  const [errorId, setErrorId] = useState(null)
  const audioRef = useRef(null)
  const lastSaved = useRef(0)

  const episodes = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? allEpisodes.filter(e => `${e.title} ${e.description}`.toLowerCase().includes(q)) : allEpisodes
    return oldestFirst ? [...list].reverse() : list
  }, [allEpisodes, oldestFirst, query])

  const current = allEpisodes.find(e => e.id === currentId) || null
  const visible = showAll || query ? episodes : episodes.slice(0, INITIAL_VISIBLE)
  const title = podcast.title || `${displayName || username}'s podcast`
  // Podcast apps should always get the same address, custom domain or not
  const feedUrl = `${SITE}/${username}/podcast.xml`
  const episodeHref = episode => (episode.slug ? (onCustomDomain ? `/${episode.slug}` : `/${username}/${episode.slug}`) : null)

  const play = useCallback(
    episode => {
      const audio = audioRef.current
      if (!audio) return
      setErrorId(null)
      if (currentId === episode.id) {
        if (audio.paused) audio.play().catch(() => setErrorId(episode.id))
        else audio.pause()
        return
      }
      if (current && audio.currentTime) savePosition(current.id, audio.currentTime, audio.duration)
      setCurrentId(episode.id)
      setTime(0)
      setDuration(episode.duration || 0)
      audio.src = episode.audio
      const resume = savedPosition(episode.id)
      if (resume && (!episode.duration || resume < episode.duration - 10)) {
        const seek = () => {
          audio.currentTime = resume
          audio.removeEventListener('loadedmetadata', seek)
        }
        audio.addEventListener('loadedmetadata', seek)
      }
      audio.playbackRate = SPEEDS[speedIndex]
      audio.play().catch(() => setErrorId(episode.id))
    },
    [currentId, current, speedIndex]
  )

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return undefined
    const onTime = () => {
      setTime(audio.currentTime)
      if (currentId && Math.abs(audio.currentTime - lastSaved.current) > 5) {
        lastSaved.current = audio.currentTime
        savePosition(currentId, audio.currentTime, audio.duration)
      }
    }
    const onMeta = () => setDuration(audio.duration && Number.isFinite(audio.duration) ? audio.duration : duration)
    const onPlay = () => setPlaying(true)
    const onPause = () => {
      setPlaying(false)
      if (currentId) savePosition(currentId, audio.currentTime, audio.duration)
    }
    const onEnded = () => {
      setPlaying(false)
      if (currentId) savePosition(currentId, 0)
    }
    const onError = () => {
      setPlaying(false)
      if (currentId) setErrorId(currentId)
    }
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onError)
    return () => {
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onError)
    }
  }, [currentId, duration])

  // Lock-screen and headphone controls
  useEffect(() => {
    if (!current || typeof navigator === 'undefined' || !('mediaSession' in navigator)) return
    try {
      // eslint-disable-next-line no-undef
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: podcast.author || displayName || username,
        album: title,
        artwork: current.image || podcast.cover ? [{ src: current.image || podcast.cover, sizes: '512x512' }] : [],
      })
      const audio = audioRef.current
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        audio.currentTime = Math.max(0, audio.currentTime - 15)
      })
      navigator.mediaSession.setActionHandler('seekforward', () => {
        audio.currentTime = audio.currentTime + 30
      })
    } catch (_) {
      // older browsers
    }
  }, [current, podcast.author, podcast.cover, displayName, username, title])

  const seek = seconds => {
    const audio = audioRef.current
    if (!audio) return
    audio.currentTime = Math.max(0, Math.min(seconds, duration || seconds))
    setTime(audio.currentTime)
  }

  const cycleSpeed = () => {
    const next = (speedIndex + 1) % SPEEDS.length
    setSpeedIndex(next)
    if (audioRef.current) audioRef.current.playbackRate = SPEEDS[next]
  }

  const copyFeed = async () => {
    try {
      await navigator.clipboard.writeText(feedUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch (_) {
      window.open(feedUrl, '_blank', 'noopener')
    }
  }

  if (!allEpisodes.length) return null

  const listed = LISTEN_LINKS.filter(({ key }) => podcast.links[key])
  const cd = podcast.disc.style === 'cd'
  const sep = <span aria-hidden="true"> · </span>

  return (
    <div css={[blockTokens, css`color: var(--blk-fg); margin-top: 8px;`]}>
      {/* The show, in two quiet lines */}
      <p css={css`margin: 0; font-size: 13px; color: var(--blk-muted); line-height: 1.55;`}>
        <span css={css`color: var(--blk-fg); font-weight: 500;`}>{title}</span>
        {sep}
        {allEpisodes.length} {allEpisodes.length === 1 ? 'episode' : 'episodes'}
        {allEpisodes.length > 1 ? (
          <>
            {sep}
            <button type="button" css={quiet} onClick={() => setOldestFirst(v => !v)} aria-pressed={oldestFirst}>
              {oldestFirst ? 'Oldest first' : 'Newest first'}
            </button>
          </>
        ) : null}
      </p>
      {podcast.description ? (
        <p css={css`font-size: 13px; color: var(--blk-muted); margin: 4px 0 0 0; line-height: 1.55; white-space: pre-line;`}>{podcast.description}</p>
      ) : null}

      {!cd && allEpisodes.length > INITIAL_VISIBLE ? (
        <input
          type="search"
          value={query}
          onChange={event => setQuery(event.target.value)}
          placeholder="Search episodes"
          aria-label="Search episodes"
          css={css`
            margin-top: 12px;
            width: 100%;
            font: inherit;
            font-size: 13px;
            padding: 8px 12px;
            border-radius: 8px;
            border: 1px solid var(--blk-border);
            background: transparent;
            color: var(--blk-fg);
            &:focus {
              outline: 2px solid var(--blk-ring);
              outline-offset: 1px;
            }
          `}
        />
      ) : null}

      {cd ? (
        <CdPlayer
          disc={podcast.disc}
          resume
          getSrc={episode => episode.src}
          tracks={episodes.map(episode => ({
            id: episode.id,
            title: episode.title,
            subtitle: [formatDate(episode.publishedAt), humanDuration(episode.duration), episodeLabel(episode)].filter(Boolean).join(' · '),
            art: episode.image || podcast.cover,
            duration: episode.duration,
            src: episode.audio,
            href: episodeHref(episode),
            hrefLabel: episode.hasTranscript ? 'Show notes and transcript' : 'Show notes',
          }))}
        />
      ) : null}

      <HoverSlideList css={css`margin-top: 6px; display: ${cd ? 'none' : 'flex'}; flex-direction: column;`}>
        {visible.map(episode => {
          const isCurrent = episode.id === currentId
          const href = episodeHref(episode)
          const label = episodeLabel(episode)
          return (
            <div key={episode.id} css={css`position: relative;`}>
              <button
                type="button"
                onClick={() => play(episode)}
                className={`hover-slide-item${isCurrent ? ' hover-slide-item--pinned' : ''}`}
                css={rowStyle}
                aria-label={isCurrent && playing ? `Pause ${episode.title}` : `Play ${episode.title}`}
              >
                <Art src={episode.image || podcast.cover} />
                <span css={[textCol, href ? css`padding-right: 22px;` : null]}>
                  <h3 className="hover-slide-title">
                    <span>{episode.title}</span>
                    {isCurrent ? <Bars playing={playing} /> : null}
                  </h3>
                  <p className="hover-slide-muted">{[formatDate(episode.publishedAt), humanDuration(episode.duration), label].filter(Boolean).join(' · ')}</p>
                  <p className="hover-slide-muted">
                    {errorId === episode.id ? (
                      <span css={css`color: var(--blk-danger);`}>Couldn’t play this one</span>
                    ) : isCurrent ? (
                      `${playing ? 'Playing' : 'Paused'} · ${formatDuration(time)} / ${formatDuration(duration || episode.duration)}`
                    ) : (
                      episode.description || ' '
                    )}
                  </p>
                </span>
              </button>
              {href ? (
                <a
                  href={href}
                  aria-label={`${episode.title}: show notes${episode.hasTranscript ? ' and transcript' : ''}`}
                  title={episode.hasTranscript ? 'Show notes and transcript' : 'Show notes'}
                  css={css`
                    position: absolute;
                    right: 0;
                    top: 50%;
                    transform: translateY(-50%);
                    z-index: 1;
                    font-size: 13px;
                    color: var(--blk-muted);
                    text-decoration: none;
                    padding: 6px 0 6px 10px;
                    transition: color 0.2s ease;
                    &:hover {
                      color: var(--blk-fg);
                    }
                  `}
                >
                  ↗
                </a>
              ) : null}
            </div>
          )
        })}
      </HoverSlideList>

      {!cd && query && !episodes.length ? <p css={css`font-size: 13px; color: var(--blk-muted); margin: 8px 0 0 0;`}>No episodes match “{query}”.</p> : null}

      {!cd && !query && episodes.length > INITIAL_VISIBLE ? (
        <button type="button" onClick={() => setShowAll(v => !v)} css={[quiet, css`font-size: 13px; margin-top: 6px;`]}>
          {showAll ? 'Show fewer' : `Show all ${episodes.length} episodes`}
        </button>
      ) : null}

      {/* While something plays: one small player */}
      {!cd && current ? (
        <div
          css={css`
            margin-top: 12px;
            padding: 10px 12px 6px;
            border-radius: 10px;
            border: 1px solid var(--blk-border);
            animation: ${panelIn} 0.35s ${EASE} both;
            @media (prefers-reduced-motion: reduce) {
              animation: none;
            }
          `}
        >
          <div css={css`display: flex; align-items: center; gap: 6px;`}>
            <button type="button" css={iconBtn} onClick={() => play(current)} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
            </button>
            <p css={css`flex: 1; min-width: 0; margin: 0; font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{current.title}</p>
            <button type="button" css={iconBtn} onClick={() => seek(time - 15)} aria-label="Back 15 seconds">
              <BackIcon size={18} />
            </button>
            <button type="button" css={iconBtn} onClick={() => seek(time + 30)} aria-label="Forward 30 seconds">
              <ForwardIcon size={18} />
            </button>
            <button type="button" css={[quiet, css`font-size: 13px; text-decoration: none; min-width: 34px; text-align: right;`]} onClick={cycleSpeed} aria-label={`Playback speed ${SPEEDS[speedIndex]}×`}>
              {SPEEDS[speedIndex]}×
            </button>
          </div>
          <Scrubber value={time} max={duration || current.duration || 0} onSeek={seek} label={`Position in ${current.title}`} />
        </div>
      ) : null}

      {/* Where else to follow it */}
      <p css={css`margin: 12px 0 0 0; font-size: 13px; color: var(--blk-muted); line-height: 1.7;`}>
        Listen on{' '}
        {listed.map(({ key, label }, i) => (
          <span key={key}>
            {i > 0 ? sep : null}
            <a href={podcast.links[key]} target="_blank" rel="noreferrer" css={quiet}>
              {label}
            </a>
          </span>
        ))}
        {listed.length ? sep : null}
        <button type="button" css={quiet} onClick={() => setMoreApps(v => !v)} aria-expanded={moreApps}>
          {listed.length ? 'other apps' : 'your podcast app'}
        </button>
        {sep}
        <button type="button" css={quiet} onClick={copyFeed} aria-live="polite">
          {copied ? 'feed link copied' : 'RSS'}
        </button>
      </p>
      {moreApps ? (
        <p css={css`margin: 2px 0 0 0; font-size: 13px; color: var(--blk-muted); line-height: 1.7;`}>
          {podcastAppLinks(feedUrl).map((app, i) => (
            <span key={app.key}>
              {i > 0 ? sep : null}
              <a href={app.href} css={quiet}>
                {app.label}
              </a>
            </span>
          ))}
        </p>
      ) : null}

      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} preload="none" />
    </div>
  )
}
