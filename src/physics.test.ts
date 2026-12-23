import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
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
function round(c: Course, seed: number, wobble: number) {
  let s = seed * 7919 + 1
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1
  const luck = seeded(seed * 97)
  let at = [...c.d.tee] as [number, number], t = seed * 1.7
  for (let n = 1; n <= 15; n++) {
    let best = { score: 1e9, a: 0, p: 0 }
    const g = c.guide(...at), a0 = Math.atan2(g[0], g[1])
    for (let i = 0; i < 90; i++) {
      const a = a0 + rnd() * (i < 60 ? 0.35 : 0.9), p = 0.06 + 0.94 * Math.abs(rnd())
      const b = play(c, at, a, p, 0.5 + i * 0.05)
      const score = b.phase === 'sunk' ? 0 : b.phase === 'lost' ? 1e6 : togo(c, b.x, b.y) + 1
      if (score < best.score) best = { score, a, p }
    }
    const b = play(c, at, best.a + rnd() * wobble, best.p * (1 + rnd() * wobble * 2), (t += 3.1), luck)
    if (b.phase === 'sunk') return n
    if (b.phase === 'lost') n++
    else at = [b.x, b.y]
  }
  return 16
}

describe.each([1, 2, 3, 4, 6])('hole %i', (h) => {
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
