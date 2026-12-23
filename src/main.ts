import '@fontsource/caprasimo/latin-400.css'
import '@fontsource-variable/figtree/wght.css'
import './style.css'
import * as THREE from 'three'
import { Audio } from './audio'
import { ventAt } from './gadgets'
import { Ball, DT, R, type Hit } from './physics'
import { HOLES, PAR } from './holes'
import { scorecard, share } from './share'
import { shared } from './shaders'
import { OFFSETS, v3, World } from './world'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x))
const ease = (t: number) => t * t * (3 - 2 * t)
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const canvas = $<HTMLCanvasElement>('game')
canvas.addEventListener('webglcontextlost', () => canvas.classList.add('lost'))
canvas.addEventListener('webglcontextrestored', () => setTimeout(() => canvas.classList.remove('lost'), 120))
const lite = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('lite')
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
renderer.toneMapping = THREE.NeutralToneMapping
renderer.toneMappingExposure = 1.02
renderer.shadowMap.enabled = true
renderer.shadowMap.type = THREE.PCFShadowMap
const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 900)
const world = new World(renderer, lite)
const audio = new Audio()

type Mode = 'title' | 'intro' | 'play' | 'jump' | 'end'
let mode: Mode = 'title'
let hole = 1
let ball: Ball
let simT = 0
let clock = 0
let modeT = 0
let strokes = 0
let scores: number[] = []
let lie: [number, number] = [0, 0]
let sunkFor = -1
let lostFor = -1
let yaw = 0
let pitch = 0.5
let zoom = 1
let player = localStorage.getItem('skylinks.name') ?? ''
// Rounds of different lengths are not comparable, so each length keeps its own best.
const BEST = `skylinks.best.${HOLES.length}`
// Bests saved before that were all for three holes.
const bestRound = () => Number(localStorage.getItem(BEST) ?? (HOLES.length === 3 && localStorage.getItem('skylinks.best')))
let card: File | null = null
let cardAt = 0
const seen = new Set<string>()
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), wantPos = new THREE.Vector3(), wantLook = new THREE.Vector3()
const ballW = new THREE.Vector3(), tmp = new THREE.Vector3(), jumpA = new THREE.Vector3(), jumpB = new THREE.Vector3()
let aim: { x: number; y: number; power: number } | null = null
let keyAim = { on: false, a: 0, p: 0.4 }

