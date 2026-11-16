/**
 * Client persistence state machine — the offline buffer, heal loop and reconcile
 * merge in `storage.ts`. This is where documents were actually being lost, and it
 * had no tests at all.
 *
 * Runs under plain `node --test`. `storage.ts` imports nothing and touches only
 * `fetch`, `localStorage` and `setTimeout`, all of which it resolves off the
 * global object at call time — so stubbing the globals is enough and no DOM test
 * environment, extra runner, or dependency-injection layer is needed.
 */

import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'

import {
  __resetForTests,
  flushOnUnload,
  getStateRevision,
  getStatus,
  hydrateAll,
  loadState,
  markDeleted,
  peekState,
  reconcile,
  saveState,
  subscribe,
  subscribeToState,
} from './storage.ts'

// ── Test doubles ────────────────────────────────────────────────────

/**
 * Entries are stored as own enumerable properties, exactly as the real Web Storage
 * object exposes them — `bufferClear()` and `hasBufferedWrites()` both walk the
 * store with `Object.keys(localStorage)`, so a Map-backed double silently reports
 * an empty buffer and hides real behaviour. Class methods and accessors are
 * non-enumerable, so they never show up as keys.
 */
class MemoryStorage {
  get length() { return Object.keys(this).length }
  key(i) { return Object.keys(this)[i] ?? null }
  getItem(k) { return Object.hasOwn(this, k) ? this[k] : null }
  setItem(k, v) { this[k] = String(v) }
  removeItem(k) { delete this[k] }
  clear() { for (const k of Object.keys(this)) delete this[k] }
}

/**
 * A stand-in for the sidecar. `offline` makes every request throw, exactly as a
 * dead sidecar does from the browser's point of view.
 */
function makeServer(initial = {}) {
  const server = {
    state: { __revision: 0, ...initial },
    offline: false,
    status: 200,
    writes: [],
  }

  server.fetch = async (url, init = {}) => {
    if (server.offline) throw new TypeError('fetch failed')

    const path = String(url).replace('/api/db', '')
    const method = init.method ?? 'GET'

    if (method === 'GET' && path === '/state') {
      if (server.status !== 200) {
        return new Response('boom', { status: server.status })
      }
      return Response.json(server.state)
    }

    const key = path.startsWith('/state/') ? decodeURIComponent(path.slice(7)) : null

    if ((method === 'PUT' || method === 'POST') && key) {
      const body = JSON.parse(init.body)
      server.writes.push({ key, value: body.value, revision: body.revision, client: body.client })

      if (key === 'documents') {
        if (Array.isArray(body.value) && body.value.length === 0 &&
            (server.state.documents ?? []).length > 0) {
          return Response.json(
            { error: 'refusing', code: 'destructive_write_rejected' },
            { status: 409 },
          )
        }
        if (body.revision !== undefined && body.revision !== server.state.__revision) {
          return Response.json(
            { error: 'stale', code: 'stale_revision', revision: server.state.__revision },
            { status: 409 },
          )
        }
        server.state.__revision += 1
      }

      server.state[key] = body.value
      return Response.json({ ok: true, revision: server.state.__revision })
    }

    if (method === 'DELETE' && key) {
      delete server.state[key]
      return Response.json({ ok: true })
    }

    return Response.json({ error: 'Not found' }, { status: 404 })
  }

  return server
}

const doc = (id, content = `content-${id}`) => ({
  id, title: `title-${id}`, content, kind: 'markdown', persistedToFileSystem: false,
})

let store
/** Raw buffers handed to the IndexedDB recovery stash. */
let stashed

/** Minimal IndexedDB double: records every `put` into `stashed`. Callbacks fire on a later tick, like the real API. */
function fakeIndexedDB() {
  return {
    open() {
      const req = {}
      setTimeout(() => {
        const db = {
          createObjectStore() {},
          transaction() {
            const tx = { objectStore: () => ({ put: v => { stashed.push(v) } }) }
            setTimeout(() => tx.oncomplete?.(), 0)
            return tx
          },
          close() {},
        }
        req.result = db
        req.onupgradeneeded?.()
        req.onsuccess?.()
      }, 0)
      return req
    },
  }
}

const tick = () => new Promise(r => setTimeout(r, 5))

beforeEach(() => {
  store = new MemoryStorage()
  globalThis.localStorage = store
  stashed = []
  globalThis.indexedDB = fakeIndexedDB()
  __resetForTests()
})

function install(server) {
  globalThis.fetch = server.fetch
  return server
}

const pendingKeys = () =>
  Array.from({ length: store.length }, (_, i) => store.key(i))
    .filter(k => k.startsWith('mdeditor:pending:'))
/** Per-tab documents buffers (one key per tab). */
const slotKeys = () => pendingKeys().filter(k => k.startsWith('mdeditor:pending:documents:'))
const isSlot = k => k.startsWith('mdeditor:pending:documents:')

// ── Hydration ───────────────────────────────────────────────────────

test('hydration reads the server and exposes the documents', async () => {
  install(makeServer({ documents: [doc('a'), doc('b')] }))

  const documents = await loadState('documents', [])
  assert.deepEqual(documents.map(d => d.id), ['a', 'b'])
})

