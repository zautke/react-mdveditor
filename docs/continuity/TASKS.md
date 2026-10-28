# TASKS

_Current checkbox status is in newest dated section. Older sections remain as dated history; do not treat their statuses as current without rechecking._
_Last refreshed: 2026-10-13._

## Current checkpoint — protocols, incidents, watchdog (2026-10-13)

- [x] Release protocol, org version policy and metrics registry are in the repo (`c7006fd`, `b4c0884`, `006b842`, `93018be`, `1ab1157`, `8815bb5`). They are mirrored in kb and in global and project memory. The assumption qualifiers are removed.
- [x] Session protocol hub in kb, S001–S005:
  - S001: worktree / clean slate / draft PR / auto-push.
  - S002: per-host shell (moved by agent).
  - S003: adagio right-half windows (registered in place).
  - S004: clean up verification artifacts (registered in place).
  - S005: monitor every subagent (registered in place).
- [x] INC-2026-10-001 (SEV-5 catastrophic, RES-5): WSL auto-update killed the Docker engine.
  - Restored 12:21Z.
  - RCA verified.
  - `DockerWatchdog` task live.
  - Catalog entry #21 written.
  - STAR runbook written.
- [x] Incident parent hub plus run ledger in kb. 32 incidents and 3 ledgers are registered in place. Batch C's moves and copy were reverted on user direction.
- [ ] Triage the bot reviews on PRs #3, #4 and #5, then merge in order. Each merge into `development` bumps PATCH and needs `changeset.md`, a `v` tag and `package.json` set to the same version.
- [ ] Live-test the `DockerWatchdog` real recovery path in a planned window. Not tested yet: the WSL-not-ready branch.
- [ ] Register the other adagio stacks (tracedeck, merlyn-sync, ollama-stack) in `~/.agents/local/docker-watchdog.json`.
- [ ] Merge draft PR zautke/dot-agents#18 (watchdog script plus global-memory edits).
- [ ] User decision: S001 says commit uncommitted work, but the `D .claude` symlink deletion must never be committed.
- [ ] Follow-ups from INC-2026-10-001:
  - file the upstream Docker Desktop issue (recovery `Continue` should retry);
  - open a Disk 2 hardware-error ticket (System event 154);
  - add an uptime alert on 5250 and `docker info`.
- [ ] kb incident leftovers:
  - redundant `incident_status` keys on 5 batch-D notes;
  - dangling `project/docker-deployment` relation;
  - title-form links in INC-2026-09-0xx.

## Historical checkpoint — React Preview and branch audit (2026-10-12)

- [x] Commit React Preview npm subpath resolver and MessageBubble regression test: `c75146f0bdd3baa8a41315ed4cce4588774a6803`.
- [x] Verify live `:5250` source endpoints serve parser preserving full npm subpaths and ReactPreview using the module sidecar. Exact image revision and browser render are not proven.
- [x] Audit all 10 local branches, remote heads, sole registered worktree, top 20 commits, open PR #1, stash/reflog/unreachable objects; two independent read-only reviews completed and report corrections applied. Full evidence: [`BRANCH_WORKTREE_ARCHAEOLOGY_2026-10-12.md`](../../BRANCH_WORKTREE_ARCHAEOLOGY_2026-10-12.md).
- [x] Preserve current worktree state: tracked `.claude` symlink deletion, 17 untracked agent/config directories, and audit report remain untouched by cleanup.
- [ ] PR integration remains pending: `main` and `development` are `f435cbdf`; PR #1 targets `main` at remote `9a2ffbc`; local `c75146f` is unpushed. No push or merge ran.
- [ ] Review/delete six reachable stale local refs only when cleanup is authorized; keep `fix/react-doc-imports-adagio` and orphan `f847536a` until unique work is reviewed. No ref deletion ran.

KB entry read-back verified, including all 20 commits and reviewer addendum: [[projects/mdeditor/reviews/mdeditor-branch-and-worktree-archaeology-audit-2026-10-12]] (tentative). Live `entity` schema validation has no registered schema. Neo4j smoke query passed, but typed mirror projection did not run because the project hub has date-only `created_at` and linked session has no `created_at`.

## Historical — React preview CDN imports (2026-08-16; sidecar approach added 2026-10-12)

Salvaged `on-deck/fix-react-doc-imports-adagio`, the top follow-up from the
consolidation. React preview documents can now import published npm packages.

