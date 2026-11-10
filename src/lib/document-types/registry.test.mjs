import assert from 'node:assert/strict'
import test, { beforeEach, mock } from 'node:test'
import { register, detect, get, all, allExtensions, getByExtension, stripExtension, _reset } from './registry.ts'
// Later tasks extend this import with: matchExtension (Task 3), findIngestor (Task 5), FALLBACK_KIND (Task 6).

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
