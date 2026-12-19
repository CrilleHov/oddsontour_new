import { formatShortDate } from "@/lib/dates"
import type { WrappedStats } from "@/lib/tour-analytics"

/**
 * Personliga texter för Wrapped: titlar som delas ut unikt, och "moments" –
 * de mest anmärkningsvärda (eller pinsamma) sakerna i varje spelares säsong.
 * Allt med kärlek. Mestadels.
 */

type Base = Omit<WrappedStats, "titel">

/* ------------------------------- hjälpare -------------------------------- */

function hash(s: string) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Väljer en variant deterministiskt per spelare så att alla inte får samma rad. */
export function pick<T>(seed: string, variants: T[]): T {
  return variants[hash(seed) % variants.length]
}

const mp = (v: number) => {
  const r = Math.round(v)
  return r === 0 ? "E" : r > 0 ? `+${r}` : String(r)
}
const slag = (v: number) => {
  const r = Math.round(Math.abs(v) * 10) / 10
  return `${String(r).replace(".", ",")} slag`
}
/** "29 aug" utan avslutande punkt, så att meningen kan fortsätta. */
const dag = (d: string) => formatShortDate(d).replace(/\.$/, "")
const ggr = (n: number) => `${n} gång${n === 1 ? "" : "er"}`

/* -------------------------------- titlar --------------------------------- */

type TitleDef = {
  namn: string
  fit: (s: Base, field: Base[]) => number | null
  text: (s: Base) => string
}

const maxOf = (field: Base[], fn: (b: Base) => number) => Math.max(...field.map(fn))
const minOf = (field: Base[], fn: (b: Base) => number) => Math.min(...field.map(fn))