test('an unreachable sidecar does not look like an empty database', async () => {
  const server = install(makeServer({ documents: [doc('real')] }))
  server.offline = true

  const documents = await loadState('documents', [])
  assert.deepEqual(documents, [], 'the client shows nothing it has not read')
  assert.equal(server.writes.length, 0, 'and must not write anything back')
})

test('a 5xx response is treated as unreachable, not as empty state', async () => {
  const server = install(makeServer({ documents: [doc('real')] }))
  server.status = 500

  await loadState('documents', [])
  assert.equal(server.writes.length, 0)

  // The server's documents must still be intact.
  assert.deepEqual(server.state.documents.map(d => d.id), ['real'])
})

// ── The write kill-switch ───────────────────────────────────────────

test('an offline client buffers locally and never writes to the database', async () => {
  const server = install(makeServer({ documents: [doc('real')] }))
  server.offline = true
  await hydrateAll()

  await saveState('documents', [doc('local-edit')])

  assert.equal(server.writes.length, 0, 'no write may reach a database we could not read')
  assert.equal(slotKeys().length, 1, 'the edit is buffered')
})

// ── The stale-view overwrite (the observed data loss) ───────────────

test('a stale write is rejected and the merged result is adopted, not re-sent', async () => {
  const server = install(makeServer({ documents: [doc('shared')] }))
  await hydrateAll()

  // Another tab writes first. Our revision is now behind.
  server.state.documents = [doc('shared'), doc('from-other-tab')]
  server.state.__revision += 1

  // We push our pre-existing view. Without the revision check this deletes
  // `from-other-tab`; with it, the 409 forces a re-read and merge.
  await saveState('documents', [doc('shared')])

  const ids = server.state.documents.map(d => d.id)
  assert.ok(ids.includes('from-other-tab'), `the other tab's document survived: ${ids}`)
})

test('a 409-driven reconcile notifies subscribers even though the status never changed', async () => {
  const server = install(makeServer({ documents: [doc('shared')] }))
  await hydrateAll()

  let notified = 0
  subscribeToState(() => { notified += 1 })
  const revisionBefore = getStateRevision()

  server.state.documents = [doc('shared'), doc('from-other-tab')]
  server.state.__revision += 1

  // A real edit (an unchanged list is not sent at all, so it would not bounce).
  await saveState('documents', [doc('shared', 'edited')])

  // This is the fix for the silent-overwrite bug: re-adoption is driven by the
  // state revision, not by a status edge that never fires while already online.
  assert.ok(notified > 0, 'subscribers must be told the cache was replaced')
  assert.ok(getStateRevision() > revisionBefore)
  assert.ok(
    peekState('documents', []).some(d => d.id === 'from-other-tab'),
    'the merged list is visible to the UI',
  )
})

test('an empty documents payload is refused and the documents survive', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('b')] }))
  await hydrateAll()

  await saveState('documents', [])

  assert.equal(server.state.documents.length, 2)
})

// ── Reconcile merge semantics ───────────────────────────────────────

test('reconcile keeps server-only documents and lets local edits win per id', async () => {
  const server = install(makeServer({ documents: [doc('a', 'server-a'), doc('server-only')] }))
  await hydrateAll()
  server.offline = true

  await saveState('documents', [doc('a', 'local-a'), doc('local-only')])

  server.offline = false
  await reconcile()

  const byId = new Map(server.state.documents.map(d => [d.id, d]))
  assert.equal(byId.get('a').content, 'local-a', 'local edit wins for a shared id')
  assert.ok(byId.has('server-only'), 'a document only the server had is preserved')
  assert.ok(byId.has('local-only'), 'a document created offline is kept')
})

test('a client that never read the server cannot overwrite a same-id server document; both are kept', async () => {
  const server = install(makeServer({ documents: [doc('a', 'server-a')] }))
  server.offline = true
  await hydrateAll()

  await saveState('documents', [doc('a', 'local-a')])

  server.offline = false
  await reconcile()

  const contents = server.state.documents.map(d => d.content).sort()
  assert.deepEqual(contents, ['local-a', 'server-a'])
})

test('a document deleted offline is not resurrected by the merge', async () => {
  const server = install(makeServer({ documents: [doc('keep'), doc('drop')] }))
  await hydrateAll()
  server.offline = true

  markDeleted('drop')
  await saveState('documents', [doc('keep')])

  server.offline = false
  await reconcile()

  assert.deepEqual(server.state.documents.map(d => d.id), ['keep'])
})

// ── Tombstones ──────────────────────────────────────────────────────

test('closing a document while online records no tombstone', async () => {
  install(makeServer({ documents: [doc('a')] }))
  await hydrateAll()

  markDeleted('a')

  // An online delete is already persisted by the save that follows it. Tombstones
  // used to accumulate across a whole healthy session and then delete every one of
  // those ids from the server at the next reconcile.
  assert.equal(store.getItem('mdeditor:pending:deletedIds'), null)
})

test('a stale tombstone list from a previous session is purged on hydrate', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('b')] }))
  store.setItem('mdeditor:pending:deletedIds', JSON.stringify(['a', 'b']))

  await hydrateAll()

  assert.equal(store.getItem('mdeditor:pending:deletedIds'), null)
  assert.equal(server.state.documents.length, 2, 'no live document was deleted')
})

