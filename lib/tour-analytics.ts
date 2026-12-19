import { compareDateStrings, isMajor, toDate, yearFromDate } from "@/lib/dates"
import { assignTitles } from "@/lib/wrapped-roast"
import {
  buildStandings,
  normalizeMissingPar,
  relativePlacement,
  type StatsCompetition,
  type StatsFee,
  type StatsLBRow,
  type StatsWinner,
} from "@/lib/season-stats"

/**
 * Analysmotor för Wrapped, Odds och Spelarkort.
 * Rena funktioner utan Supabase-anrop – all data skickas in.
 */

export type TourPlayer = {
  spelarnamn: string
  namn_full: string | null
  aktiv: number | boolean | null
}

export type FineRule = {
  spelare: string
  ar: number | null
  tavling_datum: string | null
  regel: string
  antal: number
  belopp: number
}

export type TourData = {
  lbRows: StatsLBRow[]
  competitions: StatsCompetition[]
  fees: StatsFee[]
  players: TourPlayer[]
  winners: StatsWinner[]
  /** Specificerade böter (vyn fees_regler) – finns bara för vissa tävlingar */
  fineRules?: FineRule[]
}

/** En spelad runda, berikad med tävlingsinfo och score relativt fältet. */
export type Round = {
  datum: string
  ar: number
  spelare: string
  placering: number
  antal: number
  poang: number
  motPar: number | null
  /** mot par minus fältets snitt (negativt = bättre än fältet) */
  rel: number | null
  /** 0 = vann, 1 = sist */
  relPlac: number
  bana: string | null
  major: boolean
}

export function isActive(p: TourPlayer) {
  return p.aktiv === true || Number(p.aktiv) === 1
}

/** Mappar fullständigt namn (historiska_vinnare) till smeknamn. */
export function nicknameMap(players: TourPlayer[]) {
  return new Map(
    players
      .filter((p) => p.namn_full)
      .map((p) => [String(p.namn_full).trim().toLowerCase(), p.spelarnamn])
  )
}

export function championNickname(winners: StatsWinner[], players: TourPlayer[], year: number) {
  const w = winners.find((x) => Number(x.ar) === year)
  if (!w) return null
  return nicknameMap(players).get(w.spelarnamn.trim().toLowerCase()) ?? w.spelarnamn
}

export function buildRounds(lbRows: StatsLBRow[], competitions: StatsCompetition[]): Round[] {
  const compByDate = new Map(competitions.map((c) => [String(c.datum).slice(0, 10), c]))
  const played = normalizeMissingPar(lbRows.filter((r) => Number(r.placering ?? 0) > 0))

  const fieldMean = new Map<string, { sum: number; n: number }>()
  for (const r of played) {
    if (r.motPar === null || r.motPar === undefined) continue
    const cur = fieldMean.get(r.tavling) ?? { sum: 0, n: 0 }
    cur.sum += Number(r.motPar)
    cur.n += 1
    fieldMean.set(r.tavling, cur)
  }

  return played
    .map((r) => {
      const datum = String(r.tavling).slice(0, 10)
      const comp = compByDate.get(datum)
      const fm = fieldMean.get(r.tavling)
      const motPar = r.motPar === null || r.motPar === undefined ? null : Number(r.motPar)
      return {
        datum,
        ar: yearFromDate(datum) ?? 0,
        spelare: r.spelare,
        placering: Number(r.placering),
        antal: Number(r.antal_spelare ?? 0),
        poang: Number(r.poang ?? 0),
        motPar,
        rel: motPar !== null && fm && fm.n >= 2 ? motPar - fm.sum / fm.n : null,
        relPlac: relativePlacement(r),
        bana: comp?.bana ?? null,
        major: isMajor(comp?.major ?? null),
      }
    })
    .sort((a, b) => compareDateStrings(a.datum, b.datum) || a.placering - b.placering)
}

function groupByDate(rounds: Round[]) {
  const map = new Map<string, Round[]>()
  for (const r of rounds) {
    const list = map.get(r.datum) ?? []
    list.push(r)
    map.set(r.datum, list)
  }
  return Array.from(map.entries()).sort((a, b) => compareDateStrings(a[0], b[0]))
}

/* -------------------------------------------------------------------------- */
/*                                    ELO                                     */
/* -------------------------------------------------------------------------- */

export const ELO_START = 1500
const ELO_K = 32

export type EloPoint = { datum: string; rating: number; bana: string | null; placering: number }

export type EloResult = {
  ratings: Map<string, number>
  history: Map<string, EloPoint[]>
  peak: Map<string, number>
  /** Alla tävlingsdatum i ordning (för diagram) */
  dates: string[]
}

/**
 * Multi-spelar-Elo: varje tävling ses som parvisa möten mellan alla som
 * spelade. K delas med (n-1) så att en tävling väger ungefär som en match.
 * Majors väger 25 % mer.
 */
