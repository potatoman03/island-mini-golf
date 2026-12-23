/** Turns the written tunes in tracks.ts into timed notes. Pure, so it can be tested and rendered anywhere. */
import { BAND, rootOf } from './synth'

export interface Part {
  inst: string
  /**
   * tune: the section's melody. harmony: a second voice under it. echo: answers in the gaps.
   * chord, arp, bass, drum: follow `pat`, which divides the bar evenly (sixteenths in 4/4).
   */
  play: 'tune' | 'harmony' | 'echo' | 'chord' | 'arp' | 'bass' | 'drum'
  /**
   * chord: x loud, o soft, - hold. arp: digits pick chord notes, low to high. bass: 1 root, 3, 5, 8 octave, a leads into the next chord.
   * drum: x, o, and . for silence. Several patterns separated by | alternate bar by bar.
   */
  pat?: string
  /** Drum pattern for the last bar of a section. */
  fill?: string
  vol: number
  pan?: number
  /** Share sent to the reverb. */
  wet?: number
  /** Octave shift for tunes; middle note for chords and arpeggios. */
  oct?: number
  at?: number
  /** Seconds between strings of a strum. */
  strum?: number
}
export interface Track {
  name: string
  bpm: number
  beats: 3 | 4
  /** Where the off-beat falls: 0.5 is straight, 0.66 is a full shuffle. */
  swing?: number
  transpose?: number
  /** Trim that brings every tune to the same loudness. */
  gain: number
  parts: Record<string, Part>
  /** Chords per bar (a comma splits the bar), and the melody in eighth notes: `c5:3 e5 -:2`. */
  sections: Record<string, { chords: string; tune: string }>
  /** What plays when: section, the parts in it, and optionally a range of bars. */
  form: [section: string, parts: string, from?: number, to?: number][]
  /** First form step to return to when the tune comes round again. */
  loop: number
  /** Instruments that swap on every second time round. */
  alt?: Record<string, string>
}
export interface Note {
  /** Seconds from the start of the bar. */
  t: number
  part: string
  inst: string
  midi: number
  dur: number
  vel: number
}

const LETTER: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
const KIND: Record<string, number[]> = {
  '': [0, 4, 7], m: [0, 3, 7], '7': [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], '6': [0, 4, 7, 9], m6: [0, 3, 7, 9],
  dim7: [0, 3, 6, 9], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], add9: [0, 2, 4, 7], '9': [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14],
}
const pitch = (s: string) => {
  const m = /^([a-g])(#|b)?/i.exec(s)
  if (!m) throw new Error(`Bad note ${s}`)
  return { pc: LETTER[m[1].toLowerCase()] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0), rest: s.slice(m[0].length) }
}
export function chord(s: string) {
  const [top, low] = s.split('/'), { pc, rest } = pitch(top), k = KIND[rest]
  if (!k) throw new Error(`Bad chord ${s}`)
  return { root: pc, bass: low ? pitch(low).pc : pc, third: pc + k[1], fifth: pc + (k.length > 3 && k[1] === 2 ? 7 : k[2]), pcs: k.map((i) => (((pc + i) % 12) + 12) % 12) }
}
export function melody(s: string) {
  let at = 0
  const out: { at: number; len: number; midi: number }[] = []
  for (const w of s.trim().split(/\s+/)) {
    const [n, l] = w.split(':'), len = l ? Number(l) : 1
    if (n !== '-') {
      const { pc, rest } = pitch(n)
      out.push({ at, len, midi: pc + 12 * (Number(rest) + 1) })
    }
    at += len
  }
  return { notes: out, length: at }
}
/** The chord notes closest to a middle pitch, so chords glide instead of jumping. */
const voicing = (pcs: number[], mid: number) => [...new Set(pcs)].map((p) => p + 12 * Math.round((mid - p) / 12)).sort((a, b) => a - b)
const near = (pc: number, mid: number) => pc + 12 * Math.round((mid - pc) / 12)

