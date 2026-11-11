# Document Type Plugin API — Specification v2.0.0

| Field | Value |
|---|---|
| Status | **v2.0.0**. Code at `fix/doctype-plugin-hardening` @ `2cfdf31` (2026-11-10); spec-only commits after it. Code quotes marked `<!-- VERBATIM:path -->` are exact copies of that commit |
| Supersedes | v1.0.0 of this file (commit `f149b43`), `docs/document-type-architecture.md`, `docs/metaprompt-add-document-type.md`, `docs/example-html-document-type-prompt.md`, `docs/registry-implementation-plan.md` |
| Audience | A coding agent or developer adding a document type who has read nothing else in this repository |
| Normative keywords | MUST, MUST NOT, SHOULD, SHOULD NOT and MAY are used as defined in RFC 2119 |
| Date | 2026-11-10 |

---

## 0. Summary

mdeditor opens many kinds of text documents: Markdown, Mermaid, GraphViz, Excalidraw, React components, JSON, web articles and HTML. Each kind is a **document type plugin** ("doctype"). A doctype is one plain object of type `DocumentTypePlugin` that says how to recognise the text, how to render it, which file extensions it owns, how to export it, and how it looks in the tab bar.

The architecture has three parts:

- **Host.** The editor shell `src/app/DocumentWorkspace.tsx`, the registry, the barrel and the `mde` CLI. The host never mentions a specific kind.
- **Contract.** `src/lib/document-types/types.ts`. It defines `DocumentTypePlugin`, `RendererProps` and `DocumentGroup`. This specification versions the contract.
- **Plugin.** One file under `src/lib/document-types/plugins/`, a host-free detector file, and a renderer component.

To add a doctype you write the plugin files and add exactly **four registration lines** outside them: two in the barrel, one in `bin/mde.mjs`, and one test path in `package.json`. Section 7 is a complete, copy-paste example. If you only read one section, read section 7.

---

## 1. The pluggable pattern: Host, Contract, Plugin

| Object | Files | Owns | Changes when a doctype is added |
|---|---|---|---|
| Host | `src/app/DocumentWorkspace.tsx`, `src/lib/document-types/registry.ts`, `src/lib/document-types/index.ts`, `bin/mde.mjs`, `package.json` | Tabs, chips, groups, menus, paste/drop/open/restore, persistence, export, layout shell, fallback | Only the four registration lines of § 7.6 |
| Contract | `src/lib/document-types/types.ts` | The shape every plugin MUST satisfy and every guarantee the host makes to it | Never. Changing it is a contract version bump (§ 10) |
| Plugin | `plugins/<kind>.ts`, `plugins/<kind>-text.ts`, `plugins/<kind>-text.test.mjs`, `src/components/markdown/<Name>Preview.tsx` | Detection, rendering, file extensions, defaults, presentation metadata | Created |

The registry and the document lifecycle are host internals. Plugins call nothing in the registry. Plugins are inert values that the host reads.

**Invariant: the host is closed under plugin addition.** Adding, removing or changing a plugin MUST NOT require any edit to `DocumentWorkspace.tsx` or `registry.ts`. Any kind name string, kind-specific import, or kind-specific branch in the host is a defect against this specification. Section 11 lists the leaks v2.0.0 removed.

See diagram § 9.5 for the ownership map.

---

## 2. Contract

### 2.1 Source of truth

The JSDoc in `types.ts` is normative. The block below quotes it.

