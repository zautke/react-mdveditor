/**
 * Document Type Registry — Barrel Export
 *
 * Import this module to get the fully-initialised registry with all
 * built-in plugins registered.  This is the *only* import site the
 * rest of the application should use.
 */

// Re-export public API
export { documentTypeRegistry, FALLBACK_KIND } from './registry'
export { DOCUMENT_GROUPS } from './types'
export type { DocumentGroup, DocumentTypePlugin, RendererProps } from './types'

// ── Plugin registration ─────────────────────────────────────────────
// Plugins are imported and registered here so the registry is ready
// the moment any consumer imports from this barrel.

import { register } from './registry'
import { markdownPlugin } from './plugins/markdown'
import { mermaidPlugin } from './plugins/mermaid'
import { htmlPlugin } from './plugins/html'
import { reactComponentPlugin } from './plugins/react-component'
import { jsonPlugin } from './plugins/json'
import { excalidrawPlugin } from './plugins/excalidraw'
import { graphvizPlugin } from './plugins/graphviz'
import { urlPlugin } from './plugins/url'

register(markdownPlugin)
register(mermaidPlugin)
register(htmlPlugin)
register(reactComponentPlugin)
register(jsonPlugin)
register(excalidrawPlugin)
register(graphvizPlugin)
register(urlPlugin)
