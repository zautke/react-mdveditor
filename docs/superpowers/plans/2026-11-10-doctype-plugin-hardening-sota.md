# SOTA research: plugin registry contracts (as of 2026-11-10)

Read-only research; no code or git touched. GitHub code search was the weakest source: one query errored ("too many shards failed") and the broad `priority`+`fileExtensions` query returned only noise. No TypeScript registry combining `priority`, `fileExtensions` and duplicate warnings was found. Unverified items are marked.

## 1. Registry design: validation, priority, fallback

| System | Overlap / duplicate policy | Priority and tie-break | Source (fetched 2026-11-10) |
|---|---|---|---|
| VS Code `customEditors` | Overlap allowed. "If there are multiple custom editors for a given file, the user will have to select which custom editor they want to use." | `priority` is `"default"` (use for every file matching `selector`) or `"option"` (not used automatically; user may switch or set as default). Two tiers only. | https://code.visualstudio.com/api/extension-guides/custom-editors ; https://code.visualstudio.com/api/references/contribution-points |
| Obsidian `registerExtensions(extensions, viewType)` | Throws "Attempting to register an existing file extension": one owner per extension. | No priority. | API docs page shows only the signature (https://docs.obsidian.md/Reference/TypeScript+API/Plugin/registerExtensions). Throw behaviour is from a search summary of https://github.com/viell-dev/slop-html-page-viewer/pull/49 and https://github.com/azyarashi/obsidian-typst-mate/issues/124. Secondary and undocumented: medium confidence. |
| CodeMirror `LanguageDescription.matchFilename` | No validation at registration. | First match in array order. `filename` regex tried first, then `extensions`; list order is the tie-break. | https://raw.githubusercontent.com/codemirror/language/main/src/language.ts (summarised by fetch tool); Context7 `/git_code_haverbeke_berlin/codemirror_language` agrees |
| Theia `prioritizeAll` | Handlers with `priority <= 0` or `NaN` are dropped. Sort is highest first. | Ties rely on the engine's stable sort; the code does not state it. | https://raw.githubusercontent.com/eclipse-theia/theia/master/packages/core/src/common/prioritizeable.ts |
| Vite `enforce` | n/a | Fixed tiers: alias, `pre`, core, normal, build, `post`, post-build. No tie-break rule documented. | https://vite.dev/guide/api-plugin.html#plugin-ordering |
| unified `.use` | Same plugin used twice is not re-added; options merge (later key wins). | Order of `.use` calls. | https://github.com/unifiedjs/unified |

Conventions worth copying:
- Explicit tie-break: sort by priority descending, then registration order. State it and test it. Theia and Vite leave ties implicit; CodeMirror ties on array order.
- Overlap policy is a design choice. VS Code defers to a user prompt, Obsidian throws, CodeMirror is silent first-wins. mdeditor has no chooser UI, so throw or warn at register. Throw is stricter; this is my inference, not a published standard.
- Fallback designation: none of these libraries has a "fallback plugin" concept. VS Code's `"option"` tier (never auto-selected) is the closest. A configurable fallback kind is local design with no prior art found.
- Priority validation: Theia drops non-positive or `NaN` priorities. Validating priority as a finite number at register is cheap and consistent.

## 2. Longest-suffix extension matching

- CodeMirror does NOT do longest-suffix. After the `filename` regex, it takes only the text after the last dot (`/\.([^.]+)$/`) and does an exact `indexOf` against `extensions`. A multi-dot entry like `"d.ts"` can never match via `extensions`; multi-dot types must use the `filename` regex.
- mime-types `lookup` also uses the last extension only: it prefixes `'x.'` to the path, calls `extname`, lowercases. Extension collisions are resolved by `mimeScore`; on a tie the later type wins. Source: https://raw.githubusercontent.com/jshttp/mime-types/master/index.js . mime-db internals not verified beyond this.
- VS Code `filenamePatterns` are glob patterns, so `*.url.html` is expressible (contribution points page above). The docs do not say how a glob match ranks against an `extensions` match. Not verified.

Implications:
- Longest-match over multi-dot `fileExtensions` is local design; no surveyed library does it. It is consistent with CodeMirror's "specific pattern first, plain last-extension fallback" order. A reasonable minimal fix.
- Use ONE matcher for both `getByExtension` and `stripExtension`; divergence could detect `x.url.html` as one kind and strip it as another.
- Normalize case once. mime-types lowercases; CodeMirror's extension compare is exact, so `.MD` would miss there.
- Decide whether `fileExtensions` carries the leading dot. Every source above stores it without the dot.

## 3. node:test on an ESM registry with module-level state (Node 24)

- TypeScript flag unnecessary: type stripping on by default since v23.6.0, no warning since v24.3.0, stable in v24.12.0. `--experimental-strip-types` is not needed; `--no-strip-types` is the opt-out. Default discovery also matches `**/*.test.{cts,mts,ts}` unless `--no-strip-types`. Sources: https://nodejs.org/docs/latest-v24.x/api/typescript.html ; https://nodejs.org/docs/latest-v24.x/api/test.html
- Syntax limits under stripping: erasable syntax only (no enums, parameter properties, runtime namespaces). Imports need the `.ts` extension and `import type` for types. `tsconfig.json` is ignored, so `paths` aliases fail. Whether the `.ts` import extension is compatible with the Vite and `tsc` config is my inference, unverified.
- Isolation: default `--test-isolation=process` runs each file in its own child process, so module state never leaks across files. Within one file it persists, so a reset is needed.
- Reset options:
  (a) Explicit `reset()`/`clear()` on the registry, called in `beforeEach` (Singleton Reset Manager pattern).
  (b) Cache-busting import, e.g. `await import('./registry.ts?case=1')`, which re-evaluates the module. Node cannot evict the ESM cache, so (b) leaks memory (negligible for a small registry). Sources: https://codewithhugo.com/nodejs-esm-cjs-clear-module-cache/ ; https://github.com/nodejs/node/issues/59163
  Option (a) is simpler.
- Mocks: `t.mock.method(obj, 'name')` auto-restores when the test ends. For the duplicate-priority warning: `t.mock.method(console, 'warn', () => {})`, then assert on `console.warn.mock.callCount()` and `.calls[0].arguments`. Global `mock.method` needs `mock.reset()`. `mock.module` (ESM) is experimental with a stale-mock bug (nodejs/node#59163): avoid.
- Ordering: tests within a file run in one thread, sequential by default. `--test-randomize` shuffles tests within a file, so a missing `beforeEach` reset shows up as flakiness. Run with it once to confirm the reset helper suffices.

## Flags against the planned fixes

1. Overlap validation: no single standard (Obsidian throws, VS Code allows overlap plus user choice, CodeMirror ignores). Pick throw or warn explicitly. If built-in plugins legitimately share an extension, a throw will break startup; check `allExtensions()` first.
2. Duplicate-priority warning: Theia and Vite do not warn on ties. A warning is a local addition (fine), but pair it with the deterministic tie-break so the warning is advisory only.
3. Fallback kind: no prior art. Keep it as one config value validated at register or first `detect`; do not model it as a priority number.
4. Longest-match: contradicts nothing but is unprecedented in surveyed libraries. Cover with tests (`x.url.html`, `x.excalidraw.md`, plain `x.md`, case variants, bare dotfile).
5. Tests: drop `--experimental-strip-types` from the script; plain `node --test` suffices on Node 24.

## Not found or not verified
- A TypeScript registry on GitHub matching all your features.
- VS Code glob-versus-extension ranking.
- mime-db internals.
