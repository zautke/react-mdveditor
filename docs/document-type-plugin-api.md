# Document Type Plugin System — Public API Specification

| Field | Value |
|---|---|
| Status | **v1.0.0 — formalizes the API as shipped on `development` @ `63ab1cd` (2026-11-08)** |
| Scope | `src/lib/document-types/**` (types, registry, barrel, 8 built-in plugins) and the host contract consumed by `src/components/markdown/EditorWithProview.tsx` |
| Audience | Plugin authors, host (shell) maintainers, reviewers, agents |
| Normative keywords | MUST / MUST NOT / SHOULD / MAY as in RFC 2119 |
| Supersedes | `docs/document-type-architecture.md` § "Proposed Plugin Architecture" (now implemented; that file is kept as history) |
| Evidence | Every line/behavior below was read from the indexed source on 2026-11-08 (jcodemunch index `local/mdeditor-e1f0b513`). Line numbers refer to that commit |

---

## 0. One-paragraph summary

A **document type** ("doctype") is a value object of type `DocumentTypePlugin` that bundles everything type-specific about a kind of document: identity (`kind`, `label`, `icon`, `tabColor`), **content detection** (`detect`, `priority`), **rendering** (`renderer`, `layout`), **file I/O** (`fileExtensions`, `exportMimeType`, `exportExtension`) and **creation defaults** (`defaultContent`, `defaultTitle`). An ES-module **singleton registry** holds plugins keyed by `kind`, keeps them sorted by `priority` (descending), and exposes seven pure query functions plus `register`. The **host** (the editor shell) never branches on a type name; it asks the registry. Adding a doctype is one plugin file plus one `register()` line in the barrel.

---

## 1. Module map

| Path | Role | Exports |
|---|---|---|
| `src/lib/document-types/types.ts` | Type contract | `RendererProps`, `DocumentTypePlugin` |
| `src/lib/document-types/registry.ts` | Singleton registry | `register`, `detect`, `get`, `all`, `allExtensions`, `getByExtension`, `stripExtension`, `_reset`, `documentTypeRegistry` |
| `src/lib/document-types/index.ts` | **Barrel. The only import site the app may use.** Registers the 8 built-ins at module evaluation | `documentTypeRegistry`, `type DocumentTypePlugin`, `type RendererProps` |
| `src/lib/document-types/plugins/*.ts` | One file per built-in plugin | `<kind>Plugin` (+ detector fn, + default-export renderer wrapper where one exists) |
| `src/lib/document-types/plugins/react-text.ts` | Standalone React detector (host-free, node-testable) | `isReactText` |
| `src/lib/document-types/plugins/react-text.test.mjs` | Only registry-level test in the tree | — |

### 1.1 Static structure

```mermaid
classDiagram
    direction LR
    class RendererProps {
      <<interface>>
      +string content
      +string documentId?
      +'preview'|'editor' mode?
      +onContentChange?(next: string) void
    }
    class DocumentTypePlugin {
      <<interface>>
      +string kind
      +string label
      +ComponentType icon
      +detect(text: string) boolean
      +number priority
      +ComponentType~RendererProps~ renderer
      +'split'|'canvas' layout
      +string[] fileExtensions
      +string exportMimeType
      +string exportExtension
      +string defaultContent
      +defaultTitle(n: number) string
      +string tabColor
      +string tabIconColor?
    }
    class documentTypeRegistry {
      <<module singleton>>
      -Map~string,DocumentTypePlugin~ plugins
      -DocumentTypePlugin[] sortedPlugins
      +register(plugin) void
      +detect(text) string
      +get(kind) DocumentTypePlugin
      +all() DocumentTypePlugin[]
      +allExtensions() string[]
      +getByExtension(ext) DocumentTypePlugin?
      +stripExtension(filename) string
      +_reset() void
    }
    class Barrel["document-types/index.ts"] {
      registers 8 built-ins
      re-exports registry + types
    }
    class EditorDocument {
      +string id
      +string title
      +string content
      +string kind
      +boolean persistedToFileSystem
      +string filePath?
    }
    DocumentTypePlugin --> RendererProps : renderer accepts
    documentTypeRegistry o-- DocumentTypePlugin : holds by kind
    Barrel ..> documentTypeRegistry : register() x8
    EditorDocument ..> documentTypeRegistry : kind resolves via get()
```

