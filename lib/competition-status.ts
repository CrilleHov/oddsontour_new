/**
 * Gemensam regel för när en deltävling räknas som "klar" (spelad).
 *
 * En tävling är klar om:
 *  1. det finns inlagda resultat i leaderboard för datumet, ELLER
 *  2. tävlingsdatumet har passerat (dagen efter tävlingsdagen).
 *
 * Regel 2 gör att lagtävlingar (t.ex. Ryder Cup) och finaler, som inte
 * registreras i det vanliga poängsystemet, ändå klarmarkeras automatiskt.
 */

function startOfDay(d: Date) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

function parseDate(value: string | null | undefined) {
  if (!value) return null
  const d = new Date(`${value.slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

export function hasCompetitionDatePassed(
  datum: string | null | undefined,
  today: Date = new Date()
) {
  const d = parseDate(datum)
  if (!d) return false
  return d < startOfDay(today)
}

export function isCompetitionCompleted(
  datum: string | null | undefined,
  datesWithResults: Set<string> | string[],
  today: Date = new Date()
) {
  if (!datum) return false
  const key = datum.slice(0, 10)
  const hasResults = Array.isArray(datesWithResults)
    ? datesWithResults.some((d) => d.slice(0, 10) === key)
    : datesWithResults.has(datum) || datesWithResults.has(key)
  return hasResults || hasCompetitionDatePassed(datum, today)
}
