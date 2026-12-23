import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { flipperPose, gateLift, geyserPose, goldDoor, untilEruption, ventAt } from './gadgets'
import { HOLES } from './holes'
import { Ball, Course, DT, type CourseData } from './physics'
import { ridePose } from './ride'

const load = (h: number) => {
  const b = readFileSync(`src/assets/height${h}.bin`)
  return new Course(JSON.parse(readFileSync(`src/assets/course${h}.json`, 'utf8')) as CourseData, b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer)
}

/** Repeatable stand-in for Math.random. */
function seeded(seed: number) {
  let s = (seed * 48271) % 2147483647 || 1
  return () => (s = (s * 16807) % 2147483647) / 2147483647
}

function play(c: Course, from: [number, number], ang: number, p: number, t0: number, rand = seeded(1)) {
  const b = new Ball(c, rand)
  b.place(...from)
  b.shoot(Math.sin(ang), Math.cos(ang), p)
  let t = t0, tail = 0
  while (tail < 1 && t < t0 + 40) {
    b.step((t += DT))
    // A ball resting on a vent is still in play: the next eruption throws it on.
    if (b.phase === 'rest' && ventAt(c.d.gadgets?.geysers, b.x, b.y) >= 0) continue
    if (b.phase === 'rest' || b.phase === 'lost' || b.phase === 'sunk') tail++
    if (![b.x, b.y, b.z].every(Number.isFinite)) throw new Error('NaN')
  }
  return b
}

/** Remaining distance along the lane, used by a greedy caddie. */
function togo(c: Course, x: number, y: number) {
  const pts = [...c.d.path.flat().map((p) => [p[0], p[1]]), ...(c.d.cannon ? [c.d.cannon.target] : []), [c.d.cup[0], c.d.cup[1]]]
  if (c.d.cannon && y > 8) return Math.hypot(x - c.d.cup[0], y - c.d.cup[1])
  let best = [1e9, 0]
  let after = 0
  for (let i = pts.length - 2; i >= 0; i--) {
    const [ax, ay] = pts[i], dx = pts[i + 1][0] - ax, dy = pts[i + 1][1] - ay, l = Math.hypot(dx, dy) || 1e-6
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (l * l)))
    const q = Math.hypot(x - ax - dx * t, y - ay - dy * t)
    if (q < best[0]) best = [q, after + l * (1 - t)]
    after += l
  }
  return best[1]
}

/** Plays a hole with imperfect human-like shots; returns strokes. */
function round(c: Course, seed: number, wobble: number, from = c.d.tee) {
  let s = seed * 7919 + 1
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
  const luck = seeded(seed * 97)
  let at = [...from] as [number, number], t = seed * 1.7
  const timed = !!(c.d.gadgets?.gate || c.d.gadgets?.geysers)
  for (let n = 1; n <= 15; n++) {
    let best = { score: 1e9, a: 0, p: 0, w: 0 }
    const g = c.guide(...at), a0 = Math.atan2(g[0], g[1])
    for (let i = 0; i < 90; i++) {
      const a = a0 + rnd() * (i < 60 ? 0.35 : 0.9), p = 0.06 + 0.94 * Math.abs(rnd())
      // On holes with a gate or geysers people watch for the right moment, then let go a little early or late.
      const w = timed ? Math.abs(rnd()) * 6 : 0
      const b = play(c, at, a, p, timed ? t + w : 0.5 + i * 0.05)
      const score = b.phase === 'sunk' ? 0 : b.phase === 'lost' ? 1e6 : togo(c, b.x, b.y) + 1
      if (score < best.score) best = { score, a, p, w }
    }
    const b = play(c, at, best.a + rnd() * wobble, best.p * (1 + rnd() * wobble * 2), timed ? t + Math.max(0, best.w + rnd() * 0.35) : (t += 3.1), luck)
    if (timed) t += best.w + 6.3
    if (b.phase === 'sunk') return n
    if (b.phase === 'lost') n++
    else at = [b.x, b.y]
  }
  return 16
}