function seeded(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export class Score {
  readonly barTime: number
  private plan: { s: string; bar: number; last: boolean; parts: string[] }[] = []
  private loopBar = 0
  private chords: Record<string, ReturnType<typeof chord>[][]> = {}
  private tunes: Record<string, ReturnType<typeof melody>[]> = {}

  constructor(public track: Track) {
    this.barTime = (60 / track.bpm) * track.beats
    for (const [k, s] of Object.entries(track.sections)) {
      this.chords[k] = s.chords.split('|').map((b) => b.trim().split(',').map((c) => chord(c.trim())))
      this.tunes[k] = s.tune.split('|').map(melody)
    }
    track.form.forEach(([s, parts, from = 0, to = this.chords[s].length], i) => {
      if (i === track.loop) this.loopBar = this.plan.length
      for (let b = from; b < to; b++) this.plan.push({ s, bar: b, last: b === to - 1, parts: parts.split(' ') })
    })
  }

  /** Bars before the tune first repeats. */
  get bars() {
    return this.plan.length
  }
  /** Bars until even the instruments repeat. */
  get cycle() {
    return this.plan.length + (this.plan.length - this.loopBar) * (this.track.alt ? 1 : 0)
  }

  private swing(e: number) {
    const s = this.track.swing ?? 0.5, beat = Math.floor(e / 2), f = e / 2 - beat
    return beat + (f < 0.5 ? f * 2 * s : s + (f - 0.5) * 2 * (1 - s))
  }

  bar(index: number): Note[] {
    const { track } = this, span = this.plan.length - this.loopBar
    const pass = index < this.plan.length ? 0 : 1 + Math.floor((index - this.plan.length) / span)
    const at = (i: number) => (i < this.plan.length ? i : this.loopBar + ((i - this.loopBar) % span))
    const here = this.plan[at(index)], next = this.plan[at(index + 1)]
    const cs = this.chords[here.s][here.bar], after = this.chords[next.s][next.bar][0]
    const beat = 60 / track.bpm, eighths = track.beats * 2, tr = track.transpose ?? 0
    const rnd = seeded(index * 7919 + track.bpm), out: Note[] = []
    const tune = this.tunes[here.s][here.bar]
    const chordAt = (e: number) => cs[Math.min(cs.length - 1, Math.floor((e / eighths) * cs.length + 1e-6))]
    const add = (part: string, e: number, len: number, midi: number, vel: number, late = 0) => {
      const p = track.parts[part], inst = (pass % 2 && track.alt?.[p.inst]) || p.inst
      const t = this.swing(e) * beat, t1 = this.swing(e + len) * beat
      out.push({ t: Math.max(0, t + late + (rnd() - 0.5) * 0.008), part, inst, midi: midi + tr, dur: t1 - t, vel: vel * (0.92 + rnd() * 0.16) })
    }

    for (const name of here.parts) {
      const p = track.parts[name]
      if (!p) throw new Error(`${track.name}: no part ${name}`)
      const accent = (e: number) => (e === 0 ? 1 : e % 2 === 0 ? 0.9 : 0.8)
      if (p.play === 'tune' || p.play === 'harmony') {
        for (const n of tune.notes) {
          let m = n.midi
          if (p.play === 'harmony') {
            if (n.len < 1.5) continue
            const c = chordAt(n.at).pcs
            m -= 3
            while (!c.includes(m % 12)) m--
          }
          add(name, n.at, n.len * 0.96, m + 12 * (p.oct ?? 0), accent(n.at) * (0.88 + 0.03 * (here.bar % 4)))
        }
        continue
      }
      if (p.play === 'echo') {
        // Fill the breath at the end of a phrase with a little run through the chord, different each time.
        const last = tune.notes.at(-1), from = last ? last.at + Math.min(2, last.len) : 0, room = eighths - from
        if (room < 2 || (last && last.len < 3 && tune.length - last.at - last.len < 2)) continue
        if (rnd() < 0.2) continue
        const c = voicing(chordAt(from).pcs, p.at ?? 79), up = rnd() < 0.6
        const run = [...c, c[0] + 12, c[1] + 12], k = Math.min(run.length, 3 + Math.floor(rnd() * 3), Math.floor(room * 2))
        const step = rnd() < 0.5 ? 0.5 : 1
        for (let i = 0; i < k && from + i * step < eighths - 0.25; i++) add(name, from + i * step, step * 1.6, run[up ? i : k - 1 - i], 0.75 + 0.25 * (i / k))
        continue
      }
      const pats = p.pat!.split('|'), pat = p.fill && here.last ? p.fill : pats[here.bar % pats.length], q = eighths / pat.length
      for (let i = 0; i < pat.length; i++) {
        const ch = pat[i]
        if (ch === '.' || ch === '-') continue
        const e = i * q
        let hold = 1
        while (pat[i + hold] === '-') hold++
        const c = chordAt(e)
        if (p.play === 'drum') add(name, e, q, 60, ch === 'x' ? 1 : 0.5)
        else if (p.play === 'chord') {
          const v = voicing(c.pcs, p.at ?? 62), down = i % 4 === 0
          v.forEach((m, j) => add(name, e, hold * q * 0.95, m, ch === 'x' ? 1 : 0.6, (p.strum ?? 0) * (down ? j : v.length - 1 - j)))
        } else if (p.play === 'arp') {
          const v = voicing(c.pcs, p.at ?? 64), j = parseInt(ch, 10)
          add(name, e, hold * q, v[j % v.length] + 12 * Math.floor(j / v.length), i === 0 ? 1 : 0.8)
        } else {
          const root = near(c.bass, 40)
          const m = { '1': root, '3': near(c.third, root + 4), '5': c.fifth % 12 === c.bass % 12 ? root : near(c.fifth, root + 5), '8': root + 12, a: near(after.bass, root) + (near(after.bass, root) > root ? -1 : 1) }[ch]
          if (m === undefined) throw new Error(`${track.name}: bass ${ch}`)
          add(name, e, hold * q * 0.92, m, i === 0 ? 1 : 0.85)
        }
      }
    }
    return out
  }

  /** Every sample the whole tune can ask for. */
  samples(): [string, number][] {
    const seen = new Map<string, [string, number]>()
    for (let i = 0; i < this.cycle; i++)
      for (const n of this.bar(i)) {
        const r = rootOf(n.inst, n.midi)
        seen.set(n.inst + r, [n.inst, r])
      }
    return [...seen.values()]
  }
}

/** Written-music mistakes, for the tests. */
export function proof(t: Track) {
  const bad: string[] = []
  for (const [k, s] of Object.entries(t.sections)) {
    const c = s.chords.split('|'), m = s.tune.split('|')
    if (c.length !== m.length) bad.push(`${t.name} ${k}: ${c.length} chord bars, ${m.length} tune bars`)
    m.forEach((b, i) => {
      const l = melody(b).length
      if (Math.abs(l - t.beats * 2) > 1e-6) bad.push(`${t.name} ${k}${i + 1}: ${l} eighths`)
    })
  }
  for (const p of Object.values(t.parts)) if (!BAND[p.inst]) bad.push(`${t.name}: no instrument ${p.inst}`)
  return bad
}
