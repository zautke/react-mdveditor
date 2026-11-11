import { createHash } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'

export interface MdeFileData {
  /** Derived from the file path: every delivery of the same file is the same document. */
  id: string
  title: string
  content: string
  filePath: string
}

const pendingFiles: MdeFileData[] = []

/**
 * Heartbeat payload — the single source of truth for what a live MDE server
 * answers on its ping endpoints. Decoupled + reusable: any probe (the mde CLI
 * candidate-origin loop, a healthcheck, a load balancer) can rely on this exact
 * shape. `service: 'mde'` lets a prober distinguish MDE from an unrelated
 * server that happens to occupy the same port.
 */
export function mdeHeartbeat(): { ok: true; service: 'mde' } {
  return { ok: true, service: 'mde' }
}

/**
 * Stable document id for a file opened from the CLI. The server delivers each open twice
 * (a websocket event to connected pages and the pending queue for pages that load later), and
 * each tab used to mint its own random id, so one open produced several documents. The same
 * path now always maps to the same id, so the deliveries merge into one.
 */
export function externalDocumentId(filePath: string): string {
  return `doc-ext-${createHash('sha1').update(filePath).digest('hex').slice(0, 12)}`
}

/**
 * Parse the body of POST /api/mde-open: `{ files: [{ filePath, content }] }`.
 *
 * The CLI sends file CONTENT, never paths for the server to read: the server
 * may run in a container that cannot see the caller's disk. `filePath` is
 * metadata only (title, dedupe). Throws on invalid JSON.
 */
export function parseMdeOpenBody(body: string): { files: MdeFileData[]; errors: string[] } {
  const parsed: unknown = JSON.parse(body)
  const items: unknown[] =
    typeof parsed === 'object' && parsed !== null && Array.isArray((parsed as { files?: unknown }).files)
      ? (parsed as { files: unknown[] }).files
      : []

  const files: MdeFileData[] = []
  const errors: string[] = []
  for (const item of items) {
    const { filePath, content } = (typeof item === 'object' && item !== null ? item : {}) as {
      filePath?: unknown
      content?: unknown
    }
    if (typeof filePath !== 'string' || filePath === '' || typeof content !== 'string') {
      errors.push('Invalid file entry: expected { filePath: string, content: string }')
      continue
    }
    const base = filePath.split(/[\\/]/).pop() ?? filePath
    const dot = base.lastIndexOf('.')
    files.push({ id: externalDocumentId(filePath), title: dot > 0 ? base.slice(0, dot) : base, content, filePath })
  }
  return { files, errors }
}

/**
 * Read a request body as UTF-8 text. Bytes are collected first and decoded once:
 * decoding each chunk separately turns a multi-byte character that straddles a chunk
 * boundary into U+FFFD.
 */
export async function readRequestBody(req: AsyncIterable<Uint8Array | string>): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(Buffer.from(chunk))
  return Buffer.concat(chunks).toString('utf8')
}
export function mdeServerPlugin(): Plugin {
  return {
    name: 'mde-server',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const url = req.url ?? ''

        if (req.method === 'GET' && url === '/ping') {
          res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' })
          res.end('pong')
          return
        }

        // Heartbeat: the canonical endpoint the mde CLI probes across candidate
        // origins to find a live MDE before sending files.
        if (req.method === 'GET' && url === '/api/ping') {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify(mdeHeartbeat()))
          return
        }

        if (req.method === 'GET' && url === '/api/mde-status') {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ ok: true }))
          return
        }

        if (req.method === 'GET' && url === '/api/mde-pending') {
          const files = pendingFiles.splice(0)
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ files }))
          return
        }

        if (req.method === 'POST' && url === '/api/mde-open') {
          void readRequestBody(req).then(body => {
            let parsed: ReturnType<typeof parseMdeOpenBody>
            try {
              parsed = parseMdeOpenBody(body)
            } catch {
              res.writeHead(400, { 'Content-Type': 'application/json' })
              res.end(JSON.stringify({ error: 'Invalid JSON' }))
              return
            }

            const { files, errors } = parsed
            // A connected page takes the files over the websocket. Only when none is
            // connected are they queued for the next page load: delivering both ways
            // opened one file once per delivery.
            const clients = server.ws.clients.size
            if (files.length > 0) {
              if (clients > 0) {
                server.ws.send({ type: 'custom', event: 'mde:open-files', data: { files } })
              } else {
                pendingFiles.push(...files)
              }
            }

            res.writeHead(200, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ ok: true, opened: files.length, errors, clients }))
          }).catch(() => {
            res.writeHead(400, { 'Content-Type': 'application/json' })
            res.end(JSON.stringify({ error: 'Could not read request body' }))
          })
          return
        }

        next()
      })
    },
  }
}
