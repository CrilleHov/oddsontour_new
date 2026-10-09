"use client"

import Link from "next/link"
import { Suspense, useEffect, useMemo, useState } from "react"
import type { ComponentType, ReactNode } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  Crown,
  Download,
  Flame,
  Medal,
  Rocket,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from "lucide-react"
import { formatMoney, formatShortDate } from "@/lib/dates"
import { raceName, resolveSeason, seasonYears } from "@/lib/season"
import {
  computeSeasonSummary,
  type SeasonSummary,
  type StatsCompetition,
  type StatsFee,
  type StatsLBRow,
  type StatsWinner,
} from "@/lib/season-stats"

type CompetitionRow = StatsCompetition & { ar: string | null }

function formatMotPar(v: number | null | undefined) {
  if (v === null || v === undefined) return "–"
  if (v === 0) return "E"
  return v > 0 ? `+${v}` : String(v)
}

export default function SeasonPage() {
  return (
    <Suspense fallback={<LoadingState />}>
      <SeasonSummaryPage />
    </Suspense>
  )
}

function SeasonSummaryPage() {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const searchParams = useSearchParams()

  const [lbRows, setLbRows] = useState<StatsLBRow[]>([])
  const [competitions, setCompetitions] = useState<CompetitionRow[]>([])
  const [fees, setFees] = useState<StatsFee[]>([])
  const [winners, setWinners] = useState<StatsWinner[]>([])
  const [nicknames, setNicknames] = useState<Map<string, string>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoading(true)
      setError(null)

      const [lbRes, compRes, feeRes, winRes, playerRes] = await Promise.all([
        supabase
          .from("leaderboard")
          .select("tavling:tävling, spelare, poang:poäng, placering, antal_spelare, motPar:mot_par")
          .returns<StatsLBRow[]>(),
        supabase
          .from("competitions")
          .select("datum, bana, major, plats, ar:år")
          .order("datum", { ascending: true })
          .returns<CompetitionRow[]>(),
        supabase
          .from("fees")
          .select("spelare, belopp:bötesbelopp, ar, tavling_datum")
          .returns<StatsFee[]>(),
        supabase
          .from("historiska_vinnare")
          .select("spelarnamn, ar, final")
          .order("ar", { ascending: false })
          .returns<StatsWinner[]>(),
        supabase
          .from("spelare")
          .select("spelarnamn, namn_full")
          .returns<Array<{ spelarnamn: string; namn_full: string | null }>>(),
      ])

      if (cancelled) return

      const firstError = lbRes.error ?? compRes.error ?? feeRes.error ?? winRes.error
      if (firstError) setError(firstError.message)

      setLbRows(lbRes.data ?? [])
      setCompetitions(compRes.data ?? [])
      setFees((feeRes.data ?? []).map((f) => ({ ...f, belopp: Number(f.belopp ?? 0) })))
      setWinners(winRes.data ?? [])
      setNicknames(
        new Map(
          (playerRes.data ?? [])
            .filter((p) => p.namn_full)
            .map((p) => [String(p.namn_full).trim().toLowerCase(), p.spelarnamn])
        )
      )
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [supabase])

  // År som har resultat – standard är senaste avgjorda/pågående säsong
  const years = useMemo(() => {
    const lbYears = lbRows.map((r) => Number(String(r.tavling).slice(0, 4)))
    return Array.from(new Set([...seasonYears(competitions), ...lbYears]))
      .filter((y) => Number.isFinite(y) && lbYears.includes(y))
      .sort((a, b) => b - a)
  }, [lbRows, competitions])

  const defaultYear = useMemo(() => {
    const season = resolveSeason(competitions)
    // Före säsongsstart är förra året mest intressant att sammanfatta
    if (season.phase === "kommande" && season.previousYear !== null) return season.previousYear
    return years.includes(season.year) ? season.year : years[0] ?? null
  }, [competitions, years])

  const paramYear = Number(searchParams.get("ar"))
  const selectedYear = years.includes(paramYear) ? paramYear : defaultYear

  const summary = useMemo(() => {
    if (!selectedYear) return null
    return computeSeasonSummary({ year: selectedYear, lbRows, competitions, fees, winners })
  }, [selectedYear, lbRows, competitions, fees, winners])

  const race = useMemo(() => {
    if (!selectedYear) return null
    const final = competitions
      .filter((c) => Number(c.ar ?? String(c.datum).slice(0, 4)) === selectedYear)
      .at(-1)
    return raceName(selectedYear, final ?? null, winners)
  }, [selectedYear, competitions, winners])

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-primary/10" />
        <div className="absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-secondary/70" />

        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
              <Sparkles className="h-3.5 w-3.5" />
              Säsongssammanfattning
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              {race ?? "Odds on Tour"} {selectedYear ?? ""}
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              Mästaren, rekorden, böteskungen och allt annat som hände under säsongen.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              value={selectedYear ? String(selectedYear) : undefined}
              onValueChange={(v) => router.replace(`/sasong?ar=${v}`, { scroll: false })}
              disabled={years.length === 0}
            >
              <SelectTrigger className="w-full sm:w-36">
                <SelectValue placeholder="Välj år" />
              </SelectTrigger>
              <SelectContent>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {summary && (
              <button
                type="button"
                onClick={() => downloadShareImage(summary, race)}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Download className="h-4 w-4" />
                Dela som bild
              </button>
            )}
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm">
          <div className="flex items-center gap-2 font-semibold text-foreground">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            Kunde inte hämta all data
          </div>
          <div className="mt-1 text-muted-foreground">{error}</div>
        </div>
      )}

      {loading ? (
        <LoadingState />
      ) : !summary || summary.standings.length === 0 ? (
        <Card>
          <CardContent className="p-6 text-sm text-muted-foreground">
            Inga resultat finns registrerade för det valda året.
          </CardContent>
        </Card>
      ) : (
        <SummaryContent
          summary={summary}
          race={race}
          championNick={
            summary.champion
              ? nicknames.get(summary.champion.spelarnamn.trim().toLowerCase()) ?? summary.champion.spelarnamn
              : null
          }
        />
      )}
    </div>
  )
}

