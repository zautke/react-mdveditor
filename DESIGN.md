---
name: docdex
description: Warm terracotta tool chrome on paper surfaces; the document is the loud thing.
colors:
  fired-terracotta: "oklch(0.58 0.185 32)"
  terracotta-deep: "oklch(0.52 0.195 30)"
  terracotta-muted: "oklch(0.72 0.08 38)"
  terracotta-wash: "oklch(0.96 0.03 35)"
  warm-paper: "oklch(0.99 0.005 85)"
  porcelain: "oklch(1 0 0)"
  linen: "oklch(0.965 0.01 80)"
  parchment: "oklch(0.955 0.012 75)"
  charred-umber: "oklch(0.18 0.015 55)"
  umber-soft: "oklch(0.48 0.015 65)"
  fog: "oklch(0.90 0.01 75)"
  glaze-green: "oklch(0.65 0.18 155)"
  amber-glaze: "oklch(0.75 0.16 70)"
  slip-blue: "oklch(0.70 0.12 230)"
  ruby-glaze: "oklch(0.55 0.22 25)"
typography:
  headline:
    fontFamily: "Rethink Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
  title:
    fontFamily: "Rethink Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.375
  body:
    fontFamily: "Rethink Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Rethink Sans, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0.05em"
  code:
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"
    fontSize: "0.9em"
    fontWeight: 400
    lineHeight: 1.6
rounded:
  sm: "6px"
  md: "8px"
  lg: "10px"
  xl: "14px"
  2xl: "16px"
  full: "9999px"
spacing:
  unit: "4px"
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  icon-button: "24px"
  tab-control: "32px"
  tab-control-compact: "28px"
components:
  button-primary:
    backgroundColor: "{colors.fired-terracotta}"
    textColor: "{colors.warm-paper}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-primary-hover:
    backgroundColor: "{colors.terracotta-deep}"
  button-outline:
    backgroundColor: "{colors.warm-paper}"
    textColor: "{colors.charred-umber}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-outline-hover:
    backgroundColor: "{colors.terracotta-wash}"
    textColor: "{colors.terracotta-deep}"
  button-ghost:
    textColor: "{colors.charred-umber}"
    rounded: "{rounded.md}"
    padding: "8px 16px"
    height: "36px"
  button-ghost-hover:
    backgroundColor: "{colors.terracotta-wash}"
    textColor: "{colors.terracotta-deep}"
  icon-button:
    textColor: "{colors.umber-soft}"
    rounded: "{rounded.md}"
    size: "{spacing.icon-button}"
    padding: "0"
  tab-trigger:
    textColor: "{colors.umber-soft}"
    typography: "{typography.body}"
    rounded: "{rounded.full}"
    height: "{spacing.tab-control}"
  tab-trigger-active:
    backgroundColor: "{colors.warm-paper}"
    textColor: "{colors.charred-umber}"
  tooltip:
    backgroundColor: "{colors.fired-terracotta}"
    textColor: "{colors.warm-paper}"
    typography: "{typography.label}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  switch-on:
    backgroundColor: "{colors.fired-terracotta}"
    rounded: "{rounded.full}"
    width: "36px"
    height: "20px"
  dialog:
    backgroundColor: "{colors.warm-paper}"
    textColor: "{colors.charred-umber}"
    rounded: "{rounded.lg}"
    padding: "24px"
    width: "448px"
---

# Design System: docdex

## Overview

**Creative North Star: "The Kiln Workbench"**

docdex is a workbench, not a gallery. Every surface the tool owns is warm paper
(cream, linen, parchment) and every piece of chrome sits flat on it. One fired
clay accent, terracotta, marks heat: the active tab, the focus ring, the primary
action, the tooltip. Everything else is umber ink on paper. The document in the
preview pane is the only thing allowed to be loud; the tool recedes under it.

The feel is **warm and tactile**. Tabs are capsules you can grab and drag;
hovers lift by a tone, not a shadow; a successful copy morphs the glyph into a
check. Density is tool-grade: 24px icon buttons, 28–32px tab controls, 6px
toolbar padding, tabular numerals in the zoom readout. Over rendered media the
chrome changes material once, to frosted dark glass, so controls float above a
diagram without competing with it.

All color is OKLCH. Light and dark are two values of the same token; dark mode
is a brighter, higher-chroma terracotta on warm near-black, never a grey theme.

**Key Characteristics:**
- Warm paper neutrals; terracotta as the single heat source
- Flat at rest, lifted on state (hover, active, drag, menu, modal)
- Capsule tab system with drag-reorder and per-document-type accent
- Frosted glass action panels over media only
- Compact, tool-grade density; content pane carries the visual weight
- OKLCH tokens through a shadcn-shaped semantic layer, light + dark

