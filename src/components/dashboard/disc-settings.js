/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'

import { SILVER_DISC, normalizeDisc } from '../../lib/disc'
import { Segmented, UploadButton, helpText } from './block-editor-kit'
import DsSwitch from './ds-switch'

/**
 * "List or CD?" for the Podcast and Music settings pages, and which disc:
 * the episode's or song's own art printed on it, a silver CD, or an image
 * the writer uploads. `artLabel` names the first option ("Episode art",
 * "Album art"); `sampleArt` shows it.
 */

function DiscSwatch({ src, silver, selected, label, onClick }) {
  const mask = 'radial-gradient(circle at 50% 50%, transparent 0 7.5%, #000 calc(7.5% + 0.4px))'
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={label}
      onClick={onClick}
      css={css`
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
        padding: 0.6rem 0.5rem 0.5rem;
        border-radius: 8px;
        border: 1px solid ${selected ? 'var(--accent-border)' : 'var(--border)'};
        background: ${selected ? 'var(--accent-soft)' : 'var(--grey-1)'};
        box-shadow: ${selected ? 'none' : 'var(--chord-shadow-sm)'};
        font: inherit;
        font-size: 0.72rem;
        color: ${selected ? 'var(--accent-foreground)' : 'var(--grey-4)'};
        cursor: pointer;
        transition: border-color 150ms ease, background 150ms ease;
        &:hover {
          border-color: ${selected ? 'var(--accent-border)' : 'var(--grey-3)'};
        }
      `}
    >
      {silver ? (
        <img src={SILVER_DISC} alt="" width={56} height={56} css={css`width: 56px; height: 56px; display: block;`} />
      ) : (
        <span
          aria-hidden="true"
          css={css`
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: var(--accent-bg-strong) center / cover no-repeat;
            -webkit-mask: ${mask};
            mask: ${mask};
            box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.5);
          `}
          style={src ? { backgroundImage: `url("${String(src).replace(/[\s"'()\\<>]/g, c => encodeURIComponent(c))}")` } : undefined}
        />
      )}
      {label}
    </button>
  )
}

export default function DiscSettings({ value, onChange, artLabel = 'Its own art', sampleArt = null, listLabel = 'List' }) {
  const disc = normalizeDisc(value)
  const set = change => onChange({ ...disc, ...change })
  return (
    <div>
      <Segmented
        label="How it shows"
        value={disc.style}
        options={[
          { value: 'list', label: listLabel },
          { value: 'cd', label: 'CD' },
        ]}
        onChange={style => set({ style })}
      />
      {disc.style === 'cd' ? (
        <div css={css`margin-top: 0.85rem;`}>
          <div role="radiogroup" aria-label="The disc" css={css`display: flex; gap: 0.5rem; flex-wrap: wrap;`}>
            <DiscSwatch src={sampleArt} label={artLabel} selected={disc.cover === 'art'} onClick={() => set({ cover: 'art' })} />
            <DiscSwatch silver label="Silver CD" selected={disc.cover === 'silver'} onClick={() => set({ cover: 'silver' })} />
            {disc.image ? <DiscSwatch src={disc.image} label="Your own" selected={disc.cover === 'custom'} onClick={() => set({ cover: 'custom' })} /> : null}
          </div>
          <div css={css`margin-top: 0.6rem; display: flex; align-items: center; gap: 0.75rem; flex-wrap: wrap;`}>
            <UploadButton accept="image/*" multiple={false} onUploaded={([file]) => set({ image: file.url, cover: 'custom' })}>
              {disc.image ? 'Upload another disc' : '+ Upload your own disc'}
            </UploadButton>
            <span css={helpText}>A square image works best. Bublr cuts the hole and adds the shine.</span>
          </div>
          <div css={css`margin-top: 0.85rem; display: flex; align-items: center; gap: 0.6rem;`}>
            <DsSwitch checked={disc.controls} onChange={controls => set({ controls })} aria-label="Play buttons under the disc" />
            <span css={helpText}>Play buttons under the disc {disc.controls ? '(shown)' : '(hidden: the disc is the control)'}</span>
          </div>
          <p css={[helpText, css`margin-top: 0.6rem;`]}>
            Visitors spin the disc to move through it, hold it to stop it and tap to play. A double tap shows another disc.
          </p>
        </div>
      ) : null}
    </div>
  )
}
