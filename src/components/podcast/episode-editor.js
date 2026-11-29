/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import Link from 'next/link'
import { useEffect, useMemo, useRef, useState } from 'react'

import firebase, { firestore } from '../../lib/firebase'
import { authedFetch } from '../../lib/authed-fetch'
import {
  MAX_UPLOAD_BYTES,
  TRANSCRIBE_PART_SECONDS,
  chaptersFromText,
  cleanHttpsUrl,
  formatDuration,
  normalizeAudio,
  normalizeChapters,
  normalizeGuests,
  parseCloudinaryMedia,
  parseTimestamp,
  postAudio,
} from '../../lib/podcast'
import {
  MAX_TRANSCRIPT_CHARS,
  decodeCues,
  encodeCues,
  isTimed,
  parseEditableTranscript,
  parseTranscript,
  toEditableTranscript,
  transcriptWordCount,
} from '../../lib/podcast-transcript'
import { readMediaDuration, uploadEpisodeMedia } from '../../lib/podcast-upload'
import { DsTray, DsTile } from '../dashboard/ds-section'
import { DsInput, DsTextarea } from '../dashboard/ds-input'
import DsButton from '../dashboard/ds-button'
import DsSwitch from '../dashboard/ds-switch'
import { Segmented, UploadButton, iconButton } from '../dashboard/block-editor-kit'
import Recorder from './recorder'

/**
 * Podcasting in the post editor, in the editor's own two places:
 *
 *  - EpisodeAudio, in the writing column (next to Image and Voice): add the
 *    audio (upload, record, or link a file hosted elsewhere), hear it,
 *    replace or remove it. Adding audio turns the post into an episode.
 *  - EpisodeSettings, a "Podcast" section in the Post Settings sidebar
 *    (⌘B), laid out like Visibility: feed and email switches, the details
 *    podcast apps use, guests, the transcript and chapters.
 *
 * Everything saves as you go (post.audio), like the rest of the editor.
 */

const tileTitle = css`
  font-size: 0.85rem;
  font-weight: 500;
  color: var(--grey-5);
  margin: 0;
`

const tileHint = css`
  font-size: 0.72rem;
  color: var(--grey-3);
  margin: 0.15rem 0 0 0;
  line-height: 1.4;
`

const sidebarHeading = css`
  font-family: 'Inter', sans-serif;
  font-size: 0.625rem;
  font-weight: 500;
  color: var(--grey-3);
  text-transform: uppercase;
  letter-spacing: 0.12em;
  margin: 0;
  padding: 0 0.25rem;
`

const row = css`
  display: flex;
  align-items: center;
  gap: 0.4rem;
  flex-wrap: wrap;
`

const errorText = css`
  font-size: 0.72rem;
  color: #dc2626;
  margin: 0.4rem 0 0 0;
`

const textLink = css`
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  font-size: 0.75rem;
  color: var(--grey-3);
  cursor: pointer;
  text-decoration: none;
  &:hover {
    color: var(--accent-foreground);
  }
`

function postRef(id) {
  return firestore.collection('posts').doc(id)
}

function touch(fields) {
  return { ...fields, lastEdited: firebase.firestore.Timestamp.now() }
}

function Progress({ value, label, onCancel }) {
  return (
    <div>
      <div css={css`display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;`}>
        <span css={tileHint} aria-live="polite">
          {label}
        </span>
        {onCancel ? (
          <button type="button" css={textLink} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        css={css`margin-top: 0.45rem; height: 2px; border-radius: 2px; background: var(--border); overflow: hidden;`}
      >
        <div css={css`height: 100%; width: ${Math.max(2, Math.round(value * 100))}%; background: var(--grey-4); transition: width 200ms ease;`} />
      </div>
    </div>
  )
}

function SwitchTile({ title, hint, checked, onChange, disabled }) {
  return (
    <DsTile css={css`display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;`}>
      <div css={css`min-width: 0;`}>
        <p css={tileTitle}>{title}</p>
        <p css={tileHint}>{hint}</p>
      </div>
      <DsSwitch checked={checked} disabled={disabled} onChange={onChange} aria-label={title} />
    </DsTile>
  )
}

// ---------------------------------------------------------------------------
// The writing column

const ICONS = {
  upload: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 16V4" />
      <path d="M7.5 8.5 12 4l4.5 4.5" />
      <path d="M5 20h14" />
    </svg>
  ),
  record: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  ),
  link: (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
      <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
    </svg>
  ),
}

