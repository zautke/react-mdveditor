/**
 * Auto-height for the isolated preview iframe: content sized in viewport
 * units grows with the iframe, so identical growth steps are a feedback loop.
 */

import assert from 'node:assert/strict'
import test from 'node:test'

import { INITIAL_HEIGHT_STATE, nextIframeHeight } from './iframe-height.ts'

// Reports arrive frame-to-frame in a real vh loop (16 ms apart by default).
const feed = (heights, gapMs = 16) => {
  let state = INITIAL_HEIGHT_STATE
  const applied = []
  heights.forEach((h, i) => {
    state = nextIframeHeight(state, h, i * gapMs)
    applied.push(state.applied)
  })
  return applied
}

test('follows real content changes, up and down', () => {
  assert.deepEqual(feed([400, 900, 650, 1200]), [400, 900, 650, 1200])
})

test('stops growing when the same increment repeats (100vh + padding loop)', () => {
  const applied = feed([500, 532, 564, 596, 628, 660, 692])
  assert.equal(applied.at(-1), applied[3], 'growth is frozen after the third identical step')
  assert.ok(applied.at(-1) < 692)
})

test('a frozen loop still accepts a shrink, then follows content again', () => {
  const applied = feed([500, 532, 564, 596, 628, 300, 700])
  assert.deepEqual(applied.slice(-2), [300, 700])
})

test('a same-height report (e.g. a width change) does not unfreeze the loop', () => {
  const applied = feed([500, 532, 564, 596, 596, 628, 660])
  assert.equal(applied.at(-1), 564)
})

test('equal steps spread out over time (user adding rows) are real growth, not a loop', () => {
  assert.deepEqual(feed([500, 540, 580, 620, 660], 1500), [500, 540, 580, 620, 660])
})
