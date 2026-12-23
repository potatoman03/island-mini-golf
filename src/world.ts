import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GadgetView } from './gadgets-view'
import { HOLES } from './holes'
import { Course, moverPose, type CourseData } from './physics'
import { RideView } from './rideview'
import { fallsMaterial, patch, shared, skyMaterial, SUN, SUN_DIR, waterMaterial } from './shaders'

export const OFFSETS = HOLES.map((h) => new THREE.Vector3(...h.at))
/** Course space (z up) to three.js space (y up). */
export const v3 = (x: number, y: number, z: number, out = new THREE.Vector3()) => out.set(x, z, -y)

const PARTS: Record<string, string[]> = {
  treeA: ['treeA_trunk', 'treeA_leaf'],
  treeB: ['treeB_trunk', 'treeB_leaf'],
  treeC: ['treeC_trunk', 'treeC_leaf'],
  pine: ['pine_trunk', 'pine_solid'],
  bush: ['bush_leaf'],
}
const NO_SHADOW = new Set(['reed', 'daisy', 'tulip', 'poppy', 'lily', 'grass'])

const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const tex = new THREE.TextureLoader()
// Hashed file names, so browsers can keep every asset for good.
const files = import.meta.glob('./assets/*', { query: '?url', import: 'default', eager: true }) as Record<string, string>
const url = (f: string) => files[`./assets/${f}`]

async function texture(f: string, srgb = true) {
  const t = await tex.loadAsync(url(f))
  t.flipY = false
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  return t
}

