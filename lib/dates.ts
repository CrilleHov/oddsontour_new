/**
 * Gemensamma datum- och formatfunktioner.
 * Datum från Supabase kommer som "YYYY-MM-DD" och tolkas alltid som lokal midnatt.
 */

export function toDate(value: string | null | undefined): Date | null {
  if (!value) return null
  const d = new Date(`${String(value).slice(0, 10)}T00:00:00`)
  return Number.isNaN(d.getTime()) ? null : d
}

export function startOfDay(d: Date = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate())
}

export function yearFromDate(value: string | null | undefined): number | null {
  const d = toDate(value)
  return d ? d.getFullYear() : null
}

export function daysBetween(from: Date, to: Date) {
  const start = startOfDay(from)
  const end = startOfDay(to)
  return Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24))
}

export function compareDateStrings(a: string, b: string) {
  return (toDate(a)?.getTime() ?? 0) - (toDate(b)?.getTime() ?? 0)
}

export function isMajor(value: string | null | undefined) {
  if (!value) return false
  return ["ja", "true", "1", "major"].includes(value.trim().toLowerCase())
}

const shortDateFormatter = new Intl.DateTimeFormat("sv-SE", {
  day: "numeric",
  month: "short",
})

const longDateFormatter = new Intl.DateTimeFormat("sv-SE", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
})

export function formatShortDate(value: string | null | undefined) {
  const d = toDate(value)
  return d ? shortDateFormatter.format(d) : "Okänt datum"
}

export function formatLongDate(value: string | null | undefined) {
  const d = toDate(value)
  return d ? longDateFormatter.format(d) : "Okänt datum"
}

export const moneyFormatter = new Intl.NumberFormat("sv-SE", {
  style: "currency",
  currency: "SEK",
  maximumFractionDigits: 0,
})

export function formatMoney(value: number) {
  return moneyFormatter.format(value)
}
