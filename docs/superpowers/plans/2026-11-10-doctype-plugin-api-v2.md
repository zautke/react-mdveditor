# Plan: DocType Plugin API v2 — exhaustive spec + code changes + 3×Opus ≥95 % loop + kb verbatim

## Context

The user wants one document a fresh agent can read and then write a new doctype plugin that **just works**. Today that is impossible: the host (`src/components/markdown/EditorWithProview.tsx`) still branches on kind literals, three hand-kept extension lists diverge from the registry, and the url plugin talks to the host through a private window event. Exploration (codemunch reindexed 2026-11-10T15:00, three Explore agents, direct reads at HEAD `63ab1cd`) found 9 spec findings (F-1..F-9, PR #7) plus **13 further leaks/defects** not in any spec. Three are live bugs:

- `foo.url.html` never routes to the url plugin (host splits at last dot: `:459`, `:766`, `:863`).
- `bin/mde.mjs:68-82` `SUPPORTED_EXTENSIONS` lacks `.excalidraw` → `mde x.excalidraw` rejected.
- File input `accept` (`:1025`) is hardcoded, lacks `.dot`/`.gv`, ignores `allExtensions()`.

Deliverable = (1) spec v2.0.0 `docs/document-type-plugin-api.md` (exposition, every field, registry semantics, host guarantees, complete worked plugin + test template, 4+ Mermaid diagrams, negative detection matrix, annotated bibliography); (2) the code changes that make the spec true; (3) three independent Opus reviewers each scoring P(success for a plugin-implementor agent) ≥ 95 %, looped until all three pass, then an **empirical** gate: a fresh implementor agent builds a real `csv` doctype from the doc alone; (4) verbatim kb copy + deprecation of superseded notes.

Pluggable pattern (user-confirmed): **Host · Contract · Plugin**. Registry/lifecycle are host internals. Spec is organised on exactly those three.

## Branch / PR strategy

- Work in existing worktree `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`, branch `fix/doctype-plugin-hardening`, draft PR #8 (3 commits ahead; Task 1 registry tests landed `c92b593`; plan file has uncommitted edits → commit first, S001).
- Cherry-pick PR #7's `b910982` (spec v1.0.0) onto this branch, then rewrite it to v2.0.0. PR #7 becomes superseded; closing it is the user's call, flagged in the final report.
- Codemunch: `index_folder` the worktree path non-incremental before implementation (F006 protocol); `register_edit` after edits.
- All shell via PowerShell tool. pnpm. Gates: `pnpm typecheck`, `pnpm lint`, `pnpm test`.

## Target contract (v2.0.0) — decided

`src/lib/document-types/types.ts`

| Field | Type | Req | Change |
|---|---|---|---|
| kind, label, icon, detect, priority, renderer, layout, fileExtensions, exportMimeType, exportExtension, defaultContent, defaultTitle, tabColor | as today | req | unchanged |
| `chipCode` | `string` (≤4 uppercase) | req | NEW (F-2) replaces `KIND_CODE :608` |
| `group` | `DocumentGroup` = `'Markdown' \| 'Diagrams' \| 'Data & web'` | req | NEW (F-2) replaces `groupOf :616`; `export const DOCUMENT_GROUPS` ordered tuple |
| `canUseCanvas?` | `(content: string) => boolean` | opt | NEW (F-4), read only when `layout==='canvas'`; absent ⇒ true |
| `ingest?` | `(text: string) => (() => Promise<{content: string; title: string}>) \| null` | opt | NEW (F-5) **thunk** form: claim is sync + side-effect free; host runs the thunk only on auto-fetch (fixes D2 eager-fetch) |
| `tabIconColor` | — | — | REMOVED (F-6) |

`RendererProps` gains `onTitleChange?: (title: string) => void` (optional). Host passes it from `RenderPane`. This retires the `url-preview-fetched` window event (`UrlPreview.tsx:220-224`, host `:939-953`) and the `kind:'url'` literal at `:947`.

Documented invariants added to the contract text: plugins are **text-only** (`readAsText`, `file-validation.ts` blacklist); `detect` must accept the plugin's own `defaultContent` **or** `defaultContent` may be empty (paste re-detect rule below); `exportExtension ∈ fileExtensions`; `fileExtensions` lowercase, leading dot, multi-dot allowed, disjoint; `kind` is a forever namespace.

Registry `src/lib/document-types/registry.ts` (public surface after change):
`FALLBACK_KIND='markdown'`, `register` (warn on same-kind overwrite / priority tie / extension overlap; never throws; tie-break = priority desc then registration order, stable sort), `detect`, `get`, `all`, `allExtensions`, `getByExtension(ext)`, **`getByFileName(name)`** (longest case-insensitive `endsWith` over `allExtensions()`, returns `{plugin, ext} | undefined`), `stripExtension` (uses `getByFileName`), **`findIngestor(text)`** (first plugin by priority whose `ingest` returns non-null → `{plugin, run}`), `_reset`. `matchExtension` from the old plan is dropped (S1); `getByFileName` is the single matcher the three host call sites need.

Barrel `index.ts` re-exports `urlPlugin`? **No.** With `onTitleChange` + `findIngestor`, the host no longer names the url plugin at all; barrel unchanged except exporting `FALLBACK_KIND`, `DOCUMENT_GROUPS`, `DocumentGroup`.

## Host rename (user directive)

Step 0 of implementation, its own commit: `git mv src/components/markdown/EditorWithProview.tsx src/app/DocumentWorkspace.tsx`, rename the exported `App` to `DocumentWorkspace`, and update `src/main.tsx:5`. Repo-wide search for the old name (docs, scripts, kb), then reindex. The spec calls this file **the Host**. Splitting the god component into store, ingest, persistence, toolbar and tabs modules is a separate follow-up PR after contract v2 lands. It is not part of this plan.

## Detection false positives (probe-confirmed; spec § 5 negative matrix + fixes)

| Input | Wrongly detected as | Fix in this plan |
|---|---|---|
| `["import React from 'react'"]` | react, should be json | Anchor `reactImportPattern` to line start (`/^import\s+.*from\s+['"]react['"]/m`) |
| HTML with `<script type="module">import …` | react | `isReactText` returns false when `isHtmlText(text)` is true; react-text imports html detector |
| Prose with inline `` `useState(0)` `` and `<App/>` | react | Strip inline code spans along with fences |
| "Timeline of the project", "Journey to the West" | mermaid | Mermaid starters must be followed by end of line, whitespace + diagram token, or `:`; require at least a second non-empty line |
| Broken Excalidraw JSON | excalidraw canvas error | Already handled by `canUseCanvas`, which falls back to the split shell |

Each fix gets a negative test row in `registry.test.mjs` or `react-text.test.mjs`. `mermaid.ts` loads under plain Node, so its tests import the real detector.

## Code changes (files)

1. `src/lib/document-types/types.ts` — fields above; JSDoc per field is the normative text (spec quotes it verbatim).
2. `src/lib/document-types/registry.ts` — `FALLBACK_KIND`, warnings, `getByFileName`, `stripExtension` via it, `findIngestor`.
3. `src/lib/document-types/registry.test.mjs` — extend existing file (fake helper already there): priority tie warn+order, overlap warn+owner, `getByFileName('Article.url.html')` with html higher priority, `stripExtension` cases (`notes.txt`, `README`, `.md`, `scene.excalidraw.md`), `findIngestor` thunk not invoked on claim, `get('ghost').chipCode==='MD'`, `detect`→`FALLBACK_KIND`, throw `/no markdown fallback/` when empty.
4. All 8 `plugins/*.ts` — add `chipCode`/`group` (markdown MD/Markdown; mermaid MMD/Diagrams; graphviz DOT/Diagrams; excalidraw DRAW/Diagrams; json JSON, html HTML, react TSX, url URL → Data & web); json priority 8→7; excalidraw `canUseCanvas: isExcalidrawContentValid`; url `ingest: text => isHttpUrl(text) ? () => fetchUrlContent(text.trim()).then(r => ({content: r.content, title: r.meta.title ?? r.meta.siteName ?? 'Web Article'})) : null`; url wrapper spreads `props`.
5. `src/components/markdown/UrlPreview.tsx` — replace `window.dispatchEvent('url-preview-fetched')` with `onContentChange?.(result.content); onTitleChange?.(title)`.
6. `src/components/markdown/JsonPreview.tsx` — import `RendererProps` from `@/lib/document-types/types` instead of redeclaring.
7. `src/components/markdown/EditorWithProview.tsx` —
   - delete `KIND_CODE`, `groupOf`, literal group array (`:608`, `:616`, `:624`) → `plugin.chipCode`, `plugin.group`, iterate `DOCUMENT_GROUPS`;
   - `activeUsesCanvasLayout = layout==='canvas' && (canUseCanvas?.(content) ?? true)`; drop `isExcalidrawContentValid` import `:25`;
   - handleDrop text path: `findIngestor(text)`; auto-fetch ⇒ `hit.run().then(create doc kind=hit.plugin.kind).catch(open modal)`; else modal; `handleUrlModalSuccess` kind ← `documentTypeRegistry.detect(result.content)` (url detector claims `<!--URL_META:`), removing literal `:704`; delete `isHttpUrl` import;
   - delete `url-preview-fetched` listener `:939-953`; `RenderPane` passes `onTitleChange={(t)=>handleRenameTab(doc.id,t)}` and a `persistedToFileSystem:false` reset is folded into `handleDocumentContentChange`? **No**: keep minimal — `onContentChange` path already updates content; title via `handleRenameTab`;
   - extension split at `:459`, `:766`, `:863` → `documentTypeRegistry.getByFileName(name)?.plugin.kind ?? detect(content)`; `openExternalFiles` title ← `stripExtension(basename)`;
   - `accept` `:1025` ← `['text/*', ...documentTypeRegistry.allExtensions(), '.yaml','.yml', …existing extras].join(',')`;
   - paste re-detect `:681-687` only when `!activeContent.trim()` (matches the comment's stated intent; stops kind flipping on url/empty-default plugins);
   - `'markdown'` literals `:393`, `:404`, `:423`, `:976` → `FALLBACK_KIND`;
   - `:170` placeholder text uses `activePlugin.label`.
8. `bin/mde.mjs` — add `.excalidraw`; new `bin/mde-extensions.test.mjs` (regex-scan `src/lib/document-types/plugins/*.ts` `fileExtensions` vs `SUPPORTED_EXTENSIONS`, must be equal sets); add to `test:sidecar` script.
9. `src/lib/vite-plugin-mde-server.ts:30-31` — leave; host now strips via registry.
10. `package.json` — register new test file; later version bump.
11. Docs: `docs/document-type-plugin-api.md` v2.0.0 (the deliverable); deprecation banner (3 lines, link to v2) at top of `docs/document-type-architecture.md`, `docs/metaprompt-add-document-type.md`, `docs/example-html-document-type-prompt.md`, `docs/registry-implementation-plan.md`, `docs/Acceptance_Criteria.md`; `docs/protocols/RELEASE_PROTOCOL.md:74` block + root `CLAUDE.md` item 7 corrected to MINOR-into-development per global rule; `CHANGELOG.md` entry; `docs/superpowers/plans/2026-11-10-doctype-plugin-hardening.md` superseded by this plan (keep, add pointer).

## Spec v2.0.0 outline (`docs/document-type-plugin-api.md`)

0 Summary · 1 The pluggable pattern: Host, Contract, Plugin (what each owns; invariant "host closed under plugin addition") · 2 Contract: `DocumentTypePlugin` field-by-field normative table (RFC 2119), `RendererProps`, renderer adaptation rule, text-only rule · 3 Host guarantees: what the host does for every plugin (tab, chip, group, menu, detect on paste/drop/open/restore, export, canvas/split shell, title/content callbacks, fallback) and what it never does · 4 Registry API reference (every function: signature, semantics, complexity, errors, warnings text) · 5 Priority ladder + negative detection matrix (from probe: react/json, react/html, react/markdown inline code, mermaid/markdown "Timeline"/"Journey", excalidraw/json) with the rule for choosing a new priority · 6 Built-in catalogue (table) · 7 **Worked example: complete `csv` doctype** (plugin file, lazy renderer, node test, barrel line, `mde.mjs` line) with "DONE WHEN" checklist and the exact gate commands · 8 Conformance test template (copy-paste `*.test.mjs`) · 9 Diagrams (Mermaid, validated via Mermaid Chart MCP): class, ingestion sequence, detection flowchart, kind lifecycle state, host/contract/plugin ownership map · 10 Versioning policy · 11 Change log v1→v2 (F-1..F-9 + the 13 new leaks, each with SHA) · 12 Annotated bibliography (arc42 plugin arch, Eclipse plug-in article, POSA-1 Microkernel, Richards SAP 2e ch.4, pluggy, VS Code customEditors, Obsidian registerExtensions, CodeMirror LanguageDescription, Theia prioritizeable, Vite enforce, unified .use, Node 24 type stripping, node:test mock) — each: what it is, what we took, what we rejected, date checked.

## Execution (subagent-driven, DTP-001 crew re-used)

Order; every agent gets a timer (Monitor) sized to task; lead reviews each before next.

1. **Prep (lead, inline):** commit plan edits in worktree; cherry-pick `b910982`; reindex worktree; append kb run-ledger block.
2. **Implementer A (sonnet):** items 1–4, 8, 10 + tests. Gate: `pnpm typecheck && pnpm lint && pnpm test`.
3. **Implementer B (sonnet):** items 5–7. Same gate.
4. **Opus reviewer (code):** diff review against this plan's simplicity rule (no additions not traceable to a listed leak/finding). Fix loop.
5. **Spec author (opus):** write v2.0.0 doc per outline; validate all Mermaid via `mcp__claude_ai_Mermaid_Chart__validate_and_render_mermaid_diagram`; bibliography URLs fetched and dated.
6. **3× Opus doc reviewers (independent, parallel, fresh context, given only the doc + repo path):** each returns `{confidence_pct, blockers[], ambiguities[]}` answering "would a fresh agent, given only this document and the repo, produce a working drop-in doctype on the first try?". Loop: lead folds blockers into doc/code, re-spawn all three, until all three ≥ 95. Max 4 rounds; if not converged, report.
7. **Empirical gate — implementor agent (sonnet, fresh):** prompt = the doc only + "add a `csv` doctype". Must pass gates and render in browser. Its output is thrown away after measurement (or kept if user wants csv — ask in final report). Failure ⇒ doc defect ⇒ back to step 6.
8. **live-qa:** rebuild containers, Chrome Profile 2 click/type proof: chips (incl. DRAW), Ctrl+K groups (Excalidraw under Diagrams), drop `https://…` (modal + auto-fetch), paste malformed vs valid Excalidraw, drop `Article.url.html` → url kind + title `Article`, file picker shows `.dot`, `mde x.excalidraw` opens, console 0 errors, no `[DocumentTypeRegistry]` warn at boot; screenshots; `docs/browser-runs/<run>/run.md`; kb ledger block.
9. **kb-curator:** `projects/mdeditor/doctype/document-type-plugin-api-v2-verbatim` (split by section if >1 note needed, hub note linking parts); deprecate: `projects/mdeditor/mdeditor Document Type Plugin System — Public API Specification (SSoT mirror)` (status deprecated, `superseded_by`), `projects/mdeditor/doctype-hardening/architecture-and-rework-integration` (status superseded; ADRs 1–5 kept as history, note that ADR-3 signature changed to thunk), `reference/patterns/content-type-plugin-registry-and-preview-embedding-patterns` (relate, not deprecate); update team card execution history; run-ledger blocks for every run.
10. **Release:** PR #8 ready; wait for Copilot/Codex bots, triage per org rule; merge into development with `package.json` `1.1.0` (also fixes the forbidden four-number `1.0.4.0-development`), `CHANGELOG.md` entry, tag per repo convention.

## Verification

- Unit: `pnpm test` (registry tests + bin parity test) green; `pnpm typecheck`; `pnpm lint --max-warnings 0`.
- Doc: 3/3 Opus reviewers ≥ 95 %; Mermaid validator 5/5; every bibliography link fetched.
- Empirical: fresh implementor agent ships `csv` doctype from doc alone, gates green, renders live.
- Live: step 8 run record + screenshots + ledger.
- kb: read-back of every note written; deprecated notes carry `status: deprecated` and `superseded_by`.

## Out of scope / flagged

- `initialContent` duplicate of markdown default (`:48-116`): cosmetic, left (placeholder-detection depends on it).
- `file-validation.ts` blacklist ↔ registry: documented as "text-only" rule, not changed.
- Closing PR #7: user decision.
