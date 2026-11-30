import { useState } from 'react'
import Icon from '../../components/Icon.jsx'
import { goal, planTitle } from './schedule.js'
import { MAX_PLANS } from './workspace.js'

export default function PlanLibrary({ catalog, rows, onToggle, compact = false }) {
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const goals = [...new Set(catalog.entries.map(goal))].sort()
  const matched = catalog.entries.filter(
    (p) =>
      (!filter || goal(p) === filter) &&
      [p.name, p.author, p.meta?.difficulty, goal(p)]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  )
  return (
    <div className={'plan-library' + (compact ? ' compact' : '')}>
      <div className="library-controls">
        <label className="search-field">
          <Icon name="search" size={16} />
          <input
            aria-label="Search training plans"
            type="search"
            placeholder="Search plans or authors"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select aria-label="Filter plans by goal" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All goals</option>
          {goals.map((g) => (
            <option key={g}>{g}</option>
          ))}
        </select>
      </div>
      <p className="library-count" aria-live="polite">
        {matched.length} plans · {rows.length} of {MAX_PLANS} selected
      </p>
      <div className="library-results">
        {matched.map((p) => {
          const selected = rows.some((row) => row.file === p.file)
          return (
            <article className="library-item" key={p.file}>
              <div>
                <span className="meta">
                  {p.author} · {p.meta?.total_weeks} weeks
                </span>
                <h3>{planTitle(p)}</h3>
                {!compact && <p>{p.description}</p>}
                <span className="difficulty">{p.meta?.difficulty || goal(p)}</span>
              </div>
              <button
                className={selected ? 'included' : 'icon-btn'}
                onClick={() => onToggle(p.file)}
                aria-label={(selected ? 'Remove ' : 'Add ') + p.name}
                aria-pressed={selected}
                disabled={!selected && rows.length >= MAX_PLANS}
              >
                <Icon name={selected ? 'check' : 'plus'} size={16} />
              </button>
            </article>
          )
        })}
        {!matched.length && <p className="empty">No plans match these filters.</p>}
      </div>
    </div>
  )
}
