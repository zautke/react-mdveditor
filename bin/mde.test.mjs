import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import http from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { pathToFileURL } from 'node:url'

const MDE = new URL('./mde.mjs', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const DEV_ORIGIN = 'https://dev.example.test:5250'

// Records every spawn/spawnSync instead of running it, so a test can never start a
// real server or open a real browser. The record goes to stderr as "SPAWN <json>".
const STUB = `
import cp from 'node:child_process'
import { syncBuiltinESMExports } from 'node:module'
const note = (kind, cmd, args) => process.stderr.write('SPAWN ' + JSON.stringify({ kind, cmd, args }) + '\\n')
const spawnSync = cp.spawnSync
cp.spawnSync = (cmd, args, ...rest) => {
  if (['cmd', 'open', 'osascript', 'xdg-open'].includes(cmd)) { note('sync', cmd, args); return { status: 0 } }
  return spawnSync(cmd, args, ...rest)
}
cp.spawn = (cmd, args) => { note('spawn', cmd, args); return { unref() {}, once() {}, on() {} } }
syncBuiltinESMExports()
`

/** A stand-in MDE server. `kind: 'dev'` is the vite middleware; `'prod'` is nginx with SPA fallback. */
async function startServer(kind, clients = 0) {
  const posts = []
  const server = http.createServer((req, res) => {
    let body = ''
    req.on('data', c => { body += c })
    req.on('end', () => {
      if (kind === 'dev' && req.method === 'GET' && req.url === '/api/ping') {
        res.setHeader('Content-Type', 'application/json')
        return res.end(JSON.stringify({ ok: true, service: 'mde' }))
      }
      if (kind === 'dev' && req.method === 'POST' && req.url === '/api/mde-open') {
        const parsed = JSON.parse(body)
        posts.push(parsed)
        res.setHeader('Content-Type', 'application/json')
        return res.end(JSON.stringify({ ok: true, opened: parsed.files.length, errors: [], clients }))
      }
      if (kind === 'prod' && req.url === '/ping') return res.end('pong')
      // nginx `try_files ... /index.html`: every other route is the SPA shell, status 200.
      res.setHeader('Content-Type', 'text/html')
      res.end('<!doctype html><html><body>app</body></html>')
    })
  })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  return { origin: `http://127.0.0.1:${server.address().port}`, posts, close: () => server.close() }
}

async function runMde(args, env) {
  const dir = mkdtempSync(join(tmpdir(), 'mde-cli-'))
  const stub = join(dir, 'stub.mjs')
  writeFileSync(stub, STUB)
  const file = join(dir, 'Scene One.excalidraw')
  writeFileSync(file, '{"type":"excalidraw"}')
  const child = spawn(process.execPath, ['--import', pathToFileURL(stub).href, MDE, ...args.map(a => a === '<file>' ? file : a)], {
    env: { ...process.env, MDE_DEV_ORIGIN: DEV_ORIGIN, MDE_DEV_TLS_DIR: dir, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  })
  let out = ''
  child.stdout.on('data', c => { out += c })
  child.stderr.on('data', c => { out += c })
  const code = await new Promise(resolve => child.on('exit', resolve))
  const spawns = [...out.matchAll(/^SPAWN (.*)$/gm)].map(m => JSON.parse(m[1]))
  return { code, out, spawns, file }
}

test('--help prints usage and exits 0 without treating it as a path', async () => {
  const r = await runMde(['--help'], {})
  assert.equal(r.code, 0)
  assert.match(r.out, /Usage:/)
  assert.doesNotMatch(r.out, /File not found/)
  const short = await runMde(['-h'], {})
  assert.equal(short.code, 0)
})

test('one open creates one POST with one file and opens only the canonical dev origin', async () => {
  const dev = await startServer('dev')
  try {
    const r = await runMde(['<file>'], { MDE_CANDIDATE_ORIGINS: dev.origin })
    assert.equal(r.code, 0, r.out)
    assert.equal(dev.posts.length, 1, 'exactly one POST')
    assert.equal(dev.posts[0].files.length, 1)
    assert.equal(dev.posts[0].files[0].content, '{"type":"excalidraw"}')
    const browsers = r.spawns.filter(s => s.kind === 'sync')
    assert.equal(browsers.length, 1, 'exactly one browser launch')
    assert.ok(JSON.stringify(browsers[0].args).includes(DEV_ORIGIN), 'the browser gets MDE_DEV_ORIGIN')
    assert.ok(!JSON.stringify(browsers[0].args).includes('127.0.0.1'), 'never a 127.0.0.1 origin')
    assert.equal(r.spawns.filter(s => s.kind === 'spawn').length, 0, 'no server was started')
  } finally { dev.close() }
})

test('an SPA-fallback server is never mistaken for MDE and nothing is started in container mode', async () => {
  const prod = await startServer('prod')
  try {
    const r = await runMde(['<file>'], { MDE_CANDIDATE_ORIGINS: prod.origin })
    assert.equal(r.code, 1)
    assert.equal(prod.posts.length, 0)
    assert.equal(r.spawns.length, 0, 'no pnpm, no docker compose, no browser')
    assert.match(r.out, /never starts/)
  } finally { prod.close() }
})

test('no browser is opened when a page is already connected to receive the file', async () => {
  const dev = await startServer('dev', 1)
  try {
    const r = await runMde(['<file>'], { MDE_CANDIDATE_ORIGINS: dev.origin })
    assert.equal(r.code, 0, r.out)
    assert.equal(dev.posts.length, 1)
    assert.equal(r.spawns.length, 0, 'the connected page got the file; no tab, no server')
  } finally { dev.close() }
})