// ── Buffer lifecycle ────────────────────────────────────────────────

test('a successful write clears its buffered copy', async () => {
  install(makeServer({ documents: [doc('a')] }))
  await hydrateAll()

  await saveState('documents', [doc('a'), doc('b')])

  assert.equal(slotKeys().length, 0)
})

test('every documents write declares the storage protocol the sidecar requires', async () => {
  const server = install(makeServer({ documents: [doc('a')] }))
  await hydrateAll()
  await saveState('documents', [doc('a'), doc('b')])
  const docWrites = server.writes.filter(w => w.key === 'documents')
  assert.ok(docWrites.length > 0)
  assert.ok(docWrites.every(w => w.client === 2))
})

test('buffered offline work is flushed once the sidecar returns', async () => {
  const server = install(makeServer({ documents: [doc('a')] }))
  server.offline = true
  await hydrateAll()

  await saveState('documents', [doc('a'), doc('made-offline')])
  assert.equal(server.writes.length, 0)

  server.offline = false
  await reconcile()

  assert.ok(server.state.documents.some(d => d.id === 'made-offline'))
  assert.equal(pendingKeys().length, 0, 'the buffer is dropped once it is safely stored')
})

test('the unload beacon carries the read revision, so a stale tab cannot overwrite documents', async () => {
  install(makeServer({ documents: [doc('a')] }))
  await hydrateAll()
  const sent = []
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { sendBeacon: (url, blob) => { sent.push({ url, blob }); return true } },
  })
  try {
    flushOnUnload('documents', [doc('a', 'stale')])
    assert.equal(sent.length, 1)
    const body = JSON.parse(await sent[0].blob.text())
    assert.equal(body.revision, 0, 'documents beacon must echo the revision read at hydrate')
    flushOnUnload('activeDocId', 'a')
    assert.equal(JSON.parse(await sent[1].blob.text()).revision, undefined)
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
  }
})

test('a hidden tab that changed nothing leaves no buffer that reverts another tab\'s newer write', async () => {
  const server = install(makeServer({ documents: [{ ...doc('a'), title: 'old-title' }] }))

  // Tab A loads, then saves what it loaded (the host does this after hydration).
  await hydrateAll()
  const held = await loadState('documents', [])
  await saveState('documents', held)

  // Tab B renames the document. Tab A is now stale but does not know it.
  server.state.documents = [{ ...doc('a'), title: 'new-title' }]
  server.state.__revision += 1

  // Tab A goes hidden. The beacon is refused (stale revision); the stub models that by
  // dropping it. Whatever flushOnUnload left in localStorage is what survives.
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: () => true } })
  try {
    flushOnUnload('documents', held)
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
  }

  // A new page loads in the same browser profile and reconciles any leftover buffer.
  __resetForTests()
  await hydrateAll()

  assert.equal(server.state.documents[0].title, 'new-title', 'the newer rename must survive the next page load')
})

// INC-2026-11-10 field evidence (2026-11-12): a server-side restore of 8 documents was
// reverted by the next page load in a browser profile whose buffer held the whole
// pre-restore list. Only documents this tab actually edited may win a merge.
test('a tab hidden mid-edit leaves a buffer that keeps its own edit but not its stale view of other documents', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  // Another writer (a restore script, another tab, the CLI) updates b.
  server.state.documents = [doc('a', 'a-v1'), doc('b', 'b-v2')]
  server.state.__revision += 1

  // This tab edits a and is hidden before the save lands; the beacon is refused as stale.
  const edited = [{ ...held[0], content: 'a-local' }, held[1]]
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: () => true } })
  try {
    flushOnUnload('documents', edited)
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
  }

  __resetForTests()
  await hydrateAll()

  const byId = new Map(server.state.documents.map(d => [d.id, d]))
  assert.equal(byId.get('a').content, 'a-local', 'the unsaved local edit survives')
  assert.equal(byId.get('b').content, 'b-v2', 'the newer server version of an unedited document survives')
})

test('an online save that bounces off a newer revision keeps the other writer\'s change to a document this tab did not edit', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  server.state.documents = [doc('a', 'a-v1'), doc('b', 'b-v2')]
  server.state.__revision += 1

  await saveState('documents', [{ ...held[0], content: 'a-local' }, held[1]])

  const byId = new Map(server.state.documents.map(d => [d.id, d]))
  assert.equal(byId.get('a').content, 'a-local')
  assert.equal(byId.get('b').content, 'b-v2')
})

test('re-ordered properties do not count as an edit', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  server.state.documents = [doc('a', 'a-v1'), doc('b', 'b-v2')]
  server.state.__revision += 1

  // Same values, different property order (as a host spread can produce).
  const reordered = held.map(d => ({ content: d.content, id: d.id, kind: d.kind, persistedToFileSystem: d.persistedToFileSystem, title: d.title }))
  reordered[0].content = 'a-local'
  await saveState('documents', reordered)

  const byId = new Map(server.state.documents.map(d => [d.id, d]))
  assert.equal(byId.get('a').content, 'a-local')
  assert.equal(byId.get('b').content, 'b-v2', 'b was only re-ordered, so the newer server copy wins')
})

