/**
 * Mermaid Plugin — Document Type Definition
 *
 * Priority 10 (highest built-in) — checked before markdown.
 * Detects raw mermaid diagram syntax pasted or dropped into the editor.
 */

import { lazy, Suspense, createElement } from 'react'
import { GitBranch } from 'lucide-react'
import type { DocumentTypePlugin, RendererProps } from '../types'

// Lazy-load MermaidDiagram — the mermaid library (~2.3 MB) is only fetched
// when a user actually opens or creates a mermaid document type.
const LazyMermaidDiagram = lazy(() => import('@/components/markdown/MermaidDiagram'))

// ── Detection heuristic ─────────────────────────────────────────────

/** First-line keywords that unambiguously start a mermaid diagram. */
const mermaidStarters = [
  'flowchart',
  'graph',
  'sequencediagram',
  'classdiagram',
  'statediagram',
  'statediagram-v2',
  'erdiagram',
  'gantt',
  'pie',
  'journey',
  'gitgraph',
  'mindmap',
  'timeline',
  'quadrantchart',
  'sankey-beta',
  'xychart-beta',
  'block-beta',
  'packet-beta',
  'kanban',
  'architecture-beta',
  'c4context',
  'c4container',
  'c4component',
  'c4deployment',
  'c4dynamic',
  'requirementdiagram',
  'zenuml',
] as const

/**
 * Returns `true` when `text` looks like raw mermaid diagram source.
 *
 * Checks that the first non-empty line is a known mermaid keyword, optionally
 * followed by ':', a direction (TD, LR, ...), 'title ...' or a type modifier,
 * and that at least one more non-empty line follows.  Leading `%%` comment/directive
 * lines are skipped before that check.  Skips a leading YAML
 * frontmatter block (--- ... ---) so that diagrams with per-diagram config are
 * detected correctly.  Fast, pure, and deterministic.
 */
export function isMermaidText(text: string): boolean {
  let content = text.trimStart()
  if (!content) return false

  // Skip YAML frontmatter (mirrors Mermaid's own frontMatterRegex)
  if (content.startsWith('---')) {
    const fm = content.match(/^-{3}[^\S\r\n]*[\r\n][\s\S]*?[\r\n]-{3}[^\S\r\n]*[\r\n]+/)
    if (fm) content = content.slice(fm[0].length).trimStart()
  }

  // A lone header is not a diagram yet, and prose such as "Timeline of the
  // project" must not match: demand a body line and a clean header tail.
  // Leading `%%` lines are Mermaid comments and `%%{init: ...}%%` directives. They may
  // precede the header, but they are not it: what follows must still be a diagram.
  const lines = content.split(/\r?\n/).filter((line) => line.trim())
  while (lines.length > 0 && lines[0].trimStart().startsWith('%%')) lines.shift()
  if (lines.length < 2) return false
  const header = lines[0].trim().toLowerCase().match(/^([a-z0-9-]+)(.*)$/)
  if (!header || !mermaidStarters.some((starter) => starter === header[1])) return false
  const tail = header[2]
  return (
    tail === '' ||
    tail.startsWith(':') ||
    /^\s+(?:t[bd]|bt|rl|lr|title|showdata|horizontal|vertical)(?![a-z0-9])/.test(tail)
  )
}

// ── Renderer wrapper ────────────────────────────────────────────────
// MermaidDiagram accepts `{ chart: string }`.
// The registry contract requires `{ content: string }`.

function MermaidRendererWrapper({ content }: RendererProps) {
  return createElement(
    Suspense,
    { fallback: createElement('div', {
        style: { padding: '1rem', color: '#888', fontStyle: 'italic' }
      }, 'Loading diagram…')
    },
    createElement(LazyMermaidDiagram, { chart: content })
  )
}
MermaidRendererWrapper.displayName = 'MermaidRendererWrapper'

export default MermaidRendererWrapper

// ── Plugin definition ───────────────────────────────────────────────

const defaultMermaidContent = `flowchart TD
    A[Start] --> B{Decision}
    B -->|Yes| C[Action 1]
    B -->|No| D[Action 2]
    C --> E[End]
    D --> E
`

export const mermaidPlugin: DocumentTypePlugin = {
  kind: 'mermaid',
  label: 'Mermaid Diagram',
  chipCode: 'MMD',
  group: 'Diagrams',
  icon: GitBranch,
  detect: isMermaidText,
  priority: 10,
  renderer: MermaidRendererWrapper,
  layout: 'split',
  fileExtensions: ['.mmd', '.mermaid'],
  exportMimeType: 'text/plain',
  exportExtension: '.mmd',
  defaultContent: defaultMermaidContent,
  defaultTitle: (n: number) => `Diagram-${n}`,
  tabColor: 'oklch(0.62 0.15 155)',
}
