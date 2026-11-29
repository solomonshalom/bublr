// The profile map: saved data, geocoder results, trip maths and the basemap
// styles (validated with MapLibre's own style-spec validator).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { validateStyleMin } from '@maplibre/maplibre-gl-style-spec'

const map = await import('../../src/lib/map.js')
const mapStyle = await import('../../src/lib/map-style.js')
const { toPublicUser } = await import('../../src/lib/public-user.js')

test('map: places are cleaned, clamped and deduplicated', () => {
  const out = map.normalizeMap({
    style: 'dark',
    places: [
      { id: 'a', name: '  Café\u0000 Odeon ', address: 'Limmatquai 2, Zürich', lat: '47.36667', lng: 8.5447, note: 'Line one\r\n\r\n\r\nLine two', color: '#e55e5e', link: 'https://odeon.ch', photo: 'http://insecure.example/x.jpg', osm: 'N123' },
      { id: 'a', name: 'Duplicate id', lat: 1, lng: 1 },
      { id: 'b', name: 'Off the map', lat: 89, lng: 0 },
      { id: 'c', name: '', address: 'Shibuya, Tokyo, Japan', lat: 35.66, lng: 499.7 },
      { id: 'd', name: 'Bad colour', lat: 0, lng: 0, color: 'red', link: 'javascript:alert(1)', osm: 'X1' },
      null,
      'nope',
    ],
    view: { lat: 95, lng: 190, zoom: 30, bearing: 270, pitch: 120 },
    showList: false,
    connect: 'yes',
  })
  assert.equal(out.style, 'dark')
  assert.equal(out.places.length, 3)
  const [cafe, tokyo, bad] = out.places
  assert.equal(cafe.name, 'Café Odeon')
  assert.equal(cafe.lat, 47.36667)
  assert.equal(cafe.note, 'Line one\n\nLine two')
  assert.equal(cafe.color, '#E55E5E')
  assert.equal(cafe.link, 'https://odeon.ch')
  assert.equal(cafe.photo, null)
  assert.equal(cafe.osm, 'N123')
  assert.equal(tokyo.name, 'Shibuya')
  assert.equal(tokyo.lng, 139.7)
  assert.equal(bad.color, map.DEFAULT_PLACE_COLOR)
  assert.equal(bad.link, null)
  assert.equal(bad.osm, null)
  assert.deepEqual(out.view, { lat: 85, lng: -170, zoom: 20, bearing: -90, pitch: 70 })
  assert.equal(out.showList, false)
  assert.equal(out.connect, false)
})

test('map: empty and unknown input becomes an empty map', () => {
  assert.deepEqual(map.normalizeMap(undefined), { style: 'auto', places: [], view: null, showList: true, connect: false })
  assert.equal(map.normalizeMap({ style: 'satellite' }).style, 'auto')
  assert.equal(map.mapHasContent({ places: [{ lat: 1, lng: 2 }] }), true)
  assert.equal(map.mapHasContent({ places: [] }), false)
  assert.equal(map.normalizeMap({ places: new Array(500).fill({ lat: 1, lng: 1 }) }).places.length, map.MAX_PLACES)
})

test('map: auto style follows the theme', () => {
  assert.equal(map.resolveBaseStyle('auto', false), 'streets')
  assert.equal(map.resolveBaseStyle('auto', true), 'dark')
  assert.equal(map.resolveBaseStyle('outdoors', true), 'outdoors')
})

test('map: bounds take the short way across the antimeridian', () => {
  assert.deepEqual(map.placesBounds([{ lat: 47, lng: 8 }, { lat: 52, lng: 13 }]), [[8, 47], [13, 52]])
  const [[west], [east]] = map.placesBounds([{ lat: 35.6, lng: 139.7 }, { lat: 21.3, lng: -157.8 }])
  assert.equal(west, 139.7)
  assert.equal(east, 202.2)
  assert.equal(map.placesBounds([]), null)
})

