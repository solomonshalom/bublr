/** @jsxImportSource @emotion/react */
import { useEffect, useRef, useState } from 'react'

import { BASE_STYLES, PHOTON_URL, STYLE_LABELS, fromPhotonResponse, parseCoordinates, photonSearchUrl, searchPlaces } from '../../../lib/map'
import { PALETTES } from '../../../lib/map-style'

/**
 * The controls the map adds beside MapLibre's own (navigation, geolocate,
 * fullscreen, scale, attribution): a geocoder laid out like
 * @mapbox/mapbox-gl-geocoder and a basemap picker. They are React components
 * rendered into the control slots MapLibre gives a custom control, so they
 * stack with the built-in controls exactly as on a Mapbox map.
 */

// Photon is asked directly; if that fails (a blocked host, a network that
// can't reach it), the same request goes through Bublr's /map-search route
// (next.config.js), and later searches on this page go there straight away.
let photonViaBublr = false

export async function fetchPhoton(url, init) {
  const viaBublr = () => fetch(url.replace(PHOTON_URL, `${window.location.origin}/map-search`), init)
  if (photonViaBublr) return viaBublr()
  try {
    const response = await fetch(url, init)
    if (response.ok) return response
    if (response.status === 400) return response
  } catch (error) {
    if (error?.name === 'AbortError') throw error
  }
  const response = await viaBublr()
  if (response.ok) photonViaBublr = true
  return response
}

/** A MapLibre IControl whose element React renders into with a portal. */
export class PortalControl {
  constructor(element) {
    this._element = element
  }

  onAdd() {
    return this._element
  }

  onRemove() {
    this._element.parentNode?.removeChild(this._element)
  }
}

// React 17 has no useId; the list id only needs to be unique on the page.
let idCounter = 0
function useId() {
  const ref = useRef(null)
  if (ref.current === null) ref.current = `bublr-geo-${++idCounter}`
  return ref.current
}

// ---------------------------------------------------------------- geocoder

const SearchIcon = () => (
  <svg className="maplibregl-ctrl-geocoder--icon maplibregl-ctrl-geocoder--icon-search" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
    <path d="M7.4 2.5c-2.7 0-4.9 2.2-4.9 4.9s2.2 4.9 4.9 4.9c1 0 1.8-.2 2.5-.8l3.7 3.7c.2.2.4.3.8.3.7 0 1.1-.4 1.1-1.1 0-.3-.1-.5-.3-.8L11.4 10c.4-.8.8-1.6.8-2.5.1-2.8-2.1-5-4.8-5zm0 1.6c1.8 0 3.2 1.4 3.2 3.2s-1.4 3.2-3.2 3.2-3.3-1.3-3.3-3.1 1.4-3.3 3.3-3.3z" />
  </svg>
)

const CloseIcon = () => (
  <svg className="maplibregl-ctrl-geocoder--icon maplibregl-ctrl-geocoder--icon-close" viewBox="0 0 18 18" width="18" height="18" aria-hidden="true">
    <path d="M3.8 2.5c-.6 0-1.3.7-1.3 1.3 0 .3.2.7.5.8L7.2 9 3 13.2c-.3.3-.5.7-.5 1 0 .6.7 1.3 1.3 1.3.3 0 .7-.2 1-.5L9 10.8l4.2 4.2c.2.3.7.3 1 .3.6 0 1.3-.7 1.3-1.3 0-.3-.2-.7-.3-1l-4.4-4L15 4.6c.3-.2.5-.5.5-.8 0-.7-.7-1.3-1.3-1.3-.3 0-.7.2-1 .3L9 7.1 4.8 2.8c-.3-.1-.7-.3-1-.3z" />
  </svg>
)

const LoadingIcon = () => (
  <svg className="maplibregl-ctrl-geocoder--icon maplibregl-ctrl-geocoder--icon-loading" viewBox="0 0 26 26" width="26" height="26" aria-hidden="true">
    <path fill="#333" d="M13 0C5.8 0 0 5.8 0 13s5.8 13 13 13 13-5.8 13-13S20.2 0 13 0zm0 23.4C7.3 23.4 2.6 18.7 2.6 13S7.3 2.6 13 2.6 23.4 7.3 23.4 13 18.7 23.4 13 23.4z" opacity=".2" />
    <path fill="#333" d="M13 0v2.6c5.7 0 10.4 4.7 10.4 10.4H26C26 5.8 20.2 0 13 0z" />
  </svg>
)

