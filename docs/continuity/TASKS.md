# TASKS

_Checkbox state + follow-ups. Supersede stale items in place._
_Last refreshed: 2026-10-04._

## Phosphor port (2026-10-04)

- [x] Locate org DS SSoT: Phosphor / `@abmex/ui` (wxt-prompt phosphor worktree).
- [x] Tabs family in the kit (B Sheets, D Rail, toggle, C Switcher, Sortable). Uncommitted.
- [x] docdex: React 19.2, Tailwind 4.3, Phosphor shadcn adapter, kit vendored, Tabs wired,
      settings control, old tab system + dead renderers deleted. Uncommitted.
- [ ] **Commit** kit worktree, then docdex (user say-so).
- [ ] `pnpm docker:dev` rebuild with `vendor/abmex-ui-0.5.0.tgz`; verify :5250.
- [ ] Step 4 sweep: raw hex in HtmlPreview/ReactPreview/UrlPreview, `.app-icon-button-transparent`
      oklch literals (index.css), `ring-white/30`, `bg-amber-500/10`, `text-emerald-400`,
      sonner theme → Phosphor roles.
- [ ] Theme switch (dark default; `.light` class) — none exists in the app.
- [ ] Rail "Pinned" group and "Type · time" meta: no pin/timestamp in the document model; add
      `updatedAt` + pin flag or drop from the rail spec.
- [ ] Kit: per-part READMEs, design-sync push of Tabs preview, mockup-fidelity pass against
      `tabs-canvas/project/{Sheets,Rail,Switcher}.dc.html`.
- [ ] `vite.config.ts` has 4 pre-existing TS errors under `tsconfig.node.json` (sidecar-health
      .mjs types); `typecheck` script scoped to the app tsconfig for now.
- [ ] `@heroui/*` got auto-installed as peers of `@abmex/ui` (auto-install-peers=true); unused,
      tree-shaken — consider `pnpm.peerDependencyRules.ignoreMissing`.
- [ ] largo audit: ssh `Permission denied (publickey…)`; unlock on largo first.

## Typeset + tab bar (2026-10-03/04)

- [x] Rendered-markdown type ramp (`.markdown-content`, index.css) — headings,
      lists, links, tables, blockquote, hr, inline code; measure 43rem.
- [x] Inline hex styles removed from `MarkdownRenderer_orig.tsx`; off-ramp
      0.65/0.7/0.8/0.9rem sizes snapped in Html/React/UrlPreview.
- [x] DESIGN.md "Rendered Document Ramp" section; detector ignore for
      documented `1rem` (`.impeccable/config.json`).
- [ ] **Commit typeset diff** (6 src files + DESIGN.md) — uncommitted.
- [ ] **[P1] Global reset bug** — unlayered `* { margin:0; padding:0 }`
      (`src/styles/index.css` ~L861) overrides every layered Tailwind spacing
      utility; preview `p-4` computes 0px, text flush to pane edge. Remove or
      move into `@layer base`, then audit spacing app-wide. `/impeccable layout`.
- [ ] **Tab-bar direction** — user to choose A/B/C/D on
      https://claude.ai/artifact/ARmmm8pYeKfRKW8EHexF34; build it as part of
      the CCC refactor.
- [ ] Preview chrome colours still raw hex/slate in HtmlPreview, ReactPreview,
      UrlPreview (`#64748b`, `#3b82f6`, `#fef2f2`…) — `/impeccable colorize`
      or polish sweep.
- [ ] Legacy `.mexican-*` block (incl. gradient-text, hook findings ~L1381/1388)
      and dead renderers `MarkdownRenderer.tsx`, `MDRendererTW.tsx`, `AppTW.tsx`
      — delete in the token sweep.

## Design governance (2026-10-01, from `/impeccable critique`)

- [ ] **[P0] Tab-close undo** — `handleDeleteTab` (EditorWithProview.tsx:700)
      destroys a tab on one misclick with no confirm/undo. Fix: sonner toast
      with "Tab closed — Undo" (5s), restoring doc + position. No modal.
      Via `/impeccable harden`.
