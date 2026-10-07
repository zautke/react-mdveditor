# CURRENT TASK STATE

## RESUME HERE — 2026-10-05 (~14:30): UI pass 2 implemented, UNCOMMITTED in two repos

- Plan: `~/.claude/plans/resilient-skipping-snail.md` (9 user directives; Fable-reviewed; final Fable conformance review pending at time of writing).
- Kit `feat/abmex-tabs` worktree, uncommitted, version **0.6.4**:
  - `mask-fade` utility (`src/styles/mask/`) plus `useOverflowEdges`;
  - folder tabs with flares, and paper/folder/page palette roles;
  - icon OrientationToggle, ButtonGroup, ThemeToggle (SMIL morph), ThemeTransitionSlider, theme controller and pre-paint script;
  - standalone `dist/phosphor/{mask,theme-transition}.css`;
  - react-hooks eslint plugin.
  - Vendored as `vendor/abmex-ui-0.6.4.tgz`; the dev container serves 0.6.4.
- App `feat/tabs-polish`, uncommitted:
  - paste bar removed;
  - `h-dvh` viewport, gutter removed;
  - EdgeCapsule;
  - toolbar regroup (ButtonGroup[↔ ↕ | ⌄], New, upload/download, ThemeToggle unless `system`, gear);
  - phone drawer (Radix Dialog) with Switcher kept;
  - theme via kit controller plus pre-paint (`vite.config.ts`);
  - activeDocId fallback;
  - **storage beacon now carries revision** (`src/lib/storage.ts` flushOnUnload) plus a test.
- Verified in the user's real Chrome (dedicated window HWND 5246538, `chrome-extension-ctl.ps1` plus `scratchpad/viewport-shot.ps1`):
  - widths 390 (150% zoom), 820, 1440, 1920;
  - light colours #f5f4ef / #efeae2 / #fcfaf2;
  - flare, edge fades, drawer;
  - dark cold-load paints dark at 350ms;
  - sun→moon.
  - Gates green: tsc, eslint 0, build, tests (the sidecar backup test is flaky).
- **NO PLAYWRIGHT, no headless, no iframe emulation** (user directive 2026-10-05).
- Side effects disclosed to the user:
  - `Untitled-34` was created by a stray automated click;
  - `DocC` was resurrected by a buffer reconcile;
  - the user's main window was resized and its tab switched, then restored.
- 2026-10-05 ~14:50: the final Fable review is done. The toolbar-below-lg fix is verified at 390 with the editor open. Final gates: tsc 0, eslint 0, test 0, build 0.
- Open: commit both repos (when asked); remove the stray docs (user decision); `data-persistence.md` says WAL (stale); `ph-` prefix rename.

## RESUME HERE — 2026-10-05 (~12:00): dev stack up on :5250; all lanes pushed

- mdeditor `feat/tabs-polish` @ `e7fb331` (pushed); PR #1 → main CLEAN/MERGEABLE.
- Kit: wxt-prompt `feat/abmex-tabs` @ `b448e26` (pushed, no PR — consolidation decision 5); vendored as `vendor/abmex-ui-0.5.0.tgz`.
- Dev stack: `mdeditor-frontend-dev-1` recreated fresh via `pnpm docker:dev` (compose watch running), healthy on :5250. Verified: localhost / 127.0.0.1 / [::1] / adagio.local all 200 and serve `src/lib/excalidraw-file.ts` with `@excalidraw/excalidraw` resolved; new Chrome tab at adagio.local:5250 — no Vite overlay, 33 tabs, Excalidraw module imports (5 exports).
- User's old Chrome tab on :5250 was frozen (CDP timeout) — needs hard reload/close. Excalidraw doc rendering itself not opened (would create a live document).
- Open: `ph-` prefix rename (waits for @abmex/themes extraction). Another session's uncommitted `src/components/ui/expand-toggle-button.tsx` — not ours, leave unstaged.
- Hazards: never `git stash`/`reset --hard`/`restore .` here (HEAD `.claude` is a dead macOS symlink). Closing a tab deletes a live document. Host `pnpm dev` and the dev container both want :5250.

## Previous: regressions remediated, committed, pushed; PR #1 MERGEABLE

