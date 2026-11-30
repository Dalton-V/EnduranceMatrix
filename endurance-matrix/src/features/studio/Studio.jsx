import { useCallback, useEffect, useMemo, useState } from 'react'
import { loadPlanCatalog } from '../../data/planCatalog.js'
import Icon from '../../components/Icon.jsx'
import Dialog from '../../components/Dialog.jsx'
import Calendar from './Calendar.jsx'
import PlanCards, { Horizon } from './PlanCards.jsx'
import PlanLibrary from './PlanLibrary.jsx'
import Insights, { TimeMethod } from './Insights.jsx'
import {
  STUDIO_KEY,
  enrich,
  initialSelection,
  readWorkspace,
  toggleSelection,
  writeWorkspace,
} from './workspace.js'
import { finishDay, fmt, monday, parseDay, today } from './schedule.js'

const planCache = new Map()
function loadPlan(file) {
  if (!planCache.has(file)) {
    const request = fetch(import.meta.env.BASE_URL + 'data/plans/' + file)
      .then(async (response) => {
        if (!response.ok) throw new Error('Could not load ' + file)
        const data = await response.json()
        return data.plan ?? data
      })
      .catch((error) => {
        planCache.delete(file)
        throw error
      })
    planCache.set(file, request)
  }
  return planCache.get(file)
}

function usePlanData(rows) {
  const key = rows.map((r) => r.file).join('|')
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    const files = key ? key.split('|') : []
    Promise.all(files.map(loadPlan))
      .then((plans) => {
        if (active) setResult({ plans, key })
      })
      .catch((error) => {
        if (active) setResult({ error: error.message, key })
      })
    return () => {
      active = false
    }
  }, [key, attempt])
  return {
    ...(result?.key === key ? result : {}),
    retry: () => {
      setResult(null)
      setAttempt((i) => i + 1)
    },
  }
}

function Scenarios({ catalog, state, onSave, onLoad, onDelete, onReset, onClose }) {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [compared, setCompared] = useState(null)
  const saved = state.scenarios.find((s) => s.name === compared)
  const comparedFiles = saved ? [...new Set([...state.rows, ...saved.rows].map((r) => r.file))] : []
  function describe(rows, file) {
    const row = rows.find((r) => r.file === file)
    if (!row) return 'Outside selection'
    return row.visible
      ? fmt(parseDay(row.start), { month: 'short', day: 'numeric', year: 'numeric' })
      : 'Excluded'
  }
  function summary(s) {
    const included = s.rows.filter((row) => row.visible)
    if (!included.length) return 'No plans included'
    return (
      included.length + ' included · starts ' + fmt(Math.min(...included.map((row) => parseDay(row.start))))
    )
  }
  return (
    <Dialog title="Saved scenarios" onClose={onClose}>
      <p className="muted">Save a set of plans, start dates, and pace in this browser.</p>
      <form
        className="scenario-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          if (state.scenarios.some((s) => s.name.toLowerCase() === name.trim().toLowerCase())) {
            setMessage('Choose a different scenario name.')
            return
          }
          onSave(name.trim())
          setName('')
          setMessage('Scenario saved.')
        }}
      >
        <label>
          Scenario name
          <input
            placeholder="e.g. Spring race build"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </label>
        <button className="btn primary">Save scenario</button>
      </form>
      <div className="scenario-list">
        {state.scenarios.map((s) => (
          <div key={s.name}>
            <span>
              <strong>{s.name}</strong>
              <small>{summary(s)}</small>
            </span>
            <button
              className="text-btn"
              aria-pressed={s.name === compared}
              onClick={() => setCompared(s.name === compared ? null : s.name)}
            >
              Compare
            </button>
            <button className="btn" onClick={() => onLoad(s)}>
              Load
            </button>
            <button
              className="icon-btn"
              aria-label={'Delete scenario ' + s.name}
              onClick={() => onDelete(s.name)}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        ))}
      </div>
      {saved && (
        <section className="scenario-table table-panel">
          <h3>Comparison with {saved.name}</h3>
          <div className="table-scroll" tabIndex={0} role="region" aria-label="Scenario comparison">
            <table>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Current</th>
                  <th>{saved.name}</th>
                </tr>
              </thead>
              <tbody>
                {comparedFiles.map((file) => (
                  <tr key={file}>
                    <th scope="row">{catalog.names.get(file)}</th>
                    <td>{describe(state.rows, file)}</td>
                    <td>{describe(saved.rows, file)}</td>
                  </tr>
                ))}
                <tr>
                  <th scope="row">Running pace</th>
                  <td>{state.pace} min/km</td>
                  <td>{saved.pace} min/km</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}
      <p role="status" className="muted">
        {message || (!state.scenarios.length ? 'No saved scenarios yet.' : '')}
      </p>
      <button className="btn" onClick={onReset}>
        <Icon name="undo" size={15} />
        Reset plans to defaults
      </button>
    </Dialog>
  )
}