const TITLES: TitleDef[] = [
  {
    namn: "Seriemördaren",
    fit: (s, f) => (s.vinster >= 2 && s.vinster === maxOf(f, (x) => x.vinster) ? 90 + s.vinster : null),
    text: (s) => `${s.vinster} segrar. Resten av touren var statister i din film.`,
  },
  {
    namn: "Naturbarnet",
    fit: (s) => (s.extra.specialBoter.some((b) => /kiss/i.test(b.regel)) ? 88 : null),
    text: () => "Bötfälld för att ha kissat på golfbanan. Det finns toaletter i klubbhuset. Bara så du vet.",
  },
  {
    namn: "Bötesmagneten",
    fit: (s) => (s.boter > 0 && s.boterRank === 1 ? 86 : null),
    text: (s) => `${s.boter} kr till kassan. Kassören har döpt ett konto efter dig.`,
  },
  {
    namn: "Temperamentet",
    fit: (s) => {
      const b = s.extra.specialBoter.find((x) => /kast/i.test(x.regel))
      return b ? 80 + b.antal * 3 : null
    },
    text: (s) => {
      const b = s.extra.specialBoter.find((x) => /kast/i.test(x.regel))
      return `Bötfälld för att kasta boll ${ggr(b?.antal ?? 1)}. Bollen gjorde inget fel.`
    },
  },
  {
    namn: "Streckkungen",
    fit: (s, f) =>
      s.extra.streck >= 3 && s.extra.streck === maxOf(f, (x) => x.extra.streck) ? 78 + s.extra.streck : null,
    text: (s) => `${s.extra.streck} streck på säsongen. Vissa hål spelade du bara i teorin.`,
  },
  {
    namn: "Fritt fall",
    fit: (s) => {
      const d = s.forraAret ? s.seriePlacering - s.forraAret.seriePlacering : 0
      return d >= 3 ? 72 + d * 3 : null
    },
    text: (s) => `Från #${s.forraAret?.seriePlacering} till #${s.seriePlacering} i grundserien. Fallskärmen låg kvar i bilen.`,
  },
  {
    namn: "Comeback Kid",
    fit: (s) => {
      const d = s.forraAret ? s.forraAret.seriePlacering - s.seriePlacering : 0
      return d >= 3 ? 72 + d * 3 : null
    },
    text: (s) => `Från #${s.forraAret?.seriePlacering} till #${s.seriePlacering}. Vem tränade du med i vintras?`,
  },
  {
    namn: "Lyktan",
    fit: (s) => (s.extra.sistaPlatser >= 2 ? 70 + s.extra.sistaPlatser * 5 : null),
    text: (s) => `Sist ${ggr(s.extra.sistaPlatser)}. Någon måste hålla i lyktan så att resten hittar hem.`,
  },
  {
    namn: "Evig tvåa",
    fit: (s) => (s.extra.andraPlatser >= 2 && s.vinster === 0 ? 74 + s.extra.andraPlatser * 2 : null),
    text: (s) => `Tvåa ${ggr(s.extra.andraPlatser)}, vinster: noll. Silver är bara guld som gav upp.`,
  },
  {
    namn: "Pallkungen",
    fit: (s) => (s.pallsvit >= 3 ? 70 + s.pallsvit * 3 : s.pallplatser >= 4 ? 64 + s.pallplatser : null),
    text: (s) =>
      s.pallsvit >= 3
        ? `${s.pallsvit} raka pallplatser. Pallen borde ta hyra av dig.`
        : `${s.pallplatser} pallplatser. Alltid där, alltid i bild.`,
  },
  {
    namn: "Chokern",
    fit: (s) => {
      const { majorSnitt: m, ovrigaSnitt: o, majorAntal } = s.extra
      return m !== null && o !== null && majorAntal >= 2 && m - o > 0.25 ? 62 + (m - o) * 40 : null
    },
    text: () => "Grym i vanliga tävlingar. I majors: helt borta. Tryck är tydligen inte din grej.",
  },
  {
    namn: "Majormannen",
    fit: (s) => {
      const { majorSnitt: m, ovrigaSnitt: o, majorAntal } = s.extra
      return m !== null && o !== null && majorAntal >= 2 && o - m > 0.25 ? 60 + (o - m) * 40 : null
    },
    text: () => "Medioker i vardagen, monster i majors. Sparar sig till när det räknas.",
  },
  {
    namn: "Fyrans fånge",
    fit: (s) => (s.extra.fjardePlatser >= 2 ? 58 + s.extra.fjardePlatser * 4 : null),
    text: (s) => `Fyra ${ggr(s.extra.fjardePlatser)}. Pallen var en armlängd bort. Varje. Gång.`,
  },
  {
    namn: "Torkan",
    fit: (s) =>
      s.extra.torka.karriarSegrar > 0 && s.extra.torka.tavlingarSedanSeger >= 10
        ? 55 + s.extra.torka.tavlingarSedanSeger
        : null,
    text: (s) =>
      `Senaste segern: ${s.extra.torka.senasteSeger ? dag(s.extra.torka.senasteSeger) + " " + s.extra.torka.senasteSeger.slice(0, 4) : "–"}. ${s.extra.torka.tavlingarSedanSeger} tävlingar sedan dess.`,
  },
  {
    namn: "Väntar fortfarande",
    fit: (s) => (s.extra.torka.karriarSegrar === 0 && s.extra.torka.karriarTavlingar >= 8 ? 66 : null),
    text: (s) => `${s.extra.torka.karriarTavlingar} tävlingar i karriären. Segrar: 0. Men någon gång måste ju vara den första.`,
  },
  {
    namn: "Sommarslöet",
    fit: (s) => {
      const { forstaHalvan: a, andraHalvan: b } = s.extra
      return a !== null && b !== null && b - a > 0.25 ? 58 + (b - a) * 40 : null
    },
    text: () => "Starkt i början, sedan tog semestern över. Formkurvan pekade bara ett håll: neråt.",
  },
  {
    namn: "Höstformen",
    fit: (s) => {
      const { forstaHalvan: a, andraHalvan: b } = s.extra
      return a !== null && b !== null && a - b > 0.25 ? 58 + (a - b) * 40 : null
    },
    text: () => "Seg start, stark avslutning. Synd att säsongen tog slut precis när du vaknade.",
  },
  {
    namn: "Raketen",
    fit: (s) => (s.eloSlut - s.eloStart >= 35 ? 56 + (s.eloSlut - s.eloStart) / 4 : null),
    text: (s) => `+${Math.round(s.eloSlut - s.eloStart)} i Elo. Ingen klättrade som du.`,
  },
  {
    namn: "Berg-och-dalbanan",
    fit: (s, f) =>
      s.tavlingar >= 4 && s.extra.placSpridning === maxOf(f.filter((x) => x.tavlingar >= 4), (x) => x.extra.placSpridning)
        ? 54
        : null,
    text: () => "Ena veckan pall, nästa vecka bland löven. Ingen vet vilken version av dig som dyker upp.",
  },
  {
    namn: "Mr Consistent",
    fit: (s, f) =>
      s.tavlingar >= 4 && s.extra.placSpridning === minOf(f.filter((x) => x.tavlingar >= 4), (x) => x.extra.placSpridning)
        ? 52
        : null,
    text: (s) => `Snittplacering ${s.snittPlac.toFixed(1).replace(".", ",")} och nästan inga svängningar. Stabil som en Volvo.`,
  },
  {
    namn: "Turisten",
    fit: (s) => (s.tavlingar <= s.tavlingarTotalt / 2 ? 50 : null),
    text: (s) => `${s.tavlingar} av ${s.tavlingarTotalt} tävlingar. Kom, såg, åkte hem.`,
  },
  {
    namn: "Järnmannen",
    fit: (s) => (s.tavlingar === s.tavlingarTotalt && s.tavlingar >= 5 ? 40 : null),
    text: () => "Spelade varenda tävling. Ingen ursäkt, ingen sjukanmälan. Respekt.",
  },
]

