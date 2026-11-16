/**
 * Persistence client for the SQLite sidecar.
 *
 * State lives in a Node/SQLite sidecar reached through the same-origin `/api/db`
 * proxy (Vite in dev, nginx in prod). HTTP is async, so `loadState` returns a
 * Promise and callers hydrate once at startup.
 *
 * ## Why this is more than a fetch wrapper
 *
 * An earlier version treated "the sidecar is unreachable" and "the database is
 * empty" as the same thing: a failed GET produced an empty cache, the editor fell
 * back to its default document, and the next save overwrote the database with it —
 * destroying every document. Persisting `documents` is a DELETE-then-INSERT, so a
 * degraded client could wipe the real data.
 *
 * The invariant that prevents it:
 *
 *   **Never write to the database from a client that has not successfully read it.**
 *
 * Until a `GET /state` succeeds, this module is `offline`: edits are buffered in
 * localStorage (so nothing is lost across a reload or a closed tab) and *nothing*
 * is sent to the server. A heal loop retries in the background; when it succeeds we
 * `reconcile()` — merging buffered edits over the authoritative server state by
 * document id, rather than blindly overwriting it — and resume normal writes.
 */

const DB_BASE = '/api/db'
/**
 * Declared on every documents write; the sidecar refuses other values with 426 so an
 * outdated tab cannot replace documents. Keep equal to STORAGE_PROTOCOL in
 * db-sidecar/server.ts (parity-tested in db-sidecar/state-http.test.mjs).
 */
const STORAGE_PROTOCOL = 2

/** Buffer for writes made while offline. Survives reload/close. */
const PENDING_PREFIX = 'mdeditor:pending:'
/** Tombstone list written by earlier builds; only ever removed now (see markDeleted). */
const TOMBSTONE_KEY = 'mdeditor:pending:deletedIds'
/**
 * Each tab buffers its unconfirmed documents edits under its own key, SLOT_PREFIX + tab
 * id. Tabs of one origin share localStorage: with one shared key, a tab that kept
 * saving overwrote the last edit of a tab closed mid-save.
 */
const SLOT_PREFIX = 'mdeditor:pending:documents:'
/** The shared documents buffer and its edit record, as written by earlier builds; still merged, never written. */
const SHARED_DOCS_KEY = 'mdeditor:pending:documents'
const SHARED_DIRTY_KEY = 'mdeditor:pending:dirtyIds'
/** A slot another tab left unchanged this long belongs to a closed or stuck tab; a live tab then merges it. */
const STALE_SLOT_MS = 10_000
/** localStorage stash written by an earlier build of this module; migrated to IndexedDB on hydrate (see stashRecovered). */
const RECOVERED_KEY = 'mdeditor:recovered-buffer'

/** Legacy pre-sidecar localStorage keys, imported once. */
const LEGACY_PREFIX = 'mdeditor:'
const LEGACY_KEYS = ['documents', 'activeDocId', 'isExpanded', 'userSettings']

const HEAL_MIN_MS = 1_000
const HEAL_MAX_MS = 30_000

export type StorageStatus = 'connecting' | 'online' | 'offline' | 'buffer-full'

interface PersistedDocument {
  id: string
  [key: string]: unknown
}

let cache: Record<string, unknown> = {}
let hydrateOk = false
let status: StorageStatus = 'connecting'
let hydratePromise: Promise<Record<string, unknown>> | null = null
let healTimer: ReturnType<typeof setTimeout> | null = null
let healDelay = HEAL_MIN_MS
/** Guards reconcile() against re-entry: it writes, and a rejected write re-reads. */
let reconciling = false
/** Server revision of the document set we last read. Echoed on every write. */
let serverRevision = 0
/** Bumped whenever `cache` is wholesale replaced, so React can re-adopt it. */
let revision = 0
/** Each document as last read from or confirmed by the server, JSON by id: the base for dirty tracking. */
let baseDocs = new Map<string, string>()
/** Ids in the order the server last confirmed, so saving an unchanged list can be skipped. */
let baseOrder: string[] = []
/**
 * One tab's unconfirmed documents edits, as buffered. Only the changed documents are
 * kept: whole lists (~3.7 M characters live) from two tabs would exceed the ~5 M
 * localStorage quota.
 */