/**
 * The audio box above the title. Shown when the post has audio, or when the
 * writer pressed "Audio" (startOpen). onOpenSettings opens the sidebar.
 */
export default function EpisodeAudio({ post, userdata, contentHtml, audioRef, onDismiss, onOpenSettings, startOpen = false }) {
  const audio = postAudio(post)
  const fileInput = useRef(null)
  const controller = useRef(null)
  const [upload, setUpload] = useState(null)
  const [error, setError] = useState(null)
  const [choosing, setChoosing] = useState(startOpen && !audio)
  const [linkOpen, setLinkOpen] = useState(false)
  const [link, setLink] = useState('')
  const [recording, setRecording] = useState(false)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const show = userdata?.podcast || {}

  const save = async ({ file, url, extra }) => {
    setError(null)
    // Replacing keeps the details; timings belong to the old file unless the recording made new ones
    const keep = audio
      ? { season: audio.season, number: audio.number, episodeType: audio.episodeType, explicit: audio.explicit, inFeed: audio.inFeed, image: audio.image, guests: audio.guests, guid: audio.guid, date: audio.date }
      : {}
    const fromRecording = extra?.cues?.length
      ? { transcript: { cues: encodeCues(extra.cues), language: show.language || '', source: 'narration', updatedAt: Date.now() }, chapters: extra.chapters || [] }
      : {}
    try {
      let next
      if (url) {
        setUpload({ value: 0.5, label: 'Reading the file…' })
        next = { ...keep, url, duration: await readMediaDuration(url) }
      } else {
        controller.current = new AbortController()
        setUpload({ value: 0, label: `Uploading ${file.name}…` })
        const result = await uploadEpisodeMedia(file, {
          signal: controller.current.signal,
          onProgress: value => setUpload({ value, label: `Uploading ${file.name} · ${Math.round(value * 100)}%` }),
        })
        const duration = Math.round(result.duration || extra?.duration || 0) || (await readMediaDuration(result.url))
        next = { ...keep, ...fromRecording, url: result.url, size: result.bytes, duration, kind: result.isAudio ? 'audio' : 'video' }
      }
      await postRef(post.id).update(touch({ audio: normalizeAudio(next) }))
      // The server signs the file so the feed and player trust it (lib/podcast-trust.js)
      const signed = await authedFetch('/api/podcast/sign-audio', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ postId: post.id }),
      })
      if (!signed.ok) {
        const data = await signed.json().catch(() => ({}))
        throw new Error(data.error || 'The audio was saved, but couldn’t be confirmed. Try adding it again.')
      }
      setChoosing(false)
      setLinkOpen(false)
    } catch (err) {
      if (!err.cancelled) setError(err.message)
    } finally {
      setUpload(null)
      controller.current = null
    }
  }

  const pick = event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!/^(audio|video)\//.test(file.type) && !/\.(mp3|m4a|wav|aac|ogg|oga|opus|flac|webm|mp4|mov|m4v)$/i.test(file.name)) {
      setError('That isn’t an audio or video file.')
      return
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('That file is over 2 GB. Export it as an MP3 and try again.')
      return
    }
    save({ file })
  }

  const addLink = () => {
    const url = cleanHttpsUrl(link)
    if (!url) {
      setError('Paste a link that starts with https://')
      return
    }
    save({ url })
  }

  if (!audio && !choosing && !upload) return null

  const wrapper = css`
    margin: -1rem 0 2.25rem 0;
    font-family: 'Inter', sans-serif;
  `

  const chooser = (
    <div>
      <div css={row}>
        <DsButton variant="outline" onClick={() => fileInput.current?.click()}>
          {ICONS.upload}
          Upload
        </DsButton>
        <DsButton variant="outline" onClick={() => setRecording(true)}>
          {ICONS.record}
          Record
        </DsButton>
        <DsButton variant="outline" onClick={() => setLinkOpen(v => !v)}>
          {ICONS.link}
          Link
        </DsButton>
        <button type="button" css={[textLink, css`margin-left: 0.25rem;`]} onClick={() => (audio ? setChoosing(false) : onDismiss?.())}>
          {audio ? 'Keep the current audio' : 'Cancel'}
        </button>
      </div>
      {linkOpen ? (
        <div css={[row, css`margin-top: 0.6rem;`]}>
          <DsInput
            value={link}
            onChange={event => setLink(event.target.value)}
            placeholder="https://… an .mp3 or .m4a hosted elsewhere"
            aria-label="Link to the audio file"
            css={css`flex: 1; min-width: 14rem;`}
            onKeyDown={event => event.key === 'Enter' && addLink()}
          />
          <DsButton onClick={addLink}>Add</DsButton>
        </div>
      ) : null}
      <p css={[tileHint, css`margin-top: 0.6rem;`]}>
        {audio
          ? 'The new file replaces this one. Its details stay.'
          : 'With audio, this post becomes a podcast episode: it plays here, goes to Apple Podcasts and Spotify through your feed, and its email gets a Listen button. Record to read this post aloud, a paragraph at a time.'}
      </p>
      <input ref={fileInput} type="file" accept="audio/*,video/*,.mp3,.m4a,.wav,.aac,.ogg,.opus,.flac,.webm,.mp4,.mov" onChange={pick} hidden />
      <Recorder
        open={recording}
        scriptHtml={contentHtml}
        onClose={() => setRecording(false)}
        onDone={(file, extra) => {
          setRecording(false)
          save({ file, extra })
        }}
      />
    </div>
  )

  if (!audio || upload || choosing) {
    return (
      <section css={wrapper} aria-label="Audio">
        {upload ? <Progress value={upload.value} label={upload.label} onCancel={() => controller.current?.abort()} /> : chooser}
        {error ? <p css={errorText}>{error}</p> : null}
      </section>
    )
  }

  const facts = [
    audio.duration ? formatDuration(audio.duration) : null,
    audio.kind === 'video' ? 'video' : null,
    audio.inFeed ? (show.title ? `in ${show.title}` : 'in your podcast') : 'narration only',
    audio.transcript ? 'transcript' : null,
    audio.chapters.length ? `${audio.chapters.length} chapters` : null,
  ].filter(Boolean)

  return (
    <section css={wrapper} aria-label="Audio">
      <div
        css={css`
          border: 1px solid var(--border);
          border-radius: 8px;
          background: var(--accent-bg);
          padding: 0.6rem 0.75rem 0.55rem;
        `}
      >
        {audio.kind === 'video' ? (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <video ref={audioRef} src={audio.url} controls preload="metadata" css={css`width: 100%; max-height: 18rem; border-radius: 6px; background: #000; display: block;`} />
        ) : (
          // eslint-disable-next-line jsx-a11y/media-has-caption
          <audio ref={audioRef} src={audio.url} controls preload="metadata" css={css`width: 100%; height: 2.25rem; display: block;`} />
        )}
        <div css={css`display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; margin-top: 0.45rem; flex-wrap: wrap;`}>
          <span css={tileHint}>{facts.join(' · ')}</span>
          <div css={css`display: flex; gap: 0.85rem; align-items: center;`}>
            <button type="button" css={textLink} onClick={onOpenSettings}>
              Episode settings
            </button>
            <button type="button" css={textLink} onClick={() => setChoosing(true)}>
              Replace
            </button>
            {confirmRemove ? (
              <>
                <button
                  type="button"
                  css={[textLink, css`color: #e5484d;`]}
                  onClick={async () => {
                    await postRef(post.id).update(touch({ audio: null }))
                    setConfirmRemove(false)
                    onDismiss?.()
                  }}
                >
                  Remove the audio
                </button>
                <button type="button" css={textLink} onClick={() => setConfirmRemove(false)}>
                  Keep
                </button>
              </>
            ) : (
              <button type="button" css={textLink} onClick={() => setConfirmRemove(true)}>
                Remove
              </button>
            )}
          </div>
        </div>
      </div>
      {error ? <p css={errorText}>{error}</p> : null}
    </section>
  )
}

