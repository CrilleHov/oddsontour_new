"use client"

import { useEffect, useMemo, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import type { StatsCompetition, StatsFee, StatsLBRow, StatsWinner } from "@/lib/season-stats"
import type { FineRule, TourData, TourPlayer } from "@/lib/tour-analytics"

const EMPTY: TourData = { lbRows: [], competitions: [], fees: [], players: [], winners: [], fineRules: [] }

/** Hämtar allt som Wrapped, Odds och Spelarkort behöver i ett svep. */
export function useTourData() {
  const supabase = useMemo(() => createClient(), [])
  const [data, setData] = useState<TourData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    async function load() {
      const [lbRes, compRes, feeRes, playerRes, winRes, rulesRes] = await Promise.all([
        supabase
          .from("leaderboard")
          .select("tavling:tävling, spelare, poang:poäng, placering, antal_spelare, motPar:mot_par")
          .returns<StatsLBRow[]>(),
        supabase
          .from("competitions")
          .select("datum, bana, major, plats, ar:år")
          .order("datum", { ascending: true })
          .returns<StatsCompetition[]>(),
        supabase
          .from("fees")
          .select("spelare, belopp:bötesbelopp, ar, tavling_datum")
          .returns<StatsFee[]>(),
        supabase
          .from("spelare")
          .select("spelarnamn, namn_full, aktiv")
          .returns<TourPlayer[]>(),
        supabase
          .from("historiska_vinnare")
          .select("spelarnamn, ar, final")
          .returns<StatsWinner[]>(),
        supabase
          .from("fees_regler")
          .select("spelare, ar, tavling_datum, regel, antal, belopp")
          .returns<FineRule[]>(),
      ])

      if (cancelled) return

      const firstError =
        lbRes.error ?? compRes.error ?? feeRes.error ?? playerRes.error ?? winRes.error
      if (firstError) setError(firstError.message)

      setData({
        lbRows: lbRes.data ?? [],
        competitions: compRes.data ?? [],
        fees: (feeRes.data ?? []).map((f) => ({ ...f, belopp: Number(f.belopp ?? 0) })),
        players: playerRes.data ?? [],
        winners: winRes.data ?? [],
        // Specificerade böter är en bonus – saknas vyn fungerar allt ändå
        fineRules: (rulesRes.data ?? []).map((f) => ({
          ...f,
          antal: Number(f.antal ?? 0),
          belopp: Number(f.belopp ?? 0),
        })),
      })
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [supabase])

  return { data, loading, error }
}

/** Förkortning till kortets/storyns monogram, t.ex. "Christian Hovstadius" -> "CH". */
export function initials(nick: string, full: string | null | undefined) {
  const source = full?.trim() || nick
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) return (parts[0][0] + parts.at(-1)![0]).toUpperCase()
  return source.slice(0, 2).toUpperCase()
}
