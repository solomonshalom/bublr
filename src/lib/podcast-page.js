import {
  episodeDate,
  feedAudioUrl,
  normalizePodcast,
  plainText,
  postAudio,
  trackedAudioPath,
} from './podcast'
import { decodeCues } from './podcast-transcript'

/**
 * What an episode's page needs (the post page, when the post has audio):
 * the player's episode, the show around it and the transcript. Props are
 * public, so this only passes what the page shows.
 */
export function episodePageProps({ post, user, siteUrl = 'https://bublr.life' }) {
  const audio = postAudio(post)
  if (!audio) return null
  const show = normalizePodcast(user?.podcast)
  const name = user?.name || ''
  const cues = audio.transcript ? decodeCues(audio.transcript.cues) : []
  const src = trackedAudioPath(post.id, audio)
  return {
    episode: {
      id: String(post.id),
      title: plainText(post.title) || 'Untitled episode',
      src,
      downloadUrl: src,
      duration: audio.duration,
      image: audio.image,
      chapters: audio.chapters,
      kind: audio.kind,
      videoUrl: audio.kind === 'video' ? audio.url : null,
      season: audio.season,
      number: audio.number,
      episodeType: audio.episodeType,
      guests: audio.guests,
      inFeed: audio.inFeed,
      date: episodeDate(post, audio),
      fileUrl: feedAudioUrl(audio),
    },
    show: {
      key: name,
      title: audio.inFeed ? show.title || `${user?.displayName || name}'s podcast` : '',
      cover: show.cover,
      links: audio.inFeed ? show.links : {},
      feedUrl: audio.inFeed && name ? `${siteUrl}/${encodeURIComponent(name)}/podcast.xml` : '',
    },
    transcript: cues.length
      ? {
          cues,
          language: audio.transcript.language || show.language,
          downloadBase: `/api/podcast/transcript/${encodeURIComponent(post.id)}`,
        }
      : null,
  }
}

/** schema.org PodcastEpisode for the page's JSON-LD. */
export function episodeSchema({ props, pageUrl, siteUrl, authorName, profileUrl }) {
  if (!props) return null
  const { episode, show } = props
  const minutes = Math.max(1, Math.round(episode.duration / 60))
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'PodcastEpisode',
    name: episode.title,
    url: pageUrl,
    datePublished: episode.date ? new Date(episode.date).toISOString() : undefined,
    timeRequired: episode.duration ? `PT${minutes}M` : undefined,
    associatedMedia: { '@type': 'MediaObject', contentUrl: `${siteUrl}${episode.src}` },
    author: { '@type': 'Person', name: authorName, url: profileUrl },
  }
  if (episode.number) schema.episodeNumber = episode.number
  if (show.title) schema.partOfSeries = { '@type': 'PodcastSeries', name: show.title, url: profileUrl, webFeed: show.feedUrl || undefined }
  if (episode.image || show.cover) schema.image = episode.image || show.cover
  // Page props can't hold undefined
  return JSON.parse(JSON.stringify(schema))
}