export function computeElo(rounds: Round[]): EloResult {
  const ratings = new Map<string, number>()
  const history = new Map<string, EloPoint[]>()
  const peak = new Map<string, number>()
  const dates: string[] = []

  for (const [datum, field] of groupByDate(rounds)) {
    if (field.length < 2) continue
    dates.push(datum)
    const n = field.length
    const k = (ELO_K * (field[0].major ? 1.25 : 1)) / (n - 1)
    const before = field.map((r) => ratings.get(r.spelare) ?? ELO_START)
    const delta = new Array(n).fill(0)

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const expected = 1 / (1 + 10 ** ((before[j] - before[i]) / 400))
        const pi = field[i].placering
        const pj = field[j].placering
        const actual = pi < pj ? 1 : pi === pj ? 0.5 : 0
        delta[i] += k * (actual - expected)
        delta[j] -= k * (actual - expected)
      }
    }

    field.forEach((r, i) => {
      const next = before[i] + delta[i]
      ratings.set(r.spelare, next)
      peak.set(r.spelare, Math.max(peak.get(r.spelare) ?? ELO_START, next))
      const list = history.get(r.spelare) ?? []
      list.push({ datum, rating: next, bana: r.bana, placering: r.placering })
      history.set(r.spelare, list)
    })
  }

  return { ratings, history, peak, dates }
}

export function eloAt(history: EloPoint[] | undefined, datum: string) {
  if (!history || history.length === 0) return ELO_START
  let value = ELO_START
  for (const p of history) {
    if (compareDateStrings(p.datum, datum) <= 0) value = p.rating
    else break
  }
  return value
}

/* -------------------------------------------------------------------------- */
/*                              ODDS / MONTE CARLO                            */
/* -------------------------------------------------------------------------- */

export type PlayerModel = {
  spelare: string
  mu: number
  sd: number
  rundor: number
  /** effektivt antal rundor efter tidsviktning */
  nEff: number
}

export type OddsLine = PlayerModel & {
  winProb: number
  top3Prob: number
  lastProb: number
  expPlac: number
  odds: number
  top3Odds: number
}

export type OddsResult = {
  lines: OddsLine[]
  /** headToHead[a][b] = P(a slutar före b) */
  headToHead: Map<string, Map<string, number>>
  simulations: number
}

const HALF_LIFE_DAYS = 365
const SHRINK_MU = 3
const SHRINK_SD = 4
export const HOUSE_MARGIN = 0.93

function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Invers normalfördelning (Acklams approximation). */
function normInv(p: number) {
  const a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924]
  const b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857]
  const c = [-0.00778489400243029, -0.322396458041136, -2.40075827716184, -2.54973253934373, 4.37466414146497, 2.93816398269878]
  const d = [0.00778469570904146, 0.32246712907004, 2.445134137143, 3.75440866190742]
  const q = Math.min(Math.max(p, 1e-9), 1 - 1e-9)
  if (q < 0.02425) {
    const t = Math.sqrt(-2 * Math.log(q))
    return (((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1)
  }
  if (q > 1 - 0.02425) {
    const t = Math.sqrt(-2 * Math.log(1 - q))
    return -(((((c[0] * t + c[1]) * t + c[2]) * t + c[3]) * t + c[4]) * t + c[5]) / ((((d[0] * t + d[1]) * t + d[2]) * t + d[3]) * t + 1)
  }
  const t = q - 0.5
  const r = t * t
  return ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * t) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
}

/**
 * Bygger en scoremodell per spelare, i slag relativt fältets snitt.
 * Varje runda ger en signal: snittet av (a) mot par minus fältsnittet och
 * (b) placeringen omräknad till förväntat slag via normalfördelningen.
 * Placeringen gör modellen robust när mot par saknas eller är brusigt.
 * Signalerna tidsviktas (halveringstid ett år) och krymps mot fältsnittet.
 */
