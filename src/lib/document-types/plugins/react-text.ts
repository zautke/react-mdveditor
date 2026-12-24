import { isHtmlText } from './html-text.ts' // explicit .ts: this file is also loaded by plain Node tests

/** True when source looks like a React component, ignoring Markdown code examples and HTML documents. */
export function isReactText(text: string): boolean {
  if (isHtmlText(text)) return false
  let fenceMarker = ''
  let fenceLength = 0
  const source = text.split(/\r?\n/).filter((line) => {
    if (fenceMarker) {
      const close = line.match(/^ {0,3}(`+|~+)[ \t]*$/)
      if (close && close[1][0] === fenceMarker && close[1].length >= fenceLength) fenceMarker = ''
      return false
    }
    const open = line.match(/^ {0,3}(`{3,}|~{3,})/)
    if (!open) return true
    fenceMarker = open[1][0]
    fenceLength = open[1].length
    return false
  }).join('\n').replace(/`[^`\n]*`/g, '') // also drop inline code spans
  if (!source.trim()) return false

  const reactImportPattern = /^import\s+.*from\s+['"]react['"]/m
  const anyImportPattern = /^import\s+/m
  const exportDefaultPattern = /export\s+default\s+(function|const|class|\(?.*?\)?\s*=>)/
  const pascalCaseJsxPattern = /<[A-Z][a-zA-Z0-9]+[\s/>]/
  const hookPattern = /(useState|useEffect|useRef|useMemo|useCallback|useContext|useReducer|useId)\s*\(/
  const jsxReturnPattern = /return\s*\(?\s*<[a-zA-Z]/

  if (reactImportPattern.test(source)) return true
  if (anyImportPattern.test(source) && jsxReturnPattern.test(source)) return true

  let mediumCount = 0
  if (exportDefaultPattern.test(source)) mediumCount++
  if (pascalCaseJsxPattern.test(source)) mediumCount++
  if (hookPattern.test(source)) mediumCount++
  if (anyImportPattern.test(source)) mediumCount++
  return mediumCount >= 2
}
