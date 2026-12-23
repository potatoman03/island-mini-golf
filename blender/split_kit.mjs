// Splits the kit so the first island only downloads what it shows; the rest arrives while hole 1 is played.
import { NodeIO } from '@gltf-transform/core'
import { prune } from '@gltf-transform/functions'

const FIRST = /^(tree|pine|bush|grass|reed|daisy|tulip|poppy|lantern|rocks|lily|shrooms|sails|bumper|flagpole|cup|ball$)/
const [, , src, first, rest] = process.argv
const io = new NodeIO()
for (const [out, keep] of [[first, true], [rest, false]]) {
  const doc = await io.read(src)
  for (const n of doc.getRoot().listNodes()) if (FIRST.test(n.getName()) !== keep) n.dispose()
  await doc.transform(prune({ keepAttributes: true }))
  await io.write(out, doc)
}
