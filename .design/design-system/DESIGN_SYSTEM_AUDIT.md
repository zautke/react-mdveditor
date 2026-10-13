# Design System Audit: mdeditor

Date: 2026-10-01 · Branch: `feat/media-copy-snapshot` · Method: static scan of `src/`, `design-system/ui/src`, `src/styles/index.css` (1324 lines). No browser pass yet.

## Summary

**Components reviewed:** 24 (12 app `ui/`, 9 app `ui/tabs/`, 3 package `@braisenly/ui`) | **Issues found:** 14 | **Score:** 58/100

Token layer is strong (OKLCH, shadcn-compliant semantic layer, skins, density, motion, forced-colors). Component layer is where the system leaks: the tab system exists twice and has drifted, the `@braisenly/design-tokens` dependency is declared but never imported, and ~150 lines of legacy hex CSS shadow tokenized equivalents.

---

## Existing Patterns (brief: what the system is today)

- **Typography:** `Rethink Sans` via Google Fonts `@import` (render-blocking, no `font-display` control beyond `swap`). Scale `--font-size-xs..4xl` + `--line-height-*` defined in `:root` but **not mapped into `@theme`**, so Tailwind still uses its own `text-*` scale. Two scales coexist.
- **Colors:** Terracotta brand, full shadcn semantic set, extended status (`--success/--warning/--info`), sidebar, chart-1..5, icon-button tokens. Light `:root` + `.dark` via `@custom-variant dark (&:is(.dark *))`. Driven by `next-themes`.
- **Spacing:** `--spacing: 0.25rem` (Tailwind v4 base). Icon-button sizing derived (`--icon-button-size`, `--icon-button-glyph-size`, `--icon-button-gap`). Only 3 responsive prefixes in whole app; 0 container queries except one `cqi` clamp in `tab-name.tsx`.
- **Radius:** `--radius: 0.625rem` → `sm/md/lg/xl` in `@theme`. Usage census: `rounded-md` 36, `rounded-lg` 31, `rounded-full` 14, bare `rounded` 13, `rounded-sm` 6, `rounded-xl` 4, `rounded-2xl` 1. Six distinct radii in a 24-component system is too many.
- **Shadows:** `--shadow-2xs..2xl` (SOP) **plus** `--shadow-mexican-*` (7 extra). Only `--shadow-mexican-elevated` and `-soft` referenced from tab tokens.
- **Motion:** `--duration-*`, `--ease-*`, `--spring-smooth/bouncy` (CSS `linear()`). Tab system honors `data-motion` + `prefers-reduced-motion`. `motion` (Framer) used in 12 files; **only 1** reference to reduced-motion outside the tab CSS. `copy-button.tsx`, `copy-icon-button.tsx`, dropdowns spring-animate unconditionally.
- **Z-index:** `--z-dropdown..toast` defined; components use raw `z-50` (tooltip, dropdowns) — scale defined, not used.
- **Component tooling:** shadcn `new-york`, `cva` in `button.tsx`/`alert.tsx`, `tailwind-variants` slots in tab system. Two variant libraries.
- **Icons:** `lucide-react` (21 imports) + `react-feather` (3 imports: `new-tab-button.tsx`, `new-tab-dropdown.tsx`, `TabSystemDemo.tsx`). Two icon libraries.

---

## Naming Consistency

| Issue | Where | Recommendation |
|---|---|---|
| Two variant libs: `cva` vs `tailwind-variants` | `button.tsx`, `alert.tsx` (cva) · `tab-system.variants.ts` (tv) | Pick `tailwind-variants` (already slot-capable); migrate the two cva files or accept and document |
| Component filename case | `TabSystem.tsx`, `TabSystemDemo.tsx`, `EditorWithProview.tsx` (PascalCase) vs `tab-name.tsx`, `copy-icon-button.tsx` (kebab) | kebab-case everywhere, matches shadcn + package |
| Package vs app naming drift for same component | app `draggable-tab.tsx` / `tab-drag-overlay.tsx` / `new-tab-button.tsx` + `new-tab-dropdown.tsx` ↔ package `sortable-tab.tsx` / `tab-overlay.tsx` / `new-tab-control.tsx` | One name per concept; package names are the canonical ones |
| Typo in a core filename | `EditorWithProview.tsx` | Rename `EditorWithPreview.tsx` |
| Two token prefixes for the same domain | `--tab-*`/`--tabs-*` (defined, 40+ used) vs `--tabsys-*` (used only in `PoachedTabSystemDemo.tsx`, defined nowhere) | Delete `--tabsys-*` references or alias them |
| Legacy brand namespace | `--mexican-*`, `.mexican-menu-container`, `.table-mexican`, `.corner-orange` | Product is terracotta-branded; `mexican` is an inherited name from `MDRendererTW` demo. Rename or quarantine |

