/**
 * Basemap styles for the profile map, in the look of Mapbox's Streets,
 * Outdoors, Light and Dark styles, drawn from OpenStreetMap data.
 *
 * Tiles come from OpenFreeMap (openfreemap.org: free, no key, OpenMapTiles
 * schema, built from OpenStreetMap). The style itself is written here, so no
 * third-party style or sprite is loaded: POI icons and the city dot are drawn
 * in the browser (components/blocks/map/map-icons.js) when MapLibre asks for
 * them by name ("poi-<base>-<group>", "place-dot-<base>", "peak-<base>",
 * "road-shield-<base>"), so each basemap gets its own colours.
 *
 * Pure data: safe to import on the server and in tests.
 */

export const OPENFREEMAP_ORIGIN = 'https://tiles.openfreemap.org'
export const OPENFREEMAP_TILES = `${OPENFREEMAP_ORIGIN}/planet`
export const OPENFREEMAP_GLYPHS = `${OPENFREEMAP_ORIGIN}/fonts/{fontstack}/{range}.pbf`

const FONT = {
  regular: ['Noto Sans Regular'],
  bold: ['Noto Sans Bold'],
  italic: ['Noto Sans Italic'],
}

// ---------------------------------------------------------------- palettes

const POI_COLORS = {
  food: '#F2862F',
  cafe: '#E97C2A',
  shop: '#4A7EE6',
  lodging: '#8E6CEF',
  park: '#3E9F52',
  culture: '#9C5DC9',
  transit: '#3B6FD8',
  health: '#E0464F',
  education: '#A47B3E',
  service: '#7C8794',
}

const POI_COLORS_NIGHT = {
  food: '#D27A33',
  cafe: '#C9712D',
  shop: '#4D72D1',
  lodging: '#7C64D3',
  park: '#3C8F53',
  culture: '#8C5DBB',
  transit: '#3F66C6',
  health: '#C9464E',
  education: '#9A7742',
  service: '#5F6C84',
}

// A few hundred stars behind the globe at night: tiny radial gradients on two
// tile sizes that don't line up, so the pattern doesn't visibly repeat.
function starLayer(tile, stars) {
  return stars
    .map(([x, y, r, a]) => `radial-gradient(${r}px ${r}px at ${x}px ${y}px, rgba(255,255,255,${a}) 50%, transparent 100%) 0 0 / ${tile}px ${tile}px repeat`)
    .join(', ')
}
const STARS = [
  starLayer(173, [[12, 22, 1, 0.8], [61, 140, 0.8, 0.5], [97, 48, 1.1, 0.7], [139, 101, 0.7, 0.45], [33, 87, 0.6, 0.4], [158, 9, 0.9, 0.6]]),
  starLayer(251, [[40, 190, 0.9, 0.55], [118, 23, 0.7, 0.4], [201, 134, 1.2, 0.75], [229, 61, 0.6, 0.35], [77, 241, 0.8, 0.5]]),
].join(', ')

