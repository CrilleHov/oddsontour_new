"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import type { ReactNode } from "react"
import { ChevronLeft, ChevronRight, Pause, Play, Share2, Volume2, VolumeX, X } from "lucide-react"
import { wrappedMusic } from "@/lib/wrapped-music"
import { cn } from "@/lib/utils"

export type StorySlide = {
  key: string
  /** CSS-bakgrund, t.ex. en gradient */
  bg: string
  content: ReactNode
  /** Slide med delningsbar bild – ingen autoplay här */
  shareNode?: (ref: React.RefObject<HTMLDivElement | null>) => ReactNode
  onShare?: (node: HTMLDivElement | null) => Promise<void>
}

const SLIDE_MS = 6500

export function StoryViewer({
  slides,
  onClose,
  title,
}: {
  slides: StorySlide[]
  onClose: () => void
  title: string
}) {
  const [index, setIndex] = useState(0)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)
  const [sharing, setSharing] = useState(false)
  const shareRef = useRef<HTMLDivElement | null>(null)
  const holdRef = useRef(false)

  const music = wrappedMusic()
  const [soundOn, setSoundOn] = useState(() => music.active && !music.muted)

  // Musiken stannar när storyn stängs
  useEffect(() => () => music.stop(), [music])

  const toggleSound = () => {
    if (!music.active) {
      music.setMuted(false)
      music.start()
      setSoundOn(true)
    } else {
      music.setMuted(!music.muted)
      setSoundOn(!music.muted)
    }
  }

  const slide = slides[index]
  const isLast = index === slides.length - 1

  const next = useCallback(() => {
    setProgress(0)
    setIndex((i) => Math.min(slides.length - 1, i + 1))
  }, [slides.length])
  const prev = useCallback(() => {
    setProgress(0)
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  // Autoplay
  useEffect(() => {
    if (paused || isLast) return
    let raf = 0
    let last = performance.now()
    const tick = (now: number) => {
      const dt = now - last
      last = now
      setProgress((p) => {
        const np = p + dt / SLIDE_MS
        if (np >= 1) {
          window.setTimeout(next, 0)
          return 1
        }
        return np
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [index, paused, isLast, next])

  // Tangentbord + scroll-lås
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") next()
      else if (e.key === "ArrowLeft") prev()
      else if (e.key === "Escape") onClose()
      else if (e.key === " ") setPaused((p) => !p)
    }
    window.addEventListener("keydown", onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    return () => {
      window.removeEventListener("keydown", onKey)
      document.body.style.overflow = overflow
    }
  }, [next, prev, onClose])

  const pressTimer = useRef<number | null>(null)

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 backdrop-blur-sm">
      <div
        className="relative flex h-[100dvh] w-full flex-col overflow-hidden sm:h-[min(92vh,860px)] sm:w-auto sm:aspect-[9/16] sm:rounded-3xl"
        style={{ background: slide.bg, transition: "background 600ms ease" }}
      >
        {/* Dekor */}
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-black/15 blur-2xl" />

        {/* Progress */}
        <div className="relative z-20 flex gap-1 px-3 pt-[max(env(safe-area-inset-top),0.75rem)]">
          {slides.map((s, i) => (
            <div key={s.key} className="h-1 flex-1 overflow-hidden rounded-full bg-white/30">
              <div
                className="h-full rounded-full bg-white"
                style={{ width: `${i < index ? 100 : i === index ? (isLast ? 100 : progress * 100) : 0}%` }}
              />
            </div>
          ))}
        </div>

        <div className="relative z-20 flex items-center justify-between px-4 pt-3 text-white">
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-white/80">{title}</span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleSound}
              className="rounded-full p-2 hover:bg-white/15"
              aria-label={soundOn ? "Stäng av ljud" : "Slå på ljud"}
            >
              {soundOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
            {!isLast && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="rounded-full p-2 hover:bg-white/15"
                aria-label={paused ? "Spela" : "Pausa"}
              >
                {paused ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
              </button>
            )}
            <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-white/15" aria-label="Stäng">
              <X className="h-6 w-6" />
            </button>
          </div>
        </div>

        {/* Innehåll */}
        <div key={slide.key} className="relative z-10 flex flex-1 flex-col justify-center px-6 pb-10 text-white sm:px-8">
          {slide.shareNode ? slide.shareNode(shareRef) : slide.content}
        </div>

        {/* Tryckzoner (inte på sista sliden, där finns knappar) */}
        {!slide.shareNode && (
          <>
            <button
              type="button"
              aria-label="Föregående"
              className="absolute inset-y-0 left-0 z-10 w-1/3"
              onPointerDown={() => {
                pressTimer.current = window.setTimeout(() => {
                  holdRef.current = true
                  setPaused(true)
                }, 220)
              }}
              onPointerUp={() => {
                if (pressTimer.current) window.clearTimeout(pressTimer.current)
                if (holdRef.current) {
                  holdRef.current = false
                  setPaused(false)
                } else prev()
              }}
            />
            <button
              type="button"
              aria-label="Nästa"
              className="absolute inset-y-0 right-0 z-10 w-2/3"
              onPointerDown={() => {
                pressTimer.current = window.setTimeout(() => {
                  holdRef.current = true
                  setPaused(true)
                }, 220)
              }}
              onPointerUp={() => {
                if (pressTimer.current) window.clearTimeout(pressTimer.current)
                if (holdRef.current) {
                  holdRef.current = false
                  setPaused(false)
                } else next()
              }}
            />
          </>
        )}

        {slide.shareNode && (
          <div className="relative z-20 flex items-center justify-between gap-3 px-6 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
            <button
              type="button"
              onClick={prev}
              className="inline-flex items-center gap-1 rounded-full bg-white/15 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/25"
            >
              <ChevronLeft className="h-4 w-4" /> Tillbaka
            </button>
            {slide.onShare && (
              <button
                type="button"
                disabled={sharing}
                onClick={async () => {
                  setSharing(true)
                  await slide.onShare?.(shareRef.current)
                  setSharing(false)
                }}
                className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-bold text-black shadow-lg disabled:opacity-60"
              >
                <Share2 className="h-4 w-4" />
                {sharing ? "Skapar bild…" : "Dela"}
              </button>
            )}
          </div>
        )}

        {/* Pilar på desktop */}
        <div className="pointer-events-none absolute inset-y-0 -left-16 hidden items-center sm:flex">
          <button
            type="button"
            onClick={prev}
            disabled={index === 0}
            className="pointer-events-auto rounded-full bg-white/15 p-3 text-white hover:bg-white/25 disabled:opacity-30"
            aria-label="Föregående"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
        </div>
        <div className="pointer-events-none absolute inset-y-0 -right-16 hidden items-center sm:flex">
          <button
            type="button"
            onClick={next}
            disabled={isLast}
            className="pointer-events-auto rounded-full bg-white/15 p-3 text-white hover:bg-white/25 disabled:opacity-30"
            aria-label="Nästa"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  )
}

/** Räknar upp ett tal när sliden visas. */
export function CountUp({
  value,
  decimals = 0,
  duration = 1100,
  prefix = "",
  suffix = "",
  className,
}: {
  value: number
  decimals?: number
  duration?: number
  prefix?: string
  suffix?: string
  className?: string
}) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    let raf = 0
    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - (1 - t) ** 3
      setShown(value * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, duration])
  const text = shown.toFixed(decimals).replace(".", ",")
  return (
    <span className={cn("tabular-nums", className)}>
      {prefix}
      {text}
      {suffix}
    </span>
  )
}

/** Standardlayout för en slide: liten rubrik, stort värde, text under. */
export function SlideBlock({
  kicker,
  children,
  footer,
  delay = 0,
}: {
  kicker: string
  children: ReactNode
  footer?: ReactNode
  delay?: number
}) {
  return (
    <div className="flex flex-col gap-4">
      <div
        className="animate-in fade-in slide-in-from-bottom-3 fill-mode-both text-sm font-bold uppercase tracking-[0.2em] text-white/75 duration-700"
        style={{ animationDelay: `${delay}ms` }}
      >
        {kicker}
      </div>
      <div
        className="animate-in fade-in slide-in-from-bottom-6 fill-mode-both duration-700"
        style={{ animationDelay: `${delay + 200}ms` }}
      >
        {children}
      </div>
      {footer && (
        <div
          className="animate-in fade-in slide-in-from-bottom-4 fill-mode-both text-lg font-medium leading-snug text-white/90 duration-700"
          style={{ animationDelay: `${delay + 900}ms` }}
        >
          {footer}
        </div>
      )}
    </div>
  )
}
