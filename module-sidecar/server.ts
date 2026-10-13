/**
 * mdeditor module sidecar — serves npm packages to the React preview.
 *
 * The frontend reaches it through the `/api/modules` proxy (Vite dev proxy +
 * nginx prod). Routes (after the proxy strips the prefix):
 *   GET /health                               → { ok: true }
 *   GET /<specifier>?external=react,react-dom → CommonJS bundle (text/javascript)
 *
 * CORS is open because the isolated preview is a sandboxed iframe with an
 * opaque origin; bundles are public npm code, so nothing is exposed.
 */

import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { ModuleError, createModuleService } from './modules.ts'

const PORT = Number.parseInt(process.env.MDE_MODULE_SIDECAR_INTERNAL_PORT ?? '15290', 10)
const HOST = process.env.MDE_MODULE_SIDECAR_HOST ?? '0.0.0.0'
const CACHE_DIR =
  process.env.MDE_MODULE_CACHE_DIR ?? fileURLToPath(new URL('./cache', import.meta.url))

const service = createModuleService({ cacheDir: CACHE_DIR })

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  const send = (status: number, type: string, body: string, extra: Record<string, string> = {}) => {
    res.writeHead(status, {
      'Content-Type': type,
      'Access-Control-Allow-Origin': '*',
      ...extra,
    })
    res.end(body)
  }

  if (req.method !== 'GET') return send(405, 'text/plain', 'Method not allowed')
  if (url.pathname === '/health') return send(200, 'application/json', '{"ok":true}')

  const external = (url.searchParams.get('external') ?? '').split(',').filter(Boolean)
  try {
    // Inside the try: a malformed escape such as `/%` throws URIError, which
    // would otherwise reject the async listener and take the process down.
    const specifier = decodeURIComponent(url.pathname.slice(1))
    const code = await service.getBundle(specifier, external)
    send(200, 'text/javascript; charset=utf-8', code, { 'Cache-Control': 'public, max-age=3600' })
  } catch (err) {
    const status = err instanceof ModuleError ? err.status : err instanceof URIError ? 400 : 500
    send(status, 'text/plain; charset=utf-8', (err as Error).message)
  }
})

server.listen(PORT, HOST, () => {
  console.log(`[module-sidecar] listening on http://${HOST}:${PORT} (cache: ${CACHE_DIR})`)
})

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => server.close(() => process.exit(0)))
}
