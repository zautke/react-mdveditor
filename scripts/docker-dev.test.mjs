import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'

const root = join(import.meta.dirname, '..')
const packageJson = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const composeDev = readFileSync(join(root, 'compose.dev.yml'), 'utf8')

test('docker:dev health-starts sidecars then recreates only frontend-dev with attached watch', () => {
  const commands = packageJson.scripts['docker:dev']?.split(' && ')

  assert.equal(commands?.length, 2, 'starts sidecars before foreground dev watch')
  assert.match(commands[0], /docker compose -f compose\.yml -f compose\.dev\.yml up --detach --wait url-sidecar db-sidecar$/)
  assert.match(commands[1], /docker compose -f compose\.yml -f compose\.dev\.yml up --build --watch --force-recreate --no-deps frontend-dev$/)
  assert.doesNotMatch(commands[1], /--detach/)
})

test('Compose watch hot-syncs app source and builds shared UI after synced source changes', () => {
  assert.match(composeDev, /- action: sync\s+path: \.\/src\s+target: \/app\/src/)
  assert.match(composeDev, /- action: sync\+exec\s+path: \.\/design-system\/ui\/src\s+target: \/app\/design-system\/ui\/src[\s\S]*?exec:\s+command: pnpm --filter @braisenly\/ui build/)
  assert.match(composeDev, /- action: rebuild\s+path: \.\/design-system\/ui\/package\.json/)
})
