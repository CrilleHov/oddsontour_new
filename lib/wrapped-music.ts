"use client"

/**
 * Bakgrundsmusik till Wrapped.
 *
 * Finns public/audio/wrapped.mp3 spelas den i loop. Annars genereras ett
 * lugnt lo-fi-beat direkt i webbläsaren med Web Audio – inga ljudfiler och
 * inga licenser. start() måste anropas direkt i ett klick (mobilernas krav).
 */

const BPM = 86
const STEP = 60 / BPM / 4 // sextondel
const MASTER_VOLUME = 0.42

// Am7 – Fmaj7 – Cmaj7 – G6, i Hz
const CHORDS = [
  [220.0, 261.63, 329.63, 392.0],
  [174.61, 220.0, 261.63, 329.63],
  [130.81, 164.81, 196.0, 246.94],
  [196.0, 246.94, 293.66, 329.63],
]
const BASS = [110.0, 87.31, 65.41, 98.0]
const MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 659.25, 587.33, 523.25] // A-moll pentaton

class WrappedMusic {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private delay: DelayNode | null = null
  private timer: number | null = null
  private nextTime = 0
  private step = 0
  private audio: HTMLAudioElement | null = null
  private noise: AudioBuffer | null = null
  private _muted = false
  private playing = false
  private listeners = new Set<(m: boolean) => void>()

  get muted() {
    return this._muted
  }

  get active() {
    return this.playing
  }

  onMuteChange(fn: (m: boolean) => void) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  /** Anropas synkront i ett klick. */
  start() {
    if (this.playing) return
    this.playing = true
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      this.ctx = this.ctx ?? new Ctx()
      void this.ctx.resume()
    } catch {
      this.ctx = null
    }

