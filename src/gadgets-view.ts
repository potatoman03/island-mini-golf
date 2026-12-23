/** What the timed machinery looks like. Everything is posed from the game clock, so it matches the physics exactly. */
import * as THREE from 'three'
import { flipperPose, gateLift, geyserPose, goldDoor, type Geyser } from './gadgets'
import { shared } from './shaders'
import type { Course } from './physics'

const NOISE = /* glsl */ `
float hash(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }`
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }'

const flumeMaterial = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime },
    vertexShader: VERT,
    fragmentShader: `${NOISE} uniform float uTime; varying vec2 vUv;
      void main(){
        float a = vnoise(vec2(vUv.x*9., vUv.y*1.3 - uTime*2.6)), b = vnoise(vec2(vUv.x*22.+3., vUv.y*2.6 - uTime*4.2));
        float f = a*.6 + b*.4, edge = min(vUv.x, 1.-vUv.x);
        vec3 c = mix(vec3(.16,.62,.66), vec3(1.,.985,.93), smoothstep(.42,.72, f + smoothstep(.2,.02,edge)*.3));
        gl_FragColor = vec4(c, smoothstep(0.,.09, edge + (a-.5)*.06) * .95);
        #include <colorspace_fragment>
      }`,
  })

const columnMaterial = (big: boolean) =>
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uTint: { value: new THREE.Color(big ? '#ffc4dc' : '#a4ece6') } },
    vertexShader: VERT,
    fragmentShader: `${NOISE} uniform float uTime; uniform vec3 uTint; varying vec2 vUv;
      void main(){
        float w = sin(vUv.x*6.2832)*2., q = cos(vUv.x*6.2832)*2.;
        float f = vnoise(vec2(w + q*1.7 + 9., vUv.y*7. - uTime*9.))*.6 + vnoise(vec2(w*3. - q*2. + 20., vUv.y*13. - uTime*15.))*.4;
        gl_FragColor = vec4(mix(uTint, vec3(1.), smoothstep(.3,.62,f)), smoothstep(1., .45, vUv.y + (f-.5)*.7) * .92);
        #include <colorspace_fragment>
      }`,
  })

/** Swirling light that fills a doorway: violet when plain, gold when it is the lucky one. */
const magicMaterial = () =>
  new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { uTime: shared.uTime, uGold: { value: 0 } },
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy - vec2(0., .95); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `${NOISE} uniform float uTime, uGold; varying vec2 vP;
      void main(){
        float r = length(vP), a = atan(vP.y, vP.x);
        float s = .5 + .5*sin(a*3. + r*9. - uTime*(2.2 + uGold*2.));
        s = s*.7 + .3*vnoise(vP*6. + uTime*.8);
        vec3 plain = mix(vec3(.16,.10,.42), vec3(.52,.44,.92), s), gold = mix(vec3(1.,.55,.08), vec3(1.,.93,.55), s);
        vec3 c = mix(plain, gold, uGold);
        c += (.10 + .5*uGold) * exp(-r*2.6);
        gl_FragColor = vec4(c, 1.);
        #include <colorspace_fragment>
      }`,
  })

function doorway(w: number, h: number) {
  const s = new THREE.Shape()
  s.moveTo(-w, 0)
  s.lineTo(w, 0)
  s.lineTo(w, h)
  s.absarc(0, h, w, 0, Math.PI, false)
  s.lineTo(-w, 0)
  return new THREE.ShapeGeometry(s, 20)
}

const DROPS = 22
const PUFFS = 5
const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3()
const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}

interface GeyserView { g: Geyser; z: number; column: THREE.Mesh; drops: THREE.InstancedMesh; ring: THREE.Mesh; ringMat: THREE.MeshBasicMaterial }
interface Steam { s: THREE.Sprite; x: number; y: number; z: number; i: number; g?: Geyser; size: number; rate: number }