export function buildPlayerModels(
  rounds: Round[],
  playerNames: string[],
  asOf: Date = new Date()
): { models: PlayerModel[]; pooledSd: number } {
  const allRel = rounds.filter((r) => r.rel !== null).map((r) => r.rel as number)
  const pooledSd =
    allRel.length > 1
      ? Math.sqrt(allRel.reduce((s, x) => s + x * x, 0) / (allRel.length - 1))
      : 4

  const weight = (r: Round) => {
    const d = toDate(r.datum)
    const age = d ? Math.max(0, (asOf.getTime() - d.getTime()) / 86_400_000) : 0
    return 0.5 ** (age / HALF_LIFE_DAYS)
  }
  const placementScore = (r: Round) =>
    r.antal > 1 ? normInv((r.placering - 0.5) / r.antal) * pooledSd * 0.8 : 0

  const models = playerNames.map((spelare) => {
    const own = rounds.filter((r) => r.spelare === spelare)
    let wSum = 0
    let w2Sum = 0
    let muSum = 0
    for (const r of own) {
      const w = weight(r)
      const signal = r.rel !== null ? (r.rel + placementScore(r)) / 2 : placementScore(r)
      wSum += w
      w2Sum += w * w
      muSum += w * signal
    }
    const rawMu = wSum > 0 ? muSum / wSum : 0
    const nEff = w2Sum > 0 ? (wSum * wSum) / w2Sum : 0

    // Spridning från mot par-data (det är den som avgör hur ofta man överraskar)
    const relRounds = own.filter((r) => r.rel !== null)
    let rwSum = 0
    let rMean = 0
    for (const r of relRounds) {
      const w = weight(r)
      rwSum += w
      rMean += w * (r.rel as number)
    }
    rMean = rwSum > 0 ? rMean / rwSum : 0
    let rawVar = 0
    for (const r of relRounds) rawVar += weight(r) * ((r.rel as number) - rMean) ** 2
    rawVar = rwSum > 0 ? rawVar / rwSum : pooledSd ** 2
    const nVar = relRounds.length

    const mu = (nEff * rawMu) / (nEff + SHRINK_MU)
    const sd = Math.sqrt((SHRINK_SD * pooledSd ** 2 + nVar * rawVar) / (SHRINK_SD + nVar))
    return { spelare, mu, sd: Math.max(sd, 1), rundor: own.length, nEff }
  })

  return { models, pooledSd }
}

export function toOdds(p: number) {
  if (p <= 0) return 501
  return Math.min(501, Math.max(1.01, HOUSE_MARGIN / p))
}

export function formatOdds(o: number) {
  if (o >= 100) return Math.round(o).toString()
  if (o >= 10) return o.toFixed(1).replace(".", ",")
  return o.toFixed(2).replace(".", ",")
}

/**
 * Simulerar en tävling: varje spelare får score ~ N(mu, sd), avrundat till
 * hela slag. Delad placering avgörs slumpmässigt (som särspel).
 */
export function simulateTournament(
  models: PlayerModel[],
  simulations = 20000,
  seed = 20261219
): OddsResult {
  const rand = mulberry32(seed)
  const n = models.length
  const wins = new Array(n).fill(0)
  const top3 = new Array(n).fill(0)
  const last = new Array(n).fill(0)
  const placSum = new Array(n).fill(0)
  const beats = Array.from({ length: n }, () => new Array(n).fill(0))
  const scores = new Array(n).fill(0)
  const order = Array.from({ length: n }, (_, i) => i)

  const gauss = () => {
    let u = 0
    while (u === 0) u = rand()
    const v = rand()
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v)
  }

  for (let s = 0; s < simulations; s++) {
    for (let i = 0; i < n; i++) {
      // + liten slumpterm för att bryta lika score
      scores[i] = Math.round(models[i].mu + models[i].sd * gauss()) + rand() * 0.01
    }
    order.sort((a, b) => scores[a] - scores[b])
    for (let p = 0; p < n; p++) {
      const i = order[p]
      placSum[i] += p + 1
      if (p === 0) wins[i]++
      if (p < 3) top3[i]++
      if (p === n - 1) last[i]++
      for (let q = p + 1; q < n; q++) beats[i][order[q]]++
    }
  }

  const headToHead = new Map<string, Map<string, number>>()
  models.forEach((a, i) => {
    const row = new Map<string, number>()
    models.forEach((b, j) => {
      if (i !== j) row.set(b.spelare, beats[i][j] / simulations)
    })
    headToHead.set(a.spelare, row)
  })

  const lines = models
    .map((m, i) => {
      const winProb = wins[i] / simulations
      const top3Prob = top3[i] / simulations
      return {
        ...m,
        winProb,
        top3Prob,
        lastProb: last[i] / simulations,
        expPlac: placSum[i] / simulations,
        odds: toOdds(winProb),
        top3Odds: toOdds(top3Prob),
      }
    })
    .sort((a, b) => b.winProb - a.winProb)

  return { lines, headToHead, simulations }
}

/* -------------------------------------------------------------------------- */
/*                                SPELARKORT                                  */
/* -------------------------------------------------------------------------- */

export type CardAttributes = {
  FRM: number
  STB: number
  VIN: number
  MAJ: number
  ERF: number
  DIS: number
}

export const ATTRIBUTE_LABELS: Record<keyof CardAttributes, string> = {
  FRM: "Form",
  STB: "Stabilitet",
  VIN: "Vinnarskalle",
  MAJ: "Major",
  ERF: "Erfarenhet",
  DIS: "Disciplin",
}

export type CardTier = "mastare" | "guld" | "silver" | "brons" | "ikon"

