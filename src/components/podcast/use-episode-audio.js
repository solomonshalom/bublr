import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * One episode's audio: play, seek, speed, sleep timer, and picking up where
 * the listener stopped (saved on this device, per episode, every few
 * seconds and whenever they pause or leave). Speed is remembered per show.
 * Lock-screen and headphone controls come from the Media Session API,
 * including chapter skipping.
 *
 * The <audio> element is the caller's (render <audio ref={audioRef} />);
 * nothing is downloaded until the first play.
 */

export const POSITION_KEY = 'bublr-podcast-pos'
const SPEED_KEY = 'bublr-podcast-speed'
export const SPEEDS = [0.8, 0.9, 1, 1.1, 1.2, 1.5, 1.75, 2, 2.5, 3]

function readJson(key) {
  try {
    return JSON.parse(window.localStorage.getItem(key) || '{}') || {}
  } catch (_) {
    return {}
  }
}

function writeJson(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch (_) {
    // private mode or storage full: nothing to remember
  }
}

export function savedPosition(id) {
  if (typeof window === 'undefined' || !id) return 0
  const value = readJson(POSITION_KEY)[id]
  return typeof value === 'number' && value > 0 ? value : 0
}

export function savePosition(id, seconds, duration = 0) {
  if (typeof window === 'undefined' || !id) return
  const all = readJson(POSITION_KEY)
  // Finished (or nearly): forget it, so it starts from the top next time
  if (seconds > 5 && !(duration && seconds > duration - 15)) all[id] = Math.round(seconds)
  else delete all[id]
  const keys = Object.keys(all)
  if (keys.length > 300) delete all[keys[0]]
  writeJson(POSITION_KEY, all)
}

function savedSpeed(showKey) {
  if (typeof window === 'undefined') return 1
  const value = readJson(SPEED_KEY)[showKey || '_']
  return SPEEDS.includes(value) ? value : 1
}