## Colors

A warm, low-chroma paper stack with one high-chroma clay accent and four
glaze-named status colors.

### Primary
- **Fired Terracotta** (`oklch(0.58 0.185 32)`): the accent. Active tab
  indicator, focus ring (`--ring`), primary button fill, tooltip fill, drag-drop
  overlay border. Dark mode brightens it to `oklch(0.65 0.18 33)`.
- **Terracotta Deep** (`oklch(0.52 0.195 30)`): primary hover and the darker
  stop in brand gradients. Dark mode: `oklch(0.70 0.19 35)` (hover goes
  lighter, not darker).
- **Terracotta Muted** (`oklch(0.72 0.08 38)`): disabled primary only.
- **Terracotta Wash** (`oklch(0.96 0.03 35)`): `--accent`. Ghost/outline hover
  fill, active sidebar row, active icon button. Text on it is Terracotta Deep.

### Neutral
- **Warm Paper** (`oklch(0.99 0.005 85)`): `--background`. App shell, dialog
  body, active capsule tab.
- **Porcelain** (`oklch(1 0 0)`): `--card` / `--popover`. Textarea, menus,
  cards. Dark mode: `oklch(0.18 0.01 55)`.
- **Linen** (`oklch(0.965 0.01 80)`): `--secondary`. Secondary button fill,
  sidebar.
- **Parchment** (`oklch(0.955 0.012 75)`): `--muted`. Inline code background,
  hover surfaces, tab list wells (via `color-mix` with Fog).
- **Charred Umber** (`oklch(0.18 0.015 55)`): `--foreground`. Body text, active
  tab label. Dark mode: `oklch(0.95 0.008 75)` bright cream.
- **Umber Soft** (`oklch(0.48 0.015 65)`): `--muted-foreground`. Inactive tab
  label, descriptions, icon buttons at rest, placeholder.
- **Fog** (`oklch(0.90 0.01 75)`): `--border` / `--input`. Every hairline.
  Dark mode: `oklch(0.28 0.012 55)`.

### Status (glazes)
- **Glaze Green** (`oklch(0.65 0.18 155)`): `--success`. Copy succeeded, sync
  restored.
- **Amber Glaze** (`oklch(0.75 0.16 70)`): `--warning`. Storage offline banner.
- **Slip Blue** (`oklch(0.70 0.12 230)`): `--info`. URL/fetch affordances, info
  alerts (`--info-bg`, `--info-border` exist).
- **Ruby Glaze** (`oklch(0.55 0.22 25)`): `--destructive`. Tab close hover,
  buffer-full banner, destructive button.

### Named Rules
**The One Heat Source Rule.** Terracotta appears only as state or primary
action: active indicator, focus ring, one primary button, tooltip. It never
fills a resting surface larger than a button.

**The Tonal Step Rule.** Hover and active surfaces are `color-mix()` steps of
the neighbouring surface toward Fog or Charred Umber (see the `--tab-*`
contract), not new colors. A hover must stay within one perceptual step of rest.

**The Glaze Rule.** Status meaning uses `--success`, `--warning`, `--info`,
`--destructive`. Raw palette utilities (`amber-500`, `emerald-400`,
`green-500`, `gray-*`) are not status colors.

## Typography

**Display/Body Font:** Rethink Sans (with `ui-sans-serif, system-ui`)
**Code Font:** `ui-monospace, SFMono-Regular, Menlo, Consolas`

**Character:** One humanist grotesque at five weights (300–700) does all UI
work; it is friendly at 12px and sturdy at 20px. Code is the platform mono.
Hierarchy comes from weight and tone before size.

### Hierarchy
- **Headline** (700, 1.25rem, 1.25): drop-zone title, empty-state title. Rare.
- **Title** (600, 1.125rem, 1.375): pane heading ("Editor"), dialog title.
- **Body** (400/500, 0.875rem, 1.5): tabs, buttons, menu items, setting labels
  (500); descriptions and banners (400). Rendered markdown body is 1rem / 1.6.
- **Label** (600, 0.75rem, 0.05em, uppercase): fieldset legends in settings;
  tooltip text is label size, sentence case, 400.
- **Code** (400, 0.9em, 1.6): inline code on Parchment with a Fog hairline;
  blocks on the dark `rgb(40 44 52)` One Dark surface.

### Named Rules
**The Tabular Readout Rule.** Any live number (zoom %, counts) sets
`font-variant-numeric: tabular-nums`.

**The One Family Rule.** No second display face. Emphasis is weight 600/700 or
Terracotta Deep text, never a new font.

## Layout