/* ---------------------------------------------------------------- effects */
const MAX = 260
const dotGeo = new THREE.IcosahedronGeometry(1, 1)
const fx = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial(), MAX)
fx.frustumCulled = false
fx.count = 0
const dots = new THREE.InstancedMesh(dotGeo, new THREE.MeshBasicMaterial({ color: '#fff8e4', transparent: true, opacity: 0.95, depthTest: false }), 40)
dots.frustumCulled = false
dots.count = 0
dots.renderOrder = 8
const bandMat = new THREE.MeshBasicMaterial({ color: '#fff8e4', transparent: true, opacity: 0.8, depthTest: false })
const band = new THREE.Mesh(new THREE.ConeGeometry(0.13, 1, 14).rotateX(-Math.PI / 2).translate(0, 0, 0.5), bandMat)
band.renderOrder = 7
band.visible = false
const halo = new THREE.Mesh(new THREE.RingGeometry(0.27, 0.34, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#fff8e4', transparent: true, depthTest: false }))
halo.renderOrder = 7
world.scene.add(fx, dots, band, halo)
interface P { p: THREE.Vector3; v: THREE.Vector3; life: number; max: number; s: number; g: number; c: THREE.Color }
let parts: P[] = []
function burst(at: THREE.Vector3, n: number, speed: number, up: number, colors: string[], s = 0.07, g = 9, life = 0.8) {
  for (let i = 0; i < n && parts.length < MAX; i++) {
    const a = Math.random() * 6.283, r = Math.random() * speed, l = life * (0.6 + Math.random() * 0.7)
    parts.push({ p: at.clone(), v: new THREE.Vector3(Math.cos(a) * r, up * (0.5 + Math.random() * 0.7), Math.sin(a) * r), life: l, max: l, s: s * (0.6 + Math.random() * 0.8), g, c: new THREE.Color(colors[(i + Math.floor(Math.random() * colors.length)) % colors.length]) })
  }
}
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3()
function stepFx(dt: number) {
  parts = parts.filter((q) => (q.life -= dt) > 0)
  parts.forEach((q, i) => {
    q.v.y -= q.g * dt
    q.p.addScaledVector(q.v, dt)
    fx.setMatrixAt(i, M.compose(q.p, Q.identity(), S.setScalar(q.s * Math.min(1, (q.life / q.max) * 1.8))))
    fx.setColorAt(i, q.c)
  })
  fx.count = parts.length
  fx.instanceMatrix.needsUpdate = true
  if (fx.instanceColor) fx.instanceColor.needsUpdate = true
}
const CONFETTI = ['#e5533c', '#ffc743', '#fff3da', '#3f9c93', '#f5a0b4']

/* ---------------------------------------------------------------- interface */
const screen = (s: string) => (document.body.dataset.screen = s)
let toastTimer = 0
function toast(s: string, ms = 1300) {
  $('toast').textContent = s
  $('toast').classList.add('on')
  clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => $('toast').classList.remove('on'), ms)
}
function hint(s: string | null) {
  $('hint').classList.toggle('on', !!s)
  if (s) $('hint').textContent = s
}
function hud() {
  const d = world.islands[hole - 1].course.d
  $('h-name').textContent = d.name
  $('h-par').textContent = `Hole ${hole} of ${HOLES.length}, par ${d.par}`
  $('h-strokes').textContent = String(strokes)
  $('h-label').textContent = strokes === 1 ? 'stroke' : 'strokes'
}
const ICON = (m: boolean) =>
  `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor"/>${m ? '<path d="m16 9.5 5 5m0-5-5 5"/>' : '<path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>'}</svg>`
function drawMute() {
  $('mute').innerHTML = ICON(audio.muted)
  $('mute').setAttribute('aria-label', audio.muted ? 'Turn sound on' : 'Mute sound')
}
$('mute').onclick = () => {
  audio.toggle()
  drawMute()
}
drawMute()

const versus = (n: number) => (n === 0 ? 'level par' : `${Math.abs(n)} ${n < 0 ? 'under' : 'over'} par`)
function term(n: number, par: number) {
  if (n === 1) return 'Hole in one!'
  return ({ '-3': 'Albatross!', '-2': 'Eagle!', '-1': 'Birdie!', '0': 'Par', '1': 'Bogey', '2': 'Double bogey' } as Record<string, string>)[n - par] ?? 'In the cup'
}
const isl = () => world.islands[hole - 1]
const toWorld = (x: number, y: number, z: number, out = new THREE.Vector3()) => v3(x, y, z, out).add(OFFSETS[hole - 1])

/* ---------------------------------------------------------------- flow */
function face() {
  const [gx, gy] = isl().course.guide(ball.x, ball.y)
  return Math.atan2(gx, gy)
}
function setHole(h: number) {
  hole = h
  for (let i = 1; i <= HOLES.length; i++) if (i < h - 1 || i > h + 1) world.drop(i)
  ball = new Ball(isl().course)
  lie = [ball.x, ball.y]
  strokes = 0
  sunkFor = lostFor = -1
  yaw = face()
  pitch = isl().course.d.gadgets?.pitch ?? 0.5
  zoom = isl().course.d.gadgets?.zoom ?? 1
  isl().gadgets?.reset()
  world.focus(h)
  hud()
}
function go(m: Mode) {
  mode = m
  modeT = 0
}
function tee() {
  go('play')
  void world.sharpen(hole).catch(() => {})
  if (hole < HOLES.length) need(hole + 1, true).catch(() => {})
  const d = isl().course.d
  hint(hole === 1 && !seen.has('putt') ? 'Pull back on the ball, then let go' : null)
  toast(`${d.name}, par ${d.par}`, 1700)
}
async function begin() {
  scores = []
  await need(1)
  setHole(1)
  screen('play')
  go(calm ? 'play' : 'intro')
  if (calm) tee()
}
function finish() {
  const d = isl().course.d
  scores[hole - 1] = strokes
  const name = term(strokes, d.par)
  $('d-title').textContent = name
  const total = scores.reduce((a, b) => a + b, 0), par = HOLES.slice(0, hole).reduce((a, h) => a + h.par, 0)
  $('d-text').textContent = `${strokes} ${strokes === 1 ? 'stroke' : 'strokes'} on a par ${d.par}.` + (hole > 1 ? ` You are ${versus(total - par)} so far.` : '')
  $('next').textContent = hole < HOLES.length ? 'Jump to the next island' : 'See your scorecard'
  $('done').classList.add('on')
  $('next').focus({ preventScroll: true })
}
$('next').onclick = async () => {
  if (!$('done').classList.contains('on')) return
  audio.click()
  $('done').classList.remove('on')
  if (hole === HOLES.length) return end()
  if (!world.islands[hole]) {
    toast('Loading the next island', 60000)
    try {
      await need(hole + 1)
      toast('', 0)
    } catch {
      toast('No connection. Try again')
      return void $('done').classList.add('on')
    }
  }
  const c = isl().course.d.cup
  toWorld(c[0], c[1], c[2] + R, jumpA)
  setHole(hole + 1)
  toWorld(ball.x, ball.y, ball.z, jumpB)
  audio.whoosh()
  burst(jumpA, 26, 3, 4, CONFETTI)
  hint(null)
  go('jump')
}
function end() {
  const total = scores.reduce((a, b) => a + b, 0), diff = total - PAR
  const best = bestRound()
  const record = !best || total < best
  if (record) localStorage.setItem(BEST, String(total))
  $('e-title').textContent = diff < 0 ? `Lovely round, ${player}` : diff <= 3 ? `Well played, ${player}` : `You made it, ${player}`
  $('e-text').textContent = `You finished ${versus(diff)}.` + (record ? (best ? ' That is your new best.' : '') : ` Your best is ${best}.`)
  $('e-rows').innerHTML = HOLES.map((h, k) => `<tr><td>${h.name}</td><td>${h.par}</td><td>${scores[k]}</td></tr>`).join('')
  $('e-foot').innerHTML = `<tr><th scope="row">Total</th><td>${PAR}</td><td>${total}</td></tr>`
  hint(null)
  screen('end')
  go('end')
  card = null
  cardAt = 1.2
  const b = $<HTMLButtonElement>('share')
  b.disabled = true
  b.textContent = 'Drawing your card'
  audio.cheer(true)
}
$('again').onclick = () => {
  audio.click()
  begin()
}
$('share').onclick = async () => {
  audio.click()
  const total = scores.reduce((a, b) => a + b, 0)
  const said = await share(card, `I played Skylinks in ${total} strokes, ${versus(total - PAR)}. Can you beat it?`)
  if (!said) return
  $('share').textContent = said
  setTimeout(() => ($('share').textContent = 'Share scorecard'), 2200)
}
$<HTMLInputElement>('name').value ||= player
$('join').onsubmit = (e) => {
  e.preventDefault()
  player = $<HTMLInputElement>('name').value.trim() || 'golfer'
  if (player !== 'golfer') localStorage.setItem('skylinks.name', player)
  ;(document.activeElement as HTMLElement)?.blur()
  audio.start()
  audio.click()
  if (loaded) void begin()
  else {
    wanted = true
    progress()
  }
}

/* ---------------------------------------------------------------- input */
const ready = () => mode === 'play' && ball.phase === 'rest' && sunkFor < 0
const ballPx = () => {
  toWorld(ball.x, ball.y, ball.z, tmp).project(camera)
  return [((tmp.x + 1) / 2) * innerWidth, ((1 - tmp.y) / 2) * innerHeight]
}
const pull = () => clamp(Math.min(innerWidth * 0.5, innerHeight * 0.27), 100, 230)
const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitP = new THREE.Vector3(), ndc = new THREE.Vector2()
let drag: { id: number; kind: 'aim' | 'look'; x: number; y: number; lx: number; ly: number } | null = null
const fingers = new Map<number, [number, number]>()
let pinch = 0

function aimFrom(dx: number, dy: number) {
  const l = Math.hypot(dx, dy)
  if (l < 12) return null
  // Follow the finger on the ground plane, so the line on screen runs exactly through the ball.
  const [bx, by] = ballPx()
  toWorld(ball.x, ball.y, ball.z, tmp)
  plane.constant = -tmp.y
  ndc.set(((bx + dx) / innerWidth) * 2 - 1, 1 - ((by + dy) / innerHeight) * 2)
  ray.setFromCamera(ndc, camera)
  let ax = -dx, ay = dy
  if (ray.ray.intersectPlane(plane, hitP) && hitP.distanceTo(camera.position) < 60) {
    ax = tmp.x - hitP.x
    ay = hitP.z - tmp.z
  } else {
    const s = Math.sin(yaw), c = Math.cos(yaw)
    ;[ax, ay] = [-dx * c + dy * s, dx * s + dy * c]
  }
  const n = Math.hypot(ax, ay) || 1
  return { x: ax / n, y: ay / n, power: clamp((l - 12) / (pull() - 12), 0, 1) }
}
function putt(a: { x: number; y: number; power: number }) {
  lie = [ball.x, ball.y]
  ball.shoot(a.x, a.y, a.power)
  strokes++
  seen.add('putt')
  hint(null)
  hud()
  audio.putt(a.power)
  navigator.vibrate?.(12)
  toWorld(ball.x, ball.y, ball.z - R, tmp)
  burst(tmp, 5 + a.power * 10, 1.5, 1.6, ['#a5d850', '#7bb638'], 0.04)
}
canvas.onpointerdown = (e) => {
  audio.start()
  fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (mode === 'intro') return void (modeT = 99)
  if (fingers.size === 2) {
    drag = null
    aim = null
    pinch = 0
    return
  }
  if (mode !== 'play' || drag) return
  canvas.setPointerCapture(e.pointerId)
  const [bx, by] = ballPx()
  const near = ready() && Math.hypot(e.clientX - bx, e.clientY - by) < (e.pointerType === 'mouse' ? 80 : 105)
  drag = { id: e.pointerId, kind: near ? 'aim' : 'look', x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY }
  keyAim.on = false
  if (near) canvas.classList.add('aim')
}
canvas.onpointermove = (e) => {
  if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY])
  if (fingers.size === 2) {
    const [a, b] = [...fingers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (pinch) zoom = clamp((zoom * pinch) / d, 0.65, 1.9)
    pinch = d
    return
  }
  if (!drag) {
    if (e.pointerType === 'mouse' && mode === 'play') {
      const [bx, by] = ballPx()
      canvas.classList.toggle('near', ready() && Math.hypot(e.clientX - bx, e.clientY - by) < 80)
    }
    return
  }
  if (drag.id !== e.pointerId) return
  if (drag.kind === 'aim') aim = ready() ? aimFrom(e.clientX - drag.x, e.clientY - drag.y) : null
  else {
    yaw -= (e.clientX - drag.lx) * 0.006
    pitch = clamp(pitch + (e.clientY - drag.ly) * 0.004, 0.22, 1.25)
  }
  drag.lx = e.clientX
  drag.ly = e.clientY
}
function release(e: PointerEvent, fire: boolean) {
  fingers.delete(e.pointerId)
  pinch = 0
  if (!drag || drag.id !== e.pointerId) return
  const a = aim
  const wasAim = drag.kind === 'aim'
  drag = null
  aim = null
  canvas.classList.remove('aim')
  if (fire && wasAim && a && ready()) putt(a)
}
canvas.onpointerup = (e) => release(e, true)
canvas.onpointercancel = (e) => release(e, false)
canvas.addEventListener('wheel', (e) => { zoom = clamp(zoom * (1 + e.deltaY * 0.001), 0.65, 1.9); e.preventDefault() }, { passive: false })
canvas.oncontextmenu = (e) => e.preventDefault()
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    aim = null
    drag = null
    keyAim.on = false
    canvas.classList.remove('aim')
  }
  if (!ready() || document.activeElement?.tagName === 'BUTTON') return
  const k = e.key
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) return
  e.preventDefault()
  if (!keyAim.on) {
    keyAim = { on: true, a: yaw, p: 0.4 }
    if (k === ' ') return
  }
  const f = e.shiftKey ? 0.25 : 1
  if (k === 'ArrowLeft') keyAim.a -= 0.05 * f
  if (k === 'ArrowRight') keyAim.a += 0.05 * f
  if (k === 'ArrowUp') keyAim.p = clamp(keyAim.p + 0.04 * f, 0.02, 1)
  if (k === 'ArrowDown') keyAim.p = clamp(keyAim.p - 0.04 * f, 0.02, 1)
  if (k === ' ' && !e.repeat) {
    const a = { x: Math.sin(keyAim.a), y: Math.cos(keyAim.a), power: keyAim.p }
    keyAim.on = false
    putt(a)
  }
})