<!-- VERBATIM:src/lib/document-types/types.ts -->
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

  /** Icon component (from lucide-react) shown on tabs and menus. */
  readonly icon: ComponentType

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
| `icon` | `ComponentType` | MUST | Tab (`h-3.5 w-3.5`) and new-tab menu (`h-4 w-4`); host passes `className` | A `lucide-react` icon or any component that accepts `className` | Typecheck error if not a component |
| `detect` | `(text: string) => boolean` | MUST | `registry.detect()` on paste into an empty document, text drop, file open with an unknown extension, CLI open with an unknown extension, state restore of documents without `kind`, and the `window.mdeCreateDoc` bridge | Pure, deterministic, no I/O, MUST NOT throw, SHOULD return within 1 ms for 100 KB input (peek a prefix, do not fully parse unless cheap). MUST return `true` for the plugin's own `defaultContent` unless `defaultContent` is `''`. SHOULD live in a host-free `<kind>-text.ts` so Node tests can import it (§ 7.2) | Throw: the whole detection pipeline throws and the paste or drop fails. False positive: other kinds' content is mis-typed (§ 5) |
| `priority` | `number` | MUST | `register()` sorts by it descending; ties keep registration order | MUST be finite. SHOULD be a unique integer; a tie makes the registry warn and earlier registration wins. Choose by § 5.3 | Wrong slot: your detector steals another kind's content or never wins |
| `renderer` | `ComponentType<RendererProps>` | MUST | `RenderPane` creates it for the active document on every render | The value assigned here is the wrapper defined in `plugins/<kind>.ts`; that wrapper MUST be the file's default export and MUST set `displayName`. Heavy dependencies MUST be behind `React.lazy` inside a `Suspense` (§ 2.4) | A throw inside the renderer shows the React error boundary for that tab only |
| `layout` | `'split' \| 'canvas'` | MUST | `RenderPane` padding/overflow and the shell choice | `'split'`: host shows a textarea plus your preview, passes `mode:'preview'`. `'canvas'`: host hides the textarea, passes `mode:'editor'`, and your renderer is the editor | A `'canvas'` plugin that never calls `onContentChange` loses edits |
| `fileExtensions` | `readonly string[]` | MUST | `getByFileName`, `getByExtension`, `stripExtension`, `allExtensions` (file picker `accept`), and the `mde` CLI parity test | Each entry lowercase, starts with `.`, multi-dot allowed (`.url.html`). MUST be disjoint from every other plugin's entries. MUST equal the set added to `bin/mde.mjs`. MUST be written in `plugins/<kind>.ts` as an inline array literal of single-quoted strings (`fileExtensions: ['.csv']`), because the parity test `bin/mde-extensions.test.mjs` parses the source text; a constant, spread or double-quoted string is invisible to it. MUST NOT contain any entry of `DANGEROUS_EXTENSIONS` in `src/lib/file-validation.ts`; note that the drop and picker validator checks only the text after the last dot, and the CLI path does not validate at all | Overlap: registry warns and the plugin that sorts first (higher priority, then earlier registration) owns the extension. Missing CLI line: `pnpm test` fails the parity test |
| `exportMimeType` | `string` | MUST | Save: `Blob` type and `showSaveFilePicker` `types.accept` key | Valid IANA media type | Browser save picker rejects the type |
| `exportExtension` | `string` | MUST | Save: filename suffix and picker `accept` value | MUST be a member of `fileExtensions` | Saved file reopens as another kind |
| `defaultContent` | `string` | MUST | New tab of this kind | MAY be `''`. If not empty, `detect(defaultContent)` MUST be `true` | A paste into the new document can re-detect it as another kind |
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

