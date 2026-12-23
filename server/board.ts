import { createHash } from 'node:crypto'
import type { Board, Entry, Placed } from '../src/board-types.js'
import { cleanName } from './names.js'

export interface Round {
  /** Made up by the player's browser once per round, so a retry is recognised. */
  id: string
  /** One player on one device, hashed. */
  who: string
  name: string
  strokes: number[]
  /** When it was stored, in milliseconds. */
  at: number
}

export const STROKES_MAX = 99
export const SHOWN = 100
const ID = /^[0-9a-f]{32}$/

export const total = (strokes: number[]) => strokes.reduce((a, b) => a + b, 0)

/** Returns the round to store, or null when the request is not a round of this length. */
export function parseRound(body: unknown, holes: number, now: number): Round | null {
  if (!body || typeof body !== 'object') return null
  const { id, player, name, strokes } = body as Record<string, unknown>
  if (typeof id !== 'string' || !ID.test(id) || typeof player !== 'string' || !ID.test(player) || typeof name !== 'string') return null
  if (!Array.isArray(strokes) || strokes.length !== holes) return null
  if (!strokes.every((n) => Number.isInteger(n) && n >= 1 && n <= STROKES_MAX)) return null
  const shown = cleanName(name)
  const who = createHash('sha256').update(`${player}\n${shown.toLowerCase()}`).digest('hex').slice(0, 16)
  return { id, who, name: shown, strokes: [...strokes], at: now }
}

/** One row per player, their best round, lowest total first. Equal totals share a place. */
function rank(rounds: Round[]): Entry[] {
  const byAge = [...rounds].sort((a, b) => a.at - b.at)
  const ids = new Set<string>(), best = new Map<string, Round & { total: number }>()
  for (const r of byAge) {
    if (ids.has(r.id)) continue
    ids.add(r.id)
    const t = total(r.strokes), old = best.get(r.who)
    if (!old || t < old.total) best.set(r.who, { ...r, total: t })
  }
  const rows = [...best.values()].sort((a, b) => a.total - b.total || a.at - b.at)
  let place = 0
  return rows.map((r, i) => {
    if (!i || rows[i - 1].total !== r.total) place = i + 1
    return { rank: place, who: r.who, name: cleanName(r.name), total: r.total, strokes: r.strokes, at: r.at }
  })
}

export function board(rounds: Round[], holes: number): Board {
  const all = rank(rounds)
  return { holes, players: all.length, entries: all.slice(0, SHOWN) }
}

export function placed(rounds: Round[], holes: number, mine: Round): Placed {
  const all = rank(rounds), entry = all.find((e) => e.who === mine.who)!
  return {
    holes,
    players: all.length,
    entries: all.slice(0, SHOWN),
    you: { entry, tied: all.filter((e) => e.rank === entry.rank).length > 1, best: total(mine.strokes) === entry.total },
  }
}
