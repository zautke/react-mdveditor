# Doctype Plugin Hardening (DTP-001) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix findings F-1..F-9 of the doctype plugin public API spec so the host never branches on `kind` and the registry validates what it registers.

**Architecture:** The plugin contract (`types.ts`) gains two required fields (`chipCode`, `group`) and two optional hooks (`canUseCanvas`, `ingest`); the registry (`registry.ts`) validates priority ties and extension overlap at `register()`, strips the longest matching extension, and takes its fallback kind from a module constant; the host (`EditorWithProview.tsx`) drops its kind maps and literals and calls the plugin hooks generically. A node:test suite pins every registry behaviour.

**Tech Stack:** TypeScript 5, React 19, Vite, `node --test --experimental-strip-types` (Node 24), eslint zero-warning, pnpm.

**Spec:** `docs/document-type-plugin-api.md` on branch `docs/doctype-plugin-public-api` (PR #7, commit `b910982`); kb mirror `projects/mdeditor/mdeditor-document-type-plugin-system-public-api-specification-sso-t-mirror`. Findings table is spec § 8.

## Simplicity rule (user directive 2026-11-10)

The plugin pattern is simple: a plugin object, a map, a sorted array. Every task ships the smallest diff that makes its test pass. No helpers that wrap one call, no abstractions with one implementation, no new files beyond `registry.test.mjs`. Reviewers (opus) reject additions that are not required by a finding F-1..F-9.

## Global Constraints

- adagio runs every command through the PowerShell tool; never Bash.
- `pnpm` only. Gates before every commit: `pnpm typecheck` exit 0, `pnpm lint` exit 0 (`--max-warnings 0`), `pnpm test` all pass.
- Tests are `node --test --experimental-strip-types` `.mjs` files importing `.ts` directly (see `src/lib/document-types/plugins/react-text.test.mjs`). Register new test files in `package.json` `test:preview`.
- Persisted `kind` strings are a forever-stable namespace (spec § 9): no kind renamed, none removed.
- Built-in priorities are contract (spec § 3.1): only `json` changes, 8 → 7, per F-1.
- No new dependencies. No new files outside `src/lib/document-types/` except the plan and test registration.
- Commits: Conventional Commits with scope, adagio git identity, trailers `Co-Authored-By: Claude Fable 5.1 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_013S7eHd5oivYQuzeyvd6UUw`. Push every commit to `origin/fix/doctype-plugin-hardening` (draft PR into `development`).
- Release protocol: after all tasks, containers rebuilt, live click/type exercise in Chrome Profile 2 with screenshots, console gate, kb run ledger entry. Unit tests are preconditions, never proof.

## Review Focus

1. A document persisted with a `kind` no plugin registers (plugin removed) must still render as Markdown and show chip `MD` — Task 6 test `get() falls back to the configured fallback kind`.
2. A filename with no known extension (`notes.txt`) must keep its full name as the title and detect by content — Task 3 test `stripExtension leaves unknown extensions`.
3. Dropping `https://…` text must still open the URL modal / auto-fetch path, not become a Markdown document — Task 5 keeps `isHttpUrl` gate inside `urlPlugin.ingest`; Task 5 test `url ingest hook claims http(s) text only`.
4. Pasting valid Excalidraw JSON into a Markdown tab must switch to the canvas shell only when the scene parses — Task 4 test `canUseCanvas false for malformed excalidraw`.
5. Two plugins claiming the same extension must warn once at registration and keep the higher-priority owner — Task 2 test `register warns on extension overlap`.

---

### Task 1: Registry test harness + F-9 baseline

**Files:**
- Create: `src/lib/document-types/registry.test.mjs`
- Modify: `package.json` (`test:preview` script: add `src/lib/document-types/registry.test.mjs` after `react-text.test.mjs`)

**Interfaces:**
- Consumes: `register`, `detect`, `get`, `all`, `allExtensions`, `getByExtension`, `stripExtension`, `_reset` from `../registry.ts` (existing).
- Produces: helper `function fake(kind, priority, fileExtensions = [], extra = {})` returning a minimal plugin object `{ kind, label: kind, priority, detect: () => false, fileExtensions, ...extra }`; every later task adds tests to this file.

- [ ] **Step 1: Write the baseline tests**

```js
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
```

- [ ] **Step 2: Run the file; expect PASS (these pin current behaviour)**

Run: `node --test --experimental-strip-types src/lib/document-types/registry.test.mjs`
Expected: 4 passing.

- [ ] **Step 3: Register the file in `package.json` `test:preview`; run `pnpm test:preview`**

Expected: all pass, new file included in the summary. Then run once with `node --test --test-randomize --experimental-strip-types src/lib/document-types/registry.test.mjs` to prove the `beforeEach` reset isolates tests (SOTA note § 3).

- [ ] **Step 4: Commit**

`test(document-types): add registry test suite baseline (F-9)`

---

### Task 2: Registration validation — F-1 priority tie, F-7 extension overlap

**Files:**
- Modify: `src/lib/document-types/registry.ts:29-37` (`register`)
- Modify: `src/lib/document-types/plugins/json.ts:29` (`priority: 8` → `priority: 7`)
- Test: `src/lib/document-types/registry.test.mjs`

**Interfaces:**
- Produces: `register(plugin)` unchanged signature; emits `console.warn` with messages starting `[DocumentTypeRegistry] Priority ${n} already used by "${otherKind}"` and `[DocumentTypeRegistry] Extension "${ext}" already owned by "${otherKind}"`.

- [ ] **Step 1: Write failing tests**

```js
test('register warns on duplicate priority', () => {
  const warn = mock.method(console, 'warn', () => {})
  register(fake('a', 8)); register(fake('b', 8))
  assert.equal(warn.mock.callCount(), 1)
  assert.match(warn.mock.calls[0].arguments[0], /Priority 8 already used by "a"/)
})

test('register warns on extension overlap and keeps the higher-priority owner', () => {
  const warn = mock.method(console, 'warn', () => {})
  register(fake('a', 9, ['.x'])); register(fake('b', 1, ['.x']))
  assert.equal(warn.mock.callCount(), 1)
  assert.match(warn.mock.calls[0].arguments[0], /Extension "\.x" already owned by "a"/)
  assert.equal(getByExtension('.x')?.kind, 'a')
})

test('priority ties break by registration order, deterministically', () => {
  mock.method(console, 'warn', () => {})
  register(fake('first', 8, [], { detect: () => true }))
  register(fake('second', 8, [], { detect: () => true }))
  assert.equal(detect('x'), 'first')
  assert.deepEqual(all().map(p => p.kind), ['first', 'second'])
})

test('register rejects a non-finite priority', () => {
  assert.throws(() => register(fake('nan', Number.NaN)), /priority must be a finite number/)
  assert.throws(() => register(fake('inf', Infinity)), /priority must be a finite number/)
})

test('re-registering the same kind warns once about overwrite, not about itself', () => {
  const warn = mock.method(console, 'warn', () => {})
  register(fake('a', 1, ['.a'])); register(fake('a', 1, ['.a']))
  assert.equal(warn.mock.callCount(), 1)
  assert.match(warn.mock.calls[0].arguments[0], /already registered/)
})
```

- [ ] **Step 2: Run; expect the first two FAIL (callCount 0)**

- [ ] **Step 3: Implement in `register()`**

First: `if (!Number.isFinite(plugin.priority)) throw new Error('[DocumentTypeRegistry] priority must be a finite number')`. Then: skip collision checks when `plugins.get(plugin.kind)` exists (overwrite path keeps its existing warn). Otherwise iterate `plugins.values()`: warn on `other.priority === plugin.priority`; for each `ext` of `plugin.fileExtensions` warn when `other.fileExtensions` contains it (case-insensitive). One warn per collision. `rebuildSorted` keeps `Array.prototype.sort` (stable since ES2019) so ties resolve by registration order; add a one-line comment saying so. SOTA (2026-11-10): no surveyed registry (VS Code, Obsidian, CodeMirror, Theia, Vite) warns on ties; the warning is advisory, the tie-break is the contract.

- [ ] **Step 4: Change `json.ts` priority to 7**

- [ ] **Step 5: Run `pnpm test:preview`, `pnpm typecheck`, `pnpm lint`; expect PASS, and the app boot (`src/lib/document-types/index.ts` registration) emits no warning: add test**

```js
test('built-in registration emits no warnings', async () => {
  const warn = mock.method(console, 'warn', () => {})
  _reset()
  // re-run the barrel's registrations without React renderers
  const { builtinPlugins } = await import('./builtins.ts')
  for (const p of builtinPlugins) register(p)
  assert.equal(warn.mock.callCount(), 0)
})
```

If importing the barrel pulls React components into node, instead assert on the priority list: `[11,10,9,8,7,6,5,0]` has no duplicates — read priorities from a plain array exported by a new `src/lib/document-types/priorities.ts`? No: YAGNI. Use the simpler assertion: `assert.deepEqual(new Set([11,10,9,8,7,6,5,0]).size, 8)` is meaningless. Decision: skip this test; Task 6's live gate plus the F-1 json change cover it. Delete Step 5's test block; keep the gate runs.

- [ ] **Step 6: Commit**

`fix(document-types): warn on priority ties and extension overlap at register; json priority 7 (F-1, F-7)`

---

### Task 3: Longest-match `stripExtension` — F-3

**Files:**
- Modify: `src/lib/document-types/registry.ts:100-109`
- Test: `src/lib/document-types/registry.test.mjs`

- [ ] **Step 1: Write failing tests**

```js
test('stripExtension removes the longest matching extension regardless of priority', () => {
  register(fake('html', 9, ['.html']))       // higher priority, shorter ext
  register(fake('url', 1, ['.url.html']))
  assert.equal(stripExtension('Article.url.html'), 'Article')
  assert.equal(stripExtension('page.HTML'), 'page')
})

test('stripExtension leaves unknown extensions', () => {
  register(fake('md', 0, ['.md']))
  assert.equal(stripExtension('notes.txt'), 'notes.txt')
  assert.equal(stripExtension('README'), 'README')
  assert.equal(stripExtension('.md'), '.md')          // bare dotfile keeps its name
})

test('getByExtension and stripExtension agree on multi-dot names', () => {
  register(fake('md', 0, ['.md']))
  register(fake('excalidraw', 9, ['.excalidraw', '.excalidraw.md']))
  assert.equal(stripExtension('scene.excalidraw.md'), 'scene')
  assert.equal(matchExtension('scene.excalidraw.md')?.kind, 'excalidraw')
  assert.equal(matchExtension('notes.md')?.kind, 'md')
})
```

- [ ] **Step 2: Run; expect FAIL (`Article.url`; `matchExtension` not exported)**

- [ ] **Step 3: Implement** one matcher used by both functions: `export function matchExtension(filename: string): { plugin: DocumentTypePlugin; ext: string } | undefined` — longest `fileExtensions` entry (case-insensitive) that `filename.toLowerCase()` ends with, where `filename.length > ext.length`. `stripExtension` = `match ? filename.slice(0, -match.ext.length) : filename`. Add `matchExtension` to `documentTypeRegistry`. `getByExtension(ext)` stays for callers that already split the extension. SOTA (2026-11-10): CodeMirror and mime-types match only after the last dot; one shared matcher avoids detect/strip divergence on `.url.html`.

- [ ] **Step 4: Run gates; Commit** `fix(document-types): strip the longest matching extension (F-3)`

---

### Task 4: Plugin hooks `canUseCanvas` — F-4

**Files:**
- Modify: `src/lib/document-types/types.ts` (add after `layout`)
- Modify: `src/lib/document-types/plugins/excalidraw.ts:45-59`
- Modify: `src/components/markdown/EditorWithProview.tsx:25,395-399`
- Test: `src/lib/document-types/registry.test.mjs`

**Interfaces:**
- Produces on `DocumentTypePlugin`: `readonly canUseCanvas?: (content: string) => boolean` — "Only read when `layout === 'canvas'`. Return false to fall back to the split shell for content the canvas cannot open. Omitted means always usable."
- `excalidrawPlugin.canUseCanvas = isExcalidrawContentValid`.
- Host: `activeUsesCanvasLayout = activePlugin.layout === 'canvas' && (activePlugin.canUseCanvas?.(activeContent) ?? true)`; remove the `isExcalidrawContentValid` import at line 25.

- [ ] **Step 1: Failing test**

```js
test('canUseCanvas false for malformed excalidraw', async () => {
  const { excalidrawPlugin } = await import('./plugins/excalidraw.ts')
  assert.equal(excalidrawPlugin.layout, 'canvas')
  assert.equal(excalidrawPlugin.canUseCanvas('{"type":"excalidraw"'), false)
  assert.equal(excalidrawPlugin.canUseCanvas(excalidrawPlugin.defaultContent), true)
})
```
If importing `excalidraw.ts` fails under node (lazy React import or `@excalidraw/excalidraw`), replace the test body with a type-level check only: `fake('c', 1, [], { layout: 'canvas', canUseCanvas: t => t === 'ok' })` registered, `get('c').canUseCanvas('ok') === true`. No helper in the registry; the host one-liner is the whole feature.

- [ ] **Step 2: Run; expect FAIL** (`canUseCanvas is not a function`)

- [ ] **Step 3: Implement** type field, plugin field, host one-liner.

- [ ] **Step 4: Gates; Commit** `refactor(document-types): plugin-provided canUseCanvas replaces excalidraw special case (F-4)`

---

### Task 5: Plugin hook `ingest` — F-5

**Files:**
- Modify: `src/lib/document-types/types.ts`
- Modify: `src/lib/document-types/plugins/url.ts`
- Modify: `src/components/markdown/EditorWithProview.tsx:16,698-706,715-733,940-950`
- Test: `src/lib/document-types/registry.test.mjs`

**Interfaces:**
- Produces on `DocumentTypePlugin`: `readonly ingest?: (text: string) => Promise<{ content: string; title: string }> | null` — "Called on plain-text drop before `detect`. Return `null` to decline; return a promise to claim the text and produce the document."
- `urlPlugin.ingest = text => isHttpUrl(text) ? fetchUrlContent(text.trim()).then(r => ({ content: r.content, title: r.meta.title ?? r.meta.siteName ?? 'Web Article' })) : null`.
- Registry: `export function findIngestor(text: string): { plugin: DocumentTypePlugin; result: Promise<{content: string; title: string}> } | undefined` — first plugin in priority order whose `ingest` returns non-null.
- Host `handleDrop`: replace the `isHttpUrl` block with `const hit = documentTypeRegistry.findIngestor(text)`; when `hit`: if `settings.urlDragAutoFetch` → `hit.result.then(r => addDoc(r, hit.plugin.kind)).catch(() => { setUrlModalPrefill(text.trim()); setUrlModalOpen(true) })`, else `setUrlModalPrefill(text.trim()); setUrlModalOpen(true)`; return. The literal `kind: 'url'` at `:704` and `:947` becomes `urlPlugin.kind` (import `urlPlugin` from `@/lib/document-types/plugins/url`). The modal and the `url-preview-fetched` listener stay URL-specific by design (they are the url plugin's UI); only the literal goes.

Decision (minimal fix per spec F-5): the modal gate (`settings.urlDragAutoFetch`) remains a host setting named for URLs; generalising the setting is out of scope.

- [ ] **Step 1: Failing tests**

```js
test('findIngestor returns the first plugin whose ingest claims the text', async () => {
  register(fake('a', 1, [], { ingest: t => t.startsWith('a:') ? Promise.resolve({ content: t, title: 'A' }) : null }))
  register(fake('b', 9, [], { ingest: () => null }))
  const hit = findIngestor('a:1')
  assert.equal(hit?.plugin.kind, 'a')
  assert.deepEqual(await hit.result, { content: 'a:1', title: 'A' })
  assert.equal(findIngestor('zzz'), undefined)
})

test('url ingest hook claims http(s) text only', async () => {
  const { urlPlugin } = await import('./plugins/url.ts')
  assert.equal(urlPlugin.ingest('hello'), null)
  assert.equal(typeof urlPlugin.ingest('https://example.com')?.then, 'function')
})
```
If `./plugins/url.ts` cannot load under node (lazy React import), test the hook through a fake only and keep the url assertion for the live gate.

- [ ] **Step 2: Run; expect FAIL** (`findIngestor` not exported)

- [ ] **Step 3: Implement** type field, `findIngestor` in `registry.ts` + add to `documentTypeRegistry`, `urlPlugin.ingest`, host edits. Remove the `isHttpUrl` import from the host if unused.

- [ ] **Step 4: Gates; Commit** `refactor(document-types): url ingestion goes through plugin ingest hook (F-5)`

---

### Task 6: Contract fields `chipCode`, `group` — F-2; drop `tabIconColor` — F-6; fallback constant — F-8

**Files:**
- Modify: `src/lib/document-types/types.ts` (add `chipCode`, `group`; delete `tabIconColor`)
- Modify: all eight `src/lib/document-types/plugins/*.ts` (add two fields)
- Modify: `src/lib/document-types/registry.ts:46-72` (`FALLBACK_KIND`)
- Modify: `src/components/markdown/EditorWithProview.tsx:607-608,614-626,986`
- Test: `src/lib/document-types/registry.test.mjs`

**Interfaces:**
- `readonly chipCode: string` — "≤4 uppercase chars shown in the sheet tab chip."
- `readonly group: 'Markdown' | 'Diagrams' | 'Data & web'` — "Ctrl+K switcher bucket."
- Values: markdown `MD`/Markdown; mermaid `MMD`/Diagrams; graphviz `DOT`/Diagrams; excalidraw `DRAW`/Diagrams; json `JSON`/Data & web; html `HTML`/Data & web; react `TSX`/Data & web; url `URL`/Data & web.
- Export `const DOCUMENT_GROUPS = ['Markdown', 'Diagrams', 'Data & web'] as const` from `types.ts`; type `DocumentGroup = typeof DOCUMENT_GROUPS[number]`.
- `registry.ts`: `export const FALLBACK_KIND = 'markdown'`; `detect` returns `FALLBACK_KIND`; `get` uses `plugins.get(FALLBACK_KIND)`.
- Host: delete `KIND_CODE`; chip renders `plugin.chipCode` (add `chipCode: plugin.chipCode` to the `tabs` item); delete `groupOf`; bucket by `documentTypeRegistry.get(t.kind).group` (add `group` to the tab item) and iterate `DOCUMENT_GROUPS`.

- [ ] **Step 1: Failing tests**

```js
test('get() falls back to the configured fallback kind', () => {
  register(fake(FALLBACK_KIND, 0, [], { chipCode: 'MD', group: 'Markdown' }))
  assert.equal(get('ghost').chipCode, 'MD')
  assert.equal(detect('anything'), FALLBACK_KIND)
})

test('get() throws when the fallback is absent', () => {
  assert.throws(() => get('ghost'), /no markdown fallback/)
})
```

- [ ] **Step 2: Run; expect FAIL** (`FALLBACK_KIND` not exported)

- [ ] **Step 3: Implement** types, plugin fields, registry constant, host edits; `pnpm typecheck` must flag every plugin missing the new required fields until all eight are updated.

- [ ] **Step 4: Gates; Commit** `refactor(document-types): chipCode and group on the contract, drop tabIconColor, named fallback kind (F-2, F-6, F-8)`

---

### Task 7: Spec sync + live gate

**Files:**
- Modify: `docs/document-type-plugin-api.md` — only after PR #7 merges or by cherry-pick: update § 2 contract (new fields), § 3.1 json 7, § 4 H2/H8/H9/H12 to ✅, § 6.1 drop the `KIND_CODE` checkbox, § 8 mark F-1..F-9 fixed with commit SHAs, bump doc version to 1.1.0 (optional fields) → **2.0.0** (required fields added, spec § 9).
- Create: `docs/browser-runs/2026-11-<dd>-doctype-plugin-hardening/run.md` + screenshots.

- [ ] **Step 1: Rebuild containers from this branch; app loads at `https://adagio.local:5250`** (`scripts/docker-dev.ps1` or the compose flow in `docs/protocols/RELEASE_PROTOCOL.md`).
- [ ] **Step 2: Live exercise in Chrome Profile 2, own window on the right half, screenshot before/after each action:** (a) sheet tabs show chips for all kinds including `DRAW` on an Excalidraw tab; (b) Ctrl+K switcher buckets Excalidraw under Diagrams; (c) drop `https://example.com` text → URL path still opens the modal / auto-fetches; (d) paste malformed Excalidraw JSON into a Markdown tab → split shell, valid JSON → canvas; (e) drop a file named `Article.url.html` → title `Article`; (f) console: 0 new errors, no `[DocumentTypeRegistry]` warnings at boot.
- [ ] **Step 3: Record** `docs/browser-runs/.../run.md`, kb ledger block `r2026-11-<dd>-doctype-plugin-hardening`, M001 not applicable (no React cold render) — state so.
- [ ] **Step 4: Mark PR ready; wait for Copilot/Codex reviews; triage per org rules; merge into `development` with MINOR bump → `1.1.0` three-number stamp and `CHANGELOG.md` entry** (this also starts priority 3; see release-format plan).
