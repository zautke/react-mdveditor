/**
 * module-sidecar HTTP listener: a malformed percent-encoding is a 400, and
 * the process keeps serving afterwards.
 */

import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer().listen(0, '127.0.0.1', () => {
      const { port } = probe.address()
      probe.close(() => resolve(port))
    })
  })

test('malformed URL encoding returns 400 and does not crash the sidecar', async (t) => {
  const port = await freePort()
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-server-'))
  const child = spawn(process.execPath, [join(import.meta.dirname, 'server.ts')], {
    env: {
      ...process.env,
      MDE_MODULE_SIDECAR_INTERNAL_PORT: String(port),
      MDE_MODULE_SIDECAR_HOST: '127.0.0.1',
      MDE_MODULE_CACHE_DIR: cacheDir,
    },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  t.after(() => {
    child.kill()
    rmSync(cacheDir, { recursive: true, force: true })
  })
  await new Promise((resolve, reject) => {
    child.stdout.on('data', (chunk) => String(chunk).includes('listening') && resolve())
    child.on('exit', (code) => reject(new Error(`sidecar exited early: ${code}`)))
  })

  const base = `http://127.0.0.1:${port}`
  const bad = await fetch(`${base}/%`)
  assert.equal(bad.status, 400)

  const health = await fetch(`${base}/health`)
  assert.equal(health.status, 200, 'listener still serves after the bad request')
})
