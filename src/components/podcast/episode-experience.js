/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useMemo, useRef } from 'react'

import { parseTimestamp } from '../../lib/podcast'
import EpisodePlayer, { dotted } from './episode-player'
import TranscriptView from './transcript-view'
import { useEpisodeAudio } from './use-episode-audio'

const TIMESTAMP = /(^|[^\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})(?![\d:])/g

/**
 * Timestamps written in the show notes ("12:34 The interview") become links
 * that play from that moment, like they do in Apple Podcasts and Spotify.
 * The notes are the post's own HTML, so this walks its text once, after it
 * renders; links, code and headings' anchors are left alone.
 */
function linkTimestamps(root, duration) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: node => (node.parentElement?.closest('a, code, pre, button') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  })
  const nodes = []
  const hasStamp = new RegExp(TIMESTAMP.source)
  while (walker.nextNode()) if (hasStamp.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode)
  for (const node of nodes) {
    const text = node.nodeValue
    const fragment = document.createDocumentFragment()
    let last = 0
    text.replace(TIMESTAMP, (match, before, stamp, offset) => {
      const seconds = parseTimestamp(stamp)
      if (duration && seconds > duration + 5) return match
      const start = offset + before.length
      fragment.appendChild(document.createTextNode(text.slice(last, start)))
      const link = document.createElement('a')
      link.href = `?t=${Math.floor(seconds)}`
      link.dataset.podcastT = String(seconds)
      link.textContent = stamp
      link.setAttribute('aria-label', `Play from ${stamp}`)
      fragment.appendChild(link)
      last = start + stamp.length
      return match
    })
    if (!last) continue
    fragment.appendChild(document.createTextNode(text.slice(last)))
    node.parentNode.replaceChild(fragment, node)
  }
}

/**
 * An episode's page body: the player, then the show notes (children), then
 * the transcript, all sharing one <audio>, so the transcript follows along
 * and chapters, lines and the player stay in step.
 */
export default function EpisodeExperience({ episode, show, author, pageUrl, startAt = 0, transcript, children }) {
  const chapters = episode.chapters || []
  const meta = useMemo(
    () => ({ title: episode.title, artist: author || show.title, album: show.title, artwork: episode.image || show.cover || '' }),
    [episode.title, author, show.title, episode.image, show.cover]
  )
  const player = useEpisodeAudio({ id: episode.id, src: episode.src, duration: episode.duration, showKey: show.key, startAt, meta, chapters })
  const guests = episode.guests || []
  const notesRef = useRef(null)

  useEffect(() => {
    if (notesRef.current) linkTimestamps(notesRef.current, episode.duration)
  }, [episode.duration])

  const onNotesClick = event => {
    const link = event.target.closest?.('a[data-podcast-t]')
    if (!link) return
    event.preventDefault()
    player.playFrom(Number(link.dataset.podcastT))
  }

  return (
    <>
      <EpisodePlayer episode={episode} show={show} pageUrl={pageUrl} player={player} startAt={startAt} />
      {guests.length ? (
        <p css={css`font-family: 'Inter', sans-serif; font-size: 0.85rem; color: var(--grey-3); margin: -1.5rem 0 2rem 0;`}>
          With{' '}
          {guests.map((guest, i) => (
            <span key={`${guest.name}-${i}`}>
              {i > 0 ? (i === guests.length - 1 ? ' and ' : ', ') : ''}
              {guest.url ? (
                <a href={guest.url} target="_blank" rel="noopener noreferrer nofollow" css={dotted}>
                  {guest.name}
                </a>
              ) : (
                guest.name
              )}
            </span>
          ))}
        </p>
      ) : null}
      {/* eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
      <div
        ref={notesRef}
        onClick={onNotesClick}
        css={css`
          a[data-podcast-t] {
            color: inherit;
            text-decoration: none;
            border-bottom: 1px dotted var(--grey-3);
            font-variant-numeric: tabular-nums;
            &:hover {
              border-bottom-style: solid;
            }
          }
        `}
      >
        {children}
      </div>
      {transcript && transcript.cues.length ? (
        <TranscriptView cues={transcript.cues} language={transcript.language} player={player} downloadBase={transcript.downloadBase} />
      ) : null}
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <audio ref={player.audioRef} preload="none" />
    </>
  )
}
