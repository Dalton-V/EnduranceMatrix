import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import {
  dayLoad,
  finishDay,
  iso,
  monday,
  monthStart,
  parseDay,
  planDay,
  summarizeDay,
  workoutMinutes,
} from '../src/features/studio/schedule.js'
import {
  cleanSelection,
  enrich,
  initialSelection,
  readWorkspace,
  toggleSelection,
  writeWorkspace,
} from '../src/features/studio/workspace.js'

const root = new URL('../public/data/', import.meta.url)
const index = JSON.parse(readFileSync(new URL('plans_index.json', root))).plans
const files = index.map((p) => p.file.slice('plans/'.length))
const catalog = { files, defaults: files.slice(0, 3) }
const start = parseDay('2027-03-08')
const plan = JSON.parse(readFileSync(new URL('plans/5k_training_novice_hal_higdon_plan.json', root))).plan

test('arbitrary plan starts preserve weekday sequence across a DST boundary', () => {
  assert.equal(planDay(plan, start, start - 1), null)
  const day = start + 8
  assert.equal(planDay(plan, start, day).week.week, 2)
  assert.equal(planDay(plan, start, day).day.day_of_week, 'tuesday')
  assert.equal(planDay(plan, start + 7, day).week.week, 1)
  assert.equal(planDay(plan, start + 8, day).day.day_of_week, 'monday')
  assert.equal(planDay(plan, start, start + 56), null)
  assert.equal(iso(monday(parseDay('2027-03-14'))), '2027-03-08')
  assert.equal(iso(monthStart(parseDay('2026-12-24'), 1)), '2027-01-01')
  assert.equal(parseDay('2027-02-30'), null)
})

test('time estimates use primary sessions, published minutes, or the applicable pace', () => {
  const definitions = {
    run: { discipline: 'running' },
    walk: { discipline: 'walking' },
    bike: { discipline: 'cycling' },
  }
  const timed = { workout_ref: 'run', distance_km: 6, duration_min: 32 }
  assert.equal(workoutMinutes(timed, definitions, 6), 32)
  assert.equal(workoutMinutes({ workout_ref: 'walk', distance_km: 2 }, definitions, 5), 24)
  const entry = {
    definitions,
    day: {
      workouts: [
        timed,
        { workout_ref: 'run', distance_km_range: { min: 4, max: 6 } },
        { workout_ref: 'bike', distance_km: 5 },
        { workout_ref: 'rest' },
      ],
      alternative_workouts: [{ workout_ref: 'run', duration_min: 90 }],
    },
  }
  assert.deepEqual(dayLoad(entry, 5), { sessions: 3, minutes: 52, unknown: 1 })
  assert.deepEqual(dayLoad(null, 6), { sessions: 0, minutes: 0, unknown: 0 })
})

test('every published plan can be shifted and summarized across its entire schedule', () => {
  for (const meta of index) {
    const { plan } = JSON.parse(readFileSync(new URL(meta.file, root)))
    const item = enrich(plan, { start: iso(start), color: 0 }, 6)
    assert.equal(item.metrics.weeks.length, plan.schedule.length)
    assert.ok(Number.isFinite(item.metrics.totalMiles))
    assert.doesNotMatch(item.avgTime, /NaN/)
    for (let day = start; day <= finishDay(item); day++) {
      const entry = planDay(plan, start, day)
      if (entry) {
        assert.doesNotThrow(() => summarizeDay(entry), meta.file)
        assert.ok(Number.isFinite(dayLoad(entry, 6).minutes))
      }
    }
  }
})

test('selections keep stable colors, enforce the six-plan limit and preserve an empty workspace', () => {
  let rows = initialSelection(catalog)
  for (const file of files.slice(3, 8)) rows = toggleSelection(rows, file)
  assert.equal(rows.length, 6)
  const retained = rows[1].color
  rows = toggleSelection(rows, rows[0].file)
  rows = toggleSelection(rows, files[7])
  assert.equal(rows[0].color, retained)
  assert.equal(new Set(rows.map((r) => r.color)).size, 6)
  assert.deepEqual(cleanSelection([], catalog), [])
  const dirty = cleanSelection(
    [null, {}, rows[0], rows[0], { file: files[9], color: retained, start: 'garbage' }],
    catalog,
  )
  assert.equal(dirty.length, 2)
  assert.notEqual(dirty[1].color, retained)
  assert.ok(parseDay(dirty[1].start))
})

test('saved scenarios restore independent dates, visibility, locks, and pace', () => {
  const memory = new Map()
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => memory.get(k), setItem: (k, v) => memory.set(k, v) },
  })
  try {
    const rows = initialSelection(catalog)
    rows[1] = { ...rows[1], start: iso(start + 20), visible: false, locked: true }
    const state = { rows, pace: 5.5, scenarios: [{ name: 'Race build', rows, pace: 5.5 }] }
    writeWorkspace(state)
    assert.deepEqual(readWorkspace(catalog), state)
    memory.set('endurance-matrix.studio.v1', 'broken')
    assert.equal(readWorkspace(catalog).rows.length, 3)
  } finally {
    if (descriptor) Object.defineProperty(globalThis, 'localStorage', descriptor)
    else delete globalThis.localStorage
  }
})
