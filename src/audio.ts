/** Every sound is synthesised, so there is nothing to download. */
export class Audio {
  private ctx?: AudioContext
  private out!: GainNode
  private noise!: AudioBuffer
  muted = localStorage.getItem('skylinks.muted') === '1'

  start() {
    if (this.ctx) return void this.ctx.resume()
    const c = (this.ctx = new AudioContext())
    this.out = c.createGain()
    this.out.gain.value = this.muted ? 0 : 0.7
    this.out.connect(c.destination)
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
    const d = this.noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    this.ambience()
  }

  toggle() {
    this.muted = !this.muted
    localStorage.setItem('skylinks.muted', this.muted ? '1' : '0')
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.7, this.ctx.currentTime, 0.05)
    return this.muted
  }

  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', delay = 0) {
    const c = this.ctx
    if (!c) return
    const t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(f0, t)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur)
    o.connect(g).connect(this.out)
    o.start(t)
    o.stop(t + dur + 0.02)
  }

  private hiss(freq: number, q: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', delay = 0) {
    const c = this.ctx
    if (!c) return
    const t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.noise
    s.loop = true
    f.type = type
    f.frequency.value = freq
    f.Q.value = q
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur)
    s.connect(f).connect(g).connect(this.out)
    s.start(t, Math.random())
    s.stop(t + dur + 0.02)
  }

  putt(p: number) {
    this.tone(900 + p * 300, 320, 0.09, 0.3 + p * 0.3, 'triangle')
    this.hiss(2600, 1, 0.05, 0.2 + p * 0.3)
  }
  knock(p: number) {
    const v = Math.min(1, p / 6)
    this.tone(420 + v * 160, 190, 0.09, 0.12 + v * 0.3, 'triangle')
    this.hiss(1500, 1.5, 0.05, v * 0.25)
  }
  wood(p: number) {
    const v = Math.min(1, p / 6)
    this.tone(260, 120, 0.16, 0.25 + v * 0.3, 'triangle')
    this.hiss(700, 2, 0.08, 0.3)
  }
  boing() {
    this.tone(190, 520, 0.12, 0.35)
    this.tone(520, 240, 0.28, 0.25, 'sine', 0.1)
  }
  land(p: number) {
    this.tone(170, 75, 0.12, Math.min(0.5, p * 0.09))
    this.hiss(500, 0.7, 0.09, Math.min(0.3, p * 0.05), 'lowpass')
  }
  cup() {
    this.tone(700, 240, 0.08, 0.35, 'triangle')
    this.tone(420, 180, 0.1, 0.3, 'triangle', 0.09)
    this.tone(340, 150, 0.12, 0.22, 'triangle', 0.18)
  }
  cheer(good: boolean) {
    const n = good ? [523, 659, 784, 1047, 1319] : [523, 659, 784]
    n.forEach((f, i) => this.tone(f, f, 0.5, 0.16, 'triangle', 0.3 + i * 0.09))
  }
  splash() {
    this.hiss(900, 0.6, 0.55, 0.6, 'lowpass')
    this.hiss(3200, 0.8, 0.35, 0.2, 'bandpass', 0.05)
    this.tone(300, 90, 0.22, 0.25)
  }
  fuse() {
    this.hiss(5200, 2, 1.25, 0.12, 'highpass')
  }
  boom() {
    this.tone(150, 34, 0.55, 0.8)
    this.hiss(420, 0.5, 0.5, 0.7, 'lowpass')
  }
  /** The ball hopping aboard. */
  pop() {
    this.tone(320, 760, 0.14, 0.28, 'triangle')
    this.tone(620, 930, 0.1, 0.16, 'sine', 0.55)
  }
  /** Sputtering propeller that fades as the plane leaves. */
  engine(dur: number) {
    const c = this.ctx
    if (!c) return
    const t = c.currentTime, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain()
    o.type = 'sawtooth'
    o.frequency.setValueAtTime(46, t)
    o.frequency.linearRampToValueAtTime(92, t + 1.4)
    o.frequency.linearRampToValueAtTime(82, t + dur)
    f.type = 'lowpass'
    f.frequency.value = 520
    l.type = 'square'
    l.frequency.setValueAtTime(11, t)
    l.frequency.linearRampToValueAtTime(23, t + 1.4)
    lg.gain.value = 0.035
    g.gain.setValueAtTime(0.0001, t)
    g.gain.linearRampToValueAtTime(0.11, t + 0.4)
    g.gain.setValueAtTime(0.11, t + dur - 1.6)
    g.gain.linearRampToValueAtTime(0.0001, t + dur)
    l.connect(lg).connect(g.gain)
    // The flutter would leak through a closed gain, so everything passes a second one that shuts.
    const end = c.createGain()
    end.gain.setValueAtTime(1, t + dur - 1)
    end.gain.linearRampToValueAtTime(0, t + dur)
    o.connect(f).connect(g).connect(end).connect(this.out)
    for (const q of [o, l]) {
      q.start(t)
      q.stop(t + dur)
    }
  }
  /** Chain lift clicks, then the rush down. */
  rails(dur: number) {
    for (let t = 0; t < dur * 0.45; t += 0.16) this.tone(210, 150, 0.05, 0.11, 'square', t)
    this.hiss(520, 0.8, dur * 0.6, 0.3, 'bandpass', dur * 0.45)
    for (let t = dur * 0.48; t < dur; t += 0.09) this.tone(130, 90, 0.05, 0.13, 'triangle', t)
  }
  whoosh() {
    this.hiss(800, 1.2, 0.8, 0.22)
    this.tone(260, 780, 0.45, 0.1)
  }
  click() {
    this.tone(620, 820, 0.06, 0.14, 'triangle')
  }

  private ambience() {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain()
    s.buffer = this.noise
    s.loop = true
    f.type = 'lowpass'
    f.frequency.value = 480
    g.gain.value = 0.028
    l.frequency.value = 0.09
    lg.gain.value = 0.012
    l.connect(lg).connect(g.gain)
    s.connect(f).connect(g).connect(this.out)
    s.start()
    l.start()
    const chirp = () => {
      if (!document.hidden && !this.muted) {
        const b = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4)
        for (let i = 0; i < n; i++) this.tone(b * (1 + Math.random() * 0.15), b * 1.25, 0.07, 0.018, 'sine', i * 0.11)
      }
      setTimeout(chirp, 2500 + Math.random() * 6000)
    }
    setTimeout(chirp, 1500)
  }
}
