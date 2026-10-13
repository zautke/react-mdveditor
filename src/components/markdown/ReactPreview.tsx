/**
 * ReactPreview — Live React/JSX/TSX component preview.
 *
 * Two rendering modes, switchable via a toggle in the header:
 *
 * - **Shared** (default): `useRunner()` renders the component directly
 *   in the app's React tree.  The component inherits Tailwind classes,
 *   design tokens, and the app's CSS context.
 *
 * - **Isolated**: A sandboxed `<iframe>` loads React and npm imports from the module service and
 *   transpiles + renders the code in complete JS/CSS isolation.
 *
 * Contract: accepts `{ content: string, documentId?: string }` per
 * the `RendererProps` type.
 */

import { memo, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import { useRunner } from 'react-runner'
import type { Scope } from 'react-runner'
import type { RendererProps } from '@/lib/document-types/types'
import {
  analyzeAndNormalizeReactSource,
  type PreviewDiagnostic,
  type PreviewDiagnosticCode,
} from '@/lib/react-preview/compile'
import { buildScope, defaultScope } from '@/lib/react-preview/scope'
import {
  RUNTIME_PROVIDED_IMPORTS,
  extractImportSpecifiers,
} from '@/lib/react-preview/import-parser'
import { evaluateCjs, moduleUrl } from '@/lib/react-preview/modules'
import {
  PREVIEW_TAILWIND_ATTR,
  classCandidates,
  createTailwindBuilder,
  usesTailwind,
} from '@/lib/react-preview/tailwind'
import { INITIAL_HEIGHT_STATE, nextIframeHeight } from '@/lib/react-preview/iframe-height'
import {
  getMode as getSessionMode,
  setMode as setSessionMode,
  type PreviewMode,
} from '@/lib/react-preview/session-state'

// ── Constants ───────────────────────────────────────────────────────

const MIN_HEIGHT = 200

/**
 * What the isolated iframe loads for itself from the module service, in
 * evaluation order: each entry is bundled with the earlier ones left external,
 * so the iframe ends up with exactly one React. Sucrase transpiles the user's
 * code inside the iframe.
 */
const IFRAME_RUNTIME: ReadonlyArray<readonly [string, readonly string[]]> = [
  ['react', []],
  ['react-dom', ['react']],
  ['react-dom/client', ['react', 'react-dom']],
  ['react/jsx-runtime', ['react']],
  ['sucrase', []],
]

/** Tailwind's browser build: added to the iframe runtime when the code uses Tailwind. */
const IFRAME_TAILWIND: readonly [string, readonly string[]] = ['@tailwindcss/browser', []]

const BLOCKING_DIAGNOSTIC_CODES = new Set<PreviewDiagnosticCode>([
  'UNSUPPORTED_IMPORT',
  'NO_RENDERABLE_EXPORT',
  'AMBIGUOUS_NAMED_EXPORT',
])

const FALLBACK_ELIGIBLE_ERROR_PATTERNS = [
  /module not found/i,
  /cannot find module/i,
  /cannot use import statement outside a module/i,
  /unexpected token\s+(?:import|export)/i,
]

const fallbackAttemptedKeys = new Set<string>()

// ── Helpers ─────────────────────────────────────────────────────────

function getDocumentKey(documentId?: string): string {
  return documentId && documentId.trim().length > 0
    ? documentId
    : '__react-preview:ephemeral__'
}

function getContentHash(text: string): string {
  let hash = 0
  for (let i = 0; i < text.length; i++) {
    hash = (hash * 31 + text.charCodeAt(i)) | 0
  }
  return (hash >>> 0).toString(16)
}

function getFallbackAttemptKey(documentId: string | undefined, code: string): string {
  return `${getDocumentKey(documentId)}:${getContentHash(code)}`
}

function isFallbackEligibleError(error: string): boolean {
  return FALLBACK_ELIGIBLE_ERROR_PATTERNS.some((pattern) => pattern.test(error))
}

// ── Isolated-mode iframe document ───────────────────────────────────

/**
 * Builds a self-contained HTML document that:
 * 1. Loads React, ReactDOM and Sucrase from the module service (one React)
 * 2. Loads every bare import the user's code references, keyed by its exact
 *    specifier, with React left external so packages share the iframe's React
 * 3. Transpiles and renders the user's code
 * 4. Posts resize events to the parent for auto-height
 *
 * The iframe is sandboxed with an opaque origin, so module URLs are made
 * absolute here and the module service answers with open CORS.
 */
function buildIframeDoc(code: string, externalPackages: string[] = [], tailwind = false): string {
  // Escape the code for embedding inside a JS template literal
  const escapedCode = code
    .replace(/\\/g, '\\\\')
    .replace(/`/g, '\\`')
    .replace(/\$/g, '\\$')

  const absolute = (specifier: string, external: readonly string[]) =>
    new URL(moduleUrl(specifier, external), window.location.href).href
  const runtime = (tailwind ? [...IFRAME_RUNTIME, IFRAME_TAILWIND] : IFRAME_RUNTIME).map(([specifier, external]) => [
    specifier,
    absolute(specifier, external),
  ])
  const packages = externalPackages.map((specifier) => [
    specifier,
    absolute(specifier, RUNTIME_PROVIDED_IMPORTS),
  ])

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; padding: ${tailwind ? '0' : '1rem'}; font-family: system-ui, -apple-system, sans-serif; }
  </style>
</head>
<body>
  <div id="root"></div>
  <script type="module">
    const evaluateCjs = ${evaluateCjs.toString()};
    const showError = (err) => {
      document.getElementById('root').innerHTML =
        '<pre style="color:#ef4444;white-space:pre-wrap;font-size:0.85rem;">' +
        String((err && err.message) || err).replace(/</g, '&lt;') +
        '</pre>';
    };

    // Exact-specifier registry. A miss throws; it never falls back to a
    // package root, which would hand back the wrong module silently.
    const modules = {};
    const require = (id) => {
      if (Object.prototype.hasOwnProperty.call(modules, id)) return modules[id];
      throw new Error("Module not found: '" + id + "'");
    };
    const fetchSource = async ([specifier, url]) => {
      const response = await fetch(url);
      const body = await response.text();
      if (!response.ok) {
        throw new Error("Failed to load '" + specifier + "' from the module service: " + body);
      }
      return body;
    };

    try {
      const runtime = ${JSON.stringify(runtime)};
      const packages = ${JSON.stringify(packages)};
      const [runtimeSources, packageSources] = await Promise.all([
        Promise.all(runtime.map(fetchSource)),
        Promise.allSettled(packages.map(fetchSource)),
      ]);
      runtime.forEach(([specifier], i) => {
        modules[specifier] = evaluateCjs(runtimeSources[i], require);
      });

      // A package that fails is reported, not fatal — the rest still renders.
      const externalErrors = [];
      packages.forEach(([specifier], i) => {
        const source = packageSources[i];
        if (source.status === 'rejected') return externalErrors.push(source.reason.message);
        try {
          modules[specifier] = evaluateCjs(source.value, require);
        } catch (err) {
          externalErrors.push("Failed to evaluate '" + specifier + "': " + err.message);
        }
      });
      if (externalErrors.length > 0) {
        const warn = document.createElement('pre');
        warn.style.cssText = 'color:#b45309;background:#fffbeb;border:1px solid #fde68a;border-radius:6px;padding:0.75rem 1rem;white-space:pre-wrap;font-size:0.8rem;';
        warn.textContent = externalErrors.join('\\n');
        document.body.insertBefore(warn, document.getElementById('root'));
      }

      const React = modules['react'];
      const ReactDOMClient = modules['react-dom/client'];
      const { useState, useEffect, useRef, useMemo, useCallback, useContext,
              useReducer, useId, Fragment, createElement, createContext,
              forwardRef, memo, lazy, Suspense } = React;

      const userCode = \`${escapedCode}\`;
      const { code: transpiled } = modules['sucrase'].transform(userCode, {
        transforms: ['jsx', 'typescript', 'imports'],
        production: true,
      });

      const exports = {};
      const module = { exports };
      const fn = new Function(
        'React', 'exports', 'module', 'require',
        'useState', 'useEffect', 'useRef', 'useMemo', 'useCallback',
        'useContext', 'useReducer', 'useId',
        'Fragment', 'createElement', 'createContext',
        'forwardRef', 'memo', 'lazy', 'Suspense',
        transpiled
      );
      fn(
        React, exports, module, require,
        useState, useEffect, useRef, useMemo, useCallback,
        useContext, useReducer, useId,
        Fragment, createElement, createContext,
        forwardRef, memo, lazy, Suspense
      );

      const Component = module.exports.default || module.exports;
      // Render errors happen after this try block returns; surface them
      // instead of leaving a blank frame.
      const root = ReactDOMClient.createRoot(document.getElementById('root'), {
        onUncaughtError: showError,
      });

      if (React.isValidElement(Component)) {
        root.render(Component);
      } else if (typeof Component === 'function') {
        root.render(React.createElement(Component));
      } else if (typeof Component === 'string') {
        root.render(Component);
      } else {
        throw new Error('No renderable export found. Add export default for your component.');
      }
    } catch (err) {
      showError(err);
    }

    // Resize observer — posts height to parent
    const ro = new ResizeObserver(() => {
      window.parent.postMessage(
        { type: 'iframe-resize', height: document.body.scrollHeight },
        '*'
      );
    });
    ro.observe(document.body);
  </script>
</body>
</html>`
}

// ── Type guard for resize messages ──────────────────────────────────

interface IframeResizeMessage {
  type: 'iframe-resize'
  height: number
}

function isResizeMessage(data: unknown): data is IframeResizeMessage {
  if (typeof data !== 'object' || data === null) return false
  const msg = data as Record<string, unknown>
  return msg.type === 'iframe-resize' && typeof msg.height === 'number'
}

function hasBlockingDiagnostics(diagnostics: readonly PreviewDiagnostic[]): boolean {
  return diagnostics.some((diagnostic) => BLOCKING_DIAGNOSTIC_CODES.has(diagnostic.code))
}

// ── Shared-mode renderer ────────────────────────────────────────────

/**
 * Rendered while external packages are still being fetched. `useRunner` is a
 * hook and cannot be skipped, so we feed it a benign module rather than let it
 * evaluate the real code against a scope that does not yet have the imports —
 * which would surface a spurious "module not found" for a moment.
 */
const SCOPE_LOADING_PLACEHOLDER = 'export default function PreviewLoading() { return null }'

const buildPreviewCss = createTailwindBuilder(
  () => import('tailwindcss/theme.css?raw').then((m) => m.default),
  `[${PREVIEW_TAILWIND_ATTR}]`,
)

/**
 * Compiles the Tailwind utilities used inside `container` into one <style>,
 * rebuilt whenever its class names change. Theme variables are scoped to the
 * container (`[data-preview-tailwind]`), so app-wide tokens stay untouched.
 */
function usePreviewTailwind(container: RefObject<HTMLDivElement | null>, enabled: boolean) {
  useEffect(() => {
    const root = container.current
    if (!enabled || !root) return

    const style = document.createElement('style')
    style.setAttribute(PREVIEW_TAILWIND_ATTR, '')
    document.head.append(style)
    let builtKey = ''
    let latest = 0

    const rebuild = () => {
      const candidates = classCandidates(root).sort()
      const key = candidates.join(' ')
      if (key === builtKey) return
      builtKey = key
      const run = ++latest
      buildPreviewCss(candidates)
        .then((css) => {
          if (run === latest) style.textContent = css
        })
        .catch((err: unknown) => console.warn('[react-preview] Tailwind build failed', err))
    }

    rebuild()
    const observer = new MutationObserver(rebuild)
    observer.observe(root, { attributes: true, attributeFilter: ['class'], childList: true, subtree: true })
    return () => {
      latest = -1
      observer.disconnect()
      style.remove()
    }
  }, [container, enabled])
}

function SharedPreview({
  code,
  onErrorChange,
}: {
  code: string
  onErrorChange: (error: string | null) => void
}) {
  // Bare npm specifiers in the user's code, resolved by the module service below.
  const packages = useMemo(() => extractImportSpecifiers(code), [code])
  // Stable dependency — `packages` is a fresh array each render.
  const packagesKey = packages.join(' ')

  // The scope remembers which specifier set it was built for. Loading is
  // derived from that, so it is already true on the very first render — an
  // effect-set flag left one render running the real code against a scope
  // without its imports, and that spurious "Module not found" tripped the
  // auto-fallback to Isolated mode.
  const [loaded, setLoaded] = useState<{ key: string; scope: Scope; errors: string[] }>({
    key: '',
    scope: defaultScope,
    errors: [],
  })
  const isLoadingScope = packages.length > 0 && loaded.key !== packagesKey
  const scope = packages.length > 0 ? loaded.scope : defaultScope
  const scopeErrors = packages.length > 0 && !isLoadingScope ? loaded.errors : []

  useEffect(() => {
    if (packages.length === 0) return

    // Guards against an earlier, slower fetch overwriting a later one.
    let cancelled = false

    buildScope(packages)
      .then(({ scope: nextScope, errors }) => {
        if (!cancelled) setLoaded({ key: packagesKey, scope: nextScope, errors })
      })
      .catch((err: unknown) => {
        if (cancelled) return
        setLoaded({
          key: packagesKey,
          scope: defaultScope,
          errors: [err instanceof Error ? err.message : String(err)],
        })
      })

    return () => {
      cancelled = true
    }
    // `packages` is derived from `packagesKey`; depending on the key keeps this
    // from re-firing on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [packagesKey])

  const { element, error } = useRunner({
    code: isLoadingScope ? SCOPE_LOADING_PLACEHOLDER : code,
    scope,
  })

  const normalizedError = error ? String(error) : null
  const tailwind = useMemo(() => usesTailwind(code), [code])
  const containerRef = useRef<HTMLDivElement>(null)
  usePreviewTailwind(containerRef, tailwind)

  useEffect(() => {
    onErrorChange(normalizedError)
  }, [normalizedError, onErrorChange])

  useEffect(() => {
    return () => onErrorChange(null)
  }, [onErrorChange])

  return (
    <>
      {isLoadingScope && (
        <div
          role="status"
          style={{
            padding: '0.5rem 1rem',
            marginBottom: '0.5rem',
            backgroundColor: 'var(--muted)',
            border: '1px solid var(--border)',
            borderRadius: '6px',
            color: 'var(--muted-foreground)',
            fontSize: '0.8rem',
          }}
        >
          {`Loading ${packages.length} package${packages.length === 1 ? '' : 's'} from the module service: ${packages.join(', ')}`}
        </div>
      )}
      {scopeErrors.length > 0 && (
        <div
          style={{
            padding: '0.75rem 1rem',
            marginBottom: '0.5rem',
            backgroundColor: 'var(--ph-warning-soft)',
            border: '1px solid color-mix(in oklab, var(--ph-warning) 40%, transparent)',
            borderRadius: '6px',
            color: 'var(--ph-warning-soft-fg)',
            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            fontSize: '0.8rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {scopeErrors.join('\n')}
        </div>
      )}
      {normalizedError && (
        <div
          style={{
            padding: '0.75rem 1rem',
            marginBottom: '0.5rem',
            backgroundColor: 'var(--ph-danger-soft)',
            border: '1px solid color-mix(in oklab, var(--ph-danger) 40%, transparent)',
            borderRadius: '6px',
            color: 'var(--ph-danger-soft-fg)',
            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            fontSize: '0.875rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {normalizedError}
        </div>
      )}
      <div
        ref={containerRef}
        {...(tailwind ? { [PREVIEW_TAILWIND_ATTR]: '' } : {})}
        style={element ? { minHeight: `${MIN_HEIGHT}px` } : undefined}
      >
        {element}
      </div>
    </>
  )
}

// ── Isolated-mode renderer ──────────────────────────────────────────

function IsolatedPreview({ code }: { code: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState<number>(MIN_HEIGHT)

  // Same bare specifiers shared mode resolves; the iframe fetches them itself
  // since it has its own module registry.
  const externalPackages = useMemo(() => extractImportSpecifiers(code), [code])
  const srcDoc = useMemo(
    () => buildIframeDoc(code, externalPackages, usesTailwind(code)),
    [code, externalPackages],
  )

  // Resize-loop guard: see iframe-height.ts (vh content grows with the iframe).
  const heightState = useRef(INITIAL_HEIGHT_STATE)
  useEffect(() => {
    heightState.current = INITIAL_HEIGHT_STATE
  }, [srcDoc])

  const handleMessage = useCallback((event: MessageEvent<unknown>) => {
    // Only this preview's iframe: another one's deltas would scramble the guard.
    if (event.source !== iframeRef.current?.contentWindow) return
    if (isResizeMessage(event.data)) {
      heightState.current = nextIframeHeight(heightState.current, event.data.height)
      setHeight(Math.max(heightState.current.applied, MIN_HEIGHT))
    }
  }, [])

  useEffect(() => {
    window.addEventListener('message', handleMessage)
    return () => window.removeEventListener('message', handleMessage)
  }, [handleMessage])

  return (
    <iframe
      ref={iframeRef}
      srcDoc={srcDoc}
      sandbox="allow-scripts"
      title="React Preview (Isolated)"
      style={{
        width: '100%',
        height: `${height}px`,
        border: 'none',
        display: 'block',
        minHeight: `${MIN_HEIGHT}px`,
      }}
    />
  )
}

function DiagnosticsPanel({ diagnostics }: { diagnostics: readonly PreviewDiagnostic[] }) {
  return (
    <div
      style={{
        minHeight: `${MIN_HEIGHT}px`,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.5rem',
      }}
    >
      {diagnostics.map((diagnostic, index) => (
        <div
          key={`${diagnostic.code}-${index}`}
          style={{
            padding: '0.75rem 1rem',
            backgroundColor: 'var(--ph-danger-soft)',
            border: '1px solid color-mix(in oklab, var(--ph-danger) 40%, transparent)',
            borderRadius: '6px',
            color: 'var(--ph-danger-soft-fg)',
            fontFamily: 'ui-monospace, SFMono-Regular, monospace',
            fontSize: '0.875rem',
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          <strong>{diagnostic.code}</strong>
          <div>{diagnostic.message}</div>
          {diagnostic.details && <div>{diagnostic.details}</div>}
        </div>
      ))}
    </div>
  )
}

// ── Main component ──────────────────────────────────────────────────

function ReactPreview({ content, documentId }: RendererProps) {
  const [mode, setModeState] = useState<PreviewMode>(() => getSessionMode(documentId))

  const analysis = useMemo(
    () => analyzeAndNormalizeReactSource(content),
    [content],
  )

  const hasBlocking = useMemo(
    () => hasBlockingDiagnostics(analysis.diagnostics),
    [analysis.diagnostics],
  )

  const setPreviewMode = useCallback((nextMode: PreviewMode) => {
    setModeState(nextMode)
    setSessionMode(documentId, nextMode)
  }, [documentId])

  const handleSharedErrorChange = useCallback((error: string | null) => {
    if (!error) return
    if (mode !== 'shared') return
    if (hasBlocking) return
    if (!isFallbackEligibleError(error)) return

    const fallbackKey = getFallbackAttemptKey(documentId, analysis.normalizedCode)
    if (fallbackAttemptedKeys.has(fallbackKey)) return

    fallbackAttemptedKeys.add(fallbackKey)
    setPreviewMode('isolated')
  }, [
    analysis.normalizedCode,
    documentId,
    hasBlocking,
    mode,
    setPreviewMode,
  ])

  // Empty content placeholder
  if (!content.trim()) {
    return (
      <div
        style={{
          position: 'relative',
          minHeight: `${MIN_HEIGHT}px`,
          border: '1px solid var(--border)',
          borderRadius: '8px',
          backgroundColor: 'var(--muted)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <BadgeLabel />
        <p
          style={{
            color: 'var(--muted-foreground)',
            fontSize: '0.875rem',
            fontStyle: 'italic',
          }}
        >
          Enter React/JSX/TSX code to see a live preview
        </p>
      </div>
    )
  }

  return (
    <div
      style={{
        position: 'relative',
        minHeight: `${MIN_HEIGHT}px`,
        border: '1px solid var(--border)',
        borderRadius: '8px',
        overflow: 'hidden',
        backgroundColor: '#ffffff',
      }}
    >
      {/* Header bar with toggle + badge */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0.35rem 0.5rem',
          backgroundColor: 'var(--muted)',
          borderBottom: '1px solid var(--border)',
          fontSize: '0.75rem',
        }}
      >
        {/* Mode toggle */}
        <div
          role="radiogroup"
          aria-label="Preview rendering mode"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.25rem',
          }}
        >
          <ModeButton
            label="Shared"
            active={mode === 'shared'}
            onClick={() => setPreviewMode('shared')}
          />
          <ModeButton
            label="Isolated"
            active={mode === 'isolated'}
            onClick={() => setPreviewMode('isolated')}
          />
        </div>
        <BadgeLabel />
      </div>

      {/* Preview pane */}
      <div style={{ padding: mode === 'shared' || hasBlocking ? '1rem' : 0 }}>
        {hasBlocking
          ? <DiagnosticsPanel diagnostics={analysis.diagnostics} />
          : mode === 'shared'
            ? (
              <SharedPreview
                code={analysis.normalizedCode}
                onErrorChange={handleSharedErrorChange}
              />
            )
            : <IsolatedPreview code={analysis.normalizedCode} />
        }
      </div>
    </div>
  )
}

// ── Small UI atoms ──────────────────────────────────────────────────

function ModeButton({
  label,
  active,
  onClick,
}: {
  label: string
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      type="button"
      role="radio"
      aria-checked={active}
      style={{
        padding: '0.15rem 0.5rem',
        borderRadius: '4px',
        border: 'none',
        cursor: 'pointer',
        fontSize: '0.75rem',
        fontWeight: active ? 600 : 400,
        backgroundColor: active ? 'var(--primary)' : 'transparent',
        color: active ? 'var(--primary-foreground)' : 'var(--muted-foreground)',
        transition: 'all 0.15s ease',
      }}
    >
      {label}
    </button>
  )
}

function BadgeLabel() {
  return (
    <span
      style={{
        fontSize: '0.75rem',
        fontWeight: 600,
        textTransform: 'uppercase',
        letterSpacing: '0.05em',
        color: 'var(--muted-foreground)',
        backgroundColor: 'var(--secondary)',
        padding: '0.15rem 0.5rem',
        borderRadius: '4px',
        lineHeight: 1.4,
      }}
    >
      React Preview
    </span>
  )
}

// ── Export ───────────────────────────────────────────────────────────

ReactPreview.displayName = 'ReactPreview'

const MemoizedReactPreview = memo(ReactPreview)
MemoizedReactPreview.displayName = 'ReactPreview'

export default MemoizedReactPreview
