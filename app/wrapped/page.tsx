"use client"

import { forwardRef, Suspense, useEffect, useMemo, useState } from "react"
import type { ReactNode } from "react"
import Image from "next/image"
import { useRouter, useSearchParams } from "next/navigation"
import { Gift, Play, Users } from "lucide-react"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { CountUp, SlideBlock, StoryViewer, type StorySlide } from "@/components/wrapped-story"
import { formatMoney, formatShortDate } from "@/lib/dates"
import { shareElementAsImage } from "@/lib/share-image"
import {
  computeWrapped,
  formatMotPar,
  wrappedYears,
  type TourWrapped,
  type WrappedStats,
} from "@/lib/tour-analytics"
import { initials, useTourData } from "@/lib/use-tour-data"
import { wrappedMusic } from "@/lib/wrapped-music"
import { buildMoments, lines, selectMoments, type Moment } from "@/lib/wrapped-roast"
import { cn } from "@/lib/utils"

const BG = {
  green: "linear-gradient(160deg,#1d6b47 0%,#0f3d29 100%)",
  gold: "linear-gradient(160deg,#e8b93a 0%,#a8741a 100%)",
  purple: "linear-gradient(160deg,#6d28d9 0%,#2e1065 100%)",
  pink: "linear-gradient(160deg,#ec4899 0%,#7e1d4f 100%)",
  blue: "linear-gradient(160deg,#2563eb 0%,#172554 100%)",
  orange: "linear-gradient(160deg,#f97316 0%,#7c2d12 100%)",
  red: "linear-gradient(160deg,#dc2626 0%,#450a0a 100%)",
  teal: "linear-gradient(160deg,#0d9488 0%,#042f2e 100%)",
  black: "linear-gradient(160deg,#1f2937 0%,#030712 100%)",
  lime: "linear-gradient(160deg,#65a30d 0%,#1a2e05 100%)",
}

const TILE_BGS = [BG.green, BG.purple, BG.pink, BG.blue, BG.orange, BG.teal, BG.red, BG.gold, BG.lime, BG.black]

export default function WrappedPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-3xl bg-muted" />}>
      <WrappedInner />
    </Suspense>
  )
}