const plain = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {})
const seeThrough = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), { see: true })
const swayMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { wind: 'leaf' })
const rockMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), {})
const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.42 })
leafMat.color.setScalar(1.7)
patch(leafMat, { wind: 'leaf', see: true })
const pineMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { see: true })
pineMat.side = THREE.DoubleSide
const grassMat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { wind: 'grass' })
{
  const prev = grassMat.onBeforeCompile
  grassMat.onBeforeCompile = (s, r) => {
    prev(s, r)
    // The vertex colour is a root-to-tip gradient; turn it into light, and shade blades like the ground they grow from.
    s.vertexShader = s.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>\n vColor.rgb = instanceColor.rgb * mix(.72, 1.5, color.r);`)
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', `vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;`)
  }
}

export interface Island {
  ground: THREE.MeshLambertMaterial
  course: Course
  group: THREE.Group
  movers: THREE.Object3D[]
  bumpers: { mesh: THREE.Object3D; pop: number }[]
  barrel?: THREE.Object3D
  flag: THREE.Group
  ride?: RideView
  gadgets?: GadgetView
}

export class World {
  scene = new THREE.Scene()
  sun = new THREE.DirectionalLight(SUN, 4.5)
  islands: Island[] = []
  kit = new Map<string, THREE.Mesh>()
  ball!: THREE.Mesh
  private sky: THREE.Mesh
  private clouds: { s: THREE.Sprite; v: number }[] = []
  private balloon?: THREE.Object3D
  private birds: THREE.Group[] = []
  private motes!: THREE.Points
  private glow: THREE.Texture

  constructor(private renderer: THREE.WebGLRenderer, public lite: boolean) {
    const s = this.scene
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 24), skyMaterial())
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false
    s.add(this.sky)
    s.add(new THREE.HemisphereLight(new THREE.Color(0.66, 0.74, 1.0), new THREE.Color(0.62, 0.5, 0.3), 2.5))
    s.add(this.sun, this.sun.target)
    this.sun.castShadow = true
    const c = this.sun.shadow
    c.mapSize.setScalar(lite ? 3072 : 4096)
    c.bias = -0.0004
    c.normalBias = 0.035
    c.radius = 2.5
    c.camera.near = 1
    c.camera.far = 130
    this.glow = this.radial()
  }

  private radial() {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const g = c.getContext('2d')!
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.25, 'rgba(255,255,255,.45)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, 64, 64)
    return new THREE.CanvasTexture(c)
  }

  /** Starts every download for an island at once; safe to call early and repeatedly. */
  private fetches = new Map<string, Promise<unknown>>()
  private once<T>(key: string, get: () => Promise<T>) {
    let job = this.fetches.get(key) as Promise<T> | undefined
    if (!job) {
      job = get().catch((e) => {
        this.fetches.delete(key)
        throw e
      })
      this.fetches.set(key, job)
    }
    return job
  }
  prefetch(h: number) {
    return this.once(`island${h}`, () =>
      Promise.all([
        fetch(url(`course${h}.json`)).then((r) => r.json()) as Promise<CourseData>,
        fetch(url(`height${h}.bin`)).then((r) => r.arrayBuffer()),
        gltf.loadAsync(url(`island${h}.glb`)),
        texture(`albedo${h}.webp`),
        texture(`light${h}.webp`),
      ]),
    )
  }
  prefetchKit() {
    return this.once('kit', () => Promise.all([gltf.loadAsync(url('kit.glb')), texture('leaf.webp')]))
  }

  private addParts(scene: THREE.Object3D) {
    scene.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        // Meshopt quantisation leaves a decode transform on the node; bake it in so instances can share geometry.
        o.updateWorldMatrix(true, false)
        const g = o.geometry.clone() as THREE.BufferGeometry
        const p = g.getAttribute('position'), q = new Float32Array(p.count * 3), v = new THREE.Vector3()
        for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).toArray(q, i * 3)
        g.setAttribute('position', new THREE.BufferAttribute(q, 3))
        g.computeBoundingSphere()
        const m = new THREE.Mesh(g, plain)
        m.name = o.name
        this.kit.set(o.name, m)
      }
    })
  }

  /** Obstacle parts the first island does not use, plus the drifting sky. */
  loadExtras() {
    return this.once('extras', async () => {
      const [k, ...cl] = await Promise.all([gltf.loadAsync(url('extras.glb')), ...[0, 1, 2].map((i) => tex.loadAsync(url(`cloud${i}.webp`)))])
      this.addParts(k.scene)
      this.makeSky(cl)
    })
  }

  async loadKit() {
    const [k, leaf] = await this.prefetchKit()
    leafMat.map = leaf
    this.addParts(k.scene)
    const env = new THREE.PMREMGenerator(this.renderer)
    const es = new THREE.Scene()
    es.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), skyMaterial()))
    const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.2, envMap: env.fromScene(es).texture, envMapIntensity: 0.55 })
    this.ball = new THREE.Mesh(this.kit.get('ball')!.geometry, mat)
    this.ball.castShadow = true
    this.scene.add(this.ball)

    this.makeBirds()
    this.makeMotes()
  }

  private makeSky(cl: THREE.Texture[]) {
    for (const t of cl) t.colorSpace = THREE.SRGBColorSpace
    const rnd = mulberry(7)
    const n = this.lite ? 34 : 60
    for (let i = 0; i < n; i++) {
      const low = i % 5 !== 0
      const m = new THREE.SpriteMaterial({ map: cl[i % 3], depthWrite: false, transparent: true, opacity: low ? 0.92 : 0.8 })
      if (i % 2) m.map = cl[(i + 1) % 3]
      const s = new THREE.Sprite(m)
      const a = rnd() * Math.PI * 2, r = low ? 26 + rnd() * 170 : 130 + rnd() * 130
      s.position.set(80 + Math.cos(a) * r * 1.45, low ? -26 - rnd() * 24 : 24 + rnd() * 50, -5 + Math.sin(a) * r)
      const k = (low ? 38 : 50) * (0.7 + rnd() * 0.9)
      s.scale.set(k, k / 2, 1)
      s.renderOrder = -5
      this.scene.add(s)
      this.clouds.push({ s, v: 0.15 + rnd() * 0.35 })
    }
    this.balloon = new THREE.Mesh(this.kit.get('balloon')!.geometry, plain)
    this.balloon.scale.setScalar(2.2)
    this.scene.add(this.balloon)
  }

  private makeBirds() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.12, 0, 0, -0.14, 0.62, 0.02, -0.06], 3))
    g.computeVertexNormals()
    const m = new THREE.MeshBasicMaterial({ color: '#fff4e2', side: THREE.DoubleSide })
    for (let i = 0; i < 7; i++) {
      const b = new THREE.Group(), l = new THREE.Mesh(g, m), r = new THREE.Mesh(g, m)
      l.scale.x = -1
      b.add(l, r)
      b.scale.setScalar(0.9)
      this.scene.add(b)
      this.birds.push(b)
    }
  }

  private makeMotes() {
    const n = this.lite ? 90 : 220, p = new Float32Array(n * 3), rnd = mulberry(3)
    for (let i = 0; i < n; i++) p.set([rnd() * 30 - 15, rnd() * 5, rnd() * 30 - 15], i * 3)
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    this.motes = new THREE.Points(g, new THREE.PointsMaterial({ map: this.glow, color: '#ffdf9a', size: 0.11, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.8 }))
    this.motes.frustumCulled = false
    this.scene.add(this.motes)
  }

  part(name: string, mat: THREE.Material = seeThrough) {
    const m = new THREE.Mesh(this.kit.get(name)!.geometry, mat)
    m.castShadow = m.receiveShadow = true
    return m
  }

  async loadIsland(h: number) {
    const [data, heights, g, albedo, light] = await this.prefetch(h)
    this.fetches.delete(`island${h}`)
    if (h > 1) await this.loadExtras()
    const course = new Course(data, heights)
    const group = new THREE.Group()
    group.position.copy(OFFSETS[h - 1])
    const aniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    albedo.anisotropy = aniso
    light.channel = 0
    const groundMat = patch(new THREE.MeshLambertMaterial({ map: albedo, lightMap: light, lightMapIntensity: Math.PI * 2 * 0.95 }), { baked: true })
    const water = waterMaterial(), falls = fallsMaterial()
    g.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return
      const n = o.name
      o.receiveShadow = true
      if (n === 'ground') {
        o.material = groundMat
        o.castShadow = true
      } else if (n === 'water') {
        o.material = water
      } else if (n.startsWith('falls')) {
        o.material = falls
        o.renderOrder = 3
      } else {
        o.material = n.startsWith('prop_') ? seeThrough : n === 'cliff' ? rockMat : plain
        o.castShadow = n !== 'cliff'
      }
    })
    group.add(g.scene)
    const ride = data.ride ? new RideView(data.ride, group) : undefined
    this.plant(group, data)
    this.grow(group, course, albedo)

    const at = (o: THREE.Object3D, x: number, y: number, z: number) => {
      v3(x, y, z, o.position)
      group.add(o)
      return o
    }
    const flag = new THREE.Group()
    flag.add(this.part('flagpole', plain))
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.55, 14, 1), this.clothMaterial())
    cloth.position.set(0.5, 2.17, 0)
    cloth.castShadow = true
    flag.add(cloth)
    at(flag, ...data.cup)
    const cup = this.part('cup', new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }))
    cup.castShadow = false
    at(cup, ...data.cup)
    const bumpers = data.bumpers.map(([x, y, r]) => {
      const mesh = this.part('bumper', plain)
      mesh.userData.s = r / 0.42
      mesh.scale.setScalar(r / 0.42)
      at(mesh, x, y, course.laneZ(x, y))
      return { mesh, pop: 0 }
    })
    const names = { rotor: 'sails', pendulum: 'log', spinner: 'spinner', snail: 'snail' }
    const movers = data.movers.map((m) => at(this.part(names[m.kind], m.kind === 'rotor' ? seeThrough : plain), m.x, m.y, m.z))
    let barrel: THREE.Object3D | undefined
    if (data.cannon) {
      const k = data.cannon
      at(this.part('cannon', plain), k.x, k.y, k.z)
      barrel = at(this.part('cannon_barrel', plain), k.x, k.y, k.z + 0.7)
      barrel.rotation.x = 0.2
    }
    const lights = data.instances.filter((i) => i.k === 'lantern').flatMap((i) => [i.p[0], i.p[2] + 0.98, -i.p[1]])
    for (const [n, x, y] of data.props) if (n === 'lighthouse') lights.push(x, course.terrainZ(x, y) + 6.75, -y)
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3))
    group.add(new THREE.Points(lg, new THREE.PointsMaterial({ map: this.glow, color: '#ffb54d', size: 1.5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 })))
    this.mist(group, data)

    this.scene.add(group)
    const isl: Island = { ground: groundMat as THREE.MeshLambertMaterial, course, group, movers, bumpers, barrel, flag, ride }
    if (data.gadgets) isl.gadgets = new GadgetView(group, course, g.scene, bumpers, movers, this.glow, plain, seeThrough)
    this.islands[h - 1] = isl
    return isl
  }

  /** Swaps in the sharp ground texture for the hole being played, and only that one, to keep memory low. */
  private sharp = 0
  private soften?: () => void
  async sharpen(h: number) {
    if (this.sharp === h || !this.islands[h - 1]) return
    this.sharp = h
    this.soften?.()
    this.soften = undefined
    const isl = this.islands[h - 1], t = await texture(`albedo${h}_${this.lite ? 'md' : 'hd'}.webp`)
    if (this.sharp !== h || this.islands[h - 1] !== isl) return t.dispose()
    t.anisotropy = isl.ground.map!.anisotropy
    this.renderer.initTexture(t)
    const base = isl.ground.map!
    base.dispose()
    isl.ground.map = t
    // three.js uploads the lighter texture again the next time it is drawn.
    this.soften = () => {
      t.dispose()
      isl.ground.map = base
    }
  }

  /** Frees an island the player has left behind. Kit geometry is shared, so it stays. */
  drop(h: number) {
    const isl = this.islands[h - 1]
    if (!isl) return
    const shared = new Set([...this.kit.values()].map((m) => m.geometry))
    isl.group.traverse((o) => {
      if (o instanceof THREE.InstancedMesh) o.dispose()
      if (o instanceof THREE.Mesh || o instanceof THREE.Points) {
        if (!shared.has(o.geometry)) o.geometry.dispose()
        const m = o.material as THREE.MeshLambertMaterial
        if (m.lightMap) {
          m.map?.dispose()
          m.lightMap.dispose()
          m.dispose()
        }
      }
    })
    isl.gadgets?.dispose()
    this.scene.remove(isl.group)
    delete this.islands[h - 1]
  }

  private clothMaterial() {
    const m = new THREE.MeshLambertMaterial({ color: '#d8432f', side: THREE.DoubleSide })
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = shared.uTime
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float fx = position.x + .475; transformed.z += sin(fx*6. - uTime*5.)*.09*fx*1.6; transformed.y *= 1. - fx*.62; transformed.y -= fx*.06;`)
    }
    return m
  }

  private mist(group: THREE.Group, d: CourseData) {
    for (const f of d.falls)
      for (let i = 0; i < 5; i++) {
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glow, color: '#fff3e2', transparent: true, opacity: 0.34, depthWrite: false }))
        const t = 0.55 + i * 0.12, o = 0.4 * Math.sqrt(f.drop * t)
        v3(f.x + f.dx * o + (i % 2 ? 1 : -1) * 0.7, f.y + f.dy * o, f.z - f.drop * t, s.position)
        s.scale.setScalar(4 + i * 1.6)
        s.renderOrder = 4
        group.add(s)
      }
  }

  private plant(group: THREE.Group, d: CourseData) {
    const by = new Map<string, typeof d.instances>()
    for (const i of d.instances) by.set(i.k, [...(by.get(i.k) ?? []), i])
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), p = new THREE.Vector3(), s = new THREE.Vector3()
    for (const [kind, list] of by)
      for (const part of PARTS[kind] ?? [kind]) {
        const leafy = part.endsWith('_leaf'), tinted = leafy || !PARTS[kind] || part === 'pine_solid'
        const mat = leafy ? leafMat : part === 'pine_solid' ? pineMat : NO_SHADOW.has(kind) ? swayMat : PARTS[kind] ? seeThrough : plain
        const im = new THREE.InstancedMesh(this.kit.get(part)!.geometry, mat, list.length)
        list.forEach((i, k) => {
          im.setMatrixAt(k, m.compose(v3(...i.p, p), q.setFromAxisAngle(up, i.r), s.setScalar(i.s)))
          im.setColorAt(k, new THREE.Color(tinted && i.c ? i.c : '#ffffff'))
        })
        im.castShadow = !NO_SHADOW.has(kind)
        im.receiveShadow = true
        im.computeBoundingSphere()
        group.add(im)
      }
  }

  /** Grass tufts, tinted from the painted ground they stand on. */
  private grow(group: THREE.Group, c: Course, albedo: THREE.Texture) {
    const { d } = c, rnd = mulberry(d.hole), N = 256
    const cv = document.createElement('canvas')
    cv.width = cv.height = N
    const g = cv.getContext('2d', { willReadFrequently: true })!
    g.drawImage(albedo.image as CanvasImageSource, 0, 0, N, N)
    const px = g.getImageData(0, 0, N, N).data
    const want = Math.round((this.lite ? 5 : 13) * d.radius * d.radius * Math.PI)
    const near = [0, 0, 0], spots: number[][] = []
    for (let t = 0; t < want; t++) {
      const x = d.origin[0] + rnd() * d.size, y = d.origin[1] + rnd() * d.size, z = c.terrainZ(x, y)
      if (z < c.waterZ(x, y) + 0.16 || z < -3 || c.onLane(x, y) || d.clearings?.some(([a, b, r]) => Math.hypot(x - a, y - b) < r)) continue
      c.nearestWall(x, y, near)
      if (near[0] < 0.42) continue
      if (Math.abs(c.terrainZ(x + 0.3, y) - z) + Math.abs(c.terrainZ(x, y + 0.3) - z) > 0.42) continue
      const i = (Math.min(N - 1, Math.floor((1 - (y - d.origin[1]) / d.size) * N)) * N + Math.min(N - 1, Math.floor(((x - d.origin[0]) / d.size) * N))) * 4
      if (px[i] > px[i + 1] * 1.02) continue
      spots.push([x, y, z, px[i], px[i + 1], px[i + 2]])
    }
    const mat = new THREE.InstancedMesh(this.kit.get('grass')!.geometry, grassMat, spots.length)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), s = new THREE.Vector3(), col = new THREE.Color()
    spots.forEach(([x, y, z, r, gg, b], i) => {
      const k = 0.55 + rnd() * 0.55
      mat.setMatrixAt(i, m.compose(v3(x, y, z, p), q.setFromAxisAngle(up, rnd() * 6.28), s.set(k * 1.15, k * 0.85, k * 1.15)))
      mat.setColorAt(i, col.setRGB(r / 255, gg / 255, b / 255, THREE.SRGBColorSpace))
    })
    mat.receiveShadow = true
    mat.computeBoundingSphere()
    group.add(mat)
  }

  /** Aim the sun's shadow camera at one island. */
  focus(h: number) {
    const isl = this.islands[h - 1]
    if (!isl) return
    const { center, outline } = isl.course.d
    const r = Math.max(...outline.map(([x, y]) => Math.hypot(x - center[0], y - center[1]))) + 1.5
    const c = v3(center[0], center[1], 0).add(isl.group.position)
    this.sun.target.position.copy(c)
    this.sun.position.copy(c).addScaledVector(SUN_DIR, 60)
    const s = this.sun.shadow.camera
    s.left = s.bottom = -r
    s.right = s.top = r
    s.updateProjectionMatrix()
  }

  update(t: number, dt: number, cam: THREE.Camera, look: THREE.Vector3) {
    shared.uTime.value = t
    this.sky.position.copy(cam.position)
    for (const isl of this.islands) {
      if (!isl) continue
      isl.course.d.movers.forEach((m, i) => {
        const p = moverPose(m, t), o = isl.movers[i]
        if (m.kind === 'rotor' || m.kind === 'pendulum') o.rotation.z = -p.a
        else if (m.kind === 'spinner') o.rotation.y = p.a
        else {
          v3(p.x, m.y, isl.course.laneZ(p.x, m.y), o.position)
          o.rotation.y += (p.a - o.rotation.y) * Math.min(1, dt * 5)
          const k = Math.sin(t * 5) * 0.04
          o.scale.set(1 + k, 1 - k, 1)
        }
      })
      isl.gadgets?.update(t)
      for (const b of isl.bumpers) {
        b.pop = Math.max(0, b.pop - dt * 2.4)
        const k = Math.sin(b.pop * 18) * b.pop * 0.35
        b.mesh.scale.set(1 + k, 1 - k, 1 + k).multiplyScalar(b.mesh.userData.s)
      }
    }
    for (const c of this.clouds) {
      c.s.position.x += c.v * dt
      if (c.s.position.x > 330) c.s.position.x = -210
    }
    const a = t * 0.025
    this.balloon?.position.set(62 + Math.cos(a) * 80, 13 + Math.sin(t * 0.3) * 1.2, -14 + Math.sin(a) * 54)
    this.birds.forEach((b, i) => {
      const q = t * 0.16 + i * 0.13, r = 24 + (i % 3) * 1.6
      b.position.set(look.x + Math.cos(q) * r, look.y + 11 + Math.sin(t * 0.5 + i) + (i % 2), look.z + Math.sin(q) * r)
      b.rotation.y = -q + Math.PI
      const f = Math.sin(t * 7 + i * 1.7) * 0.55 + 0.1
      b.children[0].rotation.z = -f
      b.children[1].rotation.z = f
    })
    this.motes.position.set(look.x, look.y - 0.5 + Math.sin(t * 0.4) * 0.3, look.z)
    this.motes.rotation.y = t * 0.03
  }
}

export function mulberry(a: number) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