export class GadgetView {
  combo = 0
  private points = 0
  private geysers: GeyserView[] = []
  private steam: Steam[] = []
  private flippers: THREE.Object3D[] = []
  private gate?: THREE.Object3D
  private doors: { mat: THREE.ShaderMaterial; halo: THREE.Sprite; pool: THREE.Mesh; k: number }[] = []
  private board?: { g: CanvasRenderingContext2D; t: THREE.CanvasTexture }

  private own: THREE.Material[] = []

  constructor(
    private group: THREE.Group,
    private c: Course,
    scene: THREE.Object3D,
    bumpers: { mesh: THREE.Object3D }[],
    movers: THREE.Object3D[],
    private glow: THREE.Texture,
    private plain: THREE.Material,
    private seeThrough: THREE.Material,
  ) {
    const d = c.d, k = d.gadgets!, parts = new Map<string, THREE.BufferGeometry>(), found: THREE.Mesh[] = []
    const flume = flumeMaterial()
    this.own.push(flume)
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      if (o.name.startsWith('part_')) found.push(o)
      if (o.name.startsWith('flume')) {
        o.material = flume
        o.castShadow = false
        o.renderOrder = 2
      }
    })
    scene.updateMatrixWorld(true)
    const inv = new THREE.Matrix4().copy(scene.matrixWorld).invert()
    for (const o of found) {
      // Meshopt keeps positions quantised with a decode transform on the node; bake it in.
      const g = o.geometry.clone() as THREE.BufferGeometry, p = g.getAttribute('position'), q = new Float32Array(p.count * 3)
      M.multiplyMatrices(inv, o.matrixWorld)
      for (let i = 0; i < p.count; i++) V.fromBufferAttribute(p, i).applyMatrix4(M).toArray(q, i * 3)
      g.setAttribute('position', new THREE.BufferAttribute(q, 3))
      g.computeBoundingSphere()
      parts.set(o.name.slice(5), g)
      o.removeFromParent()
    }
    const part = (n: string, mat = plain) => {
      const m = new THREE.Mesh(parts.get(n)!, mat)
      m.castShadow = m.receiveShadow = true
      return m
    }
    const bumper = parts.get('popper') ?? parts.get('puff')
    if (bumper) for (const b of bumpers) (b.mesh as THREE.Mesh).geometry = bumper

    // Machinery on a slope leans with it.
    const lean = (x: number, y: number) => Math.atan(c.laneZ(x, y + 0.5) - c.laneZ(x, y - 0.5))
    d.movers.forEach((m, i) => m.kind === 'spinner' && (movers[i].rotation.x = lean(m.x, m.y)))
    d.bumpers.forEach(([x, y], i) => (bumpers[i].mesh.rotation.x = lean(x, y)))

    for (const g of k.geysers ?? []) this.addGeyser(g)
    for (const f of k.flippers ?? []) {
      const tilt = new THREE.Group(), m = part('flipper')
      m.scale.x = f.length / 2.5
      tilt.rotation.x = lean(f.x, f.y)
      tilt.add(m)
      this.put(tilt, f.x, f.y, c.laneZ(f.x, f.y) + 0.02)
      this.flippers.push(m)
    }
    if (k.gate) this.gate = this.put(part('portcullis', seeThrough), k.gate.x, k.gate.y, c.laneZ(k.gate.x, k.gate.y))
    if (k.doors) {
      const { doors } = k, shape = doorway(0.72, 1.12)
      for (const x of doors.xs) {
        const mat = magicMaterial(), z = c.laneZ(x, doors.y - 0.3)
        this.put(new THREE.Mesh(shape, mat), x, doors.y + 0.3, z)
        const halo = this.sprite('#ffd257', 0)
        halo.scale.setScalar(3.4)
        this.put(halo, x, doors.y - 0.25, z + 1)
        const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 2.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glow, color: '#ffb52e', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }))
        this.put(pool, x, doors.y - 0.9, z + 0.03)
        this.doors.push({ mat, halo, pool, k: 0 })
      }
      const out = doorway(0.78, 1)
      for (const [e, gold] of [[doors.gold, 1], [doors.plain, 0]] as const) {
        const mat = magicMaterial()
        mat.uniforms.uGold.value = gold
        this.put(new THREE.Mesh(out, mat), e.x, e.y - 0.62, c.laneZ(e.x, e.y))
      }
    }
    for (const [n, x, y] of d.props) {
      const z = c.terrainZ(x, y)
      if (n === 'travertine') this.addSteam(x, y, z + 1.2, 1.5, 4)
      if (n === 'hottub') this.addSteam(x, y, z + 0.8, 1.2, 3)
      if (n === 'bathhouse') this.addSteam(x, y, z + 3.5, 0.9, 3)
      if (n === 'dragon') this.addSteam(x + 0.8, y - 2.27, z + 0.6, 0.6, 3)
      if (n === 'scoreboard') this.addBoard(x, y, z)
    }
  }

  private put<T extends THREE.Object3D>(o: T, x: number, y: number, z: number) {
    o.position.set(x, z, -y)
    this.group.add(o)
    if ((o instanceof THREE.Mesh || o instanceof THREE.Sprite) && o.material !== this.plain && o.material !== this.seeThrough) this.own.push(o.material)
    return o
  }

  /** Frees what only this island uses; the glow texture, plain and see-through materials are shared. */
  dispose() {
    this.board?.t.dispose()
    for (const m of this.own) m.dispose()
  }

  private sprite(color: string, opacity: number) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color, transparent: true, opacity, depthWrite: false, blending: color === '#ffffff' ? THREE.NormalBlending : THREE.AdditiveBlending }))
    s.renderOrder = 4
    return s
  }

  private addSteam(x: number, y: number, z: number, size: number, n: number, g?: Geyser) {
    for (let i = 0; i < n; i++) this.steam.push({ s: this.put(this.sprite('#ffffff', 0), x, y, z), x, y, z, i: i / n + rand(x + i), g, size, rate: 0.22 + rand(i + y) * 0.1 })
  }

  private addGeyser(g: Geyser) {
    const z = this.c.laneZ(g.x, g.y), tall = g.big ? 7 : 4.2, wide = g.big ? 0.42 : 0.36
    const geo = new THREE.CylinderGeometry(wide * 1.35, wide * 0.75, tall, 18, 12, true).translate(0, tall / 2, 0)
    const column = this.put(new THREE.Mesh(geo, columnMaterial(!!g.big)), g.x, g.y, z)
    column.renderOrder = 3
    const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.075, 1), new THREE.MeshBasicMaterial({ color: g.big ? '#ffe3ef' : '#e4fbf8' }), DROPS)
    drops.frustumCulled = false
    this.put(drops, g.x, g.y, z)
    const ringMat = new THREE.MeshBasicMaterial({ color: g.big ? '#ff8fbd' : '#fff8e4', transparent: true, opacity: 0, depthWrite: false })
    const ring = this.put(new THREE.Mesh(new THREE.RingGeometry(0.93, 1.02, 48).rotateX(-Math.PI / 2), ringMat), g.x, g.y, z + 0.16)
    this.geysers.push({ g, z, column, drops, ring, ringMat })
    this.addSteam(g.x, g.y, z + 0.2, g.big ? 1.1 : 0.9, PUFFS, g)
  }

  private addBoard(x: number, y: number, z: number) {
    const cv = document.createElement('canvas')
    cv.width = 384
    cv.height = 104
    const t = new THREE.CanvasTexture(cv)
    t.colorSpace = THREE.SRGBColorSpace
    this.board = { g: cv.getContext('2d')!, t }
    this.put(new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.76), new THREE.MeshBasicMaterial({ map: t })), x, y - 0.39, z + 2.31)
    this.drawBoard()
  }

  private drawBoard() {
    if (!this.board) return
    const { g, t } = this.board
    g.fillStyle = '#2a1a18'
    g.fillRect(0, 0, 384, 104)
    g.font = "76px 'Caprasimo', Georgia, serif"
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillStyle = '#ff9a3d'
    g.fillText(String(this.points), 192, 56)
    t.needsUpdate = true
  }

  reset() {
    this.points = this.combo = 0
    this.drawBoard()
  }

  /** Adds pinball points; false on holes without a scoreboard. */
  score(n: number) {
    if (!this.board) return false
    this.combo++
    this.points = Math.min(99999, this.points + n)
    this.drawBoard()
    return true
  }

  update(t: number) {
    const k = this.c.d.gadgets!
    for (const v of this.geysers) {
      const { g } = v, { u, on, soon } = geyserPose(g, t)
      // The column shoots up, holds, then falls back a moment after the vent stops throwing.
      const h = u < 0.14 ? u / 0.14 : u < g.on ? 1 : Math.max(0, 1 - (u - g.on) / 0.45)
      const wob = on ? Math.sin(t * 37) * 0.04 : 0
      v.column.visible = h > 0 || soon > 0.35
      v.column.scale.set(0.7 + h * 0.35 + wob, Math.max(h * (1 + wob), 0.05 * soon * (1 + Math.sin(t * 24) * 0.4), 0.001), 0.7 + h * 0.35 - wob)
      v.ringMat.opacity = soon * 0.95
      v.ring.visible = soon > 0
      v.ring.scale.setScalar(1.15 - soon * 0.75)
      v.drops.visible = u < g.on + 1.5
      if (!v.drops.visible) continue
      const top = g.big ? 9.5 : 7.2
      for (let i = 0; i < DROPS; i++) {
        const at = (rand(i) * g.on * 0.95), q = u - at, a = rand(i + 50) * 6.283, r = 0.5 + rand(i + 90) * 1.3
        const y = q > 0 ? top * (0.6 + rand(i + 30) * 0.4) * q - 4.9 * q * q : -1
        v.drops.setMatrixAt(i, M.compose(V.set(Math.cos(a) * r * q, y, Math.sin(a) * r * q), Q.identity(), S.setScalar(y > 0 ? 0.6 + rand(i + 9) * 0.8 : 0)))
      }
      v.drops.instanceMatrix.needsUpdate = true
    }
    for (const p of this.steam) {
      const a = (((t * p.rate + p.i) % 1) + 1) % 1, boost = p.g ? 0.5 + geyserPose(p.g, t).soon : 0.75
      p.s.position.set(p.x + Math.sin(a * 5 + p.i * 9) * 0.16 * p.size + a * 0.35, p.z + a * 1.7 * p.size, -p.y)
      p.s.scale.setScalar(p.size * (0.5 + a * 1.2))
      ;(p.s.material as THREE.SpriteMaterial).opacity = Math.sin(Math.PI * a) * 0.42 * boost
    }
    k.flippers?.forEach((f, i) => {
      const { a } = flipperPose(f, t)
      this.flippers[i].rotation.y = Math.atan2(Math.sin(a), f.side * Math.cos(a))
    })
    if (this.gate) this.gate.position.y = this.c.laneZ(k.gate!.x, k.gate!.y) + 0.02 + gateLift(k.gate!, t)
    if (k.doors) {
      const lit = goldDoor(k.doors, t)
      this.doors.forEach((o, i) => {
        o.k += ((i === lit ? 1 : 0) - o.k) * 0.25
        o.mat.uniforms.uGold.value = o.k
        ;(o.halo.material as THREE.SpriteMaterial).opacity = o.k * (0.5 + Math.sin(t * 6) * 0.08)
        ;(o.pool.material as THREE.MeshBasicMaterial).opacity = o.k * 0.55
      })
    }
  }
}
