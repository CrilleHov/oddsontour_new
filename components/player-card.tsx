"use client"

import { forwardRef } from "react"
import Image from "next/image"
import { cn } from "@/lib/utils"
import {
  ATTRIBUTE_LABELS,
  type CardAttributes,
  type CardTier,
  type PlayerCard,
} from "@/lib/tour-analytics"
import { initials } from "@/lib/use-tour-data"

const SHIELD =
  "polygon(0 6%, 10% 6%, 16% 0, 84% 0, 90% 6%, 100% 6%, 100% 89%, 50% 100%, 0 89%)"

type TierStyle = {
  outer: string
  inner: string
  text: string
  muted: string
  line: string
  badge: string
  label: string
}

export const TIER_STYLES: Record<CardTier, TierStyle> = {
  guld: {
    outer: "linear-gradient(160deg,#fff3b8 0%,#e8c25a 35%,#b8862b 70%,#f4d77a 100%)",
    inner: "linear-gradient(160deg,#f9e7a0 0%,#e2b84f 45%,#c8963a 100%)",
    text: "#3b2a0b",
    muted: "rgba(59,42,11,0.7)",
    line: "rgba(59,42,11,0.25)",
    badge: "rgba(255,255,255,0.35)",
    label: "Guld",
  },
  silver: {
    outer: "linear-gradient(160deg,#ffffff 0%,#d3d8de 40%,#8d96a0 75%,#e8ecf0 100%)",
    inner: "linear-gradient(160deg,#f3f5f7 0%,#c9cfd6 50%,#a3acb6 100%)",
    text: "#1f2933",
    muted: "rgba(31,41,51,0.7)",
    line: "rgba(31,41,51,0.22)",
    badge: "rgba(255,255,255,0.45)",
    label: "Silver",
  },
  brons: {
    outer: "linear-gradient(160deg,#f6d2b0 0%,#c98a56 40%,#8a4f25 75%,#e3b085 100%)",
    inner: "linear-gradient(160deg,#ecc19b 0%,#c27f4b 50%,#9c5d30 100%)",
    text: "#2e1707",
    muted: "rgba(46,23,7,0.72)",
    line: "rgba(46,23,7,0.25)",
    badge: "rgba(255,255,255,0.3)",
    label: "Brons",
  },
  mastare: {
    outer: "linear-gradient(160deg,#f6dc8c 0%,#b8862b 30%,#0f3d29 55%,#f3d27a 100%)",
    inner: "linear-gradient(165deg,#0b1f16 0%,#1d6b47 55%,#0f3d29 100%)",
    text: "#f6dc8c",
    muted: "rgba(246,220,140,0.75)",
    line: "rgba(246,220,140,0.3)",
    badge: "rgba(246,220,140,0.15)",
    label: "Regerande mästare",
  },
  ikon: {
    outer: "linear-gradient(160deg,#ffffff 0%,#efe3bd 40%,#c9a95a 75%,#fffaf0 100%)",
    inner: "linear-gradient(160deg,#fffdf6 0%,#f3e9cc 55%,#e2cf98 100%)",
    text: "#4a3b16",
    muted: "rgba(74,59,22,0.7)",
    line: "rgba(74,59,22,0.22)",
    badge: "rgba(201,169,90,0.25)",
    label: "Ikon",
  },
}

type Props = {
  card: PlayerCard
  size?: "sm" | "lg"
  className?: string
}