interface Slot {
  /** The tab's full id order. */
  order: string[]
  /** The documents the tab created or edited (the ids in `dirty`). */
  docs: PersistedDocument[]
  /** id → fingerprint of the server copy the edit started from ('' = created here). */
  dirty: Record<string, string>
  /** id → fingerprint of the server copy the tab removed ('' = created here). */
  deleted: Record<string, string>
  /** id → fingerprints of every version the tab buffered since its last confirmed save (see ownVersions). */
  versions?: Record<string, string[]>
}
/**
 * This tab's latest unconfirmed documents list and its edit record. A merge uses this
 * in-memory copy for the tab's own edits, so they survive a failed buffer write.
 */
let inflight: { docs: PersistedDocument[]; dirty: Record<string, string>; deleted: Record<string, string> } | null = null
const OWN_SLOT = SLOT_PREFIX + Math.random().toString(36).slice(2)
/**
 * Documents the user closed in this tab: id → fingerprint of the server copy at that
 * moment. This is the only delete signal: a list that merely lacks a document (a
 * partial or superseded view) deletes nothing.
 */
let closed: Record<string, string> = {}
/**
 * Fingerprints of every version of a document this tab buffered since the server last
 * confirmed it. Another tab may merge this tab's slot and push one of them, and an
 * unload beacon may be accepted without this tab learning of it; finding such a version
 * on the server is then this tab's own edit arriving early, not someone else's change.
 * Cleared on confirmation, or a long-saved version would count as "own" for ever.
 */
let ownVersions = new Map<string, Set<string>>()

function toSlot(own: NonNullable<typeof inflight>): Slot {
  const versions: Record<string, string[]> = {}
  for (const id of [...Object.keys(own.dirty), ...Object.keys(own.deleted)]) {
    const mine = ownVersions.get(id)
    if (mine) versions[id] = [...mine]
  }
  return { order: own.docs.map(d => d.id), docs: own.docs.filter(d => d.id in own.dirty), dirty: own.dirty, deleted: own.deleted, versions }
}

/** The server confirmed this tab's latest list (or it equals what the server holds): nothing is pending. */
function confirmOwn(): void {
  inflight = null
  ownVersions = new Map()
  clearBufferedKey('documents')
}

/** Key-order-independent serialization: the host rebuilds documents with spreads, so property order is not a signal. */
function docKey(d: PersistedDocument): string {
  return JSON.stringify(d, Object.keys(d).sort())
}

/** cyrb53 string hash, hex. Sync and tiny; collisions only risk a spurious "(local copy)", never a lost edit being taken as unchanged in practice. */
function fingerprint(s: string): string {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16)
}

function setBaseDocs(docs: unknown): void {
  if (!Array.isArray(docs)) return
  baseDocs = new Map((docs as PersistedDocument[]).map(d => [d.id, docKey(d)]))
  baseOrder = (docs as PersistedDocument[]).map(d => d.id)
}

/** True when `docs` is exactly what the server last confirmed (same order, same content). */
function sameAsBase(docs: PersistedDocument[]): boolean {
  return docs.length === baseOrder.length &&
    docs.every((d, i) => d.id === baseOrder[i] && baseDocs.get(d.id) === docKey(d))
}

const listeners = new Set<(s: StorageStatus) => void>()
const stateListeners = new Set<() => void>()

// ── Status ──────────────────────────────────────────────────────────

export function getStatus(): StorageStatus {
  return status
}

/**
 * Reset all module state. Test-only.
 *
 * This module is a singleton by design (one cache, one heal timer per tab), so
 * `node --test` cases need a way back to a clean slate between scenarios.
 */
export function __resetForTests(): void {
  if (healTimer !== null) clearTimeout(healTimer)
  cache = {}
  hydrateOk = false
  status = 'connecting'
  hydratePromise = null
  healTimer = null
  healDelay = HEAL_MIN_MS
  reconciling = false
  serverRevision = 0
  revision = 0
  baseDocs = new Map()
  baseOrder = []
  inflight = null
  closed = {}
  ownVersions = new Map()
  queuedDocs = null
  docLaneBusy = false
  bufferSeq = 0
  listeners.clear()
  stateListeners.clear()
}

