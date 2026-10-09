import { compareDateStrings, isMajor, yearFromDate } from "@/lib/dates"
import { competitionYear } from "@/lib/season"

/**
 * Beräkningar för säsongssammanfattningen (och spelarprofilernas all-time-statistik).
 * Rena funktioner utan Supabase-anrop så att de går att testa och återanvända.
 */

export type StatsLBRow = {
  tavling: string
  spelare: string
  poang: number | null
  placering: number | null
  antal_spelare: number | null
  motPar: number | null
}

export type StatsCompetition = {
  datum: string
  bana: string | null
  major: string | null
  plats: string | null
  ar?: string | number | null
}

export type StatsFee = {
  spelare: string
  belopp: number
  ar: number | null
  tavling_datum: string | null
}

export type StatsWinner = {
  spelarnamn: string
  ar: number
  final: string | null
}

export type PlayerSeasonLine = {
  spelare: string
  poang: number
  tavlingar: number
  vinster: number
  pallplatser: number
  snittPlacering: number
  /** 0 = alltid etta, 1 = alltid sist (justerat för fältets storlek) */
  relativPlacering: number
  snittPoang: number
  bastaMotPar: number | null
}

export type RoundHighlight = {
  spelare: string
  datum: string
  bana: string | null
  motPar: number
}

export type SeasonSummary = {
  year: number
  champion: StatsWinner | null
  standings: PlayerSeasonLine[]
  competitionsPlayed: number
  competitionsScheduled: number
  majors: number
  uniqueWinners: number
  mostWins: PlayerSeasonLine | null
  mostPodiums: PlayerSeasonLine | null
  mostConsistent: PlayerSeasonLine | null
  bestRound: RoundHighlight | null
  worstRound: RoundHighlight | null
  biggestMargin: (RoundHighlight & { marginal: number; tvaa: string }) | null
  mostImproved: { spelare: string; forbattring: number; tidigare: number; nu: number } | null
  fineTotal: number
  fineKing: { spelare: string; belopp: number } | null
  priciestCompetition: { datum: string; bana: string | null; summa: number } | null
  competitionWinners: Array<{
    datum: string
    bana: string | null
    major: boolean
    vinnare: string | null
    motPar: number | null
  }>
}

function playedRows(rows: StatsLBRow[]) {
  return rows.filter((r) => Number(r.placering ?? 0) > 0)
}

/** Placering normerad mot fältets storlek: 0 = etta, 1 = sist. */
export function relativePlacement(r: StatsLBRow) {
  const n = Number(r.antal_spelare ?? 0)
  const p = Number(r.placering ?? 0)
  if (n <= 1 || p <= 0) return 0
  return (p - 1) / (n - 1)
}

export function buildStandings(rows: StatsLBRow[]): PlayerSeasonLine[] {
  const map = new Map<
    string,
    {
      poang: number
      tavlingar: number
      vinster: number
      pallplatser: number
      placeringSum: number
      relSum: number
      bastaMotPar: number | null
    }
  >()

  for (const r of playedRows(rows)) {
    const cur = map.get(r.spelare) ?? {
      poang: 0,
      tavlingar: 0,
      vinster: 0,
      pallplatser: 0,
      placeringSum: 0,
      relSum: 0,
      bastaMotPar: null,
    }
    const plac = Number(r.placering)
    cur.poang += Number(r.poang ?? 0)
    cur.tavlingar += 1
    if (plac === 1) cur.vinster += 1
    if (plac <= 3) cur.pallplatser += 1
    cur.placeringSum += plac
    cur.relSum += relativePlacement(r)
    if (r.motPar !== null && r.motPar !== undefined) {
      cur.bastaMotPar =
        cur.bastaMotPar === null ? Number(r.motPar) : Math.min(cur.bastaMotPar, Number(r.motPar))
    }
    map.set(r.spelare, cur)
  }

  return Array.from(map.entries())
    .map(([spelare, v]) => ({
      spelare,
      poang: v.poang,
      tavlingar: v.tavlingar,
      vinster: v.vinster,
      pallplatser: v.pallplatser,
      snittPlacering: v.placeringSum / v.tavlingar,
      relativPlacering: v.relSum / v.tavlingar,
      snittPoang: v.poang / v.tavlingar,
      bastaMotPar: v.bastaMotPar,
    }))
    .sort((a, b) => {
      if (b.poang !== a.poang) return b.poang - a.poang
      if (b.vinster !== a.vinster) return b.vinster - a.vinster
      return a.spelare.localeCompare(b.spelare, "sv")
    })
}

/**
 * Vissa äldre tävlingar har mot_par = 0 för alla spelare, vilket betyder att
 * scoren inte registrerades. Då behandlas mot par som saknat för den tävlingen.
 */
export function normalizeMissingPar(rows: StatsLBRow[]): StatsLBRow[] {
  const allZero = new Map<string, boolean>()
  for (const r of rows) {
    const zero = r.motPar === null || r.motPar === undefined || Number(r.motPar) === 0
    allZero.set(r.tavling, (allZero.get(r.tavling) ?? true) && zero)
  }
  return rows.map((r) => (allZero.get(r.tavling) ? { ...r, motPar: null } : r))
}

function pickMax<T>(items: T[], score: (t: T) => number): T | null {
  let best: T | null = null
  let bestScore = -Infinity
  for (const item of items) {
    const s = score(item)
    if (s > bestScore) {
      best = item
      bestScore = s
    }
  }
  return best
}