export const PALETTES = {
  streets: {
    space: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #eaf3fb 55%, #d8e7f4 100%)',
    sky: '#cfe5f7',
    horizon: '#ffffff',
    fog: '#ffffff',
    bg: '#F5F3EE',
    water: '#90D1F1',
    waterLine: '#7EC7EC',
    waterText: '#3B7DA6',
    wood: '#CFE6B6',
    grass: '#D9EEC4',
    park: '#C6E6AA',
    parkText: '#3F7D3A',
    farmland: '#F0F1E4',
    sand: '#F4ECCF',
    ice: '#F4FAFD',
    wetland: '#D3EBDC',
    rock: '#E7E4DF',
    residential: '#F1EEE9',
    hospital: '#F8E4E4',
    school: '#F3EDD7',
    cemetery: '#DCEAD1',
    pitch: '#CDE8B9',
    industrial: '#EEEAE6',
    building: '#E8E4DE',
    buildingOutline: '#DCD6CD',
    extrusion: '#E6E1DA',
    aeroway: '#E3E0EB',
    motorway: '#FFA35C',
    motorwayCase: '#E3884A',
    trunk: '#FFCB66',
    trunkCase: '#E5AE4C',
    primary: '#FFFFFF',
    primaryCase: '#D8D0C3',
    minor: '#FFFFFF',
    minorCase: '#E1DBD1',
    service: '#FFFFFF',
    path: '#C9BDA9',
    rail: '#C3BDB5',
    ferry: '#5AA3DA',
    tunnel: '#F7F5F1',
    boundary: '#A99DC2',
    boundaryState: '#C8BFD6',
    text: '#333333',
    halo: '#FFFFFF',
    roadText: '#59554F',
    placeText: '#3A3A3A',
    cityText: '#1C1C1C',
    stateText: '#8A8195',
    countryText: '#232323',
    poiText: null, // coloured by category
    poiIcons: POI_COLORS,
    peak: '#8A6A47',
  },
  outdoors: {
    space: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #eef3e6 55%, #dde7d2 100%)',
    sky: '#d4e8f2',
    horizon: '#ffffff',
    fog: '#f6f8f1',
    bg: '#EDECE1',
    water: '#8ECBEA',
    waterLine: '#79BFE3',
    waterText: '#33739B',
    wood: '#B9D99E',
    grass: '#CFE6B7',
    park: '#B4D897',
    parkText: '#356E2E',
    farmland: '#E7E9D1',
    sand: '#EFE3BC',
    ice: '#F2F8FC',
    wetland: '#C7E2D0',
    rock: '#DEDAD1',
    residential: '#E8E6DB',
    hospital: '#F2DEDB',
    school: '#ECE5CD',
    cemetery: '#D2E2C2',
    pitch: '#C3E0AC',
    industrial: '#E4E1D9',
    building: '#DEDBD2',
    buildingOutline: '#CFCBC0',
    extrusion: '#DCD8CE',
    aeroway: '#DCDBE2',
    motorway: '#F6A35F',
    motorwayCase: '#D9884A',
    trunk: '#F8C66A',
    trunkCase: '#D9A84F',
    primary: '#FFFFFF',
    primaryCase: '#CFC8B8',
    minor: '#FFFFFF',
    minorCase: '#D6D0C1',
    service: '#FBFAF6',
    path: '#9C6F48',
    rail: '#B9B3A8',
    ferry: '#4C97CF',
    tunnel: '#F3F2EC',
    boundary: '#9C8FB5',
    boundaryState: '#BEB4CC',
    text: '#3B3A2F',
    halo: '#FFFFFF',
    roadText: '#5A564B',
    placeText: '#3A392F',
    cityText: '#1F1F18',
    stateText: '#857D8B',
    countryText: '#232319',
    poiText: null,
    poiIcons: POI_COLORS,
    peak: '#7A5631',
  },
  light: {
    space: 'radial-gradient(circle at 50% 45%, #ffffff 0%, #f1f1f1 60%, #e4e4e4 100%)',
    sky: '#e9edf0',
    horizon: '#ffffff',
    fog: '#ffffff',
    bg: '#F5F5F3',
    water: '#D1DAE0',
    waterLine: '#C9D3DA',
    waterText: '#8E9CA6',
    wood: '#ECEEE8',
    grass: '#EEF0EA',
    park: '#E6ECE1',
    parkText: '#8C9A88',
    farmland: '#F3F3F0',
    sand: '#F1F0EB',
    ice: '#FAFAFA',
    wetland: '#EAEEEA',
    rock: '#EEEEEC',
    residential: '#F2F2F0',
    hospital: '#F2EDED',
    school: '#F1F0EC',
    cemetery: '#E9ECE6',
    pitch: '#E8ECE4',
    industrial: '#F0F0EE',
    building: '#EAEAE7',
    buildingOutline: '#E0E0DD',
    extrusion: '#E9E9E6',
    aeroway: '#EBEBEB',
    motorway: '#FFFFFF',
    motorwayCase: '#D6D6D3',
    trunk: '#FFFFFF',
    trunkCase: '#D9D9D6',
    primary: '#FFFFFF',
    primaryCase: '#DCDCD9',
    minor: '#FFFFFF',
    minorCase: '#E3E3E0',
    service: '#FFFFFF',
    path: '#DADAD7',
    rail: '#DADADA',
    ferry: '#BFCBD3',
    tunnel: '#F7F7F6',
    boundary: '#BDBDBD',
    boundaryState: '#D5D5D5',
    text: '#7A7A7A',
    halo: '#FFFFFF',
    roadText: '#8A8A8A',
    placeText: '#6B6B6B',
    cityText: '#4A4A4A',
    stateText: '#A3A3A3',
    countryText: '#555555',
    poiText: '#8F8F8F',
    poiIcons: null, // one muted colour
    poiMuted: '#A9A9A9',
    peak: '#A0A0A0',
  },
  // A night palette (after Mapbox Standard at night) rather than the flat
  // grey of the old Mapbox Dark, so a dark profile's map still has colour.
  dark: {
    space: `${STARS}, radial-gradient(ellipse at 50% 55%, #1c2a4a 0%, #0d1429 46%, #05070f 100%)`,
    sky: '#0b1222',
    horizon: '#3d5a9e',
    fog: '#17223f',
    bg: '#242C3B',
    water: '#0D182B',
    waterLine: '#15253D',
    waterText: '#6F8FBA',
    wood: '#1D2C2A',
    grass: '#1F2D2C',
    park: '#1A3028',
    parkText: '#6FA085',
    farmland: '#212834',
    sand: '#2A2C31',
    ice: '#2D3545',
    wetland: '#1C2C30',
    rock: '#262B34',
    residential: '#262E3D',
    hospital: '#2E2531',
    school: '#29293B',
    cemetery: '#1E2C2A',
    pitch: '#1C2E29',
    industrial: '#28303E',
    building: '#2A3242',
    buildingOutline: '#222A37',
    extrusion: '#303A4D',
    aeroway: '#272D3C',
    motorway: '#7184B0',
    motorwayCase: '#141A25',
    trunk: '#5E6F98',
    trunkCase: '#141A25',
    primary: '#4A5778',
    primaryCase: '#161C27',
    minor: '#3A4562',
    minorCase: '#18202B',
    service: '#323C55',
    path: '#4A566F',
    rail: '#414B63',
    ferry: '#33598A',
    tunnel: '#2A3244',
    boundary: '#717DA3',
    boundaryState: '#4B5572',
    text: '#AEB8CA',
    halo: '#10151F',
    roadText: '#9AA6BC',
    placeText: '#BCC5D5',
    cityText: '#E8EDF5',
    stateText: '#8490A8',
    countryText: '#D5DCE8',
    poiText: null,
    poiIcons: POI_COLORS_NIGHT,
    poiTextLight: true,
    peak: '#9AA6BC',
  },
}