const titles = {
  studio: ['Training studio', 'Compare plans side by side and find a schedule that fits.'],
  library: ['Plan library', 'Browse the training catalog and choose plans for your studio.'],
  insights: ['Plan insights', 'Compare weekly volume, frequency, and time commitment.'],
}

function Workspace({ path, catalog, scenarios, onCloseScenarios, onOpenScenarios }) {
  const [state, setState] = useState(() => readWorkspace(catalog))
  const [previous, setPrevious] = useState(null)
  const [warning, setWarning] = useState('')
  const [manage, setManage] = useState(false)
  const [anchor, setAnchor] = useState(() => {
    const now = today()
    const included = state.rows.filter((row) => row.visible)
    const starts = included.map((row) => parseDay(row.start))
    if (!starts.length) return now
    const ends = included.map((row, index) => {
      const plan = catalog.entries.find((item) => item.file === row.file)
      return starts[index] + 7 * (plan?.meta?.total_weeks || 1) - 1
    })
    return now < Math.min(...starts) || now > Math.max(...ends) ? Math.min(...starts) : now
  })
  useEffect(() => {
    function refresh(event) {
      if (event.key === null || event.key === STUDIO_KEY) {
        setState(readWorkspace(catalog))
        setPrevious(null)
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [catalog])
  const result = usePlanData(state.rows)
  const items = useMemo(
    () => result.plans?.map((p, i) => enrich(p, state.rows[i], state.pace)) || [],
    [result.plans, state.rows, state.pace],
  )
  const included = items.filter((i) => i.visible)
  const page = path === '/plans' ? 'library' : path === '/compare' ? 'insights' : 'studio'
  const [title, description] = titles[page]
  const commit = useCallback(
    (next) => {
      setPrevious({ state, anchor })
      setState(next)
      try {
        writeWorkspace(next)
        setWarning('')
      } catch {
        setWarning('Browser storage is unavailable. Changes will last for this visit.')
      }
    },
    [state, anchor],
  )
  function change(file, delta) {
    const start = delta.start ? parseDay(delta.start) : null
    if (delta.start && (start === null || delta.start < '1900-01-01' || delta.start > '2200-12-31')) return
    commit({ ...state, rows: state.rows.map((row) => (row.file === file ? { ...row, ...delta } : row)) })
    if (start !== null) setAnchor(start)
  }
  function toggle(file) {
    commit({ ...state, rows: toggleSelection(state.rows, file) })
  }
  function undo() {
    if (!previous) return
    commit(previous.state)
    setAnchor(previous.anchor)
    setPrevious(null)
  }
  const activeSpan = included.length
    ? Math.ceil((Math.max(...included.map(finishDay)) - Math.min(...included.map((i) => i.start)) + 1) / 7)
    : 0
  const initialView =
    { '/calendar-1': 'month', '/calendar-2': 'bands', '/calendar-3': 'signal' }[path] || 'week'
  return (
    <main className="workspace">
      {page === 'studio' ? (
        <header className="studio-hero">
          <div className="hero-text">
            <h1>{title}</h1>
            <p>{description}</p>
            <div className="hero-metrics">
              <span>
                <Icon name="layers" size={15} />
                {result.plans ? included.length : '…'} plans included
              </span>
              <i />
              <span>
                <Icon name="calendar" size={15} />
                {result.plans ? activeSpan : '…'}-week horizon
              </span>
            </div>
          </div>
        </header>
      ) : (
        <header className="page-title">
          <h1>{title}</h1>
          <p>{description}</p>
        </header>
      )}
      {warning && <p role="alert">{warning}</p>}
      {page === 'library' ? (
        <PlanLibrary catalog={catalog} rows={state.rows} onToggle={toggle} />
      ) : (
        <>
          {result.error ? (
            <div role="alert" className="panel empty">
              {result.error}{' '}
              <button className="btn" onClick={result.retry}>
                Try again
              </button>
            </div>
          ) : !result.plans ? (
            <p className="loading" role="status">
              Loading selected plans…
            </p>
          ) : (
            <>
              <PlanCards items={items} onChange={change} onManage={() => setManage(true)} />
              {page === 'studio' ? (
                <Calendar
                  items={included}
                  anchor={anchor}
                  onNavigate={setAnchor}
                  pace={state.pace}
                  initialView={initialView}
                  horizon={<Horizon items={included} onNavigate={setAnchor} onShift={change} />}
                />
              ) : (
                <Insights items={included} />
              )}
              <TimeMethod pace={state.pace} onPace={(pace) => commit({ ...state, pace })} />
            </>
          )}
        </>
      )}
      <footer className="studio-footer">
        <button className="text-btn" onClick={onOpenScenarios}>
          <Icon name="save" size={15} />
          Save or load scenario
        </button>
        <button className="text-btn" disabled={!previous} onClick={undo}>
          <Icon name="undo" size={15} />
          Undo last change
        </button>
      </footer>
      {manage && (
        <Dialog title="Manage plans" onClose={() => setManage(false)}>
          <PlanLibrary compact catalog={catalog} rows={state.rows} onToggle={toggle} />
          <div className="sheet-footer">
            <button className="btn primary" onClick={() => setManage(false)}>
              Done
            </button>
          </div>
        </Dialog>
      )}
      {scenarios && (
        <Scenarios
          catalog={catalog}
          state={state}
          onClose={onCloseScenarios}
          onSave={(name) =>
            commit({
              ...state,
              scenarios: [...state.scenarios, { name, rows: state.rows, pace: state.pace }],
            })
          }
          onLoad={(s) => {
            commit({ ...state, rows: s.rows, pace: s.pace })
            setAnchor(parseDay(s.rows.find((r) => r.visible)?.start) ?? today())
            onCloseScenarios()
          }}
          onDelete={(name) => commit({ ...state, scenarios: state.scenarios.filter((s) => s.name !== name) })}
          onReset={() => {
            commit({ ...state, rows: initialSelection(catalog), pace: 6 })
            setAnchor(monday(today()))
            onCloseScenarios()
          }}
        />
      )}
    </main>
  )
}

export default function Studio(props) {
  const [result, setResult] = useState(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    loadPlanCatalog()
      .then((catalog) => {
        if (active) setResult({ catalog })
      })
      .catch((error) => {
        if (active) setResult({ error: error.message })
      })
    return () => {
      active = false
    }
  }, [attempt])
  if (!result)
    return (
      <p className="loading" role="status">
        Loading plan library…
      </p>
    )
  if (result.error)
    return (
      <div className="loading" role="alert">
        {result.error}{' '}
        <button
          className="btn"
          onClick={() => {
            setResult(null)
            setAttempt((i) => i + 1)
          }}
        >
          Try again
        </button>
      </div>
    )
  return <Workspace {...props} catalog={result.catalog} />
}