- [x] Restore `cdn.ts` and `import-parser.ts` byte-identical from the archive tag
- [x] `buildScope()` extends the import map with CDN-loaded packages; a package
      that fails to load is reported and skipped, not fatal
- [x] `UNSUPPORTED_IMPORT` now fires only for relative/absolute paths, which
      genuinely cannot resolve in a single-file preview
- [x] Shared mode resolves packages asynchronously with a race guard and a
      placeholder, so no spurious "module not found" flashes while fetching
- [x] Isolated mode's iframe fetches the same packages and serves them from its
      `require` shim, including deep imports into a root-loaded package
- [x] Fix: side-effect imports were dropped — a greedy optional clause group ran
      past the statement and captured the next one's specifier
- [x] Fix: default imports resolved to the namespace, not the export, because
      `import()` namespaces carry no `__esModule` for the CJS interop
- [x] Fix: a CDN package building against the CDN's React hit a null dispatcher
      in shared mode (two React copies); the shared→isolated auto-fallback now
      recognises that signature
- [x] 15 tests via `pnpm test:preview`; full suite 64
- [x] Verified in Chrome against the production build, both modes and the fallback

### Follow-ups

- [ ] `pnpm preview` cannot start without the db sidecar. `assertSidecarHealthy`
      is gated on `command === 'serve'`, but Vite reports `serve` for *preview*
      as well as dev, so serving a production build locally fails with
      `TypeError: fetch failed` from the config. Decide whether preview should
      require persistence at all; if not, gate on the dev server only
- [ ] Shared mode cannot share React with CDN packages that use hooks or
      context. It auto-falls back to isolated, which is correct but silent —
      consider telling the user why the mode changed. A real fix needs a
      document-level import map aliasing `react` to the app's instance

## Done — repo consolidation (2026-08-16)

Full audit and evidence: [`BRANCH_WORKTREE_ARCHAEOLOGY_2026-08-16.md`](../../BRANCH_WORKTREE_ARCHAEOLOGY_2026-08-16.md).
Salvaged-but-unmerged work: [`on-deck/INDEX.md`](../../on-deck/INDEX.md).

Started from 17 local branches, 15 remote refs, 9 worktrees (5 dangling),
11 unreachable commits, 1 stash. Ended at `main` + `development` only,
both at `bf1f799`, one worktree, 0 unreachable commits.

- [x] Push `main` — its tip `c803233` was unpushed and existed only on this
      disk plus two dangling worktree entries
- [x] Tag every ref slated for deletion as `archive/2026-08-16/*`; push and
      verify all 32 on origin before deleting anything
- [x] Build `on-deck/` — patch bundles for the lanes that cannot merge;
      export `stash@{0}` first, since merging `main` breaks it
- [x] Merge `main` — tab-system extraction into `design-system/ui`,
      `apps/tabbar-harness`, and deletion of the duplicated
      `src/components/ui/tabs/*`. `development` had been shipping the tab
      system twice
- [x] Merge `codex/adagio-sidecar-integrity` — sidecar supervision, Windows
      launcher, migrate/health scripts, 4 test files
- [x] Merge `feat/open-in-mde` — CLI, Finder Quick Action, FinderSync appex,
      `/api/ping` heartbeat, quick-capture panel
- [x] Merge `feat/excalidraw-doctype`
- [x] Merge `feat/media-copy-snapshot` — found late, held the newest work in
      the repo including the `documents` non-array payload data-loss fix and
      33 storage tests
- [x] Reconcile with `origin/development`, which advanced mid-session; no
      force-push
- [x] Converge `main` to `development` by fast-forward; push both
- [x] Prune 5 dangling worktrees, remove 3 live ones (~826 MB reclaimed)
- [x] Delete 15 local and 13 remote branches behind a gate requiring each ref
      to be an ancestor of `development` or carry a tag confirmed on origin

### Fixed along the way

- [x] `pnpm typecheck` was `tsc --noEmit` against a solution config with
      `"files": []` — it checked nothing and always exited 0. No TypeScript
      error in this repo had ever been caught by it. Now `tsc -b`, verified
      non-vacuous by injecting a deliberate error
- [x] `createDocFromText` omitted the required `persistedToFileSystem` field
      — the open-in-mde lane branched before the sidecar lane added it
