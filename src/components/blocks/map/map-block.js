/** @jsxImportSource @emotion/react */
import 'maplibre-gl/dist/maplibre-gl.css'
import { css, Global } from '@emotion/react'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTheme } from 'next-themes'

import {
  directionsUrl,
  distanceBetween,
  formatDistance,
  fromPhotonResponse,
  normalizeMap,
  osmUrl,
  photonReverseUrl,
  placesBounds,
  resolveBaseStyle,
  tripLine,
} from '../../../lib/map'
import { OPENFREEMAP_ORIGIN, buildMapStyle, spaceBackground } from '../../../lib/map-style'
import { blockTokens } from '../tokens'
import { Geocoder, PortalControl, StyleSwitcher, fetchPhoton } from './map-controls'
import { addMissingIcon } from './map-icons'

/**
 * The map section of a profile. OpenStreetMap data (OpenFreeMap tiles,
 * Photon search) drawn with MapLibre GL, the open-source fork of Mapbox GL
 * JS, so the map has Mapbox's UI one to one: its marker, popups, zoom and
 * compass, geolocate, fullscreen, scale bar, compact attribution and
 * cooperative gestures, plus a geocoder in the style of mapbox-gl-geocoder,
 * a basemap picker and a store-locator list of the places.
 *
 * `editable` turns it into the editor on Settings → Map: search the world or
 * click the map to drop a pin, then "Add to map"; pins can be dragged.
 *
 * MapLibre (about 800 kB) loads only when the map scrolls near the screen.
 */

const TRIP_COLOR = '#3887BE'
const DRAFT_COLOR = '#4264FB'

// Where a popup sits above MapLibre's default marker (as Marker#setPopup does).
const MARKER_HEIGHT = 41 - 5.8 / 2
const MARKER_RADIUS = 13.5
const LINEAR = MARKER_RADIUS / Math.SQRT2
const POPUP_OFFSET = {
  center: [0, 0],
  top: [0, 0],
  'top-left': [0, 0],
  'top-right': [0, 0],
  bottom: [0, -MARKER_HEIGHT],
  'bottom-left': [LINEAR, (MARKER_HEIGHT - MARKER_RADIUS + LINEAR) * -1],
  'bottom-right': [-LINEAR, (MARKER_HEIGHT - MARKER_RADIUS + LINEAR) * -1],
  left: [MARKER_RADIUS, (MARKER_HEIGHT - MARKER_RADIUS) * -1],
  right: [-MARKER_RADIUS, (MARKER_HEIGHT - MARKER_RADIUS) * -1],
}

// Tiles and fonts come straight from OpenFreeMap. Some networks and browser
// filters can't reach it, so if its TileJSON fails or hasn't arrived after a
// few seconds, the map reloads through Bublr's own /map-tiles route
// (next.config.js) and this browser keeps using that route for a few days.
const ROUTE_KEY = 'bublr:map-tiles-route'
const ROUTE_TTL = 3 * 24 * 60 * 60 * 1000
const TILEJSON_TIMEOUT = 8000
let tileRoute = null

function getTileRoute() {
  if (tileRoute) return tileRoute
  tileRoute = 'direct'
  try {
    const saved = JSON.parse(window.localStorage.getItem(ROUTE_KEY) || 'null')
    if (saved?.route === 'bublr' && Date.now() - saved.at < ROUTE_TTL) tileRoute = 'bublr'
  } catch (_) {
    // Storage blocked: start direct every time.
  }
  return tileRoute
}

function setTileRoute(route) {
  tileRoute = route
  try {
    if (route === 'bublr') window.localStorage.setItem(ROUTE_KEY, JSON.stringify({ route, at: Date.now() }))
    else window.localStorage.removeItem(ROUTE_KEY)
  } catch (_) {
    // Remembering is only a convenience.
  }
}

function transformRequest(url) {
  if (getTileRoute() === 'bublr' && url.startsWith(`${OPENFREEMAP_ORIGIN}/`)) {
    return { url: `${window.location.origin}/map-tiles/${url.slice(OPENFREEMAP_ORIGIN.length + 1)}` }
  }
  return undefined
}

let maplibrePromise = null
function loadMapLibre() {
  if (!maplibrePromise) {
    maplibrePromise = import('maplibre-gl').then(module => module.default || module)
    maplibrePromise.catch(() => {
      maplibrePromise = null
    })
  }
  return maplibrePromise
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined && text !== null) node.textContent = text
  return node
}

function link(href, label, rel = 'noopener noreferrer') {
  const a = el('a', 'bmp-link', label)
  a.href = href
  a.target = '_blank'
  a.rel = rel
  return a
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch (_) {
    return 'Website'
  }
}

/** Popup content for a saved place. Built as DOM with textContent only. */
function placeCard(place, { index, total, trip }) {
  const root = el('div', `bmp${place.photo ? ' has-photo' : ''}`)
  if (place.photo) {
    const img = el('img', 'bmp-photo')
    img.src = place.photo
    img.alt = ''
    img.loading = 'lazy'
    img.decoding = 'async'
    root.appendChild(img)
  }
  const body = el('div', 'bmp-body')
  if (trip && total > 1) body.appendChild(el('div', 'bmp-eyebrow', `Stop ${index + 1} of ${total}`))
  body.appendChild(el('h3', 'bmp-title', place.name))
  if (place.address) body.appendChild(el('p', 'bmp-address', place.address))
  if (place.note) body.appendChild(el('p', 'bmp-note', place.note))
  const actions = el('div', 'bmp-actions')
  actions.appendChild(link(directionsUrl(place), 'Directions'))
  actions.appendChild(link(osmUrl(place), 'OpenStreetMap'))
  if (place.link) actions.appendChild(link(place.link, hostOf(place.link), 'nofollow ugc noopener noreferrer'))
  body.appendChild(actions)
  root.appendChild(body)
  return root
}

