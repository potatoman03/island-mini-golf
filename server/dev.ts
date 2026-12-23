import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect, Plugin } from 'vite'
import { GET, POST } from '../api/leaderboard.js'

/** Runs the Vercel Function inside `npm run dev` and `npm run preview`. */
export function devApi(): Plugin {
  const use = (server: { middlewares: Connect.Server }) => {
    server.middlewares.use('/api/leaderboard', (req, res) => void answer(req, res))
  }
  return { name: 'dev-api', configureServer: use, configurePreviewServer: use }
}

async function answer(req: IncomingMessage & { originalUrl?: string }, res: ServerResponse) {
  const chunks: Buffer[] = []
  for await (const c of req) chunks.push(c as Buffer)
  const request = new Request(`http://${req.headers.host}${req.originalUrl ?? req.url}`, {
    method: req.method,
    headers: Object.entries(req.headers).flatMap(([k, v]): [string, string][] => (v === undefined ? [] : [[k, String(v)]])),
    body: chunks.length ? Buffer.concat(chunks) : undefined,
  })
  const out = req.method === 'GET' ? await GET(request) : req.method === 'POST' ? await POST(request) : new Response(null, { status: 405 })
  res.writeHead(out.status, Object.fromEntries(out.headers))
  res.end(Buffer.from(await out.arrayBuffer()))
}