Full-height app shell (`h-screen`, column flex). Row one is the optional
persistence banner; the rest is a two-pane split: editor textarea left, preview
column right. The preview column owns a 32px gutter with the expand toggle,
then a right-justified document toolbar (24px icon buttons, 4px gap, 8px/6px
padding, Fog hairline below), then the capsule tab bar, then the rendered
document with 16px padding. Rendered media frames get 16px vertical margin.

Spacing is a 4px unit; 4 / 8 / 16 / 24 / 32 are the steps in use. Density is
switchable via `data-density="compact|comfortable"` (tab control 28px / 32px);
the app ships compact.

Responsive behaviour today is fluid-by-component, not breakpoint-driven: the
tab name scales with container-query units (`cqi`); the media modal is
`min(90vw, 96rem)` × `90vh`; dialogs are `max-w-md` (448px). There are no
layout media queries; below ~900px the two-pane split has no stacking rule.
Treat that as unestablished, not as a decision.

## Elevation & Depth

Flat-by-default, lift on state. Resting chrome has no shadow; depth is tonal
(`color-mix` steps toward Fog). Shadows are a response: the active capsule tab
gets a 1px hairline shadow, a dragged tab gets a long soft drop, menus and the
media modal get the large soft "elevated" shadow. Over media the material
switches to frosted dark glass: `backdrop-filter: blur(12px)` on a
`color-mix(background 72%, black 28%)` fill with a half-opacity Fog border.
Dark mode doubles shadow alpha.

### Shadow Vocabulary
- **tab-rest** (`0 1px 2px color-mix(in oklab, black 10%, transparent)`): active
  tab, tab list well.
- **tab-drag** (`0 14px 34px color-mix(in oklab, black 20%, transparent)`):
  tab while sorting.
- **elevated** (`0 25px 80px color-mix(in oklab, black 15%, transparent)`):
  dropdown menus (`--menu-shadow`), media modal.
- **md / lg** (`--shadow-md`, `--shadow-lg`): glass action panel, diagram
  controls.
- **xl** (`--shadow-xl`): settings dialog, drop-zone card.

### Named Rules
**The Flat-By-Default Rule.** Surfaces are flat at rest. A shadow means the
element is active, lifted, floating, or modal.

**The Glass Over Media Rule.** Frosted dark glass is used only for controls
layered on rendered media (action panel, zoom controls, modal viewport). It is
never a general card or toolbar material.

## Shapes

Soft capsule-and-rounded language on a 10px base radius (`--radius`). Buttons,
icon buttons, menu items and inputs use 8px; dialogs 10px; media frames 14px
(`rounded-xl`); the media modal 16px. Tabs in the shipping `capsule` variant are
full pills whose active state squares the bottom edge to meet the content
(`rounded-t-full rounded-b-none`); the `chrome` variant uses an 8px trapezoid
`clip-path`. Switches and close buttons are circles. Borders are 1px Fog
hairlines, lightened by `color-mix` toward transparent on tabs; dashed
Terracotta only for the drop zone.

**The Concentric Rule.** Nested radii step down: modal 16 → frame 14 → panel
(`--radius + 4px` = 14) → button 8.

## Components

Tactile and quiet: forms you could pick up, state shown by a tonal lift, accent
only on the active or primary thing.

### Buttons
- **Shape:** gently rounded (8px); 36px tall default, 32px `sm`, 40px `lg`,
  36×36 `icon`.
- **Primary:** Fired Terracotta fill, Warm Paper text, hairline shadow;
  hover 90% opacity.
- **Outline:** Warm Paper fill, Fog border, soft shadow; hover Terracotta Wash
  fill with Terracotta Deep text. The toolbar uses this at icon size.
- **Secondary:** Linen fill, Charred Umber text; hover 80%.
- **Ghost:** no fill; hover Terracotta Wash. **Link:** Terracotta text,
  underline on hover.
- **Focus:** `focus-visible` ring, 1px (buttons) or 2px (tabs, switch) in
  `--ring` Terracotta with 2px Warm Paper offset.
- **Disabled:** 50% opacity, pointer-events none.

### Icon Buttons (`.app-icon-button`)
- 24px square, 16px glyph, 8px radius, flex-fixed. Three surfaces: `surface`
  (Umber Soft on toolbar), `transparent` (cream glyph at 70% over glass, 100%
  on hover with 8% cream fill), `segment` (tab bar new-tab, inherits tab hover
  tones; left/right variants round only outer corners).
- **CopyIconButton:** glyph springs to ✓ Glaze Green on success, ✕ Ruby Glaze
  on error, then reverts. Spring `stiffness 500, damping 30`.

