/**
 * HTML detector, split from html.ts so it loads under plain Node (html.ts imports
 * @/ modules and ?raw).  Same pattern as react-text.ts.
 */

// ── Detection heuristic ─────────────────────────────────────────────

/**
 * Block-level HTML elements that unambiguously signal a full HTML document
 * (as opposed to inline HTML embedded in markdown).
 */
const blockElementPattern =
  /^<(head|body|div|section|article|main|nav|header|footer|table|form|ul|ol|dl|p|h[1-6])\b/i

/**
 * Returns `true` when `text` looks like raw HTML source.
 *
 * Three checks on the trimmed, lowercased text:
 * 1. Starts with `<!doctype html` — canonical full-document signal
 * 2. Starts with `<html` — root element
 * 3. Starts with a block-level HTML element — structural HTML without doctype
 *
 * These are intentionally strict: markdown that happens to contain inline
 * HTML (e.g. `# Title\n<div>…</div>`) will NOT match because the text
 * doesn't *start* with an HTML tag.
 */
export function isHtmlText(text: string): boolean {
  const trimmed = text.trimStart()
  if (!trimmed) return false

  const lower = trimmed.toLowerCase()
  return (
    lower.startsWith('<!doctype html') ||
    lower.startsWith('<html') ||
    blockElementPattern.test(trimmed)
  )
}