---

## Token Coverage

| Category | Defined | Hardcoded values found |
|---|---|---|
| Colors (CSS) | ~120 OKLCH vars | **30 hex + 11 rgba** in `index.css` lines 1175–1318 (legacy `.mexican-*` block) + `rgb(40 44 52)` at 937 (code-block bg). The legacy block **re-declares** `.mexican-menu-container`, `.table-mexican`, `.hr-mexican`, etc. with hex after tokenized versions earlier in the file — hex wins by cascade order, tokens are dead |
| Colors (TSX) | — | 84 hex in TSX/TS; high-signal ones: `ReactPreview.tsx` 19, `HtmlPreview.tsx` 8, `UrlPreview.tsx` 5, `MermaidDiagram1.tsx` 2 (`DesignTokenDemo.tsx` 12 is a demo). Raw Tailwind palette in components: `text-green-500` (`copy-button.tsx`), `text-emerald-400` (`copy-icon-button.tsx`), `amber-500/*`, `text-amber-700 dark:text-amber-400` (`persistence-status.tsx`), `bg-gray-100/800`, `border-gray-300` (`MarkdownRenderer.tsx`, `MDRendererTW.tsx`). `--success` and `--warning` tokens exist and are unused here |
| Color one-off | — | `UrlInputModal.tsx:79` `style={{ color: 'oklch(0.62 0.15 245)' }}` — inline literal, should be `--info` |
| Spacing | `--spacing` | Tailwind utilities throughout; fine. `icon-label.tsx` uses `style={{ gap: gutter }}` with numeric px default `8` — bypasses scale |
| Typography | 8 sizes, 5 line-heights, 5 weights | **0 mapped to `@theme`** → unused by Tailwind. Components use `text-xs/sm/lg/xl/5xl` from Tailwind defaults |
| Z-index | 7 tokens | 0 used; `z-50` and `z-10` raw in tooltip, dropdowns, tabs |
| Shadows | 8 SOP + 7 legacy | SOP set barely used (`shadow`, `shadow-sm` from Tailwind defaults instead). `--menu-shadow` → `--shadow-mexican-elevated` is the only cross-link |
| Motion | 5 durations, 5 eases, 2 springs | Tab system uses its own `--tab-motion-*` (good, scoped). `copy-icon-button.tsx` hardcodes `{ stiffness: 500, damping: 30 }`; `copy-button.tsx` hardcodes `duration: 0.2` and `setTimeout 2000` |
| Dead tokens | | `--tab-indicator-size`, `--tab-motion-duration-reduced`, `--tab-motion-ease-reduced` (defined, never referenced — reduced path sets `0ms` directly, bypassing them) |

**`@braisenly/design-tokens@^0.3.2`:** in `package.json` dependencies, exports `./css`, `./css/theme`, `./transitions`… **Not imported anywhere** (`index.css`, `main.tsx`, `vite.config.ts`, `index.html` all clean). Dead dependency, or the intended SSOT that was never wired. `PoachedTabSystemDemo.tsx` claims tokens "inherit from @braisenly/design-tokens" — false today.

---

## Component Completeness

Legend: ✅ complete · ⚠️ partial · ❌ missing. States = default/hover/focus-visible/disabled/active where applicable. Docs = JSDoc or `docs/` page.