/* ---------------------------------------------------------------- simulation */
function onHit(h: Hit) {
  toWorld(h.x, h.y, h.z, tmp)
  switch (h.kind) {
    case 'wall':
      audio.knock(h.power)
      if (h.power > 2.5) burst(tmp, 6, 1.4, 1.3, ['#fff3da', '#e2d3b6'], 0.045)
      break
    case 'bumper':
      audio.boing()
      if (isl().gadgets?.score(100)) audio.ping(isl().gadgets!.combo)
      isl().bumpers[h.index!].pop = 1
      burst(tmp, 12, 2.2, 2.6, CONFETTI, 0.06)
      break
    case 'mover':
      audio.wood(h.power)
      burst(tmp, 8, 1.8, 2, ['#cf9a5f', '#fff3da'], 0.05)
      break
    case 'land':
      audio.land(h.power)
      if (h.power > 1.5) burst(tmp.setY(tmp.y - R), 9, 1.8, 1.7, ['#8cc63f', '#6b9b35'], 0.05)
      break
    case 'jump':
      audio.whoosh()
      break
    case 'cup':
      audio.cup()
      audio.cheer(strokes <= isl().course.d.par)
      burst(tmp, 70, 3.4, 6.5, CONFETTI, 0.085, 7, 1.7)
      toast(term(strokes, isl().course.d.par), 1500)
      navigator.vibrate?.([20, 40, 60])
      sunkFor = 0
      break
    case 'splash':
      audio.splash()
      burst(tmp, 34, 1.9, 4.2, ['#e9fbf7', '#8fd6d2', '#4fb1b3'], 0.08)
      toast('Splash! One extra stroke')
      penalty()
      break
    case 'oob':
      toast('Off the course. One extra stroke')
      penalty()
      break
    case 'cannon-in':
      audio.fuse()
      break
    case 'cannon-fire':
      audio.boom()
      burst(tmp, 45, 2.6, 3.4, ['#fff3da', '#d9c6ad', '#ffb347'], 0.17, 1.5, 1.1)
      navigator.vibrate?.(60)
      break
    case 'geyser':
      aim = null
      keyAim.on = false
      audio.geyser(h.power > 1)
      burst(tmp, 40, 2.2, 6, ['#ffffff', '#c9f4ee', '#7fd8d3'], 0.09, 9, 1)
      navigator.vibrate?.(40)
      turnTo(...isl().course.guide(...isl().course.d.gadgets!.geysers![h.index!].target))
      break
    case 'flipper':
      audio.flip()
      isl().gadgets?.score(250)
      burst(tmp, 10, 2, 2.4, CONFETTI, 0.06)
      break
    case 'gate':
      aim = null
      keyAim.on = false
      audio.clank()
      burst(tmp, 8, 1.6, 1.8, ['#f7c04a', '#cf9a5f'], 0.05)
      break
    case 'door-in':
      audio.magic(h.power > 0)
      toast(h.power > 0 ? 'Golden door!' : 'The long way round')
      burst(tmp, 40, 2.6, 3.6, h.power > 0 ? ['#ffd34d', '#fff3da', '#ffb347'] : ['#b58cf0', '#8fc4ee', '#fff3da'], 0.08, 4, 1.1)
      break
    case 'door-out':
      audio.whoosh()
      burst(tmp, 30, 2.4, 3.2, h.power > 0 ? ['#ffd34d', '#fff3da', '#ffb347'] : ['#b58cf0', '#8fc4ee', '#fff3da'], 0.08, 4, 1)
      turnTo(...isl().course.guide(ball.x, ball.y))
      break
    case 'rest': {
      if (ventAt(isl().course.d.gadgets?.geysers, ball.x, ball.y) >= 0) toast('Hold tight!')
      const target = face()
      if (Math.abs(wrap(target - yaw)) > 0.25) turn = wrap(target - yaw)
      if (hole === 1 && strokes === 1 && !seen.has('look')) {
        seen.add('look')
        hint('Drag anywhere else to look around')
        setTimeout(() => hint(null), 4200)
      }
    }
  }
}
let turn = 0
const turnTo = (x: number, y: number) => (turn = wrap(Math.atan2(x, y) - yaw))
function penalty() {
  strokes++
  hud()
  lostFor = 0
}
let trailT = 0
let owed = 0
function simulate(dt: number) {
  owed = Math.min(owed + dt, 0.1)
  let n = Math.floor(owed / DT)
  owed -= n * DT
  while (n-- > 0) {
    simT += DT
    if (mode !== 'play') continue
    const px = ball.x, py = ball.y
    ball.step(simT)
    const dx = ball.x - px, dy = ball.y - py, l = Math.hypot(dx, dy)
    if (l > 1e-6 && l < 0.5) {
      world.ball.quaternion.premultiply(Q.setFromAxisAngle(tmp.set(-dy / l, 0, -dx / l), l / R))
    }
    for (const h of ball.hits.splice(0)) onHit(h)
  }
}

