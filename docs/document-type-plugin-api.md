# Document Type Plugin API — Specification v2.0.0

| Field | Value |
|---|---|
| Status | **v2.0.0**. Code verified at `489489e` on `fix/doctype-plugin-hardening` (2026-11-10); commits after it change nothing in the contract (`src/lib/document-types/**`) or in the host paths this document describes: they change docs, `CLAUDE.md`, three lines of `compose.yml` (the fixed project name `name: mdeditor` plus a two-line comment), the persistence client and db-sidecar (`src/lib/storage.ts`, `src/lib/adopt-merged.ts` and its test in the `test:persistence` script, `db-sidecar/`, `nginx.conf`), the host's persistence wiring and Save handler in `src/app/DocumentWorkspace.tsx`, and the in-page links of the HTML and URL previews. (That is history between two commits; the host-diff gate in § 7.7 compares against your own starting commit, and there the host files MUST be unchanged.) Live evidence: PlantUML (run `r2026-11-11-empirical-live-plantuml`), CSV and a CodeMirror 6 canvas (run `r2026-11-16-empirical-live-csv-cm6`) were each built from this document alone and passed the § 7 live checks on `https://adagio.local:5250`, except the Save-to-file step, which failed for every kind in that automated run (run report, D1); Save is not part of the live acceptance in § 7.7. Code quotes marked `<!-- VERBATIM:path -->` are exact copies of that commit |
| Supersedes | v1.0.0 of this file (commit `f149b43`), `docs/document-type-architecture.md`, `docs/metaprompt-add-document-type.md`, `docs/example-html-document-type-prompt.md`, `docs/registry-implementation-plan.md` |
| Audience | A coding agent or developer adding a document type who has read nothing else in this repository |
| Normative keywords | MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as defined in RFC 2119 |
| Date | 2026-11-10 (contract and code); procedures and evidence last revised 2026-11-16 |

---

## 0. Summary

mdeditor opens many kinds of text documents: Markdown, Mermaid, GraphViz, Excalidraw, React components, JSON, web articles and HTML. Each kind is a **document type plugin** ("doctype"). A doctype is one plain object of type `DocumentTypePlugin` that says how to recognise the text, how to render it, which file extensions it owns, how to export it, and how it looks in the tab bar.

The architecture has three parts:

- **Host.** The editor shell `src/app/DocumentWorkspace.tsx`, the registry, the barrel and the `mde` CLI. The host never mentions a specific kind.
- **Contract.** `src/lib/document-types/types.ts`. It defines `DocumentTypePlugin`, `RendererProps` and `DocumentGroup`. This specification versions the contract.
- **Plugin.** One file under `src/lib/document-types/plugins/`, a host-free detector file, and a renderer component.

To add a doctype you write the plugin files and add exactly **four registration lines** outside them, plus one more `bin/mde.mjs` entry per additional extension: two in the barrel, one per extension in `bin/mde.mjs`, and one test path in `package.json`. Section 7 is a complete, copy-paste example. If you only read one section, read section 7.

---

## 1. The pluggable pattern: Host, Contract, Plugin

| Object | Files | Owns | Changes when a doctype is added |
|---|---|---|---|
| Host | `src/app/DocumentWorkspace.tsx`, `src/lib/document-types/registry.ts`, `src/lib/document-types/index.ts`, `bin/mde.mjs`, `package.json` | Tabs, chips, groups, menus, paste/drop/open/restore, persistence, export, layout shell, fallback | Only the four registration lines of § 7.6, plus the sanctioned extras § 7.0a lists for your kind (dependency and server-URL lines) |
| Contract | `src/lib/document-types/types.ts` | The shape every plugin MUST satisfy and every guarantee the host makes to it | Never. Changing it is a contract version bump (§ 10) |
| Plugin | `plugins/<kind>.ts`, `plugins/<kind>-text.ts`, `plugins/<kind>-text.test.mjs`, `src/components/markdown/<Name>Preview.tsx` | Detection, rendering, file extensions, defaults, presentation metadata | Created |

The registry and the document lifecycle are host internals. Plugins call nothing in the registry. Plugins are inert values that the host reads.

**Invariant: the host is closed under plugin addition.** Adding, removing or changing a plugin MUST NOT require any edit to `DocumentWorkspace.tsx` or `registry.ts`. Any kind name string, kind-specific import, or kind-specific branch in the host is a defect against this specification. Section 11 lists the leaks v2.0.0 removed.

See diagram § 9.5 for the ownership map.

---

## 2. Contract

### 2.1 Source of truth

The JSDoc in `types.ts` is normative. The block below quotes it.