// ---------------------------------------------------------------------------
// The Post Settings sidebar

function TranscriptTile({ post, audio, onInsertNotes }) {
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState('')
  const fileInput = useRef(null)
  const cancelled = useRef(false)
  const cues = useMemo(() => (audio.transcript ? decodeCues(audio.transcript.cues) : []), [audio.transcript])
  const onBublr = Boolean(parseCloudinaryMedia(audio.url))
  const parts = Math.max(1, Math.ceil((audio.duration || 0) / TRANSCRIBE_PART_SECONDS))

  const save = async (list, source, language = '') => {
    const encoded = encodeCues(list)
    // Firestore counts bytes: keep room for the post itself
    if (new TextEncoder().encode(encoded).length > MAX_TRANSCRIPT_CHARS) throw new Error('That transcript is too long to keep with the episode.')
    await postRef(post.id).update(touch({ 'audio.transcript': { cues: encoded, language: language || audio.transcript?.language || '', source, updatedAt: Date.now() } }))
  }

  const post_ = (path, body) =>
    authedFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async res => ({ res, data: await res.json().catch(() => ({})) }))

  const make = async () => {
    setError(null)
    cancelled.current = false
    const all = []
    let language = ''
    try {
      for (let part = 0; part < parts; part++) {
        if (cancelled.current) return
        setBusy({ label: parts > 1 ? `Transcribing part ${part + 1} of ${parts}…` : 'Transcribing…', value: part / parts })
        let data
        for (let attempt = 0; ; attempt++) {
          const result = await post_('/api/podcast/transcribe', { postId: post.id, part, language, previous: all.slice(-3).map(c => c.text).join(' ') })
          data = result.data
          if (result.res.ok) break
          if (result.res.status === 503 && attempt < 4) {
            setBusy({ label: 'The audio is still being prepared. Trying again…', value: part / parts })
            await new Promise(resolve => setTimeout(resolve, 8000))
            continue
          }
          throw new Error(data.error || 'Transcription failed.')
        }
        all.push(...data.cues)
        language = data.language || language
      }
      if (!all.length) throw new Error('No speech was found in this audio.')
      await save(all, 'auto', language)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const upload = async event => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError(null)
    try {
      const list = parseTranscript(await file.text(), file.name || file.type)
      if (!list.length) throw new Error('Couldn’t find any text in that file.')
      await save(list, 'upload')
    } catch (err) {
      setError(err.message)
    }
  }

  const bringOver = async () => {
    setError(null)
    setBusy({ label: 'Fetching from your old host…', value: 0.5 })
    try {
      const { res, data } = await post_('/api/podcast/extras', { postId: post.id })
      if (!res.ok) throw new Error(data.error || 'Couldn’t fetch it.')
      const update = {}
      if (data.cues?.length) update['audio.transcript'] = { cues: encodeCues(data.cues), language: '', source: 'import', updatedAt: Date.now() }
      if (data.chapters?.length && !audio.chapters.length) update['audio.chapters'] = data.chapters
      await postRef(post.id).update(touch(update))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const notes = async () => {
    setError(null)
    setBusy({ label: 'Writing show notes from the transcript…', value: 0.5 })
    try {
      const { res, data } = await post_('/api/podcast/assist', { postId: post.id, kind: 'notes' })
      if (!res.ok) throw new Error(data.error || 'That didn’t work.')
      onInsertNotes?.(data.html)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const source = { auto: 'made by Bublr', upload: 'uploaded', edited: 'edited', import: 'from your old host', narration: 'from your post' }[audio.transcript?.source] || ''

  return (
    <DsTile>
      {busy ? (
        <Progress value={busy.value} label={busy.label} onCancel={() => (cancelled.current = true)} />
      ) : editing ? (
        <div>
          <p css={[tileHint, css`margin: 0 0 0.5rem 0;`]}>One line per timestamp. Start a line with “Name:” to show who’s speaking.</p>
          <DsTextarea value={draft} onChange={event => setDraft(event.target.value)} rows={12} aria-label="Edit the transcript" css={css`font-family: 'JetBrains Mono', ui-monospace, monospace; font-size: 0.7rem; line-height: 1.55;`} />
          <div css={[row, css`margin-top: 0.5rem;`]}>
            <DsButton
              size="sm"
              onClick={async () => {
                try {
                  const list = parseEditableTranscript(draft)
                  if (!list.length) throw new Error('The transcript is empty.')
                  await save(list, 'edited')
                  setEditing(false)
                } catch (err) {
                  setError(err.message)
                }
              }}
            >
              Save
            </DsButton>
            <DsButton size="sm" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </DsButton>
          </div>
        </div>
      ) : (
        <div>
          <p css={tileTitle}>Transcript</p>
          <p css={tileHint}>
            {cues.length
              ? `${transcriptWordCount(cues).toLocaleString()} words, ${source}. Readable under the show notes and sent to podcast apps.`
              : 'Makes the episode searchable and readable. Apple, Pocket Casts and others show it too.'}
          </p>
          <div css={[row, css`margin-top: 0.6rem;`]}>
            {onBublr && audio.duration ? (
              <DsButton size="sm" variant={cues.length ? 'outline' : 'default'} onClick={make}>
                {cues.length ? 'Make again' : 'Make one'}
              </DsButton>
            ) : null}
            {!cues.length && audio.transcriptUrl ? (
              <DsButton size="sm" onClick={bringOver}>
                Bring over
              </DsButton>
            ) : null}
            <DsButton size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              Upload
            </DsButton>
            {cues.length ? (
              <DsButton
                size="sm"
                variant="outline"
                onClick={() => {
                  setDraft(toEditableTranscript(cues))
                  setEditing(true)
                }}
              >
                Edit
              </DsButton>
            ) : null}
          </div>
          {cues.length ? (
            <div css={css`display: flex; gap: 0.85rem; margin-top: 0.55rem;`}>
              <button type="button" css={textLink} onClick={notes} title="A summary and the main points, added to the end of the post for you to edit">
                Draft show notes from it
              </button>
              <button type="button" css={textLink} onClick={() => postRef(post.id).update(touch({ 'audio.transcript': null }))}>
                Remove
              </button>
            </div>
          ) : !onBublr ? (
            <p css={[tileHint, css`margin-top: 0.5rem;`]}>Bublr transcribes files uploaded here. For this one, upload a VTT, SRT or text file.</p>
          ) : null}
          <input ref={fileInput} type="file" accept=".vtt,.srt,.txt,.json,.html,text/vtt,text/plain,application/json" onChange={upload} hidden />
        </div>
      )}
      {error ? <p css={errorText}>{error}</p> : null}
    </DsTile>
  )
}

function ChaptersTile({ post, audio, audioRef, contentHtml }) {
  const [list, setList] = useState(() => audio.chapters.map(c => ({ ...c, time: formatDuration(c.start) })))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const timer = useRef(null)
  const saved = JSON.stringify(audio.chapters)
  const lastWritten = useRef(saved)

  // Changed elsewhere (a suggestion, an import): show that
  useEffect(() => {
    if (saved !== lastWritten.current) {
      lastWritten.current = saved
      setList(audio.chapters.map(c => ({ ...c, time: formatDuration(c.start) })))
    }
  }, [saved, audio.chapters])

  const persist = next => {
    setList(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const chapters = normalizeChapters(next.map(c => ({ ...c, start: parseTimestamp(c.time) })), audio.duration)
      lastWritten.current = JSON.stringify(chapters)
      await postRef(post.id).update(touch({ 'audio.chapters': chapters }))
    }, 700)
  }
  useEffect(() => () => clearTimeout(timer.current), [])

  const addAtCurrent = () => {
    const at = audioRef?.current?.currentTime || 0
    const next = [...list, { start: at, time: formatDuration(at), title: '' }].sort((a, b) => parseTimestamp(a.time) - parseTimestamp(b.time))
    persist(next.length === 1 && at > 0 ? [{ start: 0, time: '0:00', title: 'Introduction' }, ...next] : next)
  }

  const fromNotes = () => {
    const found = chaptersFromText(contentHtml || '')
    if (!found.length) {
      setError('No timestamp lines (like “12:34 The interview”) in the post yet.')
      return
    }
    setError(null)
    persist(found.map(c => ({ ...c, time: formatDuration(c.start) })))
  }

  const suggest = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await authedFetch('/api/podcast/assist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ postId: post.id, kind: 'chapters' }) })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'That didn’t work.')
      persist(data.chapters.map(c => ({ ...c, time: formatDuration(c.start) })))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const starts = list.map(c => parseTimestamp(c.time))
  const problems = []
  if (list.length && starts[0] !== 0) problems.push('The first chapter should start at 0:00.')
  if (list.some(c => (c.title || '').length > 45)) problems.push('Apple shortens titles past 45 characters.')
  const timedTranscript = audio.transcript && isTimed(decodeCues(audio.transcript.cues))

  return (
    <DsTile>
      <p css={tileTitle}>Chapters</p>
      <p css={tileHint}>Listeners jump straight to a part, here and in Apple Podcasts, Spotify and Pocket Casts. Yours replace the ones apps guess.</p>
      {list.length ? (
        <div css={css`display: flex; flex-direction: column; gap: 0.35rem; margin-top: 0.6rem;`}>
          {list.map((chapter, i) => (
            <div key={i} css={css`display: flex; gap: 0.35rem; align-items: center;`}>
              <DsInput
                value={chapter.time}
                onChange={event => persist(list.map((c, j) => (j === i ? { ...c, time: event.target.value } : c)))}
                aria-label={`Chapter ${i + 1} start`}
                css={css`width: 4.4rem; flex-shrink: 0; font-variant-numeric: tabular-nums; padding: 0.4rem 0.5rem; font-size: 0.8rem;`}
              />
              <DsInput
                value={chapter.title}
                onChange={event => persist(list.map((c, j) => (j === i ? { ...c, title: event.target.value } : c)))}
                placeholder="Title"
                maxLength={120}
                aria-label={`Chapter ${i + 1} title`}
                css={css`flex: 1; min-width: 0; padding: 0.4rem 0.5rem; font-size: 0.8rem;`}
              />
              <button type="button" css={iconButton} aria-label={`Remove chapter ${i + 1}`} onClick={() => persist(list.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
          ))}
        </div>
      ) : null}
      <div css={[row, css`margin-top: 0.6rem;`]}>
        <DsButton size="sm" variant="outline" onClick={addAtCurrent} title="Where the audio above is paused">
          + At {formatDuration(audioRef?.current?.currentTime || 0)}
        </DsButton>
        <DsButton size="sm" variant="outline" onClick={fromNotes}>
          From the post’s timestamps
        </DsButton>
        {timedTranscript ? (
          <DsButton size="sm" variant="outline" onClick={suggest} disabled={busy}>
            {busy ? 'Reading…' : 'Suggest'}
          </DsButton>
        ) : null}
      </div>
      {problems.length ? <p css={[tileHint, css`margin-top: 0.5rem;`]}>{problems.join(' ')}</p> : null}
      {error ? <p css={errorText}>{error}</p> : null}
    </DsTile>
  )
}

function GuestsTile({ post, audio }) {
  const [list, setList] = useState(() => audio.guests)
  const timer = useRef(null)
  const persist = next => {
    setList(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => postRef(post.id).update(touch({ 'audio.guests': normalizeGuests(next) })), 700)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <DsTile>
      <p css={tileTitle}>Guests</p>
      <p css={tileHint}>Named on the episode page and in podcast apps. Names also help the transcript spell them right.</p>
      {list.map((guest, i) => (
        <div key={i} css={css`display: flex; flex-direction: column; gap: 0.3rem; margin-top: 0.6rem; padding-top: 0.6rem; border-top: 1px dashed var(--border-dashed);`}>
          <div css={css`display: flex; gap: 0.35rem; align-items: center;`}>
            <DsInput value={guest.name} onChange={event => persist(list.map((g, j) => (j === i ? { ...g, name: event.target.value } : g)))} placeholder="Name" maxLength={80} aria-label={`Guest ${i + 1} name`} css={css`flex: 1; padding: 0.4rem 0.5rem; font-size: 0.8rem;`} />
            <button type="button" css={iconButton} aria-label={`Remove guest ${i + 1}`} onClick={() => persist(list.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
          <DsInput value={guest.url || ''} onChange={event => persist(list.map((g, j) => (j === i ? { ...g, url: event.target.value } : g)))} placeholder="Link (optional)" aria-label={`Guest ${i + 1} link`} css={css`padding: 0.4rem 0.5rem; font-size: 0.8rem;`} />
          <Segmented
            label={`Guest ${i + 1} role`}
            value={guest.role || 'guest'}
            options={[
              { value: 'guest', label: 'Guest' },
              { value: 'cohost', label: 'Co-host' },
            ]}
            onChange={role => persist(list.map((g, j) => (j === i ? { ...g, role } : g)))}
          />
        </div>
      ))}
      <div css={css`margin-top: 0.6rem;`}>
        <DsButton size="sm" variant="outline" onClick={() => persist([...list, { name: '', url: '', role: 'guest' }])}>
          + Add a guest
        </DsButton>
      </div>
    </DsTile>
  )
}

export function EpisodeSettings({ post, userdata, audioRef, contentHtml, onInsertNotes }) {
  const audio = postAudio(post)
  if (!audio) return null
  const show = userdata?.podcast || {}
  const emailed = Boolean(post.newsletterSentAt)
  const update = fields => postRef(post.id).update(touch(fields))

  return (
    <>
      <section css={css`display: flex; flex-direction: column; gap: 0.5rem;`}>
        <h4 css={sidebarHeading}>Podcast</h4>
        <DsTray>
          <SwitchTile
            title="In your podcast feed"
            hint={audio.inFeed ? 'Goes to Apple Podcasts, Spotify and the other apps.' : 'Plays on this post only, like a narrated post.'}
            checked={audio.inFeed}
            onChange={value => update({ 'audio.inFeed': value })}
          />
          <SwitchTile
            title="Email to subscribers"
            hint={emailed ? 'Sent, with a Listen button.' : post.emailSubscribers === false ? 'Publishing won’t email anyone.' : 'On publish, with a Listen button.'}
            checked={post.emailSubscribers !== false}
            disabled={emailed}
            onChange={value => update({ emailSubscribers: value })}
          />
          <DsTile>
            <p css={tileTitle}>Episode</p>
            <div css={css`margin-top: 0.55rem;`}>
              <Segmented
                label="Episode type"
                value={audio.episodeType}
                options={[
                  { value: 'full', label: 'Full' },
                  { value: 'trailer', label: 'Trailer' },
                  { value: 'bonus', label: 'Bonus' },
                ]}
                onChange={value => update({ 'audio.episodeType': value })}
              />
            </div>
            <div css={css`display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem; margin-top: 0.6rem;`}>
              <label css={css`font-size: 0.72rem; color: var(--grey-3);`}>
                Season
                <DsInput type="number" min={1} defaultValue={audio.season || ''} onBlur={event => update({ 'audio.season': event.target.value ? Math.max(1, Math.round(Number(event.target.value))) : null })} css={css`margin-top: 0.25rem;`} />
              </label>
              <label css={css`font-size: 0.72rem; color: var(--grey-3);`}>
                Number
                <DsInput type="number" min={0} defaultValue={audio.number ?? ''} onBlur={event => update({ 'audio.number': event.target.value !== '' ? Math.max(0, Math.round(Number(event.target.value))) : null })} css={css`margin-top: 0.25rem;`} />
              </label>
            </div>
          </DsTile>
          <DsTile>
            <p css={tileTitle}>Explicit</p>
            <div css={css`margin-top: 0.55rem;`}>
              <Segmented
                label="Explicit content"
                value={audio.explicit === true ? 'yes' : audio.explicit === false ? 'no' : 'show'}
                options={[
                  { value: 'show', label: 'Like the show' },
                  { value: 'no', label: 'Clean' },
                  { value: 'yes', label: 'Explicit' },
                ]}
                onChange={value => update({ 'audio.explicit': value === 'yes' ? true : value === 'no' ? false : null })}
              />
            </div>
          </DsTile>
          <DsTile css={css`display: flex; align-items: center; justify-content: space-between; gap: 0.75rem;`}>
            <div css={css`min-width: 0;`}>
              <p css={tileTitle}>Artwork</p>
              <p css={tileHint}>{audio.image ? 'This episode has its own.' : 'Uses the show’s cover.'}</p>
            </div>
            <div css={css`display: flex; align-items: center; gap: 0.4rem;`}>
              {audio.image ? <img src={audio.image} alt="" width={32} height={32} css={css`width: 2rem; height: 2rem; border-radius: 6px; object-fit: cover;`} /> : null}
              <UploadButton accept="image/*" multiple={false} onUploaded={([file]) => update({ 'audio.image': file.url })}>
                {audio.image ? 'Change' : 'Add'}
              </UploadButton>
              {audio.image ? (
                <button type="button" css={iconButton} aria-label="Use the show’s cover" onClick={() => update({ 'audio.image': null })}>
                  ×
                </button>
              ) : null}
            </div>
          </DsTile>
          <DsTile>
            <label css={css`font-size: 0.72rem; color: var(--grey-3); display: block;`}>
              <span css={[tileTitle, css`display: block;`]}>Release date</span>
              <span css={[tileHint, css`display: block; margin-bottom: 0.4rem;`]}>For older episodes. New ones are dated when you publish.</span>
              <DsInput
                type="date"
                defaultValue={audio.date ? new Date(audio.date).toISOString().slice(0, 10) : ''}
                onBlur={event => {
                  const ms = event.target.value ? Date.parse(`${event.target.value}T12:00:00Z`) : 0
                  if (!Number.isNaN(ms) && ms <= Date.now() + 86400000) update({ 'audio.date': ms || 0 })
                }}
              />
            </label>
          </DsTile>
          {!show.title ? (
            <DsTile>
              <p css={tileHint}>
                Name your show and add its cover so podcast apps can list it:{' '}
                <Link href="/dashboard/settings/podcast">
                  <a css={css`color: var(--accent-foreground);`}>Podcast settings</a>
                </Link>
              </p>
            </DsTile>
          ) : null}
        </DsTray>
      </section>

      <section css={css`display: flex; flex-direction: column; gap: 0.5rem;`}>
        <h4 css={sidebarHeading}>Transcript & chapters</h4>
        <DsTray>
          <TranscriptTile post={post} audio={audio} onInsertNotes={onInsertNotes} />
          <ChaptersTile post={post} audio={audio} audioRef={audioRef} contentHtml={contentHtml} />
          <GuestsTile post={post} audio={audio} />
        </DsTray>
      </section>
    </>
  )
}
