/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { formatDuration } from '../../lib/podcast'
import { CloseIcon, MicIcon } from './icons'

/**
 * Record an episode in the browser.
 *
 * "Read my post": the post appears one paragraph at a time, teleprompter
 * style. Each paragraph is its own take: read it, press Space for the next
 * one, R to redo the one you just fluffed, or pick any paragraph to record
 * it again. At the end the takes are joined (silence trimmed at the edges,
 * a natural pause between paragraphs, levels evened out) into one file, and
 * the post's headings become chapters and its text the transcript, already
 * timed, without any AI.
 *
 * "Just talk": one recording you can pause and resume.
 */

const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

function pickMimeType() {
  if (typeof MediaRecorder === 'undefined') return ''
  for (const type of ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg;codecs=opus']) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type
    } catch (_) {
      // keep looking
    }
  }
  return ''
}

/** The post as readable blocks: headings and paragraphs, in order. */
export function scriptBlocks(html) {
  if (typeof DOMParser === 'undefined' || !html) return []
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html')
  const out = []
  doc.body.querySelectorAll('h1, h2, h3, h4, p, li, blockquote').forEach(node => {
    // A <p> inside a <li> or <blockquote> is read with its parent
    if (node.tagName === 'P' && node.parentElement?.closest('li, blockquote')) return
    const text = node.textContent.replace(/\s+/g, ' ').trim()
    if (!text) return
    out.push({ kind: /^H\d$/.test(node.tagName) ? 'heading' : 'text', text })
  })
  return out
}

// --- joining takes into one WAV

async function decodeTake(blob, ctx) {
  const data = await blob.arrayBuffer()
  return new Promise((resolve, reject) => ctx.decodeAudioData(data, resolve, reject))
}

async function toMono(buffer, rate) {
  const length = Math.max(1, Math.ceil(buffer.duration * rate))
  const offline = new OfflineAudioContext(1, length, rate)
  const source = offline.createBufferSource()
  source.buffer = buffer
  source.connect(offline.destination)
  source.start()
  const rendered = await offline.startRendering()
  return rendered.getChannelData(0)
}

function trimSilence(samples, rate, threshold = 0.015, pad = 0.12) {
  let start = 0
  let end = samples.length - 1
  while (start < samples.length && Math.abs(samples[start]) < threshold) start++
  while (end > start && Math.abs(samples[end]) < threshold) end--
  if (start >= end) return samples.subarray(0, 0)
  const padding = Math.round(pad * rate)
  return samples.subarray(Math.max(0, start - padding), Math.min(samples.length, end + padding))
}

function encodeWav(samples, rate) {
  const buffer = new ArrayBuffer(44 + samples.length * 2)
  const view = new DataView(buffer)
  const write = (offset, text) => {
    for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i))
  }
  write(0, 'RIFF')
  view.setUint32(4, 36 + samples.length * 2, true)
  write(8, 'WAVE')
  write(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * 2, true)
  view.setUint16(32, 2, true)
  view.setUint16(34, 16, true)
  write(36, 'data')
  view.setUint32(40, samples.length * 2, true)
  let offset = 44
  for (let i = 0; i < samples.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  return new Blob([buffer], { type: 'audio/wav' })
}

/**
 * takes: [{ blob, block: { kind, text } }] in reading order.
 * Returns { file, duration, chapters, cues }.
 */