/** Subscribe to status changes. Returns an unsubscribe function. */
export function subscribe(listener: (s: StorageStatus) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Called by the health stream when the sidecar vanishes between writes. */
export function markSidecarOffline(): void {
  if (!hydrateOk && status === 'offline') return
  hydrateOk = false
  setStatus('offline')
  startHealing()
}

/** Called by the health stream when the sidecar is reachable again. */
export function markSidecarOnline(): void {
  if (!hydrateOk) startHealing()
}

function setStatus(next: StorageStatus): void {
  if (status === next) return
  status = next
  for (const listener of listeners) listener(next)
}

// ── State revision ──────────────────────────────────────────────────
//
// Re-adopting merged state used to be driven off the status edge into `online`.
// That is wrong: `setStatus` is a no-op when the status is unchanged, so a
// reconcile triggered by a 409 while already `online` updated `cache` silently.
// React kept its pre-merge list and the next edit pushed that stale list straight
// back over the server — deleting whatever the merge had just recovered.
//
// The revision is independent of status: any wholesale replacement of `cache`
// bumps it and notifies, whether or not connectivity changed.

/** Monotonic counter, for `useSyncExternalStore`. */
export function getStateRevision(): number {
  return revision
}

/** Subscribe to wholesale cache replacements. Returns an unsubscribe function. */
export function subscribeToState(listener: () => void): () => void {
  stateListeners.add(listener)
  return () => stateListeners.delete(listener)
}

/** Synchronous read of the live cache. Valid only after hydration. */
export function peekState<T>(key: string, fallback: T): T {
  return key in cache && cache[key] != null ? (cache[key] as T) : fallback
}

function publishState(next: Record<string, unknown>): void {
  cache = next
  serverRevision = typeof next.__revision === 'number' ? next.__revision : serverRevision
  setBaseDocs(next.documents)
  revision += 1
  for (const listener of stateListeners) listener()
}

// ── Offline buffer (localStorage) ───────────────────────────────────

/**
 * Keep an untracked (older client's) buffer for manual recovery, in IndexedDB: a stash
 * in localStorage would share the ~5 M-character origin quota with the ~3.7 M-character
 * documents buffer and make every buffer write fail. Database `mdeditor-recovery`,
 * store `buffers`, key = ISO time. Best effort; never blocks the caller.
 */
function stashRecovered(raw: string): void {
  try {
    const req = indexedDB.open('mdeditor-recovery', 1)
    req.onupgradeneeded = () => { req.result.createObjectStore('buffers') }
    req.onsuccess = () => {
      const db = req.result
      const tx = db.transaction('buffers', 'readwrite')
      tx.objectStore('buffers').put(raw, new Date().toISOString())
      tx.oncomplete = () => db.close()
    }
  } catch {
    // No IndexedDB (plain Node, locked-down browser): nothing more we can do safely.
  }
}

/** Earlier builds stashed into localStorage; move such a stash to IndexedDB to free the quota. */
function migrateLocalStash(): void {
  try {
    const raw = localStorage.getItem(RECOVERED_KEY)
    if (raw === null) return
    stashRecovered(raw)
    localStorage.removeItem(RECOVERED_KEY)
  } catch {
    // Best effort.
  }
}

/** Bumped on every documents buffer write, so an older save's success cannot clear a newer buffer. */
let bufferSeq = 0

/** `recomputeDirty`: rebuild the dirty record from scratch against the current base. */
function bufferWrite(key: string, value: unknown, recomputeDirty = false): void {
  try {
    if (key === 'documents' && Array.isArray(value)) {
      bufferSeq += 1
      const list = value as PersistedDocument[]
      // Keep the first base per id: later edits build on it until a save is confirmed.
      const dirty = recomputeDirty || !inflight ? {} : { ...inflight.dirty }
      const deleted = recomputeDirty || !inflight ? {} : { ...inflight.deleted }
      const ids = new Set(list.map(d => d.id))
      if (recomputeDirty) ownVersions = new Map()
      for (const d of list) {
        delete deleted[d.id]
        const base = baseDocs.get(d.id)
        const key = docKey(d)
        if (base !== key && !(d.id in dirty)) dirty[d.id] = base === undefined ? '' : fingerprint(base)
        if (d.id in dirty) ownVersions.set(d.id, (ownVersions.get(d.id) ?? new Set()).add(fingerprint(key)))
      }
      for (const id of Object.keys(dirty)) if (!ids.has(id)) delete dirty[id]
      for (const [id, base] of Object.entries(closed)) {
        if (!baseDocs.has(id) && !ownVersions.has(id)) delete closed[id]
        else if (!ids.has(id) && !(id in deleted)) deleted[id] = base
      }
      // Memory first: a quota failure below must not lose the edit while the tab lives.
      // The slot is one value, so a failed write leaves the previous, consistent one.
      inflight = { docs: list, dirty, deleted }
      localStorage.setItem(OWN_SLOT, JSON.stringify(toSlot(inflight)))
    } else {
      localStorage.setItem(PENDING_PREFIX + key, JSON.stringify(value))
    }
    // The backup works again (e.g. a smaller write after a quota failure).
    if (status === 'buffer-full') setStatus(hydrateOk ? 'online' : 'offline')
  } catch {
    // Quota exceeded — the user must know their work is no longer being captured.
    setStatus('buffer-full')
  }
}

function bufferRead(key: string): unknown | undefined {
  try {
    const raw = localStorage.getItem(PENDING_PREFIX + key)
    return raw === null ? undefined : JSON.parse(raw)
  } catch {
    return undefined
  }
}

/**
 * Every buffered documents edit except this tab's live one: other tabs' slots, a slot a
 * previous page load of this tab left, and an earlier build's shared buffer. `raw` maps
 * each key to the text read, so a slot is removed later only if nobody rewrote it.
 * `untracked` is a shared buffer without an edit record (see doReconcile).
 */
function readForeignSlots(): { slots: Slot[]; raw: Map<string, string>; untracked: string | null } {
  const slots: Slot[] = []
  const raw = new Map<string, string>()
  let untracked: string | null = null
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(SLOT_PREFIX) || (key === OWN_SLOT && inflight)) continue
      const text = localStorage.getItem(key)
      if (text === null) continue
      raw.set(key, text)
      try { slots.push(JSON.parse(text) as Slot) } catch { /* unreadable: removed with the rest */ }
    }
    const shared = localStorage.getItem(SHARED_DOCS_KEY)
    if (shared !== null) {
      raw.set(SHARED_DOCS_KEY, shared)
      const dirty = bufferRead('dirtyIds') as Record<string, string> | undefined
      const list = JSON.parse(shared) as PersistedDocument[]
      if (dirty === undefined) untracked = shared
      else slots.push({ order: list.map(d => d.id), docs: list.filter(d => d.id in dirty), dirty, deleted: {} })
    }
  } catch {
    // No localStorage, or an unreadable shared buffer: nothing to merge.
  }
  return { slots, raw, untracked }
}

