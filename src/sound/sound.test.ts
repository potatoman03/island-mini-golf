import { describe, expect, it } from 'vitest'
import { proof, Score, type Track } from './score'
import { BAND, renderNote } from './synth'
import { ISLAND_TUNES, TRACKS } from './tracks'

describe('soundtrack', () => {
  it('has a tune for all eight islands', () => expect(new Set(ISLAND_TUNES).size).toBe(8))

  for (const [id, t] of Object.entries(TRACKS) as [string, Track][])
    it(`${id} is written correctly and does not repeat too soon`, () => {
      expect(proof(t)).toEqual([])
      const s = new Score(t)
      expect(s.cycle * s.barTime).toBeGreaterThan(120)
      for (let i = 0; i < s.cycle; i++)
        for (const n of s.bar(i)) {
          expect(Number.isFinite(n.t + n.dur + n.vel) && n.dur > 0 && n.t >= 0).toBe(true)
          expect(n.midi >= 24 && n.midi <= 105, `${n.inst} ${n.midi}`).toBe(true)
        }
    })

  it('every instrument makes clean, audible notes', () => {
    for (const [name, v] of Object.entries(BAND))
      for (const m of v.drum ? [60] : [36, 60, 84]) {
        const x = renderNote(name, m)
        let peak = 0, e = 0
        for (const s of x) {
          peak = Math.max(peak, Math.abs(s))
          e += s * s
        }
        expect(Number.isFinite(e), name).toBe(true)
        expect(peak, name).toBeLessThanOrEqual(1)
        expect(peak, name).toBeGreaterThan(0.1)
        expect(Math.abs(x[x.length - 1]), name).toBeLessThan(0.01)
      }
  })
})
