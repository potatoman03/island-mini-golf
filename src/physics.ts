/**
 * Mini-golf physics in course space (x right, y down the course, z up, metres).
 * The lane is a height field with curbs as 2D segments, so it is fast, deterministic and tunnel-proof.
 */
import { HOP, pickDrop, ridePose, type RideData } from './ride'

import { stepDoor, stepGadgets, tired, type Exit, type Gadgets } from './gadgets'

export type Pt = [number, number]

export interface Mover {
  kind: 'rotor' | 'pendulum' | 'spinner' | 'snail'
  x: number
  y: number
  z: number
  omega?: number
  blades?: number
  length?: number
  amp?: number
  period?: number
}

export interface Instance {
  k: string
  p: [number, number, number]
  r: number
  s: number
  c: string | null
}

export interface CourseData {
  hole: number
  name: string
  par: number
  origin: Pt
  size: number
  cell: number
  grid: Pt
  tee: Pt
  aim: Pt
  cup: [number, number, number]
  cupR: number
  level: number
  fairway: Pt[][]
  walls: Pt[][]
  curbH: number
  curbW: number
  path: [number, number, number, number][][]
  sand: [number, number, number, number][]
  greens: [number, number, number][]
  bumpers: [number, number, number][]
  movers: Mover[]
  solids: [number, number, number, number, number][]
  cannon: { x: number; y: number; z: number; target: Pt; apex: number; mouth: number } | null
  ride?: RideData | null
  /** Circles of raised ground: x, y, radius, height. Water inside them sits that much higher. */
  /** Circles where no grass should poke through: x, y, radius. */
  clearings?: [number, number, number][]
  lifts?: [number, number, number, number][]
  gadgets?: Gadgets | null
  falls: { x: number; y: number; z: number; dx: number; dy: number; w: number; drop: number }[]
  instances: Instance[]
  outline: Pt[]
  center: Pt
  radius: number
  theme: { grass: string[]; fair: string[]; green: string[]; leaves: string[]; pines: string[]; rock: string }
  props: [string, number, number][]
}

export type HitKind = 'wall' | 'bumper' | 'mover' | 'land' | 'cup' | 'splash' | 'oob' | 'cannon-in' | 'cannon-fire' | 'rest' | 'jump' | 'ride-in' | 'ride-go' | 'ride-out' | 'geyser' | 'flipper' | 'gate' | 'door-in' | 'door-out'
export interface Hit {
  kind: HitKind
  x: number
  y: number
  z: number
  power: number
  index?: number
}

export type Phase = 'rest' | 'roll' | 'air' | 'cannon' | 'ride' | 'door' | 'sunk' | 'lost'

export const R = 0.15
const G = 9.8
const FRICTION = 2.0
const SAND = 9
export const V_MAX = 12.5
export const DT = 1 / 240

/**
 * Rolling distance grows with the square of speed, so speed follows a root of the pull:
 * half a pull rolls a bit under half as far as a full one, and the last few pixels are never a cliff.
 */
export const powerToSpeed = (p: number) => V_MAX * Math.pow(Math.min(1, Math.max(0.004, p)), 0.62)

const hyp = Math.hypot

export class Course {
  private lane: Int16Array
  private terr: Int16Array
  private segs: Float64Array
  private nx: number
  private ny: number

  constructor(public d: CourseData, heights: ArrayBuffer) {
    ;[this.nx, this.ny] = d.grid
    const n = this.nx * this.ny
    this.lane = new Int16Array(heights, 0, n)
    this.terr = new Int16Array(heights, n * 2, n)
    const s: number[] = []
    for (const w of d.walls) for (let i = 0; i + 1 < w.length; i++) s.push(w[i][0], w[i][1], w[i + 1][0], w[i + 1][1])
    this.segs = new Float64Array(s)
  }