| Component | File | States | Variants | A11y | Tokens | Docs | Score |
|---|---|---|---|---|---|---|---|
| Button | `ui/button.tsx` | ✅ | ✅ 6×4 | ✅ | ✅ | ❌ | 8/10 |
| Alert | `ui/alert.tsx` | n/a | ⚠️ default/destructive only; no info/success/warning though tokens exist (`--alert-info-*`) | ✅ `role=alert` | ✅ | ❌ | 5/10 |
| Tooltip | `ui/tooltip.tsx` | ✅ | — | ✅ Radix | ⚠️ `z-50` raw | ❌ | 7/10 |
| CopyIconButton | `ui/copy-icon-button.tsx` | ⚠️ no disabled | — | ✅ aria-label | ⚠️ `text-emerald-400`, `ring-white/30`, hardcoded spring | ✅ JSDoc | 5/10 |
| ExpandToggleButton | `ui/expand-toggle-button.tsx` | ✅ | — | ✅ aria-expanded | ⚠️ `opacity` prop via inline style | ❌ | 6/10 |
| FileUploadButton | `ui/file-upload-button.tsx` | ✅ | — | ⚠️ hidden input `aria-hidden` but focusable? (`className="hidden"` → display:none, OK) | ✅ | ❌ | 7/10 |
| IconLabel | `ui/icon-label.tsx` | n/a | ✅ 4 positions | ✅ | ⚠️ numeric `gutter` px | ❌ | 5/10 |
| PersistenceStatus | `ui/persistence-status.tsx` | ✅ 2 states | — | ✅ `role=status aria-live` | ❌ raw amber palette; `--warning` unused | ✅ JSDoc | 6/10 |
| SettingsDialog | `ui/settings-dialog.tsx` | ✅ | — | ✅ Radix, `fieldset/legend`, sr-only desc | ✅ | ✅ JSDoc | 9/10 |
| UrlInputModal | `markdown/UrlInputModal.tsx` | ✅ | — | ✅ Radix | ❌ inline oklch literal; duplicates dialog chrome of SettingsDialog | ❌ | 5/10 |
| Switch | inline in `settings-dialog.tsx` | ✅ | — | ✅ | ✅ | — | not extracted; reuse blocked |
| TabSystem (app) | `ui/tabs/TabSystem.tsx` + 12 files | ✅ | ✅ 6 skins × 2 orientations × close 3×3×3 | ✅ Radix tabs, arrows, a11y attrs | ✅ | ✅ `docs/tab-system-architecture.md` | 8/10 |
| TabSystem (pkg) | `@braisenly/ui/tab-system` | ✅ | ✅ same | ✅ | ✅ | ⚠️ header comment | 7/10 |
| CodeBlock CopyButton (pkg) | `@braisenly/ui/code-block` | ⚠️ no disabled/error | — | ✅ | ❌ `text-green-500`, hardcoded durations | ❌ | 4/10 |
| LineNumberButton (pkg) | `@braisenly/ui/code-block` | ? | — | ✅ 1 aria | ? | ❌ | not reviewed |
| MediaAssetFrame / MediaZoomViewport | `markdown/media/` | — | — | ⚠️ 1–2 aria each | ⚠️ 4 arbitrary values, inline styles | ❌ | 5/10 |
| DesignTokenDemo | `ui/DesignTokenDemo.tsx` | demo | | | 12 hex | | exclude from system |

**Missing primitives** that the app re-implements ad hoc: `Dialog` shell (2 copies), `Switch` (inline), `DropdownMenu` (hand-rolled in `new-tab-dropdown.tsx` 254 lines + `settings-dropdown.tsx` 197 lines; `@radix-ui/react-dropdown-menu` not installed), `Badge`/status pill, `Input`.

---

## Duplication (highest-severity finding)

Tab system is **forked**: `src/components/ui/tabs/` (app) and `design-system/ui/src/components/tab-system/` (package). Diff:

| File | Status |
|---|---|
| `hooks/use-tab-overflow.ts` | identical |
| `scroll-arrow.tsx` | 2 lines differ |
| `types.ts` | 3 lines |
| `tab-system-contract.typecheck.tsx` | 4 lines |
| `tab-close-button.tsx` | 7 lines |
| `tab-system.variants.ts` | 17 lines (capsule `list` overflow + `newButton` sizing diverged; app uses `.app-icon-button-segment` CSS class, package uses `h-8 w-8`) |
| `hooks/use-drag-reorder.ts` | 20 lines |
| `hooks/use-wheel-scroll.ts` | 48 lines |
| `tab-name.tsx` | 129 lines |
| `icon-label.tsx` | app adds `aria-hidden` on icon span; package lacks it |
| `utils.ts` (`cn`) | identical, duplicated |

App imports `@/components/ui/tabs` (`EditorWithProview.tsx:4`), **not** the package. Package `tab-system` entry has zero app consumers; only `@braisenly/ui/code-block` is consumed (`MdxCodeblock.tsx:4`). Package `dist/` is committed.