export type PlayerCard = {
  spelare: string
  namnFull: string | null
  aktiv: boolean
  ovr: number
  elo: number
  eloRank: number
  tier: CardTier
  position: string
  attributes: CardAttributes
  stats: {
    rundor: number
    vinster: number
    pallplatser: number
    snittPlac: number
    bastaMotPar: number | null
    boter: number
    titlar: number
    forstaAr: number | null
    senasteAr: number | null
  }
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

/** Skalar ett värde linjärt mellan min och max i gruppen till 40–99. */
function scaleGroup(values: Map<string, number>, higherIsBetter = true) {
  const arr = Array.from(values.values())
  const lo = Math.min(...arr)
  const hi = Math.max(...arr)
  const out = new Map<string, number>()
  for (const [k, v] of values) {
    const t = hi === lo ? 0.5 : (v - lo) / (hi - lo)
    out.set(k, Math.round(40 + 59 * (higherIsBetter ? t : 1 - t)))
  }
  return out
}

function positionFor(a: CardAttributes, stats: PlayerCard["stats"]): string {
  const entries = Object.entries(a) as Array<[keyof CardAttributes, number]>
  const [best] = entries.sort((x, y) => y[1] - x[1])[0]
  if (stats.titlar >= 2) return "LEG"
  switch (best) {
    case "FRM":
      return "FRM"
    case "STB":
      return "STB"
    case "VIN":
      return "VIN"
    case "MAJ":
      return "MAJ"
    case "ERF":
      return "VET"
    default:
      return "GEN"
  }
}

export const POSITION_LABELS: Record<string, string> = {
  LEG: "Legendar",
  FRM: "Formspelare",
  STB: "Maskinen",
  VIN: "Avslutare",
  MAJ: "Storspelare",
  VET: "Veteran",
  GEN: "Gentleman",
}

export function buildPlayerCards(data: TourData, asOf: Date = new Date()): PlayerCard[] {
  const rounds = buildRounds(data.lbRows, data.competitions)
  const elo = computeElo(rounds)
  const names = Array.from(new Set(rounds.map((r) => r.spelare)))
  const playerInfo = new Map(data.players.map((p) => [p.spelarnamn, p]))
  const nick = nicknameMap(data.players)
  const latestYear = Math.max(...rounds.map((r) => r.ar))

  const titles = new Map<string, number>()
  for (const w of data.winners) {
    const n = nick.get(w.spelarnamn.trim().toLowerCase()) ?? w.spelarnamn
    titles.set(n, (titles.get(n) ?? 0) + 1)
  }

  const fines = new Map<string, number>()
  const fineYears = new Set<number>()
  for (const f of data.fees) {
    if (f.belopp > 0) {
      fines.set(f.spelare, (fines.get(f.spelare) ?? 0) + f.belopp)
      if (f.ar) fineYears.add(Number(f.ar))
    }
  }

  const { models } = buildPlayerModels(rounds, names, asOf)
  const modelBy = new Map(models.map((m) => [m.spelare, m]))

  const form = new Map<string, number>()
  const stab = new Map<string, number>()
  const vin = new Map<string, number>()
  const maj = new Map<string, number>()
  const erf = new Map<string, number>()
  const dis = new Map<string, number>()

  for (const name of names) {
    const own = rounds.filter((r) => r.spelare === name)
    const recent = own.slice(-6)
    form.set(name, 1 - recent.reduce((s, r) => s + r.relPlac, 0) / Math.max(1, recent.length))
    stab.set(name, modelBy.get(name)?.sd ?? 5)
    const winRate = own.filter((r) => r.placering === 1).length / own.length
    const podRate = own.filter((r) => r.placering <= 3).length / own.length
    vin.set(name, winRate * 2 + podRate + (titles.get(name) ?? 0) * 0.15)
    const majors = own.filter((r) => r.major)
    // Krymp mot 0,5 när få majors spelats
    const majScore =
      (majors.reduce((s, r) => s + (1 - r.relPlac), 0) + 0.5 * 2) / (majors.length + 2)
    maj.set(name, majScore)
    erf.set(name, Math.sqrt(own.length))
    // Böter per tävling under år med bötesregistrering
    const roundsInFineYears = own.filter((r) => fineYears.has(r.ar)).length
    dis.set(name, roundsInFineYears > 0 ? (fines.get(name) ?? 0) / roundsInFineYears : 0)
  }

  const sForm = scaleGroup(form)
  const sStab = scaleGroup(stab, false)
  const sVin = scaleGroup(vin)
  const sMaj = scaleGroup(maj)
  const sErf = scaleGroup(erf)
  const sDis = scaleGroup(dis, false)

  const ranked = names
    .map((n) => ({ n, r: elo.ratings.get(n) ?? ELO_START }))
    .sort((a, b) => b.r - a.r)
  const eloRank = new Map(ranked.map((x, i) => [x.n, i + 1]))
  const champion = championNickname(data.winners, data.players, latestYear)

  return names
    .map((name) => {
      const own = rounds.filter((r) => r.spelare === name)
      const rating = elo.ratings.get(name) ?? ELO_START
      const attributes: CardAttributes = {
        FRM: sForm.get(name) ?? 50,
        STB: sStab.get(name) ?? 50,
        VIN: sVin.get(name) ?? 50,
        MAJ: sMaj.get(name) ?? 50,
        ERF: sErf.get(name) ?? 50,
        DIS: sDis.get(name) ?? 50,
      }
      const attrAvg =
        (attributes.FRM * 1.5 + attributes.STB + attributes.VIN * 1.5 + attributes.MAJ + attributes.ERF * 0.5 + attributes.DIS * 0.5) / 6
      const eloPart = clamp(62 + (rating - ELO_START) / 6, 45, 99)
      const ovr = Math.round(clamp(0.6 * eloPart + 0.4 * attrAvg, 45, 99))
      const info = playerInfo.get(name)
      const aktiv = info ? isActive(info) : false
      const motPars = own.map((r) => r.motPar).filter((v): v is number => v !== null)
      const years = own.map((r) => r.ar)
      const stats = {
        rundor: own.length,
        vinster: own.filter((r) => r.placering === 1).length,
        pallplatser: own.filter((r) => r.placering <= 3).length,
        snittPlac: own.reduce((s, r) => s + r.placering, 0) / own.length,
        bastaMotPar: motPars.length ? Math.min(...motPars) : null,
        boter: fines.get(name) ?? 0,
        titlar: titles.get(name) ?? 0,
        forstaAr: years.length ? Math.min(...years) : null,
        senasteAr: years.length ? Math.max(...years) : null,
      }
      let tier: CardTier = ovr >= 78 ? "guld" : ovr >= 68 ? "silver" : "brons"
      if (!aktiv) tier = "ikon"
      if (aktiv && champion === name) tier = "mastare"
      return {
        spelare: name,
        namnFull: info?.namn_full ?? null,
        aktiv,
        ovr,
        elo: rating,
        eloRank: eloRank.get(name) ?? 0,
        tier,
        position: positionFor({ ...attributes }, stats),
        attributes,
        stats,
      }
    })
    .sort((a, b) => Number(b.aktiv) - Number(a.aktiv) || b.ovr - a.ovr)
}

/* -------------------------------------------------------------------------- */
/*                                  WRAPPED                                   */
/* -------------------------------------------------------------------------- */

export type RoundRef = { datum: string; bana: string | null; motPar: number; placering: number }

export type WrappedStats = {
  year: number
  spelare: string
  tavlingar: number
  tavlingarTotalt: number
  vinster: number
  pallplatser: number
  poang: number
  seriePlacering: number
  serieAntal: number
  snittPlac: number
  bastaRunda: RoundRef | null
  samstaRunda: RoundRef | null
  bastaPlac: number | null
  nemesis: { spelare: string; vunnit: number; forlorat: number } | null
  favoritoffer: { spelare: string; vunnit: number; forlorat: number } | null
  slagAndel: number
  bastaBana: { bana: string; snittPlac: number; rundor: number } | null
  pallsvit: number
  boter: number
  boterRank: number | null
  boterAntal: number
  eloStart: number
  eloSlut: number
  eloRankSlut: number
  forraAret: { seriePlacering: number; snittPlac: number } | null
  mastare: boolean
  titel: { namn: string; beskrivning: string }
  placeringar: Array<{ datum: string; placering: number; antal: number; bana: string | null }>
  extra: WrappedExtra
}

export type RelRound = {
  datum: string
  bana: string | null
  motPar: number
  rel: number
  placering: number
  antal: number
}

/** Extra statistik som driver de personliga (och elaka) texterna. */
export type WrappedExtra = {
  sistaPlatser: number
  andraPlatser: number
  fjardePlatser: number
  treaPlatser: number
  samstaRel: RelRound | null
  bastaRel: RelRound | null
  majorSnitt: number | null
  ovrigaSnitt: number | null
  majorAntal: number
  forstaHalvan: number | null
  andraHalvan: number | null
  placSpridning: number
  streck: number
  streckMax: { antal: number; datum: string | null } | null
  specialBoter: Array<{ regel: string; antal: number; belopp: number }>
  dyrasteTavling: { datum: string; belopp: number } | null
  torka: { tavlingarSedanSeger: number; senasteSeger: string | null; karriarSegrar: number; karriarTavlingar: number }
  karriarNemesis: { spelare: string; vunnit: number; forlorat: number } | null
  samstaBana: { bana: string; snittPlac: number; rundor: number } | null
  slagenAvJumbon: { spelare: string; ganger: number } | null
  poangForraAret: number | null
  fullFalt: number
}

export type TourWrapped = {
  year: number
  tavlingar: number
  unikaVinnare: number
  mastare: string | null
  serieledare: string | null
  totalaBoter: number
  bastaRunda: (RoundRef & { spelare: string }) | null
  flestSegrar: { spelare: string; vinster: number } | null
  storstaKlattrare: { spelare: string; elo: number } | null
  majors: number
  spelare: number
}

export function computeWrapped(data: TourData, year: number): {
  players: WrappedStats[]
  tour: TourWrapped
} {
  const rounds = buildRounds(data.lbRows, data.competitions)
  const elo = computeElo(rounds)
  const yearRounds = rounds.filter((r) => r.ar === year)
  const yearDates = Array.from(new Set(yearRounds.map((r) => r.datum))).sort(compareDateStrings)
  const firstDate = yearDates[0]
  const lastDate = yearDates.at(-1)

  const lbYear = data.lbRows.filter(
    (r) => yearFromDate(r.tavling) === year && Number(r.placering ?? 0) > 0
  )
  const standings = buildStandings(lbYear)
  const prevStandings = buildStandings(
    data.lbRows.filter((r) => yearFromDate(r.tavling) === year - 1 && Number(r.placering ?? 0) > 0)
  )
  const champion = championNickname(data.winners, data.players, year)

  const yearFees = data.fees.filter((f) => Number(f.ar) === year && f.belopp > 0)
  const feeBy = new Map<string, { sum: number; n: number }>()
  for (const f of yearFees) {
    const cur = feeBy.get(f.spelare) ?? { sum: 0, n: 0 }
    cur.sum += f.belopp
    cur.n += 1
    feeBy.set(f.spelare, cur)
  }
  const feeRank = new Map(
    Array.from(feeBy.entries())
      .sort((a, b) => b[1].sum - a[1].sum)
      .map(([k], i) => [k, i + 1])
  )

  const byDate = new Map(groupByDate(yearRounds))
  const eloEnd = new Map(
    standings.map((s) => [s.spelare, lastDate ? eloAt(elo.history.get(s.spelare), lastDate) : ELO_START])
  )
  const eloEndRank = new Map(
    Array.from(eloEnd.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([k], i) => [k, i + 1])
  )

  // Karriär och bötesdetaljer till de personliga texterna
  const careerRounds = rounds.filter((r) => r.ar <= year)
  const careerByDate = new Map(groupByDate(careerRounds))
  const rules = (data.fineRules ?? []).filter((f) => Number(f.ar) === year)
  const seriesLast = standings.at(-1)?.spelare ?? null
  const activeThisYear = new Set(standings.map((x) => x.spelare))
  const isStreck = (regel: string) => /streck|0 poäng/i.test(regel)
  const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

  function buildExtra(spelare: string, own: Round[]): WrappedExtra {
    const toRel = (r: Round): RelRound => ({
      datum: r.datum,
      bana: r.bana,
      motPar: r.motPar as number,
      rel: r.rel as number,
      placering: r.placering,
      antal: r.antal,
    })
    const relRounds = own.filter((r) => r.rel !== null && r.motPar !== null)
    const worstRel = relRounds.reduce<Round | null>((b, r) => (!b || (r.rel as number) > (b.rel as number) ? r : b), null)
    const bestRel = relRounds.reduce<Round | null>((b, r) => (!b || (r.rel as number) < (b.rel as number) ? r : b), null)

    const majors = own.filter((r) => r.major)
    const others = own.filter((r) => !r.major)
    const half = Math.floor(own.length / 2)
    const rel = own.map((r) => r.relPlac)
    const m = avg(rel) ?? 0
    const sd = rel.length > 1 ? Math.sqrt(rel.reduce((a, x) => a + (x - m) ** 2, 0) / (rel.length - 1)) : 0

    const myRules = rules.filter((f) => f.spelare === spelare)
    const streckRows = myRules.filter((f) => isStreck(f.regel))
    const streck = streckRows.reduce((a, f) => a + Number(f.antal ?? 0), 0)
    const streckMaxRow = streckRows.reduce<FineRule | null>((b, f) => (!b || f.antal > b.antal ? f : b), null)
    const special = new Map<string, { antal: number; belopp: number }>()
    for (const f of myRules.filter((f) => !isStreck(f.regel))) {
      const cur = special.get(f.regel) ?? { antal: 0, belopp: 0 }
      cur.antal += Number(f.antal ?? 0)
      cur.belopp += Number(f.belopp ?? 0)
      special.set(f.regel, cur)
    }
    const feeByComp = new Map<string, number>()
    for (const f of yearFees.filter((f) => f.spelare === spelare && f.tavling_datum)) {
      feeByComp.set(f.tavling_datum as string, (feeByComp.get(f.tavling_datum as string) ?? 0) + f.belopp)
    }
    const dyrast = Array.from(feeByComp.entries()).sort((a, b) => b[1] - a[1])[0]

    // Segertorka över hela karriären fram till årets slut
    const career = careerRounds.filter((r) => r.spelare === spelare)
    let sinceWin = 0
    let lastWin: string | null = null
    for (const r of career) {
      if (r.placering === 1) {
        sinceWin = 0
        lastWin = r.datum
      } else sinceWin++
    }

    // Karriärens nemesis (minst 5 möten)
    const h2h = new Map<string, { w: number; l: number }>()
    for (const r of career) {
      for (const o of careerByDate.get(r.datum) ?? []) {
        if (o.spelare === spelare) continue
        const cur = h2h.get(o.spelare) ?? { w: 0, l: 0 }
        if (r.placering < o.placering) cur.w++
        else if (r.placering > o.placering) cur.l++
        h2h.set(o.spelare, cur)
      }
    }
    const nem = Array.from(h2h.entries())
      .filter(([name, v]) => activeThisYear.has(name) && v.w + v.l >= 5 && v.l > v.w)
      .sort((a, b) => b[1].l / (b[1].w + b[1].l) - a[1].l / (a[1].w + a[1].l))[0]

    // Sämsta bana i år
    const courses = new Map<string, { sum: number; n: number }>()
    for (const r of own) {
      if (!r.bana) continue
      const cur = courses.get(r.bana) ?? { sum: 0, n: 0 }
      cur.sum += r.placering
      cur.n++
      courses.set(r.bana, cur)
    }
    const courseList = Array.from(courses.entries()).map(([bana, v]) => ({ bana, snittPlac: v.sum / v.n, rundor: v.n }))
    const worstCourse = courseList.length >= 2 ? [...courseList].sort((a, b) => b.snittPlac - a.snittPlac)[0] : null

    // Hur ofta slutade man bakom seriens jumbo?
    let behindLast = 0
    if (seriesLast && seriesLast !== spelare) {
      for (const r of own) {
        const o = (byDate.get(r.datum) ?? []).find((x) => x.spelare === seriesLast)
        if (o && o.placering < r.placering) behindLast++
      }
    }

    return {
      sistaPlatser: own.filter((r) => r.placering === r.antal && r.antal > 1).length,
      andraPlatser: own.filter((r) => r.placering === 2).length,
      fjardePlatser: own.filter((r) => r.placering === 4).length,
      treaPlatser: own.filter((r) => r.placering === 3).length,
      samstaRel: worstRel ? toRel(worstRel) : null,
      bastaRel: bestRel ? toRel(bestRel) : null,
      majorSnitt: avg(majors.map((r) => r.relPlac)),
      ovrigaSnitt: avg(others.map((r) => r.relPlac)),
      majorAntal: majors.length,
      forstaHalvan: own.length >= 4 ? avg(own.slice(0, half).map((r) => r.relPlac)) : null,
      andraHalvan: own.length >= 4 ? avg(own.slice(half).map((r) => r.relPlac)) : null,
      placSpridning: sd,
      streck,
      streckMax: streckMaxRow ? { antal: streckMaxRow.antal, datum: streckMaxRow.tavling_datum } : null,
      specialBoter: Array.from(special.entries()).map(([regel, v]) => ({ regel, ...v })),
      dyrasteTavling: dyrast ? { datum: dyrast[0], belopp: dyrast[1] } : null,
      torka: {
        tavlingarSedanSeger: sinceWin,
        senasteSeger: lastWin,
        karriarSegrar: career.filter((r) => r.placering === 1).length,
        karriarTavlingar: career.length,
      },
      karriarNemesis: nem ? { spelare: nem[0], vunnit: nem[1].w, forlorat: nem[1].l } : null,
      samstaBana: worstCourse,
      slagenAvJumbon: seriesLast && behindLast > 0 ? { spelare: seriesLast, ganger: behindLast } : null,
      poangForraAret: prevStandings.find((x) => x.spelare === spelare)?.poang ?? null,
      fullFalt: standings.length,
    }
  }

  const base = standings.map((st, idx) => {
    const own = yearRounds.filter((r) => r.spelare === st.spelare)
    const withPar = own.filter((r) => r.motPar !== null)
    const best = withPar.reduce<Round | null>(
      (b, r) => (!b || (r.motPar as number) < (b.motPar as number) ? r : b),
      null
    )
    const worst = withPar.reduce<Round | null>(
      (b, r) => (!b || (r.motPar as number) > (b.motPar as number) ? r : b),
      null
    )

    // Head-to-head inom året
    const h2h = new Map<string, { w: number; l: number }>()
    let beaten = 0
    let faced = 0
    for (const r of own) {
      for (const o of byDate.get(r.datum) ?? []) {
        if (o.spelare === r.spelare) continue
        const cur = h2h.get(o.spelare) ?? { w: 0, l: 0 }
        if (r.placering < o.placering) {
          cur.w++
          beaten++
        } else if (r.placering > o.placering) cur.l++
        faced++
        h2h.set(o.spelare, cur)
      }
    }
    const h2hList = Array.from(h2h.entries()).filter(([, v]) => v.w + v.l >= 2)
    const nem = h2hList
      .filter(([, v]) => v.l > v.w)
      .sort((a, b) => b[1].l - b[1].w - (a[1].l - a[1].w) || b[1].l - a[1].l)[0]
    const fav = h2hList
      .filter(([, v]) => v.w > v.l)
      .sort((a, b) => b[1].w - b[1].l - (a[1].w - a[1].l) || b[1].w - a[1].w)[0]

    // Bästa bana
    const courses = new Map<string, { sum: number; n: number }>()
    for (const r of own) {
      if (!r.bana) continue
      const cur = courses.get(r.bana) ?? { sum: 0, n: 0 }
      cur.sum += r.placering
      cur.n++
      courses.set(r.bana, cur)
    }
    const bestCourse = Array.from(courses.entries())
      .map(([bana, v]) => ({ bana, snittPlac: v.sum / v.n, rundor: v.n }))
      .sort((a, b) => a.snittPlac - b.snittPlac || b.rundor - a.rundor)[0]

    // Längsta svit av pallplatser
    let streak = 0
    let bestStreak = 0
    for (const r of own) {
      streak = r.placering <= 3 ? streak + 1 : 0
      bestStreak = Math.max(bestStreak, streak)
    }

    const prevIdx = prevStandings.findIndex((p) => p.spelare === st.spelare)
    const fee = feeBy.get(st.spelare)
    const toRef = (r: Round | null): RoundRef | null =>
      r ? { datum: r.datum, bana: r.bana, motPar: r.motPar as number, placering: r.placering } : null

    return {
      year,
      spelare: st.spelare,
      tavlingar: own.length,
      tavlingarTotalt: yearDates.length,
      vinster: st.vinster,
      pallplatser: st.pallplatser,
      poang: st.poang,
      seriePlacering: idx + 1,
      serieAntal: standings.length,
      snittPlac: st.snittPlacering,
      bastaRunda: toRef(best),
      samstaRunda: toRef(worst),
      bastaPlac: own.length ? Math.min(...own.map((r) => r.placering)) : null,
      nemesis: nem ? { spelare: nem[0], vunnit: nem[1].w, forlorat: nem[1].l } : null,
      favoritoffer: fav ? { spelare: fav[0], vunnit: fav[1].w, forlorat: fav[1].l } : null,
      slagAndel: faced > 0 ? beaten / faced : 0,
      bastaBana: bestCourse ?? null,
      pallsvit: bestStreak,
      boter: fee?.sum ?? 0,
      boterRank: feeRank.get(st.spelare) ?? null,
      boterAntal: fee?.n ?? 0,
      eloStart: firstDate ? eloBefore(elo.history.get(st.spelare), firstDate) : ELO_START,
      eloSlut: eloEnd.get(st.spelare) ?? ELO_START,
      eloRankSlut: eloEndRank.get(st.spelare) ?? 0,
      forraAret:
        prevIdx >= 0
          ? { seriePlacering: prevIdx + 1, snittPlac: prevStandings[prevIdx].snittPlacering }
          : null,
      mastare: champion === st.spelare,
      placeringar: own.map((r) => ({ datum: r.datum, placering: r.placering, antal: r.antal, bana: r.bana })),
      extra: buildExtra(st.spelare, own),
    }
  })

  const titles = assignTitles(base)
  const players: WrappedStats[] = base.map((s) => ({ ...s, titel: titles.get(s.spelare)! }))

  const bestOverall = yearRounds
    .filter((r) => r.motPar !== null)
    .reduce<Round | null>((b, r) => (!b || (r.motPar as number) < (b.motPar as number) ? r : b), null)
  const mostWins = [...base].sort((a, b) => b.vinster - a.vinster || b.poang - a.poang)[0]
  const climber = [...base].sort((a, b) => b.eloSlut - b.eloStart - (a.eloSlut - a.eloStart))[0]

  const tour: TourWrapped = {
    year,
    tavlingar: yearDates.length,
    unikaVinnare: new Set(yearRounds.filter((r) => r.placering === 1).map((r) => r.spelare)).size,
    mastare: champion,
    serieledare: standings[0]?.spelare ?? null,
    totalaBoter: yearFees.reduce((s, f) => s + f.belopp, 0),
    bastaRunda: bestOverall
      ? {
          spelare: bestOverall.spelare,
          datum: bestOverall.datum,
          bana: bestOverall.bana,
          motPar: bestOverall.motPar as number,
          placering: bestOverall.placering,
        }
      : null,
    flestSegrar: mostWins && mostWins.vinster > 0 ? { spelare: mostWins.spelare, vinster: mostWins.vinster } : null,
    storstaKlattrare: climber ? { spelare: climber.spelare, elo: climber.eloSlut - climber.eloStart } : null,
    majors: new Set(yearRounds.filter((r) => r.major).map((r) => r.datum)).size,
    spelare: standings.length,
  }

  return { players, tour }
}

function eloBefore(history: EloPoint[] | undefined, datum: string) {
  if (!history) return ELO_START
  let value = ELO_START
  for (const p of history) {
    if (compareDateStrings(p.datum, datum) < 0) value = p.rating
    else break
  }
  return value
}

export function wrappedYears(lbRows: StatsLBRow[]) {
  return Array.from(
    new Set(
      lbRows
        .filter((r) => Number(r.placering ?? 0) > 0)
        .map((r) => yearFromDate(r.tavling))
        .filter((y): y is number => y !== null)
    )
  ).sort((a, b) => b - a)
}

export function formatMotPar(v: number | null | undefined) {
  if (v === null || v === undefined) return "–"
  const r = Math.round(v)
  if (r === 0) return "E"
  return r > 0 ? `+${r}` : String(r)
}