  private sample(g: Int16Array, x: number, y: number) {
    const { origin, cell } = this.d
    const u = Math.min(this.nx - 1.001, Math.max(0, (x - origin[0]) / cell))
    const v = Math.min(this.ny - 1.001, Math.max(0, (y - origin[1]) / cell))
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, k = j * this.nx + i
    return ((g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + this.nx] * (1 - a) + g[k + this.nx + 1] * a) * b) * 0.0002
  }

  laneZ = (x: number, y: number) => this.sample(this.lane, x, y)
  terrainZ = (x: number, y: number) => this.sample(this.terr, x, y)

  /** Water level here; a hole's second island can sit higher than its first. */
  waterZ(x: number, y: number) {
    let z = this.d.level
    for (const [lx, ly, r, up] of this.d.lifts ?? []) if (hyp(x - lx, y - ly) < r) z = this.d.level + up
    return z
  }

  onLane(x: number, y: number) {
    for (const poly of this.d.fairway) {
      let c = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i], [xj, yj] = poly[j]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c
      }
      if (c) return true
    }
    return false
  }

  inSand(x: number, y: number) {
    return this.d.sand.some(([sx, sy, rx, ry]) => hyp((x - sx) / rx, (y - sy) / ry) < 0.95)
  }

  /** Nearest curb point, written to out as [distance, x, y]. */
  nearestWall(x: number, y: number, out: number[]) {
    const s = this.segs
    let best = 1e9
    for (let i = 0; i < s.length; i += 4) {
      const ax = s[i], ay = s[i + 1], dx = s[i + 2] - ax, dy = s[i + 3] - ay
      let t = ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)
      t = t < 0 ? 0 : t > 1 ? 1 : t
      const px = ax + dx * t, py = ay + dy * t
      const q = (x - px) ** 2 + (y - py) ** 2
      if (q < best) {
        best = q
        out[1] = px
        out[2] = py
      }
    }
    out[0] = Math.sqrt(best)
  }

  /** Direction worth facing from here: down the lane, or at the cup when it is close. */
  guide(x: number, y: number): Pt {
    const { cup, path, cannon, ride } = this.d
    const dc = hyp(cup[0] - x, cup[1] - y)
    if (dc < 6 || (cannon && y > 8)) return [cup[0] - x, cup[1] - y]
    let best = 1e9, bp = 0, bs = 0, bt = 0
    path.forEach((p, k) => {
      for (let i = 0; i + 1 < p.length; i++) {
        const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1]
        const t = Math.min(1, Math.max(0, ((x - p[i][0]) * dx + (y - p[i][1]) * dy) / (dx * dx + dy * dy)))
        const q = hyp(x - p[i][0] - dx * t, y - p[i][1] - dy * t)
        if (q < best) [best, bp, bs, bt] = [q, k, i, t]
      }
    })
    const doors = this.d.gadgets?.doors
    if (doors && bp === 0 && y > doors.y - 4.5) {
      const near = doors.xs.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a))
      return [near - x, doors.y + 1 - y]
    }
    // Off the main lanes there is a side lane with a big geyser: face that.
    const vent = best > 2.3 && this.d.gadgets?.geysers?.find((g) => g.big && hyp(g.x - x, g.y - y) > 0.3)
    if (vent) return [vent.x - x, vent.y - y]
    let left = 4.5
    const boards = ride && bp < ride.leg, last = boards ? ride.leg : path.length
    for (let k = bp; k < last; k++) {
      const p = path[k]
      for (let i = k === bp ? bs : 0; i + 1 < p.length; i++) {
        const t0 = k === bp && i === bs ? bt : 0
        const dx = p[i + 1][0] - p[i][0], dy = p[i + 1][1] - p[i][1], l = hyp(dx, dy) * (1 - t0)
        if (l >= left) {
          const t = t0 + (left / l) * (1 - t0)
          return [p[i][0] + dx * t - x, p[i][1] + dy * t - y]
        }
        left -= l
      }
    }
    const end = boards ? ride.board : cannon ? [cannon.x, cannon.y] : cup
    return [end[0] - x, end[1] - y]
  }
}

/** Position and angle of each moving obstacle at time t. */
export function moverPose(m: Mover, t: number) {
  if (m.kind === 'rotor' || m.kind === 'spinner') return { a: m.omega! * t, x: m.x, v: m.omega! }
  const w = (Math.PI * 2) / m.period!
  if (m.kind === 'pendulum') return { a: m.amp! * Math.sin(w * t), x: m.x, v: m.amp! * w * Math.cos(w * t) }
  return { a: Math.cos(w * t) >= 0 ? 0 : Math.PI, x: m.x + m.amp! * Math.sin(w * t), v: m.amp! * w * Math.cos(w * t) }
}

export class Ball {
  x = 0
  y = 0
  z = 0
  vx = 0
  vy = 0
  vz = 0
  phase: Phase = 'rest'
  /** Seconds spent in the current shot. */
  shot = 0
  hits: Hit[] = []
  private off = 0
  timer = 0
  soft = false
  exit?: Exit
  private near = [0, 0, 0]
  private cool = 0
  /** Where the ride will let go, chosen on boarding. */
  drop: Pt | null = null
  /** Floating down under a parachute. */
  chute = false
  private from = [0, 0, 0]