test('map: distances and the trip line', () => {
  const zurich = { lat: 47.3769, lng: 8.5417 }
  const bern = { lat: 46.948, lng: 7.4474 }
  const km = map.distanceBetween(zurich, bern) / 1000
  assert.ok(km > 94 && km < 97, `${km}`)
  assert.equal(map.formatDistance(350), '350 m')
  assert.equal(map.formatDistance(1234), '1.2 km')
  assert.equal(map.formatDistance(12400000), '12,400 km')
  const line = map.tripLine([zurich, bern, { lat: 35.6, lng: 139.7 }])
  assert.equal(line.features.length, 2)
  assert.equal(line.features[0].geometry.coordinates[0][0], 8.5417)
  assert.equal(map.tripLine([zurich]).features.length, 0)
  // Tokyo to Honolulu stays continuous instead of wrapping round the world.
  const pacific = map.greatCirclePoints({ lat: 35.6, lng: 139.7 }, { lat: 21.3, lng: -157.8 })
  for (let i = 1; i < pacific.length; i++) assert.ok(Math.abs(pacific[i][0] - pacific[i - 1][0]) < 30)
  assert.ok(pacific[pacific.length - 1][0] > 180)
})

test('map: links to OpenStreetMap', () => {
  assert.equal(map.osmUrl({ osm: 'W123', lat: 1, lng: 2 }), 'https://www.openstreetmap.org/way/123')
  assert.equal(map.osmUrl({ lat: 1.5, lng: 2.5 }), 'https://www.openstreetmap.org/?mlat=1.5&mlon=2.5#map=16/1.5/2.5')
  assert.equal(map.directionsUrl({ lat: 1.5, lng: 2.5 }), 'https://www.openstreetmap.org/directions?to=1.5%2C2.5')
})

test('map: Photon results read like Mapbox geocoder suggestions', () => {
  const results = map.fromPhotonResponse({
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [8.5447, 47.3667] },
        properties: { osm_type: 'N', osm_id: 240109189, name: 'Café Odeon', street: 'Limmatquai', housenumber: '2', postcode: '8001', city: 'Zürich', state: 'Zürich', country: 'Switzerland', type: 'house', osm_value: 'cafe' },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [13.38, 52.51] },
        properties: { osm_type: 'R', osm_id: 62422, name: 'Berlin', state: 'Berlin', country: 'Germany', type: 'city', extent: [13.08, 52.67, 13.76, 52.33] },
      },
      {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [13.38, 52.51] },
        properties: { osm_type: 'R', osm_id: 62422, name: 'Berlin', state: 'Berlin', country: 'Germany', type: 'city' },
      },
      { type: 'Feature', geometry: { type: 'Point', coordinates: [0, 0] }, properties: {} },
      { type: 'Feature', geometry: { type: 'LineString', coordinates: [] }, properties: { name: 'x' } },
    ],
  })
  assert.equal(results.length, 2)
  assert.deepEqual(results[0], {
    id: 'N240109189',
    name: 'Café Odeon',
    address: 'Limmatquai 2, 8001 Zürich, Switzerland',
    lat: 47.3667,
    lng: 8.5447,
    osm: 'N240109189',
    kind: 'Address',
    bbox: null,
  })
  assert.equal(results[1].address, 'Germany')
  assert.equal(results[1].kind, 'City')
  assert.deepEqual(results[1].bbox, [[13.08, 52.33], [13.76, 52.67]])
  assert.deepEqual(map.fromPhotonResponse(null), [])
})

test('map: search URLs carry the map centre and only Photon languages', () => {
  const url = new URL(map.photonSearchUrl('café odeon', { lat: 47.37689, lng: 368.54169, zoom: 12.6, lang: 'de-CH' }))
  assert.equal(url.origin + url.pathname, 'https://photon.komoot.io/api')
  assert.equal(url.searchParams.get('q'), 'café odeon')
  assert.equal(url.searchParams.get('lat'), '47.3769')
  assert.equal(url.searchParams.get('lon'), '8.5417')
  assert.equal(url.searchParams.get('zoom'), '13')
  assert.equal(url.searchParams.get('lang'), 'de')
  assert.equal(new URL(map.photonSearchUrl('x', { lang: 'nl' })).searchParams.get('lang'), null)
  const reverse = new URL(map.photonReverseUrl(47.1, 8.2))
  assert.equal(reverse.pathname, '/reverse')
  assert.equal(reverse.searchParams.get('lon'), '8.2')
})