// ---------------------------------------------------------------- POI groups

export const POI_GROUPS = {
  food: ['restaurant', 'fast_food', 'food_court', 'bbq'],
  cafe: ['cafe', 'bar', 'beer', 'pub', 'ice_cream', 'bakery', 'biergarten', 'nightclub', 'confectionery'],
  shop: ['shop', 'grocery', 'supermarket', 'convenience', 'clothing_store', 'books', 'jewelry', 'gift', 'florist', 'hairdresser', 'alcohol_shop', 'butcher', 'furniture', 'shoe', 'toy', 'mobile_phone', 'mall', 'marketplace', 'deli', 'optician', 'hardware', 'electronics', 'department_store', 'bicycle', 'chemist', 'cosmetics', 'perfumery'],
  lodging: ['lodging', 'campsite', 'hotel', 'hostel', 'motel', 'guest_house', 'alpine_hut', 'shelter', 'caravan_site'],
  park: ['park', 'garden', 'playground', 'picnic_site', 'golf', 'dog_park', 'zoo', 'swimming', 'swimming_pool', 'stadium', 'sports', 'pitch', 'fitness', 'water_park', 'beach'],
  culture: ['museum', 'art_gallery', 'theatre', 'cinema', 'music', 'attraction', 'castle', 'monument', 'town_hall', 'place_of_worship', 'viewpoint', 'memorial', 'artwork', 'arts_centre'],
  transit: ['bus', 'railway', 'aerialway', 'ferry_terminal', 'harbor', 'airport', 'airfield', 'entrance', 'taxi', 'bicycle_rental', 'parking'],
  health: ['hospital', 'pharmacy', 'dentist', 'doctors', 'veterinary', 'clinic'],
  education: ['school', 'college', 'university', 'library', 'kindergarten'],
}

const POI_GROUP_NAMES = [...Object.keys(POI_GROUPS), 'service']

/** ['match', class, [...], 'food', ..., 'service'] for any POI group property. */
function matchPoiGroup(valueFor) {
  const expression = ['match', ['get', 'class']]
  for (const [group, classes] of Object.entries(POI_GROUPS)) {
    expression.push(classes, valueFor(group))
  }
  expression.push(valueFor('service'))
  return expression
}

export const POI_GROUP_LIST = POI_GROUP_NAMES

// ---------------------------------------------------------------- helpers

const name = ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ['get', 'name']]
const localName = ['coalesce', ['get', 'name'], ['get', 'name:en']]
const classIs = (...classes) => ['match', ['get', 'class'], classes, true, false]
const notBrunnel = ['!', ['match', ['get', 'brunnel'], ['bridge', 'tunnel'], true, false]]
const brunnelIs = value => ['==', ['get', 'brunnel'], value]
// MapLibre reports Multi* geometries by their own names.
const isPolygon = ['match', ['geometry-type'], ['Polygon', 'MultiPolygon'], true, false]
const isPoint = ['match', ['geometry-type'], ['Point', 'MultiPoint'], true, false]
const isLine = ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false]

const ROAD_CLASSES = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'raceway', 'busway']

// Line widths (px) per road class at zooms 5 / 10 / 13 / 16 / 19.
const ROAD_WIDTHS = {
  motorway: [0.6, 1.6, 3.2, 9, 30],
  trunk: [0.5, 1.4, 3, 8.5, 28],
  primary: [0.2, 1.1, 2.6, 8, 26],
  secondary: [0, 0.7, 2, 7, 24],
  tertiary: [0, 0.5, 1.7, 6.5, 22],
  minor: [0, 0, 0.9, 5, 18],
  service: [0, 0, 0.4, 2.6, 10],
  track: [0, 0, 0.4, 2, 8],
  raceway: [0, 0, 0.8, 3, 10],
  busway: [0, 0, 0.8, 3, 10],
}
const WIDTH_ZOOMS = [5, 10, 13, 16, 19]