`EditorDocument` lives in the host (`EditorWithProview.tsx:34-41`). Its `kind: string` is the **only** link between a document and its plugin; it is a free-form string by design so stale persisted values can be healed by `get()`'s fallback (§ 3.3).

---

## 2. The plugin contract — `DocumentTypePlugin`

All properties are `readonly`. A plugin object MUST be treated as immutable after `register()`.

### 2.1 Fields

| Field | Type | Required | Consumer(s) in host | Contract |
|---|---|---|---|---|
| `kind` | `string` | yes | `EditorDocument.kind`, `get()`, `KIND_CODE` chip (`:608`), `groupOf` (`:616`) | Unique, lowercase, stable forever (it is persisted in sidecar/localStorage state). MUST NOT be renamed once shipped; add a new kind and migrate instead |
| `label` | `string` | yes | tab rail meta, new-tab menu (`New ${label}`), Save dialog description | Human-readable, Title Case |
| `icon` | `ComponentType` | yes | tabs (`h-3.5 w-3.5`), new-tab menu (`h-4 w-4`) | lucide-react icon or any component accepting `className` |
| `detect` | `(text: string) => boolean` | yes | `registry.detect()` on paste, drop, file open, CLI open, state restore | **Pure. Fast (peek, do not parse). Deterministic. MUST NOT throw.** Called for every registered plugin on every ingestion until one returns `true` |
| `priority` | `number` | yes | registry sort | Higher checked first. Conventions in § 3.1. Ties resolve by registration order (stable sort) — see § 8 F-1 |
| `renderer` | `ComponentType<RendererProps>` | yes | `RenderPane` (`:182-223`) | Receives `{content, documentId, mode, onContentChange}`. MAY be `React.lazy` wrapped in `Suspense`; `RenderPane` adds an outer `Suspense` too |
| `layout` | `'split' \| 'canvas'` | yes | `RenderPane` padding/overflow; `activeUsesCanvasLayout` (`:395-399`) | `split`: host shows textarea + preview, passes `mode:'preview'`. `canvas`: plugin owns the editing surface, host hides the textarea, passes `mode:'editor'` and `onContentChange` |
| `fileExtensions` | `readonly string[]` | yes | `getByExtension`, `allExtensions`, `stripExtension` | Lowercase, leading dot. Multi-segment allowed (`.url.html`). MUST be disjoint across plugins; the registry does not check |
| `exportMimeType` | `string` | yes | `handleSave` Blob type + `showSaveFilePicker.types.accept` | IANA MIME |
| `exportExtension` | `string` | yes | `handleSave` filename + picker accept | SHOULD be a member of `fileExtensions` |
| `defaultContent` | `string` | yes | `handleNewTab` | Template for a new tab. MAY be empty (url plugin) |
| `defaultTitle` | `(n: number) => string` | yes | `handleNewTab`, `createDocFromText`, text drop | `n` is 1-based `docs.length + 1` |
| `tabColor` | `string` | yes | `SortableTab color` | CSS color; built-ins use `oklch()` |
| `tabIconColor` | `string` | no | **none** (declared, never read — § 8 F-6) | Reserved |

### 2.2 `RendererProps`

```ts
export interface RendererProps {
  content: string                      // the document text, always
  documentId?: string                  // stable per tab; renderers use it for per-doc caches (ReactPreview, UrlPreview)
  mode?: 'preview' | 'editor'          // derived by host from plugin.layout, never set by the plugin
  onContentChange?: (next: string) => void  // only meaningful for layout:'canvas'; host wires it for every renderer
}
```

Invariant: `mode === 'editor' ⇔ plugin.layout === 'canvas'` (`RenderPane`, `:214`). A `split` renderer MUST treat `onContentChange` as absent even though the host passes it.

### 2.3 Renderer adaptation rule

Renderers that have their own prop shape MUST be wrapped, not changed. Pattern (markdown, mermaid, graphviz, url, excalidraw all follow it):

