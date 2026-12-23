/**
 * Everything that sparkles. One Show draws the ball trail, particles, rings and glows in a handful of draw calls,
 * and plays the matching sound. All positions are in world space.
 */
import * as THREE from 'three'
import type { Audio } from './audio'
import type { Ball, Hit } from './physics'
import type { EffectName, LoopName } from './sound/effects'

export const CONFETTI = ['#e5533c', '#ffc743', '#fff3da', '#3f9c93', '#f5a0b4']
const STEAM = ['#ffffff', '#fdf1e2', '#e3f1ee']
const WATER = ['#e9fbf7', '#8fd6d2', '#4fb1b3']
const MAGIC = ['#ffe07a', '#f5a0b4', '#b9a2ea', '#fff8e4']
const SPARKS = ['#ffd34d', '#ff8a3d', '#fff8e4']
const GRASS = ['#8cc63f', '#6b9b35']
const SAND = ['#f4dca6', '#e3c281']
const WOOD = ['#cf9a5f', '#fff3da']

interface Bit { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; s: number; g: number; drag: number; c: THREE.Color; spin: number; a: number; grow: number }
interface Burst { n: number; speed: number; up: number; colors: string[]; size?: number; gravity?: number; life?: number; drag?: number; /** Paper instead of dots. */ paper?: boolean; /** Puffs that swell before they fade. */ grow?: number; from?: number }
interface Ring { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; t: number; max: number; to: number }
interface Glow { m: THREE.Sprite; t: number; max: number; s: number }

const UP = new THREE.Vector3(0, 1, 0)
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3()
const colour = new Map<string, THREE.Color>()
const col = (s: string) => colour.get(s) ?? (colour.set(s, new THREE.Color(s)), colour.get(s)!)
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