<!-- VERBATIM:src/lib/document-types/types.ts (from the first import; the file's header comment is omitted) -->
```ts
import type { ComponentType } from 'react'

/**
 * Picker groups, in display order.  A plugin's `group` MUST be one of these.
 * The host iterates this tuple to build the Ctrl+K picker sections.
 */
export const DOCUMENT_GROUPS = ['Markdown', 'Diagrams', 'Data & web'] as const

/** One of the entries of {@link DOCUMENT_GROUPS}. */
export type DocumentGroup = (typeof DOCUMENT_GROUPS)[number]

/**
 * Universal props contract for all renderer components.
 *
 * A renderer MUST accept exactly these props.  A component with a different
 * prop shape MUST be wrapped by an adapter inside the plugin file.
 * Every callback is optional: a renderer MUST work when it is absent.
 */
export interface RendererProps {
  /** The full document text.  Renderers MUST treat it as read-only. */
  content: string
  /** Id of the owning tab.  Absent in previews outside a tab. */
  documentId?: string
  mode?: 'preview' | 'editor'
  /** Called with the complete replacement text when the renderer edits the document. */
  onContentChange?: (next: string) => void
  /**
   * Called with a new tab title when the renderer learns one (for example
   * after fetching a page).  The host renames the tab; renderers MUST NOT
   * assume the call has any other effect.
   */
  onTitleChange?: (title: string) => void
}

/**
 * A document-type plugin.
 *
 * All properties are `readonly` — plugins are immutable once registered.
 */
export interface DocumentTypePlugin {
  /**
   * Unique lowercase identifier (e.g. 'markdown', 'mermaid', 'html').
   *
   * MUST be lowercase.  The kind is persisted in storage, so it is a namespace
   * forever: a shipped kind MUST NOT be renamed or reused for
   * another meaning.  Unknown stored kinds fall back to the markdown plugin.
   */
  readonly kind: string

  /** Human-readable label for menus and UI (e.g. 'Markdown', 'Mermaid Diagram'). */
  readonly label: string

  /**
   * Short badge text shown on the tab chip.
   *
   * MUST be 1 to 4 uppercase ASCII characters (e.g. 'MD', 'MMD', 'DRAW').
   */
  readonly chipCode: string

  /**
   * Picker section this type is listed under.
   *
   * MUST be an entry of {@link DOCUMENT_GROUPS}.
   */
  readonly group: DocumentGroup

  /**
   * Icon component (from lucide-react) shown on tabs and menus.
   *
   * The host sizes it by passing a `className`; the component MUST apply it.
   */
  readonly icon: ComponentType<{ className?: string }>

  /**
   * Detection heuristic — returns `true` when `text` looks like this type.
   *
   * **Contract:**
   * - MUST be pure (no side effects).
   * - MUST be fast  (called on every paste / drop / load).
   * - MUST be deterministic.
   * - MUST NOT throw.
   * - MUST accept the plugin's own non-empty `defaultContent`.  A plugin whose
   *   `defaultContent` is empty is exempt: the host only re-detects on paste
   *   into an empty document.
   * - SHOULD be anchored to the start of the text so prose that merely mentions
   *   the syntax is not claimed.
   */
  readonly detect: (text: string) => boolean

  /**
   * Priority for the detection pipeline.
   * Higher values are checked first.
   *
   * MUST be a finite number.  SHOULD be unique across plugins: equal priorities
   * are resolved by registration order (earlier wins) and the registry warns.
   *
   * Convention: markdown = 0 (fallback), html = 5, url = 6, json = 7,
   * react = 8, excalidraw = 9, mermaid = 10, graphviz = 11.  A type that another
   * plugin's detector would otherwise claim MUST use a higher priority than that plugin.
   */
  readonly priority: number

  /** React component that renders this document type's content. */
  readonly renderer: ComponentType<RendererProps>

  /**
   * Preferred shell layout for this document type.
   * - `split`: textarea editor + preview pane
   * - `canvas`: plugin owns the editing surface
   */
  readonly layout: 'split' | 'canvas'

  /**
   * Whether the canvas shell can edit this `content`.
   *
   * MUST be pure and MUST NOT throw.  The host reads it only when
   * `layout === 'canvas'`; when it returns `false` the host falls back to the
   * split shell so the user can repair the text.  When absent the canvas is
   * always usable.
   */
  readonly canUseCanvas?: (content: string) => boolean

  /**
   * File extensions this type handles (e.g. ['.md', '.mdx']).
   *
   * Every entry MUST be lowercase with a leading dot and MAY contain further
   * dots (e.g. '.url.html').  Entries MUST be disjoint from every other
   * plugin's; on overlap the registry warns and the plugin that sorts first (higher
   * priority, then earlier registration) owns the extension.  The host matches by longest suffix, so '.url.html' beats
   * '.html'.  Plugins are text-only: files are read with `readAsText`.
   */
  readonly fileExtensions: readonly string[]

  /** IANA MIME type used when exporting / saving. */
  readonly exportMimeType: string

  /** Primary file extension appended on export.  MUST be an entry of `fileExtensions`. */
  readonly exportExtension: string

  /** Default content template for newly created documents.  MAY be empty. */
  readonly defaultContent: string

  /** Title generator for new tabs (receives a 1-based counter). */
  readonly defaultTitle: (n: number) => string

  /** Accent color for the tab header (CSS color value, e.g. oklch(...)). */
  readonly tabColor: string

  /**
   * Rewrites ingested text into this type's canonical form.
   *
   * The host applies it AFTER `detect` has chosen this plugin, to text that
   * enters a document: paste into an empty document, text drop, file drop,
   * file picker, CLI open and the `mdeCreateDoc` bridge.  When the document
   * already has content, a paste applies the active plugin's `normalize` to
   * the pasted fragment only.  It MUST be pure and MUST NOT throw.  The result
   * SHOULD still be accepted by `detect`.  Absent means identity.
   */
  readonly normalize?: (text: string) => string

  /**
   * Claims dropped or pasted text that should be fetched into a document.
   *
   * Returns `null` when the plugin does not claim `text`.  Otherwise returns a
   * thunk.  The claim step MUST be synchronous and MUST NOT perform side
   * effects (no network, no storage).  The host calls the thunk only when it
   * auto-fetches; the thunk MAY reject, in which case the host falls back to
   * its manual flow.  The resolved `content` MUST be accepted by this plugin's
   * `detect`.
   */
  readonly ingest?: (
    text: string,
  ) => (() => Promise<{ content: string; title: string }>) | null
}
```
<!-- /VERBATIM -->

`tabIconColor` no longer exists. A plugin that sets it fails `pnpm typecheck` with an excess-property error.

### 2.2 Field reference

Every field is `readonly`. A plugin object MUST NOT be mutated after `register()`. "Read by" names the host code that consumes the field. "Failure if wrong" is what a user or a gate sees.

| Field | Type | Req | Read by, when | Constraints | Failure if wrong |
|---|---|---|---|---|---|
| `kind` | `string` | MUST | Stored in every `EditorDocument.kind`; `get(kind)` on every render; persisted to the db sidecar and localStorage | Lowercase `[a-z][a-z0-9-]*`. Unique across plugins. A forever namespace: once shipped it MUST NOT be renamed or reused for another format | Duplicate kind: second `register()` overwrites the first and warns. Renamed kind: saved documents of the old kind render as Markdown |
| `label` | `string` | MUST | Tab rail meta, "New `label`" menu item, Ctrl+K entry, save-dialog description, textarea placeholder | Title Case, ≤ 24 characters | Cosmetic only |
| `icon` | `ComponentType<{ className?: string }>` | MUST | Tab (`h-3.5 w-3.5`) and new-tab menu (`h-4 w-4`); host passes `className` | A `lucide-react` icon or any component that accepts `className` and applies it to its root element. Lucide icons are `ForwardRefExoticComponent`s, which satisfy `ComponentType<{ className?: string }>`; import them by name (`import { FileSpreadsheet } from 'lucide-react'`) | Typecheck error if not a component |
| `detect` | `(text: string) => boolean` | MUST | `registry.detect()` on paste into an empty document, text drop, file drop or picker open with an unregistered extension, state restore of documents without `kind`, and the `window.mdeCreateDoc` bridge | Pure, deterministic, no I/O, MUST NOT throw, SHOULD return within 1 ms for 100 KB input (peek a prefix, do not fully parse unless cheap). MUST return `true` for the plugin's own `defaultContent` unless `defaultContent` is `''`. SHOULD live in a host-free `<kind>-text.ts` so Node tests can import it (§ 7.2) | Throw: the whole detection pipeline throws and the paste or drop fails. False positive: other kinds' content is mis-typed (§ 5) |
| `priority` | `number` | MUST | `register()` sorts by it descending; ties keep registration order | MUST be finite. SHOULD be a unique integer; a tie makes the registry warn and earlier registration wins. Choose by § 5.3. Side effect: the new-tab menu lists plugins in `all()` order, so priority also sets your menu position (higher is nearer the top) | Wrong slot: your detector steals another kind's content or never wins |
| `renderer` | `ComponentType<RendererProps>` | MUST | `RenderPane` creates it for the active document on every render | The value assigned here is the wrapper defined in `plugins/<kind>.ts`; that wrapper MUST be the file's default export and MUST set `displayName`. Heavy dependencies MUST be behind `React.lazy` inside a `Suspense` (§ 2.4) | A throw inside the renderer shows the React error boundary for that tab only |
| `layout` | `'split' \| 'canvas'` | MUST | `RenderPane` padding/overflow and the shell choice | `'split'`: host shows a textarea plus your preview, passes `mode:'preview'`. `'canvas'`: host hides the textarea, passes `mode:'editor'`, and your renderer is the editor | A `'canvas'` plugin that never calls `onContentChange` loses edits |
| `fileExtensions` | `readonly string[]` | MUST | `getByFileName`, `getByExtension`, `stripExtension`, `allExtensions` (file picker `accept`), and the `mde` CLI parity test | Each entry lowercase, starts with `.`, multi-dot allowed (`.url.html`). MUST be disjoint from every other plugin's entries. MUST equal the set added to `bin/mde.mjs`. MUST be written in `plugins/<kind>.ts` as an inline array literal of single-quoted strings (`fileExtensions: ['.csv']`), because the parity test `bin/mde-extensions.test.mjs` parses the source text; a constant, spread or double-quoted string is invisible to it. MUST NOT contain any entry of `DANGEROUS_EXTENSIONS` in `src/lib/file-validation.ts`; note that the drop and picker validator checks only the text after the last dot, and the CLI path does not validate at all | Overlap: registry warns and the plugin that sorts first (higher priority, then earlier registration) owns the extension. Missing CLI line: `pnpm test` fails the parity test |
| `exportMimeType` | `string` | MUST | Save: `Blob` type and `showSaveFilePicker` `types.accept` key | Valid IANA media type | Browser save picker rejects the type |
| `exportExtension` | `string` | MUST | Save: filename suffix and picker `accept` value | MUST be a member of `fileExtensions` | Saved file reopens as another kind |
| `defaultContent` | `string` | MUST | New tab of this kind | SHOULD be non-empty and accepted by your own `detect`; then MUST be accepted. MAY be `''` (the url plugin), with a comment saying why | Empty default: the new tab is an empty document, so the user's first paste into it is re-detected (G4) and can flip the tab to another kind |
| `defaultTitle` | `(n: number) => string` | MUST | New tab, text drop, bridge-created document | `n` is 1-based. Pure. No file extension in the result | Cosmetic |
| `tabColor` | `string` | MUST | Tab accent | Any CSS color. Built-ins use `oklch(L C H)` with L 0.60–0.72 | Cosmetic |
| `chipCode` | `string` | MUST | Tab chip in non-rail mode | 1–4 uppercase ASCII characters, unique across plugins | Cosmetic; a duplicate confuses users |
| `group` | `DocumentGroup` | MUST | Ctrl+K switcher groups, iterated in `DOCUMENT_GROUPS` order | One of `'Markdown'`, `'Diagrams'`, `'Data & web'` | Typecheck error for any other string |
| `normalize` | `(text: string) => string` | MAY | Host helper `normalizeFor(kind, text)` on every ingest path (G4, G5, G6, G7b), after `detect` chose the plugin; on a paste into a non-empty document, applied by the active plugin to the pasted fragment only | Pure, MUST NOT throw. The result SHOULD still satisfy `detect`. Absent means identity. The markdown plugin uses it to rewrite LaTeX delimiters (`convertLatexDelimiters` in host-free `plugins/markdown-text.ts`); most doctypes omit it | A throw breaks the paste or drop. A result that fails `detect` makes a later empty-document paste re-type the content |
| `canUseCanvas` | `(content: string) => boolean` | MAY | Read only when `layout === 'canvas'`, on every render of the active document | Pure, MUST NOT throw. Absent means `true`. Return `false` when the content cannot be opened in your canvas; the host then shows the split shell so the user can repair the text | Absent on a fragile canvas: corrupt content opens an unusable canvas |
| `ingest` | `(text) => (() => Promise<{content, title}>) \| null` | MAY | `findIngestor(text)` on text drop, and on the URL modal result | Most doctypes MUST omit it. The host's manual fallback for a claimed text is the URL modal, so `ingest` MUST claim only a single `http(s)://` URL. The outer call claims the text: synchronous, pure, no I/O, MUST NOT throw; return `null` to decline. The returned thunk does the work (for example a fetch) and runs only when the host decides to auto-fetch. The resolved `content` MUST satisfy this plugin's `detect` | Side effects in the outer call fire on every drop, including declined ones |

### 2.3 `RendererProps`

| Prop | Always passed | Meaning |
|---|---|---|
| `content` | yes | Current document text |
| `documentId` | yes | Stable per tab. Use it as a key for per-document caches |
| `mode` | yes | `'editor'` if and only if `plugin.layout === 'canvas'`, else `'preview'` |
| `onContentChange` | yes | Replace the document text. A `'split'` renderer SHOULD NOT call it except to complete a pending action the user started inside the preview (the url plugin's fetch form) |
| `onTitleChange` | yes | Rename the tab. Same restriction as `onContentChange` |

Renderers MUST NOT use window events, globals or imports from the host to talk to the host. These two callbacks are the only channel. Both are optional in the type even though the host always passes them: call them as `onContentChange?.(next)`, never with a non-null assertion `!`.

### 2.4 Renderer adaptation rule

If an existing component has a different prop shape, wrap it; do not change it. Heavy renderers MUST be lazy so their chunk loads only when the kind is first shown. The pattern used by graphviz, mermaid, excalidraw and url:

```ts
const LazyX = lazy(() => import('@/components/markdown/XPreview'))

function XRendererWrapper(props: RendererProps) {
  return createElement(Suspense, { fallback: createElement('div', null, 'Loading…') }, createElement(LazyX, props))
}
XRendererWrapper.displayName = 'XRendererWrapper'
export default XRendererWrapper
```

Write plugin files as `.ts` with `createElement`, not `.tsx` with JSX. ESLint applies the rule `react-refresh/only-export-components` to `**/*.{ts,tsx}`, but the plugin itself scans only `.tsx` and `.jsx` files (and `.js` with `checkJS`), so a `.ts` plugin file is skipped. In a `.tsx` file that exports both a component and a plugin object, the rule warns, and `--max-warnings 0` turns that into a lint failure.

### 2.5 Text-only rule

Every doctype is text. The host reads files with `FileReader.readAsText` after `src/lib/file-validation.ts` rejects binary content and dangerous extensions. A binary format (images, PDF, XLSX) cannot be a doctype under this contract.

---

## 3. Host guarantees

### 3.1 What the host does for every plugin

| # | Concern | Host behaviour | Plugin fields used |
|---|---|---|---|
| G1 | New-tab menu and Ctrl+K | One "New `label`" item per plugin in `all()` order; switcher groups in `DOCUMENT_GROUPS` order | `label`, `icon`, `group` |
| G2 | Tabs | Icon, accent, chip | `icon`, `tabColor`, `chipCode`, `label` |
| G3 | New tab | `{ kind, content: defaultContent, title: defaultTitle(n) }` | `kind`, `defaultContent`, `defaultTitle` |
| G4 | Paste | Document empty (`!content.trim()`): detect the raw resulting text, then apply the detected plugin's `normalize` to the whole text; the kind may change. Document not empty: keep the active kind and apply the active plugin's `normalize` to the pasted fragment only | `detect`, `priority` |
| G5 | Text drop | `findIngestor(text)`; on a hit the host runs the thunk if auto-fetch is on, else opens the URL modal. Without a hit it calls `detect(text)` on the raw text, applies that plugin's `normalize`, and creates a document. If a drag carries both files and `text/plain`, the text wins and the files are ignored (rare; low impact) | `ingest`, `detect`, `normalize`, `defaultTitle` |
| G6 | File drop, file picker, CLI open | Kind = `getByFileName(name)?.plugin.kind ?? detect(rawContent)`. The `detect` fallback is reachable only from drop and picker: `bin/mde.mjs` opens only files whose name ends with an entry of `SUPPORTED_EXTENSIONS` and rejects others with `Unsupported file type: <path>`. The CLI uses that list only as a yes/no filter (order is irrelevant). It reads each file on the host and sends `POST /api/mde-open` with the body `{ files: [{ filePath, content }] }`; the dev server's `parseMdeOpenBody` never reads the disk, so this works against the containerized dev server; the old `{ filePaths }` body opens nothing (HTTP 200 with `opened: 0`). Each CLI document gets the stable id `doc-ext-<SHA-1 prefix of filePath>`. A second `mde` run on a path that is already open opens nothing: close the earlier tab first, and put its `doc-ext-…` id on your cleanup allow-list. The server delivers the files over the Vite websocket when a page is connected, and otherwise queues them for the next page load; its response reports `clients`, and the CLI opens a browser tab only when `clients` is 0. The host then routes each file with `getByFileName`. Then content = that plugin's `normalize(rawContent)`. An empty file opens an empty tab; title = `stripExtension(basename)`. For CLI opens, the title that `src/lib/vite-plugin-mde-server.ts` computes on the server (cut at the last dot) is ignored; the host recomputes it with `stripExtension`, so `a.url.html` becomes `a` | `fileExtensions`, `detect` |
| G7 | File picker `accept` | `FILE_PICKER_ACCEPT` in the host: `text/*`, every `allExtensions()` entry, then a fixed list of generic text extensions (`.yaml`, `.toml`, `.csv`, `.log`, …) that open as `FALLBACK_KIND`. A duplicate between that list and a plugin's `fileExtensions` (for example `.csv`) is harmless. Plugin authors MUST NOT edit the host list; registering `fileExtensions` is enough | `fileExtensions` |
| G7b | Bridge `window.mdeCreateDoc(text)` | Used by a React preview's "Open in MDE" action: `detect(text)` on the raw text, then `normalize`, then a new document titled `defaultTitle(n)` | `detect`, `normalize`, `defaultTitle` |
| G8 | Restore | `doc.kind ?? detect(doc.content)`; documents with a kind are never re-detected on load | `detect` |
| G9 | Render | `get(kind)`, then `createElement(renderer, { content, documentId, mode, onContentChange, onTitleChange })`. `RenderPane` re-renders only when `content`, `kind` or `documentId` changes; the callbacks are stable per document and are not compared | `renderer`, `layout` |
| G10 | Shell | Canvas shell when `layout === 'canvas' && (canUseCanvas?.(content) ?? true)`, else split shell | `layout`, `canUseCanvas` |
| G11b | Persistence integrity | The db-sidecar and the dev-server plugin decode each request body once as UTF-8, so non-ASCII document text round-trips unchanged | — |
| G11 | Save | Blob of `content` with `exportMimeType`. Suggested filename is the tab title, plus `exportExtension` unless the title already ends with it (case-insensitive). After a save through the file picker, the tab title becomes the chosen file name | `exportMimeType`, `exportExtension`, `label` |
| G12 | Fallback | Unknown or removed kinds render as `FALLBACK_KIND` (`'markdown'`); content is kept | — |

### 3.2 What the host never does

- It never compares `kind` with a literal, imports a plugin file, or branches on a plugin identity.
- It never calls `detect` while the user types. Only these paths detect: paste into an empty document (G4), text drop without an ingestor hit and the URL modal result without one (G5), file drop or picker open with an unregistered extension (G6; the CLI never opens one), the `mdeCreateDoc` bridge (G7b), and restore of a document without a kind (G8).
- It never re-detects a document that already has a kind, except the empty-document paste in G4.
- It never mutates a plugin object.
- It never runs `normalize` on typed text, and never runs `detect` on normalized text: detection always sees the raw input.
- It never passes binary data to a plugin.

---

## 4. Registry API reference

Module `src/lib/document-types/registry.ts`, re-exported from the barrel as `documentTypeRegistry`. State is a `Map<kind, plugin>` plus a cached array sorted by priority descending. All functions are synchronous. Plugins MUST NOT call the registry; tests MAY. n is the number of plugins and E the total number of extensions.

| Function | Signature | Semantics | Cost | Errors and warnings |
|---|---|---|---|---|
| `FALLBACK_KIND` | `'markdown'` constant | Kind returned by `detect` when nothing matches and used by `get` for unknown kinds | — | — |
| `register` | `(plugin: DocumentTypePlugin) => void` | Upsert by `kind`, then stable re-sort: priority descending, ties in registration order | O(n log n) | Never throws. Warns on same-kind overwrite, on priority tie, and on extension overlap (texts below) |
| `detect` | `(text: string) => string` | Kind of the first plugin in sorted order whose `detect(text)` is `true`, else `FALLBACK_KIND` | O(n · detect) | Propagates a plugin's throw (contract violation) |
| `get` | `(kind: string) => DocumentTypePlugin` | Exact match, else the `FALLBACK_KIND` plugin | O(1) | Throws `Error` matching `/no markdown fallback/` only when the fallback plugin is not registered (barrel not imported, or after `_reset()` in tests) |
| `all` | `() => readonly DocumentTypePlugin[]` | Sorted array; same reference until the next mutation | O(1) | — |
| `allExtensions` | `() => string[]` | Every plugin's `fileExtensions`, flattened in sorted plugin order | O(E) | — |
| `getByExtension` | `(ext: string) => DocumentTypePlugin \| undefined` | Exact extension lookup, case-insensitive, with or without the leading dot. On overlap the first plugin in sorted order wins (higher priority, then earlier registration) | O(E) | — |
| `getByFileName` | `(name: string) => { plugin: DocumentTypePlugin; ext: string } \| undefined` | Longest case-insensitive suffix match of `name` over every registered extension. `Article.url.html` matches `.url.html`, not `.html`, regardless of priority. `name` MUST be longer than the extension: a bare `.md` matches nothing. Equal-length overlaps resolve to the first plugin in sorted order. `ext` is the registered spelling | O(E) | — |
| `stripExtension` | `(filename: string) => string` | `filename` minus the `getByFileName` extension, else unchanged. `scene.excalidraw.md` gives `scene.excalidraw`; `README` and `notes.txt` are returned unchanged (unregistered extensions are kept) | O(E) | — |
| `findIngestor` | `(text: string) => { plugin: DocumentTypePlugin; run: () => Promise<{content: string; title: string}> } \| undefined` | First plugin in sorted order whose `ingest(text)` returns a thunk. The thunk is returned, not invoked | O(n) | Propagates a plugin's throw |
| `_reset` | `() => void` | Clear all state. Tests only (`@internal`) | O(1) | — |

Warning texts, as template literals from the source. The prefix `[DocumentTypeRegistry]` is stable; tests match on it with a regular expression, not on the full text.

<!-- VERBATIM:src/lib/document-types/registry.ts (warning strings) -->
```text
[DocumentTypeRegistry] Plugin "${plugin.kind}" is already registered — overwriting.
[DocumentTypeRegistry] Priority ${plugin.priority} already used by "${sameRank.kind}"
[DocumentTypeRegistry] Extension "${ext}" already owned by "${owner.kind}"
```
<!-- /VERBATIM -->

The built-ins produce no warning at boot. A new plugin that produces one is wrong and MUST be fixed before merge.

---

## 5. Priority and detection

### 5.1 Built-in priority ladder

| Priority | kind | Detector, in short | Must out-rank |
|---|---|---|---|
| 11 | `graphviz` | First 100 characters match `[strict] [di\|sub]graph [name] {` | mermaid (`graph TD` has no brace) |
| 10 | `mermaid` | After optional YAML frontmatter, and skipping leading `%%` comment lines (including `%%{init}%%` directives) and blank lines: at least two non-empty lines; the first word is a diagram starter (including `gitGraph`); the rest of the header line is empty, starts with `:`, or is whitespace plus `TB`, `TD`, `BT`, `RL`, `LR`, `title`, `showData`, `horizontal` or `vertical`. A one-line `flowchart TD` with no body does not match | markdown |
| 9 | `excalidraw` | Starts with `{`; first 400 characters contain `"type"`, `"excalidraw"` and `"elements"` | json |
| 8 | `react` | `isReactText` (`react-text.ts`): `false` when `isHtmlText` (`html-text.ts`) is `true`; fences and inline code removed; one strong or two medium signals; React import anchored to line start | html, json |
| 7 | `json` | Bracket shape and `JSON.parse` succeeds | every text format below it |
| 6 | `url` | Starts with `<!--URL_META:` or is one bare `http(s)://` line | html |
| 5 | `html` | `isHtmlText` (`html-text.ts`, host-free): starts with `<!doctype html`, `<html`, or a block-level tag | markdown |
| 1–4 | free | New text formats with weak signals (csv uses 3) | markdown |
| 0 | `markdown` | Always `true` | — |

Free slots: 1, 2, 3, 4, 12 and above. Slots 5–11 are taken.

### 5.2 Negative detection matrix

Each row is a false positive that existed before v2.0.0 and the test that now pins it.

| Input | Wrongly detected as | Correct kind | Fix | Test |
|---|---|---|---|---|
| `["import React from 'react'"]` | react | json | `reactImportPattern` anchored to line start | `react-text.test.mjs` |
| HTML document with `<script type="module">import …` | react | html | `isReactText` returns `false` when `isHtmlText` is `true` | `react-text.test.mjs` |
| Prose containing inline `` `useState(0)` `` and `` `<App/>` `` | react | markdown | Inline code spans stripped with fences | `react-text.test.mjs` |
| `Timeline of the project` | mermaid | markdown | Header tail must be empty, `:`, or a direction or keyword token, plus a body line | `registry.test.mjs` |
| `Journey to the West` | mermaid | markdown | Same | `registry.test.mjs` |
| Broken Excalidraw JSON | excalidraw canvas error | excalidraw in split shell | `canUseCanvas` | `registry.test.mjs` |

### 5.3 Choosing a priority for a new plugin

Apply these rules in order:

1. Sit below any plugin more specific than you, and above any plugin less specific whose detector also claims your content. List every built-in whose detector returns `true` for some of your content, or whose content your detector accepts, and decide for each which format is more specific. Example: `[1,2]` on two lines is valid JSON and also looks like CSV; JSON is more specific, so csv (3) sits below json (7).
2. Worked case for a JSON-shaped format (your content is a JSON object with a marker key, like excalidraw). json (7) accepts all your content, and excalidraw (9) may too if your marker overlaps. You are more specific than both, so you MUST be above 7, and above 9 if excalidraw's detector also claims you. Slots 8–11 are taken, so use 12 or higher.
3. Every new plugin is above markdown (0): priority MUST be at least 1.
4. Pick a free slot satisfying rules 1–3. Free slots are stated relative to the built-ins only: 1–4, and 12 and above. The examples in this document (csv 3, board 2, toml 4, cm6 1, plantuml 12) are not installed; if one of them, or any other plugin, already occupies your slot, take the next free one. If none exists, the detectors overlap too much; tighten your detector. Priority also sets your position in the new-tab menu (§ 2.2), so a high slot puts you near the top; that is acceptable and not a reason to pick a lower slot.
5. Weak signals (worked example: § 5.4). If a single feature of your format also appears in ordinary Markdown, your detector MUST require at least two independent signals, as `react-text.ts` does (one strong, or two medium). Do not remove `.toml`, `.csv` or any other entry from the host's generic picker list (G7) when you add such a plugin.
6. Obligation: your test file MUST pass the § 8 tests `'negatives: one sample per built-in kind'` and `'positive: own defaultContent is non-empty and detected'`, and the other four tests of the template.

Text formats you invent (typical for a canvas doctype): make line 1 a header `%%<kind>` alone on the line, for example `%%board`. Use that one header check as both `detect` and `canUseCanvas`. The check MUST require the exact token: line 1 equal to `%%<kind>`, not merely starting with `%%`, so your detector never claims Mermaid comments (`%% note`) or other headers (`%%boardx`). Mermaid treats every `%%` line as a comment: since `489489e`, `isMermaidText` skips leading `%%` lines and blank lines, then requires a diagram keyword. Verified 2026-11-10: `%% note\nflowchart TD\n  A --> B` and `%%board\nflowchart TD\n  A --> B` are both mermaid, while `%%board\nsome notes` is not; `isBoardText` is `false` for `%% board` and `%%boardx`. Consequence: a `%%<kind>` document whose next non-comment line is a Mermaid diagram keyword is claimed by mermaid at priority 10 before your plugin is asked, unless your priority is above 10. Choose your format so its second line never starts with a Mermaid keyword, or take a free slot above 11 per the rules above; the board example uses 2 and its content is free text.

### 5.4 Worked example: TOML (rule 5)

A complete second example, in the same order as csv in § 7: detector, renderer, plugin, test, registration. TOML `[section]` headers resemble Markdown task items `- [x] task` and reference links `[id]: https://example.com`, so one signal is not enough. Priority 4: TOML is more specific than markdown (0) and overlaps no other built-in, so any free slot 1–4 works; this example takes 4.

**Detector**

```ts
// src/lib/document-types/plugins/toml-text.ts
const SECTION = /^\[[\w.-]+\]\s*$/m // signal 1: a whole-line [section]
const KEY = /^[\w.-]+\s*=\s*\S/m // signal 2: a key = value line
const REF_LINK = /^\s*\[[^\]]+\]:\s*\S/m // Markdown reference link: reject

export function isTomlText(text: string): boolean {
  const head = text.slice(0, 4000)
  return SECTION.test(head) && KEY.test(head) && !REF_LINK.test(head)
}
```

**Renderer** (the csv shape of § 7.3, with a plain `<pre>`)

```tsx
// src/components/markdown/TomlPreview.tsx
import type { RendererProps } from '@/lib/document-types/types'

export default function TomlPreview({ content }: RendererProps) {
  return <pre style={{ padding: '1rem', margin: 0, whiteSpace: 'pre-wrap', fontFamily: 'monospace' }}>{content}</pre>
}
```

**Plugin**

```ts
// src/lib/document-types/plugins/toml.ts
import { lazy, Suspense, createElement } from 'react'
import { FileCog } from 'lucide-react'
import type { DocumentTypePlugin, RendererProps } from '../types'
import { isTomlText } from './toml-text'

const LazyTomlPreview = lazy(() => import('@/components/markdown/TomlPreview'))

function TomlRendererWrapper(props: RendererProps) {
  return createElement(Suspense, { fallback: createElement('div', null, 'Loading…') }, createElement(LazyTomlPreview, props))
}
TomlRendererWrapper.displayName = 'TomlRendererWrapper'
export default TomlRendererWrapper

export const tomlPlugin: DocumentTypePlugin = {
  kind: 'toml', label: 'TOML', icon: FileCog, detect: isTomlText, priority: 4,
  renderer: TomlRendererWrapper, layout: 'split', fileExtensions: ['.toml'], exportMimeType: 'application/toml',
  exportExtension: '.toml', defaultContent: '[server]\nport = 8080\n',
  defaultTitle: (n: number) => `Config-${n}`, tabColor: 'oklch(0.63 0.13 30)', chipCode: 'TOML', group: 'Data & web',
}
```

**Test**: the filled § 8 template, `src/lib/document-types/plugins/toml-text.test.mjs` (verified 2026-11-11 with the detector, renderer and plugin above: `pnpm typecheck`, `pnpm lint` and `node --test` all pass).

```js
import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'

import { register, detect, getByFileName, stripExtension, _reset } from '../registry.ts'
import { isHtmlText } from './html-text.ts' // real html detector, host-free
import { isTomlText } from './toml-text.ts'
import { DANGEROUS_EXTENSIONS } from '../../file-validation.ts' // imports nothing, loads under Node

const KIND = 'toml'
const PRIORITY = 4 // tomlPlugin.priority
const EXTENSIONS = ['.toml']
const DEFAULT = '[server]\nport = 8080\n' // tomlPlugin.defaultContent
const ALLOW_EMPTY_DEFAULT = false // set true only with a comment saying why the default is empty (§ 2.2)

const isJson = (t) => { try { JSON.parse(t); return true } catch { return false } }

beforeEach(() => _reset())

test('priority is above the markdown fallback', () => {
  assert.ok(PRIORITY > 0)
})

test('extensions are safe: lowercase and none blacklisted', () => {
  for (const ext of EXTENSIONS) {
    assert.equal(ext, ext.toLowerCase())
    // the validator checks only the text after the last dot
    assert.equal(DANGEROUS_EXTENSIONS.has(ext.slice(ext.lastIndexOf('.'))), false, ext)
  }
})

test('positive: own defaultContent is non-empty and detected', () => {
  if (!ALLOW_EMPTY_DEFAULT) assert.notEqual(DEFAULT, '')
  if (DEFAULT) assert.equal(isTomlText(DEFAULT), true)
})

test('negatives: one sample per built-in kind', () => {
  const samples = {
    markdown: '# Title\n\nSome prose.',
    mermaid: 'graph TD\n  A --> B',
    graphviz: 'digraph G {\n  a -> b;\n}',
    json: '{\n  "hello": "world"\n}',
    excalidraw: '{"type":"excalidraw","version":2,"elements":[]}',
    react: "import { useState } from 'react'\nexport default function App() { return <div /> }",
    html: '<!doctype html>\n<html><body></body></html>',
    url: 'https://example.com/article',
    markdownTask: '- [x] task',
    markdownRefLink: '[id]: https://example.com',
    mermaidComment: '%% note\nflowchart TD',
  }
  for (const [name, text] of Object.entries(samples)) {
    assert.equal(isTomlText(text), false, name)
  }
})

test('detector is total: never throws', () => {
  for (const t of ['', ' ', '\n\n', '{', '"', 'x'.repeat(100000)]) {
    assert.doesNotThrow(() => isTomlText(t))
  }
})

test('registry: wins for its own content and owns its extensions', () => {
  register({ kind: 'markdown', label: 'md', priority: 0, detect: () => true, fileExtensions: ['.md'] })
  register({ kind: 'html', label: 'html', priority: 5, detect: isHtmlText, fileExtensions: ['.html', '.htm'] })
  register({ kind: 'json', label: 'json', priority: 7, detect: isJson, fileExtensions: ['.json'] })
  register({ kind: KIND, label: KIND, priority: PRIORITY, detect: isTomlText, fileExtensions: EXTENSIONS })
  if (DEFAULT) assert.equal(detect(DEFAULT), KIND)
  for (const ext of EXTENSIONS) {
    assert.equal(getByFileName(`File${ext.toUpperCase()}`)?.plugin.kind, KIND)
    assert.equal(stripExtension(`File${ext}`), 'File')
  }
})
```

Content detection needs both signals, so a TOML file with only top-level keys (no `[section]`) or only `[[array]]` tables is not detected by content: pasted, it stays markdown. Opened as a `.toml` file it still gets the toml kind, by extension. **Registration lines** (§ 7.6): `import { tomlPlugin } from './plugins/toml'` and `register(tomlPlugin)` in the barrel, `'.toml',` at the end of `SUPPORTED_EXTENSIONS` in `bin/mde.mjs`, and ` src/lib/document-types/plugins/toml-text.test.mjs` at the end of `test:preview`.



---

## 6. Built-in catalogue

<!-- VERBATIM:src/lib/document-types/plugins/*.ts (catalogue values) -->
| kind | label | priority | layout | fileExtensions | exportMimeType | chipCode | group | optional hooks |
|---|---|---|---|---|---|---|---|---|
| `graphviz` | GraphViz Diagram | 11 | split | `.dot` `.gv` | `text/plain` | DOT | Diagrams | — |
| `mermaid` | Mermaid Diagram | 10 | split | `.mmd` `.mermaid` | `text/plain` | MMD | Diagrams | — |
| `excalidraw` | Excalidraw | 9 | canvas | `.excalidraw` | `application/vnd.excalidraw+json` | DRAW | Diagrams | `canUseCanvas` |
| `react` | React Component | 8 | split | `.jsx` `.tsx` | `text/javascript` | TSX | Data & web | — |
| `json` | JSON | 7 | split | `.json` | `application/json` | JSON | Data & web | — |
| `url` | Web Article | 6 | split | `.url.html` | `text/html` | URL | Data & web | `ingest` |
| `html` | HTML | 5 | split | `.html` `.htm` | `text/html` | HTML | Data & web | — |
| `markdown` | Markdown | 0 | split | `.md` `.mdx` `.markdown` | `text/markdown` | MD | Markdown | `normalize` |
<!-- /VERBATIM -->

Barrel registration order: markdown, mermaid, html, react, json, excalidraw, graphviz, url. New plugins are appended.

---

## 7. Worked example: a complete `csv` doctype

This section is complete. Create the four files, add the four lines, run the gates in § 7.7. Paths are relative to the repository root.

### 7.0 Fresh checkout setup

Run once in a new clone or worktree, from its root, before any gate. Shells can reset their directory between tool calls, so start every tool call here too with `Set-Location "<worktree>";` (a `git worktree add` runs in another checkout and leaves you there). Give the worktree or copy a folder name nobody else uses: the base file below is named after it. The checkout MUST contain contract v2: `Select-String -Path src\lib\document-types\types.ts -Pattern 'chipCode' -Quiet` MUST print `True`. Until the contract pull request is merged, that means a worktree based on `fix/doctype-plugin-hardening` (`git worktree add <path> -b <type>/<slug> origin/fix/doctype-plugin-hardening`); `development` still has contract v1 until then, and a plugin written from this document does not typecheck there. If the checkout has no `.git` (for example a `git archive` copy), do the `git init` step in the list below before these commands. Use a tool timeout of at least 600000 ms for each: a cold `pnpm install` took 441 s and `pnpm build` 93 s (measured 2026-11-16), both beyond a default 120 s timeout.

```powershell
pnpm install --frozen-lockfile
Push-Location module-sidecar; pnpm install --frozen-lockfile --ignore-workspace; Pop-Location
pnpm --filter @braisenly/ui build
```

- `module-sidecar` has its own `package.json` and `pnpm-lock.yaml` and is not a workspace package (`pnpm-workspace.yaml` lists only `apps/*` and `design-system/*`), so the root install does not cover it. Without its install, six module-sidecar tests in `test:preview` fail with `@esbuild/win32-x64 could not be found`.
- `@braisenly/ui` is consumed from its built `dist`; the root app has no pre-hook that builds it (the Dockerfile and `apps/tabbar-harness` run the same command). Without it, `pnpm typecheck` reports missing or stale `@braisenly/ui` types.
- After these three commands, `pnpm test:preview` is green on a clean tree (exit 0, verified at `0d678c5`). The install prints `Ignored build scripts: es5-ext, sharp`; that warning is harmless.
- If the checkout has no `.git` (for example a `git archive` copy), run, before the three commands above, `git init`, `git add -A` and `git -c user.name=agent -c user.email=agent@local commit -qm base` (the `-c` options make it work on a machine with no git identity), then record the base.
- Before you change anything, record your starting commit for the host-diff gate (§ 7.7) in a file outside the repository, because agent shells keep no variables between tool calls (when you add several kinds in one tree, record one file per kind; they may hold the same commit): `git rev-parse HEAD | Set-Content "$env:TEMP\mde-plugin-base-<kind>-$(Split-Path (git rev-parse --show-toplevel) -Leaf).txt"`.
- Cleanup of a throwaway worktree after `pnpm install`: `git worktree remove --force <path>` can fail with "Filename too long". Then run `Get-ChildItem '<path>' -Recurse -Force -File | ForEach-Object { $_.Attributes = 'Normal' }` (git object files are read-only and make the delete fail with "Access denied"; on an installed copy the reset takes about 30 s and the whole cleanup about 60 s, so it has not hung), then `[System.IO.Directory]::Delete('<path>', $true)`, then `git worktree prune`. The base file name includes the worktree folder name so that two agents working on the same kind do not overwrite each other's base. For a `git archive` copy there is no worktree: skip `git worktree remove` and `git worktree prune`, delete the copy with the attribute reset and `Delete` above, then `Remove-Item "$env:TEMP\mde-plugin-base-<kind>-<folder>.txt"`.
- Always pass absolute paths to .NET methods such as `[System.IO.File]::WriteAllText` and `[System.IO.Directory]::Delete`. `Set-Location` does not change their working directory (it stays the directory the shell process started in, often the main checkout), so a relative path can write into or delete from the wrong checkout.

### 7.0a Which example to clone

| Your format is… | Clone | Priority guidance | Sanctioned edits beyond the four registration lines |
|---|---|---|---|
| Plain text with a recognisable structure (rows, records) | CSV, § 7.1–7.6 | Free slot 1–4; below any built-in that also claims your content (json 7) | None |
| Key/value configuration | TOML, § 5.4 | Free slot 1–4; two-signal detector | None |
| Rendered by a remote service | PlantUML, § 7.9 | 12 or above when no built-in claims your header | `pnpm add -w` dependency lines; `.env.example` and `compose.dev.yml` lines for the server URL; the key line in the worktree's gitignored `.env` and in the main checkout's gitignored `.env` (`C:\Users\me\dev\mdeditor\.env`) |
| Canvas editor, no library | Board, § 7b | Free slot 1–4; exact `%%<kind>` header | None |
| Canvas editor with an editor library | CodeMirror 6, § 7b | Free slot 1–4; exact `%%<kind>` header | `pnpm add -w` dependency lines |

### 7.1 Design decisions

| Decision | Value | Reason |
|---|---|---|
| kind | `csv` | New, lowercase, not used before |
| priority | 3 | Below json 7 (a JSON array of arrays parses as CSV), url 6 and html 5; above markdown 0 |
| fileExtensions | `['.csv']` | Not owned by any built-in |
| group | `Data & web` | Tabular data |
| chipCode | `CSV` | Unique |
| Detector location | `plugins/csv-text.ts` | Imports nothing, so Node can test it. Plugin files import `@/…` and `lucide-react`, which Node cannot resolve (`tsconfig` path aliases are ignored under type stripping) |
| Renderer | `src/components/markdown/CsvPreview.tsx`, lazy | No new dependency; parser shared with the detector |

### 7.2 Detector and parser — `src/lib/document-types/plugins/csv-text.ts`

```ts
/**
 * CSV text helpers. Host-free: no imports, so node:test can load this file.
 * Supports an RFC 4180 subset: comma separator, double-quoted fields, "" escapes, CRLF or LF.
 */

/** Parse CSV into rows of fields. Blank rows are dropped. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (c === '"') {
        quoted = false
      } else {
        field += c
      }
    } else if (c === '"') {
      quoted = true
    } else if (c === ',') {
      row.push(field)
      field = ''
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += c
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field)
    rows.push(row)
  }
  return rows.filter((r) => r.some((f) => f.trim() !== ''))
}

/** Lines that start like Markdown, a list, a quote or a table are never CSV. */
const MARKDOWN_LEAD = /^\s*([#>|`*+-]|\d+\.\s)/

/**
 * True when the first 10 non-blank lines form a table of at least
 * 2 rows and 2 columns with the same column count in every row.
 * Pure, never throws, reads at most 11 lines.
 */
export function isCsvText(text: string): boolean {
  const lines = text
    .trim()
    .split(/\r?\n/, 11)
    .filter((l) => l.trim() !== '')
    .slice(0, 10)
  if (lines.length < 2 || lines.some((l) => MARKDOWN_LEAD.test(l))) return false
  const rows = parseCsv(lines.join('\n'))
  const width = rows[0]?.length ?? 0
  return width >= 2 && rows.length >= 2 && rows.every((r) => r.length === width)
}
```

Known limitation: two lines of prose with the same number of commas, such as `Hello, world` followed by `Goodbye, moon`, are detected as CSV. The impact is bounded because the host re-detects on paste only into an empty document (G4). The test pins this behaviour so a later change is deliberate.

### 7.3 Renderer — `src/components/markdown/CsvPreview.tsx`

```tsx
import { useMemo } from 'react'
import type { RendererProps } from '@/lib/document-types/types'
import { parseCsv } from '@/lib/document-types/plugins/csv-text'

const cell = { border: '1px solid #8884', padding: '0.25rem 0.5rem', textAlign: 'left' as const }

export default function CsvPreview({ content }: RendererProps) {
  const rows = useMemo(() => parseCsv(content), [content])
  if (rows.length === 0) {
    return <p style={{ padding: '1rem', color: '#888', fontStyle: 'italic' }}>Empty CSV</p>
  }
  const [header, ...body] = rows
  return (
    <div style={{ overflow: 'auto', padding: '1rem' }}>
      <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: '0.875rem' }}>
        <thead>
          <tr>
            {header.map((h, i) => (
              <th key={i} style={{ ...cell, fontWeight: 600 }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {body.map((r, i) => (
            <tr key={i}>
              {header.map((_, j) => (
                <td key={j} style={cell}>{r[j] ?? ''}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
```

The file has one export, a component, so it satisfies `react-refresh/only-export-components`.

### 7.4 Plugin — `src/lib/document-types/plugins/csv.ts`

```ts
/**
 * CSV Plugin — Document Type Definition
 *
 * Priority 3 — below json (7), url (6) and html (5), above markdown (0).
 */

import { lazy, Suspense, createElement } from 'react'
import { FileSpreadsheet } from 'lucide-react'
import type { DocumentTypePlugin, RendererProps } from '../types'
import { isCsvText } from './csv-text'

const LazyCsvPreview = lazy(() => import('@/components/markdown/CsvPreview'))

function CsvRendererWrapper(props: RendererProps) {
  return createElement(
    Suspense,
    {
      fallback: createElement(
        'div',
        { style: { padding: '1rem', color: '#888', fontStyle: 'italic' } },
        'Loading table…',
      ),
    },
    createElement(LazyCsvPreview, props),
  )
}
CsvRendererWrapper.displayName = 'CsvRendererWrapper'

export default CsvRendererWrapper

const defaultCsvContent = `name,language,stars
mdeditor,TypeScript,42
mermaid,JavaScript,70000
`

export const csvPlugin: DocumentTypePlugin = {
  kind: 'csv',
  label: 'CSV Table',
  icon: FileSpreadsheet,
  detect: isCsvText,
  priority: 3,
  renderer: CsvRendererWrapper,
  layout: 'split',
  fileExtensions: ['.csv'],
  exportMimeType: 'text/csv',
  exportExtension: '.csv',
  defaultContent: defaultCsvContent,
  defaultTitle: (n: number) => `Table-${n}`,
  tabColor: 'oklch(0.66 0.14 165)',
  chipCode: 'CSV',
  group: 'Data & web',
}
```

Inside the app, imports omit the `.ts` extension (`'./csv-text'`). Inside `.test.mjs` files they include it (`'./csv-text.ts'`).

### 7.5 Test — `src/lib/document-types/plugins/csv-text.test.mjs`

```js
import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'

import { register, detect, getByFileName, stripExtension, _reset } from '../registry.ts'
import { isHtmlText } from './html-text.ts' // real html detector, host-free
import { isCsvText, parseCsv } from './csv-text.ts' // host-free detector and parser
import { DANGEROUS_EXTENSIONS } from '../../file-validation.ts' // imports nothing, loads under Node

const KIND = 'csv'
const PRIORITY = 3 // § 7.1: below json (7), url (6), html (5); above markdown (0)
const EXTENSIONS = ['.csv']
const DEFAULT = 'name,language,stars\nmdeditor,TypeScript,42\nmermaid,JavaScript,70000\n' // csvPlugin.defaultContent
const ALLOW_EMPTY_DEFAULT = false // set true only with a comment saying why the default is empty (§ 2.2)

const isJson = (t) => { try { JSON.parse(t); return true } catch { return false } }

beforeEach(() => _reset())

test('priority is above the markdown fallback', () => {
  assert.ok(PRIORITY > 0)
})

test('extensions are safe: lowercase and none blacklisted', () => {
  for (const ext of EXTENSIONS) {
    assert.equal(ext, ext.toLowerCase())
    // the validator checks only the text after the last dot
    assert.equal(DANGEROUS_EXTENSIONS.has(ext.slice(ext.lastIndexOf('.'))), false, ext)
  }
})

test('positive: own defaultContent is non-empty and detected', () => {
  if (!ALLOW_EMPTY_DEFAULT) assert.notEqual(DEFAULT, '')
  if (DEFAULT) assert.equal(isCsvText(DEFAULT), true)
})

test('negatives: one sample per built-in kind', () => {
  const samples = {
    markdown: '# Title\n\nSome prose.',
    mermaid: 'graph TD\n  A --> B',
    graphviz: 'digraph G {\n  a -> b;\n}',
    json: '{\n  "hello": "world"\n}',
    excalidraw: '{"type":"excalidraw","version":2,"elements":[]}',
    react: "import { useState } from 'react'\nexport default function App() { return <div /> }",
    html: '<!doctype html>\n<html><body></body></html>',
    url: 'https://example.com/article',
    markdownTask: '- [x] task',
    markdownRefLink: '[id]: https://example.com',
    mermaidComment: '%% note\nflowchart TD',
  }
  for (const [name, text] of Object.entries(samples)) {
    assert.equal(isCsvText(text), false, name)
  }
})

test('detector is total: never throws', () => {
  for (const t of ['', ' ', '\n\n', '{', '"', 'x'.repeat(100000)]) {
    assert.doesNotThrow(() => isCsvText(t))
  }
})

test('registry: wins for its own content and owns its extensions', () => {
  register({ kind: 'markdown', label: 'md', priority: 0, detect: () => true, fileExtensions: ['.md'] })
  register({ kind: 'html', label: 'html', priority: 5, detect: isHtmlText, fileExtensions: ['.html', '.htm'] })
  register({ kind: 'json', label: 'json', priority: 7, detect: isJson, fileExtensions: ['.json'] })
  register({ kind: KIND, label: KIND, priority: PRIORITY, detect: isCsvText, fileExtensions: EXTENSIONS })
  if (DEFAULT) assert.equal(detect(DEFAULT), KIND)
  for (const ext of EXTENSIONS) {
    assert.equal(getByFileName(`File${ext.toUpperCase()}`)?.plugin.kind, KIND)
    assert.equal(stripExtension(`File${ext}`), 'File')
  }
})

// ── csv-specific extras ─────────────────────────────────────────────

test('csv: quoted fields with commas, quotes and CRLF', () => {
  const text = 'a,b\r\n"x, y","say ""hi"""\r\n'
  assert.equal(isCsvText(text), true)
  assert.deepEqual(parseCsv(text), [['a', 'b'], ['x, y', 'say "hi"']])
})

test('csv: tables, single rows and ragged rows are not CSV', () => {
  for (const text of ['| a | b |\n|---|---|\n| 1 | 2 |', 'a,b,c', 'a,b,c\n1,2', '']) {
    assert.equal(isCsvText(text), false, text)
  }
})

test('csv: known limitation, two comma lines of prose detect as CSV', () => {
  assert.equal(isCsvText('Hello, world\nGoodbye, moon'), true)
})

test('csv: json (7) beats csv (3) on a JSON array of arrays', () => {
  register({ kind: 'markdown', label: 'md', priority: 0, detect: () => true, fileExtensions: ['.md'] })
  register({ kind: 'json', label: 'json', priority: 7, detect: isJson, fileExtensions: ['.json'] })
  register({ kind: KIND, label: KIND, priority: PRIORITY, detect: isCsvText, fileExtensions: EXTENSIONS })
  assert.equal(detect('[1,2]\n'), 'json')
  assert.equal(detect('plain prose'), 'markdown')
})
```

This file is the § 8 template filled in for csv, with the same six test names, followed by csv-specific extras. It registers fakes and host-free detectors instead of the real plugins, because plugin files import `lucide-react` and `@/components/…`, which Node cannot load.

### 7.6 Registration lines (the only edits outside the plugin files)

Four lines, plus one more `bin/mde.mjs` entry per additional extension (csv has one extension, so exactly four).

1. `src/lib/document-types/index.ts`, after the last plugin import:

   ```ts
   import { csvPlugin } from './plugins/csv'
   ```

2. `src/lib/document-types/index.ts`, after the last `register(...)` line:

   ```ts
   register(csvPlugin)
   ```

3. `bin/mde.mjs`, as the last entry of the `SUPPORTED_EXTENSIONS` array (append it after the current last entry):

   ```js
     '.csv',
   ```

   `bin/mde-extensions.test.mjs` fails `pnpm test` if this set differs from the union of all `fileExtensions`.

4. `package.json`, script `test:preview`: append one space and the test path to the end of the existing `node --test …` string:

   ```text
    src/lib/document-types/plugins/csv-text.test.mjs
   ```

### 7.7 DONE WHEN

Run § 7.0 first: `test:preview` includes module-sidecar tests that need its separate install.

Run from the repository root in PowerShell, in this order (typecheck before lint, because lint output on code that does not compile is noise). Each command MUST exit 0. Agent shells can reset their directory between tool calls, and the § 7.10 restore runs in another checkout, so start every tool call with `Set-Location "<worktree>";` (for example `Set-Location "<worktree>"; pnpm typecheck`). A gate that runs in the main checkout tests the wrong code: the host diff is then non-empty and the CLI rejects your extension.

Plugin-scoped gates (run these while developing). Replace `<kind>` with your kind and `<ext>` with one of your extensions without the dot; repeat the `bin/mde.mjs` check for each extension:

```powershell
pnpm typecheck
pnpm lint
pnpm test:preview
node --test --experimental-strip-types src/lib/document-types/plugins/<kind>-text.test.mjs src/lib/document-types/registry.test.mjs
node --test --experimental-strip-types bin/mde-extensions.test.mjs
Select-String -Path package.json -Pattern '<kind>-text.test.mjs' -Quiet
Select-String -Path bin/mde.mjs -Pattern "'\.<ext>'" -Quiet
git diff --stat (Get-Content "$env:TEMP\mde-plugin-base-<kind>-$(Split-Path (git rev-parse --show-toplevel) -Leaf).txt") -- src/app/DocumentWorkspace.tsx src/lib/document-types/registry.ts src/lib/document-types/types.ts
git diff --stat (Get-Content "$env:TEMP\mde-plugin-base-<kind>-$(Split-Path (git rev-parse --show-toplevel) -Leaf).txt")
git status --short --untracked-files=all
```

The last two lines are the sanctioned-edits gate. Modified files MUST be only `src/lib/document-types/index.ts`, `bin/mde.mjs` and `package.json`, plus `pnpm-lock.yaml` (§ 7.8) and `.env.example` and `compose.dev.yml` (§ 7.9) when those apply. Untracked files MUST be only your own new files under `src/lib/document-types/plugins/` and `src/components/markdown/`. Anything else is an unsanctioned edit: revert it. (If you add several kinds in one tree, the other kinds' sanctioned files show up too; that is expected.) One exception, after the live run only: the evidence folder `docs/browser-runs/<YYYY-MM-DD>-<slug>/` that the checklist below tells you to commit separately (it applies to every kind, also where § 7.0a says "None").

Filled in for the csv example (`<kind>` = `csv`, `<ext>` = `csv`):

```powershell
node --test --experimental-strip-types src/lib/document-types/plugins/csv-text.test.mjs src/lib/document-types/registry.test.mjs
Select-String -Path package.json -Pattern 'csv-text.test.mjs' -Quiet
Select-String -Path bin/mde.mjs -Pattern "'\.csv'" -Quiet
git diff --stat (Get-Content "$env:TEMP\mde-plugin-base-csv-$(Split-Path (git rev-parse --show-toplevel) -Leaf).txt") -- src/app/DocumentWorkspace.tsx src/lib/document-types/registry.ts src/lib/document-types/types.ts
git diff --stat (Get-Content "$env:TEMP\mde-plugin-base-csv-$(Split-Path (git rev-parse --show-toplevel) -Leaf).txt")
git status --short --untracked-files=all
```

The first `node --test` line runs only your test and the registry suite, for a fast loop. The `node --test … bin/mde-extensions.test.mjs` line is the CLI parity proof. The `git diff` line compares your starting commit (recorded in § 7.0 in `$env:TEMP\mde-plugin-base-<kind>-<worktree folder name>.txt`) with your working tree, so it covers committed and uncommitted changes. Do not diff against the merge-base with `development`: until the contract-v2 pull request merges, that range shows the contract's own host changes. If the base file is lost, use `git diff --stat (git merge-base HEAD origin/development) -- <host files>`, but only after the contract pull request has merged.

Merge gate: `pnpm test`. It runs three scripts in order:

| Script | Runs | Environment |
|---|---|---|
| `test:persistence` | db-sidecar schema, state HTTP, durability, `src/lib/storage.test.mjs`, `src/lib/adopt-merged.test.mjs` | Depends on the local db sidecar environment; a failure here is not caused by a plugin |
| `test:sidecar` | **`bin/mde-extensions.test.mjs`** (CLI parity), `bin/mde.test.mjs`, `src/lib/vite-plugin-mde-server.test.mjs` (the `/api/mde-open` body), `db-sidecar/server.test.mjs`, `scripts/sidecar-health.test.mjs`, and the dev-script tests `scripts/adagio-dev.test.mjs`, `scripts/docker-dev.test.mjs`, `scripts/migrate-adagio-db.test.mjs` | Partly environment-dependent; the parity test is not |
| `test:preview` | React preview tests, `react-text.test.mjs`, `registry.test.mjs`, the canonical fixtures, **your `<kind>-text.test.mjs`** | Pure Node |

- [ ] Outside the plugin's own files, exactly four lines changed, plus one more `bin/mde.mjs` entry per additional extension (the barrel `import { <kind>Plugin } from './plugins/<kind>'`, the barrel `register(<kind>Plugin)`, one `'.<ext>'` entry per extension in `bin/mde.mjs` `SUPPORTED_EXTENSIONS`, and the `<kind>-text.test.mjs` path in `package.json` `test:preview`; for csv: `csvPlugin`, `'.csv'`, `csv-text.test.mjs`), except for these sanctioned additions, only when needed: `package.json` `dependencies` (and `devDependencies` for a matching `@types/*` package) plus `pnpm-lock.yaml` when a runtime dependency is added (§ 7.8), and one line each in `.env.example` and `compose.dev.yml` per server-URL key (§ 7.9), plus that key's line in the main checkout's gitignored `.env` (`C:\Users\me\dev\mdeditor\.env`: in the main checkout, not in your worktree; required before the § 7.10 restore). The worktree's own gitignored `.env` (the copy of the main `.env` that § 7.10 step 2 creates, plus your key) is also sanctioned; it never shows in `git diff`. Live-run evidence is also sanctioned: during the run write screenshots and `run.md` outside the served worktree (for example `$env:TEMP\mde-live-<kind>\run\`, beside the run log, which may be copied along); after § 7.10 step 3, copy them to `docs/browser-runs/<YYYY-MM-DD>-<slug>/` as `docs/protocols/RELEASE_PROTOCOL.md` asks, and commit them in a separate `docs(...)` commit. Nothing else.
- [ ] `pnpm typecheck` passes.
- [ ] `pnpm lint` passes with zero warnings (the script already passes `--max-warnings 0`).
- [ ] `pnpm test:preview` passes, including your `<kind>-text.test.mjs`.
- [ ] The CLI parity test passes.
- [ ] Every `Select-String` line prints `True`.
- [ ] The host-diff `git diff` command (with the three host paths) prints nothing: the host and the contract are unchanged.
- [ ] The sanctioned-edits gate (the last two commands) lists only the sanctioned files.
- [ ] When § 7.8 adds a dependency: `pnpm build` exits 0 (PlantUML: also the § 7.9 `Select-String` Node-marker check prints nothing). Without a dependency, `pnpm build` is optional.
- [ ] Merge gate: `pnpm test` passes.
- Acceptance rule: every plugin-scoped gate above MUST be green. Full `pnpm test` MUST be green before merge. A failure in `test:persistence` or `test:sidecar` that comes only from the environment (for example a sidecar or database not running) is reported with its evidence (command, exit code, failing test name and error) and resolved by the merging lead. It is never fixed by editing host files.
- [ ] Live, per § 7.10 and `docs/protocols/RELEASE_PROTOCOL.md`: the app at `https://adagio.local:5250` shows "New CSV Table"; the new tab renders a table; opening `Sales.csv` with the Upload button (or the CLI, as in the next bullet) opens a csv tab titled `Sales`; the chip reads `CSV`; Ctrl+K lists it under "Data & web" (click the tab rail first: with focus inside a preview frame the key goes to the browser); the console shows no `[DocumentTypeRegistry]` warning and no new error.
- [ ] Live, for any kind (the same checks with your values): the new-tab menu shows "New `<label>`"; the new tab renders your `defaultContent` (canvas: the editor is visible, and text you type survives switching to another tab and back); the chip reads your `chipCode`; Ctrl+K lists the tab under your `group`; opening a file with one of your extensions creates a tab of your kind titled without the extension; the console shows no `[DocumentTypeRegistry]` warning and no new error.
  Create the test file outside the repository (the served worktree is frozen and a new file there is an unsanctioned edit), for example `$env:TEMP\mde-live-<kind>\Sales.<ext>`. Its content is your plugin's `defaultContent` (so a required header such as `%%<kind>` or `@startuml` is there and the tab renders as your kind, not in the fallback shell); pick a file name no open tab already has as its title. If you use the CLI, run it from your worktree so its `SUPPORTED_EXTENSIONS` includes your extension: `node "<worktree>\bin\mde.mjs" "$env:TEMP\mde-live-<kind>\Sales.<ext>"`.
  Open the test file with the Upload button (the OS file picker): that route passed in the 2026-11-16 live run. `node bin/mde.mjs <file>` is an equally valid route (click/type-compatible), but no document-only run has exercised it live yet, so prefer Upload and treat the CLI as optional. Drag-and-drop needs the OS-drag technique in kb `projects/mdeditor/protocols/mdeditor-web-app-browser-automation-protocol` and is optional.

### 7.8 Adding a runtime dependency

The csv example needs none. If your renderer needs a package:

1. `pnpm add -w <pkg>` from the repository root. The root is a pnpm workspace, so plain `pnpm add` fails with `ERR_PNPM_ADDING_TO_ROOT`. This changes `package.json` `dependencies` (or `devDependencies` for `-D`) and `pnpm-lock.yaml`. Never use npm or yarn. If the package ships no types, also `pnpm add -w -D @types/<pkg>` when it exists.
2. Import the package at the top level of the lazy renderer file (`import { EditorView, basicSetup } from 'codemirror'` in `Cm6Surface.tsx`, § 7b); that is the pattern, because the whole file is already a lazy chunk. Import the package, and any CSS it needs (for example `import '<pkg>/dist/style.css'`), only from the renderer component, and load that component through `React.lazy` in `plugins/<kind>.ts` (§ 2.4). The plugin file and the `<kind>-text.ts` detector MUST NOT import the package or its CSS, so the main bundle and the Node tests stay free of it.
3. Rebuild the dev container before the live check with the compose command in § 7.10 (it uses `--build`). Wait until the container is healthy and the app loads.

### 7.9 Server-rendered formats (PlantUML, Kroki and similar)

The repository sets no Content-Security-Policy (no header or meta tag in `index.html`, `vite.config.ts` or the compose files, checked at `2cfdf31`), so the browser's limits are CORS and mixed content. The sanctioned route for a format that only a server can render:

- The renderer MUST NOT call `fetch()`. It encodes the text in the browser and points an `<img src>` at the server, so no CORS response is needed.
- The server base URL MUST come from one Vite environment variable named `VITE_<KIND>_SERVER_URL`, read as `import.meta.env.VITE_<KIND>_SERVER_URL`. Vite exposes every `VITE_*` variable to client code. Config single source of truth: add the key to `.env.example` (the committed template of the gitignored `.env`) and pass it to the dev container with one line under `frontend-dev.environment` in `compose.dev.yml`, as the existing `VITE_MDE_*` keys are. That compose line is required for Config SSoT. The dev image also copies the checkout's `.env` into `/app` at build time, so the key may appear to work without the line; do not skip it. Do not hardcode a fallback URL in code; when the variable is unset, render a message that names it.
- Privacy: the full diagram text is sent to that server in the URL. The configured server SHOULD be self-hosted (for PlantUML, the `plantuml/plantuml-server` image). The public `https://www.plantuml.com/plantuml` MAY be used only for non-confidential diagrams.
- Production image: `.dockerignore` deliberately does not exclude `.env`, the `Dockerfile` runs `COPY . .` and then `pnpm build`, and Vite reads `VITE_*` values from that `.env` at build time. So the production bundle gets the key from the `.env` of the checkout that builds it; `compose.yml` needs no change.
- Live check value: put `VITE_PLANTUML_SERVER_URL=https://www.plantuml.com/plantuml` in the gitignored `.env` of the checkout that runs the container (§ 7.10). Use `https`: the dev origin is `https://adagio.local:5250`, and an `http` image would be blocked as mixed content. This sends the test diagrams to the public server; use only non-confidential test text. Running a self-hosted server is an operator task outside this drop-in contract.
- Console gate: a failed image load from the server is a server or network fault, not a plugin defect. The live check requires a reachable server; if it is unreachable, fix that and rerun the check.

PlantUML sketch. Dependency: `plantuml-encoder` (npm, 1.4.0, MIT, checked 2026-11-10) plus `@types/plantuml-encoder` (1.4.2). Its typings use `export =`, so import the default (`import plantumlEncoder from 'plantuml-encoder'`); the repository's bundler module resolution allows that. The typings reference Node's `Buffer`; `@types/node` is already installed. Browser build: the package's `browser` field maps `index.js` to `browser-index.js`, which loads a prebundled `dist/plantuml-encoder.js` (pako deflate); only the Node entry uses `zlib`. Vite honours the `browser` field for client code, so no Node polyfill is needed. Status, 2026-11-10 at `0d678c5`: an agent built this plugin from this document alone. All plugin gates passed; `pnpm build` produced a 53 kB `PlantUmlPreview` chunk with no Node markers (no `Buffer`, `require` or `node:`), so no polyfill is needed. Check your own build with `Select-String -CaseSensitive -Path dist/assets/PlantUmlPreview-*.js -Pattern '\bBuffer\b|require\(|node:'`, which MUST print nothing (`\b` keeps `ArrayBuffer` from matching). Run that build and check only after `VITE_PLANTUML_SERVER_URL` is set in the worktree `.env` (checklist step 4 for the live run; the next paragraph for a gates-only build): without the key, Vite folds the image branch away, the encoder is tree-shaken out, and the check passes without proving anything. Also the Node and browser encoders gave identical output. Live render, 2026-11-11 at `b811b35` (run `r2026-11-11-empirical-live-plantuml`): a fresh agent given only this document built the plugin, swapped `frontend-dev` to its worktree per § 7.10 (91.5 s), created a PlantUML tab (chip `PUML`) and saw the default diagram render as SVG with a clean console; the restore and the byte-exact data check passed. Follow the checklist below for your own run.

In a checkout without `.env`, first add the `VITE_PLANTUML_SERVER_URL=` line to `.env.example` (checklist step 2), then create `.env` with `Copy-Item .env.example .env` (this is for a gates-only build or scratch copy; for the live run, PlantUML checklist step 4 replaces that `.env` with a copy of the main one), then replace its empty `VITE_PLANTUML_SERVER_URL=` line with `VITE_PLANTUML_SERVER_URL=https://www.plantuml.com/plantuml` (replace, do not append a second line: `(Get-Content .env) -replace '^VITE_PLANTUML_SERVER_URL=.*$', 'VITE_PLANTUML_SERVER_URL=https://www.plantuml.com/plantuml' | Set-Content .env`, run from the checkout root). That empty line exists only if you added it to `.env.example` (checklist step 2) BEFORE the copy; afterwards check with `Select-String -Path .env -Pattern '^VITE_PLANTUML_SERVER_URL=https://' -Quiet`, which MUST print `True`, or the build check below proves nothing. **Set `VITE_PLANTUML_SERVER_URL` before you build. Vite inlines the value at build time; when it is unset, the build constant-folds the `<img>` branch away and the tab only ever shows the "Set VITE_PLANTUML_SERVER_URL" message.**

`pnpm build` is the build gate. `vite preview` is optional: it needs `MDE_DB_PROXY_ORIGIN` set and a db-sidecar answering its health check, because `vite.config.ts` (lines 74–80) throws without the variable and waits for the sidecar. Install with `pnpm add -w plantuml-encoder` and `pnpm add -w -D @types/plantuml-encoder`. Priority 12: no built-in claims `@startuml`, and 12 is the first free slot above the built-ins. Each example in this document is standalone; if a slot is already taken in your tree, pick the next free one per § 5.3. Tests: the § 8 template applies with `KIND = 'plantuml'`, `EXTENSIONS = ['.puml']`, and two values you MUST edit before running it: `PRIORITY = 12` and `DEFAULT` set to the plugin's `defaultContent` below (the template defaults are 1 and `''`, which fail); the same four registration lines apply, plus the dependency lines (`package.json`, `pnpm-lock.yaml`) and the two env lines (`.env.example`, `compose.dev.yml`).

```ts
// src/lib/document-types/plugins/plantuml-text.ts
export const isPlantUmlText = (text: string): boolean => /^@startuml\b/.test(text.trimStart())
```

```tsx
// src/components/markdown/PlantUmlPreview.tsx
import plantumlEncoder from 'plantuml-encoder'
import type { RendererProps } from '@/lib/document-types/types'

const SERVER = import.meta.env.VITE_PLANTUML_SERVER_URL as string | undefined

export default function PlantUmlPreview({ content }: RendererProps) {
  if (!SERVER) return <p style={{ padding: '1rem' }}>Set VITE_PLANTUML_SERVER_URL in .env to render PlantUML.</p>
  return <img alt="PlantUML diagram" src={`${SERVER}/svg/${plantumlEncoder.encode(content)}`} style={{ maxWidth: '100%' }} />
}
```

```ts
// src/lib/document-types/plugins/plantuml.ts
import { lazy, Suspense, createElement } from 'react'
import { Network } from 'lucide-react'
import type { DocumentTypePlugin, RendererProps } from '../types'
import { isPlantUmlText } from './plantuml-text'

const LazyPlantUmlPreview = lazy(() => import('@/components/markdown/PlantUmlPreview'))

function PlantUmlRendererWrapper(props: RendererProps) {
  return createElement(Suspense, { fallback: createElement('div', null, 'Rendering…') }, createElement(LazyPlantUmlPreview, props))
}
PlantUmlRendererWrapper.displayName = 'PlantUmlRendererWrapper'
export default PlantUmlRendererWrapper

export const plantumlPlugin: DocumentTypePlugin = {
  kind: 'plantuml', label: 'PlantUML Diagram', icon: Network, detect: isPlantUmlText, priority: 12,
  renderer: PlantUmlRendererWrapper, layout: 'split', fileExtensions: ['.puml'], exportMimeType: 'text/plain',
  exportExtension: '.puml', defaultContent: '@startuml\nAlice -> Bob: hello\n@enduml\n',
  defaultTitle: (n: number) => `Uml-${n}`, tabColor: 'oklch(0.64 0.14 300)', chipCode: 'PUML', group: 'Diagrams',
}
```

Extra lines for this plugin (the typecheck, lint and test gates pass without them, but the live render and a meaningful build check need them, so add them in every case): `VITE_PLANTUML_SERVER_URL=` in `.env.example` and `VITE_PLANTUML_SERVER_URL: ${VITE_PLANTUML_SERVER_URL}` under `frontend-dev.environment` in `compose.dev.yml`.

In `compose.dev.yml` the new line goes at the end of `services.frontend-dev.environment`, with the same six-space indentation as its neighbours (excerpt of lines 1–2 and 20–38 as of `489489e`; the last line is new):

```yaml
services:
  frontend-dev:
    # … build, command, depends_on unchanged …
    environment:
      MDE_APP_PORT: ${MDE_APP_PORT}
      # … unchanged lines …
      VITE_MDE_APP_ORIGIN: ${VITE_MDE_APP_ORIGIN}
      VITE_MDE_EXTRACT_PATH: ${VITE_MDE_EXTRACT_PATH}
      VITE_PLANTUML_SERVER_URL: ${VITE_PLANTUML_SERVER_URL}
```

Why the main checkout's `.env` matters: compose fills `environment:` from the `.env` of the checkout it runs in. When the key is missing there, compose warns and injects an empty string. Vite's own rule: "environment variables that already exist when Vite is executed have the highest priority and will not be overwritten by `.env` files" (https://vite.dev/guide/env-and-mode, checked 2026-11-10), so that empty value wins over the value the image copied from `.env`. The renderer then shows "Set VITE_PLANTUML_SERVER_URL". This is why the restored container (§ 7.10) needs the key in the main checkout's `.env` too, once your `compose.dev.yml` line is merged; before the merge the main compose file does not pass the key, and the main `.env` line only prepares for it.

#### PlantUML live-render checklist

Run in this order. `<worktree>` is your worktree path.

1. Dependencies: `pnpm -C "<worktree>" add -w plantuml-encoder` and `pnpm -C "<worktree>" add -w -D @types/plantuml-encoder`.
2. Config: add the line `VITE_PLANTUML_SERVER_URL=` to `"<worktree>\.env.example"` (with the Edit tool, or `Add-Content`; git may then print "CRLF will be replaced by LF", which is harmless), and the `VITE_PLANTUML_SERVER_URL: ${VITE_PLANTUML_SERVER_URL}` line to `frontend-dev.environment` in `"<worktree>\compose.dev.yml"` (YAML above).
2b. Write the plugin files (§ 7.9 above and the § 8 template), register them, and run the § 7.7 gates until they pass. The build with the Node-marker check proves something only once the key is set: that is step 4b, so do not count a pass of that one check here.
3. Pre-check: § 7.10 step 1.
4. `.env`: copy `C:\Users\me\dev\mdeditor\.env` to `"<worktree>\.env"` first (it overwrites; this supersedes any `.env` you made from `.env.example` for a gates-only build), then add the key to both files with this command, which is safe to re-run (it never writes a second line; `Add-Content` ends the line with CRLF, which compose reads correctly: `docker compose config` returned the value without a trailing carriage return, checked 2026-11-16):
   ```powershell
   Copy-Item "C:\Users\me\dev\mdeditor\.env" "<worktree>\.env"
   foreach ($f in "<worktree>\.env", "C:\Users\me\dev\mdeditor\.env") { if (-not (Select-String -Path $f -Pattern '^VITE_PLANTUML_SERVER_URL=' -Quiet)) { Add-Content -Path $f -Value 'VITE_PLANTUML_SERVER_URL=https://www.plantuml.com/plantuml' } }
   ```
   4b. Build check, now that the key is set and before the swap starts the freeze: `Set-Location "<worktree>"; pnpm build`, then `Set-Location "<worktree>"; Select-String -CaseSensitive -Path dist/assets/PlantUmlPreview-*.js -Pattern '\bBuffer\b|require\(|node:'` MUST print nothing. `dist/` is gitignored and not part of the Docker build context, so the build does not count as an edit.

   Step 5 (§ 7.10 step 2) copies the main `.env` over the worktree `.env` again; the key survives only because it is now in both files, so never skip the main `.env` line. Step 4 already added the key to both files: do not add it again in step 5.
5. Swap and rebuild: § 7.10 step 2.
6. Verify the served renderer contains the URL. Vite dev inlines `import.meta.env.VITE_*` values into the modules it serves, so the URL literal appears in the transformed file: `curl.exe -sk https://adagio.local:5250/src/components/markdown/PlantUmlPreview.tsx | Select-String 'plantuml.com'` MUST match. If it does not, the value did not reach the container (see "Why the main checkout's `.env` matters" above).
7. Live check per `docs/protocols/RELEASE_PROTOCOL.md`: create a PlantUML tab and confirm the diagram renders, then the remaining checks of the "Live, for any kind" bullet in § 7.7 (open a `.puml` test file with Upload, chip, Ctrl+K group); the console gate applies (a failed image load is a server or network fault).
8. Cleanup per § 7.10 Rules, BEFORE the restore: close exactly your allow-listed test tabs and confirm the document count is back to its starting value.
9. Restore: § 7.10 step 3.
10. After the restore, confirm `mdeditor-frontend-dev-1` is `(healthy)` and that `C:\Users\me\dev\mdeditor\.env` still contains the `VITE_PLANTUML_SERVER_URL` line (unless your task told you to remove it again). Do NOT expect a PlantUML document to render now: the restored checkout does not contain your plugin until it is merged, so that host shows such a document with the `FALLBACK_KIND` (markdown) renderer. That fallback is correct behaviour (§ 3, G12), not a failure. Re-run the render check only when the served checkout contains the plugin.

### 7.10 Live check from a worktree

> **Edit → rebuild → verify.** The container has no source mounts, and the command below runs no watch session. After ANY edit, re-run the compose command, then verify that the served file contains your change, for example `curl.exe -sk https://adagio.local:5250/src/<path> | Select-String '<a string literal you added>'`. Vite serves transformed modules, so grep for a string literal from your change, not for a type annotation or an import line that the transform rewrites. Freeze the served checkout for the whole run: nobody else edits it.

Every command below is self-contained: agent shells keep no variables between tool calls, so each `docker compose` command names the project with `-p mdeditor` instead of relying on `$env:COMPOSE_PROJECT_NAME`. Replace `<worktree>` with your worktree path. The main checkout is `C:\Users\me\dev\mdeditor`. Each `up --build` takes about 90–150 s (measured 132 s, 91.5 s and 146 s), longer than a default 120 s tool timeout: run every compose command with a tool timeout of at least 600000 ms. The first page load after a swap is slow as well (Vite transforms every module once): the page was still blank after 40 s in the 2026-11-16 run. Wait up to 150 s before judging it, and do not rebuild because of a blank first load. Still blank after that: reload the page once and wait again, then read `docker logs --tail 30 mdeditor-frontend-dev-1` for a Vite error before deciding anything. If a run was cut off, re-run the same command, then check the `working_dir` label.

**1. Pre-check.** Record which checkout the container serves now, and confirm the project and its sidecars are up. The path the first command prints is your **restore target**: step 3 puts the container back on it. Write it into your run log, which has a fixed place so a restarted agent finds it: `$env:TEMP\mde-live-<kind>\run\run-<your worktree folder name>.log` (shells keep no variables; the worktree folder in the name keeps two runs of the same kind apart, so never touch a log that is not yours; create the folder first: `New-Item -ItemType Directory -Force "$env:TEMP\mde-live-<kind>\run" | Out-Null`). The same file takes the starting document count, the settings you recorded, the allow-list of test documents, and the handle or title of the browser window you opened. Two exceptions. (a) It prints your own worktree: an earlier run of yours was cut off. Read that run log, take its restore target, and treat its allow-list and recorded settings as yours (clean those up too in step 3); only in this case, and only if that run log does not exist, the restore target is the checkout the sidecars run from, `docker inspect mdeditor-db-sidecar-1 --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'` (that checkout's client is one the sidecar accepts). (b) Your task names a restore target: use that one. Your own worktree MUST be based on the commit the container serves or a newer one (`git -C "<restore target>" rev-parse HEAD` shows it; `git -C "<worktree>" merge-base --is-ancestor <that commit> HEAD` exits 0 when yours contains it). If it exits 1 only because that checkout gained commits after you branched, what matters is the storage protocol: `Select-String -Path "<worktree>\src\lib\storage.ts", "<restore target>\src\lib\storage.ts" -Pattern '^const STORAGE_PROTOCOL = '` MUST show a number for your worktree that is equal to or higher than the restore target's (a file without the line counts as 0); then your base is fine and you need not rebuild the worktree. The symptom of an older base: after the swap the app loads but nothing saves, and the console shows `426` responses from `/api/db/state/documents`. The fix is a worktree created from that commit (`git worktree add <path> -b <type>/<slug> <that commit>`), with your plugin files copied over. The check sees commits only: if `git -C "<restore target>" status --short -- src db-sidecar` prints lines, that checkout serves uncommitted code, and the 426 symptom is then the test.

```powershell
docker inspect mdeditor-frontend-dev-1 --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
docker compose ls
docker ps --filter name=mdeditor- --format '{{.Names}} {{.Status}}'
```

`docker compose ls` MUST show a project named `mdeditor`. `docker ps` MUST show `mdeditor-frontend-dev-1` and, each `(healthy)`, `mdeditor-url-sidecar-1`, `mdeditor-db-sidecar-1` and `mdeditor-module-sidecar-1`. `mdeditor-frontend-prod-1` (port 5200) may also be listed; the swap does not touch it and it needs no restore. Recreating the frontend briefly takes down `https://adagio.local:5250`, which the user may be using. An autonomous agent posts this pre-check output in its run log or report before recreating the container, and then proceeds; it does not stall waiting for a reply. One case is different: when the first command prints a worktree that is neither the main checkout nor yours. Compare it with the sidecars' checkout (`docker inspect mdeditor-db-sidecar-1 --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'`). Same path: that worktree is the deployed checkout, not a live check; proceed. Different path: someone swapped only the frontend, so another live check is probably running and your swap would cut it off. Then proceed only if your task or lead says it is finished, or no run log other than your own was written in the last two hours (`Get-ChildItem "$env:TEMP\mde-live-*\run\run-*.log" | Where-Object { $_.LastWriteTime -gt (Get-Date).AddHours(-2) -and $_.Name -ne 'run-<your worktree folder name>.log' }` prints nothing); otherwise report and wait.

**2. Swap to the worktree.** Proved on 2026-11-10: this brought `frontend-dev` up healthy in 132 s, and `https://adagio.local:5250` then served the worktree's `src/app/DocumentWorkspace.tsx` with HTTP 200.

```powershell
Copy-Item "C:\Users\me\dev\mdeditor\.env" "<worktree>\.env"   # FIRST: this overwrites the worktree .env; a VITE_* key must be added AFTER it (PlantUML: checklist step 4 already put it in both files)
git -C "<worktree>" check-ignore .env   # MUST print .env (gitignored)
Set-Location "<worktree>"; docker compose -p mdeditor -f compose.yml -f compose.dev.yml up --build --detach --force-recreate --no-deps --wait frontend-dev
docker inspect mdeditor-frontend-dev-1 --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
```

The last command MUST print the worktree path. If it prints the main checkout, the container is not serving your code.

**3. Clean up, then restore to the restore target from step 1.** First finish every live check and the cleanup in the Rules below (close your allow-listed test tabs, confirm the document count, put back any shared setting you changed): a close is saved by the app that is running, and the restored app may be an older one. Then add any new `VITE_*` key to `C:\Users\me\dev\mdeditor\.env` (when the restore target is another worktree, do not edit that worktree: it is not yours, and its compose file does not pass your key anyway), and run, with `<restore>` replaced by the restore target:

```powershell
Push-Location "<restore>"; docker compose -p mdeditor -f compose.yml -f compose.dev.yml up --build --detach --force-recreate --no-deps --wait frontend-dev; Pop-Location
docker inspect mdeditor-frontend-dev-1 --format '{{index .Config.Labels "com.docker.compose.project.working_dir"}}'
```

The last command MUST print the restore target. The rule that never changes: the container does not stay on your worktree.

Why not always the main checkout: the sidecars are shared and may run newer code than the main checkout (while a fix is waiting to be merged, for example). The db-sidecar refuses document writes from an older client (HTTP 426), so a container restored to an older checkout than the one you found leaves the user with an app that cannot save. Leave the container as you found it.

After the restore the served checkout no longer contains your plugin, so a document of your kind would render with the `FALLBACK_KIND` (markdown) renderer (§ 3, G12). This is expected for every kind, not only PlantUML.

Rules:

- The sidecars and the SQLite database are shared with the user's real data. The document count is the number of open tabs, shown as the "Open" group's count in the tab rail (`Tabs.RailGroup label="Open" meta={String(tabs.length)}` in the host). Record it before the check and create only test documents. Shared settings are persisted too: the active document, the editor-panel state (`isExpanded`) and the user settings. Record them before the check (the state is several megabytes, so select the keys: `curl.exe -sk https://adagio.local:5250/api/db/state | ConvertFrom-Json | Select-Object activeDocId, isExpanded, userSettings, @{n='activeTitle';e={$id=$_.activeDocId; ($_.documents | Where-Object id -eq $id).title}} | ConvertTo-Json -Depth 6`; the title is what you look for in the UI, and the active document changes in every run because a new tab becomes active) and put back, by UI, any you changed (in the 2026-11-16 run one click on the editor capsule flipped `isExpanded` and had to be undone). Cleanup: keep an allow-list of the test documents' ids as you create them, close exactly those tabs, and confirm the count is back to its starting value. Never close a tab that is not on the list. The UI shows no ids. Identify each test tab by its unique default title (`Table-<n>`, `Uml-<n>`, …, from your `defaultTitle`); a tab opened from a file (Upload or CLI) by its title, which is the file name without the extension (`Sales`); a CLI open also by its id `doc-ext-<sha1 prefix>`. Read-only diagnosis may record the ids: `curl.exe -sk https://adagio.local:5250/api/db/state` before and after you create a tab (the new id is the one not present before). Close tabs by clicking their close button, never through the API.
- Close every browser tab your run opened, and verify each by its URL before closing. Starting Chrome with the user's profile can restore the user's previous session into the window you just launched: that window and its tabs are then the user's. Close only the tab you launched in it, open a second, clean window (`chrome.exe --profile-directory="<profile>" --new-window https://adagio.local:5250`), drive that one, and leave the restored window alone. A QA tab left in the user's window wakes later and replays stale state into the shared database (field evidence 2026-11-11: such a tab resurrected 15 deleted test documents).
- Never run plain `pnpm docker:dev` from a worktree. It starts a `--watch` session and brings up the sidecars from your checkout, and checkouts whose `compose.yml` lacks the fixed `name: mdeditor` line (the main checkout until the contract-v2 pull request merges) name the project after the folder, which starts a second project that collides with the running one on port 5250. Use only the § 7.10 commands, always with `-p mdeditor`.
- How code reaches the container. `compose.dev.yml` declares no bind mount for the source: the only volume is the TLS directory at `/certs` (checked with `docker inspect mdeditor-frontend-dev-1` and `compose.dev.yml` lines 69–73). `--build` copies the checkout into the image. The `develop.watch` rules (lines 74–104) sync `src`, `design-system/ui/src`, `public`, `index.html` and `vite.config.ts` into the container, where Vite hot-reloads them, and rebuild on `package.json`, `design-system/ui/package.json`, `pnpm-lock.yaml`, `vendor` and `Dockerfile`, but only while a `--watch` session runs for this project. The command above runs without `--watch`, so re-run it after an edit unless you know a watch session is syncing from your worktree. Changes to `.env` or the compose files always need the command re-run. `bin/mde.mjs` runs on the host, so a `bin/` change needs no rebuild and applies on the next `mde` run.
- Worktree freeze. While port 5250 serves your worktree, treat the worktree as frozen for everyone except the person running the live check: no other agent or process creates or edits files in it. If a watch session syncs from it, any such edit appears in the user's app at once. Verify code blocks in a scratch copy instead.
- Health checks differ. `--wait` waits for the `frontend-dev` container healthcheck, which polls `/ping`. The CLI instead requires its heartbeat at `/api/ping`. Before running the CLI, verify that endpoint: `curl.exe -sk https://adagio.local:5250/api/ping` MUST print JSON with `"ok":true`.
- The `mde` CLI works against the swapped container:
  - **Precondition (check first).** The CLI loads the `.env` of its own checkout. Run it only after § 7.10 step 2 has copied `.env` into your worktree, and check that `Select-String -Path "<worktree>\.env" -Pattern '^MDE_DEV_TLS_DIR=' -Quiet` prints `True`. Without that key and with no server answering, the CLI starts a local dev server and db-sidecar of its own against the shared data.
  - **Open tab.** Run the CLI only while your own app tab is open. When the response shows `"clients":0`, the CLI opens a tab in the default browser (possibly the user's window); find that tab by its URL and close it.
  - **Transport.** It sends file contents, not paths, and reads `MDE_DEV_TLS_DIR` for the CA (it skips certificate generation when that is set).
  - **Target.** It probes `MDE_CANDIDATE_ORIGINS` in order (default `http://127.0.0.1:<MDE_APP_PORT>`, then `https://127.0.0.1:<MDE_DEV_PORT>`, from `.env`) and sends the files to the first origin whose `/api/ping` or `/api/mde-status` answers heartbeat JSON with `ok: true`; the prod server on 5200 answers HTML and is skipped. `MDE_DEV_ORIGIN` only sets the origin of the browser tab it opens.
  - **No server.** When `MDE_DEV_TLS_DIR` is set it never starts `pnpm dev` or compose itself: it prints a compose command and exits 1. Do not run the printed command; run § 7.10 step 2 instead.
  - **Exit codes.** `mde --help` (or `-h`) exits 0; an unknown option exits 2.
  - A change to `src/lib/vite-plugin-mde-server.ts` or any other file under `src` reaches the container only through a rebuild (the compose command) or a running watch session.
- A new `VITE_*` key you added to the worktree `.env` MUST also be added to the main checkout's `.env` before the restore: once your plugin is merged, the main checkout's container reads the value from there, and without it the tab shows the "not configured" message. (Before the merge the main checkout does not contain your plugin, so a document of your kind renders as markdown there either way.) When the key is empty or unset, compose prints a warning that the variable is not set; it is harmless.
- The proof itself follows `docs/protocols/RELEASE_PROTOCOL.md`: user-impersonation only (click, type, keys, paste), a screenshot before and after every action, and the DevTools console gate. One console pair is by design and does not fail the gate: `PUT …/api/db/state/documents 409` followed by `[storage] write rejected (409); re-reading and merging server state`. It appears when another open tab of the app (the user's, for example) saved first; the app merges and carries on. A run of them without the merge line, or the same pair repeating without end, is a defect.

## 7b. Worked skeleton: a `canvas` doctype

Use `layout: 'canvas'` when your renderer is the editor. The reference implementation is `src/lib/document-types/plugins/excalidraw.ts` with `src/components/markdown/ExcalidrawSurface.tsx`.

Rules every canvas renderer MUST follow:

1. `content` is the source of truth. Render from it; do not copy it into local state.
2. Emit the full replacement text with `onContentChange?.(next)` on every change. Do not debounce: the host debounces persistence by 500 ms. Debounce only if serialising is expensive, and then flush on unmount.
3. If your editor library is uncontrolled (it takes initial data once), follow `ExcalidrawSurface.tsx`: keep the last text you emitted in a ref; in `onChange`, skip emitting when the new text equals the ref; in an effect, when `content` differs from the ref, first set the ref to `content`, then push it into the library through its imperative API. Setting the ref first stops a synchronous change listener from echoing the load back through `onContentChange`. Never call `setState` inside that effect and never read the ref during render (the lint rules `react-hooks/set-state-in-effect` and `react-hooks/refs` reject both).
4. Canvas libraries usually ship a stylesheet. Import it only from the lazy renderer component (as `ExcalidrawSurface.tsx` does with Excalidraw), never from `plugins/<kind>.ts`, so the CSS loads with the renderer chunk. Libraries that inject their own CSS at runtime (CodeMirror 6) need no CSS import.
5. Vanilla, non-React libraries (CodeMirror 6 `EditorView`, verified 2026-11-10 with a real build): create the instance in a mount effect and keep it in a ref, or in `useState` set inside that effect (both pass react-hooks v7 lint); destroy it in the effect's cleanup. Give that effect only `documentId` as a dependency (rule 6 means it never changes while mounted, so the instance is created once). Do not put `onContentChange` in its dependencies: keep the callback in a ref that a separate effect updates, and call it through that ref from the library's change listener.
6. No `documentId` handling is needed. The host renders each document in its own panel (`<Tabs.Panel key={doc.id} keepMounted={false}>`), so a mounted renderer never receives another document; switching tabs unmounts it. Consequence: anything not emitted through `onContentChange` is lost on a tab switch.

Uncontrolled-library pattern (rule 3), adapted from `src/components/markdown/ExcalidrawSurface.tsx` lines 17–28 and 52–65. One deliberate difference: the pattern records the last-applied value in its ref before it pushes it into the editor, while `ExcalidrawSurface.tsx` sets the ref after `updateScene`; recording first stops the editor's own change event from echoing the value back. Copy the pattern, not the Excalidraw order. `EditorApi` and `LibraryEditor` stand for your library's imperative handle and component.

**Warning: `declare function LibraryEditor` is a type-only placeholder. It type-checks and lints, but it does not exist at runtime: the component throws on first render until you replace it with a real import from your library.**

```tsx
// src/components/markdown/UncontrolledSurface.tsx (pattern; replace LibraryEditor with your library)
import { useEffect, useRef, useState, type ReactElement } from 'react'
import type { RendererProps } from '@/lib/document-types/types'

interface EditorApi { load: (text: string) => void }
declare function LibraryEditor(props: {
  initialText: string
  onReady: (api: EditorApi) => void
  onChange: (text: string) => void
}): ReactElement

export default function UncontrolledSurface({ content, onContentChange }: RendererProps) {
  const [api, setApi] = useState<EditorApi | null>(null)
  const lastEmittedRef = useRef<string>(content)

  useEffect(() => {
    if (!api) return
    if (lastEmittedRef.current === content) return // our own echo, or nothing new
    lastEmittedRef.current = content // set first: a synchronous change listener must not echo
    api.load(content) // external change: push through the imperative API, no setState
  }, [api, content])

  return (
    <LibraryEditor
      initialText={content}
      onReady={setApi}
      onChange={(next) => {
        if (next === lastEmittedRef.current) return
        lastEmittedRef.current = next
        onContentChange?.(next)
      }}
    />
  )
}
```

#### Board example files

The board example, in three files: host-free detector, controlled renderer, plugin. It uses the `%%<kind>` header rule from § 5.3: line 1 is exactly `%%board`, and `isBoardText` serves as both `detect` and `canUseCanvas`.

```ts
// src/lib/document-types/plugins/board-text.ts
/** Board documents start with a `%%board` line. Host-free. */
export function isBoardText(text: string): boolean {
  const t = text.trimStart()
  return t === '%%board' || t.startsWith('%%board\n') || t.startsWith('%%board\r\n')
}
```

```tsx
// src/components/markdown/BoardSurface.tsx
import type { RendererProps } from '@/lib/document-types/types'

export default function BoardSurface({ content, onContentChange }: RendererProps) {
  return (
    <textarea
      aria-label="Board"
      style={{ width: '100%', height: '100%', fontFamily: 'monospace' }}
      value={content}
      onChange={(e) => onContentChange?.(e.target.value)}
    />
  )
}
```

```ts
// src/lib/document-types/plugins/board.ts
import { lazy, Suspense, createElement } from 'react'
import { LayoutDashboard } from 'lucide-react'
import type { DocumentTypePlugin, RendererProps } from '../types'
import { isBoardText } from './board-text'

const LazyBoardSurface = lazy(() => import('@/components/markdown/BoardSurface'))

function BoardRendererWrapper(props: RendererProps) {
  return createElement(Suspense, { fallback: createElement('div', null, 'Loading board…') }, createElement(LazyBoardSurface, props))
}
BoardRendererWrapper.displayName = 'BoardRendererWrapper'
export default BoardRendererWrapper

export const boardPlugin: DocumentTypePlugin = {
  kind: 'board', label: 'Board', icon: LayoutDashboard, detect: isBoardText, priority: 2,
  renderer: BoardRendererWrapper, layout: 'canvas', canUseCanvas: isBoardText,
  fileExtensions: ['.board'], exportMimeType: 'text/plain', exportExtension: '.board',
  defaultContent: '%%board\n', defaultTitle: (n: number) => `Board-${n}`,
  tabColor: 'oklch(0.66 0.12 200)', chipCode: 'BRD', group: 'Diagrams',
}
```

`canUseCanvas: isBoardText` makes the host show the split shell with the source textarea when the header line is missing. Recovery: if the user deletes the `%%board` line, the tab stays a board (typing never re-detects) and shows the split shell; retyping the header line returns it to the canvas. `mode` is `'editor'` for canvas plugins. The registration lines are the same four as § 7.6, with `board` in place of `csv`.

Test: `src/lib/document-types/plugins/board-text.test.mjs` is the § 8 template with `<kind>` = `board`, `<Kind>` = `Board`, `PRIORITY = 2`, `EXTENSIONS = ['.board']` and `DEFAULT = '%%board\n'`.

#### Worked example: a real uncontrolled library (CodeMirror 6)

Verified 2026-11-10 in a clean `git archive e2f260c` copy after `pnpm add -w codemirror` (6.0.2): `pnpm typecheck` exit 0, `pnpm lint` exit 0 with zero warnings, the fast tests 31/31 (this test, `registry.test.mjs`, CLI parity), and `pnpm build` exit 0 with a lazy 380.58 kB `Cm6Surface` chunk. CodeMirror 6 injects its own CSS, so there is no stylesheet import. The code below is pasted verbatim from that run.

Dependency line: `pnpm add -w codemirror` (adds `"codemirror": "^6.0.2"` to `package.json` `dependencies` and updates `pnpm-lock.yaml`). Priority 1 is a free slot below every built-in (rule 3 of § 5.3); line 1 is exactly `%%cm6` (the header rule in § 5.3).

```ts
// src/lib/document-types/plugins/cm6-text.ts
/** CM6 documents start with a line that is exactly `%%cm6`. Host-free. */
export function isCm6Text(text: string): boolean {
  return text.trimStart().split(/\r?\n/, 1)[0] === '%%cm6'
}
```

```tsx
// src/components/markdown/Cm6Surface.tsx
import { useEffect, useRef } from 'react'
import { EditorView, basicSetup } from 'codemirror'
import type { RendererProps } from '@/lib/document-types/types'

export default function Cm6Surface({ content, onContentChange }: RendererProps) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewRef = useRef<EditorView | null>(null)
  const lastEmittedRef = useRef(content)
  const onChangeRef = useRef(onContentChange)

  useEffect(() => {
    onChangeRef.current = onContentChange
  }, [onContentChange])

  // Mount once: create the editor, destroy it on unmount.
  useEffect(() => {
    const parent = hostRef.current
    if (!parent) return
    const view = new EditorView({
      parent,
      doc: lastEmittedRef.current,
      extensions: [
        basicSetup,
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return
          const next = update.state.doc.toString()
          if (next === lastEmittedRef.current) return
          lastEmittedRef.current = next
          onChangeRef.current?.(next)
        }),
      ],
    })
    viewRef.current = view
    return () => {
      view.destroy()
      viewRef.current = null
    }
  }, [])

  // External change (paste, file open): push it in only when it differs from what we emitted.
  useEffect(() => {
    const view = viewRef.current
    if (!view || content === lastEmittedRef.current) return
    lastEmittedRef.current = content // set first, so the update listener does not echo it
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: content } })
  }, [content])

  return <div ref={hostRef} style={{ height: '100%', overflow: 'auto' }} />
}
```

```ts
// src/lib/document-types/plugins/cm6.ts
import { lazy, Suspense, createElement } from 'react'
import { FileCode } from 'lucide-react'
import type { DocumentTypePlugin, RendererProps } from '../types'
import { isCm6Text } from './cm6-text'

const LazyCm6Surface = lazy(() => import('@/components/markdown/Cm6Surface'))

function Cm6RendererWrapper(props: RendererProps) {
  return createElement(Suspense, { fallback: createElement('div', null, 'Loading editor…') }, createElement(LazyCm6Surface, props))
}
Cm6RendererWrapper.displayName = 'Cm6RendererWrapper'
export default Cm6RendererWrapper

export const cm6Plugin: DocumentTypePlugin = {
  kind: 'cm6', label: 'CodeMirror Note', icon: FileCode, detect: isCm6Text, priority: 1,
  renderer: Cm6RendererWrapper, layout: 'canvas', canUseCanvas: isCm6Text,
  fileExtensions: ['.cm6'], exportMimeType: 'text/plain', exportExtension: '.cm6',
  defaultContent: '%%cm6\nWrite here.\n', defaultTitle: (n: number) => `Note-${n}`,
  tabColor: 'oklch(0.64 0.12 160)', chipCode: 'CM', group: 'Data & web',
}
```

Test: `src/lib/document-types/plugins/cm6-text.test.mjs` is the § 8 template with `<kind>` = `cm6`, `<Kind>` = `Cm6`, `PRIORITY = 1`, `EXTENSIONS = ['.cm6']` and `DEFAULT = '%%cm6\nWrite here.\n'`.

Registration lines:

```ts
// src/lib/document-types/index.ts
import { cm6Plugin } from './plugins/cm6'
register(cm6Plugin)
```

- `bin/mde.mjs`, in `SUPPORTED_EXTENSIONS`: `'.cm6',`
- `package.json`, end of `test:preview`: ` src/lib/document-types/plugins/cm6-text.test.mjs`

How it maps to the rules above: the editor is created once in a mount effect and destroyed in its cleanup (rule 5); `onContentChange` is read through `onChangeRef`, which a separate effect updates (rule 5); the content effect sets `lastEmittedRef` before `view.dispatch` and returns early when `content` equals it (rule 3); no state is set in an effect and no ref is read during render.

---

## 8. Conformance test template

Copy to `src/lib/document-types/plugins/<kind>-text.test.mjs`. Replace `<kind>` with your lowercase kind (it is also the file-name stem: `toml`, `toml-text.ts`) and `<Kind>` with the PascalCase form used in the detector name. `is<Kind>Text` MUST equal the exported detector's name exactly: `isTomlText`, and for PlantUML `isPlantUmlText`, not `isPlantumlText`. Paths and names are case-sensitive on Linux and in CI, so match the files exactly. After filling the placeholders, delete the `TODO` comments; § 7.5 shows the result for csv. If your extra tests use other helpers from your detector file (csv's `parseCsv`, for example), add them to the detector import. Then fill the `TODO` values, always including `PRIORITY` and `DEFAULT` (the defaults 1 and `''` are placeholders: an empty `DEFAULT` fails the positive test on purpose), and add the path to `test:preview` (§ 7.6 step 4). It registers your detector beside the real markdown fallback rule, a JSON fake (7) and the real host-free HTML detector (5), so priority mistakes against those kinds fail here.

```js
import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'

import { register, detect, getByFileName, stripExtension, _reset } from '../registry.ts'
import { isHtmlText } from './html-text.ts' // real html detector, host-free
import { is<Kind>Text } from './<kind>-text.ts' // your host-free detector
import { DANGEROUS_EXTENSIONS } from '../../file-validation.ts' // imports nothing, loads under Node

const KIND = '<kind>'
const PRIORITY = 1 // TODO: your priority from § 5.3; MUST be > 0 (0 is the markdown fallback)
const EXTENSIONS = ['.<kind>'] // TODO: copy your plugin's fileExtensions verbatim; often NOT '.<kind>' (plantuml uses '.puml'). This test cannot import the plugin, so it cannot catch a mismatch
const DEFAULT = '' // TODO: copy your plugin's defaultContent verbatim
const ALLOW_EMPTY_DEFAULT = false // set true only with a comment saying why the default is empty (§ 2.2)

const isJson = (t) => { try { JSON.parse(t); return true } catch { return false } }

beforeEach(() => _reset())

test('priority is above the markdown fallback', () => {
  assert.ok(PRIORITY > 0)
})

test('extensions are safe: lowercase and none blacklisted', () => {
  for (const ext of EXTENSIONS) {
    assert.equal(ext, ext.toLowerCase())
    // the validator checks only the text after the last dot
    assert.equal(DANGEROUS_EXTENSIONS.has(ext.slice(ext.lastIndexOf('.'))), false, ext)
  }
})

test('positive: own defaultContent is non-empty and detected', () => {
  if (!ALLOW_EMPTY_DEFAULT) assert.notEqual(DEFAULT, '')
  if (DEFAULT) assert.equal(is<Kind>Text(DEFAULT), true)
})

test('negatives: one sample per built-in kind', () => {
  const samples = {
    markdown: '# Title\n\nSome prose.',
    mermaid: 'graph TD\n  A --> B',
    graphviz: 'digraph G {\n  a -> b;\n}',
    json: '{\n  "hello": "world"\n}',
    excalidraw: '{"type":"excalidraw","version":2,"elements":[]}',
    react: "import { useState } from 'react'\nexport default function App() { return <div /> }",
    html: '<!doctype html>\n<html><body></body></html>',
    url: 'https://example.com/article',
    markdownTask: '- [x] task',
    markdownRefLink: '[id]: https://example.com',
    mermaidComment: '%% note\nflowchart TD',
  }
  for (const [name, text] of Object.entries(samples)) {
    assert.equal(is<Kind>Text(text), false, name)
  }
})

test('detector is total: never throws', () => {
  for (const t of ['', ' ', '\n\n', '{', '"', 'x'.repeat(100000)]) {
    assert.doesNotThrow(() => is<Kind>Text(t))
  }
})

test('registry: wins for its own content and owns its extensions', () => {
  register({ kind: 'markdown', label: 'md', priority: 0, detect: () => true, fileExtensions: ['.md'] })
  register({ kind: 'html', label: 'html', priority: 5, detect: isHtmlText, fileExtensions: ['.html', '.htm'] })
  register({ kind: 'json', label: 'json', priority: 7, detect: isJson, fileExtensions: ['.json'] })
  register({ kind: KIND, label: KIND, priority: PRIORITY, detect: is<Kind>Text, fileExtensions: EXTENSIONS })
  if (DEFAULT) assert.equal(detect(DEFAULT), KIND)
  for (const ext of EXTENSIONS) {
    assert.equal(getByFileName(`File${ext.toUpperCase()}`)?.plugin.kind, KIND)
    assert.equal(stripExtension(`File${ext}`), 'File')
  }
})
```

Filled values for PlantUML (§ 7.9): `<kind>` = `plantuml`, `<Kind>` = `PlantUml`, `PRIORITY = 12`, `EXTENSIONS = ['.puml']`, `DEFAULT = '@startuml\nAlice -> Bob: hello\n@enduml\n'`.

If your detector can return `true` for any sample, it either has a higher priority than that kind (and you justify it in § 5.3 terms in a comment) or it is wrong.

---

## 9. Diagrams

### 9.1 Static structure

```mermaid
classDiagram
    direction LR
    class RendererProps {
      <<interface>>
      +string content
      +string documentId?
      +mode? preview or editor
      +onContentChange?(next) void
      +onTitleChange?(title) void
    }
    class DocumentTypePlugin {
      <<interface>>
      +string kind
      +string label
      +ComponentType icon
      +detect(text) boolean
      +number priority
      +ComponentType renderer
      +layout split or canvas
      +string[] fileExtensions
      +string exportMimeType
      +string exportExtension
      +string defaultContent
      +defaultTitle(n) string
      +string tabColor
      +string chipCode
      +DocumentGroup group
      +normalize?(text) string
      +canUseCanvas?(content) boolean
      +ingest?(text) thunk or null
    }
    class documentTypeRegistry {
      <<module singleton>>
      +register(plugin) void
      +detect(text) string
      +get(kind) DocumentTypePlugin
      +all() DocumentTypePlugin[]
      +allExtensions() string[]
      +getByExtension(ext) DocumentTypePlugin?
      +getByFileName(name) match?
      +stripExtension(name) string
      +findIngestor(text) hit?
      +_reset() void
    }
    class Barrel {
      index.ts
      registers built-ins
    }
    class Host {
      DocumentWorkspace.tsx
    }
    DocumentTypePlugin --> RendererProps : renderer accepts
    documentTypeRegistry o-- DocumentTypePlugin : holds by kind
    Barrel ..> documentTypeRegistry : register()
    Host ..> documentTypeRegistry : queries only
```

Validated 2026-11-10 (Mermaid Chart validator, classDiagram, valid).

### 9.2 Ingestion sequence

```mermaid
sequenceDiagram
    autonumber
    participant U as User or CLI
    participant H as Host (DocumentWorkspace)
    participant R as documentTypeRegistry
    participant P as Plugin
    participant V as RenderPane
    alt New tab
      U->>H: choose New label
      H->>R: get(kind)
      R-->>H: plugin
      H->>H: content = defaultContent, title = defaultTitle(n)
    else Text drop or mdeCreateDoc bridge
      U->>H: raw text
      H->>R: findIngestor(text) (drop only)
      alt hit and auto-fetch on
        H->>P: hit.run()
        P-->>H: content and title
      else no hit
        H->>R: detect(raw text)
        R-->>H: kind
        H->>P: normalize(raw text)
        P-->>H: content
      end
    else File drop, picker or CLI
      U->>H: file name and raw text (may be empty)
      H->>R: getByFileName(name)
      R-->>H: plugin and ext, or undefined
      opt undefined
        H->>R: detect(raw text)
      end
      H->>P: normalize(raw text)
      H->>R: stripExtension(name)
    else Paste into empty document
      U->>H: paste
      H->>R: detect(raw resulting text)
      R-->>H: kind
      H->>P: normalize(resulting text)
    else Paste into non-empty document
      U->>H: paste
      H->>P: active plugin normalize(fragment), kind unchanged
    end
    H->>V: content, kind, documentId
    V->>R: get(kind)
    R-->>V: plugin (fallback if unknown)
    V->>P: renderer(content, documentId, mode, onContentChange, onTitleChange)
```

Validated 2026-11-10 (Mermaid Chart validator, sequence, valid). When an ingestor hit exists but auto-fetch is off, the host opens the URL modal. The thunk's result and the modal's result are not normalized. The modal's result takes the kind of the plugin that claims its source URL (`findIngestor(meta.sourceUrl)?.plugin.kind`, thunk not run), else `detect(content)`.

### 9.3 Detection pipeline

```mermaid
flowchart TD
    T([raw text]) --> G{graphviz p11}
    G -- true --> KG[graphviz]
    G -- false --> M{mermaid p10}
    M -- true --> KM[mermaid]
    M -- false --> E{excalidraw p9}
    E -- true --> KE[excalidraw]
    E -- false --> RX{react p8}
    RX -- true --> KR[react]
    RX -- false --> J{json p7}
    J -- true --> KJ[json]
    J -- false --> U{url p6}
    U -- true --> KU[url]
    U -- false --> H{html p5}
    H -- true --> KH[html]
    H -- false --> N{new plugin p1 to p4, e.g. csv p3}
    N -- true --> KN[new kind]
    N -- false --> MD[markdown p0, FALLBACK_KIND]
    KG & KM & KE & KR & KJ & KU & KH & KN & MD --> NZ[content = winner normalize raw text, identity if absent]
```

Validated 2026-11-10 (Mermaid Chart validator, flowchart, valid).

### 9.4 Document kind lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created: new tab, drop, file, CLI, bridge
    Created --> Rendered: RenderPane get(kind)
    Rendered --> Rendered: typing, kind unchanged
    Rendered --> Redetected: paste into empty document
    Redetected --> Rendered: kind = detect(text)
    Rendered --> Persisted: saveState
    Persisted --> Restored: loadState
    Restored --> Rendered: unknown kind falls back to FALLBACK_KIND
    Rendered --> Exported: save with exportMimeType and exportExtension
    Exported --> Rendered
    Rendered --> [*]: tab closed
```

Validated 2026-11-10 (Mermaid Chart validator, stateDiagram, valid).

### 9.5 Ownership: Host, Contract, Plugin

```mermaid
flowchart LR
    subgraph HOST[Host - owned by app maintainers]
      DW[src/app/DocumentWorkspace.tsx]
      REG[registry.ts - internal]
      BAR[index.ts barrel]
      CLI[bin/mde.mjs]
    end
    subgraph CONTRACT[Contract - versioned by this spec]
      TY[types.ts: DocumentTypePlugin, RendererProps, DocumentGroup]
    end
    subgraph PLUGIN[Plugin - owned by plugin author]
      PF[plugins/kind.ts]
      PT[plugins/kind-text.ts]
      PR[components/markdown/KindPreview.tsx]
      TS[plugins/kind-text.test.mjs]
    end
    PF -- implements --> TY
    PR -- accepts --> TY
    DW -- reads via --> REG
    REG -- stores --> TY
    BAR -- one import plus one register line --> PF
    CLI -- one extension line --> PF
    TS -- tests --> PT
```

Validated 2026-11-10 (Mermaid Chart validator, flowchart, valid).

---

## 10. Versioning policy

- This document versions the **contract**, not the app. The app version follows the org release policy in `CHANGELOG.md`.
- MAJOR: a required field is added or removed, or the semantics of `detect`, `get`, the fallback, or the host guarantees change.
- MINOR: an optional field or a new `RendererProps` callback is added.
- PATCH: wording, examples, diagrams.
- `kind` strings are a forever namespace. A plugin MAY be removed (its documents render as `FALLBACK_KIND` and keep their text). A `kind` MUST NOT be reassigned to another format.
- Built-in priorities are part of the contract. Changing one requires re-running § 5.2 and bumping MINOR.

---

## 11. Change log v1.0.0 → v2.0.0

v2.0.0 is MAJOR because `chipCode` and `group` are required and `tabIconColor` is removed.

| ID | Finding | Change | SHA |
|---|---|---|---|
| F-1 | react and json tied at priority 8 | json moved to 7; `register` warns on ties | `de1d017` |
| F-2 | `KIND_CODE` and `groupOf` hardcoded kinds in the host | Required `chipCode`, `group`; `DOCUMENT_GROUPS` exported | `de1d017`, `b0ac5b8` |
| F-3 | `stripExtension` was first-match, not longest-match | `getByFileName` longest suffix; `stripExtension` uses it | `de1d017` |
| F-4 | Host special-cased excalidraw for canvas validity | Optional `canUseCanvas` | `de1d017`, `b0ac5b8` |
| F-5 | URL ingestion bypassed the registry with `kind: 'url'` literals | Optional `ingest` thunk; `findIngestor`, also for the URL modal result | `de1d017`, `b0ac5b8`, `1402c0e` |
| F-6 | `tabIconColor` declared, never read | Removed | `de1d017` |
| F-7 | Extension overlap not validated | `register` warns on overlap | `de1d017` |
| F-8 | `detect` fell back to a bare `'markdown'` literal | `FALLBACK_KIND` constant; host literals replaced | `de1d017`, `b0ac5b8`, `bab008a` |
| F-9 | One registry-level test | `registry.test.mjs` suite | `c92b593` |
| L-1 | `foo.url.html` did not route to url (host split at the last dot in three places) | Host uses `getByFileName` | `b0ac5b8` |
| L-2 | `mde x.excalidraw` rejected: CLI list lacked `.excalidraw` | Added; parity test `bin/mde-extensions.test.mjs` | `bddf1b4` |
| L-3 | File picker `accept` hardcoded, lacked `.dot` and `.gv` | Built from `allExtensions()` | `b0ac5b8` |
| L-4 | `url-preview-fetched` window event between url renderer and host | `RendererProps.onTitleChange`; renderer calls `onContentChange` | `de1d017`, `b0ac5b8` |
| L-5 | Paste re-detected non-empty documents and flipped kinds | Re-detect only when the document is empty | `b0ac5b8` |
| L-6 | Host imported `isExcalidrawContentValid` | Removed with F-4 | `b0ac5b8` |
| L-7 | Host imported `isHttpUrl` | Removed with F-5 | `b0ac5b8` |
| L-8 | `JsonPreview.tsx` redeclared `RendererProps` | Imports the contract type | `b0ac5b8` |
| L-9 | Textarea placeholder named a kind | Uses `activePlugin.label` | `b0ac5b8` |
| L-10 | `reactImportPattern` unanchored: JSON strings detected as react | Anchored to line start | `4f9d121` |
| L-11 | HTML with module scripts detected as react | `isReactText` defers to `isHtmlText` | `4f9d121` |
| L-12 | Inline code in prose detected as react | Inline spans stripped | `4f9d121` |
| L-13 | "Timeline of…" and "Journey to…" detected as mermaid | Starter must be followed by a token and a second line | `4f9d121` |
| N-1 | LaTeX delimiter rewrite was host code, applied to every kind, before detection | Optional `normalize` hook; markdown owns the rewrite in `plugins/markdown-text.ts`; every ingest path detects on raw text, then normalizes with the detected plugin. Behaviour change: CLI and bridge Markdown is now LaTeX-converted; non-Markdown kinds are no longer converted. MINOR-level addition inside this MAJOR | `84a17fc` |
| N-2 | Empty files were silently ignored on drop and picker | An empty file opens an empty tab | `2cfdf31` |
| L-14 | `icon` typed as bare `ComponentType`, so an icon that ignores `className` type-checked | `icon: ComponentType<{ className?: string }>`; JSDoc requires applying `className` | `3ff4dfb` |
| L-15 | Ctrl+K switcher popup clipped by the toolbar | `ButtonGroup` overflow visible. Residual: below 640 px the toolbar's `overflow-x-auto` may still clip it | `66dde50` |
| L-16 | `mde` sent file paths that the containerized dev server could not read | CLI posts `{ files: [{ filePath, content }] }`; server never reads disk; old body rejected; CLI reads `MDE_DEV_TLS_DIR`; Windows restart fallback spawns `MDE_PNPM_COMMAND` through the shell; new `vite-plugin-mde-server.test.mjs` in `test:sidecar` | `965c271` |
| L-17 | Request bodies decoded per chunk could corrupt non-ASCII text | db-sidecar and dev-server plugin decode each body once | `e7528b1` |
| L-18 | CLI probe and launch were loose | Heartbeat-JSON probe; no self-spawn when `MDE_DEV_TLS_DIR` is set (prints the compose command, exit 1); `--help` exit 0, unknown option exit 2; stable `doc-ext-<sha1>` ids; websocket delivery or queue, `clients` in the response, browser tab only when 0; origin from `MDE_DEV_ORIGIN` | `5757402`, `5e22fb0` |
| L-19 | Mermaid diagrams led by `%%` comments were detected as markdown | `isMermaidText` skips leading `%%` and blank lines | `489489e` |
| R-1 | Host file `src/components/markdown/EditorWithProview.tsx` | Renamed to `src/app/DocumentWorkspace.tsx`, export `DocumentWorkspace` | `cd34f43` |

---

## 12. Annotated bibliography

Date checked for every row: 2026-11-10. "Fetched" means this author retrieved the page on that date. "Fetched (N1)" means the DTP-001 research agent retrieved it on that date and recorded it in kb `projects/mdeditor/doctype-hardening/sota-plugin-registry-hardening-2026-11-10`; this author did not re-fetch it.

| Source | Status | What it is | Adopted | Rejected and why |
|---|---|---|---|---|
| arc42 Quality, "Plugin Architecture" — https://quality.arc42.org/approaches/plugin-architecture | Fetched (search excerpt) | Quality-approach card: core owns extension-point contracts and a registry; plugins register at startup | The Host/Contract/Plugin split; its failure mode "host invokes an extension point before plugins finish registering" is why the barrel registers at module evaluation | Runtime plugin loading: mdeditor plugins are build-time modules |
| Eclipse, "Notes on the Eclipse Plug-in Architecture" — https://www.eclipse.org/articles/Article-Plug-in-architecture/plugin_architecture.html | Fetched | Extension points and extensions declared in manifests, host-processed | Host-processed declarative metadata (`chipCode`, `group`, `fileExtensions`) instead of plugin code calling the host | XML manifests and lazy class loading: a TypeScript object is the manifest |
| Buschmann et al., *POSA Vol. 1*, Microkernel pattern — https://en.wikipedia.org/wiki/Pattern-Oriented_Software_Architecture | Fetched (search excerpt; book text not fetched, **unverified** beyond the catalogue entry) | Minimal core plus internal and external servers behind adapters | Minimal core; renderer adaptation by wrapping (§ 2.4) | Separate processes and adapters: unnecessary in one bundle |
| Richards, *Software Architecture Patterns* 2e, ch. 4 Microkernel — https://www.oreilly.com/library/view/software-architecture-patterns/9781098134280/ | Fetched (table of contents only; chapter text **unverified**) | Core system plus plug-in components with a registry and contracts | Registry as host internal; contracts as the only coupling | Remote plug-ins and contract versioning per plugin: one contract version suffices |
| pluggy — https://pluggy.readthedocs.io/en/stable/ | Fetched | pytest's hook system: hookspecs and hookimpls, `firstresult` | First-result semantics for `detect` and `findIngestor` | Hook call fan-out and wrappers: no use case |
| VS Code Custom Editor API — https://code.visualstudio.com/api/extension-guides/custom-editors and contribution points — https://code.visualstudio.com/api/references/contribution-points | Fetched (N1) | Filename-glob selectors with `default`/`option` priority; user chooses on conflict | Explicit priority idea | User chooser on conflict: mdeditor detects on paste with no UI moment, so it uses a total numeric order |
| Obsidian `registerExtensions` — https://docs.obsidian.md/Reference/TypeScript+API/Plugin/registerExtensions | Fetched (N1; throw behaviour from secondary sources, medium confidence) | Extension-to-view registration; duplicate extension throws | One owner per extension | Throwing: a bad plugin would break app startup; mdeditor warns |
| CodeMirror `LanguageDescription` — https://raw.githubusercontent.com/codemirror/language/main/src/language.ts | Fetched (N1) | First match in array order; filename regex then last-dot extension | Ordered first match | Last-dot matching: cannot express `.url.html`; mdeditor uses longest suffix |
| Theia `prioritizeable.ts` — https://raw.githubusercontent.com/eclipse-theia/theia/master/packages/core/src/common/prioritizeable.ts | Fetched (N1) | Priority sort, drops priority ≤ 0 | Highest-first sort | Dropping priority 0: markdown is the 0 fallback |
| Vite plugin ordering — https://vite.dev/guide/api-plugin.html#plugin-ordering | Fetched (N1) | Fixed `pre`/normal/`post` tiers | Nothing beyond confirming order must be documented | Tiers: too coarse for 9+ detectors |
| unified `.use` — https://github.com/unifiedjs/unified | Fetched (N1) | Ordered plugin pipeline; re-adding merges options | Registration order as the documented tie-break | Option merging: plugins here are immutable |
| Node 24 TypeScript type stripping — https://nodejs.org/docs/latest-v24.x/api/typescript.html | Fetched (N1) | Native `.ts` loading; `tsconfig` paths ignored; `.ts` extension required | Host-free `*-text.ts` detectors imported as `./x-text.ts` in tests (§ 7.1) | Path aliases in tests: unsupported |
| Node 24 `node:test` and mocking — https://nodejs.org/docs/latest-v24.x/api/test.html | Fetched (N1) | Test runner, `mock.method`, experimental `mock.module` | `_reset()` in `beforeEach`; `mock.method(console, 'warn')` for warning tests | `mock.module`: experimental with a stale-mock bug (nodejs/node#59163) |