function SummaryContent({
  summary,
  race,
  championNick,
}: {
  summary: SeasonSummary
  race: string | null
  championNick: string | null
}) {
  const seriesWinner = summary.standings[0]

  return (
    <>
      <section className="relative overflow-hidden rounded-3xl border border-primary/30 bg-primary/10 p-6 sm:p-8">
        <div className="absolute -right-12 -top-12 h-44 w-44 rounded-full bg-primary/10" />
        <div className="relative grid gap-6 sm:grid-cols-2 sm:items-center">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary">
              <Crown className="h-4 w-4" />
              Mästare {summary.year}
            </div>
            <div className="mt-2 text-3xl font-black tracking-tight text-foreground sm:text-4xl">
              {summary.champion?.spelarnamn ?? "Inte inlagd än"}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {summary.champion
                ? `Vann ${summary.champion.final ?? race ?? "finalen"}`
                : "Lägg in vinnaren under Historia när finalen är spelad."}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-3 text-center">
            <MiniStat label="Deltävlingar" value={String(summary.competitionsPlayed)} />
            <MiniStat label="Olika vinnare" value={String(summary.uniqueWinners)} />
            <MiniStat label="Majors" value={String(summary.majors)} />
          </div>
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <Highlight
          icon={Trophy}
          title="Vann grundserien"
          value={seriesWinner.spelare}
          sub={`${seriesWinner.poang} poäng på ${seriesWinner.tavlingar} tävlingar`}
        />
        <Highlight
          icon={Medal}
          title="Flest deltävlingsvinster"
          value={summary.mostWins?.spelare ?? "–"}
          sub={summary.mostWins ? `${summary.mostWins.vinster} segrar` : "Inga segrar registrerade"}
        />
        <Highlight
          icon={Target}
          title="Säsongens bästa runda"
          value={summary.bestRound ? `${summary.bestRound.spelare} ${formatMotPar(summary.bestRound.motPar)}` : "–"}
          sub={
            summary.bestRound
              ? `${summary.bestRound.bana ?? "Okänd bana"} · ${formatShortDate(summary.bestRound.datum)}`
              : "Ingen data mot par"
          }
        />
        <Highlight
          icon={Zap}
          title="Största segermarginal"
          value={summary.biggestMargin ? `${summary.biggestMargin.spelare} (${summary.biggestMargin.marginal} slag)` : "–"}
          sub={
            summary.biggestMargin
              ? `Före ${summary.biggestMargin.tvaa} · ${summary.biggestMargin.bana ?? formatShortDate(summary.biggestMargin.datum)}`
              : "Ingen data"
          }
        />
        <Highlight
          icon={Flame}
          title="Mest pallplatser"
          value={summary.mostPodiums?.spelare ?? "–"}
          sub={summary.mostPodiums ? `${summary.mostPodiums.pallplatser} gånger topp 3` : "–"}
        />
        <Highlight
          icon={TrendingUp}
          title="Jämnast spelare"
          value={summary.mostConsistent?.spelare ?? "–"}
          sub={
            summary.mostConsistent
              ? `Snittplacering ${summary.mostConsistent.snittPlacering.toFixed(1)}`
              : "–"
          }
        />
        <Highlight
          icon={Rocket}
          title="Mest förbättrad"
          value={summary.mostImproved?.spelare ?? "–"}
          sub={
            summary.mostImproved
              ? `Klättrade ${Math.round(summary.mostImproved.forbattring * 100)} procentenheter i fältet jämfört med året innan`
              : "Ingen jämförelse mot förra året"
          }
        />
        <Highlight
          icon={Banknote}
          title="Böteskung"
          value={summary.fineKing?.spelare ?? "–"}
          sub={
            summary.fineKing
              ? `${formatMoney(summary.fineKing.belopp)} av totalt ${formatMoney(summary.fineTotal)}`
              : "Inga böter registrerade"
          }
        />
        <Highlight
          icon={AlertTriangle}
          title="Säsongens tyngsta runda"
          value={summary.worstRound ? `${summary.worstRound.spelare} ${formatMotPar(summary.worstRound.motPar)}` : "–"}
          sub={
            summary.worstRound
              ? `${summary.worstRound.bana ?? "Okänd bana"} · ${formatShortDate(summary.worstRound.datum)}`
              : "–"
          }
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Trophy className="h-5 w-5 text-primary" />
              Slutställning grundserien
            </CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full min-w-[480px] text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs uppercase tracking-wide text-muted-foreground">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 pr-2">Spelare</th>
                  <th className="py-2 pr-2 text-right">Poäng</th>
                  <th className="py-2 pr-2 text-right">Tävl.</th>
                  <th className="py-2 pr-2 text-right">Vinster</th>
                  <th className="py-2 pr-2 text-right">Snittplac.</th>
                  <th className="py-2 text-right">Bästa</th>
                </tr>
              </thead>
              <tbody>
                {summary.standings.map((s, i) => (
                  <tr key={s.spelare} className="border-b border-border/60 last:border-0">
                    <td className="py-2 pr-2 font-bold tabular-nums text-muted-foreground">{i + 1}</td>
                    <td className="py-2 pr-2 font-semibold text-foreground">
                      {s.spelare}
                      {championNick === s.spelare && (
                        <Crown className="ml-1 inline h-3.5 w-3.5 text-primary" aria-label="Mästare" />
                      )}
                    </td>
                    <td className="py-2 pr-2 text-right font-bold tabular-nums">{s.poang}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.tavlingar}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.vinster}</td>
                    <td className="py-2 pr-2 text-right tabular-nums">{s.snittPlacering.toFixed(1)}</td>
                    <td className="py-2 text-right tabular-nums">{formatMotPar(s.bastaMotPar)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Medal className="h-5 w-5 text-primary" />
              Deltävlingarna
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2">
            {summary.competitionWinners.map((c) => (
              <div
                key={c.datum}
                className="flex items-center justify-between gap-3 rounded-lg bg-secondary/40 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-foreground">
                    {c.bana ?? "Okänd bana"}
                    {c.major && (
                      <span className="ml-2 rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">
                        Major
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">{formatShortDate(c.datum)}</div>
                </div>
                <div className="shrink-0 text-right text-sm">
                  <div className="font-semibold text-foreground">{c.vinnare ?? "Ingen individuell vinnare"}</div>
                  {c.vinnare && (
                    <div className="text-xs text-muted-foreground">{formatMotPar(c.motPar)}</div>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      <div className="flex flex-wrap gap-3">
        <Link
          href="/historia"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          Alla historiska vinnare
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          href="/leaderboard"
          className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
        >
          Hela leaderboarden
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </>
  )
}

function MiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-background/70 p-3">
      <div className="text-2xl font-black tabular-nums text-foreground">{value}</div>
      <div className="mt-0.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
    </div>
  )
}

function Highlight({
  icon: Icon,
  title,
  value,
  sub,
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  value: ReactNode
  sub: string
}) {
  return (
    <Card className="h-full">
      <CardContent className="flex h-full flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-3">
          <div className="text-sm font-medium text-muted-foreground">{title}</div>
          <div className="rounded-lg bg-primary/10 p-2 text-primary">
            <Icon className="h-4 w-4" />
          </div>
        </div>
        <div>
          <div className="text-xl font-extrabold tracking-tight text-foreground">{value}</div>
          <div className="mt-1 text-sm text-muted-foreground">{sub}</div>
        </div>
      </CardContent>
    </Card>
  )
}

function LoadingState() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="h-32 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  )
}

// ─── Delbar bild (ritas med Canvas, inga extra beroenden) ────────────────────

function downloadShareImage(summary: SeasonSummary, race: string | null) {
  const W = 1080
  const H = 1350
  const canvas = document.createElement("canvas")
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext("2d")
  if (!ctx) return

  const green = "#1d6b47"
  const dark = "#0f3d29"
  const light = "#f3f8f4"

  const bg = ctx.createLinearGradient(0, 0, W, H)
  bg.addColorStop(0, green)
  bg.addColorStop(1, dark)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = "rgba(255,255,255,0.06)"
  ctx.beginPath()
  ctx.arc(W - 120, 140, 260, 0, Math.PI * 2)
  ctx.fill()

  const font = (size: number, weight = 700) =>
    `${weight} ${size}px Inter, system-ui, -apple-system, Segoe UI, sans-serif`

  ctx.fillStyle = "rgba(255,255,255,0.75)"
  ctx.font = font(30, 700)
  ctx.fillText(`ODDS ON TOUR · SÄSONGEN ${summary.year}`, 80, 120)

  ctx.fillStyle = light
  ctx.font = font(76, 900)
  ctx.fillText(race ?? `Säsongen ${summary.year}`, 80, 210)

  ctx.fillStyle = "rgba(255,255,255,0.75)"
  ctx.font = font(32, 600)
  ctx.fillText("MÄSTARE", 80, 320)
  ctx.fillStyle = light
  ctx.font = font(96, 900)
  ctx.fillText(summary.champion?.spelarnamn ?? summary.standings[0]?.spelare ?? "–", 80, 420)

  const rows: Array<[string, string]> = [
    ["Vann grundserien", `${summary.standings[0]?.spelare ?? "–"} · ${summary.standings[0]?.poang ?? 0} p`],
    ["Flest segrar", summary.mostWins ? `${summary.mostWins.spelare} · ${summary.mostWins.vinster} st` : "–"],
    [
      "Bästa runda",
      summary.bestRound ? `${summary.bestRound.spelare} · ${formatMotPar(summary.bestRound.motPar)}` : "–",
    ],
    ["Mest pallplatser", summary.mostPodiums ? `${summary.mostPodiums.spelare} · ${summary.mostPodiums.pallplatser} st` : "–"],
    ["Mest förbättrad", summary.mostImproved?.spelare ?? "–"],
    ["Böteskung", summary.fineKing ? `${summary.fineKing.spelare} · ${formatMoney(summary.fineKing.belopp)}` : "–"],
  ]

  let y = 540
  for (const [label, value] of rows) {
    ctx.fillStyle = "rgba(255,255,255,0.10)"
    roundRect(ctx, 80, y - 58, W - 160, 96, 24)
    ctx.fill()

    ctx.fillStyle = "rgba(255,255,255,0.75)"
    ctx.font = font(28, 600)
    ctx.fillText(label, 112, y)

    ctx.fillStyle = light
    ctx.font = font(36, 800)
    const tw = ctx.measureText(value).width
    ctx.fillText(value, W - 112 - tw, y + 2)
    y += 116
  }

  ctx.fillStyle = "rgba(255,255,255,0.6)"
  ctx.font = font(26, 600)
  ctx.fillText(
    `${summary.competitionsPlayed} deltävlingar · ${summary.uniqueWinners} olika vinnare · oddsontour.se`,
    80,
    H - 70
  )

  const link = document.createElement("a")
  link.download = `oddsontour-${summary.year}.png`
  link.href = canvas.toDataURL("image/png")
  link.click()
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