Write plugin files as `.ts` with `createElement`, not `.tsx` with JSX. The lint rule `react-refresh/only-export-components` checks `.tsx` files and fails a `.tsx` file that exports both a component and a plugin object.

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
| G5 | Text drop | `findIngestor(text)`; on a hit the host runs the thunk if auto-fetch is on, else opens the URL modal. Without a hit it calls `detect(text)` on the raw text, applies that plugin's `normalize`, and creates a document | `ingest`, `detect`, `normalize`, `defaultTitle` |
| G6 | File drop, file picker, CLI open | Kind = `getByFileName(name)?.plugin.kind ?? detect(rawContent)`, then content = that plugin's `normalize(rawContent)`. An empty file opens an empty tab; title = `stripExtension(basename)`. For CLI opens, the title that `src/lib/vite-plugin-mde-server.ts` computes on the server (cut at the last dot) is ignored; the host recomputes it with `stripExtension`, so `a.url.html` becomes `a` | `fileExtensions`, `detect` |
| G7 | File picker `accept` | `FILE_PICKER_ACCEPT` in the host: `text/*`, every `allExtensions()` entry, then a fixed list of generic text extensions (`.yaml`, `.toml`, `.csv`, `.log`, …) that open as `FALLBACK_KIND`. A duplicate between that list and a plugin's `fileExtensions` (for example `.csv`) is harmless. Plugin authors MUST NOT edit the host list; registering `fileExtensions` is enough | `fileExtensions` |
| G7b | Bridge `window.mdeCreateDoc(text)` | Used by a React preview's "Open in MDE" action: `detect(text)` on the raw text, then `normalize`, then a new document titled `defaultTitle(n)` | `detect`, `normalize`, `defaultTitle` |
| G8 | Restore | `doc.kind ?? detect(doc.content)`; documents with a kind are never re-detected on load | `detect` |
| G9 | Render | `get(kind)`, then `createElement(renderer, { content, documentId, mode, onContentChange, onTitleChange })`. `RenderPane` re-renders only when `content`, `kind` or `documentId` changes; the callbacks are stable per document and are not compared | `renderer`, `layout` |
| G10 | Shell | Canvas shell when `layout === 'canvas' && (canUseCanvas?.(content) ?? true)`, else split shell | `layout`, `canUseCanvas` |
| G11 | Save | Blob of `content` with `exportMimeType`. Suggested filename is the tab title, plus `exportExtension` unless the title already ends with it (case-insensitive). After a save through the file picker, the tab title becomes the chosen file name | `exportMimeType`, `exportExtension`, `label` |
| G12 | Fallback | Unknown or removed kinds render as `FALLBACK_KIND` (`'markdown'`); content is kept | — |

### 3.2 What the host never does

- It never compares `kind` with a literal, imports a plugin file, or branches on a plugin identity.
- It never calls `detect` while the user types. Only these paths detect: paste into an empty document (G4), text drop without an ingestor hit and the URL modal result without one (G5), file drop, picker or CLI open with an unregistered extension (G6), the `mdeCreateDoc` bridge (G7b), and restore of a document without a kind (G8).
- It never re-detects a document that already has a kind, except the empty-document paste in G4.
- It never mutates a plugin object.
- It never runs 
ormalize on typed text, and never runs detect on normalized text: detection always sees the raw input.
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
| 10 | `mermaid` | After optional YAML frontmatter: at least two non-empty lines; the first word is a diagram starter (including `gitGraph`); the rest of the header line is empty, starts with `:`, or is whitespace plus `TB`, `TD`, `BT`, `RL`, `LR`, `title`, `showData`, `horizontal` or `vertical`. A one-line `flowchart TD` with no body does not match | markdown |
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

1. List every built-in whose content your detector also returns `true` for. Your priority MUST be strictly below every such plugin, so the more specific format wins (example: `[1,2]` on two lines is valid JSON and also looks like CSV, so csv sits below json 7).
2. Your priority MUST be strictly above every plugin your format could be mistaken for, which is at least markdown 0.
3. Pick a free slot satisfying 1 and 2. If none exists, the detectors overlap too much; tighten your detector.
4. Weak signals. If a single feature of your format also appears in ordinary Markdown, your detector MUST require at least two independent signals, as `react-text.ts` does (one strong, or two medium). Example: TOML and INI headers look like `[section]`, but Markdown has task items `- [x]` and reference links `[id]: https://…`. A TOML detector therefore needs a `[section]` line at the start of a line **and** at least one `key = value` line, and it MUST reject lines of the form `[id]: url`.
5. Obligation: your test file MUST contain one negative assertion per built-in kind (§ 8, block "negatives") and one positive assertion for your own `defaultContent`.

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
| `markdown` | Markdown | 0 | split | `.md` `.mdx` `.markdown` | `text/markdown` | MD | Markdown | — |
<!-- /VERBATIM -->