/* ---------------------------------------------------------------- frame */
const ghost = { b: null as Ball | null }
function preview(a: { x: number; y: number; power: number }) {
  if (!ghost.b || ghost.b.c !== ball.c) ghost.b = new Ball(ball.c)
  const g = ghost.b
  g.place(ball.x, ball.y)
  g.shoot(a.x, a.y, a.power)
  const reach = 1.4 + a.power * 5.6
  let run = 0, next = 0.55, n = 0, px = g.x, py = g.y
  for (let i = 0; i < 700 && run < reach && n < 40; i++) {
    g.step(simT, false)
    if (g.phase !== 'roll' && g.phase !== 'air') break
    run += Math.hypot(g.x - px, g.y - py)
    px = g.x
    py = g.y
    if (run >= next) {
      toWorld(g.x, g.y, g.z - R + 0.05, tmp)
      dots.setMatrixAt(n++, M.compose(tmp, Q.identity(), S.setScalar(0.085 * (1 - (run / reach) * 0.6))))
      next += 0.38
    }
  }
  g.hits.length = 0
  dots.count = n
  dots.instanceMatrix.needsUpdate = true
}
const heat = new THREE.Color()
function drawAim() {
  const a = aim ?? (keyAim.on && ready() ? { x: Math.sin(keyAim.a), y: Math.cos(keyAim.a), power: keyAim.p } : null)
  band.visible = !!a
  $('power').classList.toggle('on', !!a)
  halo.visible = ready() && !a
  if (halo.visible) {
    toWorld(ball.x, ball.y, ball.z - R + 0.03, halo.position)
    const k = 1 + Math.sin(clock * 3.2) * 0.09
    halo.scale.setScalar(k)
    ;(halo.material as THREE.MeshBasicMaterial).opacity = 0.75
  }
  if (!a) return void (dots.count = 0)
  preview(a)
  heat.setStyle(a.power < 0.5 ? '#ffd34d' : '#ff8a3d').lerp(new THREE.Color(a.power < 0.5 ? '#ff8a3d' : '#e23b25'), a.power < 0.5 ? a.power * 2 : a.power * 2 - 1)
  bandMat.color.copy(heat)
  toWorld(ball.x - a.x * 0.2, ball.y - a.y * 0.2, ball.z - R + 0.07, band.position)
  band.rotation.y = Math.atan2(-a.x, a.y)
  band.scale.set(1.2, 0.3, 0.35 + a.power * 2.1)
  const [bx, by] = ballPx(), bar = $('power')
  bar.style.left = `${bx}px`
  bar.style.top = `${by}px`
  const f = bar.firstElementChild as HTMLElement
  f.style.height = `${Math.max(4, a.power * 100)}%`
  f.style.background = `#${heat.getHexString()}`
}