    // Försök med egen ljudfil först
    const audio = new Audio("/audio/wrapped.mp3")
    audio.loop = true
    audio.volume = this._muted ? 0 : 0.6
    this.audio = audio
    audio
      .play()
      .then(() => {
        if (!this.playing) audio.pause()
      })
      .catch(() => {
        this.audio = null
        if (this.playing) this.startSynth()
      })
  }

  stop() {
    this.playing = false
    if (this.audio) {
      this.audio.pause()
      this.audio = null
    }
    if (this.timer !== null) {
      window.clearInterval(this.timer)
      this.timer = null
    }
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime
      this.master.gain.cancelScheduledValues(t)
      this.master.gain.setValueAtTime(this.master.gain.value, t)
      this.master.gain.linearRampToValueAtTime(0, t + 0.4)
      const master = this.master
      window.setTimeout(() => master.disconnect(), 600)
      this.master = null
    }
  }

  setMuted(m: boolean) {
    this._muted = m
    if (this.audio) this.audio.volume = m ? 0 : 0.6
    if (this.ctx && this.master) {
      const t = this.ctx.currentTime
      this.master.gain.cancelScheduledValues(t)
      this.master.gain.setValueAtTime(this.master.gain.value, t)
      this.master.gain.linearRampToValueAtTime(m ? 0 : MASTER_VOLUME, t + 0.3)
    }
    this.listeners.forEach((fn) => fn(m))
  }

  /* ------------------------------ syntes ------------------------------ */

  private startSynth() {
    const ctx = this.ctx
    if (!ctx) return

    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -18
    comp.ratio.value = 3
    const master = ctx.createGain()
    master.gain.value = 0
    master.gain.linearRampToValueAtTime(this._muted ? 0 : MASTER_VOLUME, ctx.currentTime + 2.5)
    // Varm lo-fi-ton: rulla av diskanten
    const tone = ctx.createBiquadFilter()
    tone.type = "lowpass"
    tone.frequency.value = 5200
    master.connect(tone).connect(comp).connect(ctx.destination)

    const delay = ctx.createDelay(1)
    delay.delayTime.value = STEP * 3
    const fb = ctx.createGain()
    fb.gain.value = 0.32
    const wet = ctx.createGain()
    wet.gain.value = 0.35
    delay.connect(fb).connect(delay)
    delay.connect(wet).connect(master)

    this.master = master
    this.delay = delay
    this.noise = this.makeNoise(ctx)
    this.step = 0
    this.nextTime = ctx.currentTime + 0.1

    const schedule = () => {
      if (!this.ctx) return
      while (this.nextTime < this.ctx.currentTime + 0.15) {
        this.playStep(this.step, this.nextTime)
        // Lätt swing på udda sextondelar
        this.nextTime += STEP * (this.step % 2 === 0 ? 1.12 : 0.88)
        this.step = (this.step + 1) % 64
      }
    }
    schedule()
    this.timer = window.setInterval(schedule, 25)
  }

  private makeNoise(ctx: AudioContext) {
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    return buf
  }

  private playStep(step: number, t: number) {
    const bar = Math.floor(step / 16)
    const s = step % 16

    if (s === 0) this.pad(CHORDS[bar], t, STEP * 16)
    if (s === 0 || s === 10) this.bass(BASS[bar], t, STEP * (s === 0 ? 6 : 4))
    if (s === 0 || s === 7 || s === 10) this.kick(t, s === 7 ? 0.5 : 0.9)
    if (s === 4 || s === 12) this.snare(t)
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.07 : 0.04)

    // Sparsam melodi med eko, varierar mellan takterna
    const pattern = [0, 3, 6, 11, 14]
    if (pattern.includes(s) && (bar + s) % 3 !== 0) {
      const note = MELODY[(bar * 3 + s) % MELODY.length]
      this.pluck(note, t)
    }
  }

  private envGain(t: number, attack: number, peak: number, release: number) {
    const ctx = this.ctx!
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + release)
    return g
  }

  private pad(freqs: number[], t: number, dur: number) {
    const ctx = this.ctx!
    const filter = ctx.createBiquadFilter()
    filter.type = "lowpass"
    filter.frequency.setValueAtTime(900, t)
    filter.frequency.linearRampToValueAtTime(1500, t + dur / 2)
    filter.frequency.linearRampToValueAtTime(900, t + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.06, t + 0.6)
    g.gain.setValueAtTime(0.06, t + dur - 0.4)
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.2)
    filter.connect(g).connect(this.master!)
    for (const f of freqs) {
      for (const detune of [-7, 7]) {
        const o = ctx.createOscillator()
        o.type = "sawtooth"
        o.frequency.value = f
        o.detune.value = detune
        o.connect(filter)
        o.start(t)
        o.stop(t + dur + 0.3)
      }
    }
  }

  private bass(f: number, t: number, dur: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = "triangle"
    o.frequency.value = f
    const g = this.envGain(t, 0.02, 0.22, dur)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + dur + 0.1)
  }

  private kick(t: number, vel: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = "sine"
    o.frequency.setValueAtTime(140, t)
    o.frequency.exponentialRampToValueAtTime(45, t + 0.12)
    const g = this.envGain(t, 0.005, 0.55 * vel, 0.28)
    o.connect(g).connect(this.master!)
    o.start(t)
    o.stop(t + 0.35)
  }

  private snare(t: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const bp = ctx.createBiquadFilter()
    bp.type = "bandpass"
    bp.frequency.value = 1800
    bp.Q.value = 0.8
    const g = this.envGain(t, 0.004, 0.18, 0.18)
    src.connect(bp).connect(g).connect(this.master!)
    src.start(t)
    src.stop(t + 0.25)
  }

  private hat(t: number, vel: number) {
    const ctx = this.ctx!
    const src = ctx.createBufferSource()
    src.buffer = this.noise
    const hp = ctx.createBiquadFilter()
    hp.type = "highpass"
    hp.frequency.value = 7000
    const g = this.envGain(t, 0.002, vel, 0.05)
    src.connect(hp).connect(g).connect(this.master!)
    src.start(t, Math.random() * 0.5)
    src.stop(t + 0.08)
  }

  private pluck(f: number, t: number) {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.type = "triangle"
    o.frequency.value = f
    const g = this.envGain(t, 0.008, 0.07, 0.35)
    o.connect(g)
    g.connect(this.master!)
    if (this.delay) g.connect(this.delay)
    o.start(t)
    o.stop(t + 0.45)
  }
}

let instance: WrappedMusic | null = null

export function wrappedMusic() {
  if (!instance) instance = new WrappedMusic()
  return instance
}
