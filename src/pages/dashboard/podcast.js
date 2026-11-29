/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import Link from 'next/link'
import { useRouter } from 'next/router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useCollectionData } from 'react-firebase-hooks/firestore'

import { firestore } from '../../lib/firebase'
import { authedFetch } from '../../lib/authed-fetch'
import { createPostForUser } from '../../lib/db'
import {
  LISTEN_LINKS,
  PODCAST_CATEGORIES,
  PODCAST_CATEGORY_TREE,
  cleanEmail,
  episodeDate,
  episodeLabel,
  formatDuration,
  humanDuration,
  normalizePodcast,
  plainText,
  podcastChecklist,
  podcastForSaving,
  postAudio,
  withPodcastEpisodes,
} from '../../lib/podcast'
import { APP_LABELS, combineStats, readStats } from '../../lib/podcast-stats'
import { decodeCues, toSrt, toVtt } from '../../lib/podcast-transcript'
import { createZip } from '../../lib/zip'
import { DsSection, DsTray, DsTile } from '../../components/dashboard/ds-section'
import { DsInput, DsTextarea, DsLabel, DsField } from '../../components/dashboard/ds-input'
import DsButton from '../../components/dashboard/ds-button'
import DsSwitch from '../../components/dashboard/ds-switch'
import PodcastBlock from '../../components/blocks/podcast-block'
import DiscSettings from '../../components/dashboard/disc-settings'
import { BlockStyles } from '../../components/blocks/tokens'
import { useSmoothScroll } from '../../components/smooth-scroll'
import { PODCAST_SECTION_EVENT, sectionFromHash, sectionScrollOffset } from '../../components/dashboard/podcast-sections'
import {
  BlockSettingsPage,
  CopyField,
  iconButton,
  LoadingContainer,
  SaveIndicator,
  Segmented,
  UploadButton,
  helpText,
  previewFrame,
  useAutosave,
  useCurrentUserDoc,
  withBlockLayout,
} from '../../components/dashboard/block-editor-kit'

/**
 * The podcast's home in the dashboard: the show, its episodes (posts with
 * audio) and how they're doing, getting it into Apple Podcasts and
 * Spotify, bringing a show over from another host, and taking it all with
 * you. Episodes themselves are written in the post editor. It sits in the
 * main sidebar under Posts, which lists these sections (podcast-sections.js);
 * each DsSection carries the matching id.
 */

const SITE = process.env.NEXT_PUBLIC_BASE_URL || 'https://bublr.life'

/* Two fields a row. Each field shares its row's tracks (subgrid), so a label
   with an "Optional" line under it doesn't push its box below its neighbour's. */
const twoCol = css`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  column-gap: 1rem;
  & > * {
    display: grid;
    grid-row: span 2;
    grid-template-rows: subgrid;
    align-content: start;
  }
  @media (max-width: 640px) {
    grid-template-columns: 1fr;
  }
`

/* The same box as DsInput: font, padding, border and height */
const selectStyle = css`
  display: block;
  width: 100%;
  height: calc(0.875rem * 1.4 + 1.1rem + 2px);
  font-family: 'Inter', sans-serif;
  font-size: 0.875rem;
  padding: 0 0.75rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--grey-1);
  color: var(--grey-4);
  cursor: pointer;
  transition: border-color 150ms ease, box-shadow 150ms ease;
  &:hover:not(:disabled):not(:focus) {
    border-color: var(--grey-3);
  }
  &:focus {
    outline: none;
    border-color: var(--accent-border);
    box-shadow: 0 0 0 3px var(--accent-soft);
  }
  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`

/* The browser's own jump to #section (a reload, a pasted link) lands under the sticky header too */
const sectionAnchors = css`
  & > section[id] {
    scroll-margin-top: calc(var(--page-header-height) + 20px);
  }
`

/* A switch and its words, centred on the height of the control beside it */
const switchRow = css`
  display: flex;
  align-items: center;
  gap: 0.6rem;
  min-height: 2.2rem;
`

const stepList = css`
  margin: 0.25rem 0 0 0;
  padding-left: 1.2rem;
  li {
    margin: 0.45rem 0;
  }
`

const LANGUAGES = [
  ['en', 'English'], ['es', 'Spanish'], ['fr', 'French'], ['de', 'German'], ['it', 'Italian'], ['pt', 'Portuguese'], ['nl', 'Dutch'],
  ['sv', 'Swedish'], ['no', 'Norwegian'], ['da', 'Danish'], ['fi', 'Finnish'], ['pl', 'Polish'], ['ru', 'Russian'], ['uk', 'Ukrainian'],
  ['tr', 'Turkish'], ['el', 'Greek'], ['ar', 'Arabic'], ['he', 'Hebrew'], ['hi', 'Hindi'], ['bn', 'Bengali'], ['ta', 'Tamil'],
  ['te', 'Telugu'], ['ml', 'Malayalam'], ['mr', 'Marathi'], ['ur', 'Urdu'], ['id', 'Indonesian'], ['ms', 'Malay'], ['vi', 'Vietnamese'],
  ['th', 'Thai'], ['ja', 'Japanese'], ['ko', 'Korean'], ['zh', 'Chinese'], ['tl', 'Filipino'], ['sw', 'Swahili'], ['fa', 'Persian'],
]

