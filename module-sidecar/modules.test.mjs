/**
 * module-sidecar: specifier validation, Node resolution + install-on-miss, and
 * CommonJS bundling with peers left external.
 *
 * Runs under plain `node --test` with no network: packages are fixtures
 * written into a temp cache, and `install` is a stub that writes one.
 */

import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'

import { createModuleService, parseSpecifier } from './modules.ts'

function writePackage(cacheDir, name, files) {
  const dir = join(cacheDir, 'node_modules', name)
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(join(dir, file, '..'), { recursive: true })
    writeFileSync(join(dir, file), content)
  }
}

function fakePkg(cacheDir) {
  writePackage(cacheDir, 'fake-pkg', {
    'package.json': JSON.stringify({ name: 'fake-pkg', version: '1.2.3', main: 'index.js' }),
    'index.js': "const React = require('react'); exports.root = 'root'; exports.version = React.version",
    'dist/esm/styles/theme.mjs': "export const oneDark = { color: 'dark' }\nexport default 'theme'",
  })
}

/** Evaluates a CJS bundle the way the browser does, with a stub `require`. */
function evaluate(code, provided) {
  const module = { exports: {} }
  const require = (id) => {
    if (id in provided) return provided[id]
    throw new Error(`unexpected require: ${id}`)
  }
  new Function('module', 'exports', 'require', code)(module, module.exports, require)
  return module.exports
}

test('parseSpecifier splits package name from subpath', () => {
  assert.deepEqual(parseSpecifier('react-syntax-highlighter/dist/esm/styles/prism'), {
    specifier: 'react-syntax-highlighter/dist/esm/styles/prism',
    packageName: 'react-syntax-highlighter',
  })
  assert.deepEqual(parseSpecifier('@scope/pkg/deep'), {
    specifier: '@scope/pkg/deep',
    packageName: '@scope/pkg',
  })
  assert.deepEqual(parseSpecifier('clsx'), { specifier: 'clsx', packageName: 'clsx' })
})

test('parseSpecifier rejects anything that is not a bare npm specifier', () => {
  for (const bad of [
    '', './local', '../up', '/abs', 'https://x.test/m.js', 'pkg/../escape',
    'a b', 'pkg;rm -rf', '@scope', '@/x', 'pkg//double', '-flag',
  ]) {
    assert.throws(() => parseSpecifier(bad), /Invalid module specifier/, bad)
  }
})

test('bundles a subpath with peers left external, without installing', async (t) => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  fakePkg(cacheDir)

  const installs = []
  const service = createModuleService({ cacheDir, install: async (names) => installs.push(names) })

  const sub = evaluate(await service.getBundle('fake-pkg/dist/esm/styles/theme.mjs', []), {})
  assert.equal(sub.__esModule, true, 'ESM interop flag lets default imports unwrap')
  assert.deepEqual(sub.oneDark, { color: 'dark' })
  assert.equal(sub.default, 'theme')

  const root = evaluate(await service.getBundle('fake-pkg', ['react']), {
    react: { version: 'host-react' },
  })
  assert.equal(root.root, 'root')
  assert.equal(root.version, 'host-react', 'react comes from the caller, not the bundle')

  assert.deepEqual(installs, [], 'installed packages are never reinstalled')
})

test('installs a missing package once, then bundles it', async (t) => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))

  const installs = []
  const service = createModuleService({
    cacheDir,
    install: async (names) => {
      installs.push(names)
      fakePkg(cacheDir)
    },
  })

  const [a, b] = await Promise.all([
    service.getBundle('fake-pkg/dist/esm/styles/theme.mjs', []),
    service.getBundle('fake-pkg', ['react']),
  ])
  assert.ok(a.includes('dark') && b.includes('root'))
  assert.deepEqual(installs, [['fake-pkg']], 'concurrent misses share one install')
})

test('concurrent misses for different packages are installed in ONE batch', async (t) => {
  // A document imports several new packages at once; the browser requests them
  // in parallel. Serial installs made a cold preview wait for the sum of them.
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  const pkg = (name) => writePackage(cacheDir, name, {
    'package.json': JSON.stringify({ name, version: '1.0.0', main: 'index.js' }),
    'index.js': `exports.name = '${name}'`,
  })

  const batches = []
  const service = createModuleService({
    cacheDir,
    install: async (names) => {
      batches.push([...names].sort())
      await new Promise((r) => setTimeout(r, 20))
      names.forEach(pkg)
    },
  })

  const names = ['alpha', 'beta', 'gamma']
  const bundles = await Promise.all(names.map((n) => service.getBundle(n, [])))
  names.forEach((n, i) => assert.equal(evaluate(bundles[i], {}).name, n))
  assert.deepEqual(batches, [names])
})