```ts
function XRendererWrapper({ content }: RendererProps) {
  return createElement(Suspense, { fallback: … }, createElement(LazyX, { chart: content }))
}
XRendererWrapper.displayName = 'XRendererWrapper'
export default XRendererWrapper          // default export keeps React Refresh/HMR stable
```

Heavy renderers (mermaid ~2.3 MB, Graphviz WASM ~650 KB, Excalidraw, UrlPreview) MUST be `lazy()`; the chunk loads only when the kind is first rendered.

---

## 3. The registry — `documentTypeRegistry`

Module-level singleton (`registry.ts`). State: `plugins: Map<kind, plugin>` and a cached `sortedPlugins` rebuilt on every `register`/`_reset`. All functions are synchronous.

| Function | Signature | Semantics | Complexity | Errors |
|---|---|---|---|---|
| `register` | `(plugin) => void` | Upsert by `kind`. Duplicate kind **overwrites** and `console.warn`s. Re-sorts | O(n log n) | never throws |
| `detect` | `(text) => string` | First plugin in priority-desc order whose `detect(text)` is `true`. Falls back to the literal `'markdown'` even if no markdown plugin is registered | O(n·cost(detect)) | never throws (unless a plugin violates § 2.1) |
| `get` | `(kind) => DocumentTypePlugin` | Exact match; else the `'markdown'` plugin; else **throws** | O(1) | `Error` only when markdown is absent (barrel not imported) |
| `all` | `() => readonly DocumentTypePlugin[]` | Priority-desc array (same reference until next mutation) | O(1) | — |
| `allExtensions` | `() => string[]` | Flat, priority-desc, may contain duplicates if plugins overlap | O(Σ ext) | — |
| `getByExtension` | `(ext) => plugin \| undefined` | Case-insensitive; accepts with or without leading dot; first plugin in priority order claiming it | O(Σ ext) | — |
| `stripExtension` | `(filename) => string` | Removes the **first matching** registered extension scanning `allExtensions()` in priority order (not longest-match; § 8 F-3) | O(Σ ext) | — |
| `_reset` | `() => void` | Clears everything. **Tests only** (`@internal`) | O(1) | — |

### 3.1 Priority ladder (as registered)

| Priority | kind | Detector | Pre-empts | Why that slot |
|---|---|---|---|---|
| 11 | `graphviz` | `/^(strict\s+)?(sub\|di)?graph(\s+[\w"]+)?\s*\{/is` on first 100 chars | mermaid | DOT `graph {` shares the word `graph` with mermaid `graph TD`; the brace disambiguates |
| 10 | `mermaid` | first word ∈ 26 starters, after optional YAML frontmatter | markdown | highest "classic" built-in |
| 9 | `excalidraw` | starts `{` and first 400 chars contain `"type"`, `"excalidraw"`, `"elements"` | json | must outrank generic JSON |
| 8 | `react` | `isReactText`: ≥1 strong (`import … from 'react'`, or any import + JSX return) or ≥2 medium (export default, PascalCase tag, hook call, any import); fenced code blocks stripped first | html | JSX looks like HTML |
| 8 | `json` | `{…}`/`[…]` shape **and** `JSON.parse` succeeds | markdown | **tie with react**; wins only because registered after react and react's detector rejects pure JSON (§ 8 F-1) |
| 6 | `url` | starts `<!--URL_META:` or is a single bare `http(s)://` line | html | stored article begins with an HTML comment |
| 5 | `html` | trimmed text starts with `<!doctype html`, `<html`, or a block-level tag | markdown | inline HTML inside markdown must NOT match |
| 0 | `markdown` | `() => true` | — | universal fallback |

Convention from `types.ts`: markdown = 0, mermaid = 10, new types 1–9, diagram types that must pre-empt mermaid > 10.

### 3.2 Detection pipeline