test('a legacy buffer without edit tracking changes nothing on the server and is stashed for recovery', async () => {
  const server = install(makeServer({ documents: [doc('a', 'server-a')] }))
  store.setItem('mdeditor:pending:documents', JSON.stringify([doc('a', 'stale-a'), doc('gone-elsewhere')]))

  await hydrateAll()

  assert.deepEqual(server.state.documents.map(d => [d.id, d.content]), [['a', 'server-a']],
    'it cannot tell an edit or a creation from a stale copy, so neither reverts nor resurrects')
  assert.equal(pendingKeys().length, 0)
  await tick()
  assert.equal(stashed.length, 1)
  assert.ok(stashed[0].includes('stale-a') && stashed[0].includes('gone-elsewhere'), 'the untracked buffer is kept in IndexedDB for manual recovery')
  assert.equal(store.getItem('mdeditor:recovered-buffer'), null, 'nothing large is left in localStorage')
})

test('an older client\'s buffered UI state does not override the server either', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('b')], activeDocId: 'a', isExpanded: true }))
  store.setItem('mdeditor:pending:documents', JSON.stringify([doc('a'), doc('b')]))
  store.setItem('mdeditor:pending:activeDocId', JSON.stringify('b'))
  store.setItem('mdeditor:pending:isExpanded', JSON.stringify(false))

  await hydrateAll()

  assert.equal(server.state.activeDocId, 'a')
  assert.equal(server.state.isExpanded, true)
  assert.equal(pendingKeys().length, 0)
  await tick() // let the async recovery stash finish inside this test
})

test('a localStorage stash from an earlier build moves to IndexedDB on hydrate', async () => {
  install(makeServer({ documents: [doc('a')] }))
  store.setItem('mdeditor:recovered-buffer', 'old-stash')
  await hydrateAll()
  await tick()
  assert.deepEqual(stashed, ['old-stash'])
  assert.equal(store.getItem('mdeditor:recovered-buffer'), null)
})

test('when a buffer write fails on quota, the previous buffer stays whole: its edit and its own record', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  // An earlier buffered edit (a-old) is already in localStorage.
  server.offline = true
  await saveState('documents', [{ ...held[0], content: 'a-old' }, held[1]])

  // The next, larger write hits the quota on the list itself.
  const realSet = store.setItem.bind(store)
  store.setItem = (k, v) => { if (isSlot(k)) throw new Error('QuotaExceededError'); realSet(k, v) }
  await saveState('documents', [{ ...held[0], content: 'a-old' }, { ...held[1], content: 'b-new' }])
  store.setItem = realSet

  assert.equal(getStatus(), 'buffer-full', 'the user is told the backup stopped')

  // A later page load in this profile merges the earlier edit; b-new never reached the
  // buffer, and no record claims it did.
  server.offline = false
  __resetForTests()
  await hydrateAll()
  const byId = new Map(server.state.documents.map(d => [d.id, d.content]))
  assert.equal(byId.get('a'), 'a-old', 'the edit that was buffered survives')
  assert.equal(byId.get('b'), 'b-v1', 'nothing is merged for the write that failed')
})

test('while the tab lives, its own offline edits are merged from memory even when the buffer write failed', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])
  server.offline = true
  const realSet = store.setItem.bind(store)
  store.setItem = (k, v) => { if (isSlot(k)) throw new Error('QuotaExceededError'); realSet(k, v) }
  await saveState('documents', [{ ...held[0], content: 'a-edit' }, held[1]])
  store.setItem = realSet
  server.offline = false
  await reconcile()
  assert.equal(server.state.documents.find(d => d.id === 'a').content, 'a-edit')
})

test('one tab never has two documents writes in flight; rapid saves coalesce to the latest', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  // Slow PUTs (a 3.8 MB list took ~2.3 s live) so saves overlap.
  const realFetch = server.fetch
  let inFlight = 0
  let maxInFlight = 0
  let conflicts = 0
  globalThis.fetch = async (url, init = {}) => {
    const isDocPut = init.method === 'PUT' && String(url).endsWith('/state/documents')
    if (isDocPut) { inFlight += 1; maxInFlight = Math.max(maxInFlight, inFlight); await new Promise(r => setTimeout(r, 30)) }
    try {
      const r = await realFetch(url, init)
      if (isDocPut && r.status === 409) conflicts += 1
      return r
    } finally { if (isDocPut) inFlight -= 1 }
  }

  const saves = ['x1', 'x2', 'x3', 'x4'].map((c, i) =>
    new Promise(r => setTimeout(r, i * 5)).then(() => saveState('documents', [{ ...held[0], content: c }])))
  await Promise.all(saves)
  await new Promise(r => setTimeout(r, 200))

  assert.equal(maxInFlight, 1, 'never two documents PUTs at once')
  assert.equal(conflicts, 0, 'a tab never 409s against itself')
  assert.equal(server.state.documents[0].content, 'x4', 'the latest save wins')
  assert.equal(pendingKeys().length, 0)
})

