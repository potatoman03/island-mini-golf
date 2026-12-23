/**
 * The band. Every instrument is a small formula that fills one note's worth of samples.
 * Notes are made in a worker, a few per instrument, then replayed at nearby pitches.
 */
export const RATE = 32000
const TAU = Math.PI * 2

type Fill = (f: number, n: number, rnd: () => number) => Float32Array
export interface Voice {
  /** Seconds of sound to prepare. */
  len: number
  /** Drums ignore pitch, so one take is enough. */
  drum?: boolean
  /** Plucked and struck notes ring on; held notes stop when the note ends. */
  release: number
  make: Fill
}

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12)
const noise = (seed: number) => () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0
  return seed / 2147483648
}

/** Sum of decaying partials: [ratio, level, seconds to fall by 60 dB]. */
function struck(f: number, n: number, parts: [number, number, number][], attack = 0.002) {
  const out = new Float32Array(n)
  for (const [r, a, t60] of parts) {
    const w = (TAU * f * r) / RATE
    if (w > 2.8) continue
    // A rotating phasor is far cheaper than calling sin for every sample.
    const c = Math.cos(w), s = Math.sin(w), d = Math.exp(-6.9 / (t60 * RATE))
    let x = 0, y = a
    for (let i = 0; i < n; i++) {
      out[i] += x
      const nx = (x * c + y * s) * d
      y = (y * c - x * s) * d
      x = nx
    }
  }
  const at = attack * RATE
  for (let i = 0; i < at; i++) out[i] *= i / at
  return out
}

/** Plucked string: a burst of noise going round a tuned loop that slowly dulls it. */
function pluck(f: number, n: number, rnd: () => number, o: { bright: number; t60: number; pick: number; body?: number }) {
  const out = new Float32Array(n), period = RATE / f, L = Math.floor(period - 0.5), frac = period - 0.5 - L
  const line = new Float32Array(L)
  let lp = 0
  for (let i = 0; i < L; i++) line[i] = lp += (rnd() - lp) * o.bright
  const comb = Math.max(1, Math.floor(L * o.pick)), src = line.slice()
  let mean = 0
  for (let i = 0; i < L; i++) mean += line[i] = src[i] - 0.85 * src[(i - comb + L) % L]
  mean /= L
  let peak = 0.0001
  for (let i = 0; i < L; i++) peak = Math.max(peak, Math.abs((line[i] -= mean)))
  for (let i = 0; i < L; i++) line[i] /= peak
  const g = Math.exp(-6.9 / (o.t60 * f)), ap = (1 - frac) / (1 + frac)
  let k = 0, prev = 0, ax = 0, ay = 0, b1 = 0, b2 = 0
  const bw = (TAU * 190) / RATE, bc = 2 * 0.985 * Math.cos(bw)
  for (let i = 0; i < n; i++) {
    const x = line[k], av = 0.5 * (x + prev) * g
    prev = x
    const y = ap * (av - ay) + ax
    ax = av
    ay = y
    line[k] = y
    k = k + 1 === L ? 0 : k + 1
    const b = x * 0.02 + bc * b1 - 0.970225 * b2
    b2 = b1
    b1 = b
    out[i] = x + b * (o.body ?? 1)
  }
  for (let i = 0; i < 40; i++) out[i] *= i / 40
  return out
}