describe.each(HOLES.map((_, i) => i + 1))('hole %i', (h) => {
  const c = load(h)
  it('has a clean tee and cup', () => {
    expect(c.onLane(...c.d.tee)).toBe(true)
    expect(c.onLane(c.d.cup[0], c.d.cup[1])).toBe(true)
  })
  it('never escapes or hangs whatever the shot', () => {
    for (let i = 0; i < 300; i++) {
      const b = play(c, c.d.tee, i * 0.7, ((i * 37) % 100) / 100, i)
      expect(['rest', 'sunk', 'lost']).toContain(b.phase)
      if (b.phase === 'rest') expect(c.onLane(b.x, b.y)).toBe(true)
    }
  })
  it('plays close to par for a casual golfer', () => {
    const n = Array.from({ length: 8 }, (_, i) => round(c, i + 1, 0.035))
    const avg = n.reduce((a, b) => a + b) / n.length
    console.log(`hole ${h} par ${c.d.par}: ${n.join(' ')} avg ${avg}`)
    expect(Math.abs(avg - c.d.par)).toBeLessThan(h > 3 ? 1.1 : 1.6)
  }, 120000)
})

describe('hole 4 biplane', () => {
  const c = load(4), { ride } = c.d
  const aboard = (rand: () => number) => play(c, [ride!.board[0], ride!.board[1] - 2], 0, 0.3, 0, rand)
  it('repeats a flight exactly when the drop is fixed', () => {
    const [a, b] = [0, 1].map(() => aboard(seeded(5)))
    expect([a.x, a.y, a.z]).toEqual([b.x, b.y, b.z])
    expect(a.drop).toEqual(b.drop)
  })
  it('always lands on the far green, and now and then in the cup', () => {
    const rand = seeded(11), n = 800
    let aces = 0
    for (let i = 0; i < n; i++) {
      const b = aboard(rand)
      expect(['rest', 'sunk']).toContain(b.phase)
      expect(Math.hypot(b.x - c.d.greens[0][0], b.y - c.d.greens[0][1])).toBeLessThan(c.d.greens[0][2] + 0.2)
      if (b.phase === 'sunk') aces++
    }
    console.log(`biplane: ${aces} of ${n} drops in the cup`)
    expect(aces / n).toBeGreaterThan(0.09)
    expect(aces / n).toBeLessThan(0.16)
  }, 60000)
  it('flies over the chosen spot without jumping sideways', () => {
    const drop: [number, number] = [ride!.drop!.x + 5, ride!.drop!.y - 2]
    expect(ridePose(ride!, ride!.release, drop).p[0]).toBeCloseTo(drop[0], 1)
    for (let t = 0; t < ride!.release + 5; t += 1 / 60) {
      const a = ridePose(ride!, t, drop).p, b = ridePose(ride!, t + 1 / 60, drop).p
      expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.3)
    }
  })
})

describe('hole 6 mine cart', () => {
  const c = load(6), { ride } = c.d
  it('carries the ball over the gorge, through the loop and onto the second lane', () => {
    expect(Math.min(...ride!.path.map((p) => p[5]))).toBeLessThan(-0.95)
    for (const p of [0.35, 0.5, 0.75, 1]) {
      const b = play(c, [ride!.board[0], ride!.board[1] - 4], 0, p, 0)
      expect(b.phase).toBe('rest')
      expect(b.x).toBeGreaterThan(6)
      expect(c.onLane(b.x, b.y)).toBe(true)
    }
  })
})

/** Every open spot of a hole, on a grid. */
function spots(c: Course, step: number) {
  const out: [number, number][] = [], near = [0, 0, 0]
  for (let x = c.d.origin[0]; x < c.d.origin[0] + c.d.size; x += step)
    for (let y = c.d.origin[1]; y < c.d.origin[1] + c.d.size; y += step) {
      if (!c.onLane(x, y)) continue
      c.nearestWall(x, y, near)
      if (near[0] > 0.17 && c.d.bumpers.every(([bx, by, br]) => Math.hypot(x - bx, y - by) > br + 0.16)) out.push([x, y])
    }
  return out
}

describe.each([5, 7, 8])('hole %i has no traps', (h) => {
  const c = load(h)
  it('settles from every spot, whatever the shot', () => {
    let slowest = 0
    spots(c, 0.7).forEach(([x, y], i) => {
      for (let k = 0; k < 5; k++) {
        const b = play(c, [x, y], i * 1.7 + k * 1.257, [0, 0.12, 0.3, 0.6, 1][k], i * 0.37 + k)
        expect(['rest', 'sunk', 'lost']).toContain(b.phase)
        slowest = Math.max(slowest, b.shot)
      }
    })
    console.log(`hole ${h}: longest shot ${slowest.toFixed(1)} s`)
    // The game calls time at 25 seconds; a ball must be home well before that.
    expect(slowest).toBeLessThan(21)
  }, 120000)
  it('can be finished from every spot', () => {
    for (const [i, [x, y]] of spots(c, 3).entries()) expect(round(c, i + 1, 0.035, [x, y])).toBeLessThan(13)
  }, 280000)
})