  /** rand picks where the plane drops the ball; pass your own to make a shot repeatable. */
  constructor(public c: Course, public rand: () => number = Math.random) {
    this.place(c.d.tee[0], c.d.tee[1])
  }

  place(x: number, y: number) {
    this.x = x
    this.y = y
    this.z = this.c.laneZ(x, y) + R
    this.vx = this.vy = this.vz = this.off = this.timer = this.shot = 0
    this.soft = this.chute = false
    this.phase = 'rest'
  }

  shoot(dx: number, dy: number, power: number) {
    const l = hyp(dx, dy) || 1, v = powerToSpeed(power)
    this.vx = (dx / l) * v
    this.vy = (dy / l) * v
    this.vz = 0
    this.shot = this.off = 0
    this.phase = 'roll'
  }

  get speed() {
    return hyp(this.vx, this.vy)
  }

  hit(kind: HitKind, power = 0, index?: number) {
    this.hits.push({ kind, x: this.x, y: this.y, z: this.z, power, index })
  }

  /** Push out along (nx, ny) and reflect relative to a surface moving at (sx, sy). */
  private bounce(nx: number, ny: number, depth: number, e: number, sx = 0, sy = 0) {
    this.x += nx * depth
    this.y += ny * depth
    const vn = (this.vx - sx) * nx + (this.vy - sy) * ny
    if (vn >= 0) return 0
    this.vx -= (1 + e) * vn * nx
    this.vy -= (1 + e) * vn * ny
    return -vn
  }

