---
name: docdex
description: Phosphor instrument-panel chrome around a quiet document; the org design system, consumed as the @abmex/ui kit.
system: Phosphor
source: https://claude.ai/artifact/8szg7SMSij28agSYsrV1Fr
kit: "@abmex/ui (wxt-prompt, branch feat/phosphor-design-system, packages/ui)"
---

# docdex × Phosphor

docdex no longer carries its own palette. The **org design system is Phosphor**;
every colour, type, radius, shadow and motion value comes from the kit
`@abmex/ui` and is **generated** there (`packages/ui/src/styles/phosphor/build/palette.py`
→ `build/build.py`). Nothing in this repo hand-edits a Phosphor value.

## Single source of truth

| Layer | Where | Notes |
|---|---|---|
| Values (OKLCH anchors) | `wxt-prompt/.worktrees/phosphor/packages/ui/src/styles/phosphor/build/palette.py` | edit here, run `python3 build/build.py` |
| Generated CSS + JSON | `…/phosphor/{phosphor.tokens.css, phosphor.tailwind.css, phosphor.fonts.css, tokens.json, adapters/}` | shipped in the kit as `@abmex/ui/phosphor/*` |
| Docs and component cards | https://claude.ai/artifact/8szg7SMSij28agSYsrV1Fr (`project/README.md`, `integration.md`, `api/tokens.md`) | read a card before using a token or part |
| Synced kit | claude.ai/design project "Phosphor" `e6b02c65-2269-4337-9802-0a37d3709b2b` | pushed from `packages/ui` by `/design-sync` |

docdex consumes the kit as a **vendored tarball**: `vendor/abmex-ui-<version>.tgz`,
`"@abmex/ui": "file:vendor/…"` in `package.json`. The source path lives in `.env`
(`MDE_ABMEX_UI_PATH`). On a kit bump: build the kit, `pnpm --filter @abmex/ui pack
--pack-destination <mdeditor>/vendor`, update the `file:` specifier, `pnpm install`.
The tarball is inside the Docker build context, which a `link:` to a sibling repo is not.

## Wiring (`src/styles/index.css`)

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "@abmex/ui/phosphor/phosphor.fonts.css";     /* Rethink Sans + Victor Mono, local woff2 */
@import "@abmex/ui/phosphor/phosphor.tailwind.css";  /* --ph-* roles, dark:/light:, bg-ph-* utilities */
@import "@abmex/ui/phosphor/adapters/shadcn.css";    /* shadcn names (--background, --primary, …) → --ph-* */
@source "../../node_modules/@abmex/ui/dist";          /* the kit's own utility classes */
```

- The theme follows the OS by default (`DEFAULT_SETTINGS.theme` is `system`). Users
  switch Light / Dark / System in Settings or with the toolbar `ThemeToggle`; a
  pre-paint script applies the saved choice before first render. Phosphor itself is
  dark-first: `.light` or `[data-theme="light"]` on any ancestor flips to the
  bone-paper twin, and nesting works.
- Radix/shadcn components keep their names (`bg-background`, `text-muted-foreground`,
  `ring-ring`, `rounded-md`); the adapter resolves them to Phosphor roles.
- Hand-written CSS and inline styles read `--ph-*` roles directly, never `--color-*`
  aliases (those resolve once at `:root` and ignore a nested `.light`).
- `vite.config.ts` dedupes `react`/`react-dom`: the kit must share the app's React.

## docdex bridge (the only tokens declared here)

`src/styles/index.css` `:root` declares non-colour conveniences the app's CSS already
read: the type ramp (`--font-size-xs…4xl`, `--font-weight-*`, `--line-height-*`),
motion aliases collapsed onto Phosphor's one duration/ease (`--duration-*` →
`--ph-duration`, `--ease-*` → `--ph-ease`), shadows (`--shadow-*` → `--ph-shadow-surface`
/ `--ph-shadow-overlay`), `--z-*`, and icon-button sizing. No colours.

## Rules that are docdex-specific

- **One heat source.** `ph-primary` (mint) marks the active tab, focus, toggles and
  the single primary action. Document-type colour never competes with it: a kind chip
  is tinted by the plugin's `tabColor` at 45 % border strength only.
- **Document is the loud thing.** `.markdown-content` keeps the rendered ramp
  (h1 30/700 … body 16/1.6, 43rem measure) but every colour is a `--ph-*` role:
  links `ph-link`, rules `ph-border`, code `ph-code-bg`, h6 `ph-fg-muted`.
- **Data in mono.** Counts, kind codes, ids and meta lines are Victor Mono (`mono`).
- **Content copy** follows Phosphor: terse, sentence case, ` · ` between facts, status
  as word + colour, no emoji.

## Tab system

The tab bar is the kit's `Tabs` family (`@abmex/ui`, `packages/ui/src/components/tabs/`):

- **Sheets** (`Tabs.SheetList`, horizontal): 176px folder tabs on `ph-surface`, active
  sheet raised to `ph-surface-2` with a mint top edge, kind chip (`MD`, `MMD`, `DOT`,
  `JSON`, `HTML`, `TSX`, `URL`), unsaved dot → ✕ on hover, overflow arrows, New control
  in the `after` slot.
- **Rail** (`Tabs.Rail`, vertical): 280px index with filter, `Open · N` group, two-line
  entries (name / kind in mono), collapse.
- **Toggle** (`Tabs.OrientationToggle`): radiogroup in the document-actions toolbar and
  in Settings; persisted as `userSettings.tabOrientation`.
- **Switcher** (`Tabs.Switcher`): caret icon in the toolbar; `Ctrl+K` opens a grouped
  jump list (Markdown / Diagrams / Data & web), filter, ↑↓ Enter Esc.
- Drag reorder via `@abmex/ui/components/tabs/Sortable` (`@dnd-kit`, optional peer).

Consumer: `src/components/markdown/EditorWithProview.tsx`. New-tab split menu:
`src/components/ui/new-tab-dropdown.tsx`.
