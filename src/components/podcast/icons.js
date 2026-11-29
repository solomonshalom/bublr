/** Small icons for the podcast player and editor (24-unit grid, currentColor). */

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

export const PlayIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l10.9-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14z" />
  </svg>
)

export const PauseIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <rect x="6" y="4.5" width="4" height="15" rx="1.2" />
    <rect x="14" y="4.5" width="4" height="15" rx="1.2" />
  </svg>
)

export const BackIcon = ({ size = 20, seconds = 15 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7" />
    <path d="M3 4v4h4" />
    <text x="12" y="15.5" textAnchor="middle" fontSize="7.5" fontWeight="600" fill="currentColor" stroke="none" fontFamily="Inter, sans-serif">
      {seconds}
    </text>
  </svg>
)

export const ForwardIcon = ({ size = 20, seconds = 30 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M21 12a9 9 0 1 1-3-6.7" />
    <path d="M21 4v4h-4" />
    <text x="12" y="15.5" textAnchor="middle" fontSize="7.5" fontWeight="600" fill="currentColor" stroke="none" fontFamily="Inter, sans-serif">
      {seconds}
    </text>
  </svg>
)

export const MoonIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
  </svg>
)

export const ShareIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M12 3v12" />
    <path d="M7.5 7.5 12 3l4.5 4.5" />
    <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
  </svg>
)

export const DownloadIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M12 4v11" />
    <path d="M7.5 10.5 12 15l4.5-4.5" />
    <path d="M5 19h14" />
  </svg>
)

export const ListIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M9 6h11M9 12h11M9 18h11" />
    <circle cx="4.5" cy="6" r="1" fill="currentColor" />
    <circle cx="4.5" cy="12" r="1" fill="currentColor" />
    <circle cx="4.5" cy="18" r="1" fill="currentColor" />
  </svg>
)

export const TextIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M4 6h16M4 10h16M4 14h10M4 18h7" />
  </svg>
)

export const MicIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0" />
    <path d="M12 18v3" />
  </svg>
)

export const UploadIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M12 16V4" />
    <path d="M7.5 8.5 12 4l4.5 4.5" />
    <path d="M5 20h14" />
  </svg>
)

export const LinkIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1" />
    <path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
  </svg>
)

export const HeadphonesIcon = ({ size = 16 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3" y="14" width="4.5" height="6.5" rx="1.5" />
    <rect x="16.5" y="14" width="4.5" height="6.5" rx="1.5" />
  </svg>
)

export const CloseIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} {...stroke} aria-hidden="true">
    <path d="M6 6l12 12M18 6 6 18" />
  </svg>
)

export const RssIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <path d="M4 11a9 9 0 0 1 9 9" />
    <path d="M4 4a16 16 0 0 1 16 16" />
    <circle cx="5" cy="19" r="1.2" fill="currentColor" />
  </svg>
)

export const ApplePodcastsIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12 1.5A10.5 10.5 0 0 0 7.6 21.54c.2.09.42-.07.4-.29l-.14-1.2a.5.5 0 0 0-.25-.38 8.5 8.5 0 1 1 8.78 0 .5.5 0 0 0-.25.38l-.14 1.2c-.02.22.2.38.4.29A10.5 10.5 0 0 0 12 1.5zm0 4a6.5 6.5 0 0 0-4.27 11.4c.18.16.47.03.48-.21l.07-1.06a.6.6 0 0 0-.16-.44 4.5 4.5 0 1 1 7.76 0 .6.6 0 0 0-.16.44l.07 1.06c.01.24.3.37.48.21A6.5 6.5 0 0 0 12 5.5zm0 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm0 5.2c-1.1 0-1.9.6-1.8 1.7l.5 5.1c.07.7.6 1 1.3 1s1.23-.3 1.3-1l.5-5.1c.1-1.1-.7-1.7-1.8-1.7z" />
  </svg>
)

export const SpotifyIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z" />
  </svg>
)

export const YouTubeIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31 31 0 0 0 0 12a31 31 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31 31 0 0 0 24 12a31 31 0 0 0-.5-5.8zM9.6 15.6V8.4l6.2 3.6-6.2 3.6z" />
  </svg>
)

export const OvercastIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12 24C5.4 24 0 18.6 0 12S5.4 0 12 0s12 5.4 12 12-5.4 12-12 12zm0-4.1l.9-.9L12 15.5l-.9 3.5.9.9zm-1.1-.1l-.5 1.8 1-1-.5-.8zm2.2 0l-.5.8 1 1-.5-1.8zm.8 2.9L12 20.8l-1.9 1.9c.6.1 1.2.2 1.9.2s1.3-.1 1.9-.2zM12 2.2C6.6 2.2 2.2 6.6 2.2 12c0 4.3 2.8 8 6.7 9.3l2.2-8a2 2 0 1 1 1.8 0l2.2 8c3.9-1.3 6.7-5 6.7-9.3 0-5.4-4.4-9.8-9.8-9.8zm6.1 13.6a.8.8 0 0 1-1.3-1 6 6 0 1 0-9.6 0 .8.8 0 0 1-1.3 1 7.7 7.7 0 1 1 12.2 0z" />
  </svg>
)

export const PocketCastsIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden="true">
    <path d="M12 0a12 12 0 1 0 0 24 12 12 0 0 0 0-24zm0 3.6a8.4 8.4 0 0 1 8.4 8.4h-2.5A5.9 5.9 0 1 0 12 17.9v2.5a8.4 8.4 0 1 1 0-16.8zm0 4.2a4.2 4.2 0 0 1 4.2 4.2h-1.8A2.4 2.4 0 1 0 12 14.4v1.8a4.2 4.2 0 1 1 0-8.4z" />
  </svg>
)

export const AmazonMusicIcon = ({ size = 14 }) => (
  <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
    <path d="M9 17V6l10-2v11" />
    <circle cx="6.5" cy="17" r="2.5" />
    <circle cx="16.5" cy="15" r="2.5" />
  </svg>
)

export const LISTEN_ICONS = {
  apple: ApplePodcastsIcon,
  spotify: SpotifyIcon,
  youtube: YouTubeIcon,
  overcast: OvercastIcon,
  pocketcasts: PocketCastsIcon,
  amazon: AmazonMusicIcon,
}