Barrel registration order: markdown, mermaid, html, react, json, excalidraw, graphviz, url. New plugins are appended.

---

## 7. Worked example: a complete `csv` doctype

This section is complete. Create the four files, add the four lines, run the three gates. Paths are relative to the repository root.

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
import { isCsvText, parseCsv } from './csv-text.ts'

const DEFAULT = 'name,language,stars\nmdeditor,TypeScript,42\nmermaid,JavaScript,70000\n'

const fake = (kind, priority, detectFn, fileExtensions = []) =>
  ({ kind, label: kind, priority, detect: detectFn, fileExtensions })

beforeEach(() => _reset())

test('positive: own defaultContent', () => {
  assert.equal(isCsvText(DEFAULT), true)
})

test('positive: quoted fields with commas, quotes and CRLF', () => {
  const text = 'a,b\r\n"x, y","say ""hi"""\r\n'
  assert.equal(isCsvText(text), true)
  assert.deepEqual(parseCsv(text), [['a', 'b'], ['x, y', 'say "hi"']])
})

test('negatives: built-in content shapes are not CSV', () => {
  const samples = {
    markdown: '# New Document\n\nStart writing markdown here...\n\n- **Bold**, *italic*',
    mermaid: 'graph TD\n  A --> B',
    graphviz: 'digraph G {\n  a -> b;\n}',
    json: '{\n  "hello": "world"\n}',
    excalidraw: '{"type":"excalidraw","version":2,"elements":[]}',
    react: "import { useState } from 'react'\nexport default function App() { return <div /> }",
    html: '<!doctype html>\n<html><body><p>a, b</p></body></html>',
    url: 'https://example.com/article',
    table: '| a | b |\n|---|---|\n| 1 | 2 |',
    single: 'a,b,c',
    ragged: 'a,b,c\n1,2',
    empty: '',
  }
  for (const [name, text] of Object.entries(samples)) {
    assert.equal(isCsvText(text), false, name)
  }
})

test('known limitation: two comma lines of prose detect as CSV', () => {
  assert.equal(isCsvText('Hello, world\nGoodbye, moon'), true)
})

test('priority: json (7) beats csv (3) on a JSON array of arrays', () => {
  const isJson = (t) => { try { JSON.parse(t); return true } catch { return false } }
  register(fake('markdown', 0, () => true, ['.md']))
  register(fake('csv', 3, isCsvText, ['.csv']))
  register(fake('json', 7, isJson, ['.json']))
  assert.equal(detect('[1,2]\n'), 'json')
  assert.equal(detect(DEFAULT), 'csv')
  assert.equal(detect('plain prose'), 'markdown')
})

