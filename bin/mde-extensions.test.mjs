import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'

// The CLI cannot import the TypeScript plugins, so its extension allowlist is a
// hand-kept copy. This test keeps it equal to the registry's extensions.
const quoted = (source) => [...source.matchAll(/'([^']+)'/g)].map((m) => m[1])
const read = (relative) => readFileSync(new URL(relative, import.meta.url), 'utf8')

test('mde SUPPORTED_EXTENSIONS equals the union of every plugin fileExtensions', () => {
  const pluginsDir = new URL('../src/lib/document-types/plugins/', import.meta.url)
  const pluginFiles = readdirSync(pluginsDir).filter((n) => n.endsWith('.ts') && !n.endsWith('.test.ts'))
  const fromPlugins = new Set()
  let declaring = 0
  for (const file of pluginFiles) {
    const match = read(`../src/lib/document-types/plugins/${file}`).match(/fileExtensions:\s*\[([^\]]*)\]/)
    if (!match) continue
    declaring++
    quoted(match[1]).forEach((ext) => fromPlugins.add(ext))
  }
  assert.ok(declaring >= 8, `expected >= 8 plugin files declaring fileExtensions, found ${declaring}`)

  const cli = read('./mde.mjs').match(/const SUPPORTED_EXTENSIONS = \[([\s\S]*?)\]/)
  assert.ok(cli, 'SUPPORTED_EXTENSIONS not found in bin/mde.mjs')
  assert.deepEqual([...new Set(quoted(cli[1]))].sort(), [...fromPlugins].sort())
})