export function computeSeasonSummary(params: {
  year: number
  lbRows: StatsLBRow[]
  competitions: StatsCompetition[]
  fees: StatsFee[]
  winners: StatsWinner[]
}): SeasonSummary {
  const { year, lbRows, competitions, fees, winners } = params

  const yearComps = competitions
    .filter((c) => competitionYear(c) === year)
    .sort((a, b) => compareDateStrings(a.datum, b.datum))
  const compByDate = new Map(competitions.map((c) => [c.datum, c]))

  const rows = normalizeMissingPar(
    playedRows(lbRows.filter((r) => yearFromDate(r.tavling) === year))
  )
  const standings = buildStandings(rows)

  const resultDates = Array.from(new Set(rows.map((r) => r.tavling))).sort(compareDateStrings)

  // Rundor mot par
  const roundsWithPar = rows.filter((r) => r.motPar !== null && r.motPar !== undefined)
  const toHighlight = (r: StatsLBRow): RoundHighlight => ({
    spelare: r.spelare,
    datum: r.tavling,
    bana: compByDate.get(r.tavling)?.bana ?? null,
    motPar: Number(r.motPar),
  })
  const best = pickMax(roundsWithPar, (r) => -Number(r.motPar))
  const worst = pickMax(roundsWithPar, (r) => Number(r.motPar))

  // Största segermarginal (slag mot par mellan etta och tvåa)
  let biggestMargin: SeasonSummary["biggestMargin"] = null
  for (const datum of resultDates) {
    const compRows = rows
      .filter((r) => r.tavling === datum)
      .sort((a, b) => Number(a.placering) - Number(b.placering))
    const [first, second] = compRows
    if (!first || !second || first.motPar === null || second.motPar === null) continue
    const marginal = Number(second.motPar) - Number(first.motPar)
    if (!biggestMargin || marginal > biggestMargin.marginal) {
      biggestMargin = { ...toHighlight(first), marginal, tvaa: second.spelare }
    }
  }

  // Jämnast: bäst snittplacering relativt fältet, minst hälften av tävlingarna
  const minComps = Math.max(1, Math.ceil(resultDates.length / 2))
  const eligible = standings.filter((s) => s.tavlingar >= minComps)
  const mostConsistent = pickMax(eligible, (s) => -s.relativPlacering)

  // Mest förbättrad mot föregående år med resultat
  const previousYears = Array.from(
    new Set(lbRows.map((r) => yearFromDate(r.tavling)).filter((y): y is number => y !== null && y < year))
  ).sort((a, b) => b - a)
  let mostImproved: SeasonSummary["mostImproved"] = null
  if (previousYears.length > 0) {
    const prevRows = playedRows(lbRows.filter((r) => yearFromDate(r.tavling) === previousYears[0]))
    const prev = new Map(buildStandings(prevRows).map((s) => [s.spelare, s]))
    for (const s of standings) {
      const p = prev.get(s.spelare)
      if (!p || p.tavlingar < 2 || s.tavlingar < 2) continue
      const forbattring = p.relativPlacering - s.relativPlacering
      if (forbattring > 0 && (!mostImproved || forbattring > mostImproved.forbattring)) {
        mostImproved = {
          spelare: s.spelare,
          forbattring,
          tidigare: p.relativPlacering,
          nu: s.relativPlacering,
        }
      }
    }
  }

  // Böter
  const yearFees = fees.filter((f) => Number(f.ar) === year && f.belopp > 0)
  const finesByPlayer = new Map<string, number>()
  const finesByComp = new Map<string, number>()
  for (const f of yearFees) {
    finesByPlayer.set(f.spelare, (finesByPlayer.get(f.spelare) ?? 0) + f.belopp)
    if (f.tavling_datum) {
      finesByComp.set(f.tavling_datum, (finesByComp.get(f.tavling_datum) ?? 0) + f.belopp)
    }
  }
  const fineKingEntry = pickMax(Array.from(finesByPlayer.entries()), ([, v]) => v)
  const priciestEntry = pickMax(Array.from(finesByComp.entries()), ([, v]) => v)

  const winnersByDate = new Map<string, StatsLBRow>()
  for (const r of rows) if (Number(r.placering) === 1) winnersByDate.set(r.tavling, r)

  const competitionWinners = yearComps.map((c) => {
    const w = winnersByDate.get(c.datum)
    return {
      datum: c.datum,
      bana: c.bana,
      major: isMajor(c.major),
      vinnare: w?.spelare ?? null,
      motPar: w?.motPar ?? null,
    }
  })

  return {
    year,
    champion: winners.find((w) => Number(w.ar) === year) ?? null,
    standings,
    competitionsPlayed: resultDates.length,
    competitionsScheduled: yearComps.length,
    majors: yearComps.filter((c) => isMajor(c.major)).length,
    uniqueWinners: new Set(Array.from(winnersByDate.values()).map((r) => r.spelare)).size,
    mostWins: pickMax(
      standings.filter((s) => s.vinster > 0),
      (s) => s.vinster * 1000 + s.poang
    ),
    mostPodiums: pickMax(
      standings.filter((s) => s.pallplatser > 0),
      (s) => s.pallplatser * 1000 + s.poang
    ),
    mostConsistent,
    bestRound: best ? toHighlight(best) : null,
    worstRound: worst ? toHighlight(worst) : null,
    biggestMargin,
    mostImproved,
    fineTotal: yearFees.reduce((s, f) => s + f.belopp, 0),
    fineKing: fineKingEntry ? { spelare: fineKingEntry[0], belopp: fineKingEntry[1] } : null,
    priciestCompetition: priciestEntry
      ? {
          datum: priciestEntry[0],
          bana: compByDate.get(priciestEntry[0])?.bana ?? null,
          summa: priciestEntry[1],
        }
      : null,
    competitionWinners,
  }
}