- [ ] **[P0] File-rejection feedback** — rejected drops hit `console.warn` only
      (EditorWithProview.tsx:652-655, 731-734). Fix: `toast.error` with the
      `validateFile` reason. Also "Upload file" → "Open file" copy lie.
      Via `/impeccable clarify`.
- [ ] **[P1] Persistence reassurance** — no positive sync beat; buffer-full copy
      names no remedy (`persistence-status.tsx`). Fix: transient "Changes
      synced ✓" on reconnect; buffer-full → actionable copy + download action.
      Via `/impeccable onboard`.
- [ ] **[P1] New-tab menu grouping** — 7 flat options (`new-tab-dropdown.tsx`),
      registry-driven. Fix: group Documents/Diagrams/Web or pin Markdown +
      last-used; cap per-item stagger. Via `/impeccable layout`.
- [ ] **[P2] Token sweep** — `ring-white/30` (MediaAssetFrame:63,
      MediaZoomViewport:48, copy-icon-button:43), `bg-amber-500/10`,
      `text-emerald-400`, `.mexican-*` legacy block in index.css, lucide→
      react-feather. Via `/impeccable polish`.
- [ ] **TabSystem CCC refactor** (designed 2026-10-01, GLM-reviewed) — split
      19-prop god component into atoms + dot-notation compounds; DnD into
      opt-in SortableTabList; TabPanel explicit `value`. Not started.
- [ ] **Detector defect** — `impeccable.cmd:62` bare `exit /b` swallows the
      findings exit code (114 findings exited 0). Fix: `exit /b %ERRORLEVEL%`.

## Open follow-ups (carried from 2026-07-26)

- [ ] **Surface `useSidecarStatus()` in the UI.** Zero consumers today, so
      `offline` and `buffer-full` are invisible. `buffer-full` means typing is no
      longer captured anywhere — it must not render nothing. (Overlaps critique
      P1 persistence reassurance.)
- [ ] **CI** — deferred by decision ("tag for downstream"). All 49 tests are
      hermetic (temp dirs, spawned sidecars, no Docker, no host paths) and would
      run as-is on `node --test`. Nothing runs on push today.
- [ ] `MDE_ADAGIO_DB_PATH` duplicates `${MDE_DB_DIR}/${MDE_DB_FILENAME}` — either
      delete it or add an env-contract test asserting they agree (SSoT).
- [ ] Consider an env-contract test: every `${VAR}` used in `compose*.yml` exists
      in `.env.example`, and `list-tasks.ps1` matches the Makefile `.PHONY`.
- [ ] A `doc-1 / Untitled-1` placeholder is sitting in the live database — an
      artifact of the old hard-coded first-run id. Harmless; delete it in the UI
      if unwanted.
- [ ] Non-blocking capture for oversized diagrams — snapDOM freezes the renderer
      ~30 s on the giant turn-flow Mermaid map.
- [ ] Live-verify image/video copy buttons and the copy-image toast string.
- [ ] Decide whether to open PRs for `feat/modal-diagram-zoom-pan` and
      `feat/media-copy-snapshot`.

## Done — persistence (2026-07-26)

- [x] Both stacks on one shared db-sidecar (identity-proven via instanceId + dbFileId)
- [x] Optimistic concurrency: `meta.revision` → `409 stale_revision` → re-read/merge
- [x] Directory bind for db + backups; journal_mode=DELETE pinned by test
- [x] nginx `/api/db/` prefix-strip, dev crash loop, vite env precedence fixes
- [x] 49 `pnpm test` + 16 `verify-persistence.sh` assertions, all green
- [x] Client: unique first-run id, tombstone purge, unload flush, revision re-adopt
- [x] Branch audit: archive tags pushed, absorbed branches deleted

## Verification commands

- `pnpm typecheck && pnpm lint && pnpm build`
- `pnpm test` — 49 tests
- `bash scripts/verify-persistence.sh` — 16 end-to-end assertions, both stacks
- `make both-up` / `make list`