Also duplicated: dialog overlay/content chrome in `UrlInputModal.tsx` vs `settings-dialog.tsx` (the latter's header comment admits "mirrors the visual patterns from UrlInputModal"). Markdown renderers: `MarkdownRenderer.tsx`, `MarkdownRenderer_orig.tsx`, `MDRendererTW.tsx` — three; only `AppTW.tsx` imports one, and `main.tsx` mounts `EditorWithProview`, so all three may be dead for the live path (verify: `markdown.ts` plugin imports neither by name).

Dead/demo entry points in `src/`: `App.tsx`, `AppTW.tsx`, `PoachedDemoApp.tsx`, `TabsDemoApp.tsx`, `TabSystemDemo.tsx`, `PoachedTabSystemDemo.tsx`, `DesignTokenDemo.tsx`, `MermaidDiagram1.tsx`, `MarkdownRenderer_orig.tsx`.

---

## Accessibility

- Focus: 21 `focus-visible:` sites vs 33 `outline-none|outline-hidden` sites → ~12 interactive elements remove the outline without a visible replacement. Audit list: grep `outline-none` and confirm each has a `ring`.
- `UrlInputModal.tsx:84` and `settings-dialog.tsx:39` use `focus:ring` not `focus-visible:ring` → ring flashes on mouse click.
- `copy-icon-button.tsx` focus ring is `ring-white/30` — invisible on light backgrounds; use `ring-ring`.
- Forced-colors and `prefers-reduced-motion` handled **only** for the tab system. Framer `motion` springs elsewhere ignore both. Add `useReducedMotion()` or a global `MotionConfig reducedMotion="user"` in `main.tsx` (one line).
- Contrast unverified; needs browser pass (chrome-devtools `lighthouse_audit`).

---

## Responsive

- 3 breakpoint prefixes total; `index.css` has 2 `@media` (reduced-motion, forced-colors) — no layout media queries. App is effectively desktop-only by construction, not by fluid design.
- One container-query unit (`3cqi` in `tab-name.tsx`). Tab bar is the only fluid component.
- `.text-responsive-title/-subtitle` classes exist in CSS but appear only in legacy renderer.

---

## Priority Actions

1. **Collapse the tab fork.** Make `design-system/ui/src/components/tab-system` the single source; delete `src/components/ui/tabs/*` and import `@braisenly/ui/tab-system`. Port the app-side diffs first (`tab-name.tsx` 129 lines, `use-wheel-scroll.ts` 48 lines, `aria-hidden` on `icon-label`, `.app-icon-button-segment` newButton styling). Highest value, blocks everything else.
2. **Resolve `@braisenly/design-tokens`.** Either `@import "@braisenly/design-tokens/css"` and delete the duplicated `:root` palette from `index.css`, or remove the dependency. Decide SSOT; today there are two token sources and one is a ghost.
3. **Delete legacy hex block** `index.css:1175–1318` (`.mexican-*` hex re-declarations). Tokenized versions already exist at lines ~916–1070; the hex copies override them. Then rename `--mexican-*` → `--brand-*` or drop (only `--shadow-mexican-elevated/-soft` are load-bearing via `--menu-shadow`/`--tab-shadow`).
4. **Map typography + z-index + shadow tokens into `@theme`** so `text-*`, `z-*`, `shadow-*` utilities resolve to system tokens. Then replace raw `z-50` → `z-popover`/`z-tooltip`.
5. **Semantic status colors in components.** `persistence-status.tsx` → `--warning`; `copy-*button` → `--success`; `UrlInputModal` icon → `--info`. Add `info/success/warning` variants to `Alert` (tokens already exist).
6. **Extract shared primitives:** `Dialog` shell (from `settings-dialog.tsx`), `Switch`, `DropdownMenu` (install `@radix-ui/react-dropdown-menu`, replace 450 lines of hand-rolled menus). Note: hand-rolled menus may lack typeahead/roving focus — verify before/after.
7. **Global reduced-motion:** `<MotionConfig reducedMotion="user">` in `main.tsx`.
8. **Single icon library:** replace 3 `react-feather` imports with lucide equivalents; drop the dep.
9. **Single variant library:** migrate `button.tsx`/`alert.tsx` from `cva` to `tv`, or document why both.
10. **Prune dead surfaces:** `App.tsx`, `AppTW.tsx`, `PoachedDemoApp.tsx`, `TabsDemoApp.tsx`, `*Demo*.tsx`, `MermaidDiagram1.tsx`, `MarkdownRenderer_orig.tsx`, `DesignTokenDemo.tsx`. Confirm each with `find_dead_code` / `check_references` before delete.
11. **Rename** `EditorWithProview.tsx` → `EditorWithPreview.tsx`; kebab-case `TabSystem.tsx`.
12. Font: self-host `Rethink Sans` or `<link rel=preconnect>` + `preload`; CSS `@import` of Google Fonts is render-blocking.

## Out of Scope (this pass)

- Runtime contrast measurements, Lighthouse, screenshot review — needs app running + chrome-devtools.
- `ReactPreview.tsx` / `HtmlPreview.tsx` hex values: these style sandboxed *user content* iframes; may be intentional. Verify before tokenizing.
- Markdown prose theme (`.markdown-content`) typography — separate audit.
- `db-sidecar/`, `scripts/`, persistence layer.
