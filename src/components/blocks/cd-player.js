/** @jsxImportSource @emotion/react */
import { css, keyframes } from '@emotion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { SILVER_DISC, discCovers } from '../../lib/disc'
import { formatDuration } from '../../lib/podcast'
import { savePosition, savedPosition } from '../podcast/use-episode-audio'
import { PauseIcon, PlayIcon } from '../podcast/icons'
import HoverSlideList from './hover-slide-list'
import { EASE } from './tokens'

/**
 * A disc you play by hand, for the Podcast and Music sections. Ported from
 * JABP (github.com/solomonshalom/JABP), the owner's own player, and made
 * to feel physical:
 *
 *  - it turns while it plays and coasts to a stop when it's paused;
 *  - put a finger (or the mouse) on it and it stops, like catching a
 *    record; let go and it carries on;
 *  - spin it right to go forward, left to go back. The faster you spin, the
 *    further a turn takes you; a flick keeps going for a moment, and so
 *    does the audio;
 *  - tap to play or pause, double-tap for another disc (the writer's
 *    upload, the track's own art, or a silver CD);
 *  - scrubbing makes a soft scratch, and phones feel the grooves.
 *
 * Kept light: the animation loop only runs while the disc moves (and not
 * while it's off screen), seeks are throttled, nothing re-renders per
 * frame, and with reduced motion the disc only turns when you turn it.
 * The keyboard works too: arrows seek, space plays.
 */

const BASE_SPEED = 72 // degrees per second while playing, about 12 rpm
const SEEK_EVERY_MS = 70
const TAP_MOVE = 4 // degrees of movement before a touch counts as a scrub
const TAP_MS = 320

function useReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(query.matches)
    update()
    query.addEventListener?.('change', update)
    return () => query.removeEventListener?.('change', update)
  }, [])
  return reduced
}

function vibrate(pattern) {
  try {
    if (typeof navigator !== 'undefined' && navigator.vibrate && window.matchMedia('(pointer: coarse)').matches) navigator.vibrate(pattern)
  } catch (_) {
    // not allowed here
  }
}

/** JABP's scratch: band-passed noise that follows how hard you spin. */
function createScratch() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)
  if (!Ctx) return null
  try {
    const ctx = new Ctx()
    const size = Math.floor(ctx.sampleRate * 0.5)
    const buffer = ctx.createBuffer(1, size, ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < size; i++) data[i] = Math.random() * 2 - 1
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.Q.value = 1
    const gain = ctx.createGain()
    gain.gain.value = 0
    filter.connect(gain)
    gain.connect(ctx.destination)
    let source = null
    return {
      on(intensity) {
        const level = Math.min(2, Math.abs(intensity))
        if (ctx.state === 'suspended') ctx.resume()
        if (!source) {
          source = ctx.createBufferSource()
          source.buffer = buffer
          source.loop = true
          source.connect(filter)
          source.start()
        }
        source.playbackRate.value = 0.5 + level
        filter.frequency.value = 700 + level * 1500
        gain.gain.setTargetAtTime(Math.min(0.06, level * 0.05), ctx.currentTime, 0.015)
      },
      off() {
        gain.gain.setTargetAtTime(0, ctx.currentTime, 0.04)
      },
      close() {
        try {
          source?.stop()
        } catch (_) {
          // already stopped
        }
        ctx.close?.()
      },
    }
  } catch (_) {
    return null
  }
}

const spin = keyframes`
  to { transform: rotate(360deg); }
`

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

// A printed CD: the art with a clear hub, a hole and a bright rim
const HOLE = '7.5%'
const HUB = '19%'
const faceMask = `radial-gradient(circle at 50% 50%, transparent 0 ${HOLE}, #000 calc(${HOLE} + 0.4px))`

