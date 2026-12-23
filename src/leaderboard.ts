import type { Board, Entry, Placed } from './board-types'
import { HOLES, PAR } from './holes'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const API = '/api/leaderboard'
const WAIT = 9000

/* ---------------------------------------------------------------- storage */
const read = (k: string) => {
  try {
    return localStorage.getItem(k)
  } catch {
    return null
  }
}
const write = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v)
  } catch {
    /* Storage is full or turned off. */
  }
}
const newId = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
const player = read('skylinks.player') ?? newId()
write('skylinks.player', player)

interface Unsent { id: string; player: string; name: string; strokes: number[] }
const unsent = (): Unsent[] => {
  try {
    const q = JSON.parse(read('skylinks.unsent') ?? '[]')
    return Array.isArray(q) ? q : []
  } catch {
    return []
  }
}
const keep = (r: Unsent) => write('skylinks.unsent', JSON.stringify([...unsent().filter((q) => q.id !== r.id), r].slice(-5)))
const forget = (r: Unsent) => write('skylinks.unsent', JSON.stringify(unsent().filter((q) => q.id !== r.id)))

/* ---------------------------------------------------------------- requests */
/** The server understood the round and will never take it, so there is no point trying again. */
class Refused extends Error {}

async function call<T extends Board>(init?: RequestInit): Promise<T> {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), WAIT)
  try {
    const res = await fetch(API, { ...init, signal: stop.signal })
    if (res.status === 400) throw new Refused()
    if (!res.ok) throw new Error(`Leaderboard answered ${res.status}`)
    const board = (await res.json()) as T
    if (!Array.isArray(board.entries)) throw new Error('Not a leaderboard')
    return board
  } finally {
    clearTimeout(timer)
  }
}

let me = read('skylinks.who')
let round: Unsent | null = null
async function send(r: Unsent) {
  try {
    const placed = await call<Placed>({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(r), keepalive: true })
    forget(r)
    me = placed.you.entry.who
    write('skylinks.who', me)
    if (r.id === round?.id) {
      $('e-place').textContent = placing(placed)
      $('e-again').hidden = true
    }
  } catch (e) {
    if (e instanceof Refused) forget(r)
    throw e
  }
}
async function sendEarlier() {
  for (const r of unsent()) await send(r)
}

/* ---------------------------------------------------------------- end screen */
const nth = (n: number) => `${n}${({ one: 'st', two: 'nd', few: 'rd' } as Record<string, string>)[new Intl.PluralRules('en', { type: 'ordinal' }).select(n)] ?? 'th'}`

function placing({ you, players }: Placed) {
  if (players === 1) return 'You are the first on the leaderboard'
  const place = `${you.tied ? 'tied for ' : ''}${nth(you.entry.rank)} of ${players}`
  return you.best ? `You are ${place}` : `Your best round is ${place}`
}

async function submit() {
  const r = round!, text = $('e-place')
  text.textContent = 'Saving your score'
  $('e-again').hidden = true
  try {
    await send(r)
    void sendEarlier().catch(() => {})
  } catch (e) {
    if (round !== r) return
    const old = e instanceof Refused
    text.textContent = old ? 'The course has changed. Reload to play the new one.' : 'Your score is not on the leaderboard yet'
    $('e-again').hidden = old
  }
}

/** Saves a finished round and shows where it placed. Never throws and never waits, so the game carries on regardless. */
export function finishRound(name: string, strokes: number[]) {
  const whole = strokes.length === HOLES.length && Array.from(strokes).every((n) => n > 0)
  $('e-board').hidden = !whole
  if (!whole) return
  round = { id: newId(), player, name, strokes: [...strokes] }
  keep(round)
  void submit()
}

/* ---------------------------------------------------------------- table */
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') => {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  // Names come from strangers: text only, never markup.
  e.textContent = text
  return e
}
const versus = (n: number) => (n === 0 ? 'par' : `${Math.abs(n)} ${n < 0 ? 'under' : 'over'}`)

function scorecard(e: Entry) {
  const table = el('table', 'lb-card'), body = el('tbody')
  const row = (label: string, cells: (string | number)[]) => {
    const tr = el('tr'), th = el('th', '', label)
    th.scope = 'row'
    tr.append(th, ...cells.map((c) => el('td', '', String(c))))
    return tr
  }
  body.append(
    row('Hole', HOLES.map((_, i) => i + 1)),
    row('Par', HOLES.map((h) => h.par)),
    row('Strokes', e.strokes),
  )
  body.lastElementChild!.querySelectorAll('td').forEach((td, i) => {
    td.title = HOLES[i]?.name ?? ''
    if (e.strokes[i] < HOLES[i]?.par) td.className = 'under'
  })
  table.append(body)
  return table
}

function rowOf(e: Entry) {
  const li = el('li', e.who === me ? 'me' : ''), b = el('button', 'lb-row'), name = el('span', 'lb-name', e.name), detail = el('div', 'lb-detail')
  if (e.who === me) name.append(el('i', '', 'You'))
  b.type = 'button'
  b.append(el('span', 'lb-rank', String(e.rank)), name, el('span', 'lb-par', versus(e.total - PAR)), el('b', '', String(e.total)))
  b.setAttribute('aria-expanded', 'false')
  b.setAttribute('aria-label', `${nth(e.rank)}, ${e.name}, ${e.total} strokes, ${versus(e.total - PAR)}. Show scorecard`)
  detail.hidden = true
  detail.append(scorecard(e), el('p', '', `Played ${new Date(e.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`))
  b.onclick = () => {
    detail.hidden = !detail.hidden
    b.setAttribute('aria-expanded', String(!detail.hidden))
  }
  li.append(b, detail)
  return li
}

function draw(board: Board) {
  const { entries, players } = board
  $('lb-note').textContent = !players
    ? 'Nobody has finished a round yet. Yours could be the first.'
    : `${players === 1 ? '1 player' : `${players} players`}, best round each.${players > entries.length ? ` Showing the top ${entries.length}.` : ''} Tap a name to see the scorecard.`
  $('lb-rows').replaceChildren(...entries.map(rowOf))
  $('lb-rows').querySelector('.me')?.scrollIntoView({ block: 'center' })
}

let asked = 0
async function load() {
  const mine = ++asked
  $('lb-retry').hidden = true
  $('lb-rows').replaceChildren()
  $('lb-note').textContent = 'Fetching the scores'
  try {
    await sendEarlier().catch(() => {})
    const board = await call()
    if (mine === asked) draw(board)
  } catch {
    if (mine !== asked) return
    $('lb-note').textContent = 'The leaderboard is not answering right now. You can still play, and your score is kept to send later.'
    $('lb-retry').hidden = false
  }
}

const dialog = $<HTMLDialogElement>('lb')
const open = () => {
  dialog.showModal()
  void load()
}
$('s-board').onclick = open
$('e-open').onclick = open
$('e-again').onclick = () => void submit()
$('lb-retry').onclick = () => void load()
$('lb-close').onclick = () => dialog.close()
dialog.onclick = (e) => {
  if (e.target === dialog) dialog.close()
}
void sendEarlier().catch(() => {})
