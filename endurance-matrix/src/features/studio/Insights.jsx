import { useState } from 'react'
import { number, planTitle } from './schedule.js'

const series = {
  miles: ['Weekly mileage', 'mi'],
  longRunMiles: ['Longest run', 'mi'],
  workouts: ['Workout count', 'sessions'],
}

export function TimeMethod({ pace, onPace }) {
  return (
    <details className="panel method">
      <summary>How time and workload are calculated</summary>
      <p>
        Time uses the published duration when available. Distance-only runs use your comparison pace and walks
        use 12 min/km. Ranges use the lower bound. A plus sign indicates additional sessions with unspecified
        time. Optional alternatives are available in the day details.
      </p>
      <label>
        Running pace{' '}
        <select value={pace} onChange={(e) => onPace(Number(e.target.value))}>
          {Array.from({ length: 37 }, (_, i) => 2 + i / 2).map((n) => (
            <option key={n} value={n}>
              {Math.floor(n)}:{n % 1 ? '30' : '00'} min/km
            </option>
          ))}
        </select>
      </label>
      <p>
        Weekly mileage uses published week totals first, then primary workout distances. Longest run excludes
        races and speed sessions. Workload totals combine included plans for scheduling scenarios.
      </p>
    </details>
  )
}

export default function Insights({ items }) {
  const [metric, setMetric] = useState('miles')
  const [align, setAlign] = useState('start')
  const [cursor, setCursor] = useState(0)
  if (!items.length) return <div className="panel empty">Include a plan to compare its workload.</div>
  const length = Math.max(1, ...items.map((i) => i.metrics.weeks.length))
  const index = Math.min(cursor, length - 1)
  function week(item, slot) {
    const offset = align === 'finish' ? length - item.metrics.weeks.length : 0
    return item.metrics.weeks[slot - offset]
  }
  function label(slot) {
    return align === 'start'
      ? 'Week ' + (slot + 1)
      : slot === length - 1
        ? 'Finish'
        : length - 1 - slot + ' wk to finish'
  }
  const max = Math.max(1, ...items.flatMap((i) => i.metrics.weeks.map((w) => w[metric])))
  const x = (i) => 12 + (676 * i) / Math.max(1, length - 1)
  const y = (value) => 142 - (134 * value) / max
  const rows = [
    ['Duration', (i) => i.metrics.weeks.length + ' weeks'],
    ['Frequency', (i) => number(i.metrics.averageWorkouts) + ' sessions/wk'],
    ['Estimated time per week', (i) => i.avgTime],
    ['Scheduled miles', (i) => number(i.metrics.totalMiles) + ' mi'],
    [
      'Peak week',
      (i) =>
        i.metrics.peakWeek ? 'Week ' + i.metrics.peakWeek + ' · ' + number(i.metrics.peakMiles) + ' mi' : '—',
    ],
    ['Longest run', (i) => number(i.metrics.longestRun) + ' mi'],
    ['Activities', (i) => i.plan.activity_types?.join(', ') || '—'],
    ['Training phases', (i) => i.metrics.phases.join(', ') || '—'],
  ]
  return (
    <>
      <section className="panel analysis">
        <div className="section-heading">
          <h2>Workload progression</h2>
          <div className="chart-controls">
            <select aria-label="Workload metric" value={metric} onChange={(e) => setMetric(e.target.value)}>
              {Object.entries(series).map(([id, [name]]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select aria-label="Align plans" value={align} onChange={(e) => setAlign(e.target.value)}>
              <option value="start">Align starts</option>
              <option value="finish">Align finishes</option>
            </select>
          </div>
        </div>
        <div className="chart-axis">
          <span>
            {number(max)} {series[metric][1]}
          </span>
          <span>0</span>
        </div>
        <svg
          className="progress-chart"
          viewBox="0 0 700 150"
          preserveAspectRatio="none"
          role="img"
          aria-label={series[metric][0] + ' by plan week'}
        >
          {[8, 52, 97, 142].map((v) => (
            <line className="chart-grid" key={v} x1="0" x2="700" y1={v} y2={v} />
          ))}
          <line className="chart-cursor" x1={x(index)} x2={x(index)} y1="0" y2="150" />
          {items.map((item) => {
            const points = Array.from({ length }, (_, slot) => {
              const w = week(item, slot)
              return w && x(slot) + ',' + y(w[metric])
            })
              .filter(Boolean)
              .join(' ')
            const active = week(item, index)
            return (
              <g className={'tone-' + item.tone} key={item.file}>
                <polyline
                  points={points}
                  fill="none"
                  stroke="var(--tone)"
                  strokeWidth="2.5"
                  vectorEffect="non-scaling-stroke"
                />
                {active && <circle cx={x(index)} cy={y(active[metric])} r="4" fill="var(--tone)" />}
              </g>
            )
          })}
        </svg>
        <label className="week-slider">
          Inspect {label(index).toLowerCase()}
          <input
            type="range"
            aria-label="Inspect plan week"
            min="0"
            max={length - 1}
            value={index}
            onChange={(e) => setCursor(Number(e.target.value))}
          />
        </label>
        <div className="chart-readout">
          {items.map((item) => (
            <span className={'legend-entry tone-' + item.tone} key={item.file}>
              <i className="dot" />
              {planTitle(item.plan)}{' '}
              <b>{week(item, index) ? number(week(item, index)[metric]) + ' ' + series[metric][1] : '—'}</b>
            </span>
          ))}
        </div>
      </section>
      <section className="panel table-panel">
        <h2>Side-by-side comparison</h2>
        <div className="table-scroll" role="region" aria-label="Plan comparison" tabIndex={0}>
          <table>
            <thead>
              <tr>
                <th scope="col">Metric</th>
                {items.map((item) => (
                  <th scope="col" key={item.file}>
                    <span className={'legend-entry tone-' + item.tone}>
                      <i className="dot" />
                      {planTitle(item.plan)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([name, value]) => (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {items.map((i) => (
                    <td key={i.file}>{value(i)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
