/**
 * React Component Plugin — Document Type Definition
 *
 * Priority 8 — above JSON (7), below Excalidraw (9).
 * Detects React/JSX/TSX code by checking for import statements,
 * React hooks, export defaults, and PascalCase JSX components.
 *
 * Detection rule: ≥1 strong signal OR ≥2 medium signals.
 */

import { Atom } from 'lucide-react'
import ReactPreview from '@/components/markdown/ReactPreview'
import type { DocumentTypePlugin } from '../types'
import { isReactText } from './react-text'

// ── Default content ─────────────────────────────────────────────────

const defaultReactContent = `import { useState } from 'react'

export default function App() {
  const [count, setCount] = useState(0)

  return (
    <div style={{ fontFamily: 'system-ui, sans-serif', padding: '2rem' }}>
      <h1>Hello React</h1>
      <p>You clicked {count} times</p>
      <button
        onClick={() => setCount(c => c + 1)}
        style={{
          padding: '0.5rem 1rem',
          fontSize: '1rem',
          borderRadius: '6px',
          border: '1px solid #3b82f6',
          backgroundColor: '#3b82f6',
          color: '#fff',
          cursor: 'pointer',
        }}
      >
        Click me
      </button>
    </div>
  )
}
`

// ── Plugin definition ───────────────────────────────────────────────

export const reactComponentPlugin: DocumentTypePlugin = {
  kind: 'react',
  label: 'React Component',
  chipCode: 'TSX',
  group: 'Data & web',
  icon: Atom,
  detect: isReactText,
  priority: 8,
  renderer: ReactPreview,
  layout: 'split',
  fileExtensions: ['.jsx', '.tsx'],
  exportMimeType: 'text/javascript',
  exportExtension: '.tsx',
  defaultContent: defaultReactContent,
  defaultTitle: (n: number) => `Component-${n}`,
  tabColor: 'oklch(0.65 0.15 220)',
}