```mermaid
flowchart TD
    T([text]) --> P11{graphviz p11<br/>DOT header with brace?}
    P11 -- yes --> K11[kind = graphviz]
    P11 -- no --> P10{mermaid p10<br/>first word in starters?}
    P10 -- yes --> K10[kind = mermaid]
    P10 -- no --> P9{excalidraw p9<br/>JSON peek has type excalidraw + elements?}
    P9 -- yes --> K9[kind = excalidraw]
    P9 -- no --> P8a{react p8<br/>1 strong or 2 medium signals?}
    P8a -- yes --> K8a[kind = react]
    P8a -- no --> P8b{json p8<br/>brackets + JSON.parse ok?}
    P8b -- yes --> K8b[kind = json]
    P8b -- no --> P6{url p6<br/>URL_META prefix or bare http URL?}
    P6 -- yes --> K6[kind = url]
    P6 -- no --> P5{html p5<br/>starts with doctype, html, or block tag?}
    P5 -- yes --> K5[kind = html]
    P5 -- no --> K0[kind = markdown p0<br/>detect always true]
```

### 3.3 Fallback semantics (normative)

1. `detect()` never returns `undefined`; absence of a match is `'markdown'`.
2. `get(unknownKind)` returns the markdown plugin. Therefore a document whose `kind` refers to a removed plugin renders as markdown and keeps its content. **Removing a plugin is non-destructive.**
3. State restore (`:500`, `:554`) uses `doc.kind ?? detect(doc.content)`: documents persisted before `kind` existed are detected once on load; documents with a `kind` are never re-detected on load.

---

## 4. Host contract — what the shell does with a plugin

The shell is `EditorWithProview.tsx`. It MUST use only the registry and plugin fields; it MUST NOT compare `kind` against literals. Current touchpoints (all via the registry unless flagged):

| # | Host concern | Where | Registry / plugin field used | Status |
|---|---|---|---|---|
| H1 | Render dispatch | `RenderPane :182-223` | `get(kind).renderer`, `.layout` | ✅ generic |
| H2 | Canvas vs split shell | `:394-399` | `activePlugin.layout` **+ `kind === 'excalidraw'` guard calling `isExcalidrawContentValid`** | ⚠ F-4 |
| H3 | New tab | `handleNewTab :404-417` | `get(kind)`, `.defaultTitle`, `.defaultContent`, `.kind` | ✅ |
| H4 | New doc from text (Open-in-MDE bridge `window.mdeCreateDoc`) | `:421-443` | `detect`, `get` | ✅ |
| H5 | CLI / HMR file injection (`/api/mde-open`) | `openExternalFiles :446-475` | `getByExtension(ext)?.kind ?? detect(content)` | ✅ |
| H6 | State restore | `:500`, `:554` | `detect` | ✅ |
| H7 | Tab items | `:590-605` | `.label`, `.icon`, `.tabColor` | ✅ |
| H8 | Tab chip code | `KIND_CODE :608` | **hardcoded map** `{markdown:'MD', mermaid:'MMD', graphviz:'DOT', json:'JSON', html:'HTML', react:'TSX', url:'URL'}`; excalidraw missing → falls back to raw `kind` | ⚠ F-2 |
| H9 | Ctrl+K switcher groups | `groupOf :616-617` | **hardcoded**: markdown → "Markdown"; mermaid/graphviz → "Diagrams"; else "Data & web" | ⚠ F-2 |
| H10 | New-tab menu | `:636-644` | `all()` → one item per plugin | ✅ |
| H11 | Paste re-detection | `handlePaste :672-695` | `detect(resultingText)`; intercepts when kind changes or LaTeX converted | ✅ |
| H12 | Text drop | `:717-748` | `isHttpUrl` → URL modal path (bypasses registry, hardcodes `kind:'url'` at `:704`, `:947`); else `detect` + `.defaultTitle` | ⚠ F-5 |
| H13 | File drop | `:751-786` | `validateFile` → `getByExtension ?? detect`, `stripExtension` | ✅ |
| H14 | File input | `:858-882` | same as H13 | ✅ |
| H15 | File input `accept` | `:1025` | **hardcoded** long list (`text/*,.md,…,.excalidraw,.yaml,…`) — intentionally broader than `allExtensions()` so unknown text files open as markdown | ℹ documented deviation |
| H16 | Save / export | `handleSave :884-…` | `.exportMimeType`, `.exportExtension`, `.label` | ✅ |

