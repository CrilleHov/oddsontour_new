"use client"

import { useMemo, useRef, useState } from "react"
import Link from "next/link"
import { IdCard, Share2, Swords, Trophy } from "lucide-react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { AttributeBar, PlayerCardView, TIER_STYLES } from "@/components/player-card"
import { formatMoney } from "@/lib/dates"
import { shareElementAsImage } from "@/lib/share-image"
import {
  ATTRIBUTE_LABELS,
  buildPlayerCards,
  formatMotPar,
  POSITION_LABELS,
  type CardAttributes,
  type PlayerCard,
} from "@/lib/tour-analytics"
import { useTourData } from "@/lib/use-tour-data"
import { cn } from "@/lib/utils"

type Filter = "aktiva" | "ikoner" | "alla"

const ATTRIBUTE_HELP: Record<keyof CardAttributes, string> = {
  FRM: "Snittplacering i de sex senaste tävlingarna",
  STB: "Hur lite scoren svänger från runda till runda",
  VIN: "Segrar, pallplatser och titlar per tävling",
  MAJ: "Placeringar i majors",
  ERF: "Antal spelade tävlingar",
  DIS: "Få böter per tävling – högt är bra",
}

export default function CardsPage() {
  const { data, loading, error } = useTourData()
  const [filter, setFilter] = useState<Filter>("aktiva")
  const [selected, setSelected] = useState<PlayerCard | null>(null)

  const cards = useMemo(() => (data.lbRows.length ? buildPlayerCards(data) : []), [data])
  const shown = cards.filter((c) =>
    filter === "alla" ? true : filter === "aktiva" ? c.aktiv : !c.aktiv
  )

  return (
    <div className="flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="absolute -right-20 -top-20 h-56 w-56 rounded-full bg-accent/30" />
        <div className="absolute -bottom-24 left-1/4 h-56 w-56 rounded-full bg-secondary/70" />
        <div className="relative">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full bg-primary/10 px-3 py-1 text-xs font-bold uppercase tracking-wide text-primary">
            <IdCard className="h-3.5 w-3.5" />
            Spelarkort
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
            Odds on Tour Ultimate Team
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
            Varje spelare får ett kort med betyg räknade på riktiga resultat. Totalbetyget bygger på
            Elo-rankingen och sex attribut. Tryck på ett kort för att se detaljerna och dela det.
          </p>

          <div className="mt-5 inline-flex rounded-full bg-secondary p-1">
            {(["aktiva", "ikoner", "alla"] as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className={cn(
                  "rounded-full px-4 py-1.5 text-sm font-semibold capitalize transition-colors",
                  filter === f ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"
                )}
              >
                {f}
              </button>
            ))}
          </div>
        </div>
      </section>

      {error && <p className="text-sm text-destructive">Kunde inte hämta data: {error}</p>}

      {loading ? (
        <div className="grid grid-cols-2 justify-items-center gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-[262px] w-[180px] animate-pulse rounded-3xl bg-muted sm:h-[350px] sm:w-[240px]" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 justify-items-center gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((card, i) => (
            <button
              key={card.spelare}
              type="button"
              onClick={() => setSelected(card)}
              className="animate-in fade-in zoom-in-95 fill-mode-both rounded-3xl transition-transform duration-300 hover:-translate-y-1 hover:rotate-[-1deg] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              style={{ animationDelay: `${i * 60}ms` }}
              aria-label={`Visa kortet för ${card.spelare}`}
            >
              <PlayerCardView card={card} />
            </button>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Så räknas betygen</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          {(Object.keys(ATTRIBUTE_HELP) as Array<keyof CardAttributes>).map((k) => (
            <div key={k} className="rounded-xl bg-secondary/60 p-3">
              <div className="font-bold text-foreground">
                {k} · {ATTRIBUTE_LABELS[k]}
              </div>
              <div className="text-muted-foreground">{ATTRIBUTE_HELP[k]}</div>
            </div>
          ))}
          <p className="text-muted-foreground sm:col-span-2">
            Attributen skalas mellan 40 och 99 jämfört med alla som spelat touren. Totalbetyget väger
            ihop Elo (60 %) och attributen (40 %). Guld från 78, silver från 68. Regerande mästaren får
            ett eget mästarkort och spelare som inte är aktiva blir Ikoner. Siffrorna i hörnet är
            plats i Elo-rankingen. Mer om rankingen finns på{" "}
            <Link href="/odds" className="font-semibold text-primary underline-offset-2 hover:underline">
              oddssidan
            </Link>
            .
          </p>
        </CardContent>
      </Card>

      <CardDialog card={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

function CardDialog({ card, onClose }: { card: PlayerCard | null; onClose: () => void }) {
  const cardRef = useRef<HTMLDivElement>(null)
  const [sharing, setSharing] = useState(false)

  return (
    <Dialog open={!!card} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
        {card && (
          <>
            <DialogHeader>
              <DialogTitle className="text-2xl font-extrabold">{card.spelare}</DialogTitle>
              <DialogDescription>
                {card.namnFull ?? ""} · {POSITION_LABELS[card.position] ?? card.position} ·{" "}
                {TIER_STYLES[card.tier].label}
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-6 md:grid-cols-[auto_1fr] md:items-start">
              <div className="flex flex-col items-center gap-3">
                <PlayerCardView ref={cardRef} card={card} size="lg" />
                <button
                  type="button"
                  disabled={sharing}
                  onClick={async () => {
                    setSharing(true)
                    await shareElementAsImage(cardRef.current, `kort-${card.spelare.toLowerCase()}.png`)
                    setSharing(false)
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity disabled:opacity-60"
                >
                  <Share2 className="h-4 w-4" />
                  {sharing ? "Skapar bild…" : "Dela kortet"}
                </button>
              </div>

              <div className="flex flex-col gap-5">
                <div className="grid grid-cols-3 gap-2 text-center">
                  <Stat label="Tävlingar" value={card.stats.rundor} />
                  <Stat label="Segrar" value={card.stats.vinster} />
                  <Stat label="Pall" value={card.stats.pallplatser} />
                  <Stat label="Snittplac." value={card.stats.snittPlac.toFixed(1).replace(".", ",")} />
                  <Stat label="Bästa runda" value={formatMotPar(card.stats.bastaMotPar)} />
                  <Stat label="Titlar" value={card.stats.titlar} />
                </div>

                <div className="flex flex-col gap-3">
                  {(Object.entries(card.attributes) as Array<[keyof CardAttributes, number]>).map(
                    ([k, v]) => (
                      <AttributeBar key={k} label={k} value={v} />
                    )
                  )}
                </div>

                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <span className="rounded-full bg-secondary px-3 py-1">
                    Elo {Math.round(card.elo)} (#{card.eloRank})
                  </span>
                  <span className="rounded-full bg-secondary px-3 py-1">
                    Böter totalt {formatMoney(card.stats.boter)}
                  </span>
                  {card.stats.forstaAr && (
                    <span className="rounded-full bg-secondary px-3 py-1">
                      På touren {card.stats.forstaAr}–{card.stats.senasteAr}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/hth"
                    className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm font-semibold hover:bg-secondary"
                  >
                    <Swords className="h-4 w-4" /> Head-to-Head
                  </Link>
                  <Link
                    href={`/wrapped?spelare=${encodeURIComponent(card.spelare)}`}
                    className="inline-flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm font-semibold hover:bg-secondary"
                  >
                    <Trophy className="h-4 w-4" /> Wrapped
                  </Link>
                </div>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-xl bg-secondary/60 px-2 py-2.5">
      <div className="text-lg font-extrabold tabular-nums text-foreground">{value}</div>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  )
}