function PrintedFace({ src }) {
  return (
    <div
      css={css`
        position: absolute;
        inset: 0;
        border-radius: 50%;
        background: #d9d9d9 center / cover no-repeat;
        -webkit-mask: ${faceMask};
        mask: ${faceMask};
        box-shadow: inset 0 0 0 1.5px rgba(255, 255, 255, 0.55), inset 0 0 0 3px rgba(0, 0, 0, 0.08);
        &::after {
          content: '';
          position: absolute;
          inset: calc(50% - ${HUB});
          border-radius: 50%;
          /* The clear plastic hub: a frosted ring with a stacking ridge */
          background: radial-gradient(
            circle,
            rgba(255, 255, 255, 0) 38%,
            rgba(255, 255, 255, 0.42) 39.5%,
            rgba(255, 255, 255, 0.16) 46%,
            rgba(255, 255, 255, 0.1) 70%,
            rgba(255, 255, 255, 0.34) 72%,
            rgba(255, 255, 255, 0.08) 74%,
            rgba(255, 255, 255, 0.14) 97%,
            rgba(255, 255, 255, 0.4) 100%
          );
        }
      `}
      style={{ backgroundImage: `url("${String(src).replace(/[\s"'()\\<>]/g, c => encodeURIComponent(c))}")` }}
    />
  )
}

const sheen = css`
  position: absolute;
  inset: 0;
  border-radius: 50%;
  pointer-events: none;
  -webkit-mask: ${faceMask};
  mask: ${faceMask};
  background: conic-gradient(
    from 20deg,
    rgba(255, 255, 255, 0) 0deg,
    rgba(255, 255, 255, 0.28) 22deg,
    rgba(160, 200, 255, 0.12) 40deg,
    rgba(255, 255, 255, 0) 70deg,
    rgba(255, 255, 255, 0) 180deg,
    rgba(255, 255, 255, 0.22) 202deg,
    rgba(255, 190, 220, 0.1) 220deg,
    rgba(255, 255, 255, 0) 250deg
  );
  mix-blend-mode: screen;
`

