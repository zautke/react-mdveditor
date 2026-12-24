/**
 * Document Type Plugin System — Type Definitions (contract v2)
 *
 * Every document type (markdown, mermaid, html, etc.) is described by a
 * DocumentTypePlugin object.  The registry iterates these by priority
 * to detect content type and dispatch rendering.
 *
 * The key words MUST, MUST NOT, SHOULD and MAY in the JSDoc below are to be
 * interpreted as described in RFC 2119.
 */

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