// A slot another tab leaves behind (closed mid-save, its unload beacon refused as stale)
// would otherwise wait for the next page load. A live tab merges it once it has sat
// unchanged: a working tab clears or rewrites its slot within seconds.
function watchSlot(key: string, text: string): void {
  setTimeout(() => {
    try { if (localStorage.getItem(key) !== text) return } catch { return }
    if (!hydrateOk || docLaneBusy || reconciling) { watchSlot(key, text); return }
    void reconcile()
  }, STALE_SLOT_MS)
}
if (typeof addEventListener === 'function') {
  addEventListener('storage', (e: StorageEvent) => {
    if (e.key?.startsWith(SLOT_PREFIX) && e.key !== OWN_SLOT && e.newValue !== null) watchSlot(e.key, e.newValue)
  })
}

/**
 * Record a document the user closed, so a merge cannot resurrect it.
 *
 * The close is noted with the server copy it applied to, and the next buffered list
 * carries it (see `closed`); a merge then drops the document only if nobody changed it
 * since. A document this tab created (no server copy known) is matched by its own
 * buffered versions instead.
 *
 * Earlier builds kept a shared, unconditional tombstone list for offline deletes. It
 * deleted a document another tab had edited meanwhile, so it is no longer written or
 * applied; a leftover list is removed on hydrate.
 */
export function markDeleted(id: string): void {
  const base = baseDocs.get(id)
  if (base !== undefined) closed[id] = fingerprint(base)
  else if (ownVersions.has(id)) closed[id] = ''
}

function clearTombstones(): void {
  try {
    localStorage.removeItem(TOMBSTONE_KEY)
  } catch {
    // Best-effort.
  }
}
// ── Hydration ───────────────────────────────────────────────────────

/**
 * Fetch every persisted key in one request. Single-flight: concurrent callers
 * share the fetch. On failure we go `offline` and start healing — we do NOT
 * pretend the database is empty.
 */