function measureImage(url) {
  return new Promise(resolve => {
    if (!url) return resolve(null)
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => resolve(null)
    img.src = url
  })
}

function download(bytes, name, type = 'application/zip') {
  const blob = new Blob([bytes], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

// --- episodes (rows like the Music page's picks)

const rowText = css`
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  font-size: 0.82rem;
  line-height: 1.35;
  color: var(--grey-4);
  span {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  span + span {
    color: var(--grey-3);
    font-size: 0.75rem;
  }
`

// The Subscribers page's table
const tableStyle = css`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
  th {
    text-align: left;
    font-weight: 500;
    font-size: 0.72rem;
    color: var(--grey-3);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    padding: 0.5rem 0;
    border-bottom: 1px dashed var(--border-dashed);
  }
  td {
    padding: 0.6rem 0;
    border-bottom: 1px dashed var(--border-dashed);
    color: var(--grey-4);
    vertical-align: top;
  }
  th + th,
  td + td {
    text-align: right;
    padding-left: 1rem;
    color: var(--grey-3);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
`

function EpisodeList({ episodes, username, user, cover }) {
  const router = useRouter()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState(null)

  const newEpisode = async () => {
    setCreating(true)
    setError(null)
    try {
      const id = await createPostForUser(user.id)
      router.push(`/dashboard/${id}?episode=1`)
    } catch (err) {
      setError('Couldn’t start a new episode. Try again.')
      setCreating(false)
    }
  }

  return (
    <DsSection
      id="episodes"
      title="Episodes"
      description="Every episode is a post: the post is its show notes and its page, and publishing it emails your subscribers with a Listen button. Any post can get audio from the editor (the Audio button)."
      action={
        <DsButton size="sm" variant="outline" onClick={newEpisode} disabled={creating}>
          {creating ? 'Opening…' : '+ New episode'}
        </DsButton>
      }
    >
      {error ? <p css={[helpText, css`color: #dc2626; margin-bottom: 0.5rem;`]}>{error}</p> : null}
      {episodes.length ? (
        <DsTray>
          {episodes.map(({ post, audio, date, stats }) => {
            const title = plainText(post.title) || 'Untitled episode'
            const meta = [
              !post.published ? 'Draft' : !audio.inFeed ? 'Narration' : null,
              post.published && date ? new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : null,
              humanDuration(audio.duration),
              episodeLabel(audio),
              post.published ? `${stats.downloads.toLocaleString()} ${stats.downloads === 1 ? 'listen' : 'listens'}` : null,
            ].filter(Boolean)
            const art = audio.image || cover
            return (
              <DsTile key={post.id} css={css`padding: 0.5rem 0.75rem;`}>
                <div css={css`display: flex; align-items: center; gap: 0.75rem;`}>
                  {art ? (
                    <img src={art} alt="" css={css`width: 36px; height: 36px; object-fit: cover; background: var(--accent-bg-strong); flex-shrink: 0;`} />
                  ) : (
                    <span aria-hidden="true" css={css`width: 36px; height: 36px; flex-shrink: 0; background: var(--accent-bg-strong); display: inline-flex; align-items: center; justify-content: center; font-size: 0.9rem;`}>
                      🎙️
                    </span>
                  )}
                  <span css={rowText}>
                    <span>{title}</span>
                    <span>{meta.join(' · ')}</span>
                  </span>
                  <Link href={`/dashboard/${post.id}`}>
                    <a css={[iconButton, css`text-decoration: none;`]} aria-label={`Edit ${title}`} title="Edit">
                      ✎
                    </a>
                  </Link>
                  {post.published && username ? (
                    <a href={`/${username}/${post.slug || post.id}`} target="_blank" rel="noreferrer" css={[iconButton, css`text-decoration: none;`]} aria-label={`Open ${title}`} title="Open">
                      ↗
                    </a>
                  ) : null}
                </div>
              </DsTile>
            )
          })}
        </DsTray>
      ) : (
        <p css={helpText}>No episodes yet. Start one here, or open any post and press Audio to upload, record or read it aloud.</p>
      )}
    </DsSection>
  )
}

function StatsSection({ episodes }) {
  const live = useMemo(() => episodes.filter(e => e.post.published), [episodes])
  const [days, setDays] = useState(30)
  const combined = useMemo(() => combineStats(live.map(e => e.post.podcastStats), { days }), [live, days])
  if (!live.length) {
    return (
      <DsSection id="listens" title="Listens">
        <p css={helpText}>Once an episode is published, its listens show up here: downloads from podcast apps and plays on Bublr.</p>
      </DsSection>
    )
  }
  const inPeriod = stats => combined.series.reduce((sum, d) => sum + (stats.days[d.day] || 0), 0)
  const exportCsv = () => {
    const lines = [['episode', 'published', 'downloads_all_time', ...combined.series.map(d => d.day)].join(',')]
    for (const e of live) {
      const stats = readStats(e.post.podcastStats)
      const title = `"${(plainText(e.post.title) || 'Untitled').replace(/"/g, '""')}"`
      lines.push([title, e.date ? new Date(e.date).toISOString().slice(0, 10) : '', stats.downloads, ...combined.series.map(d => stats.days[d.day] || 0)].join(','))
    }
    download(new TextEncoder().encode(lines.join('\n')), 'podcast-downloads.csv', 'text/csv')
  }
  return (
    <DsSection
      id="listens"
      title="Listens"
      description="Downloads from podcast apps and plays on Bublr, counted once per listener per episode per day. Bots and the quick checks apps make before playing don’t count, and no IP addresses are kept."
      action={
        <Segmented
          label="Period"
          value={days}
          options={[
            { value: 7, label: '7 days' },
            { value: 30, label: '30 days' },
            { value: 90, label: '90 days' },
          ]}
          onChange={setDays}
        />
      }
    >
      <p css={[helpText, css`margin-bottom: 0.75rem; font-variant-numeric: tabular-nums;`]}>
        <b css={css`color: var(--grey-5); font-weight: 500;`}>{combined.lastPeriod.toLocaleString()}</b> in the last {days} days ·{' '}
        <b css={css`color: var(--grey-5); font-weight: 500;`}>{combined.downloads.toLocaleString()}</b> all time
      </p>
      <table css={tableStyle}>
        <thead>
          <tr>
            <th>Episode</th>
            <th>{days} days</th>
            <th>All time</th>
          </tr>
        </thead>
        <tbody>
          {live.map(({ post, stats }) => (
            <tr key={post.id}>
              <td>{plainText(post.title) || 'Untitled episode'}</td>
              <td>{inPeriod(stats).toLocaleString()}</td>
              <td>{stats.downloads.toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {combined.apps.length ? (
        <table css={[tableStyle, css`margin-top: 1.25rem;`]}>
          <thead>
            <tr>
              <th>Where people listen</th>
              <th>All time</th>
            </tr>
          </thead>
          <tbody>
            {combined.apps.slice(0, 8).map(app => (
              <tr key={app.key}>
                <td>{APP_LABELS[app.key] || app.label}</td>
                <td>{app.downloads.toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      <div css={css`display: flex; justify-content: space-between; align-items: center; gap: 0.75rem; flex-wrap: wrap; margin-top: 1rem;`}>
        <span css={helpText}>For numbers anyone can check, turn on OP3 under Advanced.</span>
        <DsButton size="sm" variant="outline" onClick={exportCsv}>
          Download CSV
        </DsButton>
      </div>
    </DsSection>
  )
}

// --- import

function ImportShow({ onImported }) {
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(null)
  const [error, setError] = useState(null)
  const [found, setFound] = useState(null)
  const [done, setDone] = useState(null)

  const preview = async () => {
    setBusy('Reading your feed…')
    setError(null)
    setFound(null)
    setDone(null)
    try {
      const response = await authedFetch('/api/podcast/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Couldn’t read that feed.')
      setFound(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  const commit = async () => {
    setBusy(`Bringing over ${found.episodeCount} episodes…`)
    setError(null)
    try {
      const response = await authedFetch('/api/podcast/import-commit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url, show: true }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'The import didn’t finish.')
      setDone(data)
      setFound(null)
      onImported?.(data)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(null)
    }
  }

  return (
    <div>
      <div css={css`display: flex; gap: 0.5rem; flex-wrap: wrap;`}>
        <DsInput
          value={url}
          onChange={event => setUrl(event.target.value)}
          placeholder="https://feeds.example.com/your-show.xml"
          aria-label="Your podcast’s feed address"
          css={css`flex: 1; min-width: 220px;`}
          onKeyDown={event => {
            if (event.key === 'Enter' && url.trim()) preview()
          }}
        />
        <DsButton onClick={preview} disabled={!url.trim() || Boolean(busy)}>
          {busy && !found ? 'Reading…' : 'Find episodes'}
        </DsButton>
      </div>
      {error ? <p css={[helpText, css`margin-top: 0.5rem; color: #dc2626;`]}>{error}</p> : null}
      {found ? (
        <div css={css`margin-top: 0.75rem; padding: 0.85rem; border-radius: 8px; border: 1px solid var(--accent-border); background: var(--accent-soft);`}>
          <div css={css`display: flex; gap: 0.75rem; align-items: center;`}>
            {found.show.cover ? <img src={found.show.cover} alt="" width={48} height={48} css={css`border-radius: 8px; object-fit: cover;`} /> : null}
            <div css={css`flex: 1; min-width: 0; font-size: 0.82rem; color: var(--grey-4); line-height: 1.5;`}>
              Found <b>{found.show.title || 'your show'}</b>: {found.episodeCount} {found.episodeCount === 1 ? 'episode' : 'episodes'}
              {found.withTranscripts ? `, ${found.withTranscripts} with transcripts` : ''}
              {found.withChapters ? `, ${found.withChapters} with chapters` : ''}.
            </div>
          </div>
          {found.movedTo ? <p css={[helpText, css`margin: 0.5rem 0 0 0; color: #b45309;`]}>This feed says the show has moved to {found.movedTo}. Import from there instead if that’s newer.</p> : null}
          <ul css={[helpText, stepList, css`margin-top: 0.5rem;`]}>
            <li>Each episode becomes a published post with its show notes and original date. Nobody is emailed about them.</li>
            <li>The audio stays where it is now. Episodes keep their IDs, so apps won’t show them twice when you move the feed.</li>
            <li>Show details fill in only what you haven’t set here.</li>
          </ul>
          <div css={css`margin-top: 0.6rem; display: flex; gap: 0.5rem;`}>
            <DsButton size="sm" variant="accent" onClick={commit} disabled={Boolean(busy)}>
              {busy || `Bring over ${found.episodeCount} episodes`}
            </DsButton>
            <DsButton size="sm" variant="ghost" onClick={() => setFound(null)}>
              Cancel
            </DsButton>
          </div>
        </div>
      ) : null}
      {done ? (
        <div css={css`margin-top: 0.75rem; padding: 0.85rem; border-radius: 8px; border: 1px solid var(--border); background: var(--accent-bg);`}>
          <p css={css`margin: 0; font-size: 0.85rem; color: var(--grey-5);`}>
            Brought over {done.imported} {done.imported === 1 ? 'episode' : 'episodes'}
            {done.skipped ? ` (${done.skipped} were already here)` : ''}.
          </p>
          <p css={[helpText, css`margin: 0.4rem 0 0 0;`]}>Last step, so your listeners come along: at your old host, redirect the feed to the address below (usually called “301 redirect” or “move podcast”). Apple, Spotify and the other apps follow it within a few days, and nobody has to resubscribe.</p>
        </div>
      ) : null}
    </div>
  )
}

// --- export

function ExportShow({ user, show, episodes }) {
  const [busy, setBusy] = useState(false)
  const run = () => {
    setBusy(true)
    try {
      const files = []
      const list = episodes.map(({ post, audio, date }) => {
        const slug = post.slug || post.id
        const cues = audio.transcript ? decodeCues(audio.transcript.cues) : []
        if (cues.length) {
          files.push({ name: `transcripts/${slug}.vtt`, data: toVtt(cues) })
          files.push({ name: `transcripts/${slug}.srt`, data: toSrt(cues) })
        }
        return {
          title: plainText(post.title),
          published: post.published === true,
          date: date ? new Date(date).toISOString() : null,
          page: post.published ? `${SITE}/${user.name}/${slug}` : null,
          audio: audio.url,
          bytes: audio.size,
          duration: audio.duration,
          season: audio.season,
          episode: audio.number,
          type: audio.episodeType,
          guid: audio.guid || `bublr-${post.id}`,
          chapters: audio.chapters,
          guests: audio.guests,
          transcript: cues.length ? `transcripts/${slug}.vtt` : null,
          showNotesHtml: post.content || '',
        }
      })
      files.unshift({ name: 'podcast.json', data: JSON.stringify({ exportedFrom: `${SITE}/${user.name}`, feed: `${SITE}/${user.name}/podcast.xml`, show, episodes: list }, null, 2) })
      download(createZip(files), `${user.name || 'podcast'}-podcast.zip`)
    } finally {
      setBusy(false)
    }
  }
  return (
    <DsButton size="sm" variant="outline" onClick={run} disabled={busy || !episodes.length}>
      Download your podcast (.zip)
    </DsButton>
  )
}

// --- the page

/**
 * Takes the reader to a section: from the address (#episodes, also when
 * arriving from another page) and from the sidebar's sub-links. `reveal`
 * runs first, so a folded section (Advanced) is open when we get there.
 * `ready` says the page has its content (episodes included), so the
 * sections are where they'll stay.
 */
function usePodcastSectionLinks(reveal, ready) {
  const router = useRouter()
  const lenis = useSmoothScroll()

  const show = (id, { smooth = true, updateAddress = false } = {}) => {
    reveal(id)
    // A frame later, once the section has unfolded
    requestAnimationFrame(() => {
      const el = document.getElementById(id)
      if (!el) return
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - sectionScrollOffset())
      if (smooth && lenis) {
        // Lenis caches the page height; unfolding Advanced just changed it
        lenis.resize()
        lenis.scrollTo(top, { duration: 1, easing: t => Math.min(1, 1.001 - Math.pow(2, -10 * t)) })
      } else {
        window.scrollTo({ top, behavior: smooth ? 'smooth' : 'auto' })
      }
    })
    if (updateAddress) {
      // Keep Next's own history entry, with the new hash, so Back and reloads still work
      const as = `${window.location.pathname}${window.location.search}#${id}`
      window.history.replaceState({ ...(window.history.state || {}), as }, '', as)
    }
  }
  const showRef = useRef(show)
  showRef.current = show

  useEffect(() => {
    const onSidebar = event => {
      const id = sectionFromHash(event.detail)
      if (id) showRef.current(id, { updateAddress: true })
    }
    // A plain #link: Next has jumped there already; this unfolds and clears the sticky header
    const onHash = url => {
      const id = sectionFromHash(url.split('#')[1])
      if (id) showRef.current(id, { smooth: false })
    }
    window.addEventListener(PODCAST_SECTION_EVENT, onSidebar)
    router.events.on('hashChangeComplete', onHash)
    return () => {
      window.removeEventListener(PODCAST_SECTION_EVENT, onSidebar)
      router.events.off('hashChangeComplete', onHash)
    }
  }, [router])

  // Arriving with a hash: once everything is in, after the page-change fade has settled
  const arrived = useRef(false)
  useEffect(() => {
    if (!ready || arrived.current) return undefined
    arrived.current = true
    const id = sectionFromHash(window.location.hash)
    if (!id) return undefined
    const timer = setTimeout(() => showRef.current(id, { smooth: false }), 250)
    return () => clearTimeout(timer)
  }, [ready])
}

function PodcastEditor({ user }) {
  const [podcast, setPodcast] = useState(() => normalizePodcast(user.podcast))
  const [sectionTitle, setSectionTitle] = useState(user.podcastSectionTitle || '')
  const [email, setEmail] = useState(user.podcastEmail || '')
  const [coverSize, setCoverSize] = useState(null)
  const [advanced, setAdvanced] = useState(false)

  const [posts, postsLoading] = useCollectionData(firestore.collection('posts').where('author', '==', user.id), { idField: 'id' })

  // Saved through the server, which signs the settings the feed must trust
  const status = useAutosave({ podcast, sectionTitle, email }, async value => {
    const response = await authedFetch('/api/podcast/show', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ podcast: podcastForSaving(value.podcast), podcastEmail: cleanEmail(value.email) || '', sectionTitle: value.sectionTitle }),
    })
    if (!response.ok) throw new Error('Saving the podcast failed')
  })

  useEffect(() => {
    let alive = true
    measureImage(podcast.cover).then(size => alive && setCoverSize(size))
    return () => {
      alive = false
    }
  }, [podcast.cover])


  const setShow = change => setPodcast(current => ({ ...current, ...change }))
  const setLinks = change => setPodcast(current => ({ ...current, links: { ...current.links, ...change } }))

  const episodes = useMemo(
    () =>
      (posts || [])
        .map(post => ({ post, audio: postAudio(post) }))
        .filter(e => e.audio)
        .map(e => ({ ...e, date: episodeDate(e.post, e.audio), stats: readStats(e.post.podcastStats) }))
        .sort((a, b) => Number(a.post.published) - Number(b.post.published) || b.date - a.date),
    [posts]
  )
  const liveCount = episodes.filter(e => e.post.published && e.audio.inFeed).length
  const checklist = podcastChecklist({ podcast, email, episodeCount: liveCount, coverSize })
  const feedUrl = user.name ? `${SITE}/${user.name}/podcast.xml` : ''
  const preview = useMemo(() => withPodcastEpisodes(podcast, posts || []), [podcast, posts])
  const subcategories = PODCAST_CATEGORY_TREE[podcast.category] || []

  usePodcastSectionLinks(id => {
    if (id === 'advanced') setAdvanced(true)
  }, !postsLoading)

  return (
    <div css={sectionAnchors}>
      <BlockStyles />
      <DsSection
        id="show"
        title="Your show"
        description="The podcast on your profile, with a player anyone can use and its own feed for Apple Podcasts, Spotify and every other app."
        action={<SaveIndicator status={status} />}
      >
        <div css={css`display: flex; gap: 1rem; align-items: flex-start; flex-wrap: wrap;`}>
          <div css={css`display: flex; flex-direction: column; gap: 0.4rem; align-items: center;`}>
            <div
              css={css`
                width: 112px;
                height: 112px;
                border-radius: 14px;
                overflow: hidden;
                border: 1px dashed var(--border-dashed);
                background: var(--accent-bg);
                display: flex;
                align-items: center;
                justify-content: center;
                font-size: 2rem;
              `}
            >
              {podcast.cover ? <img src={podcast.cover} alt="Show cover" css={css`width: 100%; height: 100%; object-fit: cover;`} /> : <span aria-hidden="true">🎙️</span>}
            </div>
            <UploadButton accept="image/*" multiple={false} onUploaded={([upload]) => setShow({ cover: upload.url })}>
              {podcast.cover ? 'Change cover' : 'Add cover'}
            </UploadButton>
            {coverSize ? (
              <span css={[helpText, css`font-size: 0.68rem; color: ${coverSize.width >= 1400 && coverSize.height >= 1400 ? 'var(--grey-3)' : '#b45309'};`]}>
                {coverSize.width} × {coverSize.height}
              </span>
            ) : null}
          </div>
          <div css={css`flex: 1; min-width: 240px;`}>
            <DsField css={css`margin-top: 0;`}>
              <DsLabel htmlFor="podcast-title">Show name</DsLabel>
              <DsInput id="podcast-title" value={podcast.title} maxLength={120} placeholder={`${user.displayName || user.name}'s podcast`} onChange={event => setShow({ title: event.target.value })} />
            </DsField>
            <DsField>
              <DsLabel htmlFor="podcast-description">What it’s about</DsLabel>
              <DsTextarea id="podcast-description" rows={3} maxLength={4000} value={podcast.description} placeholder="Two friends talk about…" onChange={event => setShow({ description: event.target.value })} />
            </DsField>
          </div>
        </div>
        <div css={twoCol}>
          <DsField>
            <DsLabel htmlFor="podcast-author" hint="Optional">Hosted by</DsLabel>
            <DsInput id="podcast-author" value={podcast.author} maxLength={120} placeholder={user.displayName || ''} onChange={event => setShow({ author: event.target.value })} />
          </DsField>
          <DsField>
            <DsLabel htmlFor="podcast-language">Language</DsLabel>
            <select id="podcast-language" css={selectStyle} value={podcast.language} onChange={event => setShow({ language: event.target.value })}>
              {LANGUAGES.map(([code, name]) => (
                <option key={code} value={code}>
                  {name}
                </option>
              ))}
            </select>
          </DsField>
          <DsField>
            <DsLabel htmlFor="podcast-category">Category</DsLabel>
            <select id="podcast-category" css={selectStyle} value={podcast.category} onChange={event => setShow({ category: event.target.value, subcategory: '' })}>
              {PODCAST_CATEGORIES.map(category => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </DsField>
          <DsField>
            <DsLabel htmlFor="podcast-subcategory" hint="Optional">More specifically</DsLabel>
            <select id="podcast-subcategory" css={selectStyle} value={podcast.subcategory} disabled={!subcategories.length} onChange={event => setShow({ subcategory: event.target.value })}>
              <option value="">{subcategories.length ? 'None' : 'No subcategories'}</option>
              {subcategories.map(sub => (
                <option key={sub} value={sub}>
                  {sub}
                </option>
              ))}
            </select>
          </DsField>
          <DsField>
            <DsLabel>Episodes are</DsLabel>
            <div css={switchRow}>
              <Segmented
                label="Show type"
                value={podcast.type}
                options={[
                  { value: 'episodic', label: 'Stand-alone' },
                  { value: 'serial', label: 'A series, in order' },
                ]}
                onChange={type => setShow({ type })}
              />
            </div>
          </DsField>
          <DsField>
            <DsLabel>Explicit language</DsLabel>
            <div css={switchRow}>
              <DsSwitch checked={podcast.explicit} onChange={explicit => setShow({ explicit })} aria-label="Contains explicit language" />
              <span css={helpText}>{podcast.explicit ? 'Marked explicit' : 'Clean'} (each episode can say otherwise)</span>
            </div>
          </DsField>
          <DsField>
            <DsLabel htmlFor="podcast-section-title" hint="Optional">Section title on your profile</DsLabel>
            <DsInput id="podcast-section-title" value={sectionTitle} maxLength={40} placeholder="Podcast" onChange={event => setSectionTitle(event.target.value)} />
          </DsField>
          <DsField>
            <DsLabel htmlFor="podcast-copyright" hint="Optional">Copyright</DsLabel>
            <DsInput id="podcast-copyright" value={podcast.copyright} maxLength={200} placeholder={`© ${new Date().getFullYear()} ${user.displayName || user.name}`} onChange={event => setShow({ copyright: event.target.value })} />
          </DsField>
        </div>
        <DsField>
          <DsLabel>On your profile</DsLabel>
          <DiscSettings value={podcast.disc} onChange={disc => setShow({ disc })} artLabel="Episode art" sampleArt={podcast.cover} />
        </DsField>
      </DsSection>

      <EpisodeList episodes={episodes} username={user.name} user={user} cover={podcast.cover} />

      <StatsSection episodes={episodes} />

      <DsSection id="get-listed" title="Get it on Apple Podcasts and Spotify" description="Your podcast has its own feed. Give it to each app once, and every new episode reaches them by itself.">
        <DsTray>
          <DsTile>
            <p css={css`margin: 0 0 0.5rem 0; font-size: 0.85rem; font-weight: 500; color: var(--grey-5);`}>{checklist.ready ? 'Ready for the podcast apps' : 'Before you submit'}</p>
            <ul css={css`list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 0.35rem;`}>
              {checklist.items.map(item => (
                <li key={item.id} css={css`display: flex; gap: 0.5rem; font-size: 0.8rem; line-height: 1.45;`}>
                  <span aria-hidden="true" css={css`width: 1rem; flex-shrink: 0; color: ${item.ok ? 'var(--green)' : item.required ? '#b45309' : 'var(--grey-3)'};`}>
                    {item.ok ? '✓' : item.required ? '○' : '·'}
                  </span>
                  <span css={css`color: ${item.ok ? 'var(--grey-3)' : 'var(--grey-4)'};`}>
                    {item.label}
                    {!item.ok ? <span css={css`display: block; color: var(--grey-3); font-size: 0.75rem;`}>{item.hint}</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </DsTile>
          <DsTile>
            <DsField css={css`margin: 0;`}>
              <DsLabel htmlFor="podcast-email">Owner email</DsLabel>
              <DsInput id="podcast-email" type="email" value={email} placeholder={user.email || 'you@example.com'} onChange={event => setEmail(event.target.value)} />
            </DsField>
            <p css={[helpText, css`margin-top: 0.35rem;`]}>Spotify and YouTube send a code here to confirm the show is yours. It’s in your public feed; once you’re listed you can remove it.</p>
          </DsTile>
          <DsTile>
            {liveCount && feedUrl ? (
              <>
                <CopyField value={feedUrl} />
                <ol css={[helpText, stepList]}>
                  <li>
                    <b>Apple Podcasts</b>: open <a href="https://podcastsconnect.apple.com" target="_blank" rel="noreferrer">Podcasts Connect</a>, choose “New Show”, then “Add a show with an RSS feed”, and paste the address.
                  </li>
                  <li>
                    <b>Spotify</b>: open <a href="https://creators.spotify.com" target="_blank" rel="noreferrer">Spotify for Creators</a>, choose “Find an existing show”, paste the address, then enter the code Spotify emails you.
                  </li>
                  <li>
                    <b>YouTube and YouTube Music</b>: in <a href="https://studio.youtube.com" target="_blank" rel="noreferrer">YouTube Studio</a>, open Content → Podcasts → “Submit RSS feed”.
                  </li>
                  <li>
                    <b>Everything else</b> (Overcast, Pocket Casts, Podcast Addict, Fountain and more): <a href={`https://podcastindex.org/add?feed=${encodeURIComponent(feedUrl)}`} target="_blank" rel="noreferrer">add it to Podcast Index</a>. Most apps find shows there. Amazon Music takes shows at <a href="https://podcasters.amazon.com" target="_blank" rel="noreferrer">podcasters.amazon.com</a>.
                  </li>
                  <li>Once they list it, paste the links below so people can follow along there.</li>
                </ol>
              </>
            ) : (
              <p css={helpText}>Publish your first episode and your feed address shows up here.</p>
            )}
          </DsTile>
          <DsTile>
            <div css={twoCol}>
              {LISTEN_LINKS.map(({ key, label }) => (
                <DsField key={key} css={css`margin-top: 0.25rem;`}>
                  <DsLabel htmlFor={`podcast-${key}`} hint="Optional">
                    {label} link
                  </DsLabel>
                  <DsInput id={`podcast-${key}`} value={podcast.links[key] || ''} placeholder="https://…" onChange={event => setLinks({ [key]: event.target.value })} />
                </DsField>
              ))}
            </div>
          </DsTile>
        </DsTray>
      </DsSection>

      <DsSection id="import" title="Already have a podcast?" description="Paste its feed address (your host shows it, often under “RSS”). Every episode comes over as a post, with its notes, date, transcript and chapters links; the audio stays where it is.">
        <ImportShow
          onImported={data => {
            // The server filled in the show; take it, so autosave doesn't write the old one back
            if (data.show) setPodcast(normalizePodcast(data.show))
          }}
        />
      </DsSection>

      <DsSection
        id="advanced"
        title="Advanced"
        action={
          <DsButton size="sm" variant="ghost" onClick={() => setAdvanced(v => !v)} aria-expanded={advanced}>
            {advanced ? 'Hide' : 'Show'}
          </DsButton>
        }
      >
        {advanced ? (
          <DsTray>
            <DsTile css={css`display: flex; justify-content: space-between; gap: 1rem; align-items: center;`}>
              <div>
                <p css={css`margin: 0; font-size: 0.85rem; font-weight: 500; color: var(--grey-5);`}>Count with OP3 too</p>
                <p css={[helpText, css`margin: 0.1rem 0 0 0;`]}>
                  <a href="https://op3.dev" target="_blank" rel="noreferrer">OP3</a> is a free, open measurement service. Your numbers become public there, so anyone (a sponsor, say) can check them.
                </p>
              </div>
              <DsSwitch checked={podcast.op3} onChange={op3 => setShow({ op3 })} aria-label="Count downloads with OP3" />
            </DsTile>
            <DsTile>
              <DsField css={css`margin: 0;`}>
                <DsLabel htmlFor="podcast-prefix" hint="Optional">Measurement prefix</DsLabel>
                <DsInput id="podcast-prefix" value={podcast.trackingPrefix} placeholder="https://dts.podtrac.com/redirect.mp3/" onChange={event => setShow({ trackingPrefix: event.target.value })} />
              </DsField>
              <p css={[helpText, css`margin-top: 0.35rem;`]}>From Podtrac, Chartable or a sponsor’s measurement service. Bublr keeps counting either way.</p>
            </DsTile>
            <DsTile>
              <div css={twoCol}>
                <DsField css={css`margin: 0;`}>
                  <DsLabel htmlFor="podcast-funding" hint="Optional">Support link</DsLabel>
                  <DsInput id="podcast-funding" value={podcast.funding?.url || ''} placeholder="https://ko-fi.com/…" onChange={event => setShow({ funding: { url: event.target.value, label: podcast.funding?.label || '' } })} />
                </DsField>
                <DsField css={css`margin: 0;`}>
                  <DsLabel htmlFor="podcast-funding-label" hint="Optional">Its label</DsLabel>
                  <DsInput id="podcast-funding-label" value={podcast.funding?.label || ''} placeholder="Support the show" maxLength={60} onChange={event => setShow({ funding: { url: podcast.funding?.url || '', label: event.target.value } })} />
                </DsField>
              </div>
              <p css={[helpText, css`margin-top: 0.35rem;`]}>Pocket Casts, Podcast Addict, AntennaPod and Podverse show it as a button next to your show.</p>
            </DsTile>
            <DsTile css={css`display: flex; justify-content: space-between; gap: 1rem; align-items: center;`}>
              <div>
                <p css={css`margin: 0; font-size: 0.85rem; font-weight: 500; color: var(--grey-5);`}>Lock the feed</p>
                <p css={[helpText, css`margin: 0.1rem 0 0 0;`]}>Asks other hosts not to let anyone import your show. Turn it off before you move it somewhere yourself. Needs an owner email.</p>
              </div>
              <DsSwitch checked={podcast.locked} onChange={locked => setShow({ locked })} aria-label="Lock the feed" />
            </DsTile>
            <DsTile>
              <DsField css={css`margin: 0;`}>
                <DsLabel htmlFor="podcast-apple-verify" hint="Optional">Apple verification code</DsLabel>
                <DsInput id="podcast-apple-verify" value={podcast.appleVerify} placeholder="From Podcasts Connect, when you move a show" onChange={event => setShow({ appleVerify: event.target.value })} />
              </DsField>
            </DsTile>
            <DsTile css={css`display: flex; justify-content: space-between; gap: 1rem; align-items: center;`}>
              <div>
                <p css={css`margin: 0; font-size: 0.85rem; font-weight: 500; color: var(--grey-5);`}>The show has ended</p>
                <p css={[helpText, css`margin: 0.1rem 0 0 0;`]}>Tells podcast apps no new episodes are coming. Everything stays up.</p>
              </div>
              <DsSwitch checked={podcast.complete} onChange={complete => setShow({ complete })} aria-label="The show has ended" />
            </DsTile>
            <DsTile>
              <DsField css={css`margin: 0;`}>
                <DsLabel htmlFor="podcast-new-feed" hint="Only if you’re leaving">Move the show to another host</DsLabel>
                <DsInput id="podcast-new-feed" value={podcast.newFeedUrl || ''} placeholder="https://… the new feed address" onChange={event => setShow({ newFeedUrl: event.target.value })} />
              </DsField>
              <p css={[helpText, css`margin-top: 0.35rem;`]}>Your Bublr feed then redirects there, so every app follows and listeners keep their subscription. Download your podcast first.</p>
            </DsTile>
            <DsTile css={css`display: flex; justify-content: space-between; gap: 1rem; align-items: center; flex-wrap: wrap;`}>
              <span css={helpText}>Everything, yours to keep: episode list, show notes, chapters, guests, transcripts (VTT and SRT) and links to the audio.</span>
              <ExportShow user={user} show={podcastForSaving(podcast)} episodes={episodes} />
            </DsTile>
          </DsTray>
        ) : (
          <p css={helpText}>Measurement, support link, feed locking, moving the show, downloading everything.</p>
        )}
      </DsSection>

      <DsSection
        id="preview"
        title="Preview"
        description="How the Podcast section looks on your profile. Press play."
        action={
          user.name ? (
            <DsButton size="sm" variant="outline" href={`/${user.name}?v=${Date.now().toString(36)}#podcast`} target="_blank" rel="noreferrer">
              View profile
            </DsButton>
          ) : null
        }
      >
        <div css={previewFrame}>
          {preview.episodes.length ? (
            <PodcastBlock podcast={preview} username={user.name} displayName={user.displayName} />
          ) : (
            <p css={helpText}>
              No published episodes yet, so the section is hidden on your profile.{' '}
              <Link href="/dashboard">
                <a>Your posts</a>
              </Link>
            </p>
          )}
        </div>
      </DsSection>
    </div>
  )
}

function PodcastSettings() {
  const { user, loading } = useCurrentUserDoc()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (user) setReady(true)
  }, [user])
  return (
    <BlockSettingsPage title="Podcast">
      <LoadingContainer isLoading={loading || !ready}>{ready && user ? <PodcastEditor user={user} /> : null}</LoadingContainer>
    </BlockSettingsPage>
  )
}

export default withBlockLayout(PodcastSettings, 'Podcast')