/** Popup content for a search result or dropped pin, before it's added. */
function draftCard(draft, onAdd) {
  const root = el('div', 'bmp is-draft')
  const body = el('div', 'bmp-body')
  if (draft.kind) body.appendChild(el('div', 'bmp-eyebrow', draft.kind))
  body.appendChild(el('h3', 'bmp-title', draft.name))
  body.appendChild(el('p', 'bmp-address', draft.loading ? 'Looking up the address…' : draft.address || 'No address found'))
  body.appendChild(el('p', 'bmp-coords', `${draft.lat.toFixed(5)}, ${draft.lng.toFixed(5)}`))
  const button = el('button', 'bmp-add', 'Add to map')
  button.type = 'button'
  button.addEventListener('click', onAdd)
  body.appendChild(button)
  root.appendChild(body)
  return root
}

/** Room around fitted places for the pins (41px tall) and the controls. */
function fitPadding(container) {
  const width = container?.clientWidth || 500
  const height = container?.clientHeight || 380
  const p = Math.max(20, Math.min(56, Math.min(width, height) / 7))
  return { top: p + 36, bottom: p + 8, left: p + 8, right: p + 38 }
}

function zoomForKind(kind) {
  if (kind === 'Country') return 4.5
  if (kind === 'Region') return 6.5
  if (kind === 'County') return 8.5
  if (kind === 'City') return 11.5
  if (kind === 'Locality' || kind === 'Neighbourhood') return 13.5
  if (kind === 'Street') return 15.5
  return 16
}

