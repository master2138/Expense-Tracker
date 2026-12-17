// The app's voice: short, warm, plain sentences that give numbers meaning.
// Pure functions (no React/DB) so the wording is consistent and testable.
// `fmt` formats paise (it already respects "hide amounts").

type Fmt = (paise: number) => string

export function greeting(name?: string, hour = new Date().getHours()): string {
  const part = hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 17 ? 'Good afternoon' : hour >= 17 && hour < 22 ? 'Good evening' : 'Hello, night owl'
  const n = name?.trim().split(/\s+/)[0]
  if (!n) return part
  return part === 'Hello, night owl' ? `Hello, ${n}` : `${part}, ${n}`
}

/** One line about today, compared with a usual day. */
export function todayLine(today: number, usual: number | null, fmt: Fmt, hour = new Date().getHours()): string {
  if (today === 0) return hour < 14 ? 'Nothing spent yet today.' : 'A no-spend day so far. 🌿'
  if (usual == null || usual === 0) return `${fmt(today)} spent today.`
  const r = today / usual
  if (r < 0.6) return `${fmt(today)} today — lighter than a usual day.`
  if (r < 1.2) return `${fmt(today)} today — about a usual day.`
  if (r < 2) return `${fmt(today)} today — a bit more than usual.`
  return `${fmt(today)} today — a bigger day than usual.`
}

/** One line about the monthly budget. */
export function budgetLine(budget: number, spent: number, daysLeft: number, fmt: Fmt): string {
  const left = budget - spent
  if (left < 0) return `${fmt(-left)} over this month's budget. Next month is a fresh start.`
  if (left === 0) return 'Right on budget. Any more spending goes over.'
  const perDay = Math.floor(left / Math.max(1, daysLeft))
  if (daysLeft <= 1) return `${fmt(left)} left for today.`
  return `About ${fmt(perDay)} a day keeps you on budget for the next ${daysLeft} days.`
}

/** One line comparing this week so far with last week up to the same weekday. */
export function weekLine(thisWeek: number, lastWeekSoFar: number, fmt: Fmt): string {
  if (thisWeek === 0) return 'A quiet week so far.'
  if (lastWeekSoFar === 0) return `${fmt(thisWeek)} so far this week.`
  const diff = thisWeek - lastWeekSoFar
  const pct = Math.round((Math.abs(diff) / lastWeekSoFar) * 100)
  if (pct < 8) return 'About the same as last week so far.'
  return diff < 0 ? `${pct}% less than last week by this point. Nice.` : `${pct}% more than last week by this point.`
}

/** "Chai & samosa · Food · Cash" — what the Add sheet is about to save, in words. */
export function entrySummary(parts: (string | undefined)[]): string {
  return parts.map((p) => p?.trim()).filter(Boolean).join(' · ')
}
