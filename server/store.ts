import { list, put } from '@vercel/blob'
import { total, type Round } from './board.js'

export interface Store {
  /** Adds a round. Adding the same round again changes nothing. */
  add(round: Round): Promise<void>
  /** Every stored round of this length, best first. */
  all(holes: number): Promise<Round[]>
}

export class MemoryStore implements Store {
  private rounds = new Map<string, Round>()
  async add(r: Round) {
    if (!this.rounds.has(r.id)) this.rounds.set(r.id, r)
  }
  async all(holes: number) {
    return [...this.rounds.values()].filter((r) => r.strokes.length === holes).sort((a, b) => total(a.strokes) - total(b.strokes))
  }
}

const b64 = (s: string) => Buffer.from(s, 'utf8').toString('base64url')
const PATH = /\/h\d+\/\d{4}-([\d.]+)-([0-9a-f]{16})-([0-9a-f]{32})-([\w-]+)\.json$/

/** The whole round is in the path, so one list call reads the board without opening a single file. */
export const pathOf = (root: string, r: Round) =>
  `${root}/h${r.strokes.length}/${String(total(r.strokes)).padStart(4, '0')}-${r.strokes.join('.')}-${r.who}-${r.id}-${b64(r.name)}.json`

export function roundOf(path: string, at: number): Round | null {
  const m = PATH.exec(path)
  return m && { strokes: m[1].split('.').map(Number), who: m[2], id: m[3], name: Buffer.from(m[4], 'base64url').toString('utf8'), at }
}

const PAGES = 20
const TIMEOUT = 6000

/**
 * One append-only file per round. Files are listed in path order and paths start with the padded total,
 * so if a store ever outgrows PAGES x 1000 rounds, only the highest scores drop off.
 */
export class BlobStore implements Store {
  constructor(private root: string, private access: 'private' | 'public') {}

  async add(r: Round) {
    const path = pathOf(this.root, r)
    try {
      await put(path, JSON.stringify(r), { access: this.access, contentType: 'application/json', addRandomSuffix: false, allowOverwrite: false, abortSignal: AbortSignal.timeout(TIMEOUT) })
    } catch (e) {
      // A retry finds its own file already there. Any other failure is real.
      const { blobs } = await list({ prefix: path, limit: 1, abortSignal: AbortSignal.timeout(TIMEOUT) })
      if (!blobs.length) throw e
    }
  }

  async all(holes: number) {
    const rounds: Round[] = [], abortSignal = AbortSignal.timeout(TIMEOUT)
    let cursor: string | undefined
    for (let i = 0; i < PAGES; i++) {
      const page = await list({ prefix: `${this.root}/h${holes}/`, limit: 1000, cursor, abortSignal })
      for (const b of page.blobs) {
        const r = roundOf(b.pathname, +new Date(b.uploadedAt))
        if (r) rounds.push(r)
      }
      if (!page.hasMore) return rounds
      cursor = page.cursor
    }
    console.warn(`Leaderboard has more than ${PAGES * 1000} rounds of ${holes} holes; the highest scores are not listed.`)
    return rounds
  }
}

let store: Store | undefined
export function getStore(env = process.env): Store {
  if (store) return store
  if (env.BLOB_STORE_ID || env.BLOB_READ_WRITE_TOKEN) {
    store = new BlobStore(`skylinks/${env.VERCEL_ENV ?? 'development'}`, env.BLOB_ACCESS === 'public' ? 'public' : 'private')
  } else {
    // On Vercel, scores held in memory would look saved and then vanish.
    if (env.VERCEL) throw new Error('No Blob store is connected to this project')
    store = new MemoryStore()
  }
  return store
}