describe('geysers', () => {
  const c = load(5), gs = c.d.gadgets!.geysers!
  it('throws a waiting ball to the next terrace', () => {
    for (const g of gs) {
      const b = new Ball(c)
      b.place(g.x + 0.2, g.y - 0.15)
      let t = 0.95 - g.phase + g.period
      const start = t, wait = untilEruption(g, t)
      while (b.phase === 'rest' && t < start + g.period + 1) b.step((t += DT))
      expect(t - start).toBeCloseTo(wait, 1)
      while (b.phase !== 'rest' && b.phase !== 'lost' && t < start + 20) b.step((t += DT))
      expect(b.phase).toBe('rest')
      // One vent may land the ball on the next, but none fires twice for the same visit.
      const fired = b.hits.filter((h) => h.kind === 'geyser').map((h) => h.index)
      expect(new Set(fired).size).toBe(fired.length)
      expect(b.z).toBeGreaterThan(c.laneZ(...g.target) - 0.6)
    }
  })
  it('leaves the aiming preview alone', () => {
    const b = new Ball(c)
    b.place(gs[0].x, gs[0].y)
    b.step(gs[0].period - gs[0].phase + 0.1, false)
    expect(b.phase).toBe('rest')
    expect(geyserPose(gs[0], gs[0].period + 0.1).on).toBe(true)
  })
})

describe('pinball slope', () => {
  const c = load(7)
  it('never keeps a ball on the slope', () => {
    for (let i = 0; i < 400; i++) {
      const b = play(c, [((i * 0.77) % 8) - 4, -8 + ((i * 1.31) % 14)], i * 2.4, (i % 9) / 40, i * 0.6)
      if (b.phase === 'rest') expect(b.y).toSatisfy((y: number) => y > 7.8 || y < -8.6)
    }
  })
  it('flippers kick uphill', () => {
    for (const f of c.d.gadgets!.flippers!) expect(flipperPose(f, f.period - f.phase + 0.1).v).toBeLessThan(0)
  })
})

describe('castle', () => {
  const c = load(8), { gate, doors } = c.d.gadgets!
  const cycle = gate!.shut + gate!.open + gate!.move * 2
  it('stops the ball when the gate is down and lets it through when it is up', () => {
    expect(gateLift(gate!, 0.1)).toBe(0)
    expect(play(c, [0, -8], 0, 0.45, cycle).y).toBeLessThan(gate!.y)
    const b = new Ball(c)
    b.place(0, -8)
    b.shoot(0, 1, 0.45)
    for (let t = gate!.shut + gate!.move; b.y < gate!.y + 0.5; ) b.step((t += DT))
    expect(b.hits).toEqual([])
  })
  it('faces the doors from anywhere in the courtyard', () => {
    for (const x of [-3, -1, 0, 1.4, 3]) for (const y of [-1.8, 0, 1.5, 2.1]) {
      const [dx, dy] = c.guide(x, y)
      expect(dy).toBeGreaterThan(Math.abs(dx))
    }
  })
  it('nudges a ball out from under the gate', () => {
    const b = new Ball(c)
    b.place(0.3, gate!.y)
    for (let t = gate!.shut + gate!.move; t < cycle * 2; t += DT) b.step(t)
    expect(Math.abs(b.y - gate!.y)).toBeGreaterThan(0.2)
  })
  it('sends gold to the green and the others to the long lane', () => {
    for (let t0 = 0; t0 < 9.6; t0 += 1.1)
      for (const x of doors!.xs) {
        const b = new Ball(c)
        b.place(x, 1.2)
        b.shoot(0, 1, 0.3)
        let t = t0
        while (b.phase !== 'door') b.step((t += DT))
        const gold = goldDoor(doors!, t) === doors!.xs.indexOf(x)
        for (let i = 0; i < 6000; i++) b.step((t += DT))
        expect(b.x < 6).toBe(gold)
      }
  })
})

it('never launches a ball skyward off a bank beside the course', () => {
  const c = load(2)
  for (const [x, y, a] of [[-10, 4, 0], [-10, 2, 8], [-11, 2.5, 6], [-12, 2, 12], [-7.86, 2.12, 10.8]]) {
    const b = new Ball(c), r = (a * Math.PI) / 180
    b.place(x, y)
    b.shoot(Math.cos(r), Math.sin(r), 1)
    let top = 0
    for (let t = 0; t < 12 && b.phase !== 'cannon' && b.phase !== 'lost'; t += DT) {
      b.step(t)
      if (b.x > 6) top = Math.max(top, b.z)
    }
    expect(top).toBeLessThan(2)
  }
})