const quiet = css`
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  color: var(--blk-muted);
  cursor: pointer;
  text-decoration: none;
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

/**
 * tracks: [{ id, title, subtitle, art, duration, href, hrefLabel }]
 * getSrc(track) → the audio URL (or a promise of one; null when there's none)
 * resume: remember where each track was left (podcasts)
 * autoAdvance: play the next track when one ends (music)
 */
export default function CdPlayer({ tracks, getSrc, disc, resume = false, autoAdvance = false, hint = 'Spin to scrub · hold to stop · tap to play' }) {
  const showControls = disc?.controls === true
  const [index, setIndex] = useState(0)
  const track = tracks[index] || null
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(track?.duration || 0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [scrub, setScrub] = useState(null)
  const [grabbing, setGrabbing] = useState(false)
  const [coverIndex, setCoverIndex] = useState(0)
  const reduced = useReducedMotion()

  const audioRef = useRef(null)
  const rotorRef = useRef(null)
  const stageRef = useRef(null)
  const loadedId = useRef(null)
  const pendingSeek = useRef(null)
  const playAfterSwitch = useRef(false)
  const scratch = useRef(null)
  const lastSaved = useRef(0)
  const playingRef = useRef(false)
  const reducedRef = useRef(false)
  playingRef.current = playing
  reducedRef.current = reduced

  const phys = useRef({ rot: 0, vel: 0, raf: 0, lastT: 0, visible: true, dragging: false })

  const covers = useMemo(() => discCovers(disc, track?.art), [disc, track?.art])
  const cover = covers[coverIndex % covers.length]
  const coverSrc = cover === 'silver' ? SILVER_DISC : cover === 'art' ? track?.art : cover.slice('custom:'.length)

  // --- the spin

  const tick = useCallback(now => {
    const p = phys.current
    const dt = Math.min(0.05, Math.max(0, (now - p.lastT) / 1000))
    p.lastT = now
    if (!p.dragging) {
      const target = playingRef.current && !reducedRef.current ? BASE_SPEED : 0
      // Ease towards the target speed: spin up, or coast down when paused
      p.vel += (target - p.vel) * (1 - Math.exp(-(target ? 2.4 : 1.7) * dt))
      if (!target && Math.abs(p.vel) < 0.4) p.vel = 0
      p.rot += p.vel * dt
    }
    if (rotorRef.current) rotorRef.current.style.transform = `rotate(${p.rot}deg)`
    const moving = p.dragging || p.vel !== 0 || (playingRef.current && !reducedRef.current)
    p.raf = moving && p.visible ? requestAnimationFrame(tick) : 0
  }, [])

  const kick = useCallback(() => {
    const p = phys.current
    if (p.raf || !p.visible) return
    p.lastT = performance.now()
    p.raf = requestAnimationFrame(tick)
  }, [tick])

  useEffect(() => {
    const p = phys.current
    const node = stageRef.current
    if (!node || typeof IntersectionObserver === 'undefined') return undefined
    const observer = new IntersectionObserver(([entry]) => {
      p.visible = entry.isIntersecting
      if (p.visible) kick()
      else if (p.raf) {
        cancelAnimationFrame(p.raf)
        p.raf = 0
      }
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [kick])

  useEffect(
    () => () => {
      cancelAnimationFrame(phys.current.raf)
      scratch.current?.close()
    },
    []
  )

  useEffect(() => {
    kick()
  }, [playing, reduced, kick])

  // --- audio

  const ensureLoaded = useCallback(async () => {
    const audio = audioRef.current
    if (!audio || !track) return false
    if (loadedId.current === track.id && audio.getAttribute('src')) return true
    setError(null)
    setLoading(true)
    let src = null
    try {
      src = await getSrc(track)
    } catch (_) {
      src = null
    }
    setLoading(false)
    if (!src) {
      setError('This one can’t be played here.')
      return false
    }
    audio.src = src
    loadedId.current = track.id
    pendingSeek.current = resume ? savedPosition(track.id) || null : null
    return true
  }, [track, getSrc, resume])

  const play = useCallback(async () => {
    const audio = audioRef.current
    if (!(await ensureLoaded())) return
    try {
      await audio.play()
    } catch (err) {
      if (err?.name !== 'AbortError') setError('Couldn’t play this. Check your connection and try again.')
    }
  }, [ensureLoaded])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio || audio.paused) play()
    else audio.pause()
  }, [play])

  const seekTo = useCallback(
    seconds => {
      const audio = audioRef.current
      const max = duration || audio?.duration || 0
      const target = Math.max(0, max ? Math.min(seconds, max - 0.25) : seconds)
      if (audio && audio.readyState >= 1) {
        if (typeof audio.fastSeek === 'function' && phys.current.dragging) audio.fastSeek(target)
        else audio.currentTime = target
      } else pendingSeek.current = target
      setTime(target)
      return target
    },
    [duration]
  )

  // Switching tracks: from the list or prev/next
  const select = useCallback(
    (i, { autoplay = true } = {}) => {
      if (i === index) {
        toggle()
        return
      }
      const audio = audioRef.current
      if (audio && !audio.paused) audio.pause()
      if (resume && track && audio?.currentTime) savePosition(track.id, audio.currentTime, audio.duration)
      playAfterSwitch.current = autoplay
      setIndex(i)
      setCoverIndex(0)
      setTime(0)
      setDuration(tracks[i]?.duration || 0)
      // A little push, as if a new disc went in
      phys.current.vel = (phys.current.vel || 0) + 240
      kick()
    },
    [index, toggle, resume, track, tracks, kick]
  )

  useEffect(() => {
    if (!playAfterSwitch.current) return
    playAfterSwitch.current = false
    play()
  }, [index, play])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return undefined
    const onPlay = () => setPlaying(true)
    const onPause = () => {
      setPlaying(false)
      if (resume && track) savePosition(track.id, audio.currentTime, audio.duration)
    }
    const onTime = () => {
      if (!phys.current.dragging) setTime(audio.currentTime)
      if (resume && track && Math.abs(audio.currentTime - lastSaved.current) >= 5) {
        lastSaved.current = audio.currentTime
        savePosition(track.id, audio.currentTime, audio.duration)
      }
    }
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration)
      if (pendingSeek.current !== null) {
        audio.currentTime = pendingSeek.current
        pendingSeek.current = null
      }
    }
    const onEnded = () => {
      setPlaying(false)
      if (resume && track) savePosition(track.id, 0)
      if (autoAdvance && index < tracks.length - 1) select(index + 1)
    }
    const onWaiting = () => setLoading(true)
    const onReady = () => setLoading(false)
    const events = { play: onPlay, pause: onPause, timeupdate: onTime, loadedmetadata: onMeta, ended: onEnded, waiting: onWaiting, playing: onReady, canplay: onReady }
    for (const [name, fn] of Object.entries(events)) audio.addEventListener(name, fn)
    return () => {
      for (const [name, fn] of Object.entries(events)) audio.removeEventListener(name, fn)
    }
  }, [track, resume, autoAdvance, index, tracks.length, select])

  // --- hands on the disc

  const grab = useRef(null)

  const angleAt = (x, y) => {
    const rect = stageRef.current.getBoundingClientRect()
    return (Math.atan2(y - (rect.top + rect.height / 2), x - (rect.left + rect.width / 2)) * 180) / Math.PI
  }

  const onPointerDown = event => {
    if (event.button !== undefined && event.button !== 0) return
    if (!track) return
    const audio = audioRef.current
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const now = performance.now()
    const p = phys.current
    p.dragging = true
    p.vel = 0
    grab.current = {
      id: event.pointerId,
      at: now,
      lastAngle: angleAt(event.clientX, event.clientY),
      moved: 0,
      wasPlaying: Boolean(audio && !audio.paused),
      target: audio?.currentTime || time,
      lastSeek: 0,
      samples: [{ t: now, a: 0 }],
      turned: 0,
      groove: 0,
    }
    // Catching the disc stops it
    if (audio && !audio.paused) audio.pause()
    setGrabbing(true)
    vibrate(8)
    if (!scratch.current) scratch.current = createScratch()
    kick()
  }

  const onPointerMove = event => {
    const g = grab.current
    if (!g || g.id !== event.pointerId) return
    const now = performance.now()
    let delta = angleAt(event.clientX, event.clientY) - g.lastAngle
    if (delta > 180) delta -= 360
    if (delta < -180) delta += 360
    g.lastAngle += delta
    g.moved += Math.abs(delta)
    g.turned += delta
    phys.current.rot += delta
    g.samples.push({ t: now, a: g.turned })
    while (g.samples.length > 2 && now - g.samples[0].t > 120) g.samples.shift()
    if (g.moved < TAP_MOVE) return

    // How far a degree takes you: a full turn is ~3 s on a short song, up to
    // ~45 s on a long episode, and up to 7x that when you spin fast
    const first = g.samples[0]
    const speed = now > first.t ? Math.abs((g.turned - first.a) / ((now - first.t) / 1000)) : 0
    const total = duration || audioRef.current?.duration || 0
    const perTurn = Math.min(45, Math.max(3, total / 40))
    const boost = 1 + Math.min(6, speed / 540)
    g.target = Math.max(0, Math.min(total || Infinity, g.target + (delta / 360) * perTurn * boost))
    if (now - g.lastSeek > SEEK_EVERY_MS) {
      g.lastSeek = now
      seekTo(g.target)
    }
    setScrub({ time: g.target, dir: delta >= 0 ? 1 : -1 })
    if (Math.abs(delta) > 1.2) scratch.current?.on(delta / 18)
    else scratch.current?.off()
    // A groove every 15 degrees
    const groove = Math.floor(g.turned / 15)
    if (groove !== g.groove) {
      g.groove = groove
      vibrate(4)
    }
  }

  const onPointerUp = event => {
    const g = grab.current
    if (!g || g.id !== event.pointerId) return
    grab.current = null
    const p = phys.current
    p.dragging = false
    setGrabbing(false)
    scratch.current?.off()
    const now = performance.now()
    const held = now - g.at

    if (g.moved < TAP_MOVE) {
      setScrub(null)
      if (held < TAP_MS) {
        // A tap: play if it was paused, stay stopped if it was playing
        if (!g.wasPlaying) {
          vibrate([10, 40, 20])
          play()
        } else vibrate([20, 40, 10])
      } else if (g.wasPlaying) {
        // Held still, then let go: it carries on
        play()
      }
      kick()
      return
    }

    // A scrub: land where it was spun to, plus whatever the flick adds
    const first = g.samples[0]
    const velocity = now > first.t ? (g.turned - first.a) / ((now - first.t) / 1000) : 0
    const total = duration || audioRef.current?.duration || 0
    const perTurn = Math.min(45, Math.max(3, total / 40))
    let target = g.target
    if (Math.abs(velocity) > 360) target += Math.sign(velocity) * Math.min(perTurn * 2, (Math.abs(velocity) / 360) * perTurn * 0.35)
    seekTo(target)
    p.vel = Math.max(-1800, Math.min(1800, velocity))
    setScrub(null)
    if (g.wasPlaying) play()
    kick()
  }

  const onKeyDown = event => {
    const audio = audioRef.current
    const now = audio?.currentTime || time
    const step = event.shiftKey ? 30 : 5
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault()
      toggle()
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault()
      seekTo(now + step)
      phys.current.rot += 30
      kick()
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault()
      seekTo(now - step)
      phys.current.rot -= 30
      kick()
    } else if (event.key === 'Home') {
      event.preventDefault()
      seekTo(0)
    }
  }

  if (!track) return null

  const shownTime = scrub ? scrub.time : time
  const total = duration || track.duration || 0
  const size = 'min(260px, 68vw)'

  return (
    <div css={css`display: flex; flex-direction: column; align-items: center; text-align: center; padding: 12px 0 4px;`}>
      <div ref={stageRef} css={css`position: relative; width: ${size}; height: ${size};`}>
        <div
          role="slider"
          tabIndex={0}
          aria-label={`${track.title}. Spin the disc to move through it; space plays or pauses`}
          aria-valuemin={0}
          aria-valuemax={Math.round(total) || 0}
          aria-valuenow={Math.round(shownTime)}
          aria-valuetext={`${formatDuration(shownTime)} of ${formatDuration(total)}${playing ? ', playing' : ''}`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={onKeyDown}
          onDoubleClick={() => {
            setCoverIndex(i => i + 1)
            vibrate([15, 50, 25])
          }}
          onContextMenu={event => event.preventDefault()}
          css={css`
            position: absolute;
            inset: 0;
            border-radius: 50%;
            cursor: ${grabbing ? 'grabbing' : 'grab'};
            touch-action: none;
            user-select: none;
            -webkit-user-select: none;
            -webkit-touch-callout: none;
            -webkit-tap-highlight-color: transparent;
            filter: drop-shadow(0 10px 18px rgba(0, 0, 0, 0.14));
            transition: transform 0.25s ${EASE};
            transform: scale(${grabbing ? 0.985 : 1});
            &:focus-visible {
              outline: 2px solid var(--blk-ring);
              outline-offset: 6px;
            }
          `}
        >
          <div ref={rotorRef} css={css`position: absolute; inset: 0; will-change: transform; transform: rotate(0deg);`}>
            {cover === 'silver' ? (
              <img src={SILVER_DISC} alt="" draggable={false} width={720} height={720} decoding="async" css={css`width: 100%; height: 100%; display: block; pointer-events: none;`} />
            ) : coverSrc ? (
              <PrintedFace src={coverSrc} />
            ) : (
              <img src={SILVER_DISC} alt="" draggable={false} width={720} height={720} decoding="async" css={css`width: 100%; height: 100%; display: block; pointer-events: none;`} />
            )}
          </div>
          {cover !== 'silver' && coverSrc ? <div css={sheen} aria-hidden="true" /> : null}
          {loading && playing ? (
            <span
              aria-hidden="true"
              css={css`
                position: absolute;
                inset: calc(50% - 16px);
                border-radius: 50%;
                border: 2px solid transparent;
                border-top-color: var(--blk-fg);
                animation: ${spin} 0.9s linear infinite;
              `}
            />
          ) : null}
        </div>
      </div>

      <div css={css`margin-top: 14px; width: 100%; min-width: 0; text-align: center; p { text-align: center; }`}>
        <p css={css`margin: 0; font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{track.title}</p>
        {track.subtitle ? <p css={css`margin: 2px 0 0 0; font-size: 13px; color: var(--blk-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{track.subtitle}</p> : null}
        <p aria-live="off" css={css`margin: 2px 0 0 0; font-size: 13px; color: ${scrub ? 'var(--blk-fg)' : 'var(--blk-muted)'}; font-variant-numeric: tabular-nums;`}>
          {scrub ? (scrub.dir > 0 ? '» ' : '« ') : ''}
          {formatDuration(shownTime)} / {formatDuration(total)}
        </p>
      </div>

      {showControls ? (
        // One bordered bar, like the profile's Subscribe · Sign Guest Book buttons
        <div
          role="group"
          aria-label="Playback"
          css={css`
            margin-top: 12px;
            display: inline-flex;
            border: 1px solid var(--blk-border);
            border-radius: 6px;
            overflow: hidden;
            button {
              display: inline-flex;
              align-items: center;
              justify-content: center;
              gap: 6px;
              min-width: 44px;
              padding: 9px 12px;
              border: 0;
              background: transparent;
              color: var(--blk-muted);
              font: inherit;
              font-size: 13px;
              font-variant-numeric: tabular-nums;
              cursor: pointer;
              transition: color 0.2s ease, background 0.2s ease;
            }
            button + button {
              border-left: 1px solid var(--blk-border);
            }
            button:hover:not(:disabled) {
              color: var(--blk-fg);
              background: var(--blk-secondary);
            }
            button:disabled {
              opacity: 0.4;
              cursor: default;
            }
            button:focus-visible {
              outline: 2px solid var(--blk-ring);
              outline-offset: -2px;
            }
          `}
        >
          {tracks.length > 1 ? (
            <button type="button" onClick={() => select(index - 1)} disabled={index === 0} aria-label="Previous">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
                <path d="M6 5h2v14H6zM20 5.5v13a.8.8 0 0 1-1.2.7L9.5 12.7a.8.8 0 0 1 0-1.4l9.3-6.5a.8.8 0 0 1 1.2.7z" />
              </svg>
            </button>
          ) : null}
          <button type="button" onClick={() => seekTo((audioRef.current?.currentTime || time) - 15)} aria-label="Back 15 seconds">
            −15
          </button>
          <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'} css={css`min-width: 84px !important; color: var(--blk-fg) !important;`}>
            {playing ? <PauseIcon size={12} /> : <PlayIcon size={12} />}
            {playing ? 'Pause' : 'Play'}
          </button>
          <button type="button" onClick={() => seekTo((audioRef.current?.currentTime || time) + 30)} aria-label="Forward 30 seconds">
            +30
          </button>
          {tracks.length > 1 ? (
            <button type="button" onClick={() => select(index + 1)} disabled={index >= tracks.length - 1} aria-label="Next">
              <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
                <path d="M16 5h2v14h-2zM4 5.5v13a.8.8 0 0 0 1.2.7l9.3-6.5a.8.8 0 0 0 0-1.4L5.2 4.8A.8.8 0 0 0 4 5.5z" />
              </svg>
            </button>
          ) : null}
        </div>
      ) : null}

      <p css={css`margin: ${showControls ? '10px' : '6px'} 0 0 0; font-size: 12px; color: var(--blk-muted); text-align: center;`}>
        {error ? <span css={css`color: var(--blk-danger);`}>{error}</span> : hint}
        {track.href ? (
          <>
            {' · '}
            <a href={track.href} target={track.external ? '_blank' : undefined} rel={track.external ? 'noreferrer' : undefined} css={[quiet, css`text-decoration: underline; text-decoration-color: var(--blk-border); text-underline-offset: 3px;`]}>
              {track.hrefLabel || 'More'}
            </a>
          </>
        ) : null}
      </p>

      {tracks.length > 1 ? (
        <HoverSlideList css={css`margin-top: 10px; width: 100%; display: flex; flex-direction: column; text-align: left;`}>
          {tracks.map((item, i) => {
            const isCurrent = i === index
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => select(i)}
                className={`hover-slide-item${isCurrent ? ' hover-slide-item--pinned' : ''}`}
                aria-current={isCurrent ? 'true' : undefined}
                css={css`
                  display: flex;
                  align-items: center;
                  gap: 12px;
                  padding: 8px 16px;
                  margin: 0 -16px;
                  width: calc(100% + 32px);
                  border: 0;
                  background: none;
                  border-radius: 10px;
                  font: inherit;
                  color: inherit;
                  text-align: left;
                  cursor: pointer;
                `}
              >
                <span css={css`width: 32px; height: 32px; flex-shrink: 0; border-radius: 50%; overflow: hidden; background: var(--blk-secondary-strong); position: relative;`}>
                  {item.art ? <img src={item.art} alt="" loading="lazy" width={64} height={64} css={css`width: 100%; height: 100%; object-fit: cover; display: block;`} /> : null}
                  <span aria-hidden="true" css={css`position: absolute; inset: 40%; border-radius: 50%; background: var(--blk-bg);`} />
                </span>
                <span css={css`flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.35;`}>
                  <span css={css`display: flex; align-items: center; font-size: 13px; font-weight: 500; min-width: 0;`}>
                    <span css={css`white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{item.title}</span>
                    {isCurrent && playing ? <Bars playing /> : null}
                  </span>
                  {item.subtitle ? <span css={css`font-size: 12px; color: var(--blk-muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;`}>{item.subtitle}</span> : null}
                </span>
                {item.duration ? <span css={css`font-size: 12px; color: var(--blk-muted); font-variant-numeric: tabular-nums;`}>{formatDuration(item.duration)}</span> : null}
              </button>
            )
          })}
        </HoverSlideList>
      ) : null}

      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={audioRef} preload="none" />
    </div>
  )
}