### Tab System (signature)
- Radix Tabs + dnd-kit sortable + Motion `LayoutGroup`/`AnimatePresence
  popLayout`. Six variants (`chrome | capsule | underline | pills | boxed |
  minimal`), two orientations, close button position/shape/visibility axes.
  App ships `capsule`, `skin="editor"`, `density="compact"`.
- **Skin contract:** all tab colors flow through `--tab-*` / `--tabs-*` tokens
  derived by `color-mix` from the semantic layer; skins `editor | chrome |
  quiet | contrast` remap them; `forced-colors` maps to system colors.
- **Per-type accent:** `[data-tab-color]` tints the active tab 18% toward the
  document type's accent and draws a 2px top inset stripe; inactive tabs show
  a 2px muted bottom stripe.
- **Motion:** 180ms `cubic-bezier(0.2, 0.8, 0.2, 1)`; reduced 90ms linear;
  `data-motion="none"` and `prefers-reduced-motion` collapse to 0ms. Layout
  animation is disabled while any drag is active (dnd-kit owns transforms).
- **Tab name:** scales with `cqi`; double-click renames inline.

### Tooltip
- Fired Terracotta fill, Warm Paper label text, 8px radius, 6px/12px padding,
  fade + 95% zoom in, 4px offset.

### Switch
- 36×20 pill; checked Fired Terracotta, unchecked Umber Soft at 25%; 16px Warm
  Paper thumb with hairline shadow translates 16px.

### Dialog
- Overlay `black/40` + `backdrop-blur-sm`; content 448px max, Warm Paper, Fog
  border, 10px radius, 24px padding, `--shadow-xl`, fade + zoom-95 in/out.
  Title row: 20px Terracotta icon + Title type; close is a ghost 16px X.
  Sections are `fieldset` with Label legends and Fog dividers.

### Status Banner (PersistenceStatus)
- Full-width, 12px/500 text, 6px vertical padding, hairline bottom border.
  Offline: Amber Glaze at 10% fill / 30% border. Buffer full: Ruby Glaze same
  recipe. Not dismissible while degraded.

### Media Asset Frame (signature)
- Inline: 14px radius, 70% Fog border, Parchment at 15% fill, `shadow-sm`.
  Action panel (copy image / base64 / source, zoom) is frosted glass, hidden
  until hover/focus-within, slides in 2px over 150ms.
- Modal: shared `layoutId` morph (400ms, `[0.22, 1, 0.36, 1]`) into a 16px
  radius glass sheet at 90% background over `black/45` blurred overlay; pan/zoom
  viewport with grab cursor; bottom-right glass control cluster with tabular
  zoom readout. Double-click toggles; Escape closes.

### Drop Zone
- Full-shell overlay: Terracotta at 10% with 3px dashed Terracotta border, 10px
  radius; centered Warm Paper card, 32px padding, `--shadow-xl`, Headline type.

## Do's and Don'ts

### Do:
- **Do** derive every new surface tone with `color-mix()` from `--background`,
  `--border`, `--foreground` (The Tonal Step Rule) and write it as a token.
- **Do** use the semantic status tokens (`--success`, `--warning`, `--info`,
  `--destructive`) for meaning; add Alert variants from them rather than new
  colors.
- **Do** keep Terracotta to state and primary action (The One Heat Source Rule).
- **Do** route tab visuals through the `--tab-*` skin contract and honor
  `data-motion`, `prefers-reduced-motion`, `forced-colors`.
- **Do** use 24px `.app-icon-button` for icon actions; 16px glyph;
  `focus-visible` ring in `--ring`.
- **Do** switch to frosted dark glass only when controls sit over rendered
  media.
- **Do** author motion with Motion (`motion/react`) and Radix primitives.

### Don't:
- **Don't** add hex literals or `--mexican-*` tokens. The legacy
  `.mexican-*` block (`src/styles/index.css:1175–1318`) is an anti-reference,
  not a pattern; OKLCH terracotta tokens are canonical.
- **Don't** use raw Tailwind palette utilities (`amber-*`, `emerald-*`,
  `green-*`, `gray-*`, `white/30` rings) for status or chrome.
- **Don't** add `lucide-react` icons in new work. User decision (2026-10-01):
  `react-feather` is the icon library; existing lucide imports migrate over
  time. Keep 16px glyphs.
- **Don't** put shadows on resting surfaces or make glass a general material.
- **Don't** reintroduce GSAP or `@panzoom/panzoom` for any motion or zoom
  (rewound 2026-04; see `docs/continuity/REMEMBER.md`).
- **Don't** use `focus:` for rings; use `focus-visible:` so mouse clicks do
  not flash a ring.
- **Don't** remove ARIA structure: `role=tablist`, `role=toolbar`,
  `aria-expanded`, `role=status` live regions.