function roadWidth(extra = 0, scale = 1) {
  const expression = ['interpolate', ['exponential', 1.5], ['zoom']]
  WIDTH_ZOOMS.forEach((zoom, i) => {
    const byClass = ['match', ['get', 'class']]
    for (const cls of ROAD_CLASSES) {
      const base = ROAD_WIDTHS[cls][i]
      byClass.push(cls, base > 0 ? base * scale + extra * (i < 2 ? 0.5 : 1) : 0)
    }
    byClass.push(0)
    expression.push(zoom, byClass)
  })
  return expression
}

function roadColor(p, kind) {
  const c = kind === 'case'
  return [
    'match',
    ['get', 'class'],
    'motorway', c ? p.motorwayCase : p.motorway,
    'trunk', c ? p.trunkCase : p.trunk,
    'primary', c ? p.primaryCase : p.primary,
    ['secondary', 'tertiary'], c ? p.primaryCase : p.minor,
    ['minor', 'busway', 'raceway'], c ? p.minorCase : p.minor,
    c ? p.minorCase : p.service,
  ]
}

const roadRank = [
  'match',
  ['get', 'class'],
  'motorway', 10,
  'trunk', 9,
  'primary', 8,
  'secondary', 7,
  'tertiary', 6,
  'minor', 5,
  'busway', 4,
  'service', 3,
  2,
]

const halo = (p, width = 1.4) => ({ 'text-color': p.text, 'text-halo-color': p.halo, 'text-halo-width': width, 'text-halo-blur': 0.4 })

// ---------------------------------------------------------------- layers