test('extension: .csv routes to csv and is stripped from the title', () => {
  register(fake('markdown', 0, () => true, ['.md']))
  register(fake('csv', 3, isCsvText, ['.csv']))
  assert.equal(getByFileName('Sales.CSV')?.plugin.kind, 'csv')
  assert.equal(stripExtension('Sales.csv'), 'Sales')
})
```

The test registers fakes instead of the real plugin because the real plugin file imports `lucide-react` and `@/components/…`.

### 7.6 Registration lines (the only edits outside the plugin files)

1. `src/lib/document-types/index.ts`, after the last plugin import:

   ```ts
   import { csvPlugin } from './plugins/csv'
   ```

2. `src/lib/document-types/index.ts`, after the last `register(...)` line:

   ```ts
   register(csvPlugin)
   ```

3. `bin/mde.mjs`, inside the `SUPPORTED_EXTENSIONS` array:

   ```js
     '.csv',
   ```

   `bin/mde-extensions.test.mjs` fails `pnpm test` if this set differs from the union of all `fileExtensions`.

4. `package.json`, script `test:preview`: append one space and the test path to the end of the existing `node --test …` string:

   ```text
    src/lib/document-types/plugins/csv-text.test.mjs
   ```

### 7.7 DONE WHEN

Run from the repository root in PowerShell. Each command MUST exit 0.

Plugin-scoped gates (run these while developing):

```powershell
pnpm typecheck
pnpm lint
pnpm test:preview
node --test --experimental-strip-types bin/mde-extensions.test.mjs
Select-String -Path package.json -Pattern 'csv-text.test.mjs' -Quiet
Select-String -Path bin/mde.mjs -Pattern "'\.csv'" -Quiet
git diff --stat -- src/app/DocumentWorkspace.tsx src/lib/document-types/registry.ts src/lib/document-types/types.ts
```

Merge gate: `pnpm test`. It runs three scripts in order:

| Script | Runs | Environment |
|---|---|---|
| `test:persistence` | db-sidecar schema, state HTTP, durability, `src/lib/storage.test.mjs` | Depends on the local db sidecar environment; a failure here is not caused by a plugin |
| `test:sidecar` | db-sidecar server, sidecar health, dev scripts, **`bin/mde-extensions.test.mjs`** (CLI parity) | Partly environment-dependent; the parity test is not |
| `test:preview` | React preview tests, `react-text.test.mjs`, `registry.test.mjs`, the canonical fixtures, **your `<kind>-text.test.mjs`** | Pure Node |

- [ ] Outside the four plugin files, exactly four lines changed: the barrel import, the barrel `register(csvPlugin)`, the `'.csv'` entry in `bin/mde.mjs` `SUPPORTED_EXTENSIONS`, and the test path in `package.json` `test:preview`. When a runtime dependency is added (§ 7.8), `package.json` `dependencies` and `pnpm-lock.yaml` change too, and nothing else.
- [ ] `pnpm typecheck` passes.
- [ ] `pnpm lint` passes with zero warnings.
- [ ] `pnpm test:preview` passes, including the csv test.
- [ ] The parity test passes.
- [ ] Both `Select-String` lines print `True`.
- [ ] The `git diff` command prints nothing: the host and the contract are unchanged.
- [ ] Merge gate: `pnpm test` passes.
- [ ] Live, per `docs/protocols/RELEASE_PROTOCOL.md`: the app at `https://adagio.local:5250` shows "New CSV Table"; the new tab renders a table; dropping `Sales.csv` opens a csv tab titled `Sales`; the chip reads `CSV`; Ctrl+K lists it under "Data & web"; the console shows no `[DocumentTypeRegistry]` warning and no new error.

### 7.8 Adding a runtime dependency

The csv example needs none. If your renderer needs a package:

1. `pnpm add <pkg>` from the repository root. This changes `package.json` `dependencies` and `pnpm-lock.yaml`. Never use npm or yarn.
2. Import the package only from the renderer component, and load that component through `React.lazy` in `plugins/<kind>.ts` (§ 2.4). The plugin file and the `<kind>-text.ts` detector MUST NOT import it, so the main bundle and the Node tests stay free of it.
3. Rebuild the dev container before the live check. `pnpm docker:dev` runs `docker compose -f compose.yml -f compose.dev.yml … up --build --watch` for `frontend-dev`; while it runs, a change to `package.json` or `pnpm-lock.yaml` triggers a rebuild through the `develop.watch` rules in `compose.dev.yml`. Wait until the container is healthy and the app loads.
4. Remote services. The repository sets no Content-Security-Policy (no header or meta tag in `index.html`, `vite.config.ts` or the compose files as of `1402c0e`), so the browser's limits are CORS and mixed content. A renderer MUST NOT fetch remote resources directly at render time; the url plugin, for example, fetches through the `url-sidecar` service. A renderer that needs network access needs a sidecar endpoint, which is a host change outside this contract.