/**
 * mode 'world' searches OpenStreetMap with Photon (and takes typed
 * coordinates); mode 'local' only filters the writer's own places, so a
 * visitor's search never leaves the page.
 */
export function Geocoder({ mode = 'world', places = [], getProximity, onSelect, placeholder = 'Search', collapsed = false }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [searched, setSearched] = useState('')
  const cache = useRef(new Map())
  const request = useRef(null)
  const chosen = useRef(null)
  const inputRef = useRef(null)
  const listId = useId()

  const local = mode === 'local'

  useEffect(() => {
    const q = query.trim()
    setError(false)
    // Picking a suggestion fills the box with its name; don't search that.
    if (chosen.current !== null && chosen.current === query) {
      setLoading(false)
      return undefined
    }
    chosen.current = null
    if (q.length < 2) {
      setResults([])
      setLoading(false)
      setSearched('')
      return undefined
    }
    if (local) {
      setResults(searchPlaces(places, q).slice(0, 6).map(place => ({ id: place.id, name: place.name, address: place.address, lat: place.lat, lng: place.lng, place })))
      setActive(0)
      setSearched(q)
      return undefined
    }
    const coords = parseCoordinates(q)
    const coordResult = coords
      ? [{ id: 'coords', name: `${coords.lat}, ${coords.lng}`, address: 'Coordinates', lat: coords.lat, lng: coords.lng, kind: 'Coordinates' }]
      : []
    setLoading(true)
    const timer = setTimeout(async () => {
      const proximity = getProximity?.() || {}
      const url = photonSearchUrl(q, { ...proximity, lang: typeof navigator !== 'undefined' ? navigator.language : '' })
      request.current?.abort?.()
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
      request.current = controller
      try {
        let list = cache.current.get(url)
        if (!list) {
          const response = await fetchPhoton(url, { signal: controller?.signal })
          if (!response.ok) throw new Error(`Search failed (${response.status})`)
          list = fromPhotonResponse(await response.json())
          cache.current.set(url, list)
        }
        if (request.current !== controller) return
        setResults([...coordResult, ...list])
        setActive(0)
        setSearched(q)
        setLoading(false)
      } catch (err) {
        if (err?.name === 'AbortError') return
        setResults(coordResult)
        setError(!coordResult.length)
        setSearched(q)
        setLoading(false)
      }
    }, 250)
    return () => clearTimeout(timer)
  }, [query, local, local ? places : null]) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = result => {
    if (!result) return
    chosen.current = result.name
    setQuery(result.name)
    setOpen(false)
    inputRef.current?.blur()
    onSelect?.(result)
  }

  const onKeyDown = event => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive(i => Math.min(results.length - 1, i + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive(i => Math.max(0, i - 1))
    } else if (event.key === 'Enter') {
      event.preventDefault()
      if (open && results[active]) choose(results[active])
    } else if (event.key === 'Escape') {
      setOpen(false)
      if (!open) setQuery('')
    }
  }

  const showList = open && query.trim().length >= 2 && (results.length > 0 || (!loading && searched))
  const classes = ['maplibregl-ctrl-geocoder']
  if (collapsed && !query) classes.push('maplibregl-ctrl-geocoder--collapsed')

  return (
    <div className={classes.join(' ')} onMouseDown={event => event.stopPropagation()}>
      <SearchIcon />
      <input
        ref={inputRef}
        type="text"
        className="maplibregl-ctrl-geocoder--input"
        placeholder={placeholder}
        aria-label={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList ? 'true' : 'false'}
        aria-controls={listId}
        aria-activedescendant={showList && results[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck="false"
        value={query}
        onChange={event => {
          setQuery(event.target.value)
          setOpen(true)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={onKeyDown}
      />
      <div className="maplibregl-ctrl-geocoder--pin-right">
        {query && !loading ? (
          <button
            type="button"
            className="maplibregl-ctrl-geocoder--button"
            aria-label="Clear"
            onClick={() => {
              setQuery('')
              setResults([])
              inputRef.current?.focus()
            }}
          >
            <CloseIcon />
          </button>
        ) : null}
        {loading ? <LoadingIcon /> : null}
      </div>
      <div className="suggestions-wrapper">
        <ul className="suggestions" role="listbox" id={listId} style={{ display: showList ? 'block' : 'none' }}>
          {results.map((result, index) => (
            <li
              key={`${result.id}-${index}`}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? 'active' : undefined}
              onMouseEnter={() => setActive(index)}
              onMouseDown={event => {
                event.preventDefault()
                choose(result)
              }}
            >
              <a>
                <div className="maplibregl-ctrl-geocoder--suggestion">
                  <div className="maplibregl-ctrl-geocoder--suggestion-title">{result.name}</div>
                  {result.address ? <div className="maplibregl-ctrl-geocoder--suggestion-address">{result.address}</div> : null}
                </div>
              </a>
            </li>
          ))}
          {!results.length && searched ? (
            <li className="maplibregl-ctrl-geocoder--error">
              {error ? 'There was an error reaching the server' : local ? 'No places match' : 'No results found'}
            </li>
          ) : null}
          {!local && results.length ? (
            <li className="maplibregl-ctrl-geocoder--powered-by" aria-hidden="true">
              <span>
                Search by <a href="https://photon.komoot.io" target="_blank" rel="noopener noreferrer" tabIndex={-1}>Photon</a> · © OpenStreetMap contributors
              </span>
            </li>
          ) : null}
        </ul>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- style picker

const LayersIcon = () => (
  <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="#333" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 3 2.5 8 12 13l9.5-5z" />
    <path d="m2.5 12.2 9.5 5 9.5-5" />
    <path d="m2.5 16.2 9.5 5 9.5-5" />
  </svg>
)

/** A tiny drawn preview of a basemap, in its own colours. */
export function StyleThumb({ base }) {
  const p = PALETTES[base] || PALETTES.streets
  return (
    <svg viewBox="0 0 64 48" width="64" height="48" aria-hidden="true" focusable="false">
      <rect width="64" height="48" fill={p.bg} />
      <path d="M0 30c8-3 14 2 22 0s10-9 18-9 14 6 24 4v23H0z" fill={p.water} />
      <path d="M40 2c7 0 13 4 13 9s-6 8-12 8-10-3-10-8 3-9 9-9z" fill={p.park} />
      <path d="M6 6h14v8H6z" fill={p.building} />
      <path d="M-2 40C14 33 22 20 34 14S56 6 66 8" stroke={p.minorCase} strokeWidth="5" fill="none" />
      <path d="M-2 40C14 33 22 20 34 14S56 6 66 8" stroke={p.minor} strokeWidth="3" fill="none" />
      <path d="M10 -2c2 14 8 26 26 52" stroke={p.motorwayCase} strokeWidth="5" fill="none" />
      <path d="M10 -2c2 14 8 26 26 52" stroke={p.motorway} strokeWidth="3" fill="none" />
    </svg>
  )
}

export function StyleSwitcher({ value, onChange }) {
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const onDown = event => {
      if (root.current && !root.current.contains(event.target)) setOpen(false)
    }
    const onKey = event => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    document.addEventListener('touchstart', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('touchstart', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="bublr-style-switcher">
      <button
        type="button"
        className="bublr-ctrl-styles"
        title="Map style"
        aria-label="Map style"
        aria-haspopup="true"
        aria-expanded={open ? 'true' : 'false'}
        onClick={() => setOpen(o => !o)}
      >
        <LayersIcon />
      </button>
      {open ? (
        <div className="bublr-style-menu" role="radiogroup" aria-label="Map style">
          {BASE_STYLES.map(base => (
            <button
              key={base}
              type="button"
              role="radio"
              aria-checked={value === base ? 'true' : 'false'}
              className={value === base ? 'is-selected' : undefined}
              onClick={() => {
                onChange(base)
                setOpen(false)
              }}
            >
              <span className="bublr-style-thumb">
                <StyleThumb base={base} />
              </span>
              <span className="bublr-style-label">{STYLE_LABELS[base]}</span>
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
