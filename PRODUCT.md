# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Primary: general public — anyone who needs to open, read, and work with
markdown and diagram-as-code documents in a browser. Confirmed 2026-10-01.

Documented operating pattern (repo evidence, not the only audience): an
engineer on a LAN opens files produced by coding agents (`mdeo <file.md>`),
inspects the rendered diagram, and copies the rendered image onward.

Not confirmed: specific segments, team sizes, or paying vs. free users.

## Product Purpose

docdex (repository name `mdeditor`) is a browser-based multi-document editor
with live preview. A document is typed by content, rendered by a plugin, kept
in a tab, and persisted server-side so the same tab set appears from any
browser that reaches the instance.

Success: a document opened or pasted renders correctly without configuration,
survives reloads and concurrent clients without loss, and its rendered output
can be taken elsewhere (clipboard image, base64, source) in one action.

## Positioning

Confirmed differentiators versus editor previews (VS Code, Obsidian, Typora):

- **Multi-type live preview in one tab system.** Markdown (GFM, math, raw
  HTML), Mermaid, Graphviz, JSON, HTML, React component, and URL documents are
  detected and rendered through a priority-ordered plugin registry
  (`src/lib/document-types/`). Adding a type is additive, never a core edit.
- **Rendered-image capture.** Any diagram opens in a zoom/pan viewport and
  copies as PNG, base64, or source in one click (`src/lib/media-capture.ts`,
  `src/components/markdown/media/`).
- **Shared, revision-safe persistence.** Documents live in one SQLite
  `db-sidecar`; every client sees the same tabs; stale writes are rejected
  (`409 stale_revision`) instead of destroying rows.
- **Agent/CLI launchable.** `mdeo <file>` opens a file into the running
  instance, so the product works as a companion to automated tooling.
- **The tab system is a signature capability** (drag-reorder, overflow scroll,
  new-tab menu generated from the registry). User states it is strong in
  function and needs visual and motion refinement — recorded as a known gap,
  not a direction.

## Operating Context

- Runs as a Vite/React SPA served by Nginx (prod, `MDE_APP_PORT`) or Vite dev
  (`MDE_DEV_PORT`), with three same-origin sidecars: `/api/extract` (URL
  extraction), `/api/db` (SQLite persistence) and `/api/modules` (npm packages
  for React previews: Node resolution, install on miss into
  `MDE_MODULE_CACHE_DIR`, CommonJS bundles with React external). Ports and
  origins come from root `.env`; db and module sidecars publish on
  `MDE_SIDECAR_BIND_ADDR` (loopback) and are reached only through the proxy.
- Deployed via Docker Compose; today's reference host is `adagio.local`.
- Clipboard image write requires a secure context (HTTPS). Dev HTTPS uses a
  pinned private CA (`docker/dev-https/`, `public/dev-ca/`).
- Typical inputs: `.md`, Mermaid, Graphviz DOT, JSON, HTML, React snippets,
  URLs; samples under `test_samples/`.
- Storage can degrade silently today; surfacing storage status in the UI is an
  open task (`src/components/ui/persistence-status.tsx` exists, wiring is in
  `docs/continuity/TASKS.md`).

## Capabilities and Constraints

Confirmed capabilities: tabbed multi-document editing; content-type detection;
split editor/preview with expand toggle; file open via button and drag-drop;
download/export per type; URL fetch via sidecar; diagram zoom/pan modal; copy
image/base64/source; user settings dialog; server-side persistence with
optimistic concurrency; localStorage fallback; npm imports in React previews
via the module sidecar.

Technical constraints future work must honor:

- React 19, TypeScript strict, `unknown` over `any`, pnpm, zero-warning lint.
- Motion (`motion`) and Radix primitives are the interaction stack. **Do not
  reintroduce GSAP or `@panzoom/panzoom`** (April 2026 rewrite destabilized the
  app and was rewound — `docs/continuity/REMEMBER.md`).
- Persistence invariants in `docs/continuity/REMEMBER.md` (never write a
  database you have not read; never replace the document array from a stale
  revision; SQLite `journal_mode=DELETE`).
- Shared UI primitives are extracted to the workspace package `@braisenly/ui`
  (`design-system/ui`: tab-system, code-block, utils); components must stay
  reusable outside this app.
- Additive development: existing renderers are wrapped, not modified.

Terminology: *document* (one tab's content + detected *kind*), *plugin* /
*document type* (registry entry), *tab system*, *media asset frame* (rendered
diagram with action bar), *sidecar* (`url-sidecar`, `db-sidecar`, `module-sidecar`).

Undecided product facts: pricing, hosting model for public users, accounts or
multi-tenancy (persistence is currently one shared database per instance),
offline mode.

## Brand Commitments

- **Name: docdex** (confirmed 2026-10-01). Repository, package name, and
  in-app title still read `mdeditor` / "Markdown Editor with Live Preview";
  rename is pending.
- **`@braisenly/design-tokens` is binding.** The visual system must consume
  this package; it is not a free choice.
- No confirmed voice, logo, or wordmark. Favicon `public/favicon.svg` exists;
  do not treat it as an approved mark without asking.

## Evidence on Hand

- Working product and sample inputs: `test_samples/`, `public/test_samples/`.
- Architecture docs: `docs/document-type-architecture.md`,
  `docs/tab-system-architecture.md`, `docs/data-persistence.md`.
- Verified test suite: `pnpm test` (49), `bash scripts/verify-persistence.sh`
  (16 assertions); browser runs under `docs/browser-runs/`.
- Design-system audit: `.design/design-system/DESIGN_SYSTEM_AUDIT.md`.
- Absent — do not fabricate: testimonials, customers, usage numbers, press,
  pricing, benchmarks, public hosting claims.

## Product Principles

1. **Render anything pasted, correctly, with no setup.** Detection and plugins
   carry the burden, not the user.
2. **Never lose a document.** Persistence correctness outranks every feature;
   silent degradation is a defect.
3. **Output leaves the app in one action.** Image, base64, source, download —
   each is a single confirmed gesture.
4. **Additive, decoupled growth.** New types and UI primitives plug in; shared
   pieces live in `@braisenly/ui` and reuse elsewhere.
5. **Companion to tooling.** CLI and agent entry points are first-class, not
   afterthoughts.

## Accessibility & Inclusion

Binding baseline (confirmed 2026-10-01): keyboard operability and screen-reader
support at WCAG 2.x AA. Existing ARIA structure must be preserved — `role=tablist`
tabs with labels, `role=toolbar`, `aria-expanded` on the expand toggle,
`role=status` live region for preview state. Motion must honor
`prefers-reduced-motion`.