const MapBlock = forwardRef(function MapBlock(
  { map: rawMap, editable = false, onAddPlace, onMovePlace, onStyleChange, onSelectPlace, height },
  ref
) {
  const data = useMemo(() => normalizeMap(rawMap), [rawMap])
  const places = data.places
  const placesKey = useMemo(() => JSON.stringify(places), [places])
  const trip = useMemo(() => (data.connect ? tripLine(places) : null), [data.connect, placesKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  useEffect(() => setMounted(true), [])
  const isDark = mounted && resolvedTheme === 'dark'
  const [override, setOverride] = useState(null)
  const base = !editable && override ? override : resolveBaseStyle(data.style, isDark)

  const wrapperRef = useRef(null)
  const containerRef = useRef(null)
  const mapRef = useRef(null)
  const libRef = useRef(null)
  const markersRef = useRef(new Map())
  const popupRef = useRef(null)
  const draftRef = useRef(null)
  const pendingOpenRef = useRef(null)
  const appliedBaseRef = useRef(null)
  const latest = useRef({})
  latest.current = { places, view: data.view, editable, onAddPlace, onMovePlace, onSelectPlace, onStyleChange, connect: data.connect, base, trip }

  const [visible, setVisible] = useState(editable)
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [tilesFailed, setTilesFailed] = useState(false)
  const retryRef = useRef(null)
  const [activeId, setActiveId] = useState(null)
  const activeRef = useRef(null)
  activeRef.current = activeId
  const [fullscreen, setFullscreen] = useState(false)
  const [portals, setPortals] = useState(null)
  const [showAll, setShowAll] = useState(false)

  const showList = !editable && data.showList && places.length > 0
  const showSearch = editable || places.length >= 3

  // Load MapLibre once the block is close to the screen.
  useEffect(() => {
    if (visible) return undefined
    const node = wrapperRef.current
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true)
      return undefined
    }
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting)) {
          setVisible(true)
          observer.disconnect()
        }
      },
      { rootMargin: '400px 0px' }
    )
    observer.observe(node)
    return () => observer.disconnect()
  }, [visible])

  const clearDraft = useCallback(() => {
    const draft = draftRef.current
    draftRef.current = null
    if (!draft) return
    draft.marker.remove()
    draft.popup.remove()
  }, [])

  const openPlace = useCallback(
    (id, { fly = false } = {}) => {
      const m = mapRef.current
      const lib = libRef.current
      const { places: list, connect, onSelectPlace: onSelect } = latest.current
      const index = list.findIndex(p => p.id === id)
      const place = list[index]
      if (!m || !lib || !place) return
      clearDraft()
      const previous = popupRef.current
      popupRef.current = null
      previous?.remove()
      const popup = new lib.Popup({ offset: POPUP_OFFSET, maxWidth: '280px', className: 'bublr-map-popup', focusAfterOpen: false })
        .setLngLat([place.lng, place.lat])
        .setDOMContent(placeCard(place, { index, total: list.length, trip: connect }))
        .addTo(m)
      popup.on('close', () => {
        if (popupRef.current !== popup) return
        popupRef.current = null
        setActiveId(current => (current === id ? null : current))
      })
      popupRef.current = popup
      setActiveId(id)
      onSelect?.(id)
      if (fly) {
        m.flyTo({
          center: [place.lng, place.lat],
          zoom: Math.min(16, Math.max(m.getZoom(), 13)),
          offset: [0, Math.min(90, m.getContainer().clientHeight / 5)],
          essential: false,
          duration: 1600,
        })
      }
    },
    [clearDraft]
  )

  const showDraft = useCallback(
    (draft, { fly = false, bbox = null } = {}) => {
      const m = mapRef.current
      const lib = libRef.current
      if (!m || !lib) return null
      clearDraft()
      const previous = popupRef.current
      popupRef.current = null
      previous?.remove()
      setActiveId(null)

      const marker = new lib.Marker({ color: DRAFT_COLOR }).setLngLat([draft.lng, draft.lat]).addTo(m)
      marker.getElement().classList.add('bublr-map-marker', 'is-draft')
      const popup = new lib.Popup({ offset: POPUP_OFFSET, maxWidth: '280px', className: 'bublr-map-popup', focusAfterOpen: false }).setLngLat([draft.lng, draft.lat])
      const entry = { marker, popup, draft }
      const add = () => {
        const current = draftRef.current
        if (!current) return
        const id = latest.current.onAddPlace?.({
          name: current.draft.name,
          address: current.draft.address || '',
          lat: current.draft.lat,
          lng: current.draft.lng,
          osm: current.draft.osm || null,
        })
        clearDraft()
        if (!id) return
        // React 17 renders synchronously from this (non-React) listener, so
        // the new place may already be in the props; otherwise open it once
        // the markers catch up.
        if (latest.current.places.some(p => p.id === id)) openPlace(id)
        else pendingOpenRef.current = id
      }
      entry.render = () => popup.setDOMContent(draftCard(entry.draft, add))
      entry.render()
      popup.addTo(m)
      popup.on('close', () => {
        if (draftRef.current === entry) clearDraft()
      })
      draftRef.current = entry
      if (bbox) {
        m.fitBounds(bbox, { padding: 60, maxZoom: 16, essential: false, duration: 1600 })
      } else if (fly) {
        m.flyTo({ center: [draft.lng, draft.lat], zoom: zoomForKind(draft.kind), offset: [0, 70], essential: false, duration: 1600 })
      }
      return entry
    },
    [clearDraft, openPlace]
  )

  const dropPin = useCallback(
    async (lngLat, feature) => {
      const lat = lngLat.lat
      const lng = ((((lngLat.lng + 180) % 360) + 360) % 360) - 180
      const poiName = feature?.properties?.name || null
      const entry = showDraft({ name: poiName || 'Dropped pin', address: '', lat, lng, loading: true, kind: poiName ? null : 'Dropped pin' })
      if (!entry) return
      try {
        const lang = typeof navigator !== 'undefined' ? navigator.language : ''
        const response = await fetchPhoton(photonReverseUrl(lat, lng, { lang }))
        if (!response.ok) throw new Error(String(response.status))
        const [result] = fromPhotonResponse(await response.json())
        if (draftRef.current !== entry) return
        if (result) {
          // A reverse hit names the nearest thing: keep a clicked POI's name,
          // and use the found name for a bare pin only if it's close by.
          const near = distanceBetween({ lat, lng }, result) < 60
          entry.draft = {
            ...entry.draft,
            name: poiName || (near ? result.name : 'Dropped pin'),
            address: near || poiName ? result.address || '' : [result.name, result.address].filter(Boolean).join(', '),
            osm: near && !poiName ? result.osm : null,
            loading: false,
          }
        } else {
          entry.draft = { ...entry.draft, loading: false }
        }
      } catch (_) {
        if (draftRef.current !== entry) return
        entry.draft = { ...entry.draft, loading: false }
      }
      entry.render()
    },
    [showDraft]
  )

  // Create the map.
  useEffect(() => {
    if (!visible || mapRef.current) return undefined
    let cancelled = false
    loadMapLibre()
      .then(lib => {
        if (cancelled || !containerRef.current || mapRef.current) return
        libRef.current = lib
        const { places: list, view, base: startBase, trip: startTrip } = latest.current
        const camera = {}
        if (view) {
          camera.center = [view.lng, view.lat]
          camera.zoom = view.zoom
          camera.bearing = view.bearing
          camera.pitch = view.pitch
        } else if (list.length) {
          camera.bounds = placesBounds(list)
          camera.fitBoundsOptions = { padding: fitPadding(containerRef.current), maxZoom: list.length === 1 ? 13 : 14 }
        } else {
          camera.center = [12, 28]
          camera.zoom = 0.8
        }

        let m
        try {
          m = new lib.Map({
            container: containerRef.current,
            style: buildMapStyle(startBase, { trip: startTrip, tripColor: TRIP_COLOR }),
            attributionControl: false,
            cooperativeGestures: !editable,
            maxPitch: 70,
            fadeDuration: 200,
            transformRequest,
            ...camera,
          })
        } catch (error) {
          console.warn('Map could not start:', error)
          setFailed(true)
          return
        }
        mapRef.current = m
        appliedBaseRef.current = startBase

        const geocoderEl = document.createElement('div')
        geocoderEl.className = 'maplibregl-ctrl bublr-geocoder-ctrl'
        const stylesEl = document.createElement('div')
        stylesEl.className = 'maplibregl-ctrl maplibregl-ctrl-group bublr-styles-ctrl'

        if (showSearch) m.addControl(new PortalControl(geocoderEl), 'top-left')
        m.addControl(new PortalControl(stylesEl), 'top-right')
        m.addControl(new lib.NavigationControl({ visualizePitch: true }), 'top-right')
        m.addControl(
          new lib.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true, showUserHeading: true, fitBoundsOptions: { maxZoom: 14 } }),
          'top-right'
        )
        const fullscreenControl = new lib.FullscreenControl({ container: wrapperRef.current })
        m.addControl(fullscreenControl, 'top-right')
        m.addControl(new lib.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left')
        m.addControl(new lib.AttributionControl({ compact: true }), 'bottom-right')
        setPortals({ geocoder: geocoderEl, styles: stylesEl })

        fullscreenControl.on('fullscreenstart', () => {
          setFullscreen(true)
          if (!latest.current.editable) m.cooperativeGestures.disable()
        })
        fullscreenControl.on('fullscreenend', () => {
          setFullscreen(false)
          if (!latest.current.editable) m.cooperativeGestures.enable()
        })

        m.on('styleimagemissing', event => addMissingIcon(m, event.id))
        m.on('load', () => {
          // Start with the compact attribution folded to its (i) button.
          m.getContainer().querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')?.classList.remove('maplibregl-compact-show')
          setReady(true)
        })
        // Tile source health: switch to the /map-tiles route once, then
        // say so if that fails too, rather than showing an empty globe.
        let switching = false
        let watchdog = null
        const hasTileJson = () => {
          const source = m.getSource('openmaptiles')
          return Array.isArray(source?.tiles) && source.tiles.length > 0
        }
        const reloadBasemap = () => {
          switching = true
          m.once('style.load', () => {
            switching = false
          })
          m.setStyle(buildMapStyle(latest.current.base, { trip: latest.current.trip, tripColor: TRIP_COLOR }), { diff: false })
          armWatchdog()
        }
        const onTilesFailing = () => {
          if (switching || mapRef.current !== m) return
          if (getTileRoute() === 'direct') {
            setTileRoute('bublr')
            reloadBasemap()
          } else if (!hasTileJson()) {
            setTilesFailed(true)
          }
        }
        function armWatchdog() {
          clearTimeout(watchdog)
          watchdog = setTimeout(() => {
            if (mapRef.current === m && !hasTileJson()) onTilesFailing()
          }, TILEJSON_TIMEOUT)
        }
        armWatchdog()
        m.once('remove', () => clearTimeout(watchdog))
        retryRef.current = () => {
          setTilesFailed(false)
          setTileRoute('direct')
          reloadBasemap()
        }

        m.on('error', event => {
          const error = event?.error
          const message = String(error?.message || '')
          if (/webgl/i.test(message)) {
            setFailed(true)
            return
          }
          const url = String(error?.url || '')
          const fromTiles = event?.sourceId === 'openmaptiles' || url.includes('tiles.openfreemap.org') || url.includes('/map-tiles/')
          // A missing tile (404) is normal; a failed TileJSON or a request
          // that never got an answer (status 0) means the host is unreachable.
          if (fromTiles && (!hasTileJson() || !error?.status)) onTilesFailing()
        })

        if (editable) {
          m.on('click', event => {
            const [feature] = m.queryRenderedFeatures(event.point, { layers: ['poi', 'airport-label', 'peak'].filter(id => m.getLayer(id)) })
            dropPin(event.lngLat, feature)
          })
          for (const layer of ['poi', 'airport-label', 'peak']) {
            m.on('mouseenter', layer, () => {
              m.getCanvas().style.cursor = 'pointer'
            })
            m.on('mouseleave', layer, () => {
              m.getCanvas().style.cursor = ''
            })
          }
        }
      })
      .catch(error => {
        console.warn('Map library failed to load:', error)
        if (!cancelled) setFailed(true)
      })
    return () => {
      cancelled = true
    }
  }, [visible]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(
    () => () => {
      const markers = markersRef.current
      markers.forEach(entry => entry.marker.remove())
      markers.clear()
      mapRef.current?.remove()
      mapRef.current = null
    },
    []
  )

  // Markers follow the places.
  useEffect(() => {
    const m = mapRef.current
    const lib = libRef.current
    if (!m || !lib) return
    const markers = markersRef.current
    const byId = new Map(places.map(p => [p.id, p]))
    for (const [id, entry] of markers) {
      const place = byId.get(id)
      if (!place || place.color !== entry.color || entry.draggable !== editable) {
        entry.marker.remove()
        markers.delete(id)
      }
    }
    places.forEach(place => {
      let entry = markers.get(place.id)
      if (!entry) {
        const marker = new lib.Marker({ color: place.color, draggable: editable })
        const node = marker.getElement()
        node.classList.add('bublr-map-marker')
        node.setAttribute('role', 'button')
        node.tabIndex = 0
        node.addEventListener('click', event => {
          event.stopPropagation()
          openPlace(place.id)
        })
        node.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openPlace(place.id, { fly: true })
          }
        })
        if (editable) {
          marker.on('dragstart', () => popupRef.current?.remove())
          marker.on('dragend', () => {
            const at = marker.getLngLat()
            latest.current.onMovePlace?.(place.id, { lat: at.lat, lng: at.lng })
          })
        }
        marker.setLngLat([place.lng, place.lat]).addTo(m)
        entry = { marker, node, color: place.color, draggable: editable }
        markers.set(place.id, entry)
      } else {
        const at = entry.marker.getLngLat()
        if (Math.abs(at.lat - place.lat) > 1e-7 || Math.abs(at.lng - place.lng) > 1e-7) entry.marker.setLngLat([place.lng, place.lat])
      }
      entry.node.setAttribute('aria-label', place.name)
    })

    // Refresh an open popup whose place was edited, or close it if removed.
    const open = popupRef.current
    if (open && activeRef.current) {
      const place = byId.get(activeRef.current)
      if (!place) open.remove()
      else {
        const index = places.indexOf(place)
        open.setLngLat([place.lng, place.lat]).setDOMContent(placeCard(place, { index, total: places.length, trip: data.connect }))
      }
    }
    if (pendingOpenRef.current && byId.has(pendingOpenRef.current)) {
      const id = pendingOpenRef.current
      pendingOpenRef.current = null
      openPlace(id)
    }
  }, [ready, placesKey, editable, data.connect, openPlace]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    markersRef.current.forEach((entry, id) => entry.node.classList.toggle('is-active', id === activeId))
  }, [activeId, ready, placesKey])

  // Basemap changes (theme, writer's choice, or the visitor's pick).
  useEffect(() => {
    const m = mapRef.current
    if (!m || !ready || appliedBaseRef.current === base) return
    appliedBaseRef.current = base
    m.setStyle(buildMapStyle(base, { trip, tripColor: TRIP_COLOR }), { diff: true })
  }, [base, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  // The trip line.
  useEffect(() => {
    const m = mapRef.current
    if (!m || !ready) return
    const source = m.getSource('trip')
    if (source) source.setData(trip || { type: 'FeatureCollection', features: [] })
  }, [trip, ready])

  useImperativeHandle(
    ref,
    () => ({
      getView() {
        const m = mapRef.current
        if (!m) return null
        const center = m.getCenter()
        return { lat: center.lat, lng: center.lng, zoom: m.getZoom(), bearing: m.getBearing(), pitch: m.getPitch() }
      },
      focusPlace(id) {
        openPlace(id, { fly: true })
      },
      fitPlaces() {
        const m = mapRef.current
        const bounds = placesBounds(latest.current.places)
        if (!m || !bounds) return
        m.fitBounds(bounds, { padding: fitPadding(m.getContainer()), maxZoom: latest.current.places.length === 1 ? 13 : 14, essential: false, duration: 1400 })
      },
      jumpTo(view) {
        const m = mapRef.current
        if (!m || !view) return
        m.easeTo({ center: [view.lng, view.lat], zoom: view.zoom, bearing: view.bearing || 0, pitch: view.pitch || 0, essential: false, duration: 900 })
      },
    }),
    [openPlace]
  )

  const pickStyle = next => {
    if (editable) latest.current.onStyleChange?.(next)
    else setOverride(next)
  }

  const onGeocoderSelect = result => {
    if (result.place) {
      openPlace(result.place.id, { fly: true })
      return
    }
    showDraft(
      { name: result.name, address: result.address, lat: result.lat, lng: result.lng, osm: result.osm || null, kind: result.kind || null },
      { fly: true, bbox: result.bbox && result.kind !== 'Address' ? result.bbox : null }
    )
  }

  const getProximity = () => {
    const m = mapRef.current
    if (!m) return {}
    const center = m.getCenter()
    return { lat: center.lat, lng: center.lng, zoom: m.getZoom() }
  }

  const visiblePlaces = fullscreen || showAll || places.length <= 6 ? places : places.slice(0, 5)
  const frameHeight = height || (editable ? 460 : 380)

  return (
    <div
      ref={wrapperRef}
      className={`bublr-map${fullscreen ? ' is-fullscreen' : ''}${showList ? ' has-list' : ''}`}
      css={wrapperStyle}
      role="region"
      aria-label={places.length ? `Map of ${places.length} ${places.length === 1 ? 'place' : 'places'}` : 'Map'}
      data-lenis-prevent={editable || fullscreen ? '' : undefined}
    >
      <Global styles={mapGlobalStyles} />
      <div className="bublr-map-frame" style={fullscreen ? undefined : { height: frameHeight }}>
        <div ref={containerRef} className="bublr-map-canvas" style={{ background: spaceBackground(base) }} />
        {!ready && !failed ? <div className="bublr-map-loading" aria-hidden="true" /> : null}
        {tilesFailed && !failed ? (
          <div className="bublr-map-failed is-tiles">
            <strong>The map couldn’t load.</strong>
            <span>Your network may be blocking map tiles.</span>
            <button type="button" onClick={() => retryRef.current?.()}>
              Try again
            </button>
          </div>
        ) : null}
        {failed ? (
          <div className="bublr-map-failed">
            <strong>The map can’t be shown in this browser.</strong>
            {places.length ? <span> The places are listed below.</span> : null}
          </div>
        ) : null}
      </div>

      {showList ? (
        <div className="bublr-map-list">
          <div className="bublr-map-list-head">
            <span>{places.length === 1 ? '1 place' : `${places.length} places`}</span>
            {data.connect && places.length > 1 ? (
              <span className="bublr-map-list-total">
                {formatDistance(places.slice(1).reduce((sum, p, i) => sum + distanceBetween(places[i], p), 0))}
              </span>
            ) : null}
          </div>
          <ol className={`bublr-map-listings${data.connect ? ' is-trip' : ''}`}>
            {visiblePlaces.map((place, index) => (
              <li key={place.id} className={place.id === activeId ? 'is-active' : undefined}>
                {data.connect && index > 0 ? (
                  <span className="bublr-map-leg">{formatDistance(distanceBetween(places[index - 1], place))}</span>
                ) : null}
                <button type="button" onClick={() => (failed ? null : openPlace(place.id, { fly: true }))} aria-current={place.id === activeId ? 'true' : undefined}>
                  <span className="bublr-map-pin" style={{ '--pin': place.color }} aria-hidden="true">
                    {data.connect ? <span>{index + 1}</span> : null}
                  </span>
                  <span className="bublr-map-listing">
                    <span className="bublr-map-listing-title">{place.name}</span>
                    {place.address ? <span className="bublr-map-listing-address">{place.address}</span> : null}
                    {place.note && (failed || fullscreen) ? <span className="bublr-map-listing-note">{place.note}</span> : null}
                  </span>
                </button>
              </li>
            ))}
          </ol>
          {!fullscreen && places.length > visiblePlaces.length ? (
            <button type="button" className="bublr-map-more" onClick={() => setShowAll(true)}>
              Show all {places.length} places
            </button>
          ) : null}
        </div>
      ) : null}

      {portals && showSearch
        ? createPortal(
            <Geocoder
              mode={editable ? 'world' : 'local'}
              places={places}
              collapsed={!editable}
              placeholder={editable ? 'Search for a place or address' : 'Search these places'}
              getProximity={getProximity}
              onSelect={onGeocoderSelect}
            />,
            portals.geocoder
          )
        : null}
      {portals ? createPortal(<StyleSwitcher value={base} onChange={pickStyle} />, portals.styles) : null}
    </div>
  )
})