export const PlayerCardView = forwardRef<HTMLDivElement, Props>(function PlayerCardView(
  { card, size = "sm", className },
  ref
) {
  const t = TIER_STYLES[card.tier]
  const attrs = Object.entries(card.attributes) as Array<[keyof CardAttributes, number]>

  return (
    <div
      ref={ref}
      className={cn(
        "relative shrink-0 select-none",
        size === "lg" ? "text-[12px] min-[420px]:text-[14px]" : "text-[7px] min-[400px]:text-[7.5px] sm:text-[10px]",
        className
      )}
      style={{ width: "24em", height: "35em" }}
    >
      <div
        className="absolute inset-0 shadow-xl"
        style={{ clipPath: SHIELD, background: t.outer }}
      />
      <div
        className="absolute overflow-hidden"
        style={{
          inset: "0.55em",
          clipPath: SHIELD,
          background: t.inner,
          color: t.text,
        }}
      >
        {/* Glansreflex */}
        <div
          className="pointer-events-none absolute -left-1/3 -top-1/4 h-3/4 w-[160%] rotate-[-18deg]"
          style={{ background: "linear-gradient(180deg,rgba(255,255,255,0.35),rgba(255,255,255,0))" }}
        />

        {/* Topp: betyg + position */}
        <div className="absolute flex flex-col items-center" style={{ left: "1.9em", top: "3em" }}>
          <div className="font-black leading-none tracking-tight" style={{ fontSize: "4em" }}>
            {card.ovr}
          </div>
          <div className="font-extrabold tracking-wide" style={{ fontSize: "1.35em", marginTop: "0.1em" }}>
            {card.position}
          </div>
          <div style={{ width: "2.4em", height: "0.12em", background: t.line, margin: "0.6em 0" }} />
          <div className="relative overflow-hidden rounded-md" style={{ width: "2.6em", height: "2em", background: t.badge }}>
            <Image src="/images/logo.png" alt="" fill sizes="40px" className="object-contain p-[0.15em]" />
          </div>
          <div className="font-black" style={{ fontSize: "1em", marginTop: "0.5em" }}>
            #{card.eloRank}
          </div>
        </div>

        {/* Monogram */}
        <div
          className="absolute flex items-center justify-center rounded-full font-black"
          style={{
            right: "2em",
            top: "3.4em",
            width: "11.5em",
            height: "11.5em",
            fontSize: "1em",
            background: t.badge,
            boxShadow: `inset 0 0 0 0.25em ${t.line}`,
          }}
        >
          <span style={{ fontSize: "4.4em", letterSpacing: "-0.04em" }}>
            {initials(card.spelare, card.namnFull)}
          </span>
        </div>

        {/* Namn */}
        <div className="absolute inset-x-0 text-center" style={{ top: "16.4em" }}>
          <div className="font-black uppercase tracking-tight" style={{ fontSize: "2.2em", lineHeight: 1 }}>
            {card.spelare}
          </div>
          <div className="mx-auto" style={{ width: "70%", height: "0.12em", background: t.line, marginTop: "0.6em" }} />
        </div>

        {/* Attribut */}
        <div
          className="absolute grid grid-cols-2"
          style={{ left: "3em", right: "3em", top: "20.6em", columnGap: "1.2em", rowGap: "0.35em" }}
        >
          {attrs.map(([key, value]) => (
            <div key={key} className="flex items-baseline" style={{ gap: "0.45em" }}>
              <span className="font-black" style={{ fontSize: "1.65em", minWidth: "1.5em" }}>
                {value}
              </span>
              <span className="font-bold" style={{ fontSize: "1.25em", color: t.muted }}>
                {key}
              </span>
            </div>
          ))}
        </div>

        {/* Fot */}
        <div className="absolute inset-x-0 text-center font-bold uppercase" style={{ top: "28.6em", color: t.muted }}>
          <span style={{ fontSize: "0.95em", letterSpacing: "0.12em" }}>
            {t.label} · Elo {Math.round(card.elo)}
          </span>
        </div>
      </div>
    </div>
  )
})

export function AttributeBar({ label, value }: { label: keyof CardAttributes; value: number }) {
  const color = value >= 85 ? "bg-emerald-500" : value >= 70 ? "bg-lime-500" : value >= 55 ? "bg-amber-500" : "bg-red-500"
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span className="font-medium text-foreground">
          {ATTRIBUTE_LABELS[label]} <span className="text-muted-foreground">({label})</span>
        </span>
        <span className="font-bold tabular-nums">{value}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <div className={cn("h-full rounded-full", color)} style={{ width: `${value}%` }} />
      </div>
    </div>
  )
}
