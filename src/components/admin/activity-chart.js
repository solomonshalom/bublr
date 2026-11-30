/** @jsxImportSource @emotion/react */
import { css } from '@emotion/react'
import { useState } from 'react'

import { fmtNum } from './admin-ui'

/**
 * Posts written or edited each week: one series of thin bars in the accent,
 * rounded at the data end and sitting on the baseline, a recessive axis, and
 * a tooltip per bar (the hit area is the whole column, not just the bar).
 * A hidden table carries the same numbers for screen readers.
 */

const HEIGHT = 150
const LABEL_SPACE = 20

const srOnly = css`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
`

const weekLabel = ms => new Date(ms).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export default function ActivityChart({ series }) {
  const [hover, setHover] = useState(null)
  const max = Math.max(1, ...series.map(w => w.edited))
  // A round top value for the one gridline
  const step = max <= 5 ? 1 : max <= 20 ? 5 : max <= 50 ? 10 : max <= 200 ? 50 : 100
  const top = Math.max(step, Math.ceil(max / step) * step)
  const plot = HEIGHT - LABEL_SPACE
  const total = series.reduce((sum, w) => sum + w.edited, 0)
  const shown = hover != null ? series[hover] : null

  return (
    <figure css={css`margin: 0; position: relative;`}>
      <div
        css={css`
          position: relative;
          height: ${HEIGHT}px;
          display: grid;
          grid-template-columns: repeat(${series.length}, minmax(0, 1fr));
          align-items: end;
        `}
        onMouseLeave={() => setHover(null)}
      >
        {/* Gridlines: the top value and the baseline */}
        <div
          aria-hidden="true"
          css={css`
            position: absolute;
            left: 0;
            right: 0;
            top: 0;
            border-top: 1px dashed var(--border-dashed);
            pointer-events: none;
          `}
        >
          <span css={css`position: absolute; right: 0; top: -0.95rem; font-size: 0.68rem; color: var(--grey-3); font-variant-numeric: tabular-nums;`}>
            {fmtNum(top)}
          </span>
        </div>
        <div
          aria-hidden="true"
          css={css`
            position: absolute;
            left: 0;
            right: 0;
            bottom: ${LABEL_SPACE}px;
            border-top: 1px solid var(--border);
            pointer-events: none;
          `}
        />

        {series.map((week, i) => {
          const h = week.edited ? Math.max(3, Math.round((week.edited / top) * plot)) : 0
          const active = hover === i
          const labelEvery = series.length > 14 ? 4 : 2
          // Every few weeks, counted back from this week so the latest is always labelled
          const showLabel = (series.length - 1 - i) % labelEvery === 0
          return (
            <div
              key={week.start}
              aria-hidden="true"
              onMouseEnter={() => setHover(i)}
              css={css`
                position: relative;
                height: 100%;
                display: flex;
                flex-direction: column;
                justify-content: flex-end;
                align-items: center;
                padding: 0 1px;
                cursor: default;
              `}
            >
              <div
                css={css`
                  width: 100%;
                  max-width: 18px;
                  height: ${h}px;
                  margin-bottom: ${LABEL_SPACE}px;
                  background: var(--accent);
                  opacity: ${hover == null || active ? 1 : 0.45};
                  border-radius: 4px 4px 0 0;
                  transition: opacity 120ms ease;
                `}
              />
              {showLabel && (
                <span
                  css={css`
                    position: absolute;
                    bottom: 0;
                    font-size: 0.66rem;
                    color: var(--grey-3);
                    white-space: nowrap;
                    font-variant-numeric: tabular-nums;
                  `}
                >
                  {weekLabel(week.start)}
                </span>
              )}
            </div>
          )
        })}

        {shown && (
          <div
            role="status"
            css={css`
              position: absolute;
              top: 0.4rem;
              ${hover < series.length / 2 ? `left: calc(${((hover + 1) / series.length) * 100}% + 6px);` : `right: calc(${((series.length - hover) / series.length) * 100}% + 6px);`}
              background: var(--grey-1);
              border: 1px solid var(--border);
              border-radius: 6px;
              box-shadow: var(--chord-shadow-md);
              padding: 0.45rem 0.6rem;
              font-size: 0.75rem;
              color: var(--grey-4);
              pointer-events: none;
              white-space: nowrap;
              z-index: 2;
            `}
          >
            <div css={css`color: var(--grey-3); margin-bottom: 0.15rem;`}>Week of {weekLabel(shown.start)}</div>
            <div css={css`font-variant-numeric: tabular-nums;`}>
              <b css={css`font-weight: 600; color: var(--grey-5);`}>{fmtNum(shown.edited)}</b> written or edited
            </div>
            <div css={css`color: var(--grey-3); font-variant-numeric: tabular-nums;`}>{fmtNum(shown.live)} of them live now</div>
          </div>
        )}
      </div>
      <figcaption css={css`margin-top: 0.6rem; font-size: 0.75rem; color: var(--grey-3);`}>
        {fmtNum(total)} posts written or edited in the last {series.length} weeks, by the week of their latest edit.
      </figcaption>
      <table css={srOnly}>
        <caption>Posts written or edited per week</caption>
        <thead>
          <tr>
            <th>Week of</th>
            <th>Written or edited</th>
            <th>Live now</th>
          </tr>
        </thead>
        <tbody>
          {series.map(week => (
            <tr key={week.start}>
              <td>{weekLabel(week.start)}</td>
              <td>{week.edited}</td>
              <td>{week.live}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}