export default MapBlock

// ---------------------------------------------------------------- styles

const wrapperStyle = css`
  ${blockTokens};
  position: relative;

  .bublr-map-frame {
    position: relative;
    container-type: inline-size;
    border-radius: 10px;
    overflow: hidden;
    border: 1px solid var(--blk-border);
    background: var(--blk-secondary);
    isolation: isolate;
  }

  .bublr-map-canvas {
    position: absolute;
    inset: 0;
  }

  .bublr-map-loading {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: linear-gradient(100deg, transparent 30%, rgba(255, 255, 255, 0.35) 50%, transparent 70%);
    background-size: 200% 100%;
    animation: bublr-map-shimmer 1.4s linear infinite;
  }

  @keyframes bublr-map-shimmer {
    from {
      background-position: 150% 0;
    }
    to {
      background-position: -50% 0;
    }
  }

  .bublr-map-failed {
    position: absolute;
    inset: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.25rem;
    padding: 1.5rem;
    text-align: center;
    font-size: 13px;
    color: var(--blk-muted);
  }

  .bublr-map-failed.is-tiles {
    inset: auto 50% 50% auto;
    transform: translate(50%, 50%);
    flex-direction: column;
    flex-wrap: nowrap;
    gap: 2px;
    width: max-content;
    max-width: calc(100% - 32px);
    padding: 12px 16px;
    border-radius: 6px;
    background: #fff;
    color: #404040;
    box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.1);
    font: 12px/18px 'Helvetica Neue', Arial, Helvetica, sans-serif;
    z-index: 3;
  }

  .bublr-map-failed.is-tiles strong {
    color: #1f1f1f;
    font-size: 13px;
  }

  .bublr-map-failed.is-tiles button {
    margin-top: 8px;
    padding: 5px 12px;
    border: 0;
    border-radius: 4px;
    background: #4264fb;
    color: #fff;
    font: 700 12px/18px 'Helvetica Neue', Arial, Helvetica, sans-serif;
    cursor: pointer;
  }

  .bublr-map-failed.is-tiles button:hover {
    background: #314ccd;
  }

  /* Store-locator list of places */
  .bublr-map-list {
    margin-top: 10px;
  }

  .bublr-map-list-total {
    text-transform: none;
    letter-spacing: 0;
  }

  .bublr-map-list-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    padding: 0 2px 6px;
    font-size: 12px;
    letter-spacing: 0.02em;
    text-transform: uppercase;
    color: var(--blk-muted);
  }

  .bublr-map-listings {
    list-style: none;
    margin: 0;
    padding: 0;
    border-top: 1px solid var(--blk-border);
  }

  .bublr-map-listings li {
    border-bottom: 1px solid var(--blk-border);
  }

  .bublr-map-listings button {
    display: flex;
    gap: 12px;
    align-items: flex-start;
    width: 100%;
    padding: 10px 6px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
    border-radius: 6px;
    transition: background-color 150ms ease;
  }

  .bublr-map-listings button:hover {
    background: var(--blk-highlight);
  }

  .bublr-map-listings li.is-active button {
    background: var(--blk-secondary-strong);
  }

  .bublr-map-listings button:focus-visible {
    outline: 2px solid var(--blk-ring);
    outline-offset: -2px;
  }

  .bublr-map-pin {
    flex: none;
    position: relative;
    width: 18px;
    height: 18px;
    margin-top: 1px;
    border-radius: 50% 50% 50% 0;
    transform: rotate(-45deg);
    background: var(--pin);
    box-shadow: inset 0 0 0 1.5px rgba(0, 0, 0, 0.12);
  }

  .bublr-map-pin::after {
    content: '';
    position: absolute;
    left: 5.5px;
    top: 5.5px;
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: #fff;
  }

  .is-trip .bublr-map-pin::after {
    display: none;
  }

  .bublr-map-pin span {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    transform: rotate(45deg);
    font-size: 10px;
    font-weight: 700;
    color: #fff;
    line-height: 1;
  }

  .bublr-map-listing {
    display: flex;
    flex-direction: column;
    min-width: 0;
    gap: 1px;
  }

  .bublr-map-listing-title {
    font-weight: 500;
    color: var(--blk-fg);
    line-height: 1.35;
  }

  .bublr-map-listing-address {
    font-size: 12.5px;
    color: var(--blk-muted);
    line-height: 1.4;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bublr-map-listing-note {
    margin-top: 4px;
    font-size: 12.5px;
    color: var(--blk-fg);
    opacity: 0.85;
    white-space: pre-line;
  }

  .bublr-map-leg {
    display: block;
    padding: 4px 0 0 36px;
    font-size: 11px;
    color: var(--blk-muted);
  }

  .bublr-map-leg::before {
    content: '↓ ';
  }

  .bublr-map-more {
    margin-top: 8px;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: 13px;
    color: var(--blk-muted);
    cursor: pointer;
    padding: 4px 2px;
  }

  .bublr-map-more:hover {
    color: var(--blk-fg);
  }

  /* Fullscreen: the list becomes the store locator's sidebar. */
  &.is-fullscreen {
    display: flex;
    width: 100%;
    height: 100%;
    background: var(--blk-bg);
  }

  &.is-fullscreen .bublr-map-frame {
    flex: 1;
    order: 2;
    border: 0;
    border-radius: 0;
    height: 100%;
  }

  &.is-fullscreen .bublr-map-list {
    order: 1;
    width: 33.3333%;
    min-width: 260px;
    max-width: 360px;
    height: 100%;
    margin: 0;
    overflow-y: auto;
    border-right: 1px solid var(--blk-border);
    background: var(--blk-bg);
    font-family: Inter, 'Helvetica Neue', Arial, sans-serif;
    font-size: 14px;
  }

  &.is-fullscreen .bublr-map-list-head {
    position: sticky;
    top: 0;
    z-index: 1;
    padding: 18px 18px 12px;
    background: var(--blk-bg);
    border-bottom: 1px solid var(--blk-border);
  }

  &.is-fullscreen .bublr-map-listings {
    border-top: 0;
  }

  &.is-fullscreen .bublr-map-listings button {
    padding: 14px 18px;
    border-radius: 0;
  }

  &.is-fullscreen .bublr-map-leg {
    padding-left: 48px;
  }

  @media (max-width: 640px) {
    &.is-fullscreen {
      flex-direction: column;
    }
    &.is-fullscreen .bublr-map-list {
      width: 100%;
      max-width: none;
      height: 38%;
      order: 2;
      border-right: 0;
      border-top: 1px solid var(--blk-border);
    }
    &.is-fullscreen .bublr-map-frame {
      order: 1;
    }
  }
`