// Tabs of one origin share localStorage. Each tab is a separate module instance.
async function openTab(name) {
  return import(`./storage.ts?tab=${name}-${Math.random()}`)
}

test('two open tabs do not ping-pong writes, and each tab\'s edit survives the other\'s save', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  const A = await openTab('A')
  const B = await openTab('B')
  await A.hydrateAll()
  await B.hydrateAll()
  const startRev = server.state.__revision
  const heldA = A.peekState('documents', []).map(d => ({ ...d }))
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))

  // A edits a and saves. B, still on the old revision, edits b and saves: 409, merge.
  await A.saveState('documents', [{ ...heldA[0], content: 'a-A' }, heldA[1]])
  await B.saveState('documents', [heldB[0], { ...heldB[1], content: 'b-B' }])

  // Each host re-saves the list it adopted; nothing changed, so nothing is written.
  await B.saveState('documents', B.peekState('documents', []).map(d => ({ ...d })))
  const revAfterEdits = server.state.__revision
  await A.saveState('documents', [{ ...heldA[0], content: 'a-A' }, heldA[1]])
  await B.saveState('documents', B.peekState('documents', []).map(d => ({ ...d })))

  const byId = new Map(server.state.documents.map(d => [d.id, d.content]))
  assert.equal(byId.get('a'), 'a-A')
  assert.equal(byId.get('b'), 'b-B')
  assert.equal(revAfterEdits - startRev, 2, 'exactly one write per real edit')
  assert.equal(server.state.__revision, revAfterEdits, 'unchanged re-saves write nothing')
})

test('one tab\'s successful save does not clear another tab\'s newer buffer', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  const A = await openTab('A2')
  const B = await openTab('B2')
  await A.hydrateAll()
  await B.hydrateAll()
  const heldA = A.peekState('documents', []).map(d => ({ ...d }))
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))

  // A's save is in flight (response held). Meanwhile B buffers an edit while its link
  // is down, replacing the shared buffer. Then A's success arrives.
  const realFetch = server.fetch
  let release
  const gate = new Promise(r => { release = r })
  let held = false
  globalThis.fetch = async (url, init = {}) => {
    if (!held && init.method === 'PUT' && String(url).endsWith('/state/documents')) {
      held = true
      const r = await realFetch(url, init)
      await gate
      return r
    }
    return realFetch(url, init)
  }
  const pA = A.saveState('documents', [{ ...heldA[0], content: 'a-A' }, heldA[1]])
  await new Promise(r => setTimeout(r, 5))
  server.offline = true
  await B.saveState('documents', [heldB[0], { ...heldB[1], content: 'b-offline' }])
  server.offline = false
  release()
  await pA

  assert.ok(slotKeys().some(k => store.getItem(k).includes('b-offline')), 'B\'s buffer survives A\'s success')
  await B.reconcile()
  const byId = new Map(server.state.documents.map(d => [d.id, d.content]))
  assert.equal(byId.get('a'), 'a-A')
  assert.equal(byId.get('b'), 'b-offline')
})

test('a stale buffer does not resurrect a document deleted elsewhere', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('z')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  // Hidden without edits, holding a spread copy (not === the cache), so it buffers.
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: () => true } })
  try {
    flushOnUnload('documents', held.map(d => ({ ...d })))
  } finally {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
  }

  // Another writer deletes z.
  server.state.documents = [doc('a')]
  server.state.__revision += 1

  __resetForTests()
  await hydrateAll()
  assert.deepEqual(server.state.documents.map(d => d.id), ['a'])
})

test('booting offline over a legacy buffer shows it, never overwrites it, and stashes it once the server returns', async () => {
  const server = install(makeServer({ documents: [doc('a')] }))
  const legacy = JSON.stringify([doc('a', 'legacy-edit')])
  store.setItem('mdeditor:pending:documents', legacy)
  server.offline = true
  await hydrateAll()
  assert.equal(peekState('documents', [])[0].content, 'legacy-edit', 'the offline view shows the buffered work')

  await saveState('documents', [doc('a', 'legacy-edit'), doc('new')])
  assert.equal(store.getItem('mdeditor:pending:documents'), legacy, 'a tracked write goes to the tab\'s own slot')

  server.offline = false
  await reconcile()
  await tick()

  assert.ok(stashed.some(s => s.includes('legacy-edit')))
  assert.deepEqual(server.state.documents.map(d => [d.id, d.content]), [['a', 'content-a'], ['new', 'content-new']])
  assert.equal(pendingKeys().length, 0)
})