export function useEpisodeAudio({ id, src, duration: knownDuration = 0, showKey = '', startAt = 0, meta = null, chapters = [] }) {
  const audioRef = useRef(null)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [started, setStarted] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(knownDuration || 0)
  const [buffered, setBuffered] = useState(0)
  const [rate, setRateState] = useState(1)
  const [error, setError] = useState(null)
  const [sleep, setSleepState] = useState({ mode: 'off', until: 0 })
  const lastSaved = useRef(0)
  const pendingSeek = useRef(null)
  const sleepTimer = useRef(null)

  // Where to start: a ?t= link wins, then the saved position
  const [resumeAt, setResumeAt] = useState(0)
  useEffect(() => {
    setRateState(savedSpeed(showKey))
    setResumeAt(startAt > 0 ? startAt : savedPosition(id))
  }, [id, showKey, startAt])

  const ensureSource = useCallback(() => {
    const audio = audioRef.current
    if (!audio) return null
    if (!audio.getAttribute('src')) {
      audio.src = src
      if (resumeAt > 0) pendingSeek.current = resumeAt
    }
    audio.playbackRate = rate
    return audio
  }, [src, resumeAt, rate])

  const play = useCallback(async () => {
    const audio = ensureSource()
    if (!audio) return
    setError(null)
    setStarted(true)
    try {
      await audio.play()
    } catch (err) {
      if (err && err.name !== 'AbortError') setError('Couldn’t play this episode. Check your connection and try again.')
    }
  }, [ensureSource])

  const pause = useCallback(() => audioRef.current?.pause(), [])

  const toggle = useCallback(() => {
    const audio = audioRef.current
    if (!audio || audio.paused) play()
    else pause()
  }, [play, pause])

  const seek = useCallback(
    seconds => {
      const audio = ensureSource()
      if (!audio) return
      const max = duration || audio.duration || seconds
      const target = Math.max(0, Math.min(Number(seconds) || 0, Number.isFinite(max) ? max : seconds))
      setStarted(true)
      if (audio.readyState >= 1) audio.currentTime = target
      else pendingSeek.current = target
      setTime(target)
    },
    [ensureSource, duration]
  )

  const skip = useCallback(delta => seek((audioRef.current?.currentTime || time) + delta), [seek, time])

  /** Seek and play (chapters, transcript lines, "play from here"). */
  const playFrom = useCallback(
    seconds => {
      seek(seconds)
      play()
    },
    [seek, play]
  )

  const setRate = useCallback(
    value => {
      if (!SPEEDS.includes(value)) return
      setRateState(value)
      if (audioRef.current) audioRef.current.playbackRate = value
      const all = readJson(SPEED_KEY)
      all[showKey || '_'] = value
      writeJson(SPEED_KEY, all)
    },
    [showKey]
  )

  const setSleep = useCallback(mode => {
    clearTimeout(sleepTimer.current)
    if (mode === 'off' || mode === 'end') {
      setSleepState({ mode, until: 0 })
      return
    }
    const minutes = Number(mode)
    if (!minutes) return
    const until = Date.now() + minutes * 60000
    setSleepState({ mode: String(minutes), until })
    sleepTimer.current = setTimeout(() => {
      audioRef.current?.pause()
      setSleepState({ mode: 'off', until: 0 })
    }, minutes * 60000)
  }, [])

  useEffect(() => () => clearTimeout(sleepTimer.current), [])

  // Element events
  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return undefined
    const onTime = () => {
      setTime(audio.currentTime)
      if (Math.abs(audio.currentTime - lastSaved.current) >= 5) {
        lastSaved.current = audio.currentTime
        savePosition(id, audio.currentTime, audio.duration)
      }
    }
    const onMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) setDuration(audio.duration)
      if (pendingSeek.current !== null) {
        audio.currentTime = pendingSeek.current
        pendingSeek.current = null
      }
    }
    const onProgress = () => {
      try {
        if (audio.buffered.length) setBuffered(audio.buffered.end(audio.buffered.length - 1))
      } catch (_) {
        // not ready yet
      }
    }
    const onPlay = () => setPlaying(true)
    const onPause = () => {
      setPlaying(false)
      savePosition(id, audio.currentTime, audio.duration)
    }
    const onWaiting = () => setLoading(true)
    const onPlaying = () => setLoading(false)
    const onEnded = () => {
      setPlaying(false)
      savePosition(id, 0)
      setSleepState(s => (s.mode === 'end' ? { mode: 'off', until: 0 } : s))
    }
    const onError = () => {
      setPlaying(false)
      setLoading(false)
      if (audio.getAttribute('src')) setError('Couldn’t load this episode. Check your connection and try again.')
    }
    const events = { timeupdate: onTime, loadedmetadata: onMeta, progress: onProgress, play: onPlay, pause: onPause, waiting: onWaiting, playing: onPlaying, canplay: onPlaying, ended: onEnded, error: onError }
    for (const [name, fn] of Object.entries(events)) audio.addEventListener(name, fn)
    const onHide = () => {
      if (audio.currentTime) savePosition(id, audio.currentTime, audio.duration)
    }
    window.addEventListener('pagehide', onHide)
    return () => {
      for (const [name, fn] of Object.entries(events)) audio.removeEventListener(name, fn)
      window.removeEventListener('pagehide', onHide)
    }
  }, [id])

  // Lock screen, headphones, car
  useEffect(() => {
    if (!started || typeof navigator === 'undefined' || !('mediaSession' in navigator) || !meta) return undefined
    const session = navigator.mediaSession
    try {
      // eslint-disable-next-line no-undef
      session.metadata = new MediaMetadata({
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        artwork: meta.artwork ? [{ src: meta.artwork, sizes: '512x512' }] : [],
      })
      const audio = audioRef.current
      const handlers = {
        play: () => play(),
        pause: () => pause(),
        seekbackward: details => skip(-(details?.seekOffset || 15)),
        seekforward: details => skip(details?.seekOffset || 30),
        seekto: details => details && typeof details.seekTime === 'number' && seek(details.seekTime),
        previoustrack: chapters.length
          ? () => {
              const now = audio.currentTime
              const previous = [...chapters].reverse().find(c => c.start < now - 3)
              seek(previous ? previous.start : 0)
            }
          : null,
        nexttrack: chapters.length
          ? () => {
              const next = chapters.find(c => c.start > audio.currentTime + 1)
              if (next) seek(next.start)
            }
          : null,
      }
      for (const [action, handler] of Object.entries(handlers)) {
        try {
          session.setActionHandler(action, handler)
        } catch (_) {
          // not supported here
        }
      }
    } catch (_) {
      // older browsers
    }
    return undefined
  }, [started, meta, chapters, play, pause, skip, seek])

  useEffect(() => {
    if (!started || typeof navigator === 'undefined' || !navigator.mediaSession?.setPositionState || !duration) return
    try {
      navigator.mediaSession.setPositionState({ duration, playbackRate: rate, position: Math.min(time, duration) })
    } catch (_) {
      // ignore
    }
  }, [started, duration, rate, time])

  // Pause at the end of this episode when the sleep timer says so
  useEffect(() => {
    if (sleep.mode !== 'end' || !duration) return
    if (time >= duration - 0.5) audioRef.current?.pause()
  }, [sleep.mode, time, duration])

  return {
    audioRef,
    playing,
    loading,
    started,
    time: started ? time : resumeAt,
    duration: duration || knownDuration,
    buffered,
    rate,
    setRate,
    error,
    sleep,
    setSleep,
    resumeAt,
    play,
    pause,
    toggle,
    seek,
    skip,
    playFrom,
  }
}
