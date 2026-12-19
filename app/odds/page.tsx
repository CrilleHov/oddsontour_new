"use client"

import { useEffect, useMemo, useState } from "react"
import Link from "next/link"
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts"
import { ArrowDownRight, ArrowUpRight, Dices, Info, Minus, Swords, TrendingUp } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { formatLongDate, formatShortDate, isMajor, startOfDay, toDate } from "@/lib/dates"
import {
  buildPlayerModels,
  buildRounds,
  computeElo,
  ELO_START,
  eloAt,
  formatOdds,
  HOUSE_MARGIN,
  isActive,
  simulateTournament,
  toOdds,
} from "@/lib/tour-analytics"
import { useTourData } from "@/lib/use-tour-data"
import { cn } from "@/lib/utils"

const LINE_COLORS = [
  "#1d6b47",
  "#d4a017",
  "#2b7bb9",
  "#c0392b",
  "#8e44ad",
  "#16a085",
  "#e67e22",
  "#7f8c8d",
  "#e84393",
  "#34495e",
]

const pct = (p: number) => `${(p * 100).toFixed(p < 0.1 ? 1 : 0).replace(".", ",")} %`

export default function OddsPage() {
  const { data, loading, error } = useTourData()

  const rounds = useMemo(() => buildRounds(data.lbRows, data.competitions), [data])
  const elo = useMemo(() => computeElo(rounds), [rounds])
  const activePlayers = useMemo(
    () => data.players.filter(isActive).map((p) => p.spelarnamn).sort((a, b) => a.localeCompare(b, "sv")),
    [data.players]
  )

  const [field, setField] = useState<string[]>([])
  useEffect(() => {
    setField(activePlayers)
  }, [activePlayers])

  const nextComp = useMemo(() => {
    const today = startOfDay()
    return (
      data.competitions.find((c) => {
        const d = toDate(c.datum)
        return d !== null && d >= today
      }) ?? null
    )
  }, [data.competitions])

  const odds = useMemo(() => {
    const players = field.filter((p) => rounds.some((r) => r.spelare === p))
    if (players.length < 2) return null
    const { models } = buildPlayerModels(rounds, players)
    return simulateTournament(models, 20000)
  }, [rounds, field])

  const favourite = odds?.lines[0]

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-primary/10" />
        <div className="absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-accent/30" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
              <Dices className="h-3.5 w-3.5" />
              Odds &amp; ranking
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Odds on Tour Sportsbook
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {nextComp ? (
                <>
                  Odds inför <strong className="text-foreground">{nextComp.bana ?? "nästa tävling"}</strong>{" "}
                  {formatLongDate(nextComp.datum)}
                  {isMajor(nextComp.major) ? " (major)" : ""}.
                </>
              ) : (
                <>Odds inför säsongspremiären – inget nytt schema är inlagt ännu.</>
              )}{" "}
              Räknat fram genom att simulera tävlingen 20 000 gånger utifrån varje spelares historik.
            </p>
          </div>
          {favourite && (
            <div className="rounded-2xl bg-primary px-5 py-4 text-primary-foreground shadow-sm">
              <div className="text-xs font-bold uppercase tracking-wide opacity-80">Favorit</div>
              <div className="text-2xl font-extrabold">{favourite.spelare}</div>
              <div className="text-sm opacity-90">
                Odds {formatOdds(favourite.odds)} · {pct(favourite.winProb)} vinstchans
              </div>
            </div>
          )}
        </div>
      </section>

      {error && <p className="text-sm text-destructive">Kunde inte hämta data: {error}</p>}

      {/* Startfält */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Vilka spelar?</CardTitle>
          <CardDescription>Tryck på en spelare för att ta bort eller lägga till – oddsen räknas om direkt.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          {loading
            ? Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="h-8 w-20 animate-pulse rounded-full bg-muted" />
              ))
            : activePlayers.map((p) => {
                const on = field.includes(p)
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() =>
                      setField((f) => (on ? f.filter((x) => x !== p) : [...f, p]))
                    }
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm font-semibold transition-colors",
                      on
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background text-muted-foreground line-through"
                    )}
                  >
                    {p}
                  </button>
                )
              })}
        </CardContent>
      </Card>

      {/* Oddstavla */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <TrendingUp className="h-5 w-5 text-primary" />
            Vinnarodds
          </CardTitle>
          <CardDescription>
            Vinnare, topp 3 och jumbo. Odds = {HOUSE_MARGIN.toString().replace(".", ",")} / sannolikhet (huset tar sin del).
          </CardDescription>
        </CardHeader>
        <CardContent className="px-3 sm:px-6">
          {!odds ? (
            <p className="text-sm text-muted-foreground">
              {loading ? "Räknar odds…" : "Välj minst två spelare."}
            </p>
          ) : (
            <div className="flex flex-col gap-2">
              <div className="grid grid-cols-[1fr_3.4rem_3.4rem_3.4rem] gap-2 px-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground sm:grid-cols-[1fr_6rem_6rem_6rem]">
                <span>Spelare</span>
                <span className="text-center">Vinnare</span>
                <span className="text-center">Topp 3</span>
                <span className="text-center">Jumbo</span>
              </div>
              {odds.lines.map((l, i) => (
                <div
                  key={l.spelare}
                  className="animate-in fade-in slide-in-from-bottom-2 fill-mode-both grid grid-cols-[1fr_3.4rem_3.4rem_3.4rem] items-center gap-2 rounded-2xl border border-border bg-background px-2 py-2.5 sm:grid-cols-[1fr_6rem_6rem_6rem] sm:px-3"
                  style={{ animationDelay: `${i * 40}ms` }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="w-4 text-xs font-bold text-muted-foreground">{i + 1}</span>
                      <span className="truncate font-bold text-foreground">{l.spelare}</span>
                    </div>
                    <div className="ml-6 mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${Math.min(100, (l.winProb / (odds.lines[0].winProb || 1)) * 100)}%` }}
                      />
                    </div>
                    <div className="ml-6 mt-1 text-[11px] text-muted-foreground">
                      {pct(l.winProb)}
                      <span className="hidden sm:inline"> · snittplac. {l.expPlac.toFixed(1).replace(".", ",")}</span>
                    </div>
                  </div>
                  <OddsPill value={l.odds} highlight={i === 0} />
                  <OddsPill value={l.top3Odds} />
                  <OddsPill value={toOdds(l.lastProb)} muted />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Matchodds */}
      {odds && odds.lines.length >= 2 && <MatchupCard odds={odds} />}

      {/* Elo-ranking */}
      <EloSection elo={elo} activePlayers={activePlayers} loading={loading} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <Info className="h-5 w-5 text-primary" />
            Hur funkar det?
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Accordion type="single" collapsible>
            <AccordionItem value="elo">
              <AccordionTrigger>Elo-rankingen</AccordionTrigger>
              <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                <p>
                  Alla börjar på {ELO_START}. Varje tävling räknas som en serie matcher mellan alla som
                  spelade: slutar du före någon har du vunnit mötet. Slår du en högt rankad spelare får du
                  mycket poäng, slår du en lågt rankad får du lite.
                </p>
                <p>
                  K-faktorn är 32 och delas med antalet motståndare, så en tävling väger ungefär som en
                  match. Majors väger 25 % mer.
                </p>
              </AccordionContent>
            </AccordionItem>
            <AccordionItem value="odds">
              <AccordionTrigger>Oddsen</AccordionTrigger>
              <AccordionContent className="space-y-2 text-sm text-muted-foreground">
                <p>
                  För varje spelare skattas en scorefördelning i slag jämfört med fältets snitt. Varje
                  runda ger en signal som väger ihop mot par jämfört med fältet och placeringen. Nyare
                  rundor väger tyngre (halveringstid ett år) och spelare med få rundor dras mot snittet.
                </p>
                <p>
                  Sedan simuleras tävlingen 20 000 gånger. Varje spelare drar en score ur sin fördelning,
                  avrundat till hela slag, och delad placering avgörs med särspel. Andelen vinster blir
                  sannolikheten, och oddset är {HOUSE_MARGIN.toString().replace(".", ",")} delat med
                  sannolikheten.
                </p>
                <p>
                  Spelare med stor spridning vinner oftare än snittet antyder – och hamnar oftare sist.
                  Allt är på skoj, inga riktiga pengar.
                </p>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
          <p className="mt-4 text-sm text-muted-foreground">
            Vill du se hur betygen blir kort?{" "}
            <Link href="/kort" className="font-semibold text-primary hover:underline">
              Kolla spelarkorten
            </Link>
            .
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

function OddsPill({ value, highlight, muted }: { value: number; highlight?: boolean; muted?: boolean }) {
  return (
    <div
      className={cn(
        "rounded-xl py-2 text-center text-[13px] font-extrabold tabular-nums sm:text-base",
        highlight
          ? "bg-accent text-accent-foreground"
          : muted
            ? "bg-muted text-muted-foreground"
            : "bg-secondary text-secondary-foreground"
      )}
    >
      {formatOdds(value)}
    </div>
  )
}

function MatchupCard({ odds }: { odds: NonNullable<ReturnType<typeof simulateTournament>> }) {
  const names = odds.lines.map((l) => l.spelare)
  const [a, setA] = useState(names[0])
  const [b, setB] = useState(names[1])

  const left = names.includes(a) ? a : names[0]
  const right = names.includes(b) && b !== left ? b : names.find((n) => n !== left)!
  const pA = odds.headToHead.get(left)?.get(right) ?? 0.5
  const pB = 1 - pA

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Swords className="h-5 w-5 text-primary" />
          Matchodds
        </CardTitle>
        <CardDescription>Vem slutar före vem? Välj två spelare.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <PlayerSelect value={left} options={names.filter((n) => n !== right)} onChange={setA} />
          <span className="text-sm font-bold text-muted-foreground">vs</span>
          <PlayerSelect value={right} options={names.filter((n) => n !== left)} onChange={setB} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl bg-secondary p-4 text-center">
            <div className="text-3xl font-black tabular-nums text-foreground">{formatOdds(toOdds(pA))}</div>
            <div className="text-sm text-muted-foreground">{pct(pA)}</div>
          </div>
          <div className="rounded-2xl bg-secondary p-4 text-center">
            <div className="text-3xl font-black tabular-nums text-foreground">{formatOdds(toOdds(pB))}</div>
            <div className="text-sm text-muted-foreground">{pct(pB)}</div>
          </div>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full">
          <div className="bg-primary transition-all duration-500" style={{ width: `${pA * 100}%` }} />
          <div className="bg-accent transition-all duration-500" style={{ width: `${pB * 100}%` }} />
        </div>
      </CardContent>
    </Card>
  )
}

function PlayerSelect({
  value,
  options,
  onChange,
}: {
  value: string
  options: string[]
  onChange: (v: string) => void
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="w-full font-semibold">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o} value={o}>
            {o}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function EloSection({
  elo,
  activePlayers,
  loading,
}: {
  elo: ReturnType<typeof computeElo>
  activePlayers: string[]
  loading: boolean
}) {
  const [showAll, setShowAll] = useState(false)
  const [chartPlayers, setChartPlayers] = useState<string[] | null>(null)

  const table = useMemo(() => {
    const lastDate = elo.dates.at(-1)
    const yearAgo = lastDate ? new Date(toDate(lastDate)!.getTime() - 365 * 86_400_000) : null
    return Array.from(elo.ratings.entries())
      .filter(([name]) => showAll || activePlayers.includes(name))
      .map(([name, rating]) => {
        const hist = elo.history.get(name) ?? []
        const prev = hist.length >= 2 ? hist[hist.length - 2].rating : ELO_START
        const yearAgoRating = yearAgo
          ? eloAt(hist, yearAgo.toISOString().slice(0, 10))
          : ELO_START
        return {
          name,
          rating,
          senaste: rating - prev,
          ettAr: rating - yearAgoRating,
          peak: elo.peak.get(name) ?? rating,
          senastSpelad: hist.at(-1)?.datum ?? null,
        }
      })
      .sort((a, b) => b.rating - a.rating)
  }, [elo, activePlayers, showAll])

  const selected = chartPlayers ?? table.slice(0, 4).map((t) => t.name)

  const chartData = useMemo(() => {
    return elo.dates.map((datum) => {
      const row: Record<string, string | number | null> = { datum }
      for (const p of selected) {
        const hist = elo.history.get(p) ?? []
        const started = hist.length > 0 && hist[0].datum <= datum
        row[p] = started ? Math.round(eloAt(hist, datum)) : null
      }
      return row
    })
  }, [elo, selected])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Elo-ranking</CardTitle>
        <CardDescription>Tourens egen världsranking, uppdaterad efter varje tävling sedan 2020.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5 px-3 sm:px-6">
        {loading ? (
          <div className="h-60 animate-pulse rounded-2xl bg-muted" />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                    <th className="px-2 py-2">#</th>
                    <th className="px-2 py-2">Spelare</th>
                    <th className="px-2 py-2 text-right">Elo</th>
                    <th className="px-2 py-2 text-right">Senast</th>
                    <th className="hidden px-2 py-2 text-right sm:table-cell">12 mån</th>
                    <th className="px-2 py-2 text-right">Topp</th>
                  </tr>
                </thead>
                <tbody>
                  {table.map((t, i) => (
                    <tr key={t.name} className="border-t border-border">
                      <td className="px-2 py-2.5 font-bold text-muted-foreground">{i + 1}</td>
                      <td className="px-2 py-2.5">
                        <div className="font-bold text-foreground">{t.name}</div>
                        {t.senastSpelad && (
                          <div className="text-[11px] text-muted-foreground">
                            senast {formatShortDate(t.senastSpelad)}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right text-base font-extrabold tabular-nums">
                        {Math.round(t.rating)}
                      </td>
                      <td className="px-2 py-2.5 text-right">
                        <Delta value={t.senaste} />
                      </td>
                      <td className="hidden px-2 py-2.5 text-right sm:table-cell">
                        <Delta value={t.ettAr} />
                      </td>
                      <td className="px-2 py-2.5 text-right tabular-nums text-muted-foreground">
                        {Math.round(t.peak)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              className="self-start text-sm font-semibold text-primary hover:underline"
            >
              {showAll ? "Visa bara aktiva" : "Visa även tidigare spelare"}
            </button>

            <div>
              <div className="mb-3 flex flex-wrap gap-2">
                {table.map((t) => {
                  const on = selected.includes(t.name)
                  const color = LINE_COLORS[selected.indexOf(t.name) % LINE_COLORS.length]
                  return (
                    <button
                      key={t.name}
                      type="button"
                      onClick={() =>
                        setChartPlayers(on ? selected.filter((x) => x !== t.name) : [...selected, t.name])
                      }
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors",
                        on ? "border-transparent bg-secondary text-foreground" : "border-border text-muted-foreground"
                      )}
                    >
                      <span
                        className="h-2.5 w-2.5 rounded-full"
                        style={{ background: on ? color : "transparent", border: on ? "none" : "1px solid currentColor" }}
                      />
                      {t.name}
                    </button>
                  )
                })}
              </div>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="oklch(0.88 0.03 145)" />
                    <XAxis
                      dataKey="datum"
                      tickFormatter={(d: string) => d.slice(0, 4)}
                      tick={{ fontSize: 11 }}
                      stroke="oklch(0.50 0.03 150)"
                      minTickGap={40}
                    />
                    <YAxis domain={["dataMin - 10", "dataMax + 10"]} tick={{ fontSize: 11 }} stroke="oklch(0.50 0.03 150)" />
                    <Tooltip
                      labelFormatter={(d) => formatShortDate(String(d)) + " " + String(d).slice(0, 4)}
                      contentStyle={{
                        backgroundColor: "oklch(0.995 0.002 145)",
                        border: "1px solid oklch(0.88 0.03 145)",
                        borderRadius: "8px",
                        fontSize: "12px",
                      }}
                    />
                    {selected.map((p, i) => (
                      <Line
                        key={p}
                        type="monotone"
                        dataKey={p}
                        stroke={LINE_COLORS[i % LINE_COLORS.length]}
                        strokeWidth={2.5}
                        dot={false}
                        connectNulls
                      />
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function Delta({ value }: { value: number }) {
  const r = Math.round(value)
  if (r === 0)
    return (
      <span className="inline-flex items-center gap-0.5 text-muted-foreground">
        <Minus className="h-3.5 w-3.5" />0
      </span>
    )
  return (
    <span className={cn("inline-flex items-center gap-0.5 font-semibold tabular-nums", r > 0 ? "text-emerald-600" : "text-red-600")}>
      {r > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
      {r > 0 ? `+${r}` : r}
    </span>
  )
}