export function hydrateAll(): Promise<Record<string, unknown>> {
  if (!hydratePromise) hydratePromise = doHydrate()
  return hydratePromise
}

async function doHydrate(): Promise<Record<string, unknown>> {
  migrateLocalStash()
  const server = await fetchState()

  if (server === null) {
    // Unreachable. Fall back to whatever we buffered locally so the editor still
    // shows the user's work, but stay offline: no writes until we can read.
    hydrateOk = false
    publishState(restoreFromBuffer())
    setStatus('offline')
    startHealing()
    return cache
  }

  hydrateOk = true
  publishState(server)
  setStatus('online')

  // Tombstones are an offline-only construct (see markDeleted). Any set surviving
  // into a successful hydrate is stale — from a previous session, possibly weeks
  // old — and applying it would delete live documents at the next reconcile.
  clearTombstones()

  // A buffer left over from a previous offline session must be merged in, not dropped.
  if (hasBufferedWrites()) await reconcile()
  await migrateLegacyLocalStorage(cache)

  return cache
}

/** GET /state, or null if the sidecar could not be reached. */
async function fetchState(): Promise<Record<string, unknown> | null> {
  try {
    const resp = await fetch(`${DB_BASE}/state`)
    if (!resp.ok) return null
    return (await resp.json()) as Record<string, unknown>
  } catch {
    return null
  }
}

/** Rebuild an in-memory view from the offline buffer (used when the server is down). */
function restoreFromBuffer(): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of LEGACY_KEYS) {
    if (key === 'documents') continue
    const buffered = bufferRead(key)
    if (buffered !== undefined) out[key] = buffered
  }
  // Documents: an earlier build's whole list, overlaid with every tab's buffered edits.
  const { slots, untracked } = readForeignSlots()
  const docs = new Map<string, PersistedDocument>()
  try { for (const d of JSON.parse(untracked ?? '[]') as PersistedDocument[]) docs.set(d.id, d) } catch { /* unreadable */ }
  for (const slot of slots) for (const d of slot.docs) docs.set(d.id, d)
  if (docs.size > 0) out.documents = [...docs.values()]
  return out
}

function hasBufferedWrites(): boolean {
  try {
    return Object.keys(localStorage).some(k => k.startsWith(PENDING_PREFIX))
  } catch {
    return false
  }
}

// ── Reads / writes ──────────────────────────────────────────────────

export async function loadState<T>(key: string, fallback: T): Promise<T> {
  // Await the initial hydration, but read from the live `cache` afterwards rather
  // than from the value that promise resolved with: `hydrateAll` is memoized, while
  // reconcile() replaces `cache` with a freshly merged object. Reading the resolved
  // value would hand callers the pre-heal snapshot.
  await hydrateAll()
  return key in cache && cache[key] != null ? (cache[key] as T) : fallback
}

/**
 * Persist one key. Always buffers locally first, so a crash or a closed tab cannot
 * lose the write. Only reaches the database when we have successfully read it
 * (`hydrateOk`) — otherwise we would risk overwriting good data with a degraded view.
 */
export async function saveState(key: string, value: unknown): Promise<void> {
  cache[key] = value
  bufferWrite(key, value)
  const seq = bufferSeq

  if (!hydrateOk) {
    startHealing()
    return
  }

  if (key !== 'documents') {
    await writeKey(key, value, seq)
    return
  }

  // One documents write in flight per tab. A save arriving meanwhile is already
  // buffered above; the lane sends only the latest one, after the current write, with
  // the revision that write returned. Overlapping writes from one tab used to 409
  // against each other and loop (a 3.8 MB PUT takes ~2.3 s; the host debounces 500 ms).
  queuedDocs = { value, seq }
  if (docLaneBusy) return
  docLaneBusy = true
  try {
    while (queuedDocs !== null && hydrateOk) {
      const next = queuedDocs
      queuedDocs = null
      await writeKey('documents', next.value, next.seq)
    }
  } finally {
    docLaneBusy = false
  }
}

/** Latest documents save waiting for the lane, with the buffer sequence it was written under. */
let queuedDocs: { value: unknown; seq: number } | null = null
let docLaneBusy = false

