import assert from 'node:assert/strict'
import test, { beforeEach, mock } from 'node:test'
import {
  register, detect, get, all, allExtensions, getByExtension, getByFileName,
  stripExtension, findIngestor, FALLBACK_KIND, _reset,
} from './registry.ts'

export const fake = (kind, priority, fileExtensions = [], extra = {}) =>
  ({ kind, label: kind, priority, detect: () => false, fileExtensions, ...extra })

beforeEach(() => { _reset(); mock.restoreAll() })

test('all() is ordered by priority descending', () => {
  register(fake('a', 1)); register(fake('c', 9)); register(fake('b', 5))
  assert.deepEqual(all().map(p => p.kind), ['c', 'b', 'a'])
})

test('detect() returns the first matching plugin by priority', () => {
  register(fake('low', 1, [], { detect: () => true }))
  register(fake('high', 9, [], { detect: () => true }))
  assert.equal(detect('x'), 'high')
})

test('getByExtension is case-insensitive and accepts a bare extension', () => {
  register(fake('md', 0, ['.md']))
  assert.equal(getByExtension('MD')?.kind, 'md')
  assert.equal(getByExtension('.Md')?.kind, 'md')
  assert.equal(getByExtension('.xyz'), undefined)
})

test('allExtensions lists every registered extension', () => {
  register(fake('a', 1, ['.a', '.aa'])); register(fake('b', 2, ['.b']))
  assert.deepEqual([...allExtensions()].sort(), ['.a', '.aa', '.b'])
})

const warnings = () => {
  const warn = mock.method(console, 'warn', () => {})
  return () => warn.mock.calls.map((c) => c.arguments[0])
}

test('same-kind register overwrites and warns', () => {
  const seen = warnings()
  register(fake('a', 1)); register(fake('a', 2))
  assert.equal(all().length, 1)
  assert.equal(all()[0].priority, 2)
  assert.deepEqual(seen(), ['[DocumentTypeRegistry] Plugin "a" is already registered — overwriting.'])
})

test('priority tie warns and keeps registration order', () => {
  const seen = warnings()
  register(fake('first', 5, [], { detect: () => true }))
  register(fake('second', 5, [], { detect: () => true }))
  assert.deepEqual(seen(), ['[DocumentTypeRegistry] Priority 5 already used by "first"'])
  assert.deepEqual(all().map((p) => p.kind), ['first', 'second'])
  assert.equal(detect('x'), 'first')
})

test('extension overlap warns naming the existing owner; the higher-priority plugin resolves', () => {
  const seen = warnings()
  register(fake('a', 1, ['.x']))
  register(fake('b', 2, ['.X']))
  assert.deepEqual(seen(), ['[DocumentTypeRegistry] Extension ".X" already owned by "a"'])
  assert.equal(getByExtension('.x')?.kind, 'b') // higher priority sorts first
})

test('register never throws and does not warn for distinct plugins', () => {
  const seen = warnings()
  assert.doesNotThrow(() => { register(fake('a', 1, ['.a'])); register(fake('b', 2, ['.b'])) })
  assert.deepEqual(seen(), [])
})

test('getByFileName picks the longest suffix even when a shorter one has higher priority', () => {
  register(fake('html', 5, ['.html']))
  register(fake('url', 6, ['.url.html']))
  register(fake('html2', 9, ['.htm']))
  const hit = getByFileName('Article.url.html')
  assert.deepEqual({ kind: hit?.plugin.kind, ext: hit?.ext }, { kind: 'url', ext: '.url.html' })
  assert.equal(getByFileName('ARTICLE.URL.HTML')?.plugin.kind, 'url')
  assert.equal(getByFileName('page.html')?.plugin.kind, 'html')
  assert.equal(getByFileName('page.HTM')?.plugin.kind, 'html2')
  assert.equal(getByFileName('page.txt'), undefined)
  assert.equal(getByFileName('.html'), undefined) // nothing before the extension
})

test('stripExtension removes the longest registered extension only', () => {
  register(fake('md', 0, ['.md'])); register(fake('draw', 1, ['.excalidraw']))
  assert.equal(stripExtension('notes.txt'), 'notes.txt')
  assert.equal(stripExtension('README'), 'README')
  assert.equal(stripExtension('.md'), '.md')
  assert.equal(stripExtension('scene.excalidraw.md'), 'scene.excalidraw')
  assert.equal(stripExtension('Notes.MD'), 'Notes')
})

test('findIngestor claims synchronously and never runs the thunk', () => {
  let ran = 0
  const thunk = () => { ran++; return Promise.resolve({ content: 'c', title: 't' }) }
  register(fake('low', 1, [], { ingest: () => thunk }))
  register(fake('high', 9, [], { ingest: (t) => (t === 'claim' ? thunk : null) }))
  register(fake('none', 5))
  const hit = findIngestor('claim')
  assert.equal(hit?.plugin.kind, 'high')
  assert.equal(hit?.run, thunk)
  assert.equal(ran, 0)
  assert.equal(findIngestor('other')?.plugin.kind, 'low') // falls through to the next claimant
})

test('findIngestor returns undefined when no plugin claims', () => {
  register(fake('a', 1, [], { ingest: () => null })); register(fake('b', 2))
  assert.equal(findIngestor('x'), undefined)
})

test('unknown kind falls back to the markdown plugin; empty detect falls back to FALLBACK_KIND', () => {
  assert.equal(FALLBACK_KIND, 'markdown')
  register(fake('markdown', 0, ['.md'], { chipCode: 'MD' }))
  assert.equal(get('ghost').chipCode, 'MD')
  assert.equal(detect('anything'), FALLBACK_KIND)
})

test('get() throws a no-markdown-fallback error when the registry is empty', () => {
  assert.throws(() => get('ghost'), /no markdown fallback/)
})