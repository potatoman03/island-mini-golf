import { dangerouslyDeleteByTag } from '@vercel/functions'
import { leaderboard, TAG } from '../server/handler.js'
import { getStore } from '../server/store.js'
import { HOLES } from '../src/holes.js'

export const { GET, POST } = leaderboard({
  holes: HOLES.length,
  store: getStore,
  purge: async () => {
    if (process.env.VERCEL) await dangerouslyDeleteByTag(TAG)
  },
})