- mdeditor `feat/tabs-polish` @ `20c3aac` (pushed), PR #1 → main CLEAN/MERGEABLE. origin/main merged (`988527f`).
- Kit: wxt-prompt `feat/abmex-tabs` @ `7fb00cc` (worktree `.worktrees/abmex-tabs`, based on PR #15 `633f3ea`), pushed, **no PR** (consolidation decision 5). `.env` `MDE_ABMEX_UI_PATH` points there; repack with `scripts/vendor-abmex-ui.{sh,ps1}`.
- Incident + per-item remediation ledger: kb `projects/mdeditor/incidents/incident-docdex-phosphor-port-functionality-loss-2026-10-05`.
- Verified: harness Playwright 7 passed / 1 skipped; docdex prod build in Chrome (light default, dark flip, preview scroll, arrows, wheel, rail, 0 errors); tsc -b 0, eslint 0, tests 70/70.
- Open: docker:dev rebuild with tarball; Mermaid dark + Settings theme select not clicked in browser; Switcher global Ctrl+K vs spec; `ph-` prefix rename (decision 2); root-barrel dev bloat. Old skins/variants intentionally not restored (new design).
- Do NOT test tab close against the live sidecar — it deletes real documents.


## RESUME HERE — 2026-10-04 (night): Phosphor tab system built in the org kit and wired into docdex; UNCOMMITTED in two repos

- **Org design system SSoT = Phosphor**, kit `@abmex/ui` in
  `C:/Users/me/dev/wxt-prompt/.worktrees/phosphor` (branch `feat/phosphor-design-system`,
  HEAD `3b16926`, unmerged). Values generated from `packages/ui/src/styles/phosphor/build/palette.py`.
  Docs: artifact https://claude.ai/artifact/8szg7SMSij28agSYsrV1Fr. See DESIGN.md (rewritten).
- **Kit (uncommitted, worktree):** `packages/ui/src/components/tabs/{Tabs,Switcher,Sortable}.tsx`
  — `Tabs` compound (SheetList / Rail / RailGroup / Tab{Label,Chip,Meta,Close} / Panel /
  OrientationToggle / Switcher), `@abmex/ui/components/tabs/Sortable` (dnd-kit optional peer),
  version 0.5.0, CHANGELOG, design-sync preview `.design-sync/previews/Tabs.tsx`.
  Built by Opus sub-agent `lane1-tabs` in 6m12s (23:02:20→23:08:32); I fixed Label overflow
  (`overflow-hidden text-ellipsis`). No HeroUI inside tabs/ (grep on dist = 0).
- **docdex (uncommitted, 28 files, +2056/−2077):** React 19.2.7, Tailwind 4.3.3, lucide 1.18;
  `typecheck` = `tsc -p tsconfig.app.json --noEmit` (old script checked 0 files);
  `src/styles/index.css` 1498→575 lines on the Phosphor shadcn adapter (Kiln tokens,
  `.dark`, tab tokens, `*{margin:0}` reset, `.mexican-*` gone); `@abmex/ui` consumed as
  `vendor/abmex-ui-0.5.0.tgz` (`file:`; Dockerfile `COPY vendor vendor`; compose watch
  rebuild on `./vendor`); `vite.config.ts` `resolve.dedupe` react (two Reacts = null
  dispatcher, blank page); `EditorWithProview.tsx` renders `Tabs` + `SortableSheetList`/
  `SortableRail` + `Tabs.Switcher` + `Tabs.OrientationToggle` in the toolbar;
  `userSettings.tabOrientation` persisted + control in SettingsDialog; new-tab split menu moved to
  `src/components/ui/new-tab-dropdown.tsx`; deleted `src/components/ui/tabs/`, `design-system/ui`
  tab-system, `MarkdownRenderer.tsx`, `MDRendererTW.tsx`, `AppTW.tsx`, `PoachedDemoApp.tsx`,
  `TabsDemoApp.tsx`, `@braisenly/design-tokens`.
- **Verified (vite preview :15252, claude-in-chrome):** Sheets + Rail render, toggle both ways,
  `aria-orientation` flips, Ctrl+K switcher (grouped, "32 open", filter), chips `MD` in Victor
  Mono, labels truncate, `.light` flips to bone paper, 0 console errors. `pnpm typecheck` 0,
  `pnpm lint` 0 warnings, `pnpm build` ✓, `pnpm test` 41+14 pass.
- **Not verified:** docker `pnpm docker:dev` rebuild with the vendored tarball; drag reorder;
  rename via double-click; design-sync push of the Tabs preview; mockup fidelity (agent did not
  open the .dc.html files — geometry from the plan text).
- **Next:** (1) user reviews visuals; (2) commit kit worktree (`feat(ui): Phosphor tabs family 0.5.0`)
  then docdex (`feat(tabs): Phosphor tab system via @abmex/ui`); (3) `pnpm docker:dev` + verify
  on :5250; (4) Step 4 sweep — remaining raw hex in Html/React/UrlPreview chrome,
  `.app-icon-button-transparent` oklch literals, `ring-white/30` etc.; (5) theme switch UI
  (dark default, `.light`); (6) largo audit still blocked on ssh auth.


_Compact resume point. Rewritten in place each refresh._
_Updated: 2026-10-04._

## Latest (2026-10-03/04) — typeset + tab-bar mockups

Branch `feat/tabs-polish` @ `134d6ec`. **Uncommitted** typeset work in the
working tree (6 src files + DESIGN.md), lint-clean, `pnpm test` green:

- `/impeccable typeset` on `src/`: rendered-markdown headings were 16px/400
  (identical to body) and lists had no bullets — Tailwind preflight wins over a
  renderer that only set inline hex borders. Fixed with a `.markdown-content`
  type ramp in `src/styles/index.css` (h1 30/700 → h6; 43rem measure; disc/
  circle lists; underlined terracotta links; token-based tables/blockquotes);
  inline hex styles deleted from `MarkdownRenderer_orig.tsx`. Ramp recorded in
  DESIGN.md ("Rendered Document Ramp"). Browser-verified via computed styles.
- Tab-bar replacement: 4 interactive mockups on a Design canvas,
  https://claude.ai/artifact/ARmmm8pYeKfRKW8EHexF34 — A Ledger (underline
  strip + All-docs menu), B Sheets (folder tabs), C Switcher (current doc +
  recents + Ctrl K jump list), D Index rail (vertical index). Recommendation:
  A + C's jump list. **Awaiting user pick.** Not render-verified.
