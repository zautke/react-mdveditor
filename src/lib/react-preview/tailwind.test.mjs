/**
 * Tailwind for React-preview user code: detection, and utilities compiled for
 * a preview with their theme variables scoped to the preview container.
 */

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

import { createTailwindBuilder, usesTailwind } from './tailwind.ts'

const requireFromRoot = createRequire(new URL('../../../package.json', import.meta.url))
const readThemeCss = async () => readFileSync(requireFromRoot.resolve('tailwindcss/theme.css'), 'utf8')

test('usesTailwind spots utility classes in className strings and template literals', () => {
  assert.equal(usesTailwind('<div className="flex w-full my-4">x</div>'), true)
  assert.equal(usesTailwind('<div className={`rounded-2xl px-5 ${a ? "bg-blue-600" : ""}`} />'), true)
  assert.equal(usesTailwind("<p className='md:text-lg hover:bg-slate-800'>x</p>"), true)
})

test('usesTailwind leaves plain React code and custom class names alone', () => {
  assert.equal(usesTailwind('export default () => <h1 style={{ color: "red" }}>Hi</h1>'), false)
  assert.equal(usesTailwind('<div className="card header-title">x</div>'), false)
  assert.equal(usesTailwind('const flex = 1; const grid = 2'), false, 'identifiers outside className do not count')
  assert.equal(usesTailwind('<blockquote className="blockquote bordered flexible">x</blockquote>'), false, 'bare words need a boundary')
})

test('usesTailwind sees braces-wrapped strings and class helpers', () => {
  assert.equal(usesTailwind('<div className={"grid gap-4"} />'), true)
  assert.equal(usesTailwind("const c = clsx('rounded-md px-3', on && 'bg-slate-900')"), true)
  assert.equal(usesTailwind('<a className={cn("text-sm", x)} />'), true)
})

test('usesTailwind sees utility literals in conditional class expressions', () => {
  assert.equal(usesTailwind('<div className={active ? "custom-open" : "bg-slate-900"} />'), true)
  assert.equal(usesTailwind('<div className={active ? "custom-open" : "custom-closed"} />'), false)
  assert.equal(usesTailwind("const c = clsx(active ? 'flex' : 'hidden')"), true)
  assert.equal(usesTailwind('<div className={`text-${accent}-700`} />'), true)
})

test('builds only the requested utilities and scopes theme variables to the preview', async () => {
  const build = createTailwindBuilder(readThemeCss, '[data-preview-tailwind]')
  const css = await build(['bg-slate-900', 'px-5', 'not-a-utility'])

  assert.match(css, /\[data-preview-tailwind\] \.bg-slate-900\s*\{\s*background-color: var\(--color-slate-900\)/)
  assert.match(css, /\[data-preview-tailwind\] \.px-5\s*\{/)
  assert.doesNotMatch(css, /^\s*\.px-5\s*\{/m, 'utilities never apply outside the preview container')
  assert.doesNotMatch(css, /not-a-utility/)
  assert.match(css, /\[data-preview-tailwind\]\s*\{\s*--color-slate-900:/, 'theme vars live on the preview container')
  assert.doesNotMatch(css, /:root/, 'never redefines app-wide variables')
  assert.doesNotMatch(css, /preflight|box-sizing: border-box/, 'no preflight: the host app already has one')
})