function WrappedInner() {
  const { data, loading, error } = useTourData()
  const router = useRouter()
  const params = useSearchParams()

  const years = useMemo(() => wrappedYears(data.lbRows), [data.lbRows])
  const paramYear = Number(params.get("ar"))
  const year = years.includes(paramYear) ? paramYear : years[0] ?? null

  const wrapped = useMemo(() => (year ? computeWrapped(data, year) : null), [data, year])
  const [open, setOpen] = useState<string | null>(null) // spelarnamn eller "__tour"

  // Direktlänk: /wrapped?spelare=Crille
  const paramPlayer = params.get("spelare")
  useEffect(() => {
    if (!wrapped || !paramPlayer) return
    if (paramPlayer === "touren" || wrapped.players.some((p) => p.spelare === paramPlayer)) {
      setOpen(paramPlayer === "touren" ? "__tour" : paramPlayer)
    }
  }, [wrapped, paramPlayer])

  const fullNames = useMemo(
    () => new Map(data.players.map((p) => [p.spelarnamn, p.namn_full])),
    [data.players]
  )

  const slides = useMemo(() => {
    if (!wrapped || !open) return null
    if (open === "__tour") return tourSlides(wrapped.tour, wrapped.players)
    const p = wrapped.players.find((x) => x.spelare === open)
    return p ? playerSlides(p, fullNames.get(p.spelare) ?? null) : null
  }, [wrapped, open, fullNames])

  const close = () => {
    setOpen(null)
    if (paramPlayer) router.replace(year ? `/wrapped?ar=${year}` : "/wrapped", { scroll: false })
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-3xl p-6 text-white shadow-lg sm:p-10" style={{ background: BG.green }}>
        <div className="absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-xl" />
        <div className="absolute -bottom-24 left-10 h-64 w-64 rounded-full bg-[#e8b93a]/30 blur-2xl" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-bold uppercase tracking-wide">
              <Gift className="h-3.5 w-3.5" />
              Wrapped
            </div>
            <h1 className="text-4xl font-black tracking-tight sm:text-6xl">
              Odds on Tour
              <br />
              Wrapped {year ?? ""}
            </h1>
            <p className="mt-3 max-w-xl text-white/85">
              Din säsong i siffror: bästa rundan, din nemesis, böterna och vilken titel du förtjänade.
              Välj spelare och tryck play.
            </p>
          </div>
          <div className="flex flex-col gap-3 sm:items-end">
            {years.length > 1 && (
              <Select
                value={year ? String(year) : undefined}
                onValueChange={(v) => router.replace(`/wrapped?ar=${v}`, { scroll: false })}
              >
                <SelectTrigger className="w-32 border-white/30 bg-white/10 text-white">
                  <SelectValue placeholder="År" />
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <button
              type="button"
              disabled={!wrapped}
              onClick={() => {
                wrappedMusic().start()
                setOpen("__tour")
              }}
              className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 font-bold text-[#0f3d29] shadow-lg transition-transform hover:scale-105 disabled:opacity-50"
            >
              <Users className="h-5 w-5" />
              Hela touren {year ?? ""}
            </button>
          </div>
        </div>
      </section>

      {error && <p className="text-sm text-destructive">Kunde inte hämta data: {error}</p>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {loading || !wrapped
          ? Array.from({ length: 9 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-3xl bg-muted" />)
          : wrapped.players.map((p, i) => (
              <button
                key={p.spelare}
                type="button"
                onClick={() => {
                  wrappedMusic().start()
                  setOpen(p.spelare)
                }}
                className="group animate-in fade-in zoom-in-95 fill-mode-both relative flex aspect-[4/5] flex-col justify-between overflow-hidden rounded-3xl p-4 text-left text-white shadow-md transition-transform hover:-translate-y-1"
                style={{ background: TILE_BGS[i % TILE_BGS.length], animationDelay: `${i * 50}ms` }}
              >
                <div className="absolute -right-10 -top-10 h-32 w-32 rounded-full bg-white/10 transition-transform duration-500 group-hover:scale-125" />
                <div className="relative flex items-center justify-between">
                  <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-bold">#{p.seriePlacering}</span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-black shadow transition-transform group-hover:scale-110">
                    <Play className="ml-0.5 h-4 w-4 fill-current" />
                  </span>
                </div>
                <div className="relative">
                  <div className="text-4xl font-black leading-none sm:text-5xl">
                    {initials(p.spelare, fullNames.get(p.spelare))}
                  </div>
                  <div className="mt-2 text-lg font-extrabold leading-tight">{p.spelare}</div>
                  <div className="text-sm text-white/80">{p.titel.namn}</div>
                </div>
              </button>
            ))}
      </div>

      {slides && (
        <StoryViewer
          slides={slides}
          onClose={close}
          title={open === "__tour" ? `Touren · Wrapped ${year}` : `${open} · Wrapped ${year}`}
        />
      )}
    </div>
  )
}

/* -------------------------------------------------------------------------- */

function Big({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("text-7xl font-black leading-[0.9] tracking-tight sm:text-8xl", className)}>{children}</div>
}

function placeColor(p: number) {
  if (p === 1) return "bg-[#f6d365] text-black"
  if (p === 2) return "bg-[#d7dde3] text-black"
  if (p === 3) return "bg-[#d99a6c] text-black"
  return "bg-white/20 text-white"
}

function MomentSlide({ m, delay = 0 }: { m: Moment; delay?: number }) {
  return (
    <SlideBlock kicker={`${m.tone === "roast" ? "🔥 Roast" : "⭐ Hyllning"} · ${m.kicker}`} footer={m.body} delay={delay}>
      <div className="mb-3 text-7xl">{m.emoji}</div>
      <div className="text-6xl font-black leading-[0.95] tracking-tight break-words sm:text-7xl">{m.headline}</div>
    </SlideBlock>
  )
}

const ROAST_BGS = [BG.red, BG.black, BG.orange]
const HYPE_BGS = [BG.lime, BG.teal]

function playerSlides(p: WrappedStats, fullName: string | null): StorySlide[] {
  const s: StorySlide[] = []
  const y = p.year
  const t = lines(p)
  const { roasts, hype, topRoast } = selectMoments(buildMoments(p), p.titel.namn)
  const momentSlide = (m: Moment, i: number): StorySlide => ({
    key: `m-${m.key}`,
    bg: m.tone === "roast" ? ROAST_BGS[i % ROAST_BGS.length] : HYPE_BGS[i % HYPE_BGS.length],
    content: <MomentSlide m={m} />,
  })
  const hasMorker = roasts.some((r) => r.key === "morker")

  s.push({
    key: "intro",
    bg: BG.green,
    content: (
      <SlideBlock kicker={`Odds on Tour · ${y}`} footer={t.intro}>
        <div className="mb-6 flex h-28 w-28 items-center justify-center rounded-full bg-white/15 text-5xl font-black ring-4 ring-white/30">
          {initials(p.spelare, fullName)}
        </div>
        <Big>{p.spelare}</Big>
        <div className="mt-2 text-2xl font-bold text-white/85">Wrapped {y}</div>
      </SlideBlock>
    ),
  })

  s.push({
    key: "tavlingar",
    bg: BG.blue,
    content: (
      <SlideBlock kicker="Du ställde upp i" footer={t.tavlingar}>
        <Big>
          <CountUp value={p.tavlingar} />
        </Big>
        <div className="text-3xl font-extrabold">tävlingar</div>
        <div className="mt-6 flex flex-wrap gap-2">
          {p.placeringar.map((r, i) => (
            <div
              key={r.datum}
              className={cn(
                "animate-in zoom-in fill-mode-both flex h-11 w-11 items-center justify-center rounded-full text-lg font-black",
                placeColor(r.placering),
                r.placering === r.antal && "ring-2 ring-red-400"
              )}
              style={{ animationDelay: `${600 + i * 120}ms` }}
              title={`${r.bana ?? ""} ${formatShortDate(r.datum)}`}
            >
              {r.placering}
            </div>
          ))}
        </div>
      </SlideBlock>
    ),
  })

  s.push({
    key: "serie",
    bg: BG.purple,
    content: (
      <SlideBlock
        kicker="I grundserien slutade du"
        footer={
          <>
            <CountUp value={p.poang} decimals={p.poang % 1 ? 1 : 0} /> poäng. {t.serie}
          </>
        }
      >
        <Big>
          #<CountUp value={p.seriePlacering} />
        </Big>
        <div className="text-2xl font-bold text-white/85">av {p.serieAntal} spelare</div>
      </SlideBlock>
    ),
  })

  s.push({
    key: "segrar",
    bg: p.vinster > 0 ? BG.gold : BG.teal,
    content:
      p.vinster > 0 ? (
        <SlideBlock
          kicker="Segrar i år"
          footer={`Plus ${p.pallplatser} pallplatser totalt${p.pallsvit >= 2 ? ` – varav ${p.pallsvit} i rad` : ""}.`}
        >
          <Big>
            <CountUp value={p.vinster} />
            <span className="ml-3 text-6xl">🏆</span>
          </Big>
        </SlideBlock>
      ) : (
        <SlideBlock
          kicker="Segrar i år"
          footer={
            <>
              {p.pallplatser > 0
                ? `Men ${p.pallplatser} pallplats${p.pallplatser === 1 ? "" : "er"}. Bästa placering: ${p.bastaPlac}.`
                : `Bästa placering: ${p.bastaPlac}. Pallen såg dig aldrig.`}{" "}
              <span className="text-white/75">{t.nollSegrar}</span>
            </>
          }
        >
          <Big>0</Big>
          <div className="mt-2 text-2xl font-bold">…ännu.</div>
        </SlideBlock>
      ),
  })

  if (p.bastaRunda) {
    s.push({
      key: "runda",
      bg: BG.lime,
      content: (
        <SlideBlock
          kicker="Din bästa runda"
          footer={
            <>
              {p.bastaRunda.bana ?? "Okänd bana"}, {formatShortDate(p.bastaRunda.datum)} – plats {p.bastaRunda.placering}.
              {!hasMorker && p.samstaRunda && p.samstaRunda.datum !== p.bastaRunda.datum && (
                <span className="mt-3 block text-base text-white/70">
                  …och vi pratar inte om {formatMotPar(p.samstaRunda.motPar)} på {p.samstaRunda.bana ?? "den där banan"}.
                </span>
              )}
            </>
          }
        >
          <Big>{formatMotPar(p.bastaRunda.motPar)}</Big>
          <div className="text-2xl font-bold">mot par</div>
        </SlideBlock>
      ),
    })
  }

  if (roasts[0]) s.push(momentSlide(roasts[0], 0))

  if (p.nemesis || p.favoritoffer) {
    s.push({
      key: "nemesis",
      bg: BG.purple,
      content: (
        <div className="flex flex-col gap-10">
          {p.nemesis && (
            <SlideBlock
              kicker="Din nemesis i år"
              footer={
                p.nemesis.vunnit === 0
                  ? `Slutade före dig ${p.nemesis.forlorat} gånger av ${p.nemesis.forlorat}. Inte en enda revansch.`
                  : `Slutade före dig ${p.nemesis.forlorat} gånger. Du slog tillbaka ${p.nemesis.vunnit}.`
              }
            >
              <div className="text-6xl font-black leading-none">😈 {p.nemesis.spelare}</div>
            </SlideBlock>
          )}
          {p.favoritoffer && (
            <SlideBlock
              kicker="Ditt favoritoffer"
              delay={1400}
              footer={`${p.favoritoffer.vunnit}–${p.favoritoffer.forlorat} i inbördes möten. ${p.favoritoffer.forlorat === 0 ? "Total dominans." : "Tacksam publik."}`}
            >
              <div className="text-5xl font-black leading-none">🎯 {p.favoritoffer.spelare}</div>
            </SlideBlock>
          )}
        </div>
      ),
    })
  }

  if (roasts[1]) s.push(momentSlide(roasts[1], 1))

  s.push({
    key: "slag",
    bg: BG.orange,
    content: (
      <SlideBlock kicker="Du slutade före" footer={<>av motståndarna i de tävlingar du spelade. {t.slagAndel}</>}>
        <Big>
          <CountUp value={Math.round(p.slagAndel * 100)} suffix=" %" />
        </Big>
      </SlideBlock>
    ),
  })

  if (p.bastaBana) {
    s.push({
      key: "bana",
      bg: BG.teal,
      content: (
        <SlideBlock
          kicker="Din bana"
          footer={`Snittplacering ${p.bastaBana.snittPlac.toFixed(1).replace(".", ",")} på ${p.bastaBana.rundor} runda${p.bastaBana.rundor === 1 ? "" : "r"}. Hemmaplan, typ.`}
        >
          <div className="text-6xl font-black leading-[0.95] sm:text-7xl">⛳ {p.bastaBana.bana}</div>
        </SlideBlock>
      ),
    })
  }

  s.push({
    key: "boter",
    bg: p.boterRank === 1 ? BG.pink : BG.black,
    content: (
      <SlideBlock kicker={p.boter > 0 ? "Till böteskassan bidrog du med" : "Böter i år"} footer={t.boter}>
        <Big>{p.boter > 0 ? <CountUp value={p.boter} suffix=" kr" /> : "0 kr 😇"}</Big>
      </SlideBlock>
    ),
  })

  hype.forEach((m, i) => s.push(momentSlide(m, i)))
  if (roasts[2]) s.push(momentSlide(roasts[2], 2))

  const eloDiff = Math.round(p.eloSlut - p.eloStart)
  s.push({
    key: "elo",
    bg: BG.blue,
    content: (
      <SlideBlock
        kicker="Din Elo-rating"
        footer={
          <>
            {eloDiff >= 0 ? `+${eloDiff}` : eloDiff} under säsongen, plats {p.eloRankSlut} i tourens ranking. {t.elo}
          </>
        }
      >
        <Big>
          <CountUp value={Math.round(p.eloSlut)} />
        </Big>
        <div className={cn("mt-2 text-3xl font-black", eloDiff >= 0 ? "text-emerald-300" : "text-red-300")}>
          {eloDiff >= 0 ? "▲" : "▼"} {Math.abs(eloDiff)}
        </div>
      </SlideBlock>
    ),
  })

  s.push({
    key: "titel",
    bg: BG.gold,
    content: (
      <SlideBlock kicker={`Din titel ${y}`} footer={p.titel.beskrivning}>
        <div className="text-6xl font-black leading-[0.95] sm:text-7xl">{p.titel.namn}</div>
      </SlideBlock>
    ),
  })

  s.push({
    key: "summary",
    bg: BG.black,
    content: null,
    shareNode: (ref) => <PlayerSummaryCard ref={ref} p={p} fullName={fullName} roast={topRoast?.oneLiner ?? null} />,
    onShare: (node) => shareElementAsImage(node, `wrapped-${y}-${p.spelare.toLowerCase()}.png`, `Odds on Tour Wrapped ${y}`),
  })

  return s
}

const PlayerSummaryCard = forwardRef<HTMLDivElement, { p: WrappedStats; fullName: string | null; roast: string | null }>(
  function PlayerSummaryCard({ p, fullName, roast }, ref) {
    const rows: Array<[string, string]> = [
      ["Grundserien", `#${p.seriePlacering} · ${p.poang} p`],
      ["Segrar / pall", `${p.vinster} / ${p.pallplatser}`],
      ["Bästa runda", p.bastaRunda ? formatMotPar(p.bastaRunda.motPar) : "–"],
      ["Nemesis", p.nemesis?.spelare ?? "–"],
      ["Böter", formatMoney(p.boter)],
      ["Elo", `${Math.round(p.eloSlut)} (#${p.eloRankSlut})`],
    ]
    return (
      <div className="animate-in fade-in zoom-in-95 duration-700">
        <div
          ref={ref}
          className="mx-auto w-full max-w-[340px] overflow-hidden rounded-3xl p-6 text-white shadow-2xl"
          style={{ background: BG.green }}
        >
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/75">Wrapped {p.year}</div>
            <div className="relative h-8 w-11 overflow-hidden rounded-md bg-white/90">
              <Image src="/images/logo.png" alt="" fill sizes="44px" className="object-contain p-0.5" />
            </div>
          </div>
          <div className="mt-5 flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/15 text-2xl font-black ring-2 ring-white/30">
              {initials(p.spelare, fullName)}
            </div>
            <div>
              <div className="text-3xl font-black leading-none">{p.spelare}</div>
              <div className="mt-1 font-bold text-[#f6d365]">{p.titel.namn}</div>
            </div>
          </div>
          <div className="mt-6 flex flex-col gap-2">
            {rows.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2.5">
                <span className="text-sm text-white/75">{k}</span>
                <span className="font-extrabold">{v}</span>
              </div>
            ))}
          </div>
          {roast && (
            <div className="mt-3 rounded-xl bg-[#dc2626]/80 px-3 py-2.5">
              <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/80">🔥 Årets roast</div>
              <div className="font-extrabold">{roast}</div>
            </div>
          )}
          <div className="mt-5 text-center text-xs font-semibold text-white/60">oddsontour.se/wrapped</div>
        </div>
      </div>
    )
  }
)

function tourSlides(t: TourWrapped, players: WrappedStats[]): StorySlide[] {
  const s: StorySlide[] = []
  // Tourens tre vassaste roasts, max en per spelare
  const topRoasts = players
    .map((p) => ({ spelare: p.spelare, m: buildMoments(p).find((x) => x.tone === "roast") }))
    .filter((x): x is { spelare: string; m: Moment } => !!x.m)
    .sort((a, b) => b.m.score - a.m.score)
    .slice(0, 3)
  s.push({
    key: "t-intro",
    bg: BG.green,
    content: (
      <SlideBlock kicker="Odds on Tour" footer="Ett år av birdies, bogeys och böter. Så här blev det.">
        <Big>Säsongen {t.year}</Big>
      </SlideBlock>
    ),
  })
  s.push({
    key: "t-volym",
    bg: BG.blue,
    content: (
      <SlideBlock
        kicker="Touren i siffror"
        footer={`${t.majors} major${t.majors === 1 ? "" : "s"}, ${t.spelare} spelare och ${t.unikaVinnare} olika vinnare.`}
      >
        <Big>
          <CountUp value={t.tavlingar} />
        </Big>
        <div className="text-3xl font-extrabold">tävlingar</div>
      </SlideBlock>
    ),
  })
  if (t.serieledare) {
    s.push({
      key: "t-serie",
      bg: BG.purple,
      content: (
        <SlideBlock kicker="Vann grundserien" footer="Flest poäng när alla deltävlingar var spelade.">
          <Big>{t.serieledare}</Big>
        </SlideBlock>
      ),
    })
  }
  if (t.flestSegrar) {
    s.push({
      key: "t-segrar",
      bg: BG.orange,
      content: (
        <SlideBlock kicker="Flest segrar" footer={`${t.flestSegrar.vinster} segrar under säsongen.`}>
          <Big>{t.flestSegrar.spelare}</Big>
        </SlideBlock>
      ),
    })
  }
  if (t.bastaRunda) {
    s.push({
      key: "t-runda",
      bg: BG.lime,
      content: (
        <SlideBlock
          kicker="Årets runda"
          footer={`${t.bastaRunda.spelare} på ${t.bastaRunda.bana ?? "okänd bana"}, ${formatShortDate(t.bastaRunda.datum)}.`}
        >
          <Big>{formatMotPar(t.bastaRunda.motPar)}</Big>
        </SlideBlock>
      ),
    })
  }
  s.push({
    key: "t-boter",
    bg: BG.pink,
    content: (
      <SlideBlock kicker="I böteskassan" footer="Pengar som ska förvaltas väl. Eller drickas upp.">
        <Big>
          <CountUp value={t.totalaBoter} suffix=" kr" />
        </Big>
      </SlideBlock>
    ),
  })
  if (t.storstaKlattrare) {
    s.push({
      key: "t-klattrare",
      bg: BG.teal,
      content: (
        <SlideBlock kicker="Årets klättrare" footer={`+${Math.round(t.storstaKlattrare.elo)} Elo-poäng under säsongen.`}>
          <Big>{t.storstaKlattrare.spelare}</Big>
        </SlideBlock>
      ),
    })
  }
  if (topRoasts.length) {
    s.push({
      key: "t-roast",
      bg: BG.red,
      content: (
        <SlideBlock kicker="🔥 Årets roast-topplista" footer="Allt med kärlek. Mestadels.">
          <div className="flex flex-col gap-4">
            {topRoasts.map((r, i) => (
              <div
                key={r.spelare}
                className="animate-in fade-in slide-in-from-left-4 fill-mode-both flex items-center gap-4 rounded-2xl bg-white/10 p-4 duration-700"
                style={{ animationDelay: `${400 + i * 500}ms` }}
              >
                <div className="text-4xl">{r.m.emoji}</div>
                <div>
                  <div className="text-2xl font-black leading-tight">{r.spelare}</div>
                  <div className="text-white/85">{r.m.oneLiner}</div>
                </div>
              </div>
            ))}
          </div>
        </SlideBlock>
      ),
    })
  }
  const titled = players.filter((p) => !p.mastare)
  if (titled.length) {
    s.push({
      key: "t-titlar",
      bg: BG.purple,
      content: (
        <SlideBlock kicker="Årets titlar">
          <div className="grid grid-cols-1 gap-2">
            {titled.map((p, i) => (
              <div
                key={p.spelare}
                className="animate-in fade-in fill-mode-both flex items-baseline justify-between gap-3 border-b border-white/15 pb-2 duration-500"
                style={{ animationDelay: `${300 + i * 180}ms` }}
              >
                <span className="text-xl font-black">{p.spelare}</span>
                <span className="text-right font-semibold text-[#f6d365]">{p.titel.namn}</span>
              </div>
            ))}
          </div>
        </SlideBlock>
      ),
    })
  }
  s.push({
    key: "t-mastare",
    bg: BG.gold,
    content: (
      <SlideBlock kicker={`Mästare ${t.year}`} footer={t.mastare ? "Grattis! Vi ses på premiären." : "Finalen är inte registrerad ännu."}>
        <Big>{t.mastare ? `👑 ${t.mastare}` : "?"}</Big>
      </SlideBlock>
    ),
  })
  s.push({
    key: "t-summary",
    bg: BG.black,
    content: null,
    shareNode: (ref) => (
      <div className="animate-in fade-in zoom-in-95 duration-700">
        <div ref={ref} className="mx-auto w-full max-w-[340px] rounded-3xl p-6 text-white shadow-2xl" style={{ background: BG.green }}>
          <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-white/75">Odds on Tour · Wrapped</div>
          <div className="mt-2 text-4xl font-black">Säsongen {t.year}</div>
          <div className="mt-5 flex flex-col gap-2">
            {(
              [
                ["Mästare", t.mastare ?? "–"],
                ["Grundserien", t.serieledare ?? "–"],
                ["Flest segrar", t.flestSegrar ? `${t.flestSegrar.spelare} (${t.flestSegrar.vinster})` : "–"],
                ["Årets runda", t.bastaRunda ? `${t.bastaRunda.spelare} ${formatMotPar(t.bastaRunda.motPar)}` : "–"],
                ["Böteskassan", formatMoney(t.totalaBoter)],
                ["Tävlingar", String(t.tavlingar)],
              ] as Array<[string, string]>
            ).map(([k, v]) => (
              <div key={k} className="flex items-center justify-between rounded-xl bg-white/10 px-3 py-2.5">
                <span className="text-sm text-white/75">{k}</span>
                <span className="font-extrabold">{v}</span>
              </div>
            ))}
          </div>
          <div className="mt-5 text-center text-xs font-semibold text-white/60">oddsontour.se/wrapped</div>
        </div>
      </div>
    ),
    onShare: (node) => shareElementAsImage(node, `wrapped-${t.year}-touren.png`, `Odds on Tour Wrapped ${t.year}`),
  })
  return s
}