async function writeKey(key: string, value: unknown, seq: number): Promise<void> {
  // Nothing to send: the list is exactly what the server last confirmed (typically the
  // host re-saving a list it just adopted). Writing it anyway bumps the revision and
  // makes every other open tab's next save bounce, which they answer the same way:
  // two tabs used to ping-pong 409s forever.
  // Not skipped while a close is pending: the list can equal the base and the server
  // still hold the closed document (created here, saved by an unload beacon).
  if (key === 'documents' && Array.isArray(value) && sameAsBase(value as PersistedDocument[]) &&
      Object.keys(inflight?.deleted ?? {}).length === 0) {
    if (seq === bufferSeq) confirmOwn()
    return
  }

  const ok = await putState(key, value)
  if (ok) {
    if (key !== 'documents') {
      clearBufferedKey(key)
    } else if (seq === bufferSeq) {
      confirmOwn()
    } else if (inflight) {
      // A newer save buffered while this one was in flight. Keep it, and re-derive its
      // dirty record against the base this write just confirmed.
      bufferWrite('documents', inflight.docs, true)
      // Nothing differs from the confirmed base: the buffer adds nothing, drop it.
      if (sameAsBase(inflight.docs)) confirmOwn()
    }
  } else if (mergeConflict && reconciling) {
    // Bounced while a merge is running and about to repeat: that merge reads this tab's
    // buffered list again. Not an outage.
  } else {
    // Lost the server mid-session. Keep the buffered copy and heal.
    hydrateOk = false
    setStatus('offline')
    startHealing()
  }
}

export async function removeState(key: string): Promise<void> {
  delete cache[key]
  clearBufferedKey(key)
  if (!hydrateOk) return
  try {
    await fetch(`${DB_BASE}/state/${encodeURIComponent(key)}`, { method: 'DELETE' })
  } catch {
    hydrateOk = false
    setStatus('offline')
    startHealing()
  }
}