## 7b. Worked skeleton: a `canvas` doctype

Use `layout: 'canvas'` when your renderer is the editor. The reference implementation is `src/lib/document-types/plugins/excalidraw.ts` with `src/components/markdown/ExcalidrawSurface.tsx`. The skeleton below shows the four rules every canvas renderer MUST follow.

```tsx
// src/components/markdown/BoardSurface.tsx (renderer, loaded lazily by plugins/board.ts)
import { useEffect, useRef, useState } from 'react'
import type { RendererProps } from '@/lib/document-types/types'

export default function BoardSurface({ content, documentId, onContentChange }: RendererProps) {
  // Rule 1: keep local editing state.
  const [draft, setDraft] = useState(content)
  // Rule 2: remember the last text you emitted, and re-sync from `content`
  // only when it differs from that value (an external change: paste, file open).
  const lastEmitted = useRef(content)
  useEffect(() => {
    if (content === lastEmitted.current) return
    lastEmitted.current = content
    setDraft(content)
  }, [content])

  // Rule 3: emit the full replacement text. No debounce here: the host stores
  // every call, and persistence is debounced by the host. Debounce only if
  // serialising is expensive, and then flush on unmount.
  const emit = (next: string) => {
    setDraft(next)
    if (next === lastEmitted.current) return
    lastEmitted.current = next
    onContentChange?.(next)
  }

  return <textarea data-doc={documentId} value={draft} onChange={(e) => emit(e.target.value)} />
}
```

- Rule 4, `documentId` change: the same component instance can receive another document. Reset all local state by keying the lazy component in the wrapper: `createElement(LazyBoardSurface, { ...props, key: props.documentId })`.
- `canUseCanvas`: set it when some text cannot be opened in your canvas (excalidraw uses `canUseCanvas: isExcalidrawContentValid`). The host then shows the split shell with the source textarea so the user can repair the text. Your renderer SHOULD still render an error message instead of throwing if it receives invalid text.
- `mode` is `'editor'` for canvas plugins.

## 8. Conformance test template

Copy to `src/lib/document-types/plugins/<kind>-text.test.mjs`, replace the `TODO` values, and add the path to `test:preview` (§ 7.6 step 4).

```js
import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'

import { register, detect, getByFileName, stripExtension, _reset } from '../registry.ts'
import { isTODOText } from './TODO-text.ts' // host-free detector
import { DANGEROUS_EXTENSIONS } from '../../file-validation.ts' // imports nothing, loads under Node

const KIND = 'TODO'
const PRIORITY = 1 // TODO: your priority from § 5.3; MUST be > 0 (0 is the markdown fallback)
const EXTENSIONS = ['.todo'] // TODO: your fileExtensions
const DEFAULT = '' // TODO: paste your defaultContent here; leave '' if it is empty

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

test('positive: own defaultContent', () => {
  if (DEFAULT) assert.equal(isTODOText(DEFAULT), true)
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
  }
  for (const [name, text] of Object.entries(samples)) {
    assert.equal(isTODOText(text), false, name)
  }
})

test('detector is total: never throws', () => {
  for (const t of ['', ' ', '\n\n', '{', '"', 'x'.repeat(100000)]) {
    assert.doesNotThrow(() => isTODOText(t))
  }
})

test('registry: wins over markdown and owns its extensions', () => {
  register({ kind: 'markdown', label: 'md', priority: 0, detect: () => true, fileExtensions: ['.md'] })
  register({ kind: KIND, label: KIND, priority: PRIORITY, detect: isTODOText, fileExtensions: EXTENSIONS })
  if (DEFAULT) assert.equal(detect(DEFAULT), KIND)
  for (const ext of EXTENSIONS) {
    assert.equal(getByFileName(`File${ext.toUpperCase()}`)?.plugin.kind, KIND)
    assert.equal(stripExtension(`File${ext}`), 'File')
  }
})
```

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
