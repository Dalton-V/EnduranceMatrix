import { monday, today, parseDay, iso, duration, getPlanMetrics, dayLoad } from './schedule.js'

export const STUDIO_KEY = 'endurance-matrix.studio.v1'
export const MAX_PLANS = 6
export const colors = ['violet', 'teal', 'amber', 'blue', 'rose', 'olive']

export function initialSelection(catalog) {
  return catalog.defaults.map((file, color) => ({
    file,
    start: iso(monday(today())),
    color,
    visible: true,
    locked: false,
  }))
}

export function cleanSelection(rows, catalog) {
  if (!Array.isArray(rows)) return initialSelection(catalog)
  const next = []
  for (const row of rows) {
    if (!row || !catalog.files.includes(row.file) || next.some((item) => item.file === row.file)) continue
    const free = colors.findIndex((_, i) => !next.some((item) => item.color === i))
    const color =
      Number.isInteger(row.color) && colors[row.color] && !next.some((item) => item.color === row.color)
        ? row.color
        : free
    next.push({
      file: row.file,
      color,
      start: parseDay(row.start) !== null ? row.start : iso(monday(today())),
      visible: row.visible !== false,
      locked: row.locked === true,
    })
    if (next.length === MAX_PLANS) break
  }
  return next
}

export function readWorkspace(catalog) {
  let stored
  try {
    stored = JSON.parse(localStorage.getItem(STUDIO_KEY))
  } catch {
    /* Browser storage may be unavailable. */
  }
  return {
    rows: cleanSelection(stored?.rows, catalog),
    pace: validPace(stored?.pace),
    scenarios: (Array.isArray(stored?.scenarios) ? stored.scenarios : [])
      .filter((s) => typeof s?.name === 'string' && Array.isArray(s.rows))
      .map((s) => ({ name: s.name, rows: cleanSelection(s.rows, catalog), pace: validPace(s.pace) })),
  }
}

function validPace(pace) {
  return Number.isFinite(pace) && pace >= 2 && pace <= 20 ? pace : 6
}

export function writeWorkspace(state) {
  localStorage.setItem(STUDIO_KEY, JSON.stringify(state))
}

export function toggleSelection(rows, file) {
  if (rows.some((row) => row.file === file)) return rows.filter((row) => row.file !== file)
  if (rows.length >= MAX_PLANS) return rows
  const color = colors.findIndex((_, index) => !rows.some((row) => row.color === index))
  return [...rows, { file, color, start: iso(monday(today())), visible: true, locked: false }]
}

export function enrich(plan, row, pace) {
  const metrics = getPlanMetrics(plan)
  let minutes = 0,
    unknown = 0
  for (const week of plan.schedule)
    for (const day of week.days) {
      const load = dayLoad({ day, definitions: plan.workout_definitions }, pace)
      minutes += load.minutes
      unknown += load.unknown
    }
  return {
    ...row,
    start: parseDay(row.start),
    plan,
    metrics,
    avgTime: duration(minutes / (metrics.weeks.length || 1), unknown),
    tone: colors[row.color],
  }
}