function layers(p, base) {
  const isDark = base === 'dark'
  const outdoors = base === 'outdoors'
  const muted = !p.poiIcons
  const out = []
  const add = layer => out.push(layer)

  add({ id: 'background', type: 'background', paint: { 'background-color': p.bg } })

  // Land cover and use
  add({
    id: 'landcover',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'landcover',
    filter: classIs('wood', 'grass', 'farmland', 'wetland', 'sand', 'ice', 'rock'),
    paint: {
      'fill-color': ['match', ['get', 'class'], 'wood', p.wood, 'grass', p.grass, 'farmland', p.farmland, 'wetland', p.wetland, 'sand', p.sand, 'ice', p.ice, p.rock],
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 0, outdoors ? 0.9 : 0.6, 8, outdoors ? 1 : 0.85, 12, 1],
      'fill-antialias': false,
    },
  })
  add({
    id: 'landuse',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'landuse',
    filter: classIs('residential', 'suburb', 'neighbourhood', 'hospital', 'school', 'college', 'university', 'kindergarten', 'cemetery', 'stadium', 'pitch', 'playground', 'industrial', 'commercial', 'retail', 'garages', 'railway', 'zoo', 'theme_park'),
    minzoom: 9,
    paint: {
      'fill-color': [
        'match',
        ['get', 'class'],
        ['residential', 'suburb', 'neighbourhood'], p.residential,
        'hospital', p.hospital,
        ['school', 'college', 'university', 'kindergarten'], p.school,
        'cemetery', p.cemetery,
        ['stadium', 'pitch', 'playground', 'zoo', 'theme_park'], p.pitch,
        p.industrial,
      ],
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 9, 0, 11, 1],
    },
  })
  add({
    id: 'park',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'park',
    filter: isPolygon,
    paint: {
      'fill-color': p.park,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 4, outdoors ? 0.55 : 0.35, 10, outdoors ? 0.8 : 0.7, 13, 1],
    },
  })
  if (outdoors) {
    add({
      id: 'park-outline',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'park',
      minzoom: 7,
      filter: isPolygon,
      paint: { 'line-color': '#7FB46A', 'line-width': ['interpolate', ['linear'], ['zoom'], 7, 0.5, 14, 1.6], 'line-dasharray': [3, 2], 'line-opacity': 0.7 },
    })
  }

  // Water
  add({
    id: 'waterway',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'waterway',
    filter: ['all', ['!=', ['get', 'brunnel'], 'tunnel'], classIs('river', 'stream', 'canal', 'drain', 'ditch')],
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: {
      'line-color': p.waterLine,
      'line-width': [
        'interpolate',
        ['exponential', 1.4],
        ['zoom'],
        8, ['match', ['get', 'class'], ['river', 'canal'], 0.8, 0],
        13, ['match', ['get', 'class'], ['river', 'canal'], 2.5, 0.8],
        18, ['match', ['get', 'class'], ['river', 'canal'], 16, 4],
      ],
    },
  })
  add({
    id: 'water',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'water',
    filter: ['!=', ['get', 'brunnel'], 'tunnel'],
    paint: { 'fill-color': p.water, 'fill-antialias': true, 'fill-outline-color': p.water },
  })
  if (base !== 'light') {
    // The soft rim along shores that Mapbox Streets has.
    add({
      id: 'water-shore',
      type: 'line',
      source: 'openmaptiles',
      'source-layer': 'water',
      minzoom: 10,
      filter: ['!=', ['get', 'brunnel'], 'tunnel'],
      paint: { 'line-color': p.waterLine, 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.5, 16, 2], 'line-opacity': 0.6 },
    })
  }

  // Airports
  add({
    id: 'aeroway-area',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'aeroway',
    minzoom: 11,
    filter: isPolygon,
    paint: { 'fill-color': p.aeroway, 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 11, 0, 12, 1] },
  })
  add({
    id: 'aeroway-runway',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'aeroway',
    minzoom: 11,
    filter: ['all', isLine, classIs('runway', 'taxiway')],
    paint: {
      'line-color': isDark ? '#323A4C' : '#D3D0DD',
      'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 11, ['match', ['get', 'class'], 'runway', 2, 0.5], 17, ['match', ['get', 'class'], 'runway', 60, 16]],
    },
  })

  // Buildings, flat until they rise at z15
  add({
    id: 'building',
    type: 'fill',
    source: 'openmaptiles',
    'source-layer': 'building',
    minzoom: 13,
    maxzoom: 15.5,
    paint: {
      'fill-color': p.building,
      'fill-outline-color': p.buildingOutline,
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14, 1, 15, 1, 15.5, 0],
    },
  })

  // Tunnels
  add({
    id: 'tunnel-casing',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 12,
    filter: ['all', brunnelIs('tunnel'), classIs(...ROAD_CLASSES)],
    layout: { 'line-join': 'round' },
    paint: { 'line-color': roadColor(p, 'case'), 'line-width': roadWidth(2), 'line-dasharray': [0.5, 0.25], 'line-opacity': 0.8 },
  })
  add({
    id: 'tunnel',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 12,
    filter: ['all', brunnelIs('tunnel'), classIs(...ROAD_CLASSES)],
    layout: { 'line-join': 'round' },
    paint: { 'line-color': p.tunnel, 'line-width': roadWidth() },
  })

  // Paths and rail
  add({
    id: 'path',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: outdoors ? 12 : 14,
    filter: ['all', classIs('path'), ['!=', ['get', 'brunnel'], 'tunnel']],
    layout: { 'line-join': 'round' },
    paint: {
      'line-color': p.path,
      'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 13, outdoors ? 0.8 : 0.5, 16, outdoors ? 1.8 : 1.2, 19, 3],
      'line-dasharray': [2, 1.2],
    },
  })
  add({
    id: 'road-casing',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 6,
    filter: ['all', notBrunnel, classIs(...ROAD_CLASSES), ['!=', ['get', 'class'], 'track']],
    layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': roadRank },
    paint: {
      'line-color': roadColor(p, 'case'),
      'line-width': roadWidth(isDark ? 1 : 2),
      'line-opacity': ['interpolate', ['linear'], ['zoom'], 6, 0.5, 10, 1],
    },
  })
  add({
    id: 'road',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 5,
    filter: ['all', notBrunnel, classIs(...ROAD_CLASSES)],
    layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': roadRank },
    paint: { 'line-color': roadColor(p, 'fill'), 'line-width': roadWidth() },
  })
  add({
    id: 'rail',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 10,
    filter: ['all', classIs('rail', 'transit'), ['!=', ['get', 'brunnel'], 'tunnel']],
    paint: { 'line-color': p.rail, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 10, 0.6, 14, 1.2, 18, 3] },
  })
  add({
    id: 'rail-hatch',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 14,
    filter: ['all', classIs('rail', 'transit'), ['!=', ['get', 'brunnel'], 'tunnel']],
    paint: { 'line-color': p.rail, 'line-width': ['interpolate', ['exponential', 1.4], ['zoom'], 14, 3, 18, 8], 'line-dasharray': [0.15, 2.5] },
  })
  add({
    id: 'ferry',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 9,
    filter: classIs('ferry'),
    paint: { 'line-color': p.ferry, 'line-width': ['interpolate', ['linear'], ['zoom'], 9, 0.5, 16, 1.5], 'line-dasharray': [3, 3], 'line-opacity': 0.8 },
  })

  // Bridges
  add({
    id: 'bridge-casing',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 12,
    filter: ['all', brunnelIs('bridge'), classIs(...ROAD_CLASSES)],
    layout: { 'line-join': 'round', 'line-sort-key': roadRank },
    paint: { 'line-color': roadColor(p, 'case'), 'line-width': roadWidth(isDark ? 1.5 : 2.5) },
  })
  add({
    id: 'bridge',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'transportation',
    minzoom: 12,
    filter: ['all', brunnelIs('bridge'), classIs(...ROAD_CLASSES)],
    layout: { 'line-join': 'round', 'line-sort-key': roadRank },
    paint: { 'line-color': roadColor(p, 'fill'), 'line-width': roadWidth() },
  })

  // 3D buildings, rising as the map zooms in (as in Mapbox's 3D buildings)
  add({
    id: 'building-3d',
    type: 'fill-extrusion',
    source: 'openmaptiles',
    'source-layer': 'building',
    minzoom: 15,
    filter: ['!=', ['get', 'hide_3d'], true],
    paint: {
      'fill-extrusion-color': p.extrusion,
      'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['coalesce', ['get', 'render_height'], 6]],
      'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 15, 0, 16, ['coalesce', ['get', 'render_min_height'], 0]],
      'fill-extrusion-opacity': isDark ? 0.85 : 0.9,
      'fill-extrusion-vertical-gradient': true,
    },
  })

  // Borders
  add({
    id: 'boundary-state',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'boundary',
    minzoom: 3,
    filter: ['all', ['==', ['get', 'admin_level'], 4], ['!=', ['get', 'maritime'], 1]],
    layout: { 'line-join': 'round' },
    paint: { 'line-color': p.boundaryState, 'line-width': ['interpolate', ['linear'], ['zoom'], 3, 0.4, 10, 1.2], 'line-dasharray': [2.5, 1.5] },
  })
  add({
    id: 'boundary-country',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['!=', ['get', 'maritime'], 1], ['!=', ['get', 'disputed'], 1]],
    layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': p.boundary, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 4, 1.2, 10, 2.2] },
  })
  add({
    id: 'boundary-disputed',
    type: 'line',
    source: 'openmaptiles',
    'source-layer': 'boundary',
    filter: ['all', ['==', ['get', 'admin_level'], 2], ['==', ['get', 'disputed'], 1]],
    layout: { 'line-join': 'round' },
    paint: { 'line-color': p.boundary, 'line-width': ['interpolate', ['linear'], ['zoom'], 0, 0.6, 4, 1.2, 10, 2.2], 'line-dasharray': [2, 2] },
  })

  // ---- labels
  add({
    id: 'waterway-label',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'waterway',
    minzoom: 13,
    filter: ['all', ['has', 'name'], classIs('river', 'canal', 'stream')],
    layout: {
      'symbol-placement': 'line',
      'text-field': localName,
      'text-font': FONT.italic,
      'text-size': ['interpolate', ['linear'], ['zoom'], 13, 11, 18, 14],
      'text-letter-spacing': 0.05,
      'symbol-spacing': 400,
    },
    paint: { ...halo(p, 1.2), 'text-color': p.waterText },
  })
  add({
    id: 'water-label',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'water_name',
    filter: ['all', isPoint, ['!', classIs('ocean', 'sea')]],
    layout: {
      'text-field': name,
      'text-font': FONT.italic,
      'text-size': ['interpolate', ['linear'], ['zoom'], 6, 11, 14, 15],
      'text-max-width': 7,
      'text-letter-spacing': 0.04,
    },
    paint: { ...halo(p, 1.2), 'text-color': p.waterText },
  })
  add({
    id: 'water-label-line',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'water_name',
    filter: isLine,
    layout: { 'symbol-placement': 'line', 'text-field': name, 'text-font': FONT.italic, 'text-size': 12, 'text-letter-spacing': 0.08 },
    paint: { ...halo(p, 1.2), 'text-color': p.waterText },
  })
  add({
    id: 'ocean-label',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'water_name',
    maxzoom: 9,
    filter: ['all', isPoint, classIs('ocean', 'sea')],
    layout: {
      'text-field': name,
      'text-font': FONT.italic,
      'text-size': ['interpolate', ['linear'], ['zoom'], 1, ['match', ['get', 'class'], 'ocean', 13, 10], 6, ['match', ['get', 'class'], 'ocean', 18, 14]],
      'text-max-width': 6,
      'text-letter-spacing': 0.18,
      'text-line-height': 1.3,
    },
    paint: { 'text-color': p.waterText, 'text-halo-color': p.water, 'text-halo-width': 0.5 },
  })
  add({
    id: 'park-label',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'park',
    minzoom: 9,
    filter: ['all', isPoint, ['has', 'name']],
    layout: {
      'text-field': localName,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 9, 10, 14, 12],
      'text-max-width': 8,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { ...halo(p), 'text-color': p.parkText },
  })
  add({
    id: 'road-label',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'transportation_name',
    minzoom: 12,
    filter: ['all', ['has', 'name'], classIs('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'busway')],
    layout: {
      'symbol-placement': 'line',
      'text-field': localName,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 10.5, 9.5], 18, ['match', ['get', 'class'], ['motorway', 'trunk', 'primary'], 16, 14]],
      'text-letter-spacing': 0.01,
      'text-max-angle': 30,
      'text-padding': 2,
      'symbol-spacing': 320,
    },
    paint: { ...halo(p, 1.6), 'text-color': p.roadText },
  })
  add({
    id: 'road-shield',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'transportation_name',
    minzoom: 7,
    maxzoom: 14,
    filter: ['all', ['has', 'ref'], ['<=', ['coalesce', ['get', 'ref_length'], 9], 6], classIs('motorway', 'trunk')],
    layout: {
      'symbol-placement': 'line',
      'symbol-spacing': 600,
      'text-field': ['get', 'ref'],
      'text-font': FONT.bold,
      'text-size': 10,
      'text-rotation-alignment': 'viewport',
      'icon-image': `road-shield-${base}`,
      'icon-rotation-alignment': 'viewport',
      'icon-text-fit': 'both',
      'icon-text-fit-padding': [1, 4, 1, 4],
    },
    paint: { 'text-color': isDark ? '#C8D0DE' : '#3b3b3b' },
  })
  add({
    id: 'housenumber',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'housenumber',
    minzoom: 17,
    layout: { 'text-field': ['get', 'housenumber'], 'text-font': FONT.regular, 'text-size': 10, 'text-padding': 4 },
    paint: { 'text-color': isDark ? '#62708A' : '#A39D93', 'text-halo-color': p.halo, 'text-halo-width': 1 },
  })
  add({
    id: 'poi',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'poi',
    minzoom: 14,
    filter: [
      'all',
      ['has', 'name'],
      ['<=', ['coalesce', ['get', 'rank'], 99], ['step', ['zoom'], 18, 15, 30, 16, 60, 17, 999]],
    ],
    layout: {
      'icon-image': matchPoiGroup(group => `poi-${base}-${group}`),
      'icon-size': ['interpolate', ['linear'], ['zoom'], 14, 0.85, 17, 1],
      'text-field': localName,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 14, 10.5, 18, 12],
      'text-anchor': 'top',
      'text-offset': [0, 1],
      'text-max-width': 8,
      'text-padding': 2,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: {
      ...halo(p, 1.4),
      'text-color': muted ? p.poiText : matchPoiGroup(group => labelTone(p)(p.poiIcons[group] || POI_COLORS.service)),
    },
  })
  add({
    id: 'airport-label',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'aerodrome_label',
    minzoom: 9,
    filter: ['has', 'name'],
    layout: {
      'icon-image': `poi-${base}-transit`,
      'text-field': name,
      'text-font': FONT.regular,
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 1],
      'text-max-width': 8,
    },
    paint: { ...halo(p), 'text-color': muted ? p.poiText : labelTone(p)(p.poiIcons.transit) },
  })
  add({
    id: 'peak',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'mountain_peak',
    minzoom: outdoors ? 9 : 12,
    filter: ['has', 'name'],
    layout: {
      'icon-image': `peak-${base}`,
      'text-field': ['case', ['has', 'ele'], ['format', localName, {}, '\n', {}, ['concat', ['to-string', ['get', 'ele']], ' m'], { 'font-scale': 0.85 }], localName],
      'text-font': FONT.regular,
      'text-size': 11,
      'text-anchor': 'top',
      'text-offset': [0, 0.7],
      'text-max-width': 8,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { ...halo(p), 'text-color': p.peak },
  })

  // Places
  add({
    id: 'place-neighbourhood',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 12,
    maxzoom: 17,
    filter: classIs('neighbourhood', 'quarter', 'suburb'),
    layout: {
      'text-field': localName,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 12, 10, 16, 13],
      'text-transform': 'uppercase',
      'text-letter-spacing': 0.14,
      'text-max-width': 7,
      'text-padding': 3,
    },
    paint: { ...halo(p), 'text-color': isDark ? '#7d7d7b' : base === 'light' ? '#9A9A9A' : '#8A857D' },
  })
  add({
    id: 'place-village',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 10,
    maxzoom: 16,
    filter: classIs('village', 'hamlet', 'isolated_dwelling', 'island'),
    layout: {
      'text-field': localName,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 10, 11, 15, 15],
      'text-max-width': 7,
    },
    paint: { ...halo(p), 'text-color': p.placeText },
  })
  add({
    id: 'place-town',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 7,
    maxzoom: 16,
    filter: classIs('town'),
    layout: {
      'text-field': name,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 7, 11, 11, 14, 15, 18],
      'text-max-width': 7,
    },
    paint: { ...halo(p, 1.5), 'text-color': p.placeText },
  })
  add({
    id: 'place-city-dot',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 3,
    maxzoom: 8,
    filter: classIs('city'),
    layout: {
      'icon-image': `place-dot-${base}`,
      'text-field': name,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 3, ['step', ['coalesce', ['get', 'rank'], 9], 12, 3, 11, 6, 10], 8, ['step', ['coalesce', ['get', 'rank'], 9], 16, 3, 15, 6, 13]],
      'text-variable-anchor': ['bottom', 'left', 'right', 'top'],
      'text-radial-offset': 0.45,
      'text-justify': 'auto',
      'text-max-width': 8,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { ...halo(p, 1.5), 'text-color': p.cityText },
  })
  add({
    id: 'place-city',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 8,
    maxzoom: 15,
    filter: classIs('city'),
    layout: {
      'text-field': name,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 8, ['step', ['coalesce', ['get', 'rank'], 9], 17, 4, 15], 12, ['step', ['coalesce', ['get', 'rank'], 9], 22, 4, 19], 15, 24],
      'text-max-width': 8,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { ...halo(p, 1.6), 'text-color': p.cityText },
  })
  add({
    id: 'place-state',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    minzoom: 4,
    maxzoom: 8,
    filter: classIs('state', 'province'),
    layout: {
      'text-field': name,
      'text-font': FONT.regular,
      'text-size': ['interpolate', ['linear'], ['zoom'], 4, 9, 7, 12],
      'text-transform': 'uppercase',
      'text-letter-spacing': 0.16,
      'text-max-width': 7,
    },
    paint: { ...halo(p), 'text-color': p.stateText },
  })
  add({
    id: 'place-country',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    maxzoom: 9,
    filter: classIs('country'),
    layout: {
      'text-field': name,
      'text-font': FONT.bold,
      'text-size': ['interpolate', ['linear'], ['zoom'], 1, ['step', ['coalesce', ['get', 'rank'], 9], 12, 3, 10, 5, 9], 6, ['step', ['coalesce', ['get', 'rank'], 9], 19, 3, 16, 5, 13]],
      'text-max-width': 6,
      'text-letter-spacing': 0.02,
      'symbol-sort-key': ['coalesce', ['get', 'rank'], 99],
    },
    paint: { ...halo(p, 1.6), 'text-color': p.countryText },
  })
  add({
    id: 'place-continent',
    type: 'symbol',
    source: 'openmaptiles',
    'source-layer': 'place',
    maxzoom: 2,
    filter: classIs('continent'),
    layout: { 'text-field': name, 'text-font': FONT.bold, 'text-size': 13, 'text-transform': 'uppercase', 'text-letter-spacing': 0.2 },
    paint: { ...halo(p), 'text-color': p.stateText },
  })

  return out
}