- [x] `vite.config.ts` — typed the `sidecar-health.mjs` import, annotated the
      async config's return as `Promise<UserConfig>` so overload resolution
      picks `UserConfigFnPromise`
- [x] Dropped unused React default imports in `JsonPreview.tsx` and
      `MdxCodeblock.tsx` (pre-existing, blocked a clean typecheck)

### Follow-ups

- [x] Pick up `on-deck/fix-react-doc-imports-adagio/` — done, see
      "Done — React preview CDN imports" below
- [x] Exercise the tab system in a running app — verified in Chrome against
      the production build: tab creation, switching, per-tab content, doctype
      icons and the close affordance all work from the merged `@braisenly/ui`
      package
- [ ] `/Volumes/FLOUNDER` is at 100% capacity (914 MiB free). This blocked
      `pnpm install` mid-consolidation
- [ ] `pnpm test` failed once non-reproducibly, immediately after `pnpm build`
      in the same shell; 4 later runs passed 49/49. Not isolated. Watch it in
      CI before trusting the suite as deterministic
- [x] Re-index jCodemunch — reindexed, now 165 files / 10,373 symbols
- [ ] Consider a root `predev`/`prebuild` hook that builds `@braisenly/ui`.
      A stale `design-system/ui/dist` made `tsc` report `onRenameTab` missing
      from source that declares it. `apps/tabbar-harness` already does this

## UI pass 2 (2026-10-05)

- [x] D1 browser protocol adapted (docs + kb), plus the no-Playwright correction
- [x] D2 generic lessons promoted to global kb (13 new, 12 updated), with local pointers
- [x] Paste bar removed
- [x] Kit `mask-fade` folder plus utility, applied to the sheet strip and rail
- [x] Folder tabs, light palette from the mockup, paper pane on the folder
- [x] Icon orientation toggle grouped with the Switcher caret
- [x] New split button in the toolbar; gear icon
- [x] ThemeToggle exported (SMIL morph), slider, controller, pre-paint; hidden under `system`
- [x] Viewport fill; 4 widths verified in real Chrome; phone drawer
- [x] Edge capsule max(14px,2vw)
- [x] Storage beacon carries revision (+ test)
- [x] Final Fable conformance review: APPROVE WITH FIXES. The toolbar was hidden below lg while editing; it now sits above the pane row (verified at 390 in real Chrome). The review's Playwright items were rejected under the user's no-Playwright rule.
- [ ] Commit kit worktree + app (when user asks)
- [ ] User decision: stray docs `Untitled-34`, `DocC`
- [ ] `docs/data-persistence.md` WAL statement stale (DELETE since 2026-07-26)

## Phosphor port — remediation (2026-10-05)

- [x] 3-reviewer regression audit; kb incident + root unattested-claims entries
- [x] Commit, push, PR #1 updated; origin/main merged (PR CLEAN)
- [x] Kit parity fixes on wxt-prompt `feat/abmex-tabs` (pushed, no PR)
- [x] App fixes: light default + theme setting, preview scroll, tokens, React parity, reduced motion
- [x] Harness retargeted; Playwright 7/1 skipped
- [x] Docker dev image builds (`**/node_modules` in .dockerignore); verified on spare port 15253
- [x] `mdeditor-frontend-dev-1` up on :5250 (fresh `pnpm docker:dev`, 2026-10-05 ~12:00); Excalidraw resolves
- [ ] Open an Excalidraw document in the browser once one exists (none in the live DB)
- [x] Mermaid dark/light + Settings theme select verified in browser (dev container)
- [x] Switcher Ctrl+K app-owned (kit `af16094`, app `0f425e3`)
- [ ] `ph-` prefix rename when the @abmex/themes extraction lands
- [x] Lean `@abmex/ui/tabs` imports (no root barrel in docdex)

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

---

_2026-10-05 (lane-d, append-only): generic lessons from this file promoted to master-kb: [[reference/patterns/verification-lessons-run-the-thing-identity-assertions-parity-specs]]; [[reference/patterns/working-tree-rewrite-hazards-stash-tracked-symlinks-and-recovery]]; [[reference/docker-desktop-dev-stack-gotchas-build-context-bind-mounts-proxies]] (Vite serve/preview); [[reference/patterns/content-type-plugin-registry-and-preview-embedding-patterns]] (import() interop). Local content above is unchanged._
