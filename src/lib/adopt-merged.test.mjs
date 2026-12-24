import assert from 'node:assert/strict'
import test from 'node:test'

import { adoptMerged } from './adopt-merged.ts'

const doc = (id, content, title = id) => ({ id, title, content })

test('an untouched list is replaced by the merge', () => {
  const a = doc('a', 'a0'), b = doc('b', 'b0')
  const merged = [doc('a', 'a0'), doc('b', 'b-other'), doc('c', 'new-elsewhere')]
  const { next, saved } = adoptMerged(merged, [a, b], new Map([['a', a], ['b', b]]))
  assert.deepEqual(next, merged)
  assert.equal(saved.get('b'), merged[1])
})

// Opus review of 53b56c0, reproduced: a merge landing during continuous typing replaced
// the rendered list, and everything typed since the last pause was gone.
test('text typed since the last save survives a merge, and still counts as unsaved', () => {
  const a = doc('a', 'a0'), b = doc('b', 'b0')
  const typing = { ...a, content: 'a0 plus thirty typed characters' }
  const { next, saved } = adoptMerged([doc('a', 'a0'), doc('b', 'b-other')], [typing, b], new Map([['a', a], ['b', b]]))
  assert.equal(next[0], typing, 'the edited document object is kept')
  assert.equal(next[1].content, 'b-other', 'the untouched one takes the merge')
  assert.notEqual(saved.get('a'), typing, 'so the next merge keeps it again and the next save carries it')
})

test('when someone else changed the same document, theirs is taken and ours kept as a copy', () => {
  const a = doc('a', 'a0')
  const typing = { ...a, content: 'mine' }
  const { next } = adoptMerged([doc('a', 'theirs')], [typing], new Map([['a', a]]))
  assert.deepEqual(next.map(d => d.content), ['theirs', 'mine'])
  assert.match(next[1].title, /\(local copy\)$/)
  assert.notEqual(next[1].id, 'a')
})

test('a document closed here but not saved yet does not come back', () => {
  const a = doc('a', 'a0'), b = doc('b', 'b0')
  const { next } = adoptMerged([doc('a', 'a0'), doc('b', 'b0')], [a], new Map([['a', a], ['b', b]]))
  assert.deepEqual(next.map(d => d.id), ['a'])
})

test('a document created here but not saved yet is kept; an untouched placeholder is not', () => {
  const a = doc('a', 'a0'), fresh = doc('n', 'new'), placeholder = doc('p', 'starter')
  const { next } = adoptMerged([doc('a', 'a0')], [a, fresh, placeholder], new Map([['a', a]]), 'p')
  assert.deepEqual(next.map(d => d.id), ['a', 'n'])
})

test('a document deleted elsewhere and untouched here goes away', () => {
  const a = doc('a', 'a0'), b = doc('b', 'b0')
  const { next } = adoptMerged([doc('a', 'a0')], [a, b], new Map([['a', a], ['b', b]]))
  assert.deepEqual(next.map(d => d.id), ['a'])
})
// Round 2 of the review (b203c0d).

test('an unsaved close does not hide a document someone else changed meanwhile', () => {
  const x = doc('x', 'x0'), y = doc('y', 'y0')
  const { next, saved } = adoptMerged([doc('x', 'x-by-B'), doc('y', 'y0')], [y], new Map([['x', x], ['y', y]]))
  assert.deepEqual(next.map(d => d.content), ['x-by-B', 'y0'])
  assert.equal(saved.get('x').content, 'x-by-B')
})

test('typing in a document another tab closed keeps the document and the text', () => {
  const x = doc('x', 'x0'), y = doc('y', 'y0')
  const typing = { ...x, content: 'x0 typed' }
  const { next } = adoptMerged([doc('y', 'y0')], [typing, y], new Map([['x', x], ['y', y]]))
  assert.ok(next.includes(typing))
})

test('a document that only looks edited (same text as the merge) is taken without a copy', () => {
  const stale = doc('c', 'c1')
  const { next } = adoptMerged([doc('c', 'c1')], [{ ...stale }], new Map([['c', doc('c', 'c0')]]))
  assert.deepEqual(next.map(d => d.id), ['c'])
})

test('one conflict gives one copy: storage\'s copy takes the newer text', () => {
  const was = doc('x', 'x0-A1')
  const typing = { ...was, content: 'x0-A1-A2' }
  const merged = [doc('x', 'x0-B'), doc('x-local-abc', 'x0-A1', 'x (local copy)')]
  const { next, saved } = adoptMerged(merged, [typing], new Map([['x', was]]))
  assert.deepEqual(next.map(d => [d.id, d.content, d.title]), [['x', 'x0-B', 'x'], ['x-local-abc', 'x0-A1-A2', 'x (local copy)']])
  assert.notEqual(saved.get('x-local-abc'), next[1], 'the refreshed copy still counts as unsaved')
})
// Round 3 of the review (b6af62b).

test('a change to metadata alone (saved to a file) is an edit and survives a merge', () => {
  const was = { ...doc('n', 'text', 'notes.md'), persistedToFileSystem: false }
  const local = { ...was, persistedToFileSystem: true, filePath: 'notes.md' }
  const { next } = adoptMerged([{ ...was }], [local], new Map([['n', was]]))
  assert.equal(next[0], local)
})

test('the refreshed copy carries an unsaved rename too', () => {
  const was = doc('x', 'v1', 'Plan')
  const local = { ...was, content: 'v2', title: 'Plan 2026' }
  const merged = [doc('x', 'theirs', 'Plan'), doc('x-local-abc', 'v1', 'Plan (local copy)')]
  const { next } = adoptMerged(merged, [local], new Map([['x', was]]))
  assert.deepEqual([next[1].id, next[1].content, next[1].title], ['x-local-abc', 'v2', 'Plan 2026 (local copy)'])
})
test('a local copy does not point at the original\'s file', () => {
  const was = { ...doc('n', 'v1', 'notes.md'), filePath: 'notes.md', persistedToFileSystem: true }
  const { next } = adoptMerged([{ ...was, content: 'theirs' }], [{ ...was, content: 'mine' }], new Map([['n', was]]))
  assert.equal(next[1].filePath, undefined)
  assert.equal(next[1].persistedToFileSystem, false)
})