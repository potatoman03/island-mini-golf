/** Draws the biplane and mine cart, brings them home after a delivery, and films the trip. */
import * as THREE from 'three'
import type { Ball } from './physics'
import { rideLength, ridePose, type RideData } from './ride'

const smooth = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }
/** Course axes (z up) to three.js axes (y up). */
const axis = (v: number[], out: THREE.Vector3) => out.set(v[0], v[2], -v[1])

export class RideView {
  private car = new THREE.Group()
  private prop?: THREE.Object3D
  private chute?: THREE.Object3D
  /** Seconds along the path; zero is parked. */
  private t = 0
  private spin = 0
  private hold = 0
  private open = 0
  private drop: [number, number] | null = null
  private f = new THREE.Vector3()
  private u = new THREE.Vector3()
  private s = new THREE.Vector3()
  private m = new THREE.Matrix4()
  private dir = new THREE.Vector3(0, 0, -1)

  /** When the vehicle is most upside down, or -1 if it never is. */
  private loop = -1

  constructor(private r: RideData, private group: THREE.Group) {
    const low = r.path.reduce((b, p, i) => (p[5] < r.path[b][5] ? i : b), 0)
    if (r.path[low][5] < 0) this.loop = low * r.dt
    for (const n of ['ride_body', 'ride_prop']) {
      const o = group.getObjectByName(n)
      if (!o) continue
      const g = new THREE.Group()
      g.add(o)
      this.car.add(g)
      if (n === 'ride_prop') {
        g.position.set(0, 0.64, -1.24)
        this.prop = g
      }
    }
    const c = group.getObjectByName('ride_chute')
    if (c) {
      this.chute = new THREE.Group()
      this.chute.add(c)
      this.chute.visible = false
      group.add(this.chute)
    }
    group.add(this.car)
    this.pose()
  }

  private pose() {
    const { p, up, f } = ridePose(this.r, this.t, this.drop)
    axis(p, this.car.position)
    axis(f, this.f)
    axis(up, this.u)
    this.s.crossVectors(this.f, this.u).normalize()
    this.u.crossVectors(this.s, this.f)
    this.car.quaternion.setFromRotationMatrix(this.m.makeBasis(this.s, this.u, this.f.clone().negate()))
  }

  get moving() {
    return this.t > 0 && this.t < rideLength(this.r)
  }
  get sound() {
    return this.r.kind
  }

  /** ball is null when the player is on another island. */
  update(ball: Ball | null, dt: number) {
    const r = this.r, end = rideLength(r)
    const riding = ball?.phase === 'ride'
    if (riding) {
      this.drop = ball.drop
      this.t = Math.max(0, ball.rideT)
      this.hold = 1.1
    } else if (this.t > 0) {
      // The plane flies its circuit home; the cart waits a moment and rolls back the way it came.
      if (r.kind === 'plane') this.t = this.t + dt >= end ? 0 : this.t + dt
      else if ((this.hold -= dt) < 0) this.t = Math.max(0, this.t - dt * 1.5)
      if (this.t === 0) this.drop = null
    }
    this.pose()
    const starting = riding && ball.rideT < 0
    if (starting) this.car.position.y += Math.sin(ball.shot + performance.now() * 0.05) * 0.012
    const tip = r.kind === 'cart' && !riding && this.t > r.release - 0.05 ? smooth(this.hold * 3.3 - 0.6) * smooth((1.1 - this.hold) * 5) : 0
    if (tip) this.car.rotateX(-0.75 * tip)
    if (this.prop) {
      this.spin += ((riding || this.t > 0 ? 34 : 0.7) - this.spin) * Math.min(1, dt * 2.5)
      this.prop.rotation.z += this.spin * dt
    }
    if (this.chute) {
      this.open += ((ball?.chute ? 1 : 0) - this.open) * Math.min(1, dt * (ball?.chute ? 5 : 9))
      this.chute.visible = this.open > 0.03
      if (ball && this.chute.visible) {
        this.chute.position.set(ball.x, ball.z, -ball.y)
        this.chute.scale.set(this.open, 0.4 + this.open * 0.6, this.open)
        this.chute.rotation.set(Math.sin(performance.now() * 0.0022) * 0.1, 0, Math.cos(performance.now() * 0.0018) * 0.1)
      }
    }
  }

  /** Chase camera in world space. Returns false when the normal camera should be used. */
  film(ball: Ball, pos: THREE.Vector3, look: THREE.Vector3, tall: boolean, dt: number) {
    if (ball.phase === 'ride') {
      const t = ball.rideT
      ;(t < 0.05 ? axis(ridePose(this.r, 0.1, null).f, this.f) : axis(ridePose(this.r, t, ball.drop).f, this.f)).setY(0)
      // Ignore the heading while the loop turns it upside down.
      if (this.f.length() > 0.35 && ridePose(this.r, t, null).up[2] > 0.5) this.dir.lerp(this.f.normalize(), 1 - Math.exp(-dt * (t < 0 ? 9 : 2.4))).normalize()
      const cart = this.r.kind === 'cart', go = smooth(t / 1.6)
      // Swing round to the near side for the loop.
      const w = this.loop < 0 ? 0 : smooth((2.5 - Math.abs(t - this.loop - 0.1)) / 1.5)
      const back = ((cart ? 5.6 : 5.4) + go * 1.9 + (tall ? 1.8 : 0)) * (1 - w * 0.7), side = cart ? 1.6 * go + w * (tall ? 9.5 : 7.6) : 0
      look.set(ball.x, ball.z, -ball.y).add(this.group.position)
      pos.copy(look).addScaledVector(this.dir, -back)
      pos.x += this.dir.z * -side
      pos.z += this.dir.x * side
      pos.y += (3 + go * 0.3) * (1 - w * 0.6)
      look.addScaledVector(this.dir, 1.4 * (1 - w))
      if (!cart && t > this.r.release - 1.6) {
        // Look down at the green just before the drop.
        const k = smooth((t - this.r.release + 1.6) / 1.4)
        pos.y += k * 1.6
        look.y -= k * 2.6
      }
      return true
    }
    if (ball.chute) {
      const [cx, cy, cz] = ball.c.d.cup
      const high = Math.max(0, ball.z - cz)
      look.set((ball.x * 2 + cx) / 3, cz + high * 0.62, -(ball.y * 2 + cy) / 3).add(this.group.position)
      this.f.set(cx - ball.x, 0, -(cy - ball.y))
      if (this.f.length() > 0.8) this.dir.lerp(this.f.normalize(), 1 - Math.exp(-dt * 1.4)).normalize()
      pos.copy(look).addScaledVector(this.dir, -(tall ? 9.5 : 8) - high * 0.85)
      pos.y = this.group.position.y + cz + 4.4 + high * 0.75
      return true
    }
    return false
  }
}
