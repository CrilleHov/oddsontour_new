"use client"

import { useMemo, useState } from "react"
import { toast } from "sonner"
import { ChevronDown, Flag, Loader2, Lock, Trophy } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { saveFinalResults } from "@/lib/actions"

export type FinalResultRow = {
  ar: number
  spelare: string
  placering: number
  mot_par: number | null
}

type WinnerRow = {
  spelarnamn: string
  ar: number
  final: string | null
}

function formatMotPar(v: number | null) {
  if (v === null || v === undefined) return null
  if (v === 0) return "E"
  return v > 0 ? `+${v}` : String(v)
}

const MEDALS = ["🥇", "🥈", "🥉"]

export function FinalsSection({
  finals,
  winners,
  activePlayers,
  defaultYear,
  defaultFinalName,
  onSaved,
}: {
  finals: FinalResultRow[]
  winners: WinnerRow[]
  activePlayers: string[]
  defaultYear: number
  defaultFinalName: string | null
  onSaved: () => void
}) {
  const byYear = useMemo(() => {
    const map = new Map<number, FinalResultRow[]>()
    for (const f of finals) {
      const list = map.get(f.ar) ?? []
      list.push(f)
      map.set(f.ar, list)
    }
    return Array.from(map.entries())
      .map(([ar, rows]) => ({ ar, rows: rows.sort((a, b) => a.placering - b.placering) }))
      .sort((a, b) => b.ar - a.ar)
  }, [finals])

  return (
    <div className="flex flex-col gap-4">
      {byYear.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Inga finalresultat är inlagda ännu. Lägg in placeringarna nedan efter finalen.
        </p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {byYear.map(({ ar, rows }) => {
            const finalName = winners.find((w) => Number(w.ar) === ar)?.final
            return (
              <div key={ar} className="rounded-2xl border border-border bg-secondary/25 p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="font-bold text-foreground">{finalName ?? `Final ${ar}`}</div>
                  <div className="text-sm font-semibold text-muted-foreground">{ar}</div>
                </div>
                <div className="mt-3 flex flex-col gap-1.5">
                  {rows.map((r) => (
                    <div
                      key={r.spelare}
                      className="flex items-center justify-between rounded-lg bg-background/60 px-3 py-1.5 text-sm"
                    >
                      <div className="flex items-center gap-2">
                        <span className="w-6 text-center">
                          {r.placering <= 3 ? MEDALS[r.placering - 1] : r.placering}
                        </span>
                        <span className="font-semibold text-foreground">{r.spelare}</span>
                      </div>
                      <span className="tabular-nums text-muted-foreground">
                        {formatMotPar(r.mot_par) ?? ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </div>
      )}

      <FinalAdminForm
        activePlayers={activePlayers}
        defaultYear={defaultYear}
        defaultFinalName={defaultFinalName}
        existing={finals}
        onSaved={onSaved}
      />
    </div>
  )
}

function FinalAdminForm({
  activePlayers,
  defaultYear,
  defaultFinalName,
  existing,
  onSaved,
}: {
  activePlayers: string[]
  defaultYear: number
  defaultFinalName: string | null
  existing: FinalResultRow[]
  onSaved: () => void
}) {
  const [open, setOpen] = useState(false)
  const [year, setYear] = useState(String(defaultYear))
  const [finalName, setFinalName] = useState(defaultFinalName ?? "")
  const [placering, setPlacering] = useState<Record<string, string>>({})
  const [motPar, setMotPar] = useState<Record<string, string>>({})
  const [password, setPassword] = useState("")
  const [saving, setSaving] = useState(false)

  function loadExisting(y: string) {
    const rows = existing.filter((r) => String(r.ar) === y)
    setPlacering(Object.fromEntries(rows.map((r) => [r.spelare, String(r.placering)])))
    setMotPar(
      Object.fromEntries(rows.map((r) => [r.spelare, r.mot_par === null ? "" : String(r.mot_par)]))
    )
  }

  async function handleSave() {
    const resultat = activePlayers
      .map((spelare) => ({
        spelare,
        placering: Number(placering[spelare] ?? 0),
        motPar: motPar[spelare]?.trim() ? Number(motPar[spelare]) : null,
      }))
      .filter((r) => r.placering > 0)

    const used = resultat.map((r) => r.placering)
    if (new Set(used).size !== used.length) {
      toast.error("Två spelare har samma placering")
      return
    }

    setSaving(true)
    try {
      const res = await saveFinalResults({
        ar: Number(year),
        finalNamn: finalName,
        resultat,
        password,
      })
      toast.success(`Finalen ${year} sparad – ${res.vinnare} är mästare`)
      setPassword("")
      onSaved()
    } catch (e: any) {
      toast.error(e?.message ?? "Kunde inte spara")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="rounded-2xl border border-dashed border-border">
      <button
        type="button"
        onClick={() => {
          if (!open) loadExisting(year)
          setOpen((o) => !o)
        }}
        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm font-semibold text-foreground"
      >
        <span className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-primary" />
          Admin: lägg in finalresultat
        </span>
        <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="flex flex-col gap-4 border-t border-border p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-muted-foreground">År</span>
              <Input
                type="number"
                value={year}
                onChange={(e) => {
                  setYear(e.target.value)
                  loadExisting(e.target.value)
                }}
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              <span className="font-medium text-muted-foreground">Finalens namn</span>
              <Input
                value={finalName}
                placeholder="Race to …"
                onChange={(e) => setFinalName(e.target.value)}
              />
            </label>
          </div>

          <div className="text-xs text-muted-foreground">
            Fyll i placering för de som spelade finalen (lämna tomt för de som inte var med). Slag mot par är valfritt.
            Placering 1 sätts automatiskt som årets mästare.
          </div>

          <div className="grid gap-2 sm:grid-cols-2">
            {activePlayers.map((p) => (
              <div key={p} className="flex items-center gap-2 rounded-lg bg-secondary/30 px-3 py-2">
                <span className="flex-1 text-sm font-semibold text-foreground">{p}</span>
                <Input
                  className="h-8 w-16"
                  type="number"
                  min={1}
                  placeholder="Plac."
                  aria-label={`Placering ${p}`}
                  value={placering[p] ?? ""}
                  onChange={(e) => setPlacering((prev) => ({ ...prev, [p]: e.target.value }))}
                />
                <Input
                  className="h-8 w-16"
                  type="number"
                  placeholder="±par"
                  aria-label={`Slag mot par ${p}`}
                  value={motPar[p] ?? ""}
                  onChange={(e) => setMotPar((prev) => ({ ...prev, [p]: e.target.value }))}
                />
              </div>
            ))}
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              type="password"
              placeholder="Adminlösenord"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <Button onClick={handleSave} disabled={saving || !password}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trophy className="h-4 w-4" />}
              Spara final
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

export function FinalPodiumLine({ rows }: { rows: FinalResultRow[] }) {
  const podium = rows.filter((r) => r.placering >= 2 && r.placering <= 3).sort((a, b) => a.placering - b.placering)
  if (podium.length === 0) return null
  return (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <Flag className="h-3.5 w-3.5 text-primary" />
      {podium.map((r) => `${MEDALS[r.placering - 1]} ${r.spelare}`).join("  ")}
    </div>
  )
}