- Parallel lane (not mine, uncommitted): `compose.dev.yml` watch sync +
  `pnpm docker:dev`, `scripts/docker-dev.test.mjs`,
  `docs/browser-runs/2026-10-02-docker-dev-watch/`.

## Where things stood (2026-10-01)

Persistence work of 2026-07-26 remains green and untouched. This session was
**design governance**, not persistence:

- `/impeccable init` — confirmed root PRODUCT.md current; recorded
  `"buildPath": "code"` in `.impeccable/config.json`.
- `/impeccable critique` on the app shell — dual-agent run (A: design review,
  B: detector). **Score 21/40.** Snapshot:
  `.impeccable/critique/2026-10-01T21-07-26Z__src-app-tsx.md`. User chose
  safety+feedback priority, all 5 issues in scope.
- TabSystem flagged by user as violating `concept/composable-compound-components`
  (CCC). Analysis + GLM 5.3 review produced a corrected refactor design.

### Critique priority issues (chosen, not yet run)

1. [P0] No undo on tab close (`handleDeleteTab`, EditorWithProview.tsx:700)
   → `/impeccable harden`
2. [P0] Silent file rejection (console.warn only,
   EditorWithProview.tsx:652-655) → `/impeccable clarify`
3. [P1] Persistence reassurance gap — no positive sync beat, buffer-full has no
   remedy (`persistence-status.tsx`) → `/impeccable onboard`
4. [P1] New-tab menu: 7 flat options, registry-driven → `/impeccable layout`
5. [P2] DESIGN.md self-violations (`ring-white/30`, raw palette status colors,
   lucide/feather split, `.mexican-*` legacy block) → `/impeccable polish`

### TabSystem CCC refactor (designed, not implemented)

God component (19 props, owns DnD/scroll/rename/announcements) violates
CCC-2/5/6. Target: atoms (Tab.Icon, Tab.Label w/ rename, Tab.CloseButton,
ScrollArrow, NewTabButton) + compounds (Tab, TabList w/ Arrow+NewTab slots,
SortableTabList for opt-in DnD, TabPanel w/ explicit value). Root Tabs: Radix
Root + memoized Context, controlled/uncontrolled, NO DnD ownership. Sharp edge:
`tabs` data-array prop is the core config-over-composition sin.

## Prior state (2026-07-26, still accurate)

Both stacks run simultaneously against one shared database — prod nginx
`:5200`, dev vite `:5250`, db-sidecar `127.0.0.1:15280` (single persistence
source). Optimistic concurrency (`meta.revision` → `409 stale_revision`) fixed
the actual document-loss mechanism. `pnpm test` 49/49,
`verify-persistence.sh` 16/16.

## Resume point

Next actions, in priority order:
0. User picks a tab-bar direction (A/B/C/D) from the canvas → implement it in
   the CCC refactor (item 3), not on the current god component. Commit the
   typeset diff first (separate commit from the docker-dev-watch lane).
   Then `/impeccable layout` for the `* { margin:0; padding:0 }` reset bug.
1. Run `/impeccable harden` for tab-close undo (P0).
2. Then clarify (file-rejection toasts) → onboard (persistence reassurance) →
   layout (new-tab menu grouping) → polish (token sweep).
3. Separately designed: TabSystem CCC refactor (above) — a structural
   modernization orthogonal to the critique fixes.
4. Still open from before: surface `useSidecarStatus()` in UI (zero consumers);
   CI (deferred by decision); detector defect `impeccable.cmd:62`
   exit-code swallow.

## Environment

Host is `adagio`. `pnpm`. Zero-tolerance lint. `make both-up` starts prod + dev
together; `make stack-down` is the only target that stops the shared sidecars.
