"use client"

import { domToBlob } from "modern-screenshot"
import { toast } from "sonner"

/**
 * Gör en PNG av ett DOM-element och delar den via telefonens delningsmeny
 * (Instagram, Messenger …) om det stöds – annars laddas den ner.
 */
export async function shareElementAsImage(
  node: HTMLElement | null,
  filename: string,
  title = "Odds on Tour"
) {
  if (!node) return
  try {
    const blob = await domToBlob(node, { scale: 2, type: "image/png" })
    if (!blob) throw new Error("Kunde inte skapa bild")

    const file = new File([blob], filename, { type: "image/png" })
    const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }

    if (nav.share && nav.canShare?.({ files: [file] })) {
      try {
        await nav.share({ files: [file], title })
        return
      } catch (err) {
        // Avbruten delning är inget fel
        if ((err as Error)?.name === "AbortError") return
      }
    }

    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 2000)
    toast.success("Bilden är nedladdad")
  } catch {
    toast.error("Kunde inte skapa bilden")
  }
}