### 4.1 Ingestion sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as User / CLI
    participant H as EditorWithProview (host)
    participant R as documentTypeRegistry
    participant P as plugin
    participant V as RenderPane

    rect rgb(235,245,255)
    note over U,R: New tab (explicit kind)
    U->>H: pick "New <label>"
    H->>R: get(kind)
    R-->>H: plugin
    H->>H: doc = {kind, content: plugin.defaultContent, title: plugin.defaultTitle(n)}
    end

    rect rgb(240,255,240)
    note over U,R: Paste into textarea
    U->>H: paste
    H->>H: resultingText = before + converted + after
    H->>R: detect(resultingText)
    R->>P: detect(text) by priority desc
    P-->>R: true (first match)
    R-->>H: kind
    alt kind changed or LaTeX converted
      H->>H: preventDefault, set content + kind
    else
      H->>H: let browser paste
    end
    end

    rect rgb(255,250,235)
    note over U,R: File drop / file input / CLI open
    U->>H: file
    H->>R: getByExtension(ext)
    R-->>H: plugin or undefined
    opt undefined
      H->>R: detect(content)
      R-->>H: kind
    end
    H->>R: stripExtension(name) -> title
    end

    rect rgb(250,240,255)
    note over H,V: Render
    H->>V: content, kind, documentId
    V->>R: get(kind)
    R-->>V: plugin (markdown fallback if unknown)
    V->>P: createElement(plugin.renderer, {content, documentId, mode, onContentChange})
    end
```

### 4.2 Document kind lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created: handleNewTab(kind) / createDocFromText / drop / file / CLI
    Created --> Rendered: RenderPane get(kind)
    Rendered --> Rendered: content edit (kind unchanged)
    Rendered --> Redetected: paste changes resulting text kind
    Redetected --> Rendered: kind := detect(resultingText)
    Rendered --> Persisted: saveState('documents')
    Persisted --> Restored: loadState → doc.kind ?? detect(content)
    Restored --> Rendered: unknown kind → markdown fallback
    Rendered --> Exported: handleSave → exportMimeType + exportExtension
    Exported --> Rendered
    Rendered --> [*]: tab closed (markDeleted)
```

Note: typing in the textarea never re-detects (only paste does). A document keeps its kind until a paste changes it or the user opens a new tab of another kind.

---

## 5. Built-in plugin catalogue

| kind | label | layout | fileExtensions | exportMimeType | exportExt | defaultTitle | tabColor | renderer (lazy?) |
|---|---|---|---|---|---|---|---|---|
| `graphviz` | GraphViz Diagram | split | `.dot` `.gv` | `text/plain` | `.dot` | `Graph-n` | `oklch(0.65 0.18 45)` | `GraphvizPreview` (lazy, WASM) |
| `mermaid` | Mermaid Diagram | split | `.mmd` `.mermaid` | `text/plain` | `.mmd` | `Diagram-n` | `oklch(0.62 0.15 155)` | `MermaidDiagram` (lazy) |
| `excalidraw` | Excalidraw | **canvas** | `.excalidraw` | `application/vnd.excalidraw+json` (`MIME_TYPES.excalidraw`) | `.excalidraw` | `Drawing-n` | `oklch(0.72 0.17 85)` | `ExcalidrawSurface` (lazy) |
| `react` | React Component | split | `.jsx` `.tsx` | `text/javascript` | `.tsx` | `Component-n` | `oklch(0.65 0.15 220)` | `ReactPreview` (eager; Shared/Isolated modes inside) |
| `json` | JSON | split | `.json` | `application/json` | `.json` | `data-n` | `oklch(0.65 0.15 100)` | `JsonPreview` (eager) |
| `url` | Web Article | split | `.url.html` | `text/html` | `.url.html` | `Article-n` | `oklch(0.62 0.15 245)` | `UrlPreview` (lazy) |
| `html` | HTML | split | `.html` `.htm` | `text/html` | `.html` | `Page-n` | `oklch(0.62 0.16 45)` | `HtmlPreview` (eager, sandboxed iframe) |
| `markdown` | Markdown | split | `.md` `.mdx` `.markdown` | `text/markdown` | `.md` | `Untitled-n` | `oklch(0.60 0.10 250)` | `MarkdownRenderer_orig` via wrapper (eager) |

