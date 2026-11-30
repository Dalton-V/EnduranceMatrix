function getWorkoutDistanceKm(workout) {
  const distanceKm = Number(
    workout.distance_km ??
      workout.distance_km_range?.min ??
      workout.event_distance_km ??
      workout.event_distance_km_range?.min,
  )
  if (Number.isFinite(distanceKm) && distanceKm > 0) return distanceKm
  const distanceMiles = Number(workout.distance_miles)
  return Number.isFinite(distanceMiles) && distanceMiles > 0 ? distanceMiles / 0.621371 : 0
}

export function getPlanMetrics(plan) {
  const definitions = plan.workout_definitions ?? {}
  const weeks = (plan.schedule ?? []).map((week, index) => {
    const workouts = (week.days ?? [])
      .flatMap((day) => day.workouts ?? [])
      .filter((workout) => isSession(workout))
    const scheduledDistanceKm =
      week.estimated_total_distance_km ??
      week.total_distance_km ??
      week.total_distance_km_range?.min ??
      workouts.reduce((total, workout) => total + getWorkoutDistanceKm(workout), 0)
    const runs = workouts.filter((workout) => {
      const definition = definitions[workout.workout_ref]
      return (
        definition?.discipline === 'running' &&
        definition.category !== 'speed' &&
        !workout.event &&
        !workout.reps
      )
    })
    return {
      week: week.week ?? index + 1,
      phase: week.phase,
      miles: scheduledDistanceKm * 0.621371,
      longRunMiles: Math.max(...runs.map(getWorkoutDistanceKm), 0) * 0.621371,
      workouts: workouts.length,
    }
  })
  const peak = weeks.reduce((current, week) => (week.miles > current.miles ? week : current), {
    miles: 0,
    week: 0,
  })
  const longestRun = Math.max(...weeks.map((week) => week.longRunMiles), 0)
  return {
    weeks,
    totalMiles: weeks.reduce((total, week) => total + week.miles, 0),
    peakMiles: peak.miles,
    peakWeek: peak.week,
    longestRun,
    averageWorkouts: weeks.length
      ? weeks.reduce((total, week) => total + week.workouts, 0) / weeks.length
      : 0,
    phases: [...new Set(weeks.map((week) => week.phase).filter(Boolean))],
  }
}

export function summarizeDay(entry) {
  const definitions = entry.definitions ?? {}
  const options = [
    entry.day.workouts ?? [],
    entry.day.alternative_workouts ?? [],
    ...(entry.day.additional_options ?? []),
  ]
    .filter((workouts) => workouts.length)
    .map((workouts) => workouts.map((workout) => summarizeWorkout(workout, definitions[workout.workout_ref])))
  if (!options.length) return null

  const label = options.map((workouts) => workouts.map((workout) => workout.label).join(' + ')).join(' or ')
  const metric = options
    .flat()
    .map((workout) => workout.metric)
    .filter(Boolean)
    .join(' · ')
  const detail = options
    .map((workouts) =>
      workouts
        .map((workout) => {
          const parts = [workout.metric, workout.notes].filter(Boolean)
          return options.length > 1 || workouts.length > 1
            ? [workout.label, ...parts].join(' · ')
            : parts.join(' · ')
        })
        .join(' + '),
    )
    .join(' / ')
  return { label, metric, detail, phase: entry.week?.phase }
}

export function summarizeWorkout(workout, definition) {
  let label = workout.event ?? definition?.label ?? titleCase(workout.workout_ref)
  if (workout.event && workout.workout_ref === 'time_trial') label += ' Time Trial'
  if (workout.event && workout.workout_ref === 'walking_race') label += ' Walk'
  const distance = getWorkoutDistanceKm(workout)
  const distanceRange = workout.distance_km_range
  const durationRange = workout.duration_min_range
  const repDistance = definition?.structure?.rep_distance_m
  let metric = ''
  if (workout.reps) {
    const repLabel =
      workout.workout_ref === 'interval_mile' ? '1 mi' : repDistance ? formatNumber(repDistance) + ' m' : ''
    metric = repLabel ? `${workout.reps} × ${repLabel}` : `${workout.reps} repeats`
  } else if (distanceRange && distanceRange.min !== distanceRange.max) {
    metric = `${formatNumber(distanceRange.min)}–${formatNumber(distanceRange.max)} km`
  } else if (durationRange) {
    metric = `${formatNumber(durationRange.min)}–${formatNumber(durationRange.max)} min`
  } else if (distance) {
    metric = formatNumber(distance) + ' km'
  } else if (workout.duration_min) {
    metric = formatNumber(workout.duration_min) + ' min'
  }
  return { label, metric, notes: workout.notes ?? workout.source_text }
}