test('a failed batch reports the error to every waiting request', async (t) => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  const service = createModuleService({ cacheDir, install: async () => { throw new Error('registry down') } })
  const results = await Promise.allSettled(['one', 'two'].map((n) => service.getBundle(n, [])))
  for (const r of results) {
    assert.equal(r.status, 'rejected')
    assert.equal(r.reason.status, 502)
    assert.match(r.reason.message, /registry down/)
  }
})

test('a missing subpath of an installed package is a not-found error, not a reinstall', async (t) => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  fakePkg(cacheDir)

  const installs = []
  const service = createModuleService({ cacheDir, install: async (names) => installs.push(names) })

  await assert.rejects(service.getBundle('fake-pkg/nope', []), (err) => err.status === 404)
  assert.deepEqual(installs, [])
})

test('externals match exactly: a subpath of an external peer is still bundled', async (t) => {
  // esbuild's own `external: ['pkg']` also swallows 'pkg/sub', so bundling
  // 'react-dom/client' with 'react-dom' external emitted only
  // `require("react-dom/client")` — a bundle that requires itself.
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  fakePkg(cacheDir)
  writePackage(cacheDir, 'fake-pkg', {
    'client.js': "const root = require('fake-pkg'); exports.fromRoot = root.root",
  })

  const service = createModuleService({ cacheDir, install: async () => {} })
  const client = evaluate(await service.getBundle('fake-pkg/client.js', ['fake-pkg', 'react']), {
    'fake-pkg': { root: 'provided-root' },
  })
  assert.equal(client.fromRoot, 'provided-root', 'peer root stays external')

  const self = evaluate(await service.getBundle('fake-pkg', ['fake-pkg', 'react']), {
    react: { version: 'v' },
  })
  assert.equal(self.root, 'root', 'a specifier is never external to its own bundle')
})

test('an import-only package (exports map without "require") bundles through ESM', async (t) => {
  // Node's resolver rejects these with ERR_PACKAGE_PATH_NOT_EXPORTED, which
  // the service accepts. The bundle entry must then import, not require, or
  // esbuild resolves with the "require" condition and fails with 422.
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  writePackage(cacheDir, 'esm-only', {
    'package.json': JSON.stringify({
      name: 'esm-only',
      version: '1.0.0',
      type: 'module',
      exports: { '.': { import: './index.js' } },
    }),
    'index.js': "import React from 'react'\nexport const version = React.version\nexport default 'esm-default'",
  })

  const service = createModuleService({ cacheDir, install: async () => {} })
  const mod = evaluate(await service.getBundle('esm-only', ['react']), {
    react: { version: 'host-react' },
  })
  assert.equal(mod.__esModule, true)
  assert.equal(mod.default, 'esm-default')
  assert.equal(mod.version, 'host-react', 'react stays external on the ESM path too')

  writePackage(cacheDir, 'esm-named', {
    'package.json': JSON.stringify({
      name: 'esm-named',
      version: '1.0.0',
      type: 'module',
      exports: { '.': { import: './index.js' } },
    }),
    'index.js': 'export const only = 1',
  })
  const named = evaluate(await service.getBundle('esm-named', []), {})
  assert.equal(named.only, 1, 'a package without a default export still bundles')
  assert.equal(named.default, undefined)
})

test('one bad name in a batch does not fail the other packages', async (t) => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'module-sidecar-'))
  t.after(() => rmSync(cacheDir, { recursive: true, force: true }))
  const calls = []
  const service = createModuleService({
    cacheDir,
    install: async (names) => {
      calls.push([...names].sort())
      if (names.includes('no-such-pkg')) throw new Error('404 no-such-pkg')
      for (const name of names) writePackage(cacheDir, name, {
        'package.json': JSON.stringify({ name, version: '1.0.0', main: 'index.js' }),
        'index.js': `exports.ok = '${name}'`,
      })
    },
  })
  const [good, bad] = await Promise.allSettled([service.getBundle('good-pkg', []), service.getBundle('no-such-pkg', [])])
  assert.equal(good.status, 'fulfilled')
  assert.equal(evaluate(good.value, {}).ok, 'good-pkg')
  assert.equal(bad.status, 'rejected')
  assert.match(bad.reason.message, /no-such-pkg/)
  assert.deepEqual(calls[0], ['good-pkg', 'no-such-pkg'], 'tried as one batch first')
})