/** PUT one key. Returns false when the sidecar is unreachable or rejected the write. */
async function putState(key: string, value: unknown): Promise<boolean> {
  try {
    // Echo the revision we last read. The server rejects the write if anyone else
    // has written since — the other tab's documents are not ours to delete.
    const body =
      key === 'documents' ? { value, revision: serverRevision, client: STORAGE_PROTOCOL } : { value }
    const resp = await fetch(`${DB_BASE}/state/${encodeURIComponent(key)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (resp.ok) {
      const parsed = (await resp.json().catch(() => null)) as { revision?: number } | null
      if (typeof parsed?.revision === 'number') serverRevision = parsed.revision
      if (key === 'documents') setBaseDocs(value)
      return true
    }
    if (resp.status === 409) {
      // The server refused the write: either unsafe (empty `documents` against a
      // non-empty table) or built on a stale revision (another tab wrote first).
      // Either way our view is the degraded one, so re-read and merge instead of
      // retrying. reconcile() itself writes, so it is re-entry guarded — without
      // that a persistently-rejected write would recurse forever.
      // Inside reconcile's own write, the guard would make reconcile() return at once;
      // reporting success then would let the caller drop a buffer the server never took.
      if (reconciling) { mergeConflict = true; return false }
      console.warn('[storage] write rejected (409); re-reading and merging server state')
      await reconcile()
      return hydrateOk
    }
    return false
  } catch {
    return false
  }
}

function clearBufferedKey(key: string): void {
  try {
    localStorage.removeItem(key === 'documents' ? OWN_SLOT : PENDING_PREFIX + key)
  } catch {
    // Ignore.
  }
}

// ── Healing ─────────────────────────────────────────────────────────

/** Retry the sidecar with backoff until it answers, then reconcile and resume writes. */
function startHealing(): void {
  if (healTimer !== null) return

  const attempt = async (): Promise<void> => {
    healTimer = null
    const server = await fetchState()

    if (server === null) {
      healDelay = Math.min(healDelay * 2, HEAL_MAX_MS)
      healTimer = setTimeout(() => void attempt(), healDelay)
      return
    }

    // No publishState(server) here: React would adopt the server list and its debounced
    // save could PUT it and drop the buffer before reconcile reads it. doReconcile does
    // its own read, merge and publish.
    healDelay = HEAL_MIN_MS
    await reconcile()
  }

  healTimer = setTimeout(() => void attempt(), healDelay)
}

/**
 * Merge buffered offline edits over the authoritative server state.
 *
 * This is the safety-critical step. A client that was offline may hold a partial or
 * default view of the world, so we must never push it wholesale. Instead the server
 * is the base and buffered edits are layered on top **per document id**: locally
 * edited documents win, documents that only exist on the server are preserved, and
 * documents the user deleted offline stay deleted (via tombstones).
 */
export async function reconcile(): Promise<void> {
  if (reconciling) return
  reconciling = true
  try {
    // Someone else wrote between the merge's read and its write: read and merge again.
    // That is contention, not an outage; only repeated losses fall back to the heal loop.
    for (let attempt = 0; attempt < 3; attempt++) {
      mergeConflict = false
      await doReconcile()
      if (!mergeConflict) return
    }
    hydrateOk = false
    setStatus('offline')
    startHealing()
  } finally {
    reconciling = false
  }
}

/** Set when the merge's own write was refused as stale (409). */
let mergeConflict = false

async function doReconcile(): Promise<void> {
  const server = await fetchState()
  if (server === null) {
    hydrateOk = false
    setStatus('offline')
    startHealing()
    return
  }

  const merged: Record<string, unknown> = { ...server }

  const serverDocs = (server.documents as PersistedDocument[] | undefined) ?? []
  // Layers of buffered edits, applied in order: what other tabs and earlier page loads
  // left behind first, this tab's own unconfirmed list last.
  const own = inflight
  const foreign = readForeignSlots()
  const ownLayer = own ? toSlot(own) : null
  const layers = ownLayer ? [...foreign.slots, ownLayer] : foreign.slots
  // A shared buffer without an edit record came from an older client. It cannot tell an
  // edit from a stale copy, so it changes nothing; its raw text is stashed below.
  const legacyBuffer = foreign.untracked
  if (legacyBuffer !== null) console.warn('[storage] buffered documents carry no edit tracking; keeping the server state and stashing the buffer')

  if (layers.length > 0) {
    const byId = new Map<string, PersistedDocument>()
    const conflicts = new Map<string, PersistedDocument>()
    for (const doc of serverDocs) byId.set(doc.id, doc)
    // Three-way rule per id, against the result so far. A document it lacks was created
    // in that tab (or edited there and deleted elsewhere): keep it. An edited one wins
    // only if the result still holds the copy the edit started from; otherwise someone
    // else changed it too, so keep theirs and add ours as a separate "(local copy)".
    // A removed one goes only if nobody changed it since. Documents a tab did not touch
    // are not in its slot: the server copy stands, and one deleted elsewhere stays gone.
    for (const layer of layers) {
      // The copy the edit started from, or an earlier version of the same tab's edit.
      const isBase = (id: string, key: string, base: string): boolean => {
        const fp = fingerprint(key)
        return fp === base || layer.versions?.[id]?.includes(fp) === true
      }
      for (const [id, base] of Object.entries(layer.deleted ?? {})) {
        const current = byId.get(id)
        if (current && isBase(id, docKey(current), base)) byId.delete(id)
      }
      for (const local of layer.docs) {
        if (!(local.id in layer.dirty)) continue
        const current = byId.get(local.id)
        if (!current) { byId.set(local.id, local); continue }
        const currentKey = docKey(current)
        const localKey = docKey(local)
        if (currentKey === localKey) continue
        if (isBase(local.id, currentKey, layer.dirty[local.id])) { byId.set(local.id, local); continue }
        // Id derived from content, so a repeated reconcile of the same buffer adds one copy, not two.
        const copyId = `${local.id}-local-${fingerprint(localKey)}`
        if (!byId.has(copyId)) conflicts.set(copyId, { ...local, filePath: undefined, persistedToFileSystem: false, id: copyId, title: `${String(local.title ?? '')} (local copy)` })
      }
    }

    // This tab's ordering first (the one the user sees), then the server's, then what
    // only other tabs' slots hold. A slot left behind never re-orders the server's list.
    const ordered: PersistedDocument[] = []
    const seen = new Set<string>()
    for (const id of [...(own?.docs ?? []).map(d => d.id), ...serverDocs.map(d => d.id), ...foreign.slots.flatMap(l => l.order)]) {
      const winner = byId.get(id)
      if (winner && !seen.has(id)) { ordered.push(winner); seen.add(id) }
    }
    merged.documents = [...ordered, ...conflicts.values()]
  }
  // Scalar keys: a buffered value is a newer user intent than the server's, unless the
  // buffer came from an older client (untracked documents): its scalars are as stale
  // as its list, so the server's stand.
  for (const key of legacyBuffer !== null ? [] : ['activeDocId', 'isExpanded', 'userSettings']) {
    const buffered = bufferRead(key)
    if (buffered !== undefined) merged[key] = buffered
  }

  hydrateOk = true
  // Publish BEFORE pushing: `serverRevision` must come from this read, or the
  // write below is itself stale and bounces off the guard forever. Publishing also
  // notifies React so it adopts the merged list instead of re-sending its own.
  publishState(merged)
  // The base is what the server holds, not the merge it has not accepted yet; a
  // successful PUT below moves it to the merged list.
  setBaseDocs(server.documents ?? [])

  // Push the merged result back, then drop the buffer. Skip keys the merge left equal
  // to the server: a no-op write still bumps the revision and bounces other tabs.
  for (const key of LEGACY_KEYS) {
    if (merged[key] === undefined) continue
    if (JSON.stringify(merged[key]) === JSON.stringify(server[key])) {
      if (key === 'documents') setBaseDocs(merged[key])
      continue
    }
    const ok = await putState(key, merged[key])
    if (!ok) {
      if (mergeConflict) return
      hydrateOk = false
      setStatus('offline')
      startHealing()
      return
    }
  }

  // The server now holds every merged edit. Drop each foreign slot unless its tab rewrote
  // it meanwhile, and this tab's own unless it buffered a newer list during the merge.
  try {
    for (const [key, text] of foreign.raw) if (localStorage.getItem(key) === text) localStorage.removeItem(key)
    if (localStorage.getItem(SHARED_DOCS_KEY) === null) {
      localStorage.removeItem(SHARED_DIRTY_KEY)
      localStorage.removeItem(PENDING_PREFIX + 'owner')
    }
  } catch {
    // The buffer is advisory once the server holds the merge.
  }
  if (own && inflight === own) {
    confirmOwn()
    // A save queued for the lane is this same list, now merged and pushed; sending it
    // raw would put the pre-merge list back over the merge.
    queuedDocs = null
  }
  for (const key of ['activeDocId', 'isExpanded', 'userSettings']) clearBufferedKey(key)
  clearTombstones()
  // An older client's buffer may hold an unsaved edit we could not identify. Keep it
  // outside the pending namespace (never replayed) so nothing is silently destroyed.
  if (legacyBuffer !== null) stashRecovered(legacyBuffer)
  setStatus('online')
}

// ── Legacy import ───────────────────────────────────────────────────

/**
 * One-time import of pre-sidecar `mdeditor:<key>` localStorage values. Only runs
 * against a database we successfully read (guaranteed by the caller), and only
 * seeds keys the database does not already have — it must never overwrite live data.
 */
async function migrateLegacyLocalStorage(current: Record<string, unknown>): Promise<void> {
  if (typeof localStorage === 'undefined') return
  for (const key of LEGACY_KEYS) {
    if (key in current) continue
    const raw = localStorage.getItem(LEGACY_PREFIX + key)
    if (raw === null) continue
    try {
      const value = JSON.parse(raw)
      current[key] = value
      await saveState(key, value)
    } catch {
      // Skip unparseable legacy values.
    }
  }
}

/**
 * Flush a value synchronously on page hide. `fetch` is unreliable during unload, so
 * we use sendBeacon; the localStorage buffer is the backstop if even that is dropped.
 */
export function flushOnUnload(key: string, value: unknown): void {
  // Unchanged since this tab last loaded or saved it: nothing to flush. Buffering it
  // anyway would leave a possibly stale view in localStorage (the beacon below is
  // refused when another tab has written since), and the next page load in this
  // profile would merge it over the server with "local wins" — reverting the newer
  // write, e.g. a renamed tab.
  if (hydrateOk && cache[key] === value) return
  bufferWrite(key, value)
  if (!hydrateOk) return
  try {
    // Same revision guard as putState: a stale tab going hidden must not overwrite
    // documents another tab has written since.
    const body = key === 'documents' ? { value, revision: serverRevision, client: STORAGE_PROTOCOL } : { value }
    const blob = new Blob([JSON.stringify(body)], { type: 'application/json' })
    navigator.sendBeacon(`${DB_BASE}/state/${encodeURIComponent(key)}`, blob)
  } catch {
    // Buffered above; it will sync on next load.
  }
}