/** A darker shade of a #RRGGBB colour, for category-coloured POI labels. */
export function darken(hex, amount = 0.28) {
  const value = parseInt(String(hex).slice(1), 16)
  const channel = shift => Math.round(((value >> shift) & 255) * (1 - amount))
  return `#${[16, 8, 0].map(s => channel(s).toString(16).padStart(2, '0')).join('')}`
}

/** A lighter tint, for POI labels on the night map. */
export function lighten(hex, amount = 0.45) {
  const value = parseInt(String(hex).slice(1), 16)
  const channel = shift => {
    const c = (value >> shift) & 255
    return Math.round(c + (255 - c) * amount)
  }
  return `#${[16, 8, 0].map(s => channel(s).toString(16).padStart(2, '0')).join('')}`
}

const labelTone = p => color => (p.poiTextLight ? lighten(color) : darken(color))

/** Colours the browser uses to draw the POI icons. */
export function poiIconColor(base, group) {
  const p = PALETTES[base] || PALETTES.streets
  if (!p.poiIcons) return p.poiMuted
  return p.poiIcons[group] || POI_COLORS.service
}

/**
 * A MapLibre style. `trip` is the GeoJSON line drawn through the places (kept
 * in the style so switching basemaps keeps it); `tripColor` its colour.
 */
