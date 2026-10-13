/**
 * React Preview — Scope Configuration
 *
 * Centralised definition of everything available to user code
 * executed by react-runner.  Two sections:
 *
 * 1. **Direct globals** — available as bare identifiers (e.g. `useState`).
 * 2. **Import map** — enables `import { useState } from 'react'` syntax.
 *
 * Runtime-provided modules are listed once, in `RUNTIME_PROVIDED_IMPORTS`;
 * everything else is fetched from the module service on demand.
 */

import * as React from 'react'
import * as ReactJsxRuntime from 'react/jsx-runtime'
import * as ReactDOM from 'react-dom'
import * as ReactDOMClient from 'react-dom/client'
import type { Scope } from 'react-runner'
import { RUNTIME_PROVIDED_IMPORTS } from './import-parser'
import { loadModule } from './modules'

// ── Direct globals ──────────────────────────────────────────────────
// These are available as bare identifiers inside user code,
// e.g. `const [x, setX] = useState(0)` without an import.

const reactGlobals: Record<string, unknown> = {
  React,
  useState: React.useState,
  useEffect: React.useEffect,
  useRef: React.useRef,
  useMemo: React.useMemo,
  useCallback: React.useCallback,
  useContext: React.useContext,
  useReducer: React.useReducer,
  useId: React.useId,
  Fragment: React.Fragment,
  createElement: React.createElement,
  createContext: React.createContext,
  forwardRef: React.forwardRef,
  memo: React.memo,
  lazy: React.lazy,
  Suspense: React.Suspense,
}

// ── Import map ──────────────────────────────────────────────────────
// Enables `import X from 'pkg'` / `import { X } from 'pkg'`.
// react-runner resolves import specifiers against this map by exact key.
// Typed by the shared list, so the two cannot drift apart.

const importMap: Record<(typeof RUNTIME_PROVIDED_IMPORTS)[number], unknown> = {
  react: React,
  'react/jsx-runtime': ReactJsxRuntime,
  'react-dom': ReactDOM,
  'react-dom/client': ReactDOMClient,
}

// ── Assembled scope ─────────────────────────────────────────────────

export const defaultScope: Scope = {
  ...reactGlobals,
  import: importMap,
}

// ── Dynamic scope builder ───────────────────────────────────────────
// Extends the default scope with packages fetched from the module service,
// so user code can `import { X } from 'some-npm-package/any/subpath'`.

/**
 * `require` handed to fetched bundles: their React peers resolve to the
 * app's own instances, so hooks inside packages share the app's dispatcher.
 */
function hostRequire(id: string): unknown {
  if (Object.prototype.hasOwnProperty.call(importMap, id)) {
    return importMap[id as keyof typeof importMap]
  }
  throw new Error(`Module not found: '${id}'`)
}

export interface BuiltScope {
  scope: Scope
  /** Human-readable messages for packages that failed to load. */
  errors: string[]
}

/**
 * Builds a scope whose import map also contains the requested specifiers,
 * each keyed exactly as written in the user's code.
 *
 * A package that fails to load does not fail the whole scope — it is
 * reported in `errors` and simply stays absent from the import map, so the
 * rest of the preview still renders.
 */
export async function buildScope(specifiers: string[]): Promise<BuiltScope> {
  if (specifiers.length === 0) return { scope: defaultScope, errors: [] }

  const externalImports: Record<string, unknown> = {}
  const errors: string[] = []

  const results = await Promise.allSettled(
    specifiers.map(async (specifier) => ({
      specifier,
      mod: await loadModule(specifier, RUNTIME_PROVIDED_IMPORTS, hostRequire),
    })),
  )

  for (const result of results) {
    if (result.status === 'fulfilled') {
      externalImports[result.value.specifier] = result.value.mod
    } else {
      errors.push(
        result.reason instanceof Error
          ? result.reason.message
          : String(result.reason),
      )
    }
  }

  return {
    scope: { ...reactGlobals, import: { ...importMap, ...externalImports } },
    errors,
  }
}
