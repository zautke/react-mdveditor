/**
 * React Preview — Import Specifier Parser
 *
 * Extracts bare (npm) import specifiers from user JSX/TSX code using regex.
 * Excludes relative paths, data URIs, and the modules the preview runtime
 * injects itself (React and ReactDOM).
 */

/**
 * Modules the preview runtime provides — never fetched from the module service.
 *
 * The single source of truth: the parser skips these, the compiler allows
 * them, and the scope's import map (and the isolated iframe's `require`)
 * supplies exactly these. Fetched packages are bundled with these left
 * external so every package shares the host's one React instance.
 */
export const RUNTIME_PROVIDED_IMPORTS = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'react-dom/client',
] as const

const RUNTIME_PROVIDED_SET = new Set<string>(RUNTIME_PROVIDED_IMPORTS)

/**
 * Matches ES module import/export-from statements and extracts the specifier.
 *
 * Handles:
 *  - import X from 'pkg'
 *  - import { X } from 'pkg'
 *  - import * as X from 'pkg'
 *  - import 'pkg'              (side-effect)
 *  - export { X } from 'pkg'   (re-export)
 *  - export * from 'pkg'
 *
 * Does NOT match dynamic `import('pkg')` — those would need async
 * resolution at a different level.
 *
 * The clause group is a *lazy* optional (`??`), not a greedy one. Greedy is
 * wrong here: `[\s\S]*?` may cross newlines to reach a `from`, so on
 * `import 'side-effect'` the engine would prefer the clause branch, run past
 * the statement, and capture the *next* statement's specifier instead —
 * silently dropping the side-effect import. Trying the no-clause branch first
 * matches `import 'pkg'` immediately, and still falls back to the clause
 * branch for `import X from 'pkg'`, including multi-line clauses.
 */
const IMPORT_RE =
  /(?:^|\n)\s*(?:import|export)\s+(?:[\s\S]*?\s+from\s+)??['"]([^'"]+)['"]/g

/**
 * Returns true for specifiers that should be fetched from the module service.
 * Excludes relative paths (./foo, ../bar), absolute paths (/foo),
 * data URIs, URLs, and runtime-provided modules.
 *
 * Exported so `compile.ts` can distinguish "bare npm package, resolvable
 * by the module service" from "relative/absolute path, genuinely unresolvable
 * in a single-file preview" rather than duplicating the rule.
 */
export function isBareSpecifier(specifier: string): boolean {
  if (specifier.startsWith('.') || specifier.startsWith('/')) return false
  if (specifier.startsWith('data:') || specifier.startsWith('http')) return false
  return !RUNTIME_PROVIDED_SET.has(specifier)
}

/**
 * Extracts deduplicated bare specifiers from user code, verbatim.
 *
 * Subpaths are kept as written: `pkg/dist/esm/styles/prism` is a different
 * module from `pkg`, and react-runner resolves imports by the full string.
 */
export function extractImportSpecifiers(code: string): string[] {
  const seen = new Set<string>()
  let match: RegExpExecArray | null

  // Reset regex state (global flag)
  IMPORT_RE.lastIndex = 0

  while ((match = IMPORT_RE.exec(code)) !== null) {
    if (isBareSpecifier(match[1])) seen.add(match[1])
  }

  return [...seen]
}
