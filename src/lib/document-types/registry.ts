/**
 * Document Type Registry — Singleton Module
 *
 * ES-module-level singleton: evaluated once by Vite and cached.
 * No class instantiation required — import and call.
 */

import type { DocumentTypePlugin } from './types'

/** Kind used when nothing detects and for unknown stored kinds. */
export const FALLBACK_KIND = 'markdown'

// ── Internal state ──────────────────────────────────────────────────

const plugins = new Map<string, DocumentTypePlugin>()
let sortedPlugins: readonly DocumentTypePlugin[] = []

/** Re-sort the cached array after any mutation. */
function rebuildSorted(): void {
  // Array.prototype.sort is stable (ES2019) and Map iterates in insertion
  // order, so equal priorities keep registration order: earlier wins.
  sortedPlugins = Array.from(plugins.values()).sort(
    (a, b) => b.priority - a.priority,
  )
}

// ── Public API ──────────────────────────────────────────────────────

/**
 * Register a document-type plugin.  Never throws.
 *
 * Warns (console) on: same-kind overwrite, a priority already used by another
 * plugin, and a file extension already claimed by another plugin.
 */
export function register(plugin: DocumentTypePlugin): void {
  if (plugins.has(plugin.kind)) {
    console.warn(
      `[DocumentTypeRegistry] Plugin "${plugin.kind}" is already registered — overwriting.`,
    )
  }
  const others = Array.from(plugins.values()).filter((p) => p.kind !== plugin.kind)
  const sameRank = others.find((p) => p.priority === plugin.priority)
  if (sameRank) {
    console.warn(
      `[DocumentTypeRegistry] Priority ${plugin.priority} already used by "${sameRank.kind}"`,
    )
  }
  for (const ext of plugin.fileExtensions) {
    const owner = others.find((p) =>
      p.fileExtensions.some((e) => e.toLowerCase() === ext.toLowerCase()),
    )
    if (owner) {
      console.warn(
        `[DocumentTypeRegistry] Extension "${ext}" already owned by "${owner.kind}"`,
      )
    }
  }
  plugins.set(plugin.kind, plugin)
  rebuildSorted()
}

/**
 * Detect the document type of the given text.
 *
 * Iterates registered plugins by priority (highest first).
 * The first plugin whose `detect()` returns `true` wins.
 * Falls back to `FALLBACK_KIND` when nothing matches.
 */
export function detect(text: string): string {
  for (const plugin of sortedPlugins) {
    if (plugin.detect(text)) {
      return plugin.kind
    }
  }
  return FALLBACK_KIND
}

/**
 * Get a plugin by its `kind` string.
 *
 * Unknown kinds (e.g. stale localStorage values) gracefully fall back
 * to the `FALLBACK_KIND` plugin.  Throws only if no fallback is available
 * (should never happen once the barrel import has executed).
 */
export function get(kind: string): DocumentTypePlugin {
  const plugin = plugins.get(kind)
  if (plugin) return plugin

  const fallback = plugins.get(FALLBACK_KIND)
  if (fallback) return fallback

  throw new Error(
    `[DocumentTypeRegistry] Plugin "${kind}" not found and no markdown fallback is available.`,
  )
}

/** All registered plugins, sorted by priority (highest first). */
export function all(): readonly DocumentTypePlugin[] {
  return sortedPlugins
}

/** Flat array of every file extension from every registered plugin. */
export function allExtensions(): string[] {
  return sortedPlugins.flatMap((p) => [...p.fileExtensions])
}

/**
 * Find the plugin that handles a given file extension.
 * Returns `undefined` if no plugin claims the extension.
 */
export function getByExtension(
  ext: string,
): DocumentTypePlugin | undefined {
  const normalised = ext.startsWith('.')
    ? ext.toLowerCase()
    : `.${ext.toLowerCase()}`
  return sortedPlugins.find((p) =>
    p.fileExtensions.some((e) => e.toLowerCase() === normalised),
  )
}

/**
 * Find the plugin whose extension is the longest case-insensitive suffix of
 * `name` (so 'a.url.html' resolves to '.url.html', not '.html').  The name
 * must be longer than the extension: a bare '.md' has no title and no match.
 */
export function getByFileName(
  name: string,
): { plugin: DocumentTypePlugin; ext: string } | undefined {
  const lower = name.toLowerCase()
  let best: { plugin: DocumentTypePlugin; ext: string } | undefined
  for (const plugin of sortedPlugins) {
    for (const ext of plugin.fileExtensions) {
      if (
        name.length > ext.length &&
        lower.endsWith(ext.toLowerCase()) &&
        (!best || ext.length > best.ext.length)
      ) {
        best = { plugin, ext }
      }
    }
  }
  return best
}

/** Strip the registered extension (longest match) from a filename to produce a title. */
export function stripExtension(filename: string): string {
  const hit = getByFileName(filename)
  return hit ? filename.slice(0, -hit.ext.length) : filename
}

/**
 * Claim text for auto-fetching.  Asks each plugin with an `ingest` in
 * priority order and returns the first non-null claim as `{ plugin, run }`.
 * Only claims; never calls the returned thunk `run`.
 */
export function findIngestor(
  text: string,
): { plugin: DocumentTypePlugin; run: () => Promise<{ content: string; title: string }> } | undefined {
  for (const plugin of sortedPlugins) {
    const run = plugin.ingest?.(text)
    if (run) return { plugin, run }
  }
  return undefined
}

/**
 * Reset all state — **testing only**.
 * @internal
 */
export function _reset(): void {
  plugins.clear()
  sortedPlugins = []
}

// ── Convenience re-export ───────────────────────────────────────────

export const documentTypeRegistry = {
  register,
  detect,
  get,
  all,
  allExtensions,
  getByExtension,
  getByFileName,
  stripExtension,
  findIngestor,
  _reset,
} as const
