import assert from 'node:assert/strict'
import test from 'node:test'
import { assertSidecarHealthy, waitForSidecarHealthy } from './sidecar-health.mjs'

const readyResponse = () => new Response(JSON.stringify({
  ok: true,
  status: 'ready',
  database: 'ready',
}), { status: 200 })

/** Deterministic clock + sleep so retry tests never wait on real time. */
function fakeClock() {
  let current = 0
  return {
    now: () => current,
    sleep: async (ms) => { current += ms },
    advance: (ms) => { current += ms },
  }
}

test('accepts only a ready SQLite sidecar response', async () => {
  await assert.doesNotReject(() => assertSidecarHealthy('http://127.0.0.1:15280', {
    fetchImpl: async () => new Response(JSON.stringify({
      ok: true,
      status: 'ready',
      database: 'ready',
    }), { status: 200 }),
  }))

  await assert.rejects(
    () => assertSidecarHealthy('http://127.0.0.1:15280', {
      fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }),
    }),
    /not ready/,
  )
})

test('waitForSidecarHealthy rides out a sidecar that is still starting', async () => {
  const clock = fakeClock()
  let calls = 0
  const retries = []

  // Fails the way a not-yet-listening sidecar does, then comes up on the 3rd try.
  await waitForSidecarHealthy('http://127.0.0.1:15280', {
    fetchImpl: async () => {
      calls += 1
      if (calls < 3) throw new TypeError('fetch failed')
      return readyResponse()
    },
    totalWaitMs: 60_000,
    retryDelayMs: 1_000,
    now: clock.now,
    sleep: clock.sleep,
    onRetry: (info) => retries.push(info.attempt),
  })

  assert.equal(calls, 3, 'should keep probing until the sidecar answers')
  assert.deepEqual(retries, [1, 2], 'should report each failed attempt')
})

test('waitForSidecarHealthy still fails loudly when the sidecar never arrives', async () => {
  const clock = fakeClock()
  let calls = 0

  await assert.rejects(
    () => waitForSidecarHealthy('http://127.0.0.1:15280', {
      fetchImpl: async () => {
        calls += 1
        throw new TypeError('fetch failed')
      },
      totalWaitMs: 5_000,
      retryDelayMs: 1_000,
      now: clock.now,
      sleep: clock.sleep,
    }),
    /did not become ready within 5000ms/,
  )

  // Bounded: 5s budget at 1s per retry, not an infinite spin.
  assert.equal(calls, 6)
})

test('waitForSidecarHealthy probes exactly once when no wait budget is given', async () => {
  const clock = fakeClock()
  let calls = 0

  await assert.rejects(
    () => waitForSidecarHealthy('http://127.0.0.1:15280', {
      fetchImpl: async () => {
        calls += 1
        throw new TypeError('fetch failed')
      },
      totalWaitMs: 0,
      now: clock.now,
      sleep: clock.sleep,
    }),
    /did not become ready/,
  )

  assert.equal(calls, 1)
})

test('waitForSidecarHealthy rejects a reachable-but-unready sidecar', async () => {
  const clock = fakeClock()

  // Responds 200 but reports a database that is not ready — must not pass.
  await assert.rejects(
    () => waitForSidecarHealthy('http://127.0.0.1:15280', {
      fetchImpl: async () => new Response(
        JSON.stringify({ ok: true, status: 'ready', database: 'migrating' }),
        { status: 200 },
      ),
      totalWaitMs: 2_000,
      retryDelayMs: 1_000,
      now: clock.now,
      sleep: clock.sleep,
    }),
    /is not ready/,
  )
})