/**
 * Mapbox UI details on top of maplibre-gl.css (which already matches Mapbox
 * GL's controls): popup typography and actions, the active marker, the
 * geocoder (from mapbox-gl-geocoder's stylesheet) and the style picker.
 */
const mapGlobalStyles = css`
  .bublr-map .maplibregl-map {
    font: 12px/20px 'Helvetica Neue', Arial, Helvetica, sans-serif;
  }

  .bublr-map .maplibregl-ctrl-group button + button {
    border-top: 1px solid #ddd;
  }

  .bublr-map .maplibregl-ctrl-attrib a {
    color: rgba(0, 0, 0, 0.75);
  }

  /* Markers */
  .bublr-map-marker {
    cursor: pointer;
  }

  .bublr-map-marker svg {
    transition: transform 200ms cubic-bezier(0.32, 0.72, 0, 1);
    transform-origin: 50% 100%;
  }

  .bublr-map-marker.is-active {
    z-index: 2;
  }

  .bublr-map-marker.is-active svg,
  .bublr-map-marker.is-draft svg {
    transform: scale(1.18);
  }

  .bublr-map-marker:focus-visible {
    outline: none;
  }

  .bublr-map-marker:focus-visible svg {
    filter: drop-shadow(0 0 0 #4264fb) drop-shadow(0 0 2px #4264fb);
  }

  /* Popups */
  .bublr-map-popup .maplibregl-popup-content {
    padding: 0;
    border-radius: 4px;
    overflow: hidden;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.1), 0 4px 14px rgba(0, 0, 0, 0.12);
    font: 12px/20px 'Helvetica Neue', Arial, Helvetica, sans-serif;
    color: #404040;
  }

  .bublr-map-popup .maplibregl-popup-close-button {
    width: 24px;
    height: 24px;
    font-size: 18px;
    line-height: 22px;
    color: #404040;
    border-radius: 0 4px 0 4px;
    z-index: 1;
  }

  .bublr-map-popup .maplibregl-popup-close-button:hover {
    background-color: rgba(0, 0, 0, 0.05);
  }

  .bublr-map-popup .bmp.has-photo ~ .maplibregl-popup-close-button {
    background-color: rgba(255, 255, 255, 0.92);
  }

  .bmp-photo {
    display: block;
    width: 100%;
    height: 140px;
    object-fit: cover;
    background: #f2f2f2;
  }

  .bmp-body {
    padding: 10px 12px 12px;
  }

  .bmp-eyebrow {
    font-size: 10px;
    line-height: 14px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: #8a8a8a;
    margin-bottom: 2px;
  }

  .bmp-title {
    margin: 0 18px 2px 0;
    font-size: 14px;
    line-height: 20px;
    font-weight: 700;
    color: #1f1f1f;
  }

  .bmp-address {
    margin: 0;
    color: #6b6b6b;
    font-size: 12px;
    line-height: 17px;
  }

  .bmp-note {
    margin: 6px 0 0;
    color: #404040;
    white-space: pre-line;
    font-size: 12.5px;
    line-height: 18px;
  }

  .bmp-coords {
    margin: 4px 0 0;
    font-family: 'Menlo', 'Bitstream Vera Sans Mono', 'Monaco', 'Consolas', monospace;
    font-size: 11px;
    color: #8a8a8a;
  }

  .bmp-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
    margin-top: 8px;
    padding-top: 8px;
    border-top: 1px solid #eee;
  }

  .bmp-link {
    color: #4264fb;
    font-weight: 600;
    text-decoration: none;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .bmp-link:hover {
    color: #314ccd;
    text-decoration: underline;
  }

  .bmp-add {
    display: inline-block;
    margin-top: 10px;
    padding: 6px 12px;
    border: 0;
    border-radius: 4px;
    background: #4264fb;
    color: #fff;
    font: 700 12px/18px 'Helvetica Neue', Arial, Helvetica, sans-serif;
    cursor: pointer;
    transition: background-color 120ms ease;
  }

  .bmp-add:hover {
    background: #314ccd;
  }

  .bmp-add:focus-visible {
    outline: 2px solid #4264fb;
    outline-offset: 2px;
  }

  /* Geocoder (after @mapbox/mapbox-gl-geocoder's stylesheet) */
  .maplibregl-ctrl-geocoder {
    font-size: 15px;
    line-height: 20px;
    font-family: 'Helvetica Neue', Arial, Helvetica, sans-serif;
    position: relative;
    background-color: #fff;
    width: 240px;
    width: min(360px, calc(100cqw - 70px));
    min-width: 0;
    z-index: 1;
    border-radius: 4px;
    box-shadow: 0 0 10px 2px rgba(0, 0, 0, 0.1);
    transition: width 0.25s, min-width 0.25s;
  }

  .maplibregl-ctrl-geocoder--input {
    font: inherit;
    width: 100%;
    border: 0;
    background-color: transparent;
    margin: 0;
    height: 36px;
    color: rgba(0, 0, 0, 0.75);
    padding: 6px 35px;
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
    box-sizing: border-box;
    border-radius: 4px;
  }

  .maplibregl-ctrl-geocoder--input::placeholder {
    color: rgba(0, 0, 0, 0.45);
  }

  .maplibregl-ctrl-geocoder--input:focus {
    color: rgba(0, 0, 0, 0.75);
    outline: 0;
    box-shadow: none;
  }

  .maplibregl-ctrl-geocoder--icon {
    display: inline-block;
    vertical-align: middle;
    fill: #757575;
  }

  .maplibregl-ctrl-geocoder--icon-search {
    position: absolute;
    top: 9px;
    left: 9px;
    width: 18px;
    height: 18px;
    pointer-events: none;
  }

  .maplibregl-ctrl-geocoder--pin-right > * {
    z-index: 2;
    position: absolute;
    right: 8px;
    top: 7px;
  }

  .maplibregl-ctrl-geocoder--button {
    padding: 0;
    margin: 0;
    border: none;
    cursor: pointer;
    background: #fff;
    line-height: 1;
    border-radius: 3px;
  }

  .maplibregl-ctrl-geocoder--button:hover .maplibregl-ctrl-geocoder--icon-close {
    fill: #909090;
  }

  .maplibregl-ctrl-geocoder--icon-close {
    width: 18px;
    height: 18px;
    margin-top: 2px;
  }

  .maplibregl-ctrl-geocoder--icon-loading {
    width: 22px;
    height: 22px;
    margin-top: 0;
    right: 6px !important;
    animation: bublr-geocoder-rotate 0.8s infinite cubic-bezier(0.45, 0.05, 0.55, 0.95);
  }

  @keyframes bublr-geocoder-rotate {
    from {
      transform: rotate(0);
    }
    to {
      transform: rotate(360deg);
    }
  }

  .maplibregl-ctrl-geocoder .suggestions {
    background-color: #fff;
    border-radius: 4px;
    left: 0;
    list-style: none;
    margin: 0;
    padding: 0;
    position: absolute;
    width: 100%;
    top: calc(100% + 6px);
    z-index: 1000;
    overflow: hidden;
    font-size: 13px;
    box-shadow: 0 0 10px 2px rgba(0, 0, 0, 0.1);
  }

  .maplibregl-ctrl-geocoder .suggestions > li > a {
    cursor: default;
    display: block;
    padding: 6px 12px;
    color: #404040;
  }

  .maplibregl-ctrl-geocoder .suggestions > .active > a,
  .maplibregl-ctrl-geocoder .suggestions > li > a:hover {
    color: #404040;
    background-color: #f3f3f3;
    text-decoration: none;
    cursor: pointer;
  }

  .maplibregl-ctrl-geocoder--suggestion-title {
    font-weight: bold;
  }

  .maplibregl-ctrl-geocoder--suggestion-title,
  .maplibregl-ctrl-geocoder--suggestion-address {
    text-overflow: ellipsis;
    overflow: hidden;
    white-space: nowrap;
  }

  .maplibregl-ctrl-geocoder--suggestion-address {
    color: #6b6b6b;
    font-size: 12px;
  }

  .maplibregl-ctrl-geocoder--error {
    padding: 6px 12px;
    color: #707070;
  }

  .maplibregl-ctrl-geocoder--powered-by {
    display: block;
    padding: 6px 12px;
    font-size: 11px;
    color: #8a8a8a;
    border-top: 1px solid #f0f0f0;
  }

  .maplibregl-ctrl-geocoder--powered-by a {
    color: #707070;
  }

  .maplibregl-ctrl-geocoder--collapsed {
    width: 36px;
    min-width: 36px;
    cursor: pointer;
  }

  .maplibregl-ctrl-geocoder--collapsed .maplibregl-ctrl-geocoder--input {
    padding-right: 0;
    cursor: pointer;
  }

  .maplibregl-ctrl-geocoder--collapsed .maplibregl-ctrl-geocoder--input::placeholder {
    color: transparent;
  }

  .maplibregl-ctrl-geocoder--collapsed:hover,
  .maplibregl-ctrl-geocoder--collapsed:focus-within {
    width: min(300px, calc(100cqw - 70px));
    cursor: auto;
  }

  .maplibregl-ctrl-geocoder--collapsed:hover .maplibregl-ctrl-geocoder--input::placeholder,
  .maplibregl-ctrl-geocoder--collapsed:focus-within .maplibregl-ctrl-geocoder--input::placeholder {
    color: rgba(0, 0, 0, 0.45);
  }

  /* Style picker */
  .bublr-styles-ctrl {
    position: relative;
    overflow: visible;
  }

  .bublr-style-switcher button.bublr-ctrl-styles {
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 4px;
  }

  .bublr-style-menu {
    position: absolute;
    top: 0;
    right: calc(100% + 8px);
    display: grid;
    grid-template-columns: repeat(2, 72px);
    gap: 6px;
    padding: 8px;
    background: #fff;
    border-radius: 4px;
    box-shadow: 0 0 0 2px rgba(0, 0, 0, 0.1);
    z-index: 3;
  }

  .bublr-style-menu button {
    display: flex !important;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    width: 72px !important;
    height: auto !important;
    padding: 4px 4px 2px !important;
    border: 0 !important;
    border-radius: 4px;
    background: transparent;
    font: 11px/14px 'Helvetica Neue', Arial, Helvetica, sans-serif;
    color: #404040;
    cursor: pointer;
  }

  .bublr-style-menu button:hover {
    background-color: rgba(0, 0, 0, 0.05);
  }

  .bublr-style-thumb {
    display: block;
    width: 64px;
    height: 48px;
    border-radius: 3px;
    overflow: hidden;
    box-shadow: 0 0 0 1px rgba(0, 0, 0, 0.12);
  }

  .bublr-style-thumb svg {
    display: block;
  }

  .bublr-style-menu button.is-selected .bublr-style-thumb {
    box-shadow: 0 0 0 2px #4264fb;
  }

  .bublr-style-menu button.is-selected .bublr-style-label {
    color: #4264fb;
    font-weight: 700;
  }
`
