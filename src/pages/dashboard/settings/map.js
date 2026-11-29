/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { firestore } from '../../../lib/firebase'
import { DEFAULT_PLACE_COLOR, MAP_STYLES, MAX_PLACES, PLACE_COLORS, STYLE_LABELS, normalizeMap, normalizeView } from '../../../lib/map'
import { DsSection, DsTray, DsTile } from '../../../components/dashboard/ds-section'
import { DsInput, DsLabel, DsField, DsTextarea } from '../../../components/dashboard/ds-input'
import DsButton from '../../../components/dashboard/ds-button'
import DsSwitch from '../../../components/dashboard/ds-switch'
import MapBlock from '../../../components/blocks/map/map-block'
import {
  BlockSettingsPage,
  LoadingContainer,
  SaveIndicator,
  Segmented,
  UploadButton,
  helpText,
  iconButton,
  moveItem,
  previewFrame,
  shortId,
  useAutosave,
  useCurrentUserDoc,
  withBlockLayout,
} from '../../../components/dashboard/block-editor-kit'

const swatchRow = css`
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
`

function Swatch({ color, selected, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Pin colour ${color}`}
      aria-pressed={selected}
      css={css`
        width: 18px;
        height: 18px;
        border-radius: 50%;
        border: 2px solid ${selected ? 'var(--grey-5)' : 'transparent'};
        background: ${color};
        box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.15);
        padding: 0;
        cursor: pointer;
        outline-offset: 2px;
      `}
    />
  )
}

function PlaceTile({ place, index, count, selected, onChange, onRemove, onMove, onShow }) {
  return (
    <DsTile
      id={`place-${place.id}`}
      css={css`
        border-color: ${selected ? 'var(--accent-border)' : undefined};
        box-shadow: ${selected ? '0 0 0 2px var(--accent-soft-strong)' : 'none'};
        transition: box-shadow 150ms ease, border-color 150ms ease;
      `}
    >
      <div css={css`display: flex; gap: 0.5rem; align-items: center;`}>
        <span
          aria-hidden="true"
          css={css`
            flex: none;
            width: 22px;
            height: 22px;
            border-radius: 50% 50% 50% 0;
            transform: rotate(-45deg);
            background: ${place.color};
            display: inline-flex;
            align-items: center;
            justify-content: center;
            span {
              transform: rotate(45deg);
              font-size: 0.65rem;
              font-weight: 700;
              color: #fff;
            }
          `}
        >
          <span>{index + 1}</span>
        </span>
        <DsInput value={place.name} maxLength={80} placeholder="Name" aria-label="Place name" onChange={event => onChange({ name: event.target.value })} />
        <button type="button" css={[iconButton, css`width: auto; padding: 0 0.6rem; font-size: 0.75rem;`]} onClick={onShow}>
          Show
        </button>
        <button type="button" css={iconButton} disabled={index === 0} aria-label="Move up" onClick={() => onMove(index - 1)}>↑</button>
        <button type="button" css={iconButton} disabled={index === count - 1} aria-label="Move down" onClick={() => onMove(index + 1)}>↓</button>
        <button type="button" css={iconButton} aria-label="Remove place" onClick={onRemove}>×</button>
      </div>

      <div css={css`display: grid; grid-template-columns: 1fr; gap: 0.6rem; margin-top: 0.75rem;`}>
        <DsInput value={place.address || ''} maxLength={200} placeholder="Address" aria-label="Address" onChange={event => onChange({ address: event.target.value })} />
        <DsTextarea
          value={place.note || ''}
          maxLength={500}
          rows={2}
          placeholder="A note: why this place matters to you"
          aria-label="Note"
          css={css`min-height: 3.5rem;`}
          onChange={event => onChange({ note: event.target.value })}
        />
        <DsInput value={place.link || ''} maxLength={600} placeholder="Link (https://…)" aria-label="Link" onChange={event => onChange({ link: event.target.value })} />
        <div css={css`display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem;`}>
          <div css={swatchRow} role="group" aria-label="Pin colour">
            {PLACE_COLORS.map(color => (
              <Swatch key={color} color={color} selected={place.color === color} onClick={() => onChange({ color })} />
            ))}
          </div>
          <div css={css`display: flex; align-items: center; gap: 0.5rem;`}>
            {place.photo ? (
              <>
                <img src={place.photo} alt="" css={css`width: 44px; height: 32px; object-fit: cover; border-radius: 4px; border: 1px solid var(--border);`} />
                <button type="button" css={[iconButton, css`width: auto; padding: 0 0.6rem; font-size: 0.72rem;`]} onClick={() => onChange({ photo: null })}>
                  Remove photo
                </button>
              </>
            ) : (
              <UploadButton accept="image/*" multiple={false} maxBytes={10 * 1024 * 1024} onUploaded={uploads => onChange({ photo: uploads[0]?.url || null })}>
                + Photo
              </UploadButton>
            )}
          </div>
        </div>
        <span css={[helpText, css`font-size: 0.7rem; font-family: 'JetBrains Mono', ui-monospace, monospace;`]}>
          {place.lat.toFixed(5)}, {place.lng.toFixed(5)}
        </span>
      </div>
    </DsTile>
  )
}

function MapEditor({ user }) {
  const [map, setMap] = useState(() => normalizeMap(user.map))
  const [title, setTitle] = useState(user.mapSectionTitle || '')
  const [selected, setSelected] = useState(null)
  const editorRef = useRef(null)

  const status = useAutosave({ map, title }, value =>
    firestore.collection('users').doc(user.id).update({
      map: normalizeMap(value.map),
      mapSectionTitle: value.title.trim().slice(0, 40),
    })
  )

  const updatePlace = (id, change) =>
    setMap(current => ({ ...current, places: current.places.map(place => (place.id === id ? { ...place, ...change } : place)) }))

  const addPlace = draft => {
    if (map.places.length >= MAX_PLACES) return null
    const id = shortId()
    setMap(current => ({
      ...current,
      places: [...current.places, { id, color: DEFAULT_PLACE_COLOR, note: '', link: null, photo: null, ...draft }],
    }))
    setSelected(id)
    return id
  }

  const preview = useMemo(() => normalizeMap(map), [map])

  return (
    <>
      <DsSection
        title="Map"
        description="Pin the places that matter to you, anywhere in the world: where you live, where you write, the café you love, a trip. It’s drawn from OpenStreetMap."
        action={<SaveIndicator status={status} />}
      >
        <div css={css`display: flex; flex-wrap: wrap; gap: 1rem; align-items: flex-end;`}>
          <DsField css={css`flex: 1; min-width: 200px; margin: 0;`}>
            <DsLabel htmlFor="map-title">Section title</DsLabel>
            <DsInput id="map-title" value={title} placeholder="Map" maxLength={40} onChange={event => setTitle(event.target.value)} />
          </DsField>
          <div>
            <DsLabel>Style</DsLabel>
            <Segmented
              label="Map style"
              value={map.style}
              onChange={style => setMap(current => ({ ...current, style }))}
              options={MAP_STYLES.map(style => ({ value: style, label: STYLE_LABELS[style] }))}
            />
          </div>
        </div>
        <p css={[helpText, css`margin-top: 0.6rem;`]}>Auto is Streets in light mode and Dark in dark mode. Visitors can switch styles on the map too.</p>
      </DsSection>

      <DsSection
        title="Places"
        description={`Search for a place or an address, or click anywhere on the map to drop a pin, then choose “Add to map”. Drag a pin to move it. Up to ${MAX_PLACES} places.`}
      >
        <MapBlock
          ref={editorRef}
          map={map}
          editable
          onAddPlace={addPlace}
          onMovePlace={(id, at) => updatePlace(id, { lat: at.lat, lng: at.lng })}
          onStyleChange={style => setMap(current => ({ ...current, style }))}
          onSelectPlace={setSelected}
        />

        <div css={css`display: flex; flex-direction: column; gap: 0.75rem; margin-top: 1rem;`}>
          <DsSwitch
            checked={map.showList}
            onChange={showList => setMap(current => ({ ...current, showList }))}
            label="List the places under the map"
          />
          <DsSwitch
            checked={map.connect}
            onChange={connect => setMap(current => ({ ...current, connect }))}
            label="Connect the places in order, like a trip"
          />
          <div css={css`display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem;`}>
            <span css={css`font-size: 0.825rem; color: var(--grey-4);`}>Visitors first see</span>
            <Segmented
              label="Starting view"
              value={map.view ? 'saved' : 'fit'}
              onChange={value => {
                if (value === 'fit') {
                  setMap(current => ({ ...current, view: null }))
                  editorRef.current?.fitPlaces()
                } else {
                  const view = normalizeView(editorRef.current?.getView())
                  if (view) setMap(current => ({ ...current, view }))
                }
              }}
              options={[
                { value: 'fit', label: 'Every place' },
                { value: 'saved', label: 'A view I pick' },
              ]}
            />
            {map.view ? (
              <>
                <DsButton
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    const view = normalizeView(editorRef.current?.getView())
                    if (view) setMap(current => ({ ...current, view }))
                  }}
                >
                  Use the current view
                </DsButton>
                <DsButton size="sm" variant="ghost" onClick={() => editorRef.current?.jumpTo(map.view)}>
                  Go to it
                </DsButton>
              </>
            ) : null}
          </div>
          {map.view ? (
            <p css={helpText}>
              Saved view: zoom {map.view.zoom.toFixed(1)}
              {map.view.pitch ? `, tilted ${Math.round(map.view.pitch)}°` : ''}
              {map.view.bearing ? `, turned ${Math.round(map.view.bearing)}°` : ''}. Move the map, then “Use the current view” to change it. Right-drag (or Ctrl-drag) to tilt and turn.
            </p>
          ) : null}
        </div>
      </DsSection>

      <DsSection title={map.places.length ? `${map.places.length} ${map.places.length === 1 ? 'place' : 'places'}` : 'No places yet'} description="Names, notes, links and photos show in each place’s popup. The order is the order of the list (and of the trip).">
        {map.places.length ? (
          <DsTray>
            {map.places.map((place, index) => (
              <PlaceTile
                key={place.id}
                place={place}
                index={index}
                count={map.places.length}
                selected={selected === place.id}
                onChange={change => updatePlace(place.id, change)}
                onRemove={() => setMap(current => ({ ...current, places: current.places.filter(p => p.id !== place.id) }))}
                onMove={to => setMap(current => ({ ...current, places: moveItem(current.places, index, to) }))}
                onShow={() => {
                  setSelected(place.id)
                  editorRef.current?.focusPlace(place.id)
                }}
              />
            ))}
          </DsTray>
        ) : (
          <p css={helpText}>Search above or click the map to drop your first pin. Your map stays hidden on your profile until it has a place.</p>
        )}
      </DsSection>

      <DsSection
        title="Preview"
        description="How the map looks on your profile."
        action={user.name ? <DsButton size="sm" variant="outline" href={`/${user.name}?v=${Date.now().toString(36)}#map`} target="_blank" rel="noreferrer">View profile</DsButton> : null}
      >
        <div css={previewFrame}>
          {preview.places.length ? (
            <>
              <p css={css`font-weight: 500; margin-bottom: 8px !important;`}>{title.trim() || 'Map'}</p>
              <MapBlock map={preview} />
            </>
          ) : (
            <p css={helpText}>Your map is empty, so it’s hidden on your profile.</p>
          )}
        </div>
      </DsSection>
    </>
  )
}

function MapSettings() {
  const { user, loading } = useCurrentUserDoc()
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (user) setReady(true)
  }, [user])
  return (
    <BlockSettingsPage title="Map">
      <LoadingContainer isLoading={loading || !ready}>{ready && user ? <MapEditor user={user} /> : null}</LoadingContainer>
    </BlockSettingsPage>
  )
}

export default withBlockLayout(MapSettings, 'Map')
