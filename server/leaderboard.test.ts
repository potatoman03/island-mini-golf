import { existsSync, readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { HOLES } from '../src/holes.js'
import type { Board, Placed } from '../src/board-types.js'
import { leaderboard } from './handler.js'
import { cleanName } from './names.js'
import { BlobStore, getStore, MemoryStore, pathOf, roundOf, type Store } from './store.js'

const blob = vi.hoisted(() => ({ files: new Map<string, Date>(), lists: 0, loseReply: false, down: false }))
vi.mock('@vercel/blob', () => ({
  async put(path: string) {
    if (blob.down) throw new Error('down')
    if (blob.files.has(path)) throw new Error('This blob already exists')
    blob.files.set(path, new Date())
    if (blob.loseReply) throw new Error('timed out')
  },
  async list({ prefix, limit, cursor }: { prefix: string; limit: number; cursor?: string }) {
    blob.lists++
    if (blob.down) throw new Error('down')
    const all = [...blob.files].filter(([p]) => p.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)), from = Number(cursor ?? 0)
    return { blobs: all.slice(from, from + limit).map(([pathname, uploadedAt]) => ({ pathname, uploadedAt })), hasMore: from + limit < all.length, cursor: String(from + limit) }
  },
}))

const hex = (n: number) => n.toString(16).padStart(32, '0')
const URL_ = 'https://golf.test/api/leaderboard'
let n = 0
const round = (o: object = {}) => ({ id: hex(++n), player: hex(1), name: 'John', strokes: [3, 5, 2], ...o })
const req = (body: unknown, headers: Record<string, string> = {}) =>
  new Request(URL_, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const api = (store: Store = new MemoryStore(), holes = 3, now?: () => number) => {
  const purge = vi.fn(async () => {}), h = leaderboard({ holes, store: () => store, purge, now })
  return { ...h, purge, post: async (o?: object) => (await (await h.POST(req(round(o)))).json()) as Placed, get: async () => (await (await h.GET(new Request(URL_))).json()) as Board }
}

beforeEach(() => {
  blob.files.clear()
  blob.lists = 0
  blob.loseReply = blob.down = false
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

it('takes names and pars that match the courses', () => {
  HOLES.forEach((h, i) => {
    const file = `src/assets/course${i + 1}.json`
    expect(existsSync(file)).toBe(true)
    expect(JSON.parse(readFileSync(file, 'utf8'))).toMatchObject({ name: h.name, par: h.par })
  })
})

describe('names', () => {
  it.each(['John', 'Zoë', 'Dick', 'Cassandra', 'Hancock', 'Scunthorpe', '小明', 'Ali 7', 'Nazir', "O'Neil", 'Titus', '🐌'])('keeps %s', (s) => expect(cleanName(s)).toBe(s))
  it.each(['fuck', 'FUCK you', 'f u c k', 'f.u.c.k', 'sh1t', 'hitler', 'Nazi', 'n1gger', 'ｆｕｃｋ'])('hides %s', (s) => expect(cleanName(s)).toBe('Golfer'))
  it('strips invisible characters, stacked accents and extra length', () => {
    expect(cleanName('  Jo\u202e\u200bhn \n ')).toBe('Jo hn')
    expect(cleanName('Z' + '\u0335'.repeat(60)).length).toBeLessThan(4)
    expect([...cleanName('A very long name indeed')].length).toBeLessThanOrEqual(14)
    for (const s of ['', '   ', '...', '\u200b']) expect(cleanName(s)).toBe('Golfer')
  })
})

describe('placing', () => {
  it('ranks players by their best round and shares places on a tie', async () => {
    const { post, get } = api()
    await post({ player: hex(1), name: 'John', strokes: [3, 5, 2] })
    await post({ player: hex(2), name: 'Mia', strokes: [4, 4, 2] })
    const last = await post({ player: hex(3), name: 'Sam', strokes: [6, 6, 6] })
    expect(last.you).toMatchObject({ tied: false, best: true, entry: { rank: 3 } })
    const worse = await post({ player: hex(1), name: 'John', strokes: [9, 9, 9] })
    expect(worse.you).toMatchObject({ tied: true, best: false, entry: { rank: 1, total: 10 } })
    const b = await get()
    expect(b.entries.map((e) => [e.rank, e.name, e.total])).toEqual([[1, 'John', 10], [1, 'Mia', 10], [3, 'Sam', 18]])
    expect(b.players).toBe(3)
  })
  it('keeps two people called John, and two people on one phone, apart', async () => {
    const { post, get } = api()
    await post({ player: hex(1), name: 'John' })
    await post({ player: hex(2), name: 'John' })
    await post({ player: hex(1), name: 'Mia' })
    expect((await get()).players).toBe(3)
  })
  it('places a player below the rows shown', async () => {
    const store = new MemoryStore(), { post } = api(store)
    for (let i = 0; i < 150; i++) await store.add({ id: hex(9000 + i), who: `w${i}`, name: 'A', strokes: [1, 1, 1], at: i })
    const p = await post()
    expect(p.entries).toHaveLength(100)
    expect(p.you.entry.rank).toBe(151)
  })
})

describe('endpoint', () => {
  it('never returns the secret player id', async () => {
    const { post } = api(), p = hex(0xabcdef)
    expect(JSON.stringify(await post({ player: p }))).not.toContain(p)
  })
  it.each([
    ['wrong length', { strokes: [3, 5] }], ['longer round', { strokes: [3, 5, 2, 3, 4, 4, 3, 5] }], ['zero', { strokes: [0, 5, 2] }], ['fraction', { strokes: [1.5, 5, 2] }],
    ['text', { strokes: ['3', 5, 2] }], ['huge', { strokes: [100, 5, 2] }], ['bad id', { id: '../../x' }], ['bad player', { player: 7 }], ['no name', { name: null }],
  ])('refuses %s', async (_, o) => expect((await api().POST(req(round(o)))).status).toBe(400))
  it('refuses broken, oversized, mistyped and cross-site requests', async () => {
    const { POST, GET } = api()
    expect((await POST(req('{'))).status).toBe(400)
    expect((await POST(req('null'))).status).toBe(400)
    expect((await POST(req(round({ name: 'x'.repeat(3000) })))).status).toBe(413)
    expect((await POST(req(round(), { 'content-type': 'text/plain' }))).status).toBe(415)
    expect((await POST(req(round(), { origin: 'https://evil.test' }))).status).toBe(403)
    expect((await POST(req(round(), { origin: 'https://golf.test' }))).status).toBe(200)
    expect((await GET(new Request(`${URL_}?x=1`))).status).toBe(400)
  })
  it('slows down one address without touching others', async () => {
    let t = 1e9
    const { POST } = api(undefined, 3, () => t), from = async (ip: string) => (await POST(req(round(), { 'x-real-ip': ip }))).status
    for (let i = 0; i < 30; i++) expect(await from('a')).toBe(200)
    expect(await from('a')).toBe(429)
    expect(await from('b')).toBe(200)
    t += 11 * 60_000
    expect(await from('a')).toBe(200)
  })
  it('caches reads, not writes or failures, and purges after a save', async () => {
    const { GET, POST, purge } = api(new BlobStore('t', 'private'))
    expect((await GET(new Request(URL_))).headers.get('vercel-cdn-cache-control')).toContain('max-age=600')
    const saved = await POST(req(round()))
    expect(saved.headers.get('cache-control')).toBe('no-store')
    expect(purge).toHaveBeenCalledOnce()
    blob.down = true
    const failed = await GET(new Request(URL_))
    expect([failed.status, failed.headers.get('cache-control')]).toEqual([503, 'no-store'])
    expect((await POST(req(round()))).status).toBe(503)
  })
})

describe('Blob store', () => {
  it('keeps the whole round in the path', () => {
    const r = { id: hex(5), who: 'a'.repeat(16), name: '小明-_/..🐌', strokes: [3, 12, 2], at: 7 }
    expect(roundOf(pathOf('skylinks/production', r), 7)).toEqual(r)
    expect(roundOf('skylinks/production/h3/junk.json', 0)).toBeNull()
  })
  it('stores a retried round once, also when the first reply was lost', async () => {
    const { POST } = api(new BlobStore('t', 'private')), r = round()
    blob.loseReply = true
    expect((await POST(req(r))).status).toBe(200)
    expect((await POST(req(r))).status).toBe(200)
    expect(blob.files.size).toBe(1)
  })
  it('keeps every round when many finish at once', async () => {
    const { post, get } = api(new BlobStore('t', 'private'))
    await Promise.all(Array.from({ length: 25 }, (_, i) => post({ player: hex(100 + i) })))
    expect((await get()).players).toBe(25)
  })
  it('keeps rounds of different lengths on different boards', async () => {
    const store = new BlobStore('t', 'private')
    await api(store, 3).post()
    await api(store, 8).post({ strokes: [3, 5, 2, 3, 4, 4, 3, 5] })
    expect((await api(store, 3).get()).entries.map((e) => e.strokes.length)).toEqual([3])
    expect((await api(store, 8).get()).entries.map((e) => e.strokes.length)).toEqual([8])
  })
  it('reads past the first page, one list call per 1000 rounds', async () => {
    for (let i = 0; i < 2100; i++) blob.files.set(pathOf('t', { id: hex(i), who: i.toString(16).padStart(16, '0'), name: 'A', strokes: [3, 5, 2], at: 0 }), new Date())
    expect((await api(new BlobStore('t', 'private')).get()).players).toBe(2100)
    expect(blob.lists).toBe(3)
  })
  it('refuses to pretend on Vercel without a store', () => expect(() => getStore({ VERCEL: '1' } as unknown as NodeJS.ProcessEnv)).toThrow())
})