test('map: typed coordinates and searching the writer’s own places', () => {
  assert.deepEqual(map.parseCoordinates('47.37689, 8.54169'), { lat: 47.37689, lng: 8.54169 })
  assert.deepEqual(map.parseCoordinates('-33.86 151.21'), { lat: -33.86, lng: 151.21 })
  assert.equal(map.parseCoordinates('Zürich'), null)
  assert.equal(map.parseCoordinates('91, 0'), null)
  const places = [
    { name: 'Odeon', address: 'Zürich', note: '' },
    { name: 'Kunsthaus Zürich', address: 'Heimplatz', note: '' },
    { name: 'Lake swim', address: '', note: 'Best spot near Zurich' },
  ]
  assert.deepEqual(map.searchPlaces(places, 'zurich').map(p => p.name), ['Kunsthaus Zürich', 'Odeon', 'Lake swim'])
  assert.deepEqual(map.searchPlaces(places, ''), [])
})

test('map styles: every basemap is a valid MapLibre style', () => {
  for (const base of ['streets', 'outdoors', 'light', 'dark']) {
    const style = mapStyle.buildMapStyle(base, { trip: map.tripLine([{ lat: 1, lng: 1 }, { lat: 2, lng: 2 }]) })
    assert.deepEqual(validateStyleMin(style).map(e => e.message), [], base)
    assert.equal(style.sources.openmaptiles.url, mapStyle.OPENFREEMAP_TILES)
    assert.deepEqual(style.projection, { type: 'globe' })
    assert.ok(style.layers.some(l => l.id === 'building-3d'))
    assert.deepEqual(style.layers.slice(-2).map(l => l.id), ['trip-casing', 'trip'])
    // Icons are named per basemap so a switched style never reuses old colours.
    const poi = style.layers.find(l => l.id === 'poi')
    assert.ok(JSON.stringify(poi.layout['icon-image']).includes(`poi-${base}-food`))
  }
  assert.equal(mapStyle.buildMapStyle('nope').metadata['bublr:base'], 'streets')
})

test('map styles: each POI class belongs to one group', () => {
  const all = Object.values(mapStyle.POI_GROUPS).flat()
  assert.equal(new Set(all).size, all.length)
  assert.equal(mapStyle.darken('#FFFFFF', 0.5), '#808080')
  assert.equal(mapStyle.poiIconColor('light', 'food'), mapStyle.PALETTES.light.poiMuted)
})

test('map styles: the night map has coloured POIs with light labels and stars', () => {
  assert.equal(mapStyle.lighten('#000000', 0.5), '#808080')
  const dark = mapStyle.buildMapStyle('dark')
  const poi = dark.layers.find(l => l.id === 'poi')
  const colours = JSON.stringify(poi.paint['text-color'])
  assert.ok(colours.includes(mapStyle.lighten(mapStyle.poiIconColor('dark', 'food'))))
  assert.notEqual(mapStyle.poiIconColor('dark', 'food'), mapStyle.poiIconColor('dark', 'shop'))
  assert.ok(mapStyle.spaceBackground('dark').includes('rgba(255,255,255'))
})

test('map: the fallback routes for tiles and search are reserved and proxied', async () => {
  const { isReservedUsername } = await import('../../src/lib/reserved-usernames.js')
  assert.equal(isReservedUsername('map-tiles'), true)
  assert.equal(isReservedUsername('map-search'), true)
  const { createRequire } = await import('node:module')
  const config = createRequire(import.meta.url)('../../next.config.js')
  const rewrites = await config.rewrites()
  // { beforeFiles (custom domains), afterFiles, fallback }
  const afterFiles = Array.isArray(rewrites) ? rewrites : rewrites.afterFiles
  assert.deepEqual(
    afterFiles.map(r => [r.source, r.destination]),
    [
      ['/map-tiles/:path*', `${mapStyle.OPENFREEMAP_ORIGIN}/:path*`],
      ['/map-search/:path*', `${map.PHOTON_URL}/:path*`],
    ]
  )
})

test('public user: the map goes out normalised', () => {
  const user = toPublicUser({ name: 'a', map: { places: [{ id: 'x', name: 'Home', lat: 10, lng: 20, color: 'nope' }], style: 'light' } })
  assert.equal(user.map.style, 'light')
  assert.equal(user.map.places[0].color, map.DEFAULT_PLACE_COLOR)
  assert.deepEqual(toPublicUser({ name: 'b' }).map.places, [])
})