export async function joinTakes(takes, { onStep } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  const ctx = new AudioCtx()
  const decoded = []
  for (let i = 0; i < takes.length; i++) {
    onStep?.(`Reading take ${i + 1} of ${takes.length}…`)
    decoded.push(await decodeTake(takes[i].blob, ctx))
  }
  ctx.close?.()
  const seconds = decoded.reduce((sum, b) => sum + b.duration, 0)
  // 24 kHz mono is plenty for a voice; drop to 16 kHz for very long readings (Cloudinary's 100 MB)
  const rate = seconds * 48000 > 90 * 1024 * 1024 ? 16000 : 24000
  const parts = []
  for (let i = 0; i < decoded.length; i++) {
    onStep?.(`Cleaning up take ${i + 1} of ${decoded.length}…`)
    parts.push(trimSilence(await toMono(decoded[i], rate), rate))
  }
  onStep?.('Joining it all up…')
  const gaps = takes.map((take, i) => (i === 0 ? 0 : take.block.kind === 'heading' ? 0.9 : 0.45))
  const total = parts.reduce((sum, p, i) => sum + p.length + Math.round(gaps[i] * rate), 0)
  const out = new Float32Array(total)
  const cues = []
  const chapters = []
  let cursor = 0
  parts.forEach((part, i) => {
    cursor += Math.round(gaps[i] * rate)
    const start = cursor / rate
    out.set(part, cursor)
    cursor += part.length
    const { block } = takes[i]
    cues.push({ start, end: cursor / rate, text: block.text, speaker: '' })
    if (block.kind === 'heading') chapters.push({ start: Math.max(0, start - 0.2), title: block.text.slice(0, 45) })
  })
  // Even the level out: peaks at -1 dBFS
  let peak = 0
  for (let i = 0; i < out.length; i++) peak = Math.max(peak, Math.abs(out[i]))
  if (peak > 0) {
    const gain = Math.min(4, 0.89 / peak)
    for (let i = 0; i < out.length; i++) out[i] *= gain
  }
  if (chapters.length && chapters[0].start > 1) chapters.unshift({ start: 0, title: 'Introduction' })
  const file = new File([encodeWav(out, rate)], 'narration.wav', { type: 'audio/wav' })
  return { file, duration: out.length / rate, chapters: chapters.length >= 2 ? chapters : [], cues }
}

// --- the recorder UI

const overlay = css`
  position: fixed;
  inset: 0;
  z-index: 200;
  background: var(--grey-1);
  color: var(--grey-5);
  font-family: 'Inter', sans-serif;
  display: flex;
  flex-direction: column;
`

// DsButton's outline and default looks (components/dashboard/ds-button.js)
const button = css`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  font-family: 'Inter', sans-serif;
  font-size: 0.825rem;
  font-weight: 500;
  line-height: 1;
  padding: 0.5rem 0.85rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  border-bottom-width: 2px;
  background: var(--grey-1);
  color: var(--grey-4);
  cursor: pointer;
  transition: background 150ms ease, border-color 150ms ease;
  &:hover:not(:disabled) {
    background: var(--accent-bg-strong);
    border-color: var(--grey-3);
  }
  &:active:not(:disabled) {
    border-bottom-width: 1px;
    padding-top: calc(0.5rem + 1px);
  }
  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
`

const primary = css`
  ${button};
  background: var(--grey-5);
  border-color: var(--grey-5);
  color: var(--grey-1);
  box-shadow: var(--chord-shadow-sm);
  &:hover:not(:disabled) {
    background: var(--grey-4);
    border-color: var(--grey-4);
  }
`

