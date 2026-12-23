import { Effects, type EffectName, type LoopName } from './sound/effects'
import { hall, master, Music } from './sound/music'
import { ISLAND_TUNES, TRACKS, type TrackId } from './sound/tracks'

export type Choice = TrackId | 'auto'
export interface SoundSettings {
  on: boolean
  /** 0 to 1, as shown on the sliders. */
  music: number
  effects: number
  track: Choice
}
const KEY = 'skylinks.sound'

export function loadSettings(): SoundSettings {
  const s: SoundSettings = { on: localStorage.getItem('skylinks.muted') !== '1', music: 0.6, effects: 0.8, track: 'auto' }
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    const level = (x: unknown, d: number) => (typeof x === 'number' && x >= 0 && x <= 1 ? x : d)
    if (typeof v.on === 'boolean') s.on = v.on
    s.music = level(v.music, s.music)
    s.effects = level(v.effects, s.effects)
    if (v.track in TRACKS) s.track = v.track
  } catch {
    /* Unreadable settings: start fresh. */
  }
  return s
}

/** Every sound is synthesised, so there is nothing to download. */
export class Audio {
  settings = loadSettings()
  private ctx?: AudioContext
  private band?: Music
  private fx?: Effects
  private musicOut!: GainNode
  private fxOut!: GainNode
  private place: TrackId = 'start'

  constructor() {
    // Phones only allow sound from inside a tap. Every tap checks, because a call or a locked screen can stop it again.
    for (const e of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, () => this.start(), { capture: true, passive: true })
    const sleep = () => {
      if (document.hidden) void this.ctx?.suspend()
      else if (this.settings.on) void this.ctx?.resume().catch(() => {})
    }
    document.addEventListener('visibilitychange', sleep)
    addEventListener('pagehide', () => void this.ctx?.suspend())
    addEventListener('pageshow', sleep)
  }

  start() {
    if (document.hidden || !this.settings.on) return
    if (!this.ctx) this.build()
    // iPhones also report "interrupted", which the types do not know about.
    if (this.ctx!.state !== 'running') void this.ctx!.resume().catch(() => {})
  }

  private build() {
    const c = (this.ctx = new AudioContext({ latencyHint: 'interactive' })), out = master(c), room = hall(c)
    this.musicOut = c.createGain()
    this.fxOut = c.createGain()
    this.musicOut.gain.value = this.level('music')
    this.fxOut.gain.value = this.level('effects')
    this.musicOut.connect(out)
    this.fxOut.connect(out)
    const back = c.createGain()
    back.gain.value = 0.7
    room.connect(back).connect(this.fxOut)
    this.band = new Music(c, this.musicOut)
    this.fx = new Effects(c, this.fxOut, room, (to, hold) => this.band!.duck(to, hold))
    this.ambience(c)
    this.retune()
  }

  /** Squared, because ears hear loudness that way. */
  private level(k: 'music' | 'effects') {
    return this.settings[k] ** 2 * (k === 'music' ? 1.25 : 1.1)
  }

  set(change: Partial<SoundSettings>) {
    Object.assign(this.settings, change)
    localStorage.setItem(KEY, JSON.stringify(this.settings))
    const c = this.ctx
    if (this.settings.on) this.start()
    else if (c) void c.suspend()
    if (!c) return
    this.musicOut.gain.setTargetAtTime(this.level('music'), c.currentTime, 0.03)
    this.fxOut.gain.setTargetAtTime(this.level('effects'), c.currentTime, 0.03)
    this.retune()
  }

  /** Tell the band where we are: a hole number, or the start or end screen. */
  scene(at: number | 'start' | 'end') {
    this.place = typeof at === 'number' ? ISLAND_TUNES[(at - 1) % ISLAND_TUNES.length] : at
    this.retune()
  }
  private retune() {
    const { track, music } = this.settings
    void this.band?.play(music === 0 ? null : track === 'auto' ? this.place : track)
  }

  /** What is on the speakers now, for tests. */
  get status() {
    return { state: this.ctx?.state ?? 'none', tune: this.band?.now ?? null, time: this.ctx?.currentTime ?? 0 }
  }

  private get live() {
    return this.ctx?.state === 'running' && this.settings.effects > 0 ? this.fx : undefined
  }
  putt = (p: number) => this.live?.putt(p)
  wall = (p: number) => this.live?.wall(p)
  bumper = () => this.live?.bumper()
  land = (p: number, where?: 'grass' | 'sand') => this.live?.land(p, where)
  jump = (p: number) => this.live?.jump(p)
  sand = () => this.live?.sand()
  cup = () => this.live?.cup()
  result = (overPar: number, ace: boolean) => this.live?.result(overPar, ace)
  firework = () => this.live?.firework()
  splash = (p: number) => this.live?.splash(p)
  lost = () => this.live?.lost()
  mover = (kind: string, p: number) => this.live?.mover(kind, p)
  cannonLoad = () => this.live?.cannonLoad()
  cannonFire = () => this.live?.cannonFire()
  fly = () => this.live?.fly()
  click = () => this.live?.click()
  /** One-off sounds for the obstacles on holes 4 to 8. */
  effect = (n: EffectName) => this.live?.effect(n)
  /** Sounds that last: call every frame with a level from 0 to 1. */
  loop = (n: LoopName, level: number) => this.live?.loop(n, level)
  tick = (dt: number) => this.live?.tick(dt)

  /** Wind, and now and then a bird. */
  private ambience(c: AudioContext) {
    const n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain()
    s.buffer = b
    s.loop = true
    f.type = 'lowpass'
    f.frequency.value = 480
    g.gain.value = 0.022
    l.frequency.value = 0.09
    lg.gain.value = 0.01
    l.connect(lg).connect(g.gain)
    s.connect(f).connect(g).connect(this.fxOut)
    s.start()
    l.start()
    const chirp = () => {
      if (c.state === 'running') {
        const f0 = 2300 + Math.random() * 1500, k = 2 + Math.floor(Math.random() * 4)
        for (let i = 0; i < k; i++) {
          const t = c.currentTime + i * 0.11, o = c.createOscillator(), v = c.createGain(), h = f0 * (1 + Math.random() * 0.15)
          o.frequency.setValueAtTime(h, t)
          o.frequency.exponentialRampToValueAtTime(h * 1.2, t + 0.07)
          v.gain.setValueAtTime(0, t)
          v.gain.linearRampToValueAtTime(0.013, t + 0.012)
          v.gain.exponentialRampToValueAtTime(0.0005, t + 0.075)
          o.connect(v).connect(this.fxOut)
          o.start(t)
          o.stop(t + 0.09)
        }
      }
      setTimeout(chirp, 3500 + Math.random() * 8000)
    }
    setTimeout(chirp, 1500)
  }
}