function follow(dt: number, snap = false) {
  const tall = innerHeight > innerWidth
  const d = (tall ? 8.6 : 7.6) * zoom + Math.min(3.5, ball.speed * 0.25) + (ball.phase === 'air' ? Math.max(0, ball.z - 1.5) * 0.35 : 0)
  if (turn && !drag) {
    const s = turn * Math.min(1, dt * 3.2)
    yaw += s
    turn -= s
    if (Math.abs(turn) < 0.002) turn = 0
  } else if (drag) turn = 0
  const s = Math.sin(yaw), c = Math.cos(yaw), out = d * Math.cos(pitch), up = d * Math.sin(pitch)
  const x = ball.x - s * out, y = ball.y - c * out
  const floor = Math.max(ball.c.terrainZ(x, y), ball.z - 1) + 1.5
  toWorld(x, y, Math.max(ball.z + up, floor), wantPos)
  const ahead = tall ? 1.7 : 2.2
  toWorld(ball.x + s * ahead, ball.y + c * ahead, ball.z + 0.1, wantLook)
  if (snap) {
    camPos.copy(wantPos)
    camLook.copy(wantLook)
  } else {
    camPos.lerp(wantPos, 1 - Math.exp(-dt * (drag ? 16 : 5)))
    camLook.lerp(wantLook, 1 - Math.exp(-dt * (drag ? 16 : 7)))
  }
}
function orbit(h: number, a: number, dist: number, lift: number, shift: number, drop: number) {
  const { center, radius } = world.islands[h - 1].course.d, o = OFFSETS[h - 1]
  const tall = innerHeight > innerWidth, r = radius * dist * (tall ? 1.45 : 1)
  camPos.set(o.x + center[0] + Math.sin(a) * r, o.y + radius * lift, o.z - center[1] + Math.cos(a) * r)
  camLook.set(o.x + center[0], o.y, o.z - center[1])
  if (!tall) camLook.addScaledVector(tmp.set(Math.cos(a), 0, -Math.sin(a)), shift * radius)
  camLook.y += tall ? drop * radius : -radius * 0.12
}