test('an edit buffered while an earlier save is in flight survives that save\'s success', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))

  // PUT A is applied at once but its response is held until save B has buffered;
  // PUT B reaches the server only after A's response was processed.
  const realFetch = server.fetch
  let putN = 0
  let releaseA
  let aDone
  const gateA = new Promise(r => { releaseA = r })
  const aProcessed = new Promise(r => { aDone = r })
  globalThis.fetch = async (url, init = {}) => {
    if (init.method === 'PUT' && String(url).endsWith('/state/documents')) {
      putN += 1
      if (putN === 1) { const r = await realFetch(url, init); await gateA; setTimeout(aDone, 0); return r }
      if (putN === 2) await aProcessed
    }
    return realFetch(url, init)
  }

  const pA = saveState('documents', [{ ...held[0], content: 'a-1' }, held[1]])
  await new Promise(r => setTimeout(r, 5))
  const pB = saveState('documents', [{ ...held[0], content: 'a-1' }, { ...held[1], content: 'b-typed-during-A' }])
  await new Promise(r => setTimeout(r, 5))
  releaseA()
  await Promise.all([pA, pB])

  const byId = new Map(server.state.documents.map(d => [d.id, d.content]))
  assert.equal(byId.get('b'), 'b-typed-during-A', 'the edit made while save A was in flight survives')
  assert.equal(byId.get('a'), 'a-1')
  assert.equal(server.state.documents.length, 2, 'no spurious local copy')
  assert.equal(pendingKeys().length, 0, 'once both saves landed, no buffer is left behind')
})

test('reconciling the same conflicting buffer twice adds one local copy, not two', async () => {
  const server = install(makeServer({ documents: [doc('x', 'x-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])
  server.offline = true
  await saveState('documents', [{ ...held[0], content: 'x-local' }])
  server.offline = false
  server.state.documents = [doc('x', 'x-restored')]
  server.state.__revision += 1

  // First merge write bounces (another writer), so the buffer survives for a retry.
  const realFetch = server.fetch
  let bounced = false
  globalThis.fetch = async (url, init = {}) => {
    if (!bounced && init.method === 'PUT' && String(url).endsWith('/state/documents')) {
      bounced = true
      server.state.__revision += 1
    }
    return realFetch(url, init)
  }
  await reconcile()
  await reconcile()

  assert.equal(server.state.documents.filter(d => d.content === 'x-local').length, 1)
})

test('an edit whose document someone else changed since keeps both versions', async () => {
  const server = install(makeServer({ documents: [doc('x', 'x-v1')] }))
  await hydrateAll()
  const held = await loadState('documents', [])

  // Edited offline, so the edit is buffered with the base it started from (x-v1).
  server.offline = true
  await saveState('documents', [{ ...held[0], content: 'x-local' }])

  // Meanwhile a restore changes x on the server.
  server.offline = false
  server.state.documents = [doc('x', 'x-restored')]
  server.state.__revision += 1

  await reconcile()

  const docs = server.state.documents
  assert.equal(docs.find(d => d.id === 'x').content, 'x-restored', 'the other writer\'s version is kept')
  const copy = docs.find(d => d.id !== 'x')
  assert.equal(copy?.content, 'x-local', 'the local edit is kept as a separate document')
  assert.match(copy.title, /\(local copy\)$/)
})

test('a 409 on reconcile\'s own write keeps the buffer instead of faking success', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = peekState('documents', [])

  server.offline = true
  await saveState('documents', [{ ...held[0], content: 'a-local' }, held[1]])
  server.offline = false

  // Another tab writes between reconcile's read and its write.
  const realFetch = server.fetch
  let raced = false
  globalThis.fetch = async (url, init = {}) => {
    if (!raced && (init.method === 'PUT') && String(url).endsWith('/state/documents')) {
      raced = true
      server.state.documents = [doc('a', 'a-v1'), doc('b', 'b-other-tab')]
      server.state.__revision += 1
    }
    return realFetch(url, init)
  }

  // The refused merge is not reported as done: it is read and merged again, on top of
  // the newer server state, without dropping to offline.
  const statuses = []
  const off = subscribe(s => statuses.push(s))
  await reconcile()
  off()
  assert.deepEqual(statuses, ['online'], 'contention is not an outage: no second drop to offline')
  const byId = new Map(server.state.documents.map(d => [d.id, d.content]))
  assert.equal(byId.get('a'), 'a-local', 'the offline edit survives')
  assert.equal(byId.get('b'), 'b-other-tab', 'the other tab\'s write survives')
})

// ── Per-tab buffers ─────────────────────────────────────────────────

const withBeacon = fn => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: () => true } })
  try { fn() } finally { if (original) Object.defineProperty(globalThis, 'navigator', original) }
}

// Opus review of a7ec4c3 (2026-11-12), reproduced: with one shared buffer key, tab A's
// next save replaced the buffer of tab B, closed right after an edit whose beacon was
// refused as stale. B's last edit was gone.
test('a tab closed mid-edit keeps its last edit while another tab goes on saving', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  const A = await openTab('close-A')
  const B = await openTab('close-B')
  await A.hydrateAll()
  await B.hydrateAll()
  const heldA = A.peekState('documents', []).map(d => ({ ...d }))
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))

  await A.saveState('documents', [{ ...heldA[0], content: 'a-edit' }, heldA[1]])
  withBeacon(() => B.flushOnUnload('documents', [heldB[0], { ...heldB[1], content: 'b-edit' }]))
  await A.saveState('documents', [{ ...heldA[0], content: 'a-edit-2' }, heldA[1]])

  const C = await openTab('close-C') // the next page load in this profile
  await C.hydrateAll()

  const byId = new Map(server.state.documents.map(d => [d.id, d.content]))
  assert.equal(byId.get('b'), 'b-edit', 'the closed tab\'s last edit survives')
  assert.equal(byId.get('a'), 'a-edit-2')
  assert.equal(server.state.documents.length, 2, 'no spurious local copy')
  assert.equal(pendingKeys().length, 0)
})

