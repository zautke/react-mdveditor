/** Markdown text helpers, host-free so plain Node tests can import them. */

/**
 * Detect LaTeX delimiters and convert to markdown-compatible math.
 * Pure function — no side effects.
 */
export function convertLatexDelimiters(text: string): string {
  const hasInline = /\\\(.+?\\\)/.test(text)
  const hasBlock = /\\\[.+?\\\]/s.test(text)
  if (!hasInline && !hasBlock) return text

  let converted = text
  converted = converted.replace(/\\\((.+?)\\\)/g, (_, eq: string) => '$' + eq.trim() + '$')
  converted = converted.replace(/\\\[(.+?)\\\]/gs, (_, eq: string) => '\n$$\n' + eq.trim() + '\n$$\n')
  return converted
}