let last = performance.now()
let avg = 16
let odd = false
renderer.shadowMap.autoUpdate = !lite
const SHARP = Math.min(devicePixelRatio, lite ? 2.5 : 2)
let ratio = SHARP
// Frame time before the last resolution drop, so a drop that did not help can be undone.
let before = 0
let settle = 0
function resize() {
  renderer.setPixelRatio(ratio)
  renderer.setSize(innerWidth, innerHeight, false)
  camera.aspect = innerWidth / innerHeight
  camera.fov = camera.aspect < 1 ? 58 : 44
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
/** Renders one large portrait frame of the last island for the scorecard picture. */
function photo(w: number, h: number) {
  const { center, radius } = world.islands[HOLES.length - 1].course.d, o = OFFSETS[HOLES.length - 1]
  const cam = new THREE.PerspectiveCamera(38, w / h, 0.1, 900)
  cam.position.set(o.x + center[0] + radius * 1.1, o.y + radius * 1.9, o.z - center[1] + radius * 4)
  cam.lookAt(o.x + center[0], o.y - radius * 0.62, o.z - center[1])
  renderer.setPixelRatio(1)
  renderer.setSize(w, h, false)
  renderer.shadowMap.needsUpdate = true
  renderer.render(world.scene, cam)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  c.getContext('2d')!.drawImage(canvas, 0, 0)
  resize()
  renderer.render(world.scene, camera)
  return c
}
resize()

function frame(now: number) {
  requestAnimationFrame(frame)
  const raw = now - last
  last = now
  const dt = Math.min(0.1, raw / 1000)
  clock += dt
  modeT += dt
  // One-off hitches, such as an island being built, say nothing about how fast the device draws.
  if (raw < 70) avg += (raw - avg) * 0.03
  if (mode === 'play' && (settle += dt) > 3) {
    settle = 0
    if (before && avg > before * 0.88) {
      // Fewer pixels changed nothing: the browser is capping the frame rate (iPhone Low Power Mode does), so stay sharp.
      ratio = SHARP
      before = Infinity
      resize()
    } else if (before !== Infinity && avg > 26 && ratio > 1.25) {
      before = avg
      ratio = Math.max(1.25, ratio * 0.8)
      resize()
    } else if (before !== Infinity) before = 0
  }
  // Moving shadows at half rate look the same and halve the vertex work on phones.
  if (lite) renderer.shadowMap.needsUpdate = odd = !odd
  simulate(dt)
  toWorld(ball.x, ball.y, ball.z, ballW)

  if (mode === 'title') orbit(1, -0.42 + Math.sin(clock * 0.07) * 0.35, 2.7, 1.25, -0.78, -0.02)
  else if (mode === 'end') {
    orbit(HOLES.length, 0.2 + clock * 0.06, 2.7, 1.3, 0.62, -0.75)
    if (Math.random() < dt * 9) burst(toWorld(ball.x + (Math.random() - 0.5) * 9, ball.y + (Math.random() - 0.5) * 7, 6, new THREE.Vector3()), 3, 1.5, 1.5, CONFETTI, 0.12, 2.2, 2.6)
  } else if (mode === 'intro') {
    const T = 3.4, k = ease(clamp(modeT / T, 0, 1)), d = isl().course.d
    follow(dt, true)
    const p = camPos.clone(), l = camLook.clone()
    const s = Math.sin(yaw), c = Math.cos(yaw)
    toWorld(d.cup[0] - s * 9, d.cup[1] - c * 9, d.cup[2] + 5.5, tmp)
    camPos.lerpVectors(tmp, p, k)
    camPos.y += Math.sin(k * Math.PI) * 5
    toWorld(d.cup[0], d.cup[1], d.cup[2], tmp)
    camLook.lerpVectors(tmp, l, ease(clamp(modeT / T, 0, 1) ** 0.8))
    if (modeT > T) tee()
  } else if (mode === 'jump') {
    const T = calm ? 1.2 : 3.1, k = clamp(modeT / T, 0, 1), e = k < 0.12 ? 0 : ease((k - 0.12) / 0.88)
    ballW.lerpVectors(jumpA, jumpB, e)
    ballW.y += Math.sin(e * Math.PI) * 22
    world.ball.rotation.x += dt * 9
    if ((trailT += dt) > 0.03 && e > 0 && e < 1) {
      trailT = 0
      burst(ballW, 1, 0.3, 0.2, CONFETTI, 0.13, 0.6, 1.1)
    }
    follow(dt, true)
    const p = camPos.clone(), l = camLook.clone()
    tmp.subVectors(jumpB, jumpA).setY(0).normalize()
    const chase = ballW.clone().addScaledVector(tmp, -15)
    chase.y += 5.5
    const b = ease(clamp((k - 0.72) / 0.28, 0, 1)), a = ease(clamp(k / 0.2, 0, 1))
    camPos.copy(jumpCam.p).lerp(chase, a).lerp(p, b)
    camLook.copy(jumpCam.l).lerp(ballW, a).lerp(l, b)
    if (k >= 1) {
      audio.land(5)
      burst(jumpB, 16, 2.4, 2.4, ['#8cc63f', '#fff3da'])
      tee()
    }
  } else {
    if (sunkFor >= 0 && (sunkFor += dt) > 1.7) {
      sunkFor = -Infinity
      finish()
    }
    if (lostFor >= 0 && (lostFor += dt) > 1.15) {
      lostFor = -1
      ball.place(...lie)
      ball.hits.length = 0
      yaw = face()
      turn = 0
    }
    follow(dt)
  }
  if (mode !== 'jump') {
    jumpCam.p.copy(camPos)
    jumpCam.l.copy(camLook)
  }

  world.ball.position.copy(ballW)
  world.ball.visible = ball.phase !== 'lost' && ball.phase !== 'door' && !(ball.phase === 'cannon' && ball.z > 0.55)
  shared.uBall.value.copy(ballW)
  shared.uSee.value += ((mode === 'play' ? 1 : 0) - shared.uSee.value) * Math.min(1, dt * 4)
  for (const i of world.islands) {
    if (!i) continue
    const near = i === isl() && ball && Math.hypot(ball.x - i.course.d.cup[0], ball.y - i.course.d.cup[1]) < 1.6 && mode === 'play' && ball.phase !== 'air'
    i.flag.children[0].position.y += ((near ? 1.1 : 0) - i.flag.children[0].position.y) * Math.min(1, dt * 6)
    i.flag.children[1].position.y = 2.17 + i.flag.children[0].position.y
    if (i.barrel) {
      const loaded = i === isl() && ball.phase === 'cannon', q = i.barrel
      const target = loaded ? -0.42 : 0.2
      q.rotation.x += (target - q.rotation.x) * Math.min(1, dt * 4)
      const k = loaded ? Math.sin(clock * 60) * 0.012 : 0
      q.scale.set(1 + k, 1 - k, 1 + k)
    }
  }
  camera.position.copy(camPos)
  camera.lookAt(camLook)
  camera.updateMatrixWorld()
  if (mode === 'play') drawAim()
  else {
    halo.visible = band.visible = false
    dots.count = 0
    $('power').classList.remove('on')
  }
  world.update(simT, dt, camera, camLook)
  stepFx(dt)
  renderer.render(world.scene, camera)
  if (mode === 'end' && cardAt && modeT > cardAt) {
    // Phones only open the share sheet straight from a tap, so the picture is drawn ahead of time.
    cardAt = 0
    void scorecard(photo, player, scores)
      .then((f) => (card = f), console.error)
      .finally(() => {
        const b = $<HTMLButtonElement>('share')
        b.disabled = false
        b.textContent = 'Share scorecard'
      })
  }
}
const jumpCam = { p: new THREE.Vector3(), l: new THREE.Vector3() }

/* ---------------------------------------------------------------- boot */
let loaded = false
let wanted = false
let got = 0
const PARTS = 5
function progress() {
  if (!wanted || loaded) return
  const b = $<HTMLButtonElement>('play')
  b.disabled = true
  b.textContent = `Loading ${Math.min(99, Math.round((got / PARTS) * 100))}%`
}
THREE.DefaultLoadingManager.onProgress = () => {
  got++
  progress()
}

/** Loads an island. With `gently`, building it waits for a pause in play so it never stutters a shot. */
const building = new Map<number, Promise<unknown>>()
let hurry = false
function need(h: number, gently = false) {
  hurry ||= !gently
  if (world.islands[h - 1]) return Promise.resolve()
  let job = building.get(h)
  if (!job) {
    job = world
      .prefetch(h)
      .then(async () => {
        while (gently && !hurry && !(mode === 'play' && ball.phase === 'rest' && !drag && modeT > 2.5)) await new Promise((r) => setTimeout(r, 120))
        await world.loadIsland(h)
      })
      .finally(() => {
        building.delete(h)
        hurry = false
      })
    building.set(h, job)
  }
  return job
}

async function boot() {
  const best = bestRound()
  if (best) $('best').textContent = `Your best round: ${best} strokes`
  screen('start')
  if ((window as { early?: boolean }).early) $<HTMLFormElement>('join').requestSubmit()
  void world.prefetch(1)
  await world.loadKit()
  await world.loadIsland(1)
  setHole(1)
  orbit(1, -0.42, 2.7, 1.25, -0.78, -0.02)
  camera.position.copy(camPos)
  camera.lookAt(camLook)
  await renderer.compileAsync(world.scene, camera)
  if (import.meta.env.DEV) Object.assign(window, { golf: { world, camera, get ball() { return ball }, get mode() { return mode }, get simT() { return simT }, ballPx, aimFrom, Ball, setHole, putt, tee, screen, go, need } })
  last = performance.now()
  requestAnimationFrame(frame)
  requestAnimationFrame(() => requestAnimationFrame(() => document.body.classList.add('ready')))
  loaded = true
  const b = $<HTMLButtonElement>('play')
  b.disabled = false
  b.textContent = 'Play'
  if (wanted) void begin()
  world.loadExtras().catch(() => {})
}
boot().catch((e) => {
  console.error(e)
  $('play').textContent = 'Reload to retry'
  $<HTMLButtonElement>('play').disabled = false
  $('join').onsubmit = (ev) => {
    ev.preventDefault()
    location.reload()
  }
})