  step(t: number, movers = true) {
    const { c } = this, { d } = c
    if (this.phase === 'rest' && movers && d.gadgets) stepGadgets(this, d.gadgets, t)
    if (this.phase === 'rest' || this.phase === 'lost') return
    if (this.phase === 'door') return stepDoor(this)
    if (this.phase === 'cannon') return this.stepCannon()
    if (this.phase === 'ride') return this.stepRide()
    if (this.phase === 'sunk') {
      const floor = d.cup[2] - 0.44 + R
      this.vz -= G * DT
      this.z += this.vz * DT
      this.x += (d.cup[0] - this.x) * 0.05
      this.y += (d.cup[1] - this.y) * 0.05
      if (this.z < floor) {
        this.z = floor
        this.vz *= -0.3
      }
      return
    }
    this.shot += DT
    this.cool -= DT
    const ox = this.x, oy = this.y
    this.x += this.vx * DT
    this.y += this.vy * DT

    this.collideWalls()
    this.collideSolids()
    if (movers) this.collideMovers(t)
    if (movers && d.gadgets) stepGadgets(this, d.gadgets, t)
    if ((this.phase as Phase) === 'door') return

    let on = c.onLane(this.x, this.y)
    let ground: number
    if (on) {
      ground = c.laneZ(this.x, this.y)
      if (ground - (this.z - R) > 0.22) {
        // The face of a ledge seen from below.
        this.x = ox
        this.y = oy
        this.vx *= -0.35
        this.vy *= -0.35
        this.phase = 'air'
        on = c.onLane(ox, oy)
        ground = on ? c.laneZ(ox, oy) : c.terrainZ(ox, oy)
      }
    } else {
      ground = c.terrainZ(this.x, this.y)
      c.nearestWall(this.x, this.y, this.near)
      if (this.near[0] < d.curbW) ground = Math.max(ground, c.laneZ(this.near[1], this.near[2]) + d.curbH)
    }

    const e = 0.06
    const at = on ? c.laneZ : c.terrainZ
    const gx = (at(this.x + e, this.y) - at(this.x - e, this.y)) / (2 * e)
    const gy = (at(this.x, this.y + e) - at(this.x, this.y - e)) / (2 * e)

    const back = 0.4 / (this.speed || 1), fromLane = !on && c.onLane(this.x - this.vx * back, this.y - this.vy * back)
    if (this.phase === 'roll' && fromLane && this.near[0] >= d.curbW - 0.05 && hyp(gx, gy) > 0.7) {
      // Leaving the lip of a ledge or ramp: carry the slope we were climbing just before it.
      const v = this.speed || 1, k = 0.3
      const bx = this.x - (this.vx / v) * 0.1, by = this.y - (this.vy / v) * 0.1
      this.vz = ((c.laneZ(bx, by) - c.laneZ(bx - (this.vx / v) * k, by - (this.vy / v) * k)) / k) * v
      this.z = Math.max(this.z, c.laneZ(ox, oy) + R)
      this.phase = 'air'
      if (this.vz > 0.6) this.hit('jump', this.vz)
    }
    if (this.phase === 'roll') {
      const next = this.z + this.vz * DT - 0.5 * G * DT * DT
      if (ground + R < next - 0.004) {
        this.phase = 'air'
        // Rough banks beside the course are soft: they may hop a ball, never launch it.
        if (!on && !fromLane && this.near[0] >= d.curbW) this.vz = Math.min(this.vz, 1.5)
        if (this.vz > 0.6) this.hit('jump', this.vz)
      }
    }
    if (this.phase === 'air') {
      this.vz -= G * DT
      if (this.chute) this.vz += (Math.max(this.vz, -2.9) - this.vz) * 0.03
      this.z += this.vz * DT
      if (this.z <= ground + R) {
        this.chute = false
        const l = Math.sqrt(1 + gx * gx + gy * gy)
        const nx = -gx / l, ny = -gy / l, nz = 1 / l
        const vn = this.vx * nx + this.vy * ny + this.vz * nz
        this.z = ground + R
        if (vn < 0) {
          const k = vn < -1.4 && !this.soft ? 1.38 : 1
          this.vx -= k * vn * nx
          this.vy -= k * vn * ny
          this.vz -= k * vn * nz
          if (vn < -0.8) this.hit('land', -vn)
          if (k === 1) this.phase = 'roll'
          if (this.soft) {
            const s = 2.2 / Math.max(2.2, this.speed)
            this.vx *= s
            this.vy *= s
            this.soft = false
          }
        }
      }
    } else {
      this.z = ground + R
      this.vx -= G * gx * DT
      this.vy -= G * gy * DT
      const v = this.speed, f = (on ? (c.inSand(this.x, this.y) ? SAND : FRICTION) : 7) + v * 0.05
      const k = Math.max(0, v - f * DT) / (v || 1)
      this.vx *= k
      this.vy *= k
      this.vz = this.vx * gx + this.vy * gy
      if (on && this.speed < 0.05 && hyp(gx, gy) * G < f) {
        this.phase = 'rest'
        this.vx = this.vy = this.vz = 0
        this.hit('rest')
        return
      }
    }

    if (this.checkCup()) return
    const k = d.cannon
    if (k && this.phase === 'roll' && hyp(this.x - k.x, this.y - k.y) < k.mouth) {
      this.phase = 'cannon'
      this.timer = 0
      this.hit('cannon-in')
      return
    }
    const b = d.ride
    if (b && this.z < c.laneZ(b.board[0], b.board[1]) + 1.2 && hyp(this.x - b.board[0], this.y - b.board[1]) < b.board[2]) {
      this.phase = 'ride'
      this.timer = 0
      this.from = [this.x, this.y, this.z]
      this.drop = pickDrop(b, this.rand)
      this.hit('ride-in')
      return
    }
    if (this.z < c.waterZ(this.x, this.y) + 0.02 && !on) {
      this.phase = 'lost'
      this.hit('splash', Math.abs(this.vz) + this.speed)
      return
    }
    if (!on && this.phase === 'roll') {
      this.off += DT
      if (this.off > 0.7) {
        this.phase = 'lost'
        this.hit('oob')
      }
    } else this.off = 0
    if (this.shot > 25) {
      this.phase = on ? 'rest' : 'lost'
      this.vx = this.vy = this.vz = 0
      this.hit(on ? 'rest' : 'oob')
    }
  }

  private checkCup() {
    const { cup, cupR } = this.c.d
    const dx = cup[0] - this.x, dy = cup[1] - this.y, q = hyp(dx, dy)
    if (q > 0.62 || this.z - R > cup[2] + 0.12) return false
    const v = this.speed
    if ((q < cupR * 0.95 && v < 3.4) || (q < cupR * 0.6 && v < 5.6) || (q < 0.12 && v < 8)) {
      this.phase = 'sunk'
      this.vx = this.vy = 0
      this.vz = -0.4
      this.hit('cup', v)
      return true
    }
    if (v < 2.2) {
      // A little kindness around the rim.
      this.vx += (dx / q) * 3.2 * DT
      this.vy += (dy / q) * 3.2 * DT
    }
    return false
  }