const FALLBACKS: Array<{ namn: string; text: string }> = [
  { namn: "Mellanmjölken", text: "Inte bäst, inte sämst. Precis där ingen tittar." },
  { namn: "Statisten", text: "Fanns med på bild hela säsongen. Lite som en kon på fairway." },
  { namn: "Kämpen", text: "Ett år av slit, svett och ett och annat birdie." },
  { namn: "Mr Medel", text: "Statistiskt sett helt genomsnittlig. Det är också en talang." },
]

export function assignTitles(field: Base[]): Map<string, { namn: string; beskrivning: string }> {
  const out = new Map<string, { namn: string; beskrivning: string }>()
  const champion = field.find((s) => s.mastare)
  if (champion) {
    out.set(champion.spelare, {
      namn: "Årets mästare",
      beskrivning: "Ingen kan ta det här ifrån dig. Gravyren är beställd, egot likaså.",
    })
  }

  const candidates: Array<{ spelare: string; t: TitleDef; score: number }> = []
  for (const s of field) {
    if (out.has(s.spelare)) continue
    for (const t of TITLES) {
      const score = t.fit(s, field)
      if (score !== null) candidates.push({ spelare: s.spelare, t, score })
    }
  }
  candidates.sort((a, b) => b.score - a.score)
  const used = new Set<string>()
  for (const c of candidates) {
    if (out.has(c.spelare) || used.has(c.t.namn)) continue
    const s = field.find((x) => x.spelare === c.spelare)!
    out.set(c.spelare, { namn: c.t.namn, beskrivning: c.t.text(s) })
    used.add(c.t.namn)
  }
  let i = 0
  for (const s of field) {
    if (!out.has(s.spelare)) {
      const f = FALLBACKS[i++ % FALLBACKS.length]
      out.set(s.spelare, { namn: f.namn, beskrivning: f.text })
    }
  }
  return out
}

/* ------------------------------- moments --------------------------------- */

export type Moment = {
  key: string
  tone: "roast" | "hype"
  score: number
  emoji: string
  kicker: string
  headline: string
  body: string
  /** Kort version för sammanfattningskortet */
  oneLiner: string
}

