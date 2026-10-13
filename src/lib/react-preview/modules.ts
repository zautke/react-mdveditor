/**
 * React Preview — Module Service Client
 *
 * npm packages imported by preview code are resolved by the module sidecar
 * (Node module resolution against a local install, `npm install` on a miss)
 * and served as CommonJS bundles with React left as `require('react')`.
 *
 * Evaluating a bundle against the caller's `require` means every package uses
 * the caller's one React: the app's own copy in Shared mode, the iframe's copy
 * in Isolated mode.
 */

/** Same-origin path, proxied to the module sidecar by Vite (dev) and nginx (prod). */
export const MODULES_BASE: string = import.meta.env?.VITE_MDE_MODULES_PATH ?? '/api/modules'

export type RequireFn = (id: string) => unknown

/** URL of the CommonJS bundle for `specifier`, with `external` left as `require()` calls. */
export function moduleUrl(specifier: string, external: readonly string[] = []): string {
  const url = `${MODULES_BASE}/${specifier}`
  return external.length > 0 ? `${url}?external=${external.join(',')}` : url
}

/**
 * Runs a CommonJS bundle and returns its `module.exports`.
 *
 * Must stay self-contained: the isolated iframe receives this function's
 * source via `toString()`, so it cannot reference anything in module scope.
 */
export function evaluateCjs(code: string, require: RequireFn): unknown {
  const module: { exports: unknown } = { exports: {} }
  new Function('module', 'exports', 'require', code)(module, module.exports, require)
  return module.exports
}

/** Fetches bundle source, turning HTTP failures into the sidecar's message. */
export async function fetchModuleSource(
  specifier: string,
  external: readonly string[],
): Promise<string> {
  const response = await fetch(moduleUrl(specifier, external))
  const body = await response.text()
  if (!response.ok) {
    throw new Error(`Failed to load '${specifier}' from the module service: ${body}`)
  }
  return body
}

/** Evaluated modules keyed by specifier — repeated renders reuse them. */
const moduleCache = new Map<string, unknown>()

/** Specifiers currently being fetched — concurrent requests share one. */
const inflightRequests = new Map<string, Promise<unknown>>()

/**
 * Loads a package for Shared mode: fetch, evaluate against `require`
 * (which supplies the app's React), cache.
 */
export async function loadModule(
  specifier: string,
  external: readonly string[],
  require: RequireFn,
): Promise<unknown> {
  if (moduleCache.has(specifier)) return moduleCache.get(specifier)

  const inflight = inflightRequests.get(specifier)
  if (inflight) return inflight

  const request = fetchModuleSource(specifier, external).then((code) =>
    evaluateCjs(code, require),
  )
  inflightRequests.set(specifier, request)
  try {
    const mod = await request
    moduleCache.set(specifier, mod)
    return mod
  } finally {
    inflightRequests.delete(specifier)
  }
}
