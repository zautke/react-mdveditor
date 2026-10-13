/**
 * Module-service client for the React preview.
 *
 * Packages arrive from the module sidecar as CommonJS bundles with React left
 * as `require('react')`. Evaluating them against the caller's `require` is what
 * gives the shared preview a single React instance — the old esm.sh path
 * shipped a second copy and broke every hook-using package.
 *
 * Runs under plain `node --test`; the network path is not exercised.
 */

import assert from 'node:assert/strict'
import test from 'node:test'

import { MODULES_BASE, evaluateCjs, moduleUrl } from './modules.ts'

test('moduleUrl keeps the subpath verbatim and lists externals', () => {
  assert.equal(
    moduleUrl('react-syntax-highlighter/dist/esm/styles/prism', ['react', 'react-dom']),
    `${MODULES_BASE}/react-syntax-highlighter/dist/esm/styles/prism?external=react,react-dom`,
  )
  assert.equal(moduleUrl('react'), `${MODULES_BASE}/react`)
})

test('evaluateCjs hands the bundle the caller-supplied React', () => {
  const hostReact = { version: 'host' }
  const exports = evaluateCjs(
    "Object.defineProperty(exports, '__esModule', { value: true }); exports.reactVersion = require('react').version; exports.default = 'd'",
    (id) => {
      if (id === 'react') return hostReact
      throw new Error(`Module not found: '${id}'`)
    },
  )
  assert.equal(exports.reactVersion, 'host')
  assert.equal(exports.__esModule, true)
  assert.equal(exports.default, 'd')
})

test('evaluateCjs supports module.exports reassignment', () => {
  assert.equal(evaluateCjs('module.exports = 42', () => undefined), 42)
})

test('evaluateCjs surfaces a missing peer instead of returning a wrong module', () => {
  assert.throws(
    () => evaluateCjs("require('not-provided')", (id) => { throw new Error(`Module not found: '${id}'`) }),
    /Module not found: 'not-provided'/,
  )
})

test('evaluateCjs is self-contained so the isolated iframe can reuse its source', () => {
  // The iframe gets `evaluateCjs.toString()`; a closure over module scope would
  // break there.
  const rebuilt = new Function(`return (${evaluateCjs.toString()})`)()
  assert.equal(rebuilt('module.exports = 7', () => undefined), 7)
})
