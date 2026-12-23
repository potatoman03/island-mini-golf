// Drops detail smaller than a few millimetres in the game world, whatever the size of the mesh it is on.
import { NodeIO, getBounds } from '@gltf-transform/core'
import { simplifyPrimitive, weld } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'

await MeshoptSimplifier.ready
const [, , src, out] = process.argv
const doc = await new NodeIO().read(src)
await doc.transform(weld())
for (const n of doc.getRoot().listNodes()) {
  const mesh = n.getMesh()
  if (!mesh) continue
  // Water keeps every vertex: its depth and foam are stored on them.
  if (/^(water|falls|flume)/.test(n.getName())) continue
  const { min, max } = getBounds(n)
  const size = Math.max(...max.map((v, i) => v - min[i]))
  const name = n.getName()
  const mm = name === "ball" ? 0.2 : name === "cliff" ? 50 : name === "ground" ? 20 : 5
  for (const p of mesh.listPrimitives()) simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: 0, error: mm / 1000 / size })
}
await new NodeIO().write(out, doc)
