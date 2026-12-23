/**
 * Vehicles that carry the ball along a path: a biplane that drops it somewhere on a far green, a mine cart that tips it out.
 * The path is sampled in Blender at even time steps, so rails, vehicle and ball all agree. No three.js here: the physics uses it.
 */
export interface RideData {
  kind: 'plane' | 'cart'
  /** Roll within this circle to climb aboard. */
  board: [number, number, number]
  /** How many of the course's paths lie before the ride. */
  leg: number
  /** Height of the ball above the vehicle's origin. */
  seat: number
  /** Seconds between boarding and moving off. */
  wait: number
  /** Seconds along the path when the ball leaves. */
  release: number
  /** Where the parcel may land; every point of the circle is equally likely. */
  drop: { x: number; y: number; r: number } | null
  /** Roll-out speed when tipped from the end of the path. */
  exit: number
  dt: number
  /** x, y, z, then the direction the vehicle's roof points. */
  path: [number, number, number, number, number, number][]
}

export interface RidePose {
  p: [number, number, number]
  up: [number, number, number]
  f: [number, number, number]
}

/** Seconds the boarding hop takes. */
export const HOP = 0.75
const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t))

/** A random landing spot inside the drop circle, from two numbers in [0, 1). */
export function pickDrop(r: RideData, rand: () => number): [number, number] | null {
  if (!r.drop) return null
  const a = rand() * Math.PI * 2, q = r.drop.r * Math.sqrt(rand())
  return [r.drop.x + Math.cos(a) * q, r.drop.y + Math.sin(a) * q]
}

export const rideLength = (r: RideData) => (r.path.length - 1) * r.dt

function at(r: RideData, t: number, k: number) {
  const u = Math.min(r.path.length - 1.0001, Math.max(0, t / r.dt)), i = Math.floor(u)
  return r.path[i][k] + (r.path[i + 1][k] - r.path[i][k]) * (u - i)
}

/** Where the vehicle is, t seconds after moving off. With a drop spot, the plane shifts its line to pass right over it. */
export function ridePose(r: RideData, t: number, drop: [number, number] | null): RidePose {
  const place = (s: number): [number, number, number] => {
    const p: [number, number, number] = [at(r, s, 0), at(r, s, 1), at(r, s, 2)]
    if (drop) {
      const w = smooth((s - r.release + 2.6) / 2.2) * smooth((r.release + 3.2 - s) / 2.8)
      p[0] += (drop[0] - at(r, r.release, 0)) * w
      p[1] += (drop[1] - at(r, r.release, 1)) * w
    }
    return p
  }
  const end = rideLength(r), s = Math.min(end - 0.03, Math.max(0.03, t))
  const a = place(s - 0.03), b = place(s + 0.03)
  const f: [number, number, number] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...f) || 1
  return { p: place(Math.min(end, Math.max(0, t))), up: [at(r, t, 3), at(r, t, 4), at(r, t, 5)], f: [f[0] / l, f[1] / l, f[2] / l] }
}
