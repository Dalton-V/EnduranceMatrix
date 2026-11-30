import { useId } from 'react'
import Icon from '../../components/Icon.jsx'
import { iso, parseDay, planTitle, number, fmt, finishDay } from './schedule.js'

export function Sparkline({ values }) {
  const id = useId()
  if (!values.length) return null
  const max = Math.max(...values, 1)
  const points = values.map((v, i) => [(i * 144) / Math.max(1, values.length - 1), 36 - (v / max) * 31])
  const line = points.map((p) => p.join(',')).join(' ')
  return (
    <svg
      className="spark"
      viewBox="0 0 144 40"
      preserveAspectRatio="none"
      role="img"
      aria-label="Weekly mileage progression"
    >
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="currentColor" stopOpacity=".24" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
        </linearGradient>
      </defs>
      <polygon points={'0,40 ' + line + ' 144,40'} fill={'url(#' + id + ')'} />
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export default function PlanCards({ items, onChange, onManage }) {
  return (
    <section className="selected-section" aria-label="Selected plans">
      <header className="section-heading">
        <div className="heading-count">
          <h2>Selected plans</h2>
          <span>{items.length}</span>
        </div>
        <button className="btn primary" onClick={onManage}>
          <Icon name="sliders" size={16} />
          Manage plans
        </button>
      </header>
      <div className="plan-cards">
        {items.map((item) => {
          const { plan, metrics } = item
          return (
            <article
              className={'plan-card tone-' + item.tone + (item.visible ? '' : ' excluded')}
              key={item.file}
            >
              <div className="card-top">
                <div className="sport-icon">
                  <Icon name="run" size={18} />
                </div>
                <span className="author">{plan.author}</span>
                <button
                  role="switch"
                  aria-checked={item.visible}
                  aria-label={'Include ' + plan.name + ' in comparison'}
                  className="toggle"
                  onClick={() => onChange(item.file, { visible: !item.visible })}
                >
                  <i />
                </button>
              </div>
              <h3 title={plan.name}>{planTitle(plan)}</h3>
              <div className="card-curve">
                <span className="spark-label">Weekly miles</span>
                <Sparkline values={metrics.weeks.map((w) => w.miles)} />
              </div>
              <div className="plan-facts">
                <span>
                  <b>{metrics.weeks.length}</b> weeks
                </span>
                <span>
                  <b>{number(metrics.averageWorkouts)}</b> sessions/wk
                </span>
                <span title="Estimated average time each week">
                  <b>{item.avgTime}</b>/wk
                </span>
              </div>
              <div className="date-row">
                <label>
                  <span>Start date</span>
                  <input
                    aria-label={'Start date for ' + plan.name}
                    type="date"
                    min="1900-01-01"
                    max="2200-12-31"
                    value={iso(item.start)}
                    disabled={item.locked}
                    onInput={(e) => {
                      if (e.currentTarget.validity.valid && parseDay(e.currentTarget.value) !== null)
                        onChange(item.file, { start: e.currentTarget.value })
                    }}
                  />
                </label>
                <button
                  className="date-lock"
                  aria-label={(item.locked ? 'Unlock ' : 'Lock ') + plan.name + ' start date'}
                  aria-pressed={item.locked}
                  onClick={() => onChange(item.file, { locked: !item.locked })}
                >
                  <Icon name={item.locked ? 'lock' : 'unlock'} size={14} />
                </button>
              </div>
            </article>
          )
        })}
      </div>
      {!items.length && (
        <div className="panel empty">Choose a plan from the library to start a comparison.</div>
      )}
    </section>
  )
}

export function Horizon({ items, onNavigate, onShift }) {
  if (!items.length) return null
  const first = Math.min(...items.map((i) => i.start))
  const last = Math.max(...items.map(finishDay))
  const span = last - first + 1
  return (
    <section className="panel horizon">
      <div className="section-heading">
        <h2>Training horizon</h2>
        <Icon name="flag" size={17} />
      </div>
      <p className="muted">Drag a plan to shift its start date.</p>
      <div className="timeline-axis">
        <span>{fmt(first, { month: 'short', year: 'numeric' })}</span>
        <span>{fmt(last, { month: 'short', year: 'numeric' })}</span>
      </div>
      {items.map((item) => (
        <div key={item.file} className={'horizon-row tone-' + item.tone}>
          <button className="horizon-name" onClick={() => onNavigate(item.start)}>
            <i className="dot" />
            {planTitle(item.plan)}
          </button>
          <div
            className="horizon-track"
            onDragOver={(e) => {
              if (!item.locked) e.preventDefault()
            }}
            onDrop={(e) => {
              e.preventDefault()
              const data = e.dataTransfer.getData('text/plain')
              const [file, origin] = data.split('|')
              if (item.locked || file !== item.file || !Number.isFinite(Number(origin))) return
              const delta = Math.round(
                ((e.clientX - Number(origin)) / e.currentTarget.getBoundingClientRect().width) * span,
              )
              if (delta) onShift(item.file, { start: iso(item.start + delta) })
            }}
          >
            <span
              draggable={!item.locked}
              onDragStart={(e) => e.dataTransfer.setData('text/plain', item.file + '|' + e.clientX)}
              title={fmt(item.start) + ' – ' + fmt(finishDay(item))}
              style={{
                left: ((item.start - first) * 100) / span + '%',
                width: ((finishDay(item) - item.start + 1) * 100) / span + '%',
              }}
            />
          </div>
        </div>
      ))}
    </section>
  )
}