test('a tab\'s buffer holds only the documents it changed, so two tabs fit the quota', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'UNEDITED-BODY')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))
  server.offline = true
  await saveState('documents', [{ ...held[0], content: 'a-edit' }, held[1]])

  const [key] = slotKeys()
  assert.ok(store.getItem(key).includes('a-edit'))
  assert.equal(store.getItem(key).includes('UNEDITED-BODY'), false, 'an unedited document is not copied into the buffer')
})

test('a document closed online stays closed when the save bounces off another writer', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('b'), doc('c', 'c-v1')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))

  // Another tab edits c; this tab closes b (kept) and c (changed elsewhere since).
  server.state.documents = [doc('a'), doc('b'), doc('c', 'c-v2')]
  server.state.__revision += 1
  markDeleted('b')
  markDeleted('c')
  await saveState('documents', [held[0]])

  assert.deepEqual(server.state.documents.map(d => [d.id, d.content]), [['a', 'content-a'], ['c', 'c-v2']],
    'b is gone; c, changed by someone else since, is kept')
  assert.equal(pendingKeys().length, 0)
})

test('a slot rewritten by its tab during another tab\'s merge is left for that tab', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  const A = await openTab('rw-A')
  const B = await openTab('rw-B')
  await A.hydrateAll()
  await B.hydrateAll()
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))
  server.offline = true
  await B.saveState('documents', [heldB[0], { ...heldB[1], content: 'b-1' }])
  server.offline = false

  // While A's merge write is in flight, B (still cut off) buffers a newer edit.
  const realFetch = server.fetch
  globalThis.fetch = async (url, init = {}) => {
    if (init.method === 'PUT' && String(url).endsWith('/state/documents')) {
      globalThis.fetch = async (u, i = {}) => (i.method ? realFetch(u, i) : new Response(null, { status: 503 }))
      await B.saveState('documents', [heldB[0], { ...heldB[1], content: 'b-2' }])
      globalThis.fetch = realFetch
    }
    return realFetch(url, init)
  }
  await A.reconcile()

  assert.equal(server.state.documents.find(d => d.id === 'b').content, 'b-1', 'A merged what it read')
  assert.ok(slotKeys().some(k => store.getItem(k).includes('b-2')), 'B\'s newer buffer is not removed')
  await B.reconcile()
  assert.equal(server.state.documents.find(d => d.id === 'b').content, 'b-2')
  assert.equal(server.state.documents.length, 2, 'B\'s edit built on its own earlier one: no local copy')
})

test('a live tab merges a slot another tab left behind once it has sat unchanged', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  // Capture the storage listener and its timer instead of waiting 10 s.
  let onStorage
  const timers = []
  const realTimeout = globalThis.setTimeout
  globalThis.addEventListener = (type, fn) => { if (type === 'storage') onStorage = fn }
  const A = await openTab('live-A')
  delete globalThis.addEventListener
  const B = await openTab('live-B')
  await A.hydrateAll()
  await B.hydrateAll()
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))
  server.state.__revision += 1 // someone wrote since B read, so B's beacon is refused
  withBeacon(() => B.flushOnUnload('documents', [heldB[0], { ...heldB[1], content: 'b-last' }]))

  const [key] = slotKeys()
  globalThis.setTimeout = (fn, ms) => (ms >= 1000 ? timers.push(fn) : realTimeout(fn, ms))
  try {
    onStorage({ key, newValue: store.getItem(key) })
    assert.equal(timers.length, 1)
    timers[0]()
    await new Promise(r => realTimeout(r, 20))
  } finally {
    globalThis.setTimeout = realTimeout
  }

  assert.equal(server.state.documents.find(d => d.id === 'b').content, 'b-last')
  assert.equal(A.peekState('documents', []).find(d => d.id === 'b').content, 'b-last', 'the live tab shows it')
  assert.equal(pendingKeys().length, 0)
})

test('a tracked shared buffer from the previous build is merged as edits, then removed', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a-v1'), doc('b', 'b-v1')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))
  server.offline = true
  await saveState('documents', [{ ...held[0], content: 'a-edit' }, held[1]])
  // Re-shape the buffer as the build before per-tab buffers wrote it: whole list, edit record, owner.
  const [key] = slotKeys()
  const { dirty } = JSON.parse(store.getItem(key))
  store.removeItem(key)
  store.setItem('mdeditor:pending:documents', JSON.stringify([{ ...held[0], content: 'a-edit' }, held[1]]))
  store.setItem('mdeditor:pending:dirtyIds', JSON.stringify(dirty))
  store.setItem('mdeditor:pending:owner', 'gone')
  server.offline = false
  server.state.documents = [doc('a', 'a-v1'), doc('b', 'b-v2')]
  server.state.__revision += 1

  __resetForTests()
  await hydrateAll()

  assert.deepEqual(server.state.documents.map(d => [d.id, d.content]), [['a', 'a-edit'], ['b', 'b-v2']])
  assert.equal(pendingKeys().length, 0)
})
// ── Review of 53b56c0 (Opus, 2026-11-16) ────────────────────────────

