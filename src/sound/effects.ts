/** Every sound effect is a few oscillators and some filtered noise, made on the spot. */

/** Sounds that keep going until you stop them. Call set(0..1) every frame with how close or fast the thing is. */
export type LoopName = 'plane' | 'cart' | 'roll' | 'fuse' | 'gate' | 'vent' | 'windmill' | 'river'
/** Sounds for the obstacles on holes 4 to 8, each with matching particles. See Show.play in vfx.ts. */
export type EffectName = 'plane-drop' | 'plane-catch' | 'geyser' | 'geyser-warn' | 'cart-bump' | 'cart-board' | 'magic-door' | 'magic-arrive' | 'gate-open' | 'gate-close' | 'pinball' | 'flipper' | 'coin'

interface Tone { f: number; to?: number; dur: number; vol: number; type?: OscillatorType; at?: number; attack?: number }
interface Hiss { f: number; to?: number; q?: number; dur: number; vol: number; type?: BiquadFilterType; at?: number; attack?: number }
interface Loop { gain: GainNode; set(level: number, now: number): void; level: number; idle: number; stop(): void }

/** A cheerful scale for sparkles and bumpers, so quick hits make little tunes. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]
const note = (base: number, i: number) => base * 2 ** (SCALE[Math.min(SCALE.length - 1, Math.max(0, i))] / 12)

export class Effects {
  private noise: AudioBuffer
  private loops = new Map<LoopName, Loop>()
  private combo = 0
  private comboT = 0
  private last = new Map<string, number>()

  constructor(private c: AudioContext, private dry: AudioNode, private wet: AudioNode, private duck: (to: number, hold: number) => void) {
    const n = c.sampleRate * 2
    this.noise = c.createBuffer(1, n, c.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  }

  private send(g: AudioNode, echo: number) {
    g.connect(this.dry)
    if (echo) {
      const e = this.c.createGain()
      e.gain.value = echo
      g.connect(e).connect(this.wet)
    }
  }
  private shape(g: GainNode, t: number, vol: number, dur: number, attack: number) {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0006, t + Math.max(dur, attack + 0.01))
  }
  private tone(o: Tone, echo = 0) {
    const { c } = this, t = c.currentTime + (o.at ?? 0), s = c.createOscillator(), g = c.createGain()
    s.type = o.type ?? 'sine'
    s.frequency.setValueAtTime(o.f, t)
    if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + o.dur)
    this.shape(g, t, o.vol, o.dur, o.attack ?? 0.004)
    s.connect(g)
    this.send(g, echo)
    s.start(t)
    s.stop(t + o.dur + 0.03)
  }
  private hiss(o: Hiss, echo = 0) {
    const { c } = this, t = c.currentTime + (o.at ?? 0), s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise
    s.loop = true
    f.type = o.type ?? 'bandpass'
    f.frequency.setValueAtTime(o.f, t)
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + o.dur)
    f.Q.value = o.q ?? 1
    this.shape(g, t, o.vol, o.dur, o.attack ?? 0.002)
    s.connect(f).connect(g)
    this.send(g, echo)
    s.start(t, Math.random() * 1.5)
    s.stop(t + o.dur + 0.03)
  }
  /** A struck bar: warm, tuned and short. */
  private bar(f: number, vol: number, dur = 0.5, at = 0, echo = 0.25) {
    this.tone({ f, dur, vol, at }, echo)
    this.tone({ f: f * 3.93, dur: dur * 0.25, vol: vol * 0.25, at })
  }
  private bell(f: number, vol: number, dur = 0.9, at = 0) {
    this.tone({ f, dur, vol, at }, 0.45)
    this.tone({ f: f * 2.76, dur: dur * 0.4, vol: vol * 0.28, at }, 0.3)
  }
  /** Stops a fast rattle of hits from piling up into a buzz. */
  private soon(k: string, gap: number) {
    const t = this.c.currentTime
    if (t - (this.last.get(k) ?? -9) < gap) return true
    this.last.set(k, t)
    return false
  }

  /* -------------------------------------------------------------- the ball */
  putt(p: number) {
    this.tone({ f: 1150 + p * 350, to: 480, dur: 0.05, vol: 0.2 + p * 0.22, type: 'triangle' })
    this.tone({ f: 340 + p * 60, to: 150, dur: 0.11, vol: 0.28 + p * 0.3 }, 0.08)
    this.hiss({ f: 3200, dur: 0.03, vol: 0.2 + p * 0.3 })
    if (p > 0.55) this.hiss({ f: 500, to: 1900, dur: 0.32, vol: (p - 0.4) * 0.26, attack: 0.05, q: 1.4 })
  }
  wall(p: number) {
    if (this.soon('wall', 0.035)) return
    const v = Math.min(1, p / 8), k = 0.94 + Math.random() * 0.12
    this.tone({ f: (620 + v * 200) * k, to: 330 * k, dur: 0.07, vol: 0.08 + v * 0.26, type: 'triangle' }, 0.12)
    this.tone({ f: 210 * k, to: 110, dur: 0.1, vol: v * 0.4 })
    this.hiss({ f: 2100, q: 1.4, dur: 0.035, vol: 0.05 + v * 0.3 })
  }
  bumper() {
    const t = this.c.currentTime
    this.combo = t - this.comboT < 1.6 ? this.combo + 1 : 0
    this.comboT = t
    this.tone({ f: 170, to: 430, dur: 0.1, vol: 0.4 })
    this.tone({ f: 430, to: 250, dur: 0.26, vol: 0.26, at: 0.09 }, 0.15)
    this.bar(note(523, this.combo + 2), 0.26, 0.45, 0.01)
  }
  land(p: number, where: 'grass' | 'sand' = 'grass') {
    if (this.soon('land', 0.05)) return
    const v = Math.min(1, p / 7)
    if (where === 'sand') return this.hiss({ f: 1100, to: 420, dur: 0.24, vol: 0.12 + v * 0.35, type: 'lowpass' })
    this.tone({ f: 190, to: 66, dur: 0.13, vol: 0.1 + v * 0.55 })
    this.hiss({ f: 750, q: 0.7, dur: 0.1, vol: 0.05 + v * 0.3, type: 'lowpass' })
  }
  jump(p: number) {
    this.hiss({ f: 420, to: 1500, dur: 0.45, vol: 0.1 + Math.min(0.16, p * 0.03), attack: 0.08, q: 1.3 })
  }
  sand() {
    if (this.soon('sand', 0.4)) return
    this.hiss({ f: 1500, to: 500, dur: 0.35, vol: 0.28, type: 'lowpass', attack: 0.02 })
  }
  cup() {
    // The rattle against the cup, then the drop.
    const at = [0, 0.055, 0.1, 0.16, 0.24]
    at.forEach((d, i) => {
      this.tone({ f: 880 - i * 95, to: 420 - i * 40, dur: 0.06, vol: 0.3 - i * 0.03, type: 'triangle', at: d }, 0.15)
      this.hiss({ f: 2600 - i * 250, q: 2, dur: 0.025, vol: 0.2 - i * 0.03, at: d })
    })
    this.tone({ f: 210, to: 95, dur: 0.18, vol: 0.4, at: 0.25 })
  }
  /** How the hole went: -2 or better, -1, 0 for par, or worse. A hole in one gets the full band. */
  result(overPar: number, ace: boolean) {
    this.duck(ace ? 0.12 : 0.4, ace ? 3.2 : 1.1)
    if (ace) {
      const r = 0.34
      ;[[523, 0], [523, 0.13], [523, 0.26], [784, 0.4], [659, 0.68], [784, 0.82], [1047, 1.02]].forEach(([f, d]) => {
        for (const m of [0.5, 1]) this.brass(f * m, d === 1.02 ? 1.5 : 0.24, 0.1 * (m === 1 ? 1 : 0.8), r + d)
      })
      for (const f of [330, 392, 659]) this.brass(f, 1.5, 0.06, r + 1.02)
      for (let i = 0; i < 16; i++) this.bell(note(1047, i % 11), 0.075, 0.8, r + 1.1 + i * 0.075)
      this.crowd(2.8, 0.2, r)
      this.hiss({ f: 6500, dur: 1.6, vol: 0.13, type: 'highpass', at: r + 1.02 }, 0.4)
      for (const d of [1.5, 1.95, 2.35]) this.firework(r + d)
      return
    }
    const run = overPar < 0 ? [523, 659, 784, 1047, 1319] : overPar === 0 ? [523, 659, 784, 1047] : [523, 587, 659]
    run.forEach((f, i) => {
      this.bar(f, 0.26, 0.6, 0.34 + i * 0.095)
      this.bar(f / 2, 0.14, 0.5, 0.34 + i * 0.095)
    })
    if (overPar < 0) {
      for (let i = 0; i < 6; i++) this.bell(note(2093, i), 0.05, 0.6, 0.85 + i * 0.06)
      this.crowd(1.5, 0.11, 0.4)
    }
  }
  private brass(f: number, dur: number, vol: number, at: number) {
    const { c } = this, t = c.currentTime + at, g = c.createGain(), lp = c.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(f * 1.5, t)
    lp.frequency.linearRampToValueAtTime(f * 5, t + 0.05)
    lp.frequency.exponentialRampToValueAtTime(f * 2, t + dur)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.025)
    g.gain.setTargetAtTime(vol * 0.7, t + 0.06, 0.1)
    g.gain.setTargetAtTime(0, t + dur * 0.8, dur * 0.08)
    for (const d of [-5, 5]) {
      const o = c.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.detune.value = d
      o.connect(lp)
      o.start(t)
      o.stop(t + dur * 1.4)
    }
    lp.connect(g)
    this.send(g, 0.3)
  }
  /** A small happy crowd: clapping, with a breath of cheering behind it. */
  private crowd(dur: number, vol: number, at: number) {
    const n = Math.round(dur * 26)
    for (let i = 0; i < n; i++) {
      const k = Math.random(), fade = Math.sin(Math.min(1, k * 5) * Math.PI * 0.5) * (1 - k * k)
      this.hiss({ f: 1000 + Math.random() * 1300, q: 2.2, dur: 0.05, vol: vol * fade * (0.5 + Math.random() * 0.7), at: at + k * dur }, i % 3 ? 0 : 0.3)
    }
    this.hiss({ f: 950, q: 1.6, dur, vol: vol * 0.45, at, attack: 0.3 }, 0.3)
  }
  firework(at = 0) {
    this.tone({ f: 500 + Math.random() * 200, to: 1500, dur: 0.24, vol: 0.05, at }, 0.3)
    this.tone({ f: 120, to: 40, dur: 0.4, vol: 0.32, at: at + 0.24 }, 0.35)
    this.hiss({ f: 1400, to: 350, q: 0.5, dur: 0.55, vol: 0.26, type: 'lowpass', at: at + 0.24 }, 0.5)
    for (let i = 0; i < 7; i++) this.hiss({ f: 5200, q: 3, dur: 0.025, vol: 0.09, at: at + 0.4 + Math.random() * 0.45 }, 0.3)
  }
  splash(p = 4) {
    const v = Math.min(1, 0.5 + p / 14)
    this.tone({ f: 260, to: 70, dur: 0.16, vol: 0.45 * v })
    this.hiss({ f: 2400, to: 420, q: 0.6, dur: 0.6, vol: 0.7 * v, type: 'lowpass' }, 0.25)
    this.hiss({ f: 4200, to: 1600, q: 0.8, dur: 0.4, vol: 0.2 * v, at: 0.05, attack: 0.03 }, 0.2)
    // Bubbles and falling drops.
    for (let i = 0; i < 7; i++) {
      const f = 380 + Math.random() * 700
      this.tone({ f, to: f * 1.7, dur: 0.06, vol: 0.12, at: 0.22 + i * 0.075 + Math.random() * 0.05 }, 0.3)
    }
    this.duck(0.55, 0.5)
  }
  lost() {
    ;[392, 349, 294].forEach((f, i) => this.bar(f, 0.2, 0.4, i * 0.13))
  }

  /* -------------------------------------------------------------- obstacles on holes 1 to 3 */
  /** A windmill blade, the swinging log, the spinner or the snail. */
  mover(kind: string, p: number) {
    const v = Math.min(1, p / 7)
    if (kind === 'snail') {
      this.tone({ f: 300, to: 620, dur: 0.12, vol: 0.3 })
      this.tone({ f: 620, to: 400, dur: 0.16, vol: 0.22, at: 0.12 }, 0.15)
      this.hiss({ f: 900, q: 3, dur: 0.06, vol: 0.2 })
      return
    }
    const f = kind === 'pendulum' ? 130 : kind === 'rotor' ? 235 : 185
    this.tone({ f: f * 1.4, to: f * 0.8, dur: 0.17, vol: 0.3 + v * 0.35, type: 'triangle' }, 0.15)
    this.tone({ f: f * 2.7, to: f * 2.2, dur: 0.06, vol: 0.14 + v * 0.12, type: 'triangle' })
    this.hiss({ f: kind === 'rotor' ? 1300 : 620, q: 1.3, dur: 0.07, vol: 0.25 + v * 0.2 })
    if (kind === 'rotor') this.hiss({ f: 380, to: 900, dur: 0.26, vol: 0.2, at: 0.03, attack: 0.07 })
    if (kind === 'spinner') this.bar(note(392, 2 + Math.floor(Math.random() * 3)), 0.14, 0.3, 0.02)
  }
  cannonLoad() {
    this.tone({ f: 170, to: 85, dur: 0.2, vol: 0.5 }, 0.2)
    this.tone({ f: 940, to: 760, dur: 0.12, vol: 0.12, type: 'triangle' }, 0.3)
    this.hiss({ f: 5600, q: 1.2, dur: 1.35, vol: 0.13, type: 'highpass', attack: 0.15 })
    for (let i = 0; i < 12; i++) this.hiss({ f: 4300, q: 4, dur: 0.02, vol: 0.16, at: 0.1 + i * 0.1 + Math.random() * 0.05 })
    this.tone({ f: 260, to: 640, dur: 1.3, vol: 0.05, attack: 0.9 })
  }
  cannonFire() {
    this.duck(0.2, 0.7)
    this.tone({ f: 170, to: 30, dur: 0.75, vol: 0.95 }, 0.3)
    this.tone({ f: 75, to: 34, dur: 0.6, vol: 0.5 })
    this.hiss({ f: 1800, to: 160, q: 0.5, dur: 0.8, vol: 0.85, type: 'lowpass' }, 0.5)
    this.tone({ f: 720, to: 1500, dur: 0.9, vol: 0.05, at: 0.12, attack: 0.1 }, 0.4)
  }
  /** The flight between islands. */
  fly() {
    this.hiss({ f: 260, to: 1700, dur: 1.5, vol: 0.32, attack: 0.5, q: 1.1 }, 0.3)
    this.hiss({ f: 1700, to: 300, dur: 1.4, vol: 0.22, attack: 0.2, at: 1.4 }, 0.3)
    for (let i = 0; i < 11; i++) this.bell(note(784, i), 0.06, 0.7, 0.15 + i * 0.09)
  }
  click() {
    this.bar(660, 0.16, 0.12, 0, 0.05)
    this.hiss({ f: 2500, dur: 0.02, vol: 0.08 })
  }

  /* -------------------------------------------------------------- obstacles on holes 4 to 8 */
  effect(name: EffectName) {
    switch (name) {
      case 'plane-catch':
        this.tone({ f: 900, to: 620, dur: 0.08, vol: 0.25, type: 'triangle' }, 0.2)
        this.tone({ f: 260, to: 520, dur: 0.22, vol: 0.25, at: 0.05 })
        this.hiss({ f: 500, to: 1600, dur: 0.5, vol: 0.2, attack: 0.1 })
        break
      case 'plane-drop':
        this.tone({ f: 170, to: 110, dur: 0.12, vol: 0.35 })
        this.tone({ f: 1500, to: 430, dur: 0.95, vol: 0.13, at: 0.06, attack: 0.05 }, 0.35)
        this.hiss({ f: 1500, to: 500, dur: 0.8, vol: 0.12, at: 0.05, attack: 0.1 })
        break
      case 'geyser-warn':
        for (let i = 0; i < 9; i++) {
          const f = 150 + Math.random() * 220 + i * 18
          this.tone({ f, to: f * 1.8, dur: 0.08, vol: 0.2, at: i * 0.075 + Math.random() * 0.04 }, 0.2)
        }
        this.tone({ f: 48, to: 90, dur: 0.8, vol: 0.3, attack: 0.5 })
        break
      case 'geyser':
        this.duck(0.5, 0.8)
        this.tone({ f: 100, to: 42, dur: 0.6, vol: 0.6 })
        this.hiss({ f: 500, to: 2600, q: 0.6, dur: 1.5, vol: 0.6, type: 'lowpass', attack: 0.05 }, 0.3)
        this.hiss({ f: 3600, to: 6000, q: 0.7, dur: 1.2, vol: 0.2, attack: 0.12 }, 0.3)
        this.tone({ f: 240, to: 900, dur: 0.5, vol: 0.12, at: 0.05 }, 0.2)
        break
      case 'cart-board':
        this.tone({ f: 320, to: 210, dur: 0.12, vol: 0.4, type: 'triangle' }, 0.2)
        this.bell(740, 0.2, 0.9, 0.08)
        this.bell(740, 0.16, 0.9, 0.3)
        break
      case 'cart-bump':
        this.tone({ f: 190, to: 90, dur: 0.16, vol: 0.5 })
        for (const [f, d] of [[1240, 0], [1730, 0.02], [980, 0.09]]) this.tone({ f, dur: 0.22, vol: 0.12, type: 'triangle', at: d }, 0.3)
        this.hiss({ f: 2800, q: 1.5, dur: 0.09, vol: 0.35 })
        break
      case 'magic-door':
        this.duck(0.5, 0.8)
        this.hiss({ f: 500, to: 5200, q: 2.5, dur: 0.75, vol: 0.2, attack: 0.3 }, 0.5)
        this.tone({ f: 330, to: 1320, dur: 0.7, vol: 0.12, attack: 0.2 }, 0.5)
        for (let i = 0; i < 10; i++) this.bell(note(880, i), 0.075, 0.8, i * 0.055)
        break
      case 'magic-arrive':
        for (let i = 0; i < 9; i++) this.bell(note(880, 9 - i), 0.08, 0.7, i * 0.045)
        this.tone({ f: 1100, to: 390, dur: 0.4, vol: 0.12 }, 0.5)
        this.tone({ f: 240, to: 130, dur: 0.16, vol: 0.3, at: 0.38 })
        break
      case 'gate-open':
      case 'gate-close': {
        const up = name === 'gate-open'
        for (let i = 0; i < 9; i++) {
          const f = 700 + (up ? i : 9 - i) * 30
          this.tone({ f, to: f * 0.7, dur: 0.045, vol: 0.15, type: 'triangle', at: i * 0.075 }, 0.25)
          this.hiss({ f: 2600, q: 3, dur: 0.03, vol: 0.2, at: i * 0.075 }, 0.2)
        }
        this.tone({ f: up ? 85 : 120, to: up ? 105 : 42, dur: up ? 0.7 : 0.5, vol: 0.45, at: up ? 0 : 0.68, attack: up ? 0.1 : 0.003 }, 0.4)
        if (!up) this.hiss({ f: 700, to: 200, q: 0.6, dur: 0.35, vol: 0.55, type: 'lowpass', at: 0.68 }, 0.5)
        break
      }
      case 'pinball':
        this.bumper()
        this.bell(note(1047, this.combo + 1), 0.13, 0.6, 0.02)
        this.hiss({ f: 1800, q: 3, dur: 0.04, vol: 0.3 })
        break
      case 'flipper':
        this.tone({ f: 260, to: 120, dur: 0.07, vol: 0.45, type: 'triangle' })
        this.hiss({ f: 1600, q: 2, dur: 0.04, vol: 0.35 })
        this.hiss({ f: 500, to: 1500, dur: 0.2, vol: 0.14, at: 0.02, attack: 0.05 })
        break
      case 'coin':
        this.bell(988, 0.16, 0.15)
        this.bell(1319, 0.18, 0.6, 0.08)
        break
    }
  }

  /** Keep a sound running at a level from 0 to 1. It fades out by itself when you stop calling. */
  loop(name: LoopName, level: number) {
    let l = this.loops.get(name)
    if (!l) {
      if (level < 0.02) return
      this.loops.set(name, (l = this.build(name)))
    }
    if (level >= 0.02) l.idle = 0
    if (Math.abs(level - l.level) < 0.012) return
    l.level = level
    l.set(Math.min(1, Math.max(0, level)), this.c.currentTime)
  }
  /** Once a frame: lets go of loops nobody is asking for. */
  tick(dt: number) {
    for (const [k, l] of this.loops) {
      l.idle += dt
      if (l.idle > 0.4 && l.level >= 0.02) {
        l.level = 0
        l.set(0, this.c.currentTime)
      } else if (l.idle > 2) {
        l.stop()
        this.loops.delete(k)
      }
    }
  }

  private build(name: LoopName): Loop {
    const { c } = this, gain = c.createGain(), live: (OscillatorNode | AudioBufferSourceNode)[] = []
    gain.gain.value = 0
    gain.connect(this.dry)
    const osc = (type: OscillatorType, f: number) => {
      const o = c.createOscillator()
      o.type = type
      o.frequency.value = f
      live.push(o)
      return o
    }
    const air = () => {
      const s = c.createBufferSource()
      s.buffer = this.noise
      s.loop = true
      live.push(s)
      return s
    }
    const filt = (type: BiquadFilterType, f: number, q = 1) => {
      const b = c.createBiquadFilter()
      b.type = type
      b.frequency.value = f
      b.Q.value = q
      return b
    }
    const amp = (v: number) => {
      const g = c.createGain()
      g.gain.value = v
      return g
    }
    const glide = (p: AudioParam, v: number, t: number, k = 0.08) => p.setTargetAtTime(v, t, k)
    let set: Loop['set']
    if (name === 'plane') {
      // Propeller beats chopping an engine note; both rise as it comes near.
      const a = osc('sawtooth', 74), b = osc('triangle', 37.4), lp = filt('lowpass', 420, 0.8), chop = amp(0.6), beat = osc('sine', 19), depth = amp(0.4), wind = air(), wf = filt('bandpass', 900, 0.6), wg = amp(0.18)
      a.connect(amp(0.5)).connect(lp)
      a.connect(lp)
      b.connect(lp)
      wind.connect(wf).connect(wg).connect(chop)
      lp.connect(chop).connect(gain)
      beat.connect(depth).connect(chop.gain)
      set = (l, t) => {
        glide(gain.gain, l * l * 0.24, t)
        glide(lp.frequency, 260 + l * 640, t)
        glide(a.frequency, 70 + l * 14, t, 0.2)
        glide(b.frequency, 35 + l * 7, t, 0.2)
        glide(beat.frequency, 17 + l * 6, t, 0.2)
      }
    } else if (name === 'cart') {
      // Iron wheels: a rumble, and the clack of rail joints that quickens with speed.
      const n = air(), lp = filt('lowpass', 260, 1), clack = air(), bp = filt('bandpass', 1900, 3), cg = amp(0), beat = osc('sawtooth', 5), bg = amp(-1), squeak = osc('sine', 1700), sg = amp(0.006), sl = osc('sine', 2.3), sd = amp(0.006)
      n.connect(lp).connect(gain)
      clack.connect(bp).connect(cg).connect(gain)
      const curve = c.createWaveShaper(), k = new Float32Array(257)
      for (let i = 0; i < 257; i++) k[i] = Math.max(0, i / 128 - 1) ** 6 * 2.4
      curve.curve = k
      beat.connect(bg)
      bg.connect(curve).connect(cg.gain)
      squeak.connect(sg).connect(gain)
      sl.connect(sd).connect(sg.gain)
      set = (l, t) => {
        glide(gain.gain, l > 0.02 ? 0.12 + l * 0.42 : 0, t)
        glide(lp.frequency, 180 + l * 420, t)
        glide(beat.frequency, 3 + l * 11, t)
      }
    } else if (name === 'roll') {
      const n = air(), bp = filt('bandpass', 300, 0.8)
      n.connect(bp).connect(gain)
      set = (l, t) => {
        glide(gain.gain, l * 0.2, t, 0.05)
        glide(bp.frequency, 240 + l * 900, t, 0.05)
      }
    } else if (name === 'fuse') {
      const n = air(), hp = filt('highpass', 5200)
      n.connect(hp).connect(gain)
      set = (l, t) => glide(gain.gain, l * 0.13, t)
    } else if (name === 'gate') {
      const o = osc('sawtooth', 46), bp = filt('bandpass', 620, 5), n = air(), nf = filt('lowpass', 190), trem = amp(0.5), tl = osc('square', 8), td = amp(0.4)
      o.connect(bp).connect(trem).connect(gain)
      n.connect(nf).connect(gain)
      tl.connect(td).connect(trem.gain)
      set = (l, t) => {
        glide(gain.gain, l * 0.42, t)
        glide(tl.frequency, 5 + l * 6, t)
      }
    } else if (name === 'windmill') {
      const n = air(), bp = filt('bandpass', 330, 1.2), sw = amp(0.5), o = osc('sine', 1.3), d = amp(0.5)
      n.connect(bp).connect(sw).connect(gain)
      o.connect(d).connect(sw.gain)
      set = (l, t) => glide(gain.gain, l * 0.16, t, 0.2)
    } else {
      const river = name === 'river', n = air(), lp = filt(river ? 'lowpass' : 'bandpass', river ? 900 : 2400, 0.6)
      n.connect(lp).connect(gain)
      set = (l, t) => glide(gain.gain, l * (river ? 0.09 : 0.24), t, 0.15)
    }
    for (const s of live) s.start(c.currentTime, ...(s instanceof AudioBufferSourceNode ? [Math.random()] : []))
    return {
      gain,
      set,
      level: 0,
      idle: 0,
      stop: () => {
        for (const s of live) s.stop()
        gain.disconnect()
      },
    }
  }
}
