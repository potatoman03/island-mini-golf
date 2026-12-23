import { board, parseRound, placed } from './board.js'
import type { Store } from './store.js'

export const TAG = 'leaderboard'
export const BODY_MAX = 2000
const WINDOW = 10 * 60_000
const PER_WINDOW = 30

export interface Options {
  holes: number
  store: () => Store
  /** Drops the cached board after a round is saved. */
  purge: () => Promise<void>
  now?: () => number
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } })
const fail = (status: number, error: string) => json({ error }, status)

export function leaderboard({ holes, store, purge, now = Date.now }: Options) {
  // Best effort: each server instance counts for itself. A firewall rule is the real limit.
  let hits = new Map<string, number>(), since = 0
  function tooMany(ip: string) {
    if (now() - since > WINDOW) {
      hits = new Map()
      since = now()
    }
    const n = (hits.get(ip) ?? 0) + 1
    hits.set(ip, n)
    return n > PER_WINDOW
  }

  async function GET(req: Request) {
    // A query string would get its own cache entry, letting anyone skip the cache.
    if (new URL(req.url).search) return fail(400, 'query')
    try {
      const all = await store().all(holes)
      return json(board(all, holes), 200, {
        'Cache-Control': 'public, max-age=0, must-revalidate',
        'Vercel-CDN-Cache-Control': 'max-age=600, stale-if-error=86400',
        'Vercel-Cache-Tag': TAG,
      })
    } catch (e) {
      console.error('leaderboard read failed', e)
      return fail(503, 'unavailable')
    }
  }

  async function POST(req: Request) {
    const origin = req.headers.get('origin')
    if (origin && !sameHost(origin, req)) return fail(403, 'origin')
    if (!req.headers.get('content-type')?.startsWith('application/json')) return fail(415, 'type')
    if (tooMany(req.headers.get('x-real-ip') ?? req.headers.get('x-forwarded-for') ?? '')) return fail(429, 'slow-down')
    if (Number(req.headers.get('content-length')) > BODY_MAX) return fail(413, 'size')
    let body: unknown
    try {
      const text = await req.text()
      if (text.length > BODY_MAX) return fail(413, 'size')
      body = JSON.parse(text)
    } catch {
      return fail(400, 'json')
    }
    const round = parseRound(body, holes, now())
    if (!round) return fail(400, 'round')
    try {
      const s = store()
      await s.add(round)
      const all = await s.all(holes)
      if (!all.some((r) => r.id === round.id)) all.push(round)
      await purge().catch((e) => console.error('leaderboard cache purge failed', e))
      return json(placed(all, holes, round))
    } catch (e) {
      console.error('leaderboard save failed', e)
      return fail(503, 'unavailable')
    }
  }

  return { GET, POST }
}

function sameHost(origin: string, req: Request) {
  try {
    return new URL(origin).host === (req.headers.get('host') ?? new URL(req.url).host)
  } catch {
    return false
  }
}