  private collideWalls() {
    const n = this.near, c = this.c
    for (let i = 0; i < 2; i++) {
      c.nearestWall(this.x, this.y, n)
      if (n[0] >= R || n[0] < 1e-6) return
      const base = c.laneZ(n[1], n[2])
      if (this.z - R > base + c.d.curbH - 0.02 || this.z < base - 0.3) return
      let nx = (this.x - n[1]) / n[0], ny = (this.y - n[2]) / n[0], depth = R - n[0]
      if (!c.onLane(this.x, this.y)) {
        // Coming off the curb from outside: the stone is solid, so stay out unless rolling over its top.
        if (this.z - R > base + c.d.curbH - 0.08) return
        depth = R - n[0]
      }
      const v = this.bounce(nx, ny, depth, 0.8)
      if (v > 0.35) this.hit('wall', v)
    }
  }

  private collideSolids() {
    const { d } = this.c
    d.bumpers.forEach(([bx, by, br], i) => {
      const dx = this.x - bx, dy = this.y - by, q = hyp(dx, dy)
      if (q > br + R || q < 1e-6 || this.z - R > this.c.laneZ(bx, by) + 0.75) return
      const v = this.bounce(dx / q, dy / q, br + R - q, d.gadgets?.pop ? 0.9 * tired(this.shot) : 0.9)
      if (v > (d.gadgets ? 0 : 0.15)) {
        const vn = (this.vx * dx + this.vy * dy) / q, add = Math.max(0, (d.gadgets?.pop ? d.gadgets.pop * tired(this.shot) : 3.4) - vn)
        this.vx += (dx / q) * add
        this.vy += (dy / q) * add
        // Never straight back the way it came, or a dead-centre hit on a slope could repeat for ever.
        if (d.gadgets) this.vx += (dx < 0 ? -1 : 1) * Math.min(1.6, 0.2 + this.shot * 0.12)
        this.hit('bumper', v, i)
      }
    })
    for (const [sx, sy, hx, hy, top] of d.solids) {
      if (this.z - R > top) continue
      const px = Math.min(sx + hx, Math.max(sx - hx, this.x)), py = Math.min(sy + hy, Math.max(sy - hy, this.y))
      const dx = this.x - px, dy = this.y - py, q = hyp(dx, dy)
      if (q >= R || q < 1e-6) continue
      const v = this.bounce(dx / q, dy / q, R - q, 0.7)
      if (v > 0.35) this.hit('wall', v)
    }
    const k = d.cannon
    if (k) {
      for (const s of [-1, 1]) {
        const wx = k.x + s * 0.92, py = Math.min(k.y + 0.7, Math.max(k.y - 0.7, this.y))
        const dx = this.x - wx, dy = this.y - py, q = hyp(dx, dy)
        if (q < R + 0.1 && q > 1e-6 && this.z < 1.4) {
          const v = this.bounce(dx / q, dy / q, R + 0.1 - q, 0.6)
          if (v > 0.35) this.hit('wall', v)
        }
      }
    }
  }

  private collideMovers(t: number) {
    this.c.d.movers.forEach((m, i) => {
      const p = moverPose(m, t)
      let v = 0
      if (m.kind === 'rotor') {
        const dy = this.y - m.y
        if (Math.abs(dy) > R + 0.08) return
        const dx = this.x - m.x, dz = this.z - m.z
        for (let k = 0; k < m.blades!; k++) {
          const a = p.a + (k * Math.PI * 2) / m.blades!, s = Math.sin(a), co = Math.cos(a)
          const al = dx * s + dz * co, pe = dx * co - dz * s
          if (al < 0.6 || al > m.length! + 0.06 || pe < -0.07 - R * 0.8 || pe > 0.65 + R * 0.8) continue
          const side = dy * this.vy > 0 ? -Math.sign(this.vy) : Math.sign(dy) || -1
          v = Math.max(1, Math.abs(this.vy))
          this.y = m.y + side * (R + 0.09)
          this.vy = side * Math.max(0.8, Math.abs(this.vy) * 0.45)
          this.vx += p.v * al * co * 0.35
          break
        }
      } else if (m.kind === 'pendulum') {
        const L = m.length!, lx = m.x + L * Math.sin(-p.a), lz = m.z - L * Math.cos(p.a)
        const dz = lz - this.z, rr = 0.29 + R
        if (Math.abs(dz) >= rr) return
        v = this.capsule(lx, m.y - 0.6, lx, m.y + 0.6, Math.sqrt(rr * rr - dz * dz), 0.6, () => [-L * p.v * Math.cos(p.a), 0])
      } else if (m.kind === 'spinner') {
        if (this.z > (this.c.d.gadgets ? this.c.laneZ(this.x, this.y) : m.z) + 0.45 + R) return
        const cx = Math.cos(p.a) * m.length!, cy = Math.sin(p.a) * m.length!
        const pep = this.c.d.gadgets?.pop ? tired(this.shot) : 1
        v = this.capsule(m.x - cx, m.y - cy, m.x + cx, m.y + cy, 0.13 + R, 0.75 * pep, (qx, qy) => [-(qy - m.y) * p.v * pep, (qx - m.x) * p.v * pep])
        // A tired pinball slides off the end of an arm instead of being tapped back uphill.
        const side = this.x < m.x ? -1 : 1
        if (v > 0 && this.c.d.gadgets?.pop && this.shot > 4) this.vx = side * Math.max(side * this.vx, 2)
        const q = hyp(this.x - m.x, this.y - m.y)
        if (q < 0.4 + R && q > 1e-6) v = Math.max(v, this.bounce((this.x - m.x) / q, (this.y - m.y) / q, 0.4 + R - q, 0.8))
      } else {
        if (this.z > this.c.laneZ(p.x, m.y) + 1.1) return
        v = this.capsule(p.x - 0.42, m.y, p.x + 0.45, m.y, 0.3 + R, 0.7, () => [p.v, 0])
      }
      if (v > 0.2 && this.cool <= 0) {
        this.hit('mover', v, i)
        this.cool = 0.12
      }
    })
  }

  capsule(ax: number, ay: number, bx: number, by: number, r: number, e: number, vel: (x: number, y: number) => Pt) {
    const dx = bx - ax, dy = by - ay
    const t = Math.min(1, Math.max(0, ((this.x - ax) * dx + (this.y - ay) * dy) / (dx * dx + dy * dy)))
    const px = ax + dx * t, py = ay + dy * t, qx = this.x - px, qy = this.y - py, q = hyp(qx, qy)
    if (q >= r || q < 1e-6) return 0
    const [sx, sy] = vel(px, py)
    return this.bounce(qx / q, qy / q, r - q, e, sx, sy)
  }

  /** Seconds since the vehicle moved off; negative while the ball is climbing aboard. */
  get rideT() {
    return this.timer - (this.c.d.ride?.wait ?? 0)
  }

  private stepRide() {
    const r = this.c.d.ride!, before = this.rideT
    this.timer += DT
    const t = this.rideT, { p, up, f } = ridePose(r, t, this.drop)
    const seat = [p[0] + up[0] * r.seat, p[1] + up[1] * r.seat, p[2] + up[2] * r.seat]
    const k = Math.min(1, this.timer / HOP)
    this.x = this.from[0] + (seat[0] - this.from[0]) * k
    this.y = this.from[1] + (seat[1] - this.from[1]) * k
    this.z = this.from[2] + (seat[2] - this.from[2]) * k + 4 * 0.75 * k * (1 - k)
    this.vx = this.vy = this.vz = 0
    if (before < 0 && t >= 0) this.hit('ride-go')
    if (t < r.release) return
    this.phase = 'air'
    if (this.drop) {
      ;[this.x, this.y] = this.drop
      this.z = p[2] - 0.2
      this.chute = true
    } else {
      this.vx = f[0] * r.exit
      this.vy = f[1] * r.exit
      this.vz = 1.6
    }
    this.hit('ride-out')
  }

  private stepCannon() {
    const k = this.c.d.cannon!
    this.timer += DT
    this.x += (k.x - this.x) * 0.04
    this.y += (k.y - this.y) * 0.04
    this.z += (k.z + 0.7 - this.z) * 0.03
    this.vx = this.vy = this.vz = 0
    if (this.timer < 1.35) return
    const [tx, ty] = k.target, tz = this.c.laneZ(tx, ty) + R
    const z0 = k.z + 1.9
    const up = Math.sqrt(2 * G * (k.apex - z0)), T = up / G + Math.sqrt((2 * (k.apex - tz)) / G)
    this.x = k.x
    this.y = k.y + 0.4
    this.z = z0
    this.vx = (tx - this.x) / T
    this.vy = (ty - this.y) / T
    this.vz = up
    this.phase = 'air'
    this.soft = true
    this.hit('cannon-fire', 1)
  }
}
