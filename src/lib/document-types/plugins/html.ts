/**
 * HTML Plugin — Document Type Definition
 *
 * Priority 5 — between mermaid (10) and markdown (0).
 * Detects raw HTML documents by checking for doctype declarations,
 * `<html>` tags, or structural block-level HTML elements at the
 * start of the text.
 */

import { Code } from 'lucide-react'
import HtmlPreview from '@/components/markdown/HtmlPreview'
import type { DocumentTypePlugin } from '../types'
import { isHtmlText } from './html-text'
import defaultHtmlContent from '../../../../_html_scaffold.html?raw'

// ── Plugin definition ───────────────────────────────────────────────

export const htmlPlugin: DocumentTypePlugin = {
  kind: 'html',
  label: 'HTML',
  chipCode: 'HTML',
  group: 'Data & web',
  icon: Code,
  detect: isHtmlText,
  priority: 5,
  renderer: HtmlPreview,
  layout: 'split',
  fileExtensions: ['.html', '.htm'],
  exportMimeType: 'text/html',
  exportExtension: '.html',
  defaultContent: defaultHtmlContent,
  defaultTitle: (n: number) => `Page-${n}`,
  tabColor: 'oklch(0.62 0.16 45)',
}