class Bits {
  mesh: THREE.InstancedMesh
  list: Bit[] = []
  constructor(geo: THREE.BufferGeometry, private max: number) {
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), max)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.setColorAt(0, col('#ffffff'))
  }
  add(b: Bit) {
    // When full, the oldest makes way, so a new effect always shows.
    if (this.list.length >= this.max) this.list.shift()
    this.list.push(b)
  }
  /** Bits right in front of the camera shrink, or they would fill the screen. */
  step(dt: number, eye: THREE.Vector3) {
    if (!this.list.length && !this.mesh.count) return
    this.list = this.list.filter((b) => (b.life -= dt) > 0)
    this.list.forEach((b, i) => {
      b.v.y -= b.g * dt
      b.v.multiplyScalar(Math.exp(-b.drag * dt))
      b.p.addScaledVector(b.v, dt)
      b.a += b.spin * dt
      const k = b.life / b.max, s = b.s * Math.min(1, k * 1.8) * (1 + b.grow * (1 - k)) * Math.min(1, b.p.distanceTo(eye) / 3)
      this.mesh.setMatrixAt(i, M.compose(b.p, b.spin ? Q.setFromEuler(E.set(b.a, b.a * 0.7, b.a * 0.4)) : Q.identity(), S.setScalar(s)))
      this.mesh.setColorAt(i, b.c)
    })
    this.mesh.count = this.list.length
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

/** A soft ribbon behind the ball: longer, wider and hotter the faster it goes. */
const LEN = 34
class Trail {
  mesh: THREE.Mesh
  private at: THREE.Vector3[] = []
  private heat: number[] = []
  private pos = new THREE.BufferAttribute(new Float32Array(LEN * 6), 3)
  private col = new THREE.BufferAttribute(new Float32Array(LEN * 8), 4)
  private c = new THREE.Color()
  private wait = 0
  constructor() {
    const g = new THREE.BufferGeometry(), idx: number[] = []
    for (let i = 0; i + 1 < LEN; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(idx)
    g.setAttribute('position', this.pos)
    g.setAttribute('color', this.col)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 6
    this.mesh.visible = false
  }
  clear() {
    this.at = []
    this.heat = []
  }
  step(dt: number, ball: THREE.Vector3, speed: number, eye: THREE.Vector3) {
    const h = Math.min(1, Math.max(0, (speed - 1.2) / 9))
    if (this.at[0] && this.at[0].distanceToSquared(ball) > 4) this.clear()
    this.wait += dt
    if (this.wait > 0.014 || !this.at.length) {
      this.wait = 0
      const p = this.at.length >= LEN ? this.at.pop()! : new THREE.Vector3()
      this.heat.length = Math.min(this.heat.length, LEN - 1)
      this.at.unshift(p.copy(ball))
      this.heat.unshift(h)
    } else this.at[0].copy(ball)
    const n = this.at.length
    this.mesh.visible = n > 2 && this.heat.some((x) => x > 0.01)
    if (!this.mesh.visible) return
    for (let i = 0; i < LEN; i++) {
      const j = Math.min(i, n - 1), p = this.at[j], q = this.at[Math.min(j + 1, n - 1)], r = this.at[Math.max(0, j - 1)], k = 1 - i / (LEN - 1), hot = this.heat[j]
      A.subVectors(r, q)
      B.subVectors(eye, p)
      C.crossVectors(A, B)
      const l = C.length()
      C.multiplyScalar(l > 1e-6 ? ((0.05 + hot * 0.1) * k ** 0.7) / l : 0)
      this.pos.setXYZ(i * 2, p.x + C.x, p.y + C.y, p.z + C.z)
      this.pos.setXYZ(i * 2 + 1, p.x - C.x, p.y - C.y, p.z - C.z)
      this.c.copy(col('#fff8e4')).lerp(col('#ffc743'), Math.min(1, hot * 1.8))
      if (hot > 0.55) this.c.lerp(col('#ff6a3d'), (hot - 0.55) * 2)
      const a = j === i ? Math.min(1, hot * 2.2) * 0.75 * k * k : 0
      this.col.setXYZW(i * 2, this.c.r, this.c.g, this.c.b, a)
      this.col.setXYZW(i * 2 + 1, this.c.r, this.c.g, this.c.b, a)
    }
    this.pos.needsUpdate = this.col.needsUpdate = true
  }
}

export class Show {
  private dots = new Bits(new THREE.IcosahedronGeometry(1, 2), 340)
  private paper = new Bits(new THREE.PlaneGeometry(1.7, 1), 260)
  private trail = new Trail()
  private rings: Ring[] = []
  private glows: Glow[] = []
  private later: { t: number; f: () => void }[] = []
  private jolt = 0
  private clock = 0
  private inSand = false
  private drip = 0
  private streamT = new Map<string, number>()

  constructor(scene: THREE.Scene, private audio: Audio, private calm: boolean) {
    const ring = new THREE.RingGeometry(0.86, 1, 44).rotateX(-Math.PI / 2)
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }))
      m.visible = false
      m.renderOrder = 5
      this.rings.push({ m, t: 0, max: 0, to: 1 })
      scene.add(m)
    }
    const cv = document.createElement('canvas')
    cv.width = cv.height = 64
    const x = cv.getContext('2d')!, gr = x.createRadialGradient(32, 32, 0, 32, 32, 32)
    gr.addColorStop(0, '#ffff')
    gr.addColorStop(0.35, '#fff8')
    gr.addColorStop(1, '#fff0')
    x.fillStyle = gr
    x.fillRect(0, 0, 64, 64)
    const map = new THREE.CanvasTexture(cv)
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
      m.visible = false
      this.glows.push({ m, t: 0, max: 0, s: 1 })
      scene.add(m)
    }
    scene.add(this.dots.mesh, this.paper.mesh, this.trail.mesh)
  }

  /* -------------------------------------------------------------- building blocks */
  burst(at: THREE.Vector3, o: Burst) {
    const to = o.paper ? this.paper : this.dots, life = o.life ?? 0.8
    for (let i = 0; i < o.n; i++) {
      const a = Math.random() * 6.283, r = o.speed * Math.sqrt(rnd((o.from ?? 0) ** 2, 1)), l = life * rnd(0.6, 1.3)
      to.add({
        p: at.clone(), v: new THREE.Vector3(Math.cos(a) * r, o.up * rnd(0.5, 1.2), Math.sin(a) * r), life: l, max: l, s: (o.size ?? 0.07) * rnd(0.6, 1.4), g: o.gravity ?? 9,
        drag: o.drag ?? (o.paper ? 1.6 : 0), c: col(o.colors[Math.floor(Math.random() * o.colors.length)]), spin: o.paper ? rnd(4, 11) * (Math.random() < 0.5 ? -1 : 1) : 0, a: Math.random() * 6, grow: o.grow ?? 0,
      })
    }
  }
  ring(at: THREE.Vector3, to: number, color: string, life = 0.5) {
    const r = this.rings.reduce((a, b) => (a.max - a.t < b.max - b.t ? a : b))
    r.t = 0
    r.max = life
    r.to = to
    r.m.position.copy(at)
    r.m.material.color.copy(col(color))
    r.m.visible = true
  }
  glow(at: THREE.Vector3, size: number, color: string, life = 0.3) {
    const g = this.glows.reduce((a, b) => (a.max - a.t < b.max - b.t ? a : b))
    g.t = 0
    g.max = life
    g.s = size
    g.m.position.copy(at)
    g.m.material.color.copy(col(color))
    g.m.visible = true
  }
  shake(k: number) {
    if (!this.calm) this.jolt = Math.max(this.jolt, k)
  }
  private after(t: number, f: () => void) {
    this.later.push({ t, f })
  }

  /* -------------------------------------------------------------- what the ball does */
  putt(at: THREE.Vector3, power: number) {
    this.audio.putt(power)
    this.burst(at, { n: 5 + Math.round(power * 12), speed: 1.2 + power * 1.6, up: 1.4 + power * 1.6, colors: ['#a5d850', '#7bb638'], size: 0.04 })
    this.ring(at.clone().add(A.set(0, 0.04, 0)), 0.45 + power * 0.9, '#fff8e4', 0.35)
    if (power > 0.7) this.shake(0.05 * power)
  }
  /** Sound and sparks for a physics hit. `foot` is the ground under the ball. */
  hit(h: Hit, at: THREE.Vector3, info: { mover?: string; sand?: boolean }) {
    const v = Math.min(1, h.power / 8), foot = at.clone().add(A.set(0, -0.12, 0))
    switch (h.kind) {
      case 'wall':
        this.audio.wall(h.power)
        if (h.power > 1.5) this.burst(at, { n: 3 + Math.round(v * 14), speed: 1 + v * 2.6, up: 1 + v * 1.8, colors: ['#fff3da', '#e2d3b6'], size: 0.045 })
        if (h.power > 4) {
          this.glow(at, 0.7 + v * 0.8, '#ffe2a8', 0.18)
          this.shake(v * 0.09)
        }
        break
      case 'bumper':
        this.audio.bumper()
        this.burst(at, { n: 14, speed: 2.4, up: 2.8, colors: CONFETTI, size: 0.06 })
        this.ring(foot, 1.15, '#ffc743', 0.4)
        this.glow(at, 1.4, '#ffd98a', 0.22)
        break
      case 'mover':
        this.audio.mover(info.mover ?? 'spinner', h.power)
        this.burst(at, { n: 8 + Math.round(v * 10), speed: 1.8 + v * 1.4, up: 2.2, colors: info.mover === 'snail' ? ['#f5a0b4', '#fff3da'] : WOOD, size: 0.055 })
        this.glow(at, 1.1, '#ffe2a8', 0.18)
        this.shake(0.04 + v * 0.07)
        break
      case 'land':
        this.audio.land(h.power, info.sand ? 'sand' : 'grass')
        if (h.power > 1.3) this.burst(foot, { n: 6 + Math.round(v * 16), speed: 1.4 + v * 1.8, up: 1.4 + v * 1.8, colors: info.sand ? SAND : GRASS, size: 0.05 })
        if (h.power > 3.5) {
          this.ring(foot.add(A.set(0, 0.04, 0)), 0.6 + v, '#fff3da', 0.4)
          this.shake(v * 0.1)
        }
        break
      case 'jump':
        this.audio.jump(h.power)
        this.burst(foot, { n: 5, speed: 0.8, up: 0.9, colors: GRASS, size: 0.04 })
        break
      case 'splash':
        this.splash(at, h.power)
        break
      case 'oob':
        this.audio.lost()
        this.burst(at, { n: 14, speed: 0.9, up: 0.9, colors: ['#fff3da', '#e2d3b6'], size: 0.09, gravity: 0.6, drag: 2, grow: 0.6 })
        break
      case 'cannon-in':
        this.audio.cannonLoad()
        this.burst(at, { n: 8, speed: 0.8, up: 1.4, colors: ['#d9c6ad', '#fff3da'], size: 0.08, gravity: 1, drag: 1.5, grow: 0.6 })
        for (let i = 0; i < 11; i++) this.after(0.12 + i * 0.11, () => this.burst(at.clone().add(A.set(0, 1.1, 0)), { n: 3, speed: 1.1, up: 1.6, colors: SPARKS, size: 0.035, life: 0.35 }))
        break
      case 'cannon-fire':
        this.audio.cannonFire()
        this.glow(at, 5, '#ffb765', 0.32)
        this.burst(at, { n: 46, speed: 3.4, up: 3.4, colors: ['#fff3da', '#d9c6ad', '#efe0c8'], size: 0.17, gravity: 0.6, drag: 1.6, life: 1.3, grow: 0.9 })
        this.burst(at, { n: 26, speed: 4.5, up: 6, colors: SPARKS, size: 0.05, life: 0.6 })
        this.ring(at, 3, '#fff3da', 0.55)
        this.shake(0.3)
        break
    }
  }
  splash(at: THREE.Vector3, power = 4) {
    const v = Math.min(1, 0.5 + power / 14)
    this.audio.splash(power)
    this.burst(at, { n: 22, speed: 0.55, up: 6.2 * v, colors: WATER, size: 0.1 })
    this.burst(at, { n: 30, speed: 2.7, up: 3.6 * v, colors: WATER, size: 0.07, from: 0.7 })
    const top = at.clone().add(A.set(0, 0.05, 0))
    ;[0, 0.16, 0.34].forEach((t, i) => this.after(t, () => this.ring(top, 1.1 + i * 0.65, '#f2fffb', 0.9)))
    this.after(0.62, () => this.burst(top, { n: 9, speed: 0.5, up: 2.2, colors: WATER, size: 0.05 }))
  }
  /** Ball in the cup. A hole in one brings out the fireworks. */
  cup(at: THREE.Vector3, overPar: number, ace: boolean) {
    this.audio.cup()
    this.audio.result(overPar, ace)
    const top = at.clone().add(A.set(0, 0.2, 0))
    this.glow(top, ace ? 4.5 : 2.2, '#ffe08a', ace ? 0.9 : 0.5)
    this.ring(top, ace ? 3.2 : 1.5, '#ffc743', 0.7)
    this.burst(top, { n: 24, speed: 0.7, up: 4.2, colors: SPARKS, size: 0.05, gravity: 5, life: 1 })
    const good = overPar <= 0
    this.after(0.3, () => {
      this.burst(top, { n: ace ? 90 : good ? 54 : 22, speed: ace ? 4.6 : 3.2, up: ace ? 9.5 : 7.4, colors: CONFETTI, size: 0.1, gravity: 5.5, life: ace ? 2.8 : 2, paper: true })
      if (overPar < 0) this.ring(top, 2.4, '#fff8e4', 0.8)
    })
    if (!ace) return
    this.shake(0.12)
    for (let i = 0; i < 4; i++) this.after(0.6 + i * 0.32, () => this.burst(top, { n: 34, speed: 3.6, up: 9 + i, colors: CONFETTI, size: 0.1, gravity: 5, life: 2.4, paper: true }))
    ;[1.78, 2.2, 2.6].forEach((t, i) => this.after(t, () => this.firework(top.clone().add(A.set((i - 1) * 2.6, 3.4 + (i % 2) * 1.1, rnd(-1.5, 1.5))))))
  }
  firework(at: THREE.Vector3) {
    this.glow(at, 4.2, '#ffd98a', 0.4)
    const colors = [CONFETTI[Math.floor(Math.random() * CONFETTI.length)], '#fff8e4', '#ffc743']
    for (let i = 0; i < 46; i++) {
      A.randomDirection().multiplyScalar(rnd(3.6, 4.6))
      const l = rnd(0.8, 1.25)
      this.dots.add({ p: at.clone(), v: A.clone(), life: l, max: l, s: rnd(0.05, 0.09), g: 2.6, drag: 1.7, c: col(colors[i % 3]), spin: 0, a: 0, grow: 0 })
    }
  }
  rain(at: THREE.Vector3) {
    this.burst(at, { n: 3, speed: 1.5, up: 1.2, colors: CONFETTI, size: 0.13, gravity: 2, life: 2.8, paper: true })
  }

  /* -------------------------------------------------------------- obstacles on holes 4 to 8 */
  /** A one-off moment for an obstacle: its sound and its sparkle together. */
  play(name: EffectName, at: THREE.Vector3) {
    this.audio.effect(name)
    const p = at.clone()
    switch (name) {
      case 'plane-catch':
      case 'plane-drop':
        this.burst(p, { n: 14, speed: 1.6, up: 1.2, colors: STEAM, size: 0.11, gravity: 0.4, drag: 2, grow: 0.8 })
        this.ring(p, 0.9, '#fff8e4', 0.4)
        break
      case 'geyser-warn':
        for (let i = 0; i < 6; i++) this.after(i * 0.12, () => this.burst(p, { n: 3, speed: 0.6, up: 1.6, colors: WATER, size: 0.06, life: 0.5 }))
        this.ring(p, 0.8, '#f2fffb', 0.7)
        break
      case 'geyser':
        this.shake(0.12)
        this.ring(p, 1.7, '#f2fffb', 0.6)
        for (let i = 0; i < 7; i++)
          this.after(i * 0.09, () => {
            this.burst(p, { n: 9, speed: 0.6, up: 9.5 - i * 0.6, colors: WATER, size: 0.1, life: 1 })
            this.burst(p, { n: 4, speed: 0.9, up: 5.5, colors: STEAM, size: 0.2, gravity: -0.4, drag: 1.6, life: 1.3, grow: 1.4 })
          })
        break
      case 'cart-board':
        this.burst(p, { n: 10, speed: 1.4, up: 1.8, colors: ['#ffc743', '#fff8e4'], size: 0.05 })
        break
      case 'cart-bump':
        this.burst(p, { n: 24, speed: 3.2, up: 3, colors: SPARKS, size: 0.04, life: 0.5 })
        this.glow(p, 1.5, '#ffb765', 0.2)
        this.shake(0.12)
        break
      case 'magic-door':
      case 'magic-arrive':
        this.glow(p, 2.8, name === 'magic-door' ? '#c9b2ff' : '#ffe08a', 0.6)
        this.ring(p, 1.4, '#f5a0b4', 0.6)
        this.burst(p, { n: 38, speed: 1.9, up: 2.6, colors: MAGIC, size: 0.065, gravity: 1, drag: 1.2, life: 1.2 })
        break
      case 'gate-open':
        this.burst(p, { n: 10, speed: 1.2, up: 0.8, colors: ['#e2d3b6', '#fff3da'], size: 0.07, gravity: 1, drag: 1.5, grow: 0.6 })
        break
      case 'gate-close':
        this.after(0.68, () => {
          this.burst(p, { n: 26, speed: 2.6, up: 1, colors: ['#e2d3b6', '#fff3da'], size: 0.11, gravity: 1, drag: 2, grow: 0.8 })
          this.shake(0.14)
        })
        break
      case 'pinball':
        this.burst(p, { n: 18, speed: 2.8, up: 3, colors: CONFETTI, size: 0.06 })
        this.ring(p, 1.3, '#ff8a3d', 0.4)
        this.glow(p, 1.9, '#ffd98a', 0.25)
        break
      case 'flipper':
        this.burst(p, { n: 8, speed: 2, up: 1.6, colors: SPARKS, size: 0.045 })
        break
      case 'coin':
        this.burst(p, { n: 16, speed: 1.6, up: 3, colors: ['#ffc743', '#fff8e4'], size: 0.055 })
        break
    }
  }
  /**
   * Something that lasts, like a flying plane or a rolling cart. Call it every frame with where it is and a level from
   * 0 to 1; the sound fades with distance from the ball. Stop calling and it fades out.
   */
  keep(name: LoopName, at: THREE.Vector3, level: number, dt: number) {
    const near = Math.max(0, 1 - at.distanceTo(this.ball) / (name === 'plane' ? 26 : 15))
    this.audio.loop(name, level * near ** 1.3)
    const every = { plane: 0.05, cart: 0.06, vent: 0.07, gate: 0.12 }[name as string]
    if (!every || level < 0.05) return
    const t = (this.streamT.get(name) ?? 0) + dt
    if (t < every) return void this.streamT.set(name, t)
    this.streamT.set(name, 0)
    if (name === 'plane') this.burst(at, { n: 1, speed: 0.15, up: 0.1, colors: STEAM, size: 0.1, gravity: 0, life: 1.1, grow: 0.7 })
    else if (name === 'cart') this.burst(at, { n: 2, speed: 1.3, up: 1.2, colors: SPARKS, size: 0.03, life: 0.35 })
    else if (name === 'vent') this.burst(at, { n: 1, speed: 0.25, up: 1.5, colors: STEAM, size: 0.14, gravity: -0.3, drag: 0.8, life: 1.2, grow: 1.2 })
    else this.burst(at, { n: 1, speed: 0.5, up: 0.2, colors: ['#e2d3b6'], size: 0.05, gravity: 3 })
  }

  /* -------------------------------------------------------------- every frame */
  private ball = new THREE.Vector3()
  /** Move everything on. `playing` is false on the start, end and flying screens. */
  step(dt: number, ball: Ball, at: THREE.Vector3, playing: boolean, eye: THREE.PerspectiveCamera) {
    this.clock += dt
    this.ball.copy(at)
    const due = this.later.filter((l) => (l.t -= dt) <= 0)
    if (due.length) {
      this.later = this.later.filter((l) => l.t > 0)
      for (const l of due) l.f()
    }
    const rolling = playing && ball.phase === 'roll', moving = rolling || (playing && ball.phase === 'air')
    const speed = moving ? Math.hypot(ball.vx, ball.vy, ball.phase === 'air' ? ball.vz : 0) : 0
    if (!playing || ball.phase === 'lost' || ball.phase === 'cannon') this.trail.clear()
    else this.trail.step(dt, at, speed, eye.position)
    if (!playing) this.trail.mesh.visible = false

    this.audio.loop('roll', rolling ? Math.min(1, speed / 11) : 0)
    const sand = rolling && ball.c.inSand(ball.x, ball.y)
    if (sand && !this.inSand && speed > 1) this.audio.sand()
    this.inSand = sand
    if (sand && speed > 0.6 && (this.drip += dt) > 0.03) {
      this.drip = 0
      this.burst(at, { n: 2, speed: 0.6, up: 0.8 + speed * 0.12, colors: SAND, size: 0.04, life: 0.5 })
    }
    if (playing) {
      const d = ball.c.d, close = (x: number, y: number, r: number) => Math.max(0, 1 - Math.hypot(ball.x - x, ball.y - y) / r)
      this.audio.loop('windmill', Math.max(0, ...d.movers.filter((m) => m.kind === 'rotor').map((m) => close(m.x, m.y, 9))))
      this.audio.loop('river', Math.max(0, ...d.falls.map((f) => close(f.x, f.y, 14))))
    }
    this.audio.tick(dt)

    this.dots.step(dt, eye.position)
    this.paper.step(dt, eye.position)
    for (const r of this.rings) {
      if (!r.m.visible) continue
      const k = (r.t += dt) / r.max
      if (k >= 1) r.m.visible = false
      r.m.scale.setScalar(0.15 + r.to * (1 - (1 - Math.min(1, k)) ** 3))
      r.m.material.opacity = 0.85 * Math.max(0, 1 - k) ** 1.4
    }
    for (const g of this.glows) {
      if (!g.m.visible) continue
      const k = (g.t += dt) / g.max
      if (k >= 1) g.m.visible = false
      g.m.scale.setScalar(g.s * (0.7 + 0.5 * k))
      g.m.material.opacity = 0.8 * Math.max(0, 1 - k)
    }
    if (this.jolt > 0.002) {
      eye.position.addScaledVector(UP, Math.sin(this.clock * 71) * this.jolt)
      eye.position.x += Math.sin(this.clock * 57 + 1) * this.jolt * 0.7
      eye.updateMatrixWorld()
      this.jolt *= Math.exp(-dt * 8)
    }
  }
  clear() {
    this.trail.clear()
    this.later = []
  }
}