const recordingDot = css`
  width: 0.6rem;
  height: 0.6rem;
  border-radius: 50%;
  background: #e5484d;
  box-shadow: 0 0 0 0 rgba(229, 72, 77, 0.5);
  animation: pulse 1.4s ease-out infinite;
  @keyframes pulse {
    0% {
      box-shadow: 0 0 0 0 rgba(229, 72, 77, 0.45);
    }
    100% {
      box-shadow: 0 0 0 10px rgba(229, 72, 77, 0);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

function useMicrophone(active) {
  const [stream, setStream] = useState(null)
  const [error, setError] = useState(null)
  const [level, setLevel] = useState(0)
  useEffect(() => {
    if (!active) return undefined
    let cancelled = false
    let raf = 0
    let ctx
    let media
    ;(async () => {
      try {
        media = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } })
        if (cancelled) {
          media.getTracks().forEach(t => t.stop())
          return
        }
        setStream(media)
        const AudioCtx = window.AudioContext || window.webkitAudioContext
        ctx = new AudioCtx()
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 1024
        ctx.createMediaStreamSource(media).connect(analyser)
        const data = new Float32Array(analyser.fftSize)
        const tick = () => {
          analyser.getFloatTimeDomainData(data)
          let sum = 0
          for (let i = 0; i < data.length; i++) sum += data[i] * data[i]
          setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4))
          raf = requestAnimationFrame(tick)
        }
        tick()
      } catch (err) {
        setError(err?.name === 'NotAllowedError' ? 'Bublr needs your permission to use the microphone. Allow it in the address bar, then try again.' : 'Couldn’t find a microphone.')
      }
    })()
    return () => {
      cancelled = true
      cancelAnimationFrame(raf)
      ctx?.close?.()
      media?.getTracks().forEach(t => t.stop())
      setStream(null)
    }
  }, [active])
  return { stream, error, level }
}

function LevelMeter({ level }) {
  return (
    <div aria-hidden="true" css={css`width: 6rem; height: 0.35rem; border-radius: 999px; background: var(--accent-bg-strong); overflow: hidden;`}>
      <div css={css`height: 100%; width: ${Math.round(level * 100)}%; background: ${level > 0.85 ? '#e5484d' : 'var(--green)'}; transition: width 80ms linear;`} />
    </div>
  )
}

export default function Recorder({ open, onClose, onDone, scriptHtml }) {
  const blocks = useMemo(() => (open ? scriptBlocks(scriptHtml) : []), [open, scriptHtml])
  const [mode, setMode] = useState(null)
  const { stream, error: micError, level } = useMicrophone(open && Boolean(mode))
  const [index, setIndex] = useState(0)
  const [takes, setTakes] = useState({})
  const [recording, setRecording] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const recorderRef = useRef(null)
  const chunksRef = useRef([])
  const startedAt = useRef(0)
  const freeBlob = useRef(null)
  const mimeType = useMemo(() => (open ? pickMimeType() : ''), [open])

  useEffect(() => {
    if (!open) {
      setMode(null)
      setTakes({})
      setIndex(0)
      setRecording(false)
      setPaused(false)
      setBusy(null)
      setError(null)
      freeBlob.current = null
    } else {
      setMode(blocks.length ? null : 'free')
    }
  }, [open, blocks.length])

  useEffect(() => {
    if (!recording || paused) return undefined
    const timer = setInterval(() => setElapsed(Date.now() - startedAt.current), 250)
    return () => clearInterval(timer)
  }, [recording, paused])

  const startTake = useCallback(() => {
    if (!stream) return
    chunksRef.current = []
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
    recorder.ondataavailable = event => event.data.size && chunksRef.current.push(event.data)
    recorder.start(1000)
    recorderRef.current = recorder
    startedAt.current = Date.now()
    setElapsed(0)
    setRecording(true)
    setPaused(false)
  }, [stream, mimeType])

  const stopTake = useCallback(
    () =>
      new Promise(resolve => {
        const recorder = recorderRef.current
        if (!recorder || recorder.state === 'inactive') return resolve(null)
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: recorder.mimeType || mimeType || 'audio/webm' })
          setRecording(false)
          resolve(blob.size ? blob : null)
        }
        recorder.stop()
      }),
    [mimeType]
  )

  // Script mode: Space = next, R = redo, Esc = close
  const next = useCallback(async () => {
    if (!recording) return startTake()
    const blob = await stopTake()
    if (blob) setTakes(t => ({ ...t, [index]: blob }))
    if (index < blocks.length - 1) {
      setIndex(index + 1)
      startTake()
    }
  }, [recording, startTake, stopTake, index, blocks.length])

  const redo = useCallback(async () => {
    if (recording) await stopTake()
    setTakes(t => {
      const copy = { ...t }
      delete copy[index]
      return copy
    })
    startTake()
  }, [recording, stopTake, startTake, index])

  const pauseScript = useCallback(async () => {
    const blob = await stopTake()
    if (blob) setTakes(t => ({ ...t, [index]: blob }))
  }, [stopTake, index])

  const close = useCallback(async () => {
    const recorded = Object.keys(takes).length || recording || freeBlob.current
    // eslint-disable-next-line no-alert
    if (recorded && !window.confirm('Throw away this recording?')) return
    if (recording) await stopTake()
    onClose()
  }, [takes, recording, stopTake, onClose])

  useEffect(() => {
    if (!open || mode !== 'script') return undefined
    const onKey = event => {
      if (event.target.closest('input, textarea, button')) {
        if (event.key !== 'Escape') return
      }
      if (event.key === ' ') {
        event.preventDefault()
        next()
      } else if (event.key === 'r' || event.key === 'R') {
        event.preventDefault()
        redo()
      } else if (event.key === 'Escape') {
        close()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, mode, next, redo, close])

  const finishScript = async () => {
    try {
      let all = takes
      if (recording) {
        const blob = await stopTake()
        if (blob) all = { ...takes, [index]: blob }
      }
      const ordered = blocks.map((block, i) => (all[i] ? { blob: all[i], block } : null)).filter(Boolean)
      if (!ordered.length) return
      setBusy('Getting your recording ready…')
      const result = await joinTakes(ordered, { onStep: setBusy })
      onDone(result.file, { duration: result.duration, chapters: result.chapters, cues: result.cues, source: 'narration' })
    } catch (err) {
      console.error(err)
      setError('Couldn’t put the recording together in this browser. Try Chrome, Edge or Safari.')
      setBusy(null)
    }
  }

  // Free mode
  const freeToggle = async () => {
    const recorder = recorderRef.current
    if (!recording) {
      startTake()
      return
    }
    if (recorder.state === 'recording') {
      recorder.pause()
      setPaused(true)
    } else if (recorder.state === 'paused') {
      startedAt.current = Date.now() - elapsed
      recorder.resume()
      setPaused(false)
    }
  }

  const finishFree = async () => {
    const blob = await stopTake()
    if (!blob) return
    const ext = (blob.type.includes('mp4') && 'm4a') || (blob.type.includes('ogg') && 'ogg') || 'webm'
    onDone(new File([blob], `recording.${ext}`, { type: blob.type.split(';')[0] }), { source: 'recording' })
  }

  if (!open || typeof document === 'undefined') return null
  const recordedCount = Object.keys(takes).length
  const unsupported = typeof MediaRecorder === 'undefined'

  return createPortal(
    <div css={overlay} role="dialog" aria-modal="true" aria-label="Record an episode">
      <header css={css`display: flex; align-items: center; justify-content: space-between; gap: 1rem; height: var(--page-header-height, 3.25rem); padding: 0 0.5rem 0 1rem; background: var(--muted); border-bottom: 1px dashed var(--border-dashed);`}>
        <p css={css`margin: 0; font-size: 0.65rem; font-weight: 500; letter-spacing: 0.12em; text-transform: uppercase; color: var(--grey-3);`}>
          {mode === 'script' ? 'Read your post aloud' : mode === 'free' ? 'Record' : 'New recording'}
        </p>
        <button type="button" css={[button, css`padding: 0.45rem;`]} onClick={close} aria-label="Close the recorder">
          <CloseIcon />
        </button>
      </header>

      {unsupported ? (
        <div css={css`margin: auto; max-width: 28rem; padding: 2rem; text-align: center; color: var(--grey-3);`}>This browser can’t record audio. Try Chrome, Edge, Firefox or Safari.</div>
      ) : !mode ? (
        <div css={css`margin: auto; width: min(34rem, calc(100% - 2rem)); padding: 0.4rem; display: grid; gap: 0.4rem; background: var(--accent-bg-strong); border: 1px solid var(--border); border-radius: 10px;`}>
          <button type="button" onClick={() => setMode('script')} css={choiceCard}>
            <strong>Read my post</strong>
            <span>Your post appears paragraph by paragraph. Fluff a line? Press R and read just that paragraph again. Its headings become chapters and its text the transcript.</span>
          </button>
          <button type="button" onClick={() => setMode('free')} css={choiceCard}>
            <strong>Just talk</strong>
            <span>One recording you can pause and pick up again.</span>
          </button>
        </div>
      ) : micError ? (
        <div css={css`margin: auto; max-width: 28rem; padding: 2rem; text-align: center; color: var(--grey-3); line-height: 1.6;`}>{micError}</div>
      ) : busy ? (
        <div css={css`margin: auto; padding: 2rem; text-align: center; color: var(--grey-3);`} aria-live="polite">
          {busy}
        </div>
      ) : mode === 'script' ? (
        <div css={css`flex: 1; min-height: 0; display: grid; grid-template-columns: 15rem 1fr; @media (max-width: 760px) { grid-template-columns: 1fr; }`}>
          <ol
            data-lenis-prevent
            css={css`
              list-style: none;
              margin: 0;
              padding: 0.75rem 0.5rem;
              border-right: 1px dashed var(--border-dashed);
              overflow-y: auto;
              @media (max-width: 760px) {
                display: none;
              }
            `}
          >
            {blocks.map((block, i) => (
              <li key={i}>
                <button
                  type="button"
                  disabled={recording}
                  onClick={() => setIndex(i)}
                  css={css`
                    width: 100%;
                    display: flex;
                    gap: 0.5rem;
                    align-items: baseline;
                    text-align: left;
                    border: 0;
                    border-radius: 6px;
                    padding: 0.35rem 0.5rem;
                    font: inherit;
                    font-size: 0.75rem;
                    background: ${i === index ? 'var(--accent-soft)' : 'transparent'};
                    color: ${i === index ? 'var(--accent-foreground)' : 'var(--grey-3)'};
                    font-weight: ${block.kind === 'heading' ? 600 : 400};
                  `}
                >
                  <span aria-label={takes[i] ? 'Recorded' : 'Not recorded'} css={css`flex-shrink: 0; width: 0.8rem; color: var(--green);`}>
                    {takes[i] ? '✓' : ''}
                  </span>
                  <span css={css`overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`}>{block.text}</span>
                </button>
              </li>
            ))}
          </ol>
          <div data-lenis-prevent css={css`overflow-y: auto; padding: 2.5rem 1.5rem; display: flex; flex-direction: column; justify-content: center; max-width: 46rem; margin: 0 auto; width: 100%;`}>
            {index > 0 ? (
              <p css={css`margin: 0 0 1.25rem 0; font-family: 'Newsreader', Georgia, serif; font-size: 1.05rem; line-height: 1.6; color: var(--grey-3); opacity: 0.6;`}>{blocks[index - 1].text}</p>
            ) : null}
            <p
              aria-live="polite"
              css={css`
                margin: 0;
                font-family: ${blocks[index]?.kind === 'heading' ? "'Inter', sans-serif" : "'Newsreader', Georgia, serif"};
                font-weight: ${blocks[index]?.kind === 'heading' ? 600 : 400};
                font-size: clamp(1.35rem, 2.6vw, 1.9rem);
                line-height: 1.55;
                color: var(--grey-5);
              `}
            >
              {blocks[index]?.text}
            </p>
            {blocks[index + 1] ? (
              <p css={css`margin: 1.25rem 0 0 0; font-family: 'Newsreader', Georgia, serif; font-size: 1.05rem; line-height: 1.6; color: var(--grey-3); opacity: 0.6;`}>{blocks[index + 1].text}</p>
            ) : null}
          </div>
        </div>
      ) : (
        <div css={css`margin: auto; text-align: center; padding: 2rem;`}>
          <p css={css`margin: 0; font-size: 3rem; font-weight: 300; font-variant-numeric: tabular-nums; color: var(--grey-5);`}>{formatDuration(elapsed / 1000)}</p>
          <p css={css`margin: 0.5rem 0 0 0; font-size: 0.85rem; color: var(--grey-3);`}>{!recording ? 'Press Record when you’re ready.' : paused ? 'Paused' : 'Recording…'}</p>
        </div>
      )}

      {mode && !micError && !busy && !unsupported ? (
        <footer
          css={css`
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 0.75rem;
            flex-wrap: wrap;
            padding: 0.85rem 1rem calc(0.85rem + env(safe-area-inset-bottom));
            border-top: 1px dashed var(--border-dashed);
            background: var(--muted);
          `}
        >
          <div css={css`display: flex; align-items: center; gap: 0.75rem; font-size: 0.8rem; color: var(--grey-3); font-variant-numeric: tabular-nums;`}>
            {recording && !paused ? <span css={recordingDot} aria-hidden="true" /> : <MicIcon size={14} />}
            <LevelMeter level={stream ? level : 0} />
            {mode === 'script' ? (
              <span>
                {index + 1} / {blocks.length} · {recordedCount} recorded{recording ? ` · ${formatDuration(elapsed / 1000)}` : ''}
              </span>
            ) : null}
          </div>
          {error ? <span role="alert" css={css`color: #dc2626; font-size: 0.8rem;`}>{error}</span> : null}
          {mode === 'script' ? (
            <div css={css`display: flex; gap: 0.5rem; flex-wrap: wrap;`}>
              {recording ? (
                <button type="button" css={button} onClick={pauseScript}>
                  Pause
                </button>
              ) : null}
              <button type="button" css={button} onClick={redo} disabled={!stream} title="R">
                {recording ? 'Redo this paragraph' : takes[index] ? 'Record it again' : 'Record from here'}
              </button>
              {recording ? (
                <button type="button" css={primary} onClick={next} disabled={!stream} title="Space">
                  {index < blocks.length - 1 ? 'Next paragraph' : 'Done with the last one'}
                </button>
              ) : null}
              <button type="button" css={recording ? button : primary} onClick={finishScript} disabled={!recordedCount && !recording}>
                Use this recording
              </button>
            </div>
          ) : (
            <div css={css`display: flex; gap: 0.5rem;`}>
              <button type="button" css={recording ? button : primary} onClick={freeToggle} disabled={!stream}>
                {!recording ? 'Record' : paused ? 'Resume' : 'Pause'}
              </button>
              <button type="button" css={primary} onClick={finishFree} disabled={!recording}>
                Use this recording
              </button>
            </div>
          )}
        </footer>
      ) : null}
      {mode === 'script' && !busy ? (
        <p css={css`position: absolute; bottom: 5.25rem; left: 0; right: 0; text-align: center; font-size: 0.72rem; color: var(--grey-3); pointer-events: none; @media (max-width: 760px) { display: none; }`}>
          Space: next paragraph · R: redo · Esc: close
        </p>
      ) : null}
    </div>,
    document.body
  )
}

const choiceCard = css`
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  text-align: left;
  padding: 0.85rem 1rem;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--grey-1);
  box-shadow: var(--chord-shadow-sm);
  font: inherit;
  color: var(--grey-5);
  cursor: pointer;
  transition: border-color 150ms ease, background 150ms ease;
  strong {
    font-size: 0.875rem;
    font-weight: 500;
  }
  span {
    font-size: 0.78rem;
    color: var(--grey-3);
    line-height: 1.5;
  }
  &:hover {
    border-color: var(--grey-3);
    background: var(--accent-bg-strong);
  }
`