export function buildMapStyle(base = 'streets', { tiles = OPENFREEMAP_TILES, glyphs = OPENFREEMAP_GLYPHS, trip = null, tripColor = '#3887BE', globe = true } = {}) {
  const key = PALETTES[base] ? base : 'streets'
  const p = PALETTES[key]
  const style = {
    version: 8,
    name: `Bublr ${key}`,
    metadata: { 'bublr:base': key },
    glyphs,
    sources: {
      openmaptiles: { type: 'vector', url: tiles },
      trip: { type: 'geojson', data: trip || { type: 'FeatureCollection', features: [] } },
    },
    sky: {
      'sky-color': p.sky,
      'horizon-color': p.horizon,
      'fog-color': p.fog,
      'sky-horizon-blend': 0.6,
      'horizon-fog-blend': 0.7,
      'fog-ground-blend': 0.85,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 5, 1, 7, 0],
    },
    layers: [
      ...layers(p, key),
      // The trip line goes under the labels' own shields but over everything
      // else, like a Mapbox Directions route.
      {
        id: 'trip-casing',
        type: 'line',
        source: 'trip',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': key === 'dark' ? '#0d0d0d' : '#FFFFFF', 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 4, 14, 9], 'line-opacity': 0.9 },
      },
      {
        id: 'trip',
        type: 'line',
        source: 'trip',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': tripColor, 'line-width': ['interpolate', ['linear'], ['zoom'], 2, 2.2, 14, 5.5], 'line-opacity': 0.95 },
      },
    ],
  }
  if (globe) style.projection = { type: 'globe' }
  return style
}

/** CSS background shown around the globe (space) for a base style. */
export function spaceBackground(base) {
  return (PALETTES[base] || PALETTES.streets).space
}

export function isDarkBase(base) {
  return base === 'dark'
}
