import type { IncomingMessage, ServerResponse } from 'node:http'
import { loadEnv, type Connect, type Plugin, type ResolvedConfig } from 'vite'
import { GET, POST } from '../api/leaderboard.js'
import { BODY_MAX } from './handler.js'

/** Runs the Vercel Function inside `npm run dev` and `npm run preview`. */
export function devApi(): Plugin {
  const use = (server: { middlewares: Connect.Server; config: ResolvedConfig }) => {
    // Vite does not put .env files in process.env, where the store looks for its credentials.
    Object.assign(process.env, loadEnv(server.config.mode, server.config.root, ['BLOB_', 'VERCEL_OIDC_TOKEN']))
    server.middlewares.use('/api/leaderboard', (req, res, next) => void answer(req, res).catch(next))
  }
  return { name: 'dev-api', configureServer: use, configurePreviewServer: use }
}

async function answer(req: IncomingMessage & { originalUrl?: string }, res: ServerResponse) {
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req) {
    // Past the limit the rest is read and dropped; what was kept is enough for the handler to refuse it.
    if (size <= BODY_MAX) chunks.push(c as Buffer)
    size += (c as Buffer).length
  }
  const request = new Request(`http://${req.headers.host}${req.originalUrl ?? req.url}`, {
    method: req.method,
    headers: Object.entries(req.headers).flatMap(([k, v]): [string, string][] => (v === undefined ? [] : [[k, String(v)]])),
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  })
  const out = req.method === 'GET' ? await GET(request) : req.method === 'POST' ? await POST(request) : new Response(null, { status: 405 })
  res.writeHead(out.status, Object.fromEntries(out.headers))
  res.end(Buffer.from(await out.arrayBuffer()))
}