test('a document closed offline survives when another tab edited it meanwhile', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('b', 'b-v1')] }))
  const A = await openTab('tomb-A')
  const B = await openTab('tomb-B')
  await A.hydrateAll()
  await B.hydrateAll()
  const heldA = A.peekState('documents', []).map(d => ({ ...d }))
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))
  server.offline = true
  A.markDeleted('b')
  await A.saveState('documents', [heldA[0]])
  withBeacon(() => B.flushOnUnload('documents', [heldB[0], { ...heldB[1], content: 'b-edit-offline' }]))
  server.offline = false
  await A.reconcile()

  assert.equal(server.state.documents.find(d => d.id === 'b')?.content, 'b-edit-offline',
    'an unconditional tombstone used to delete the other tab\'s edit')
})

test('a save queued behind a bounced write is not sent raw over the merge', async () => {
  const server = install(makeServer({ documents: [doc('a', 'a0'), doc('b', 'b0')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))
  // Another tab edits b, so this tab's first PUT bounces; a newer save queues meanwhile.
  server.state.documents = [doc('a', 'a0'), doc('b', 'b-edit')]
  server.state.__revision += 1
  const realFetch = server.fetch
  const seenB = []
  let queued
  globalThis.fetch = async (url, init = {}) => {
    const isPut = init.method === 'PUT' && String(url).endsWith('/state/documents')
    if (isPut && !queued) queued = saveState('documents', [{ ...held[0], content: 'a2' }, held[1]])
    const r = await realFetch(url, init)
    if (isPut && r.ok) seenB.push(server.state.documents.find(d => d.id === 'b').content)
    return r
  }
  await saveState('documents', [{ ...held[0], content: 'a1' }, held[1]])
  await queued

  assert.deepEqual([...new Set(seenB)], ['b-edit'], 'the other tab\'s confirmed edit is never put back to b0')
  assert.equal(server.state.documents.find(d => d.id === 'a').content, 'a2')
})

test('a document created here, saved by an accepted beacon, then closed, stays closed', async () => {
  const server = install(makeServer({ documents: [doc('a')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))
  // The beacon is accepted, but this tab never learns of it.
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { sendBeacon: () => {
    server.state.documents = [doc('a'), doc('n')]
    server.state.__revision += 1
    return true
  } } })
  try { flushOnUnload('documents', [held[0], doc('n')]) } finally { if (original) Object.defineProperty(globalThis, 'navigator', original) }

  markDeleted('n')
  await saveState('documents', [held[0]])

  assert.deepEqual(server.state.documents.map(d => d.id), ['a'])
  assert.equal(pendingKeys().length, 0)
})

test('a closed tab\'s slot recognises its own earlier version that another tab already pushed', async () => {
  const server = install(makeServer({ documents: [doc('a'), doc('b', 'b0')] }))
  const A = await openTab('ver-A')
  const B = await openTab('ver-B')
  await A.hydrateAll()
  await B.hydrateAll()
  const heldB = B.peekState('documents', []).map(d => ({ ...d }))
  server.offline = true
  await B.saveState('documents', [heldB[0], { ...heldB[1], content: 'b1' }])
  server.offline = false
  await A.reconcile() // pushes B's b1
  withBeacon(() => B.flushOnUnload('documents', [heldB[0], { ...heldB[1], content: 'b2' }])) // B types on, then closes
  await A.reconcile()

  assert.deepEqual(server.state.documents.map(d => [d.id, d.content]), [['a', 'content-a'], ['b', 'b2']], 'the latest text wins; no local copy')
})

test('a confirmed version stops counting as this tab\'s own', async () => {
  const server = install(makeServer({ documents: [doc('x', 'V0')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))
  await saveState('documents', [{ ...held[0], content: 'V1' }]) // confirmed
  // Elsewhere: V1 → V2 → back to V1. This tab still shows V1 and edits it... from V2's point of view
  // nothing is lost; but an edit made here on a superseded V2 must not win silently.
  server.state.documents = [doc('x', 'V2')]
  server.state.__revision += 1
  await reconcile()                                            // adopts V2
  server.state.documents = [doc('x', 'V1')]
  server.state.__revision += 1
  await saveState('documents', [{ ...held[0], content: 'V2+A' }])

  assert.equal(server.state.documents.find(d => d.id === 'x').content, 'V1', 'the other writer\'s change stays')
  assert.ok(server.state.documents.some(d => d.content === 'V2+A' && /\(local copy\)$/.test(d.title)))
})

test('buffer-full clears once a buffer write succeeds again', async () => {
  install(makeServer({ documents: [doc('a', 'a-v1')] }))
  await hydrateAll()
  const held = peekState('documents', []).map(d => ({ ...d }))
  const realSet = store.setItem.bind(store)
  store.setItem = (k, v) => { if (isSlot(k)) throw new Error('QuotaExceededError'); realSet(k, v) }
  await saveState('documents', [{ ...held[0], content: 'a-1' }])
  assert.equal(getStatus(), 'buffer-full')
  store.setItem = realSet
  await saveState('documents', [{ ...held[0], content: 'a-2' }])
  assert.equal(getStatus(), 'online')
})