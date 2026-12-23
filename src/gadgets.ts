/**
 * Timed machinery for the later holes: geysers, flippers, the castle gate and the magic doors.
 * Every pose is a pure function of time, so the scene, the physics and the tests always agree.
 */
import { DT, R, type Ball, type Pt } from './physics'

export interface Geyser { x: number; y: number; r: number; period: number; phase: number; on: number; target: Pt; apex: number; big?: boolean }
export interface Flipper { x: number; y: number; length: number; side: 1 | -1; period: number; phase: number }
export interface Gate { x: number; y: number; w: number; h: number; shut: number; move: number; open: number }
export interface Exit { x: number; y: number; dx: number; dy: number; v: number }
export interface Doors { y: number; w: number; xs: number[]; hold: number; order: number[]; gold: Exit; plain: Exit }
export interface Gadgets {
  geysers?: Geyser[]
  flippers?: Flipper[]
  gate?: Gate
  doors?: Doors
  /** Speed a bumper throws the ball back at. */
  pop?: number
  /** Camera tilt and distance to start the hole with. */
  pitch?: number
  zoom?: number
}

const G = 9.8
const mod = (a: number, b: number) => ((a % b) + b) % b
const ease = (k: number) => k * k * (3 - 2 * k)

/** `u` is seconds since the last eruption began, `soon` ramps to 1 just before the next one. */
export function geyserPose(g: Geyser, t: number) {
  const u = mod(t + g.phase, g.period)
  return { u, on: u < g.on, soon: Math.max(0, 1 - (g.period - u) / 1.3) }
}

/** Seconds from t until the geyser can next throw a ball. */
export const untilEruption = (g: Geyser, t: number) => {
  const { u, on } = geyserPose(g, t)
  return on ? 0 : g.period - u
}

const REST = 0.95, KICK = -0.1, UP = 0.26, HOLD = 0.2, DOWN = 0.5
/** Angle of the flipper below the horizontal, downhill positive, and how fast it is turning. */
export function flipperPose(f: Flipper, t: number) {
  const u = mod(t + f.phase, f.period)
  if (u < UP) return { a: REST + ((KICK - REST) * u) / UP, v: (KICK - REST) / UP }
  if (u < UP + HOLD) return { a: KICK, v: 0 }
  if (u < UP + HOLD + DOWN) return { a: KICK + ((REST - KICK) * (u - UP - HOLD)) / DOWN, v: (REST - KICK) / DOWN }
  return { a: REST, v: 0 }
}

/** Height of the gate's spikes above the lane. */
export function gateLift(g: Gate, t: number) {
  const u = mod(t, g.shut + g.open + g.move * 2)
  if (u < g.shut) return 0
  if (u < g.shut + g.move) return g.h * ease((u - g.shut) / g.move)
  if (u < g.shut + g.move + g.open) return g.h
  return g.h * (1 - ease((u - g.shut - g.move - g.open) / g.move))
}

export const goldDoor = (d: Doors, t: number) => d.order[mod(Math.floor(t / d.hold), d.order.length)]

/** The pinball machinery loses its bounce during a long shot, so the ball always drains in the end. */
export const tired = (shot: number) => Math.min(1, Math.max(0.1, 1.2 - shot / 7))

/** The vent a ball is sitting on, or -1. */
export const ventAt = (gs: Geyser[] | undefined, x: number, y: number) => gs?.findIndex((g) => Math.hypot(x - g.x, y - g.y) < g.r) ?? -1

/** Runs every step, also while the ball rests: the machinery may set it moving again. */
export function stepGadgets(b: Ball, k: Gadgets, t: number) {
  const { c } = b
  const vent = ventAt(k.geysers, b.x, b.y)
  const rising = b.phase === 'air' && b.vz > 0
  if (vent >= 0 && !rising && b.z - R < c.laneZ(b.x, b.y) + 0.5) {
    const g = k.geysers![vent]
    if (geyserPose(g, t).on) {
      const [tx, ty] = g.target, up = Math.sqrt(2 * G * (g.apex - b.z))
      const T = up / G + Math.sqrt((2 * (g.apex - c.laneZ(tx, ty) - R)) / G)
      b.vx = (tx - b.x) / T
      b.vy = (ty - b.y) / T
      b.vz = up
      b.phase = 'air'
      b.soft = true
      b.shot = 0
      b.hit('geyser', g.big ? 2 : 1, vent)
      return
    }
  }
  const g = k.gate
  if (g) {
    const dy = b.y - g.y, reach = R + 0.09
    if (Math.abs(b.x - g.x) < g.w && Math.abs(dy) < reach && b.z + R > c.laneZ(g.x, g.y) + gateLift(g, t)) {
      const side = b.phase !== 'rest' && Math.abs(b.vy) > 0.3 && dy * b.vy < 0 ? -Math.sign(b.vy) : Math.sign(dy) || -1
      const v = Math.abs(b.vy)
      b.y = g.y + side * reach
      b.vy = side * Math.max(1, v * 0.5)
      if (b.phase === 'rest') {
        b.phase = 'roll'
        b.shot = 0
      }
      b.hit('gate', Math.max(1, v))
    }
  }
  if (b.phase === 'rest') return
  const spin = Math.max(0, tired(b.shot) - 0.1) * 1.11
  k.flippers?.forEach((f, i) => {
    const p = flipperPose(f, t)
    if (b.z - R > c.laneZ(b.x, b.y) + 0.45) return
    const ex = f.x + f.side * Math.cos(p.a) * f.length, ey = f.y + Math.sin(p.a) * f.length
    const was = b.y
    const v = b.capsule(f.x, f.y, ex, ey, 0.17 + R, 0.2, (x, y) => [-f.side * p.v * spin * (y - f.y), f.side * p.v * spin * (x - f.x)])
    // Late in a shot the flippers feed the ball to the gap instead of juggling it.
    if (b.y !== was && b.shot > 5) b.vx = f.side * Math.max(f.side * b.vx, 2.2)
    if (v > 1.2) b.hit('flipper', v, i)
  })
  const d = k.doors
  if (d && b.y > d.y - R - 0.12 && b.y < d.y + 0.3 && b.z - R < c.laneZ(b.x, d.y - 0.3) + 1.1) {
    const i = d.xs.findIndex((x) => Math.abs(b.x - x) < d.w)
    if (i >= 0) {
      const gold = goldDoor(d, t) === i
      b.exit = gold ? d.gold : d.plain
      b.phase = 'door'
      b.timer = 0
      b.vx = b.vy = b.vz = 0
      b.hit('door-in', gold ? 1 : 0, i)
    }
  }
}

/** Inside the magic: hold for a moment, then roll out of the far arch. */
export function stepDoor(b: Ball) {
  const e = b.exit!
  b.timer += DT
  if (b.timer < 0.5) return
  b.x = e.x
  b.y = e.y
  b.z = b.c.laneZ(e.x, e.y) + R
  if (b.timer < 1.15) return
  b.vx = e.dx * e.v
  b.vy = e.dy * e.v
  b.phase = 'roll'
  b.shot = 0
  b.hit('door-out', e === b.c.d.gadgets!.doors!.gold ? 1 : 0)
}