export function getSignalValue(entry, mode) {
  if (!entry) return 0
  const workouts = entry.day.workouts ?? []
  if (mode === 'volume') {
    const distance = workouts.reduce((total, workout) => total + getWorkoutDistanceKm(workout), 0)
    const duration = workouts.reduce(
      (total, workout) => total + (Number(workout.duration_min ?? workout.duration_min_range?.min) || 0),
      0,
    )
    return Math.min(distance / 32 + duration / 180, 1)
  }
  const intensityScore = { none: 0.05, low: 0.25, moderate: 0.58, high: 0.92 }
  const definitions = entry.definitions ?? {}
  return Math.max(
    ...workouts.map((workout) => intensityScore[definitions[workout.workout_ref]?.intensity] ?? 0.2),
    0,
  )
}

function formatNumber(value) {
  return Number.isInteger(value) ? value : value.toFixed(1)
}

function titleCase(value = '') {
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const weekdayKeys = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const DAY_MS = 86400000

// Calendar offsets use civil days so a change of timezone offset cannot move a session.
export function today() {
  const now = new Date()
  return Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS
}

export function iso(day) {
  return new Date(day * DAY_MS).toISOString().slice(0, 10)
}

export function parseDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const day = Date.parse(value + 'T00:00:00Z') / DAY_MS
  return Number.isFinite(day) && iso(day) === value ? day : null
}

export function fmt(day, options = { month: 'short', day: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(day * DAY_MS)
}

export function monday(day) {
  return day - ((new Date(day * DAY_MS).getUTCDay() + 6) % 7)
}

export function monthStart(day, offset = 0) {
  const date = new Date(day * DAY_MS)
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + offset, 1) / DAY_MS
}

export function isSession(workout) {
  return !['rest', 'rest_or_cross_train'].includes(workout.workout_ref)
}

export function planDay(plan, start, date) {
  const offset = date - start
  if (offset < 0) return null
  const week = plan.schedule?.[Math.floor(offset / 7)]
  const day = week?.days?.find((item) => item.day_of_week === weekdayKeys[offset % 7])
  return day ? { day, week, definitions: plan.workout_definitions ?? {} } : null
}

// Timed sessions take precedence over pace estimates. Leave unquantified work unknown.
export function workoutMinutes(workout, definitions, pace) {
  if (!isSession(workout)) return 0
  const duration = workout.duration_min ?? workout.duration_min_range?.min
  if (duration > 0) return duration
  const distance = getWorkoutDistanceKm(workout)
  const discipline = definitions[workout.workout_ref]?.discipline
  if (distance && discipline === 'running') return distance * pace
  if (distance && discipline === 'walking') return distance * 12
  return null
}

export function dayLoad(entry, pace) {
  const result = { sessions: 0, minutes: 0, unknown: 0 }
  for (const workout of entry?.day.workouts ?? []) {
    if (!isSession(workout)) continue
    const minutes = workoutMinutes(workout, entry.definitions, pace)
    result.sessions += 1
    if (minutes === null) result.unknown += 1
    else result.minutes += minutes
  }
  return result
}

export function duration(minutes, unknown = 0) {
  if (!minutes && unknown) return 'Unspecified'
  const total = Math.round(minutes)
  const hours = Math.floor(total / 60)
  const remainder = total % 60
  const value = hours ? hours + 'h' + (remainder ? ' ' + remainder + 'm' : '') : total + 'm'
  return value + (unknown ? '+' : '')
}

export function finishDay(item) {
  return item.start + Math.max(1, item.plan.schedule.length * 7) - 1
}

export function goal(plan) {
  const name = plan.tags?.includes('triathlon') ? 'Triathlon' : plan.meta?.goal_event || 'General training'
  return name
    .toLowerCase()
    .replace(/(^|\s)\S/g, (s) => s.toUpperCase())
    .replace(/(\d)k\b/g, '$1K')
}

export function planTitle(plan) {
  return plan.name.replace(/\s*Training\s*:\s*/i, ' · ').replace(/\s+:\s+/g, ' · ')
}

export function number(value) {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 }).format(value)
}