Registration order in the barrel: markdown, mermaid, html, react, json, excalidraw, graphviz, url. Order only matters for the react/json tie (§ 8 F-1).

---

## 6. Authoring a new doctype — conformance procedure

1. **Renderer.** Build `src/components/markdown/<Name>Preview.tsx` accepting `RendererProps`. If it is heavy, do not import it directly; the plugin wraps it in `lazy()`.
2. **Plugin file.** `src/lib/document-types/plugins/<kind>.ts` exporting `const <kind>Plugin: DocumentTypePlugin`. Put a pure, exported detector next to it (`is<Kind>Text`) so it is node-testable without React.
3. **Pick a priority** from § 3.1. If your detector can fire on another plugin's content, your priority must be strictly above that plugin's and you must add a negative test proving the other plugin's default content is not claimed.
4. **Register** in `index.ts`: one `import` + one `register()` line. Nothing else in the app changes.
5. **Tests (minimum).** Positive detect, negative detect against every other built-in's `defaultContent`, `getByExtension` for each extension, and a `stripExtension` round-trip.
6. **Live gate.** Per `docs/protocols/RELEASE_PROTOCOL.md`: rebuild containers, open the app in the user's Chrome, create the new kind via the New menu, paste its content into a markdown tab and watch the kind flip, drop a file with its extension, save, and confirm 0 console errors. Screenshot each step; append the run to the kb ledger.

### 6.1 Checklist

- [ ] `kind` lowercase, unique, never reused
- [ ] `detect` pure, peeks ≤ ~400 chars, no `JSON.parse` of whole documents unless cheap (json plugin is the sanctioned exception)
- [ ] `fileExtensions` disjoint with every other plugin (grep `fileExtensions:`)
- [ ] `exportExtension ∈ fileExtensions`
- [ ] renderer default-exported wrapper with `displayName`
- [ ] heavy deps lazy; verified in the network panel (no chunk until first render)
- [ ] added to `KIND_CODE` **until F-2 is fixed**

---

## 7. State of the art (checked 2026-11-08) and where this design sits

