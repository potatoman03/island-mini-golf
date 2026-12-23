import { Score, type Track } from './score'
import { BAND, RATE, renderNote, rootOf } from './synth'
import { TRACKS, type TrackId } from './tracks'

type Samples = Map<string, AudioBuffer>

/** Loudness limiter shared by music and effects. */
export function master(c: BaseAudioContext) {
  const l = c.createDynamicsCompressor()
  l.threshold.value = -9
  l.knee.value = 6
  l.ratio.value = 12
  l.attack.value = 0.003
  l.release.value = 0.16
  const trim = c.createGain()
  trim.gain.value = 0.78
  l.connect(trim).connect(c.destination)
  return l
}

/** A small warm hall. */
export function hall(c: BaseAudioContext) {
  const v = c.createConvolver(), n = Math.floor(c.sampleRate * 1.5), b = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    let lp = 0
    for (let i = 0; i < n; i++) {
      const t = i / n
      lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.38 * t)
      d[i] = i < c.sampleRate * 0.012 ? 0 : lp * Math.exp(-5.5 * t) * (1 - t)
    }
  }
  v.buffer = b
  return v
}

/** One tune on stage: a channel per part, and bars queued a little ahead of time. */
class Stage {
  out: GainNode
  bar = 0
  next: number
  private hallGate: GainNode
  private ports = new Map<string, GainNode>()
  private playing = new Set<AudioBufferSourceNode>()

  constructor(private c: BaseAudioContext, private score: Score, dest: AudioNode, wet: AudioNode, private samples: Samples, start: number) {
    this.next = start
    this.out = c.createGain()
    this.out.connect(dest)
    // The hall has its own fader, so a fading tune takes its echo with it.
    this.hallGate = c.createGain()
    this.hallGate.connect(wet)
    for (const [name, p] of Object.entries(score.track.parts)) {
      const gain = c.createGain(), pan = c.createStereoPanner()
      gain.gain.value = p.vol * score.track.gain
      pan.pan.value = p.pan ?? 0
      gain.connect(pan).connect(this.out)
      if (p.wet) {
        const w = c.createGain()
        w.gain.value = p.wet
        pan.connect(w).connect(this.hallGate)
      }
      this.ports.set(name, gain)
    }
  }
  playBar() {
    const { c } = this
    for (const n of this.score.bar(this.bar++)) {
      const root = rootOf(n.inst, n.midi), buf = this.samples.get(n.inst + root)
      if (!buf) continue
      const v = BAND[n.inst], t = this.next + n.t, s = c.createBufferSource(), g = c.createGain()
      s.buffer = buf
      if (!v.drum) s.playbackRate.value = 2 ** ((n.midi - root) / 12)
      const end = v.drum ? t + v.len : t + Math.max(n.dur, 0.05)
      g.gain.setValueAtTime(n.vel, t)
      g.gain.setValueAtTime(n.vel, end)
      g.gain.setTargetAtTime(0, end, v.release / 3)
      s.connect(g).connect(this.ports.get(n.part)!)
      s.start(t)
      s.stop(end + v.release * 2)
      this.playing.add(s)
      s.onended = () => {
        this.playing.delete(s)
        g.disconnect()
      }
    }
    this.next += this.score.barTime
  }

  stop(fade: number) {
    const t = this.c.currentTime
    for (const g of [this.out, this.hallGate]) {
      g.gain.setValueAtTime(g.gain.value, t)
      g.gain.linearRampToValueAtTime(0, t + fade)
    }
    setTimeout(() => {
      for (const s of this.playing) s.stop()
      this.out.disconnect()
      this.hallGate.disconnect()
    }, fade * 1000 + 300)
  }
}

export class Music {
  now: TrackId | null = null
  private wanted: TrackId | null = null
  private stage: Stage | null = null
  private samples: Samples = new Map()
  private worker?: Worker
  private asked = new Map<string, () => void>()
  private wet: ConvolverNode
  private out: GainNode

  constructor(private c: AudioContext, dest: AudioNode) {
    this.out = c.createGain()
    this.out.connect(dest)
    this.wet = hall(c)
    this.wet.connect(this.out)
    setInterval(() => this.pump(), 250)
  }

  /** Several bars are queued ahead, so a busy frame or an island loading never makes the band stumble. */
  private pump() {
    if (this.c.state !== 'running') return
    const s = this.stage
    if (!s) return
    if (s.next < this.c.currentTime) s.next = this.c.currentTime + 0.1
    if (s.next < this.c.currentTime + 2.2) s.playBar()
  }

  private fetch(list: [string, number][]) {
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
      this.worker.onmessage = (e: MessageEvent<{ inst: string; root: number; data: Float32Array<ArrayBuffer> }>) => {
        const { inst, root, data } = e.data, b = this.c.createBuffer(1, data.length, RATE), k = inst + root
        b.copyToChannel(data, 0)
        this.samples.set(k, b)
        this.asked.get(k)?.()
        this.asked.delete(k)
      }
    }
    const need = list.filter(([i, r]) => !this.samples.has(i + r))
    if (!need.length) return Promise.resolve()
    const all = Promise.all(need.map(([i, r]) => new Promise<void>((ok) => {
      const k = i + r, prev = this.asked.get(k)
      this.asked.set(k, () => (prev?.(), ok()))
    })))
    this.worker.postMessage(need)
    return all.then(() => {})
  }

  async play(id: TrackId | null) {
    if (this.wanted === id) return
    this.wanted = id
    this.stage?.stop(this.now ? 1.1 : 0.2)
    this.stage = null
    this.now = null
    if (!id) return
    const score = new Score(TRACKS[id] as Track), list = score.samples()
    await this.fetch(list)
    if (this.wanted !== id) return
    // Keep only what this tune needs, so memory stays flat on phones.
    const keep = new Set(list.map(([i, r]) => i + r))
    for (const k of this.samples.keys()) if (!keep.has(k)) this.samples.delete(k)
    this.stage = new Stage(this.c, score, this.out, this.wet, new Map(this.samples), this.c.currentTime + 0.15)
    this.now = id
    this.pump()
  }

  /** Dip the band for a moment so a big effect can shine. */
  duck(to: number, hold: number) {
    const g = this.out.gain, t = this.c.currentTime
    g.cancelScheduledValues(t)
    g.setTargetAtTime(to, t, 0.04)
    g.setTargetAtTime(1, t + hold, 0.5)
  }
}

/** Render a tune to memory, for checking levels and making recordings. */
export async function renderTrack(id: TrackId, seconds: number, volume = 1, from = 0) {
  const c = new OfflineAudioContext(2, Math.ceil(seconds * 44100), 44100), score = new Score(TRACKS[id] as Track), samples: Samples = new Map()
  for (const [i, r] of score.samples()) {
    const d = renderNote(i, r), b = c.createBuffer(1, d.length, RATE)
    b.copyToChannel(d, 0)
    samples.set(i + r, b)
  }
  const bus = c.createGain(), wet = hall(c)
  bus.gain.value = volume
  bus.connect(master(c))
  wet.connect(bus)
  const s = new Stage(c, score, bus, wet, samples, 0.05)
  s.bar = from
  while (s.next < seconds) s.playBar()
  return c.startRendering()
}