/** A held tone from harmonics, with a breathy edge and vibrato that arrives late. */
function blown(f: number, n: number, rnd: () => number, o: { harm: number[]; attack: number; breath: number; vib: number; rate?: number; scoop?: number; detune?: number; dull?: number }) {
  const out = new Float32Array(n), at = o.attack * RATE, hs = o.harm.map((a, i) => [i + 1, a]).filter(([h]) => f * h < RATE * 0.42)
  const voices = o.detune ? [1 - o.detune, 1 + o.detune] : [1]
  const bw = (TAU * Math.min(f * 2, 5000)) / RATE, r = 0.96, bc = 2 * r * Math.cos(bw)
  // One cycle of the wave, read at a wobbling speed.
  const T = 2048, table = new Float32Array(T + 1)
  for (const [h, a] of hs) for (let i = 0; i <= T; i++) table[i] += a * Math.sin((TAU * h * i) / T)
  for (const v of voices) {
    let ph = v === 1 ? 0 : v * 777
    for (let i = 0; i < n; i++) {
      const t = i / RATE, late = Math.min(1, Math.max(0, (t - 0.18) / 0.4))
      const bend = 1 - (o.scoop ?? 0) * Math.exp(-t * 28)
      ph += ((f * v) / RATE) * bend * (1 + o.vib * late * Math.sin(TAU * (o.rate ?? 5.2) * t))
      const p = (ph - Math.floor(ph)) * T, j = p | 0
      out[i] += (table[j] + (table[j + 1] - table[j]) * (p - j)) / voices.length
    }
  }
  let b1 = 0, b2 = 0, low = 0, air = 0, sway = 0
  // Players push harder at the start of a note, so it opens bright and settles; a sine-steady tone sounds like a beep.
  const dull = o.dull ?? 3.2
  for (let i = 0; i < n; i++) {
    const t = i / RATE, x = rnd(), b = x * 0.04 + bc * b1 - r * r * b2
    b2 = b1
    b1 = b
    air += (x - air) * 0.35
    sway += (rnd() * 0.02 - sway) * 0.0004
    const env = i < at ? Math.sin((i / at) * Math.PI * 0.5) ** 2 : 1
    const late = Math.min(1, Math.max(0, (t - 0.18) / 0.4)), puff = 1 + 2.5 * Math.exp(-t * 22)
    const cut = Math.min(9000, Math.max(700, f * dull * (0.55 + 0.45 * env + 0.7 * Math.exp(-t * 9))))
    low += (out[i] - low) * (1 - Math.exp((-TAU * cut) / RATE))
    const swell = 0.8 + 0.2 * Math.exp(-t * 4) + o.vib * 14 * late * Math.sin(TAU * (o.rate ?? 5.2) * t + 0.8) + sway * 40
    out[i] = (low * swell + (b + air * 0.12) * o.breath * puff) * env
  }
  return out
}

/** Soft strings and choirs: several slightly detuned players, each with its own slow drift. */
function ensemble(f: number, n: number, harm: (hz: number, h: number) => number, attack: number, players = 4) {
  const out = new Float32Array(n), T = 2048, table = new Float32Array(T + 1)
  for (let h = 1; h * f < 7000 && h < 40; h++) {
    const a = harm(h * f, h)
    for (let i = 0; i <= T; i++) table[i] += a * Math.sin((TAU * h * i) / T + h * h)
  }
  for (let p = 0; p < players; p++) {
    let ph = p * 0.37
    const d = 1 + (p - (players - 1) / 2) * 0.0026, r = 0.31 + p * 0.17
    for (let i = 0; i < n; i++) {
      ph += ((f * d) / RATE) * (1 + 0.0016 * Math.sin((TAU * r * 9 * i) / RATE + p))
      const q = (ph - Math.floor(ph)) * T, j = q | 0
      out[i] += (table[j] + (table[j + 1] - table[j]) * (q - j)) / players
    }
  }
  const at = attack * RATE
  for (let i = 0; i < at && i < n; i++) out[i] *= Math.sin((i / at) * Math.PI * 0.5) ** 2
  return out
}

/** Filtered noise with a decay, the root of every cymbal and shaker. */
function sizzle(n: number, rnd: () => number, o: { hp: number; lp?: number; t60: number; attack?: number }) {
  const out = new Float32Array(n), d = Math.exp(-6.9 / (o.t60 * RATE)), at = (o.attack ?? 0.001) * RATE
  const h = Math.exp((-TAU * o.hp) / RATE), l = 1 - Math.exp((-TAU * (o.lp ?? 15000)) / RATE)
  let e = 1, x1 = 0, y = 0, x2 = 0, y2 = 0, z = 0
  for (let i = 0; i < n; i++) {
    const x = rnd()
    y = h * (y + x - x1)
    x1 = x
    y2 = h * (y2 + y - x2)
    x2 = y
    z += (y2 - z) * l
    out[i] = z * e * Math.min(1, i / at)
    if (i > at) e *= d
  }
  return out
}
function mix(...xs: [Float32Array, number][]) {
  const out = new Float32Array(Math.max(...xs.map(([x]) => x.length)))
  for (const [x, g] of xs) for (let i = 0; i < x.length; i++) out[i] += x[i] * g
  return out
}
/** A drum skin: a sine whose pitch falls. */
function skin(n: number, f0: number, f1: number, fall: number, t60: number) {
  const out = new Float32Array(n)
  let ph = 0
  for (let i = 0; i < n; i++) {
    const t = i / RATE
    ph += (TAU * (f1 + (f0 - f1) * Math.exp(-t / fall))) / RATE
    out[i] = Math.sin(ph) * Math.exp((-6.9 * t) / t60) * Math.min(1, i / 30)
  }
  return out
}
const warm = (x: Float32Array, k: number) => {
  for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * k)
  return x
}
const vowel = (hz: number) => [[620, 1, 130], [1050, 0.55, 150], [2700, 0.16, 260]].reduce((a, [c, g, w]) => a + g * Math.exp(-(((hz - c) / w) ** 2) / 2), 0.1 * Math.exp(-hz / 500))

export const BAND: Record<string, Voice> = {
  nylon: { len: 2.4, release: 0.12, make: (f, n, r) => pluck(f, n, r, { bright: 0.34, t60: 2.8, pick: 0.27, body: 1.6 }) },
  uke: { len: 1.1, release: 0.07, make: (f, n, r) => pluck(f, n, r, { bright: 0.5, t60: 1.0, pick: 0.3, body: 1.1 }) },
  banjo: { len: 0.9, release: 0.06, make: (f, n, r) => mix([pluck(f, n, r, { bright: 0.85, t60: 0.75, pick: 0.13, body: 0.5 }), 1], [struck(f, n, [[2, 0.3, 0.12], [3.01, 0.2, 0.08]]), 0.7]) },
  harp: { len: 2.6, release: 0.5, make: (f, n, r) => mix([pluck(f, n, r, { bright: 0.26, t60: 3, pick: 0.45, body: 0.7 }), 0.8], [struck(f, n, [[1, 0.6, 1.9], [2, 0.12, 0.8]], 0.004), 0.6]) },
  pizz: { len: 0.6, release: 0.08, make: (f, n, r) => mix([pluck(f, n, r, { bright: 0.3, t60: 0.36, pick: 0.35, body: 2 }), 0.8], [struck(f, n, [[1, 0.8, 0.32], [2, 0.2, 0.16]]), 0.6]) },
  upright: { len: 1.6, release: 0.07, make: (f, n, r) => warm(mix([pluck(f, n, r, { bright: 0.2, t60: 1.5, pick: 0.3, body: 1.2 }), 0.7], [struck(f, n, [[1, 0.9, 1.3], [2, 0.35, 0.7], [3, 0.12, 0.3]], 0.004), 0.8]), 1.2) },
  slap: { len: 0.9, release: 0.05, make: (f, n, r) => warm(mix([struck(f, n, [[1, 1, 1.1], [2, 0.6, 0.5], [3, 0.4, 0.28], [4, 0.28, 0.17], [5, 0.2, 0.12], [6, 0.14, 0.09]], 0.002), 0.9], [sizzle(900, r, { hp: 1500, t60: 0.02 }), 0.25]), 1.4) },
  marimba: { len: 1.1, release: 0.3, make: (f, n, r) => mix([struck(f, n, [[1, 1, 0.95], [3.93, 0.28, 0.2], [9.4, 0.09, 0.07]]), 1], [sizzle(600, r, { hp: 500, lp: 2500, t60: 0.015 }), 0.35]) },
  vibes: {
    len: 2.6,
    release: 0.35,
    make: (f, n) => {
      const x = struck(f, n, [[1, 1, 3], [4, 0.2, 1.1], [10, 0.04, 0.2]], 0.003)
      for (let i = 0; i < n; i++) x[i] *= 0.82 + 0.18 * Math.cos((TAU * 4.6 * i) / RATE)
      return x
    },
  },
  bells: { len: 1.7, release: 0.6, make: (f, n) => struck(f, n, [[1, 1, 1.7], [2.76, 0.32, 0.7], [5.4, 0.14, 0.28], [8.9, 0.05, 0.12]], 0.002) },
  celesta: { len: 1.4, release: 0.4, make: (f, n) => struck(f, n, [[1, 1, 1.4], [2, 0.18, 0.7], [3, 0.2, 0.5], [4, 0.1, 0.35], [7.1, 0.05, 0.1]], 0.003) },
  keys: {
    // An electric piano: one tone bending another, brightest at the strike.
    len: 2.6,
    release: 0.12,
    make: (f, n) => {
      const out = new Float32Array(n), w = (TAU * f) / RATE, soft = Math.min(1, 300 / f)
      for (let i = 0; i < n; i++) {
        const t = i / RATE, m = 1.1 * soft * Math.exp(-t * 2.2) + 0.12
        const tine = 0.12 * Math.exp(-t * 11) * Math.sin(w * 7 * i)
        out[i] = (Math.sin(w * i + m * Math.sin(w * i)) + 0.25 * Math.sin(w * 2.003 * i) * Math.exp(-t * 3) + tine) * Math.exp(-t * 1.5) * Math.min(1, i / 60) * (0.93 + 0.07 * Math.sin(TAU * 4.2 * t))
      }
      return out
    },
  },
  flute: { len: 3.2, release: 0.09, make: (f, n, r) => blown(f, n, r, { harm: [1, 0.32, 0.12, 0.04, 0.02], attack: 0.05, breath: 0.32, vib: 0.0045, scoop: 0.012 }) },
  whistle: { len: 2.4, release: 0.07, make: (f, n, r) => blown(f, n, r, { harm: [1, 0.22, 0.14, 0.05, 0.02], attack: 0.04, breath: 0.5, vib: 0.005, rate: 5.4, scoop: 0.02 }) },
  clarinet: { len: 2.6, release: 0.06, make: (f, n, r) => blown(f, n, r, { harm: [1, 0.05, 0.5, 0.06, 0.28, 0.05, 0.13, 0.03, 0.06], attack: 0.03, breath: 0.1, vib: 0.002, scoop: 0.01, dull: 1.8 }) },
  accordion: { len: 3, release: 0.06, make: (f, n, r) => blown(f, n, r, { harm: [1, 0.55, 0.42, 0.3, 0.26, 0.14, 0.1, 0.07, 0.04], attack: 0.03, breath: 0.03, vib: 0.0015, detune: 0.0032, dull: 1.7 }) },
  harmonica: { len: 2.4, release: 0.06, make: (f, n, r) => blown(f, n, r, { harm: [0.8, 0.7, 0.5, 0.42, 0.2, 0.14, 0.1, 0.05], attack: 0.03, breath: 0.12, vib: 0.006, rate: 5.6, scoop: 0.025, detune: 0.0012, dull: 1.8 }) },
  brass: { len: 2.6, release: 0.09, make: (f, n, r) => blown(f, n, r, { harm: [1, 0.72, 0.5, 0.28, 0.15, 0.08, 0.04], attack: 0.055, breath: 0.04, vib: 0.003, scoop: 0.02, detune: 0.001, dull: 1.5 }) },
  synth: { len: 2.4, release: 0.08, make: (f, n, r) => blown(f, n, r, { harm: [1, 0.4, 0.22, 0.12, 0.06, 0.03], attack: 0.012, breath: 0, vib: 0.004, rate: 5.2, detune: 0.0026, dull: 2.2 }) },
  strings: { len: 4, release: 0.4, make: (f, n) => ensemble(f, n, (hz, h) => (1 / h) * Math.exp(-hz / 1050), 0.16, 6) },
  pad: { len: 4, release: 0.6, make: (f, n) => ensemble(f, n, (hz, h) => (1 / h) * Math.exp(-hz / 750), 0.35, 3) },
  choir: { len: 4, release: 0.5, make: (f, n) => ensemble(f, n, (hz, h) => vowel(hz) * (1 / Math.sqrt(h)), 0.25, 5) },

  kick: { len: 0.4, drum: true, release: 0.1, make: (_f, n, r) => warm(mix([skin(n, 135, 48, 0.032, 0.34), 1.1], [sizzle(300, r, { hp: 600, lp: 3000, t60: 0.01 }), 0.4]), 1.3) },
  snare: { len: 0.3, drum: true, release: 0.1, make: (_f, n, r) => mix([skin(n, 260, 185, 0.02, 0.13), 0.7], [sizzle(n, r, { hp: 1300, lp: 8000, t60: 0.2 }), 0.8]) },
  brush: { len: 0.35, drum: true, release: 0.1, make: (_f, n, r) => sizzle(n, r, { hp: 1800, lp: 6500, t60: 0.26, attack: 0.016 }) },
  rim: { len: 0.12, drum: true, release: 0.05, make: (_f, n, r) => mix([struck(1, n, [[1720, 0.7, 0.05], [820, 0.6, 0.06]], 0.0005), 1], [sizzle(n, r, { hp: 2500, t60: 0.015 }), 0.4]) },
  hat: { len: 0.12, drum: true, release: 0.05, make: (_f, n, r) => sizzle(n, r, { hp: 7000, t60: 0.07 }) },
  open: { len: 0.4, drum: true, release: 0.06, make: (_f, n, r) => sizzle(n, r, { hp: 6200, t60: 0.34 }) },
  shaker: { len: 0.14, drum: true, release: 0.05, make: (_f, n, r) => sizzle(n, r, { hp: 4500, lp: 11000, t60: 0.09, attack: 0.018 }) },
  tamb: { len: 0.3, drum: true, release: 0.1, make: (_f, n, r) => mix([sizzle(n, r, { hp: 7500, t60: 0.2 }), 0.7], [struck(1, n, [[6400, 0.2, 0.2], [7900, 0.2, 0.16], [9300, 0.15, 0.13]]), 0.6]) },
  clap: {
    len: 0.3,
    drum: true,
    release: 0.1,
    make: (_f, n, r) => {
      const x = sizzle(n, r, { hp: 900, lp: 4200, t60: 0.2 })
      for (let i = 0; i < 960; i++) x[i] *= 0.25 + 0.75 * Math.exp(-(i % 320) / 90)
      return x
    },
  },
  congaL: { len: 0.4, drum: true, release: 0.1, make: (_f, n, r) => mix([skin(n, 215, 176, 0.02, 0.3), 1], [sizzle(400, r, { hp: 900, lp: 3500, t60: 0.012 }), 0.4]) },
  congaH: { len: 0.3, drum: true, release: 0.1, make: (_f, n, r) => mix([skin(n, 330, 268, 0.015, 0.2), 1], [sizzle(400, r, { hp: 1200, lp: 4500, t60: 0.012 }), 0.45]) },
  wood: { len: 0.14, drum: true, release: 0.05, make: (_f, n) => struck(1, n, [[930, 1, 0.09], [2310, 0.35, 0.04]], 0.0005) },
  timp: { len: 1.3, release: 0.3, make: (f, n, r) => mix([struck(f, n, [[1, 1, 1.3], [1.5, 0.5, 0.9], [1.98, 0.3, 0.6], [2.44, 0.15, 0.4]], 0.003), 1], [sizzle(800, r, { hp: 100, lp: 900, t60: 0.02 }), 0.5]) },
  ride: { len: 0.9, drum: true, release: 0.2, make: (_f, n, r) => mix([sizzle(n, r, { hp: 6800, t60: 0.6 }), 0.32], [struck(1, n, [[3900, 0.2, 0.5], [5340, 0.2, 0.45], [6910, 0.15, 0.4], [8230, 0.1, 0.3]]), 0.5]) },
  crash: { len: 1.8, drum: true, release: 0.3, make: (_f, n, r) => sizzle(n, r, { hp: 4200, t60: 1.7, attack: 0.004 }) },
}

/** Samples are kept three semitones apart. */
export const rootOf = (inst: string, midi: number) => (BAND[inst].drum ? 60 : Math.round(midi / 3) * 3)

/** Loudness differs a lot between formulas, so every note is levelled before the mix. */
export function renderNote(inst: string, midi: number): Float32Array<ArrayBuffer> {
  const v = BAND[inst], n = Math.round(v.len * RATE)
  const out = v.make(midiHz(midi), n, noise(midi * 7919 + inst.length * 104729 + inst.charCodeAt(0)))
  let peak = 1e-6
  const w = Math.min(n, RATE * 0.4)
  let e = 0
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(out[i]))
  for (let i = 0; i < w; i++) e += out[i] * out[i]
  const g = v.drum ? 0.8 / peak : Math.min(0.9 / peak, 0.2 / Math.sqrt(e / w))
  const tail = Math.round(0.03 * RATE)
  for (let i = 0; i < n; i++) out[i] *= g * Math.min(1, (n - i) / tail)
  return out as Float32Array<ArrayBuffer>
}