| System | Selector / detection | Conflict resolution | Renderer binding | Notes |
|---|---|---|---|---|
| **mdeditor (this spec)** | content sniff `detect(text)` + extension map | numeric `priority`, stable-sort tie | `renderer: ComponentType<RendererProps>`, lazy allowed | content-first; extension is a fast path only on file ingestion |
| VS Code `contributes.customEditors` | `selector[].filenamePattern` globs | `priority: "default" \| "option"`; multiple defaults → user picks | `viewType` → `CustomEditorProvider` | declarative, filename-only; no content sniffing ([Custom Editor API](https://code.visualstudio.com/api/extension-guides/custom-editors), [contribution points](https://code.visualstudio.com/api/references/contribution-points)) |
| Obsidian `registerExtensions` / `registerView` | extension → view type | registering a taken extension **throws** | `registerView(type, leaf => View)` | extension-only; `.md` reserved ([designdebt.club](https://designdebt.club/register-a-new-file-type-in-obsidian/), [obsd.any](https://github.com/bdsqqq/obsd.any)) |
| Scalar API Reference `documentTypes` (PR #10816) | `detect(document)` predicate | first match, checked before built-ins | `content: { component }` | closest analogue: content-sniffing plugins with a component renderer ([PR](https://github.com/scalar/scalar/pull/10816)) |
| Foundry renderer registry proposal | extension / MIME / `Supports(probe)` | "must be deterministic" (open) | `Render(ctx, source) → html + metadata` | asks for cache keys / assets in the renderer result ([issue #107](https://github.com/sphireinc/Foundry/issues/107)) |
| Mendix Web Extensibility | declared document `type` | n/a | `editorEntryPoint` | type + editor pairing ([docs](https://docs.mendix.com/apidocs-mxsdk/apidocs/web-extensibility-api-11/custom-blob-document-api/)) |

Design position: mdeditor is the only one of these that does **content sniffing on paste**, which is what a paste-first editor needs. It matches Scalar's `detect` shape and VS Code's explicit-priority idea, but with a numeric total order instead of VS Code's two-tier + user choice. The gaps the others expose (duplicate-extension rejection in Obsidian, renderer metadata in Foundry) are listed as F-1/F-3/F-7 below.

Generic lessons are already promoted to the kb: `reference/patterns/content-type-plugin-registry-and-preview-embedding-patterns`.

---

## 8. Findings — contract leaks and under-specified behavior

Each is a defect against § 4's "host never branches on kind" rule or an unspecified edge. Severity: S1 low … S3 high.

| ID | Sev | Finding | Evidence | Minimal fix |
|---|---|---|---|---|
| F-1 | S1 | **Priority tie `react`=8 / `json`=8** resolved by stable-sort registration order; undocumented, and `register()` does not warn | `react-component.ts:53`, `json.ts:29`, `registry.ts:16-18` | `console.warn` on duplicate priority in `register()`; bump json to 7 |
| F-2 | S2 | **`KIND_CODE` and `groupOf` hardcode kinds in the host.** A new plugin gets no chip code (falls back to raw kind) and lands in "Data & web" | `EditorWithProview.tsx:608`, `:616-617` | Add `readonly chipCode: string` and `readonly group: 'Markdown' \| 'Diagrams' \| 'Data & web'` to `DocumentTypePlugin`; delete both maps |
| F-3 | S1 | **`stripExtension` is first-match in priority order, not longest-match.** Works today only because `url` (6) outranks `html` (5) so `.url.html` is tested before `.html` | `registry.ts:99-108` | sort `allExtensions()` by length desc inside `stripExtension` |
| F-4 | S2 | **Host special-cases `excalidraw`** to decide whether the canvas layout is usable (`isExcalidrawContentValid`) | `EditorWithProview.tsx:395-399` | optional `readonly canUseCanvas?: (content: string) => boolean` on the plugin; host calls it generically |
| F-5 | S2 | **URL ingestion bypasses the registry**: `isHttpUrl` check and literal `kind: 'url'` in two places | `:704`, `:947` (+ `:716` `isHttpUrl`) | optional `readonly ingest?: (text) => Promise<{content,title}> \| null` hook, or at least `urlPlugin.kind` instead of the literal |
| F-6 | S1 | `tabIconColor` declared, never consumed | `types.ts:83`; zero references in `src/` | remove from the contract or implement in tab rendering |
| F-7 | S1 | `fileExtensions` overlap is not validated at `register()` | `registry.ts:27-35` | warn when a new plugin claims an extension another plugin already owns |
| F-8 | S1 | `detect()` falls back to the literal `'markdown'` even when no plugin has that kind, so `get()` then throws; only reachable in tests after `_reset()` | `registry.ts:48`, `:60-66` | document (done here) or make the fallback kind a registry parameter |
| F-9 | S1 | Only one registry-level test exists; no test covers `getByExtension`, `stripExtension`, priority order, or the negative matrix | `react-text.test.mjs` | add `registry.test.mjs` per § 6 step 5 |

Fixing F-2, F-4, F-5 makes the host fully generic; the plugin contract gains three optional fields and one required pair.

---

## 9. Versioning and compatibility policy

- This document version tracks the **contract**, not the app version. Bump MINOR when an optional field is added, MAJOR when a required field is added or semantics of `detect`/`get` fallback change.
- Persisted `kind` strings are a public, forever-stable namespace. A plugin may be removed (documents fall back to markdown) but a `kind` may never be reassigned to a different format.
- Priorities of built-ins are part of the contract (§ 3.1); changing one requires re-running the negative detection matrix.

---

## 10. Provenance

Read on 2026-11-08 from `development` @ `63ab1cd` via jcodemunch (`local/mdeditor-e1f0b513`, reindexed 2026-11-08 12:50 MST): `types.ts`, `registry.ts`, `index.ts`, all eight `plugins/*.ts`, `react-text.test.mjs`, `excalidraw-file.ts:26-36`, and `EditorWithProview.tsx` lines 1-47, 180-226, 388-475, 585-660, 672-790, 855-905 plus regex sweeps for `documentTypeRegistry`, `KIND_CODE`, `tabIconColor`, `allExtensions(`, `kind: 'url'`, `accept=`. Mermaid diagrams validated with the Mermaid Chart validator (4/4 valid). External sources are dated in § 7.
