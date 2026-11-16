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