import { compareDateStrings, startOfDay, toDate, yearFromDate } from "@/lib/dates"

/**
 * Säsongslogik som räknas fram ur spelschemat i stället för hårdkodade år.
 *
 * - "kommande": nästa säsongs schema finns men första tävlingen är inte spelad
 * - "pågår":    säsongen har startat och det finns tävlingar kvar
 * - "avgjord":  inga framtida tävlingar finns – senaste säsongen är klar
 * - "tom":      inget spelschema alls
 */
export type SeasonPhase = "kommande" | "pågår" | "avgjord" | "tom"

export type SeasonCompetition = {
  datum: string
  bana?: string | null
  ar?: string | number | null
}

export type WinnerLike = {
  spelarnamn: string
  ar: number | string | null
  final?: string | null
}

export function competitionYear(c: SeasonCompetition): number | null {
  if (c.ar !== null && c.ar !== undefined && String(c.ar).trim() !== "") {
    const n = Number(c.ar)
    if (Number.isFinite(n)) return n
  }
  return yearFromDate(c.datum)
}

export function competitionsForYear<T extends SeasonCompetition>(
  competitions: T[],
  year: number
): T[] {
  return competitions
    .filter((c) => competitionYear(c) === year)
    .sort((a, b) => compareDateStrings(a.datum, b.datum))
}

export function seasonYears(competitions: SeasonCompetition[]): number[] {
  return Array.from(
    new Set(competitions.map(competitionYear).filter((y): y is number => y !== null))
  ).sort((a, b) => b - a)
}

export type SeasonState<T extends SeasonCompetition> = {
  /** Säsongen sidan ska fokusera på */
  year: number
  phase: SeasonPhase
  competitions: T[]
  first: T | null
  final: T | null
  /** Föregående säsong som har ett schema (för "slutställning"-vyer) */
  previousYear: number | null
}

export function resolveSeason<T extends SeasonCompetition>(
  competitions: T[],
  today: Date = new Date()
): SeasonState<T> {
  const sorted = [...competitions].sort((a, b) => compareDateStrings(a.datum, b.datum))
  const todayStart = startOfDay(today)

  if (sorted.length === 0) {
    return {
      year: today.getFullYear(),
      phase: "tom",
      competitions: [],
      first: null,
      final: null,
      previousYear: null,
    }
  }

  const upcoming = sorted.find((c) => {
    const d = toDate(c.datum)
    return d !== null && d >= todayStart
  })

  const years = seasonYears(sorted)
  const year = upcoming
    ? competitionYear(upcoming) ?? today.getFullYear()
    : years[0] ?? today.getFullYear()

  const seasonComps = competitionsForYear(sorted, year)
  const first = seasonComps[0] ?? null
  const final = seasonComps.at(-1) ?? null

  let phase: SeasonPhase
  if (!upcoming) {
    phase = "avgjord"
  } else {
    const firstDate = toDate(first?.datum)
    phase = firstDate && todayStart <= firstDate && upcoming === first ? "kommande" : "pågår"
  }

  const previousYear = years.find((y) => y < year) ?? null

  return { year, phase, competitions: seasonComps, first, final, previousYear }
}

/** Senaste vinnaren som inte ligger efter vald säsong. */
export function reigningChampion<W extends WinnerLike>(
  winners: W[],
  seasonYear: number
): W | null {
  return (
    [...winners]
      .filter((w) => Number(w.ar) <= seasonYear)
      .sort((a, b) => Number(b.ar) - Number(a.ar))[0] ?? null
  )
}

/**
 * Namnet på säsongens race, t.ex. "Race to Sand".
 * Använder historiska_vinnare.final om säsongen är avgjord, annars finalbanan.
 */
export function raceName(
  year: number,
  final: SeasonCompetition | null,
  winners: WinnerLike[] = []
): string | null {
  const winner = winners.find((w) => Number(w.ar) === year)
  if (winner?.final) return winner.final

  const bana = final?.bana?.trim()
  if (!bana) return null

  const core = bana
    .replace(/\s+(golf\s*club|golfklubb|golfbana|golf|gk|gc)$/i, "")
    .replace(/^(golf\s*club|gk|gc)\s+/i, "")
    .trim()

  return core ? `Race to ${core}` : null
}