function ruleLine(regel: string, antal: number, seed: string) {
  if (/kiss/i.test(regel))
    return pick(seed, [
      "Det finns toaletter i klubbhuset. Och buskar. Och självbehärskning.",
      "Naturen kallade och du svarade. Tyvärr mitt på banan.",
    ])
  if (/kast/i.test(regel))
    return pick(seed, [
      `${antal === 1 ? "En boll" : `${antal} bollar`} fick betala för dina misstag. Bollen gjorde inget fel.`,
      "Golf är ett lugnt spel, sa ingen som spelat med dig.",
    ])
  if (/anonym/i.test(regel))
    return pick(seed, [
      "Så anonym att ingen märkte att du var där. Böteskassan märkte.",
      "Spelade som ett spöke. Betalade som en levande.",
    ])
  if (/bira|öl/i.test(regel)) return "Prioriteringar. Vi förstår dem. Vi dömer dem ändå."
  return "Regeln finns av en anledning. Den anledningen är du."
}

export function buildMoments(s: WrappedStats): Moment[] {
  const e = s.extra
  const m: Moment[] = []
  const seed = (k: string) => `${s.spelare}-${s.year}-${k}`

  // ROASTS
  if (e.samstaRel && e.samstaRel.rel >= 3) {
    const r = e.samstaRel
    m.push({
      key: "morker",
      tone: "roast",
      score: 50 + r.rel * 4,
      emoji: "🌑",
      kicker: "Årets mörkaste stund",
      headline: mp(r.motPar),
      body: `${r.bana ?? "Okänd bana"}, ${dag(r.datum)}: ${slag(r.rel)} sämre än fältets snitt – plats ${r.placering} av ${r.antal}. ${pick(seed("morker"), [
        "Vi har raderat bilderna.",
        "Scorekortet ligger förseglat i ett kassaskåp.",
        "Några kallar det en dålig dag. Vi kallar det ett avsnitt.",
        "Banan har fortfarande mardrömmar.",
      ])}`,
      oneLiner: `${mp(r.motPar)} på ${r.bana ?? "en bana vi inte nämner"}`,
    })
  }

  if (e.sistaPlatser >= 1) {
    m.push({
      key: "jumbo",
      tone: "roast",
      score: 52 + e.sistaPlatser * 14,
      emoji: "🔦",
      kicker: "Jumbo-statistik",
      headline: `${e.sistaPlatser}× sist`,
      body:
        e.sistaPlatser === 1
          ? pick(seed("jumbo"), [
              "En gång sist. Det räcker för att alla minns det.",
              "Bara en jumboplats. Men den satt.",
            ])
          : `${ggr(e.sistaPlatser)} sist i fältet. ${pick(seed("jumbo"), [
              "Lyktan är din. Ta hand om den.",
              "Någon måste ju vara det. Du tog ansvar.",
              "Det är inte en slump längre, det är en roll.",
            ])}`,
      oneLiner: `${e.sistaPlatser}× sist i fältet`,
    })
  }

  if (e.slagenAvJumbon && e.slagenAvJumbon.ganger >= 2) {
    m.push({
      key: "slagenavjumbon",
      tone: "roast",
      score: 36 + e.slagenAvJumbon.ganger * 8 + s.seriePlacering,
      emoji: "🫠",
      kicker: "Det här gör ont",
      headline: `${e.slagenAvJumbon.ganger} gånger`,
      body: `slutade seriens jumbo, ${e.slagenAvJumbon.spelare}, före dig. ${pick(seed("jumbon"), [
        "Läs den meningen en gång till.",
        "Vi lämnar det där.",
        `${e.slagenAvJumbon.spelare} pratar fortfarande om det.`,
      ])}`,
      oneLiner: `Slagen av jumbon ${e.slagenAvJumbon.ganger} ggr`,
    })
  }

  if (e.karriarNemesis) {
    const n = e.karriarNemesis
    const ratio = n.forlorat / (n.vunnit + n.forlorat)
    if (ratio >= 0.62) {
      m.push({
        key: "agare",
        tone: "roast",
        score: 40 + ratio * 45,
        emoji: "🔑",
        kicker: "Sedan du började på touren",
        headline: `${n.vunnit}–${n.forlorat}`,
        body: `mot ${n.spelare}. ${pick(seed("agare"), [
          "Det är inte en rivalitet. Det är ett ägarförhållande.",
          `${n.spelare} har en egen hylla för dina skalper.`,
          "Någon borde stoppa matchen. Den har pågått i flera år.",
        ])}`,
        oneLiner: `${n.vunnit}–${n.forlorat} mot ${n.spelare} i karriären`,
      })
    }
  }

  if (e.torka.karriarSegrar > 0 && e.torka.tavlingarSedanSeger >= 8 && s.vinster === 0) {
    m.push({
      key: "torka",
      tone: "roast",
      score: 40 + e.torka.tavlingarSedanSeger * 1.5,
      emoji: "🏜️",
      kicker: "Segertorkan",
      headline: `${e.torka.tavlingarSedanSeger} tävlingar`,
      body: `sedan din senaste seger (${e.torka.senasteSeger ? dag(e.torka.senasteSeger) + " " + e.torka.senasteSeger.slice(0, 4) : "–"}). ${pick(seed("torka"), [
        "Pokalen undrar om du lever.",
        "Det var en annan tid. Andra frisyrer.",
        "Vi börjar glömma hur du ser ut när du jublar.",
      ])}`,
      oneLiner: `${e.torka.tavlingarSedanSeger} tävlingar utan seger`,
    })
  }

  if (e.torka.karriarSegrar === 0 && e.torka.karriarTavlingar >= 6) {
    m.push({
      key: "nollan",
      tone: "roast",
      score: 60,
      emoji: "🥚",
      kicker: "Karriärsegrar",
      headline: "0",
      body: `på ${e.torka.karriarTavlingar} tävlingar. Statistiskt borde det ha hänt av ren tur vid det här laget.`,
      oneLiner: `0 segrar på ${e.torka.karriarTavlingar} försök`,
    })
  }

  if (e.streckMax && e.streckMax.antal >= 3) {
    m.push({
      key: "streck",
      tone: "roast",
      score: 54 + e.streckMax.antal * 4,
      emoji: "✏️",
      kicker: "Streck på en och samma runda",
      headline: `${e.streckMax.antal} streck`,
      body: `${e.streckMax.datum ? dag(e.streckMax.datum) + ": " : ""}${pick(seed("streck"), [
        `${e.streckMax.antal} hål där bollen bara… upphörde att existera.`,
        "Det är inte golf längre, det är en vandring med en klubba.",
        "Scorekortet såg ut som ett streckspel på Bingolotto.",
      ])}`,
      oneLiner: `${e.streckMax.antal} streck på en runda`,
    })
  } else if (e.streck >= 3) {
    m.push({
      key: "streck",
      tone: "roast",
      score: 45 + e.streck * 2,
      emoji: "✏️",
      kicker: "Streck under säsongen",
      headline: `${e.streck} streck`,
      body: "Varje streck en liten tragedi. Tillsammans en hel opera.",
      oneLiner: `${e.streck} streck på säsongen`,
    })
  }

  for (const b of e.specialBoter) {
    m.push({
      key: `regel-${b.regel}`,
      tone: "roast",
      score: /kiss/i.test(b.regel) ? 95 : /kast/i.test(b.regel) ? 80 + b.antal * 3 : /anonym/i.test(b.regel) ? 48 : 62,
      emoji: /kiss/i.test(b.regel) ? "🚽" : /kast/i.test(b.regel) ? "😤" : /anonym/i.test(b.regel) ? "👻" : "🧾",
      kicker: "Bötfälld för",
      headline: b.regel,
      body: `${b.antal > 1 ? `${b.antal} gånger, ` : ""}${b.belopp} kr. ${ruleLine(b.regel, b.antal, seed(b.regel))}`,
      oneLiner: `Bötfälld: ${b.regel.toLowerCase()}`,
    })
  }

  const { majorSnitt: ms, ovrigaSnitt: os } = e
  if (ms !== null && os !== null && e.majorAntal >= 2 && ms - os > 0.25) {
    m.push({
      key: "choke",
      tone: "roast",
      score: 48 + (ms - os) * 60,
      emoji: "😰",
      kicker: "När det gällde som mest",
      headline: "Majors: 📉",
      body: `I vanliga tävlingar slog du ${Math.round((1 - os) * 100)} % av fältet. I majors: ${Math.round((1 - ms) * 100)} %. ${pick(seed("choke"), [
        "Trycket satt någonstans. Troligen i armarna.",
        "Stora scenen, små slag.",
      ])}`,
      oneLiner: "Försvann i majors",
    })
  }

  if (e.forstaHalvan !== null && e.andraHalvan !== null && e.andraHalvan - e.forstaHalvan > 0.25) {
    m.push({
      key: "dyk",
      tone: "roast",
      score: 44 + (e.andraHalvan - e.forstaHalvan) * 60,
      emoji: "📉",
      kicker: "Formkurvan",
      headline: "Nedförsbacke",
      body: `Första halvan slog du ${Math.round((1 - e.forstaHalvan) * 100)} % av fältet. Andra halvan ${Math.round((1 - e.andraHalvan) * 100)} %. ${pick(seed("dyk"), [
        "Någon glömde ladda batteriet efter midsommar.",
        "Det började så lovande…",
      ])}`,
      oneLiner: "Formen dog efter midsommar",
    })
  }

  if (s.forraAret && s.seriePlacering - s.forraAret.seriePlacering >= 2) {
    const d = s.seriePlacering - s.forraAret.seriePlacering
    m.push({
      key: "fall",
      tone: "roast",
      score: 42 + d * 7,
      emoji: "🪂",
      kicker: `Jämfört med ${s.year - 1}`,
      headline: `#${s.forraAret.seriePlacering} → #${s.seriePlacering}`,
      body: pick(seed("fall"), [
        `Ner ${d} placeringar. Det kallas inte en svacka, det kallas en trend.`,
        `${d} placeringar sämre. Vi skyller på utrustningen.`,
      ]),
      oneLiner: `Föll från #${s.forraAret.seriePlacering} till #${s.seriePlacering}`,
    })
  }

  if (s.bastaRunda && s.bastaRunda.motPar >= 3) {
    m.push({
      key: "bastaover",
      tone: "roast",
      score: 50 + s.bastaRunda.motPar * 2,
      emoji: "🤏",
      kicker: "Lite perspektiv",
      headline: mp(s.bastaRunda.motPar),
      body: "Det här var din BÄSTA runda i år. Låt det sjunka in en stund.",
      oneLiner: `Bästa runda: ${mp(s.bastaRunda.motPar)}`,
    })
  }

  if (e.treaPlatser >= 3 && s.vinster === 0 && e.andraPlatser === 0) {
    m.push({
      key: "brons",
      tone: "roast",
      score: 52 + e.treaPlatser * 4,
      emoji: "🥉",
      kicker: "Bronsets mästare",
      headline: `${e.treaPlatser}× trea`,
      body: pick(seed("brons"), [
        "Aldrig tvåa, aldrig etta. Bara trea. Som en prenumeration.",
        "Du har hittat din plats på pallen. Den lägsta.",
      ]),
      oneLiner: `Trea ${ggr(e.treaPlatser)}, aldrig bättre`,
    })
  }

  if (e.fjardePlatser >= 2) {
    m.push({
      key: "fyra",
      tone: "roast",
      score: 42 + e.fjardePlatser * 6,
      emoji: "4️⃣",
      kicker: "Nästan",
      headline: `${e.fjardePlatser}× fyra`,
      body: "En plats från pallen. Igen. Och igen.",
      oneLiner: `Fyra ${ggr(e.fjardePlatser)}`,
    })
  }

  if (e.samstaBana && e.samstaBana.snittPlac >= Math.max(5, e.fullFalt * 0.6)) {
    m.push({
      key: "hatbana",
      tone: "roast",
      score: 38 + e.samstaBana.snittPlac * 2,
      emoji: "⛳",
      kicker: "Banan som hatar dig",
      headline: e.samstaBana.bana,
      body: `Snittplacering ${e.samstaBana.snittPlac.toFixed(1).replace(".", ",")}. ${pick(seed("hatbana"), [
        "Kanske dags att be om ursäkt till greenkeepern.",
        "Ni två borde nog gå i parterapi.",
      ])}`,
      oneLiner: `Hatar ${e.samstaBana.bana}`,
    })
  }

  // HYPE
  if (e.bastaRel && e.bastaRel.rel <= -2.5) {
    const r = e.bastaRel
    m.push({
      key: "ljus",
      tone: "hype",
      score: 40 + Math.abs(r.rel) * 5,
      emoji: "🔥",
      kicker: "Årets ljusglimt",
      headline: mp(r.motPar),
      body: `${r.bana ?? ""}, ${dag(r.datum)}: ${slag(r.rel)} bättre än fältets snitt. ${pick(seed("ljus"), [
        "Den dagen var du ospelbar.",
        "Ingen förstod vad som hände. Inte du heller.",
      ])}`,
      oneLiner: `${mp(r.motPar)} – ${slag(r.rel)} bättre än fältet`,
    })
  }

  if (ms !== null && os !== null && e.majorAntal >= 2 && os - ms > 0.25) {
    m.push({
      key: "major",
      tone: "hype",
      score: 45 + (os - ms) * 60,
      emoji: "💎",
      kicker: "När det gällde som mest",
      headline: "Majors: 📈",
      body: `I majors slog du ${Math.round((1 - ms) * 100)} % av fältet, mot ${Math.round((1 - os) * 100)} % annars. Big game player.`,
      oneLiner: "Levererade i majors",
    })
  }

  if (e.forstaHalvan !== null && e.andraHalvan !== null && e.forstaHalvan - e.andraHalvan > 0.25) {
    m.push({
      key: "lyft",
      tone: "hype",
      score: 40 + (e.forstaHalvan - e.andraHalvan) * 60,
      emoji: "📈",
      kicker: "Formkurvan",
      headline: "Uppförsbacke",
      body: `Från ${Math.round((1 - e.forstaHalvan) * 100)} % slagna motståndare första halvan till ${Math.round((1 - e.andraHalvan) * 100)} % andra. Nästa år är ditt.`,
      oneLiner: "Stark avslutning på säsongen",
    })
  }

  if (s.forraAret && s.forraAret.seriePlacering - s.seriePlacering >= 2) {
    const d = s.forraAret.seriePlacering - s.seriePlacering
    m.push({
      key: "klattring",
      tone: "hype",
      score: 40 + d * 7,
      emoji: "🧗",
      kicker: `Jämfört med ${s.year - 1}`,
      headline: `#${s.forraAret.seriePlacering} → #${s.seriePlacering}`,
      body: `Upp ${d} placeringar. Vintern användes väl.`,
      oneLiner: `Klättrade från #${s.forraAret.seriePlacering} till #${s.seriePlacering}`,
    })
  }

  return m.sort((a, b) => b.score - a.score)
}

