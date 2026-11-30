import { useState } from 'react'
import Icon from '../../components/Icon.jsx'
import Dialog from '../../components/Dialog.jsx'
import {
  DAYS,
  dayLoad,
  duration,
  finishDay,
  fmt,
  isSession,
  getSignalValue,
  monday,
  monthStart,
  planDay,
  planTitle,
  summarizeDay,
  today,
} from './schedule.js'

function entryLabel(entry) {
  return entry ? summarizeDay(entry)?.label || 'No session' : 'Unscheduled'
}

function DayDetails({ day, items, pace, onClose }) {
  return (
    <Dialog
      title={fmt(day, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
      onClose={onClose}
    >
      <div className="day-details">
        {items.map((item) => {
          const entry = planDay(item.plan, item.start, day)
          const summary = entry && summarizeDay(entry)
          const load = dayLoad(entry, pace)
          return (
            <article key={item.file} className={'detail-block tone-' + item.tone}>
              <div className="legend-entry">
                <i className="dot" />
                {planTitle(item.plan)}
              </div>
              <h3>{entryLabel(entry)}</h3>
              <p>
                {summary?.detail ||
                  (entry
                    ? 'No additional instructions.'
                    : day < item.start
                      ? 'Starts ' + fmt(item.start)
                      : day > finishDay(item)
                        ? 'Finished ' + fmt(finishDay(item))
                        : 'No session on this date.')}
              </p>
              {entry && (
                <div className="detail-meta">
                  Week {entry.week.week} · {entry.week.phase} ·{' '}
                  {load.sessions ? duration(load.minutes, load.unknown) + ' estimated' : 'Rest day'}
                </div>
              )}
            </article>
          )
        })}
      </div>
    </Dialog>
  )
}

function Workout({ item, day, compact, signal, pace }) {
  const entry = planDay(item.plan, item.start, day)
  const load = dayLoad(entry, pace)
  const label = entryLabel(entry)
  if (signal)
    return (
      <span className={'signal-row tone-' + item.tone} title={label}>
        <span>{String.fromCharCode(65 + item.color)}</span>
        <i>
          <b style={{ width: 100 * getSignalValue(entry, signal) + '%' }} />
        </i>
      </span>
    )
  if (compact)
    return <i className={'month-mark tone-' + item.tone + (!load.sessions ? ' idle' : '')} title={label} />
  const summary = entry && summarizeDay(entry)
  return (
    <span className={'workout tone-' + item.tone + (!load.sessions ? ' rest' : '')}>
      <b>{label}</b>
      <small>
        {summary?.metric || (load.sessions ? duration(load.minutes, load.unknown) : entry ? 'Recovery' : '—')}
      </small>
    </span>
  )
}

function WeeklyLoad({ items, anchor, pace }) {
  const first = monday(anchor)
  const loads = DAYS.map((_, i) =>
    items.map((item) => dayLoad(planDay(item.plan, item.start, first + i), pace)),
  )
  const sums = loads.map((day) => day.reduce((v, l) => v + l.minutes, 0))
  const max = Math.max(...sums, 1)
  const minutes = sums.reduce((a, b) => a + b, 0)
  const unknown = loads.flat().reduce((a, l) => a + l.unknown, 0)
  const sessions = loads.flat().reduce((a, l) => a + l.sessions, 0)
  return (
    <section className="panel weekly-load">
      <div className="rail-heading">
        <span className="rail-icon">
          <Icon name="pulse" size={17} />
        </span>
        <h2>Weekly load</h2>
      </div>
      <div className="load-range">
        {fmt(first)} – {fmt(first + 6)}
      </div>
      <strong className="load-total">{duration(minutes, unknown)}</strong>
      <p>Estimated across {sessions} sessions</p>
      <div className="load-chart" aria-label="Estimated training time by day">
        {loads.map((entries, i) => (
          <div
            key={i}
            className="bar-column"
            title={
              DAYS[i] +
              ' · ' +
              duration(
                sums[i],
                entries.reduce((s, l) => s + l.unknown, 0),
              )
            }
          >
            <div className="bar-stack">
              {entries.map((entry, j) => (
                <i
                  key={items[j].file}
                  className={'tone-' + items[j].tone}
                  style={{ height: (100 * entry.minutes) / max + '%' }}
                />
              ))}
            </div>
            <span>{DAYS[i][0]}</span>
          </div>
        ))}
      </div>
      <div className="load-total-row">
        <span>Days over 2 hours</span>
        <b>{sums.filter((m) => m > 120).length}</b>
      </div>
      {unknown > 0 && (
        <small className="muted">
          {unknown} {unknown === 1 ? 'session has' : 'sessions have'} unspecified time.
        </small>
      )}
    </section>
  )
}

function WorkoutMix({ items, anchor }) {
  const counts = new Map()
  let total = 0
  for (const item of items) {
    for (let day = monday(anchor); day < monday(anchor) + 7; day++) {
      const entry = planDay(item.plan, item.start, day)
      for (const workout of entry?.day.workouts || []) {
        if (!isSession(workout)) continue
        const discipline = entry.definitions[workout.workout_ref]?.discipline
        const name = !discipline || discipline === 'any' ? 'Cross training' : discipline
        counts.set(name, (counts.get(name) || 0) + 1)
        total += 1
      }
    }
  }
  if (!total) return null
  return (
    <section className="panel mix">
      <h2>Weekly workout mix</h2>
      {[...counts]
        .sort((a, b) => b[1] - a[1])
        .map(([name, count]) => (
          <div key={name}>
            <span>{name}</span>
            <b>
              {count} / {total}
            </b>
            <progress aria-label={name + ' sessions'} value={count} max={total} />
          </div>
        ))}
    </section>
  )
}

export default function Calendar({ items, initialView = 'week', anchor, onNavigate, pace, horizon }) {
  const [view, setView] = useState(initialView)
  const [signal, setSignal] = useState('intensity')
  const [detail, setDetail] = useState(null)
  const month = view !== 'week'
  const first = month ? monday(monthStart(anchor)) : monday(anchor)
  const length = month ? monday(monthStart(anchor, 1) - 1) + 7 - first : 7
  const days = Array.from({ length }, (_, i) => first + i)
  const heading = month
    ? fmt(anchor, { month: 'long', year: 'numeric' })
    : new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC',
      }).formatRange(new Date(first * 86400000), new Date((first + 6) * 86400000))
  function shift(n) {
    onNavigate(month ? monthStart(anchor, n) : anchor + n * 7)
  }
  const present = today()
  return (
    <div className="schedule-layout">
      <section className="panel calendar">
        <header className="cal-head">
          <div className="section-heading">
            <h2>Training calendar</h2>
            <select
              aria-label="Calendar view"
              className="view-more"
              value={view}
              onChange={(e) => setView(e.target.value)}
            >
              <option value="week">Week</option>
              <option value="month">Month</option>
              <option value="bands">Training bands</option>
              <option value="signal">Signal matrix</option>
            </select>
          </div>
          <div className="cal-toolbar">
            <div className="period">
              <button
                className="icon-btn"
                aria-label={'Previous ' + (month ? 'month' : 'week')}
                onClick={() => shift(-1)}
              >
                <Icon name="prev" size={15} />
              </button>
              <b aria-live="polite">{heading}</b>
              <button
                className="icon-btn"
                aria-label={'Next ' + (month ? 'month' : 'week')}
                onClick={() => shift(1)}
              >
                <Icon name="next" size={15} />
              </button>
            </div>
            <button className="text-btn" onClick={() => onNavigate(present)}>
              Today
            </button>
          </div>
          {view === 'signal' && (
            <div className="segmented">
              {['intensity', 'volume'].map((s) => (
                <button key={s} aria-pressed={signal === s} onClick={() => setSignal(s)}>
                  {s}
                </button>
              ))}
            </div>
          )}
        </header>
        {items.length === 0 ? (
          <p className="empty">Include a plan to see its schedule.</p>
        ) : view === 'bands' ? (
          <div className="band-scroll" role="region" aria-label="Weekly plan lanes" tabIndex={0}>
            {days
              .filter((day) => day === monday(day))
              .map((start) => (
                <div className="band-week" key={start}>
                  <h3>Week of {fmt(start)}</h3>
                  <div className="band-grid">
                    <span />
                    {DAYS.map((label, i) => (
                      <b key={label}>
                        {label} {fmt(start + i, { day: 'numeric' })}
                      </b>
                    ))}
                    {items.map((item) => (
                      <div className={'band-line tone-' + item.tone} key={item.file}>
                        <strong>{planTitle(item.plan)}</strong>
                        {DAYS.map((label, i) => (
                          <button key={label} onClick={() => setDetail(start + i)}>
                            <Workout item={item} day={start + i} pace={pace} />
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <div className={'calendar-grid ' + (view === 'week' ? 'week-grid' : 'month-grid')}>
            {days.map((day) => {
              const total = items.reduce(
                (sum, item) => sum + dayLoad(planDay(item.plan, item.start, day), pace).minutes,
                0,
              )
              return (
                <button
                  key={day}
                  aria-label={
                    fmt(day, { weekday: 'long', month: 'long', day: 'numeric' }) +
                    (total > 120 ? ', over two hours' : '')
                  }
                  className={
                    'day-cell' +
                    (day === present ? ' current-day' : '') +
                    (month && monthStart(day) !== monthStart(anchor) ? ' outside' : '')
                  }
                  onClick={() => setDetail(day)}
                >
                  <span className="day-label">
                    <span>{fmt(day, { weekday: 'short' })}</span>
                    <b>{fmt(day, { day: 'numeric' })}</b>
                    {total > 120 && <i className="heavy" title="Over two hours" />}
                  </span>
                  <span className="day-workouts">
                    {items.map((item) => (
                      <Workout
                        key={item.file}
                        day={day}
                        item={item}
                        pace={pace}
                        compact={view === 'month'}
                        signal={view === 'signal' && signal}
                      />
                    ))}
                  </span>
                </button>
              )
            })}
          </div>
        )}
        <footer className="calendar-legend">
          {items.map((item) => (
            <span className={'legend-entry tone-' + item.tone} key={item.file}>
              <i className="dot" />
              {view === 'signal' && String.fromCharCode(65 + item.color) + ' · '}
              {planTitle(item.plan)}
            </span>
          ))}
          {items.length > 0 && (
            <span className="legend-entry">
              <i className="heavy" />
              Over 2h
            </span>
          )}
        </footer>
      </section>
      <aside className="insight-rail">
        <WeeklyLoad items={items} anchor={anchor} pace={pace} />
        {horizon}
        <WorkoutMix items={items} anchor={anchor} />
      </aside>
      {detail !== null && (
        <DayDetails day={detail} items={items} pace={pace} onClose={() => setDetail(null)} />
      )}
    </div>
  )
}