/** Väljer vilka moments som får egna slides: de vassaste roastarna och bästa hypen. */
export function selectMoments(all: Moment[], titleName: string) {
  const roasts = all.filter((x) => x.tone === "roast").slice(0, 3)
  const hype = all.filter((x) => x.tone === "hype").slice(0, roasts.length >= 3 ? 1 : 2)
  void titleName
  return { roasts, hype, topRoast: roasts[0] ?? null }
}

/* ---------------------- varierade texter för standardslides ---------------------- */

export function lines(s: WrappedStats) {
  const seed = (k: string) => `${s.spelare}-${s.year}-${k}`
  const missed = s.tavlingarTotalt - s.tavlingar
  const diff = s.forraAret ? s.forraAret.seriePlacering - s.seriePlacering : null
  const e = s.extra

  const intro = pick(seed("intro"), [
    "Det här var din säsong. Vissa delar är svåra att titta på.",
    "Luta dig tillbaka. Eller förbered dig. Det beror lite på.",
    "Vi har gått igenom varje scorekort. Varje. Enda.",
    "Din säsong, berättad av siffror som inte ljuger.",
  ])

  const tavlingar =
    missed === 0
      ? pick(seed("tav"), ["Varenda tävling. Inte en enda ursäkt.", "Full närvaro. Mamma är stolt."])
      : missed >= s.tavlingarTotalt / 2
        ? pick(seed("tav"), [
            `Missade ${missed} av ${s.tavlingarTotalt}. Var du ens medlem i år?`,
            `${missed} tävlingar utan dig. Vi lade märke till det. Typ.`,
          ])
        : pick(seed("tav"), [
            `av ${s.tavlingarTotalt}. Livet kom emellan ${ggr(missed)}. Vi säger inget.`,
            `av ${s.tavlingarTotalt}. ${missed} frånvaro – "jobbet", antar vi.`,
          ])

  const serie =
    s.seriePlacering === 1
      ? "Grundseriens etta. Det säger allt."
      : s.seriePlacering === s.serieAntal
        ? pick(seed("serie"), [
            "Sist i grundserien. Någon måste ju vara det, och du tog uppdraget på allvar.",
            "Sist. Men tänk på det som att du har mest utvecklingspotential av alla.",
          ])
        : diff === null
          ? "Första säsongen på touren – välkommen!"
          : diff > 0
            ? `Upp ${diff} placering${diff === 1 ? "" : "ar"} från ${s.year - 1}. 📈`
            : diff < 0
              ? pick(seed("serie2"), [
                  `Ner ${-diff} från ${s.year - 1}. Kurvan pekar åt fel håll.`,
                  `${-diff} placering${diff === -1 ? "" : "ar"} sämre än ${s.year - 1}. Vi skyller på vädret.`,
                ])
              : `Exakt samma som ${s.year - 1}. Stabilt. Eller stillastående.`

  const nollSegrar =
    e.torka.karriarSegrar === 0
      ? `Noll i karriären också, på ${e.torka.karriarTavlingar} försök.`
      : e.torka.senasteSeger
        ? `Senaste segern: ${dag(e.torka.senasteSeger)} ${e.torka.senasteSeger.slice(0, 4)}. ${e.torka.tavlingarSedanSeger} tävlingar sedan.`
        : ""

  const slagAndel =
    s.slagAndel >= 0.65
      ? pick(seed("slag"), ["Fruktad. På riktigt.", "Motståndarna såg ditt namn på startlistan och suckade."])
      : s.slagAndel >= 0.5
        ? pick(seed("slag"), ["Övre halvan. Godkänt.", "Mer vinst än förlust. Vi tar det."])
        : s.slagAndel >= 0.35
          ? pick(seed("slag"), ["Mest förluster, men inte hopplöst.", "Du var den andra spelade mot för att må bättre."])
          : pick(seed("slag"), [
              "Du var de andras favoritmotståndare. Inte på ett bra sätt.",
              "Motståndarna tackar för de enkla poängen.",
            ])

  const special = e.specialBoter.filter((b) => !/anonym/i.test(b.regel))
  const boter =
    s.boter === 0
      ? "Inte en krona. Antingen ett helgon eller väldigt bra på att inte åka fast."
      : `${s.boterRank === 1 ? "Mest av alla. Kassören tackar och bockar. 🍻" : `Plats ${s.boterRank} på böteslistan.`}${
          special.length
            ? ` Höjdpunkten: "${special[0].regel}". Vi ställer inga följdfrågor.`
            : e.streck > 0
              ? ` Varav ${e.streck} streck. Bollen hittade aldrig hem.`
              : ""
        }`

  const eloDiff = Math.round(s.eloSlut - s.eloStart)
  const elo =
    eloDiff >= 25
      ? "Rankingen pekar uppåt. Motståndarna har noterat."
      : eloDiff <= -25
        ? pick(seed("elo"), ["Rankingen rasade. Som en pinne i vattnet.", "Elo-poäng försvann i en takt som oroar ekonomer."])
        : "I stort sett där du började. Stabilt, eller stillastående – du väljer."

  return { intro, tavlingar, serie, nollSegrar, slagAndel, boter, elo }
}
