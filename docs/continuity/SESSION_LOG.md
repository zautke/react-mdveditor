# SESSION LOG

_Newest-first running handoff log._

## 2026-10-13 — Version policy, session protocol, INC-2026-10-001, incident parent

- **Version policy:** the user confirmed that a minor bump resets PATCH and BUILD, and that minor bumps get no changeset entry. Qualifiers were removed from the repo protocol (`8815bb5`), the kb org policy and mirror, global memory, and project memory.
- **Session protocol S001:** new kb hub `protocols/session/session-protocols-readme-hub-index`, with S001 = clean slate, commit pending work, worktree off `development`, `<cc-type>/<slug>` branch, draft PR, auto-push.
  - Two mover agents went idle and their reports arrived late. Agent A moved the per-host shell protocol in as S002.
  - The user later confirmed S003 (adagio right-half windows), S004 (verification-artifact cleanup) and S005 (monitor every subagent). All three were registered in place with two-way links.
  - The root-index append first created a stub at the wrong path; it was deleted, and the real index is `indices/index-agent-kb`.
- **INC-2026-10-001:**
  - 12:19Z: the user reported 5250 down, with the error `Docker Desktop is unable to start` and the `docker-desktop` WSL distro stopped.
  - 12:20Z: Docker Desktop was force-restarted, and the engine (29.5.3) came up in 23 s.
  - All 21 containers returned via `restart: unless-stopped`. 5250 answered 200, and Chrome loaded the app with zero console errors.
  - RCA agent: Windows Update installed WSL 3.0.3.0 at 11:05–11:12Z. Docker recovery hit `WSL update required`, chose `Continue` and never retried. The log-measured engine-down time was about 69 minutes before detection.
  - Correction: adagio runs on MDT, UTC−6. The timeline first used UTC−7.
  - Permafix agent: the `DockerWatchdog` Scheduled Task, with a 1-min repeat, a logon trigger, and SCM 7045 and WU 19 event triggers. It has a WSL-ready gate and backoff. It is committed via zautke/dot-agents#18 (draft).
- **User scales:** severity 1 low, 2 medium, 3 high, 4 severe, 5 catastrophic. Resolution 1 means not resolved, 5 means closed completely. The user rated this incident SEV-5 / RES-5 ("textbook perfect 5").
- **Incident parent:**
  - The README hub and the run ledger were created in `incident/`, together with the STAR runbook format and the metadata schema.
  - The first curation fan-out was cancelled on user direction ("do NOT move"). Batch C's 3 moves and 1 copy were reverted, and no permalinks changed.
  - The re-run used 3 curators plus a follow-up. 32 incidents and 3 ledgers are registered in place, with bidirectional relations and `incident` / `sev-N` / `res-N` tags. A broken ollama link was fixed in 4 notes.

## 2026-10-12 — React Preview MessageBubble fix and branch/worktree audit

- User corrected an earlier false claim: local dev on `:5250` contains the latest React Preview MessageBubble subpath fix. Verified live GETs at `https://127.0.0.1:5250/src/lib/react-preview/import-parser.ts` (HTTP 200, 6,290 bytes) and `/src/components/markdown/ReactPreview.tsx` (HTTP 200, 73,328 bytes). Parser preserves full bare specifiers; ReactPreview resolves via the module sidecar. Commit `c75146f0bdd3baa8a41315ed4cce4588774a6803` includes a regression test. This proves served source behavior, not exact image SHA or rendered-browser behavior.
- Audited all local refs/remotes and the registered worktree; exact descending top-20 commit list and contents are in [`BRANCH_WORKTREE_ARCHAEOLOGY_2026-10-12.md`](../../BRANCH_WORKTREE_ARCHAEOLOGY_2026-10-12.md). `main` and `development` both remain at `f435cbdf`; PR #1 is open against main at remote head `9a2ffbc`; code commit `c75146f` plus audit documentation commit remain unpushed (branch two commits ahead of origin).
- Two read-only review agents checked the submitted report. History review caught and corrected commit #13/#17 stats, merge #15 first-parent delta, `feat/media-copy-snapshot` deletion-safety classification, and dirty `.claude` wording. Runtime review independently confirmed source/test evidence and the unproved image-SHA limit. Final review found no further inconsistency.
- Six stale local refs are reachable elsewhere; `fix/react-doc-imports-adagio` has two unique commits; orphan `f847536a` has significant continuity differences and must be retained for review. No branch/ref/worktree/remote mutation ran. Preserved `.claude` deletion and 17 untracked agent/config directories.
- KB prime path check: `agent-kb/indices/index-agent-kb` did not resolve; canonical root hub is `indices/index-agent-kb`. `agent-kb/instructions/agentic-living-document-playbook` did not resolve; migrated concept is `concept/agentic-living-document-playbook`. The May 27 coverage audit still lists that playbook as missing, conflicting with the current direct read. DocMunch connector was unavailable; continuity/report Markdown was read directly after canonical-path check.
- Canonical KB note [[projects/mdeditor/reviews/mdeditor-branch-and-worktree-archaeology-audit-2026-10-12]]: full read-back verified with all 20 commit rows, audit findings, reviewer corrections, project/session links, and R-07 dedup outcome. Status is tentative. `schema_validate` returned “No schema found for type entity.” Neo4j SSoT ports 5604/5605 reachable; HTTP transaction smoke query `RETURN 1 AS ok` returned ok=1. No projection/rebuild ran: no local cypher-shell or mirror script; existing project hub has date-only `created_at`, linked session has no `created_at`, so projector refused typed-node mapping. Separate reflection note was withheld after G-4 found high-similarity candidates; per user instruction, its gate outcome was appended to audit note.

## 2026-10-05 (~13:00-14:30) — UI pass 2: nine directives

- kb-primed. Three explorers ran, then the plan. The Fable reviewer returned NEEDS CHANGES; all fixes were folded in.
- Lanes:
  - K (kit 0.6.0→0.6.2): lane-k1, lane-k2.
  - A (app): lane-a.
  - D (docs/kb): lane-d. 13 kb notes created, 12 updated, pointers on 28 docs.
- Lead fixes:
  - ThemeToggle focus loss (0.6.3);
  - rail meta indent (0.6.4);
  - phone drawer dropping the Switcher (lane-a fixed);
  - unload beacon without revision, a latent stale-tab overwrite (`storage.ts` plus test).
- User: "STOP USING PLAYWRIGHT". The headless chrome-devtools Chrome was killed, then:
  - the docs and kb protocol got a dated correction;
  - memory `no-playwright.md` was added;
  - lanes were told to stop iframe emulation.
- Incidents:
  - lane-a resized the user's main Chrome window (the claude-in-chrome group lives in it);
  - lead Ctrl+9 switched the user's tab;
  - both restored.
  - A dedicated window was then used for all sizing.

## 2026-10-05 (~11:30-12:00) — Excalidraw overlay on :5250; dev stack rebuilt

- User screenshot: Vite `Failed to resolve import "@excalidraw/excalidraw" from src/lib/excalidraw-file.ts` at `/app/...` (container).
- Dependency is declared (`package.json:29`), in the lockfile importer and installed in the new image; a spare-port run (15253) resolved it. Most likely cause (unverified — container gone): the old `mdeditor-frontend-dev-1`, built 9 days earlier without Excalidraw, kept receiving merged `src` via compose watch.
- Per user: cleared :5250 (stopped compose watch, removed container → 0 listeners; `wslrelay`/WSL proxy entries were Docker Desktop forwarders for the same container), fresh `pnpm docker:dev`. All four loopback origins + adagio.local serve the module; new Chrome tab clean. Old tab frozen.

## 2026-10-05 (late morning) — open items closed; .claude incident

- Kit `af16094` (consumer-owned Switcher shortcut, `./tabs` export), `b448e26` (aria-keyshortcuts regex had 0x08 bytes). App `0f425e3`, `a59ab5a`.
- docker:dev: fixed `**/node_modules`; image builds; :5250 held by another session's host dev server, so verified via `compose run -p 15253:5250`.
- Accidental `git stash --keep-index` wiped `.claude` (HEAD symlink); restored from shadow copy 03:03. kb incident updated.

## 2026-10-05 — Regression audit, incident, fix, merge, push

- 3 Opus reviewers (enforced gate) found 41 regressions + 1 governance defect in the uncommitted Phosphor port; kb incident note + 5 entries in the root unattested-claims report.
- Committed in 4 groups, pushed, updated PR #1. User: keep the new, fix it; kit on new branch off PR #15; light default + switch; merge main.
- 2 Opus kit agents fixed Tabs.tsx (15 items) and Sortable.tsx (7 items) in 14 and 4 measured minutes. Inline: merge of main (tab-system extraction dropped, Excalidraw/onContentChange kept), theme infra, preview tokens, React CDN parity, reduced motion, deps cleanup, vendor scripts, NewTabDropdown → `@braisenly/ui/new-tab-dropdown`, harness retarget.
- Real-browser runs found 4 bugs static review missed (SSR dnd id, rename-Enter drag, ghost duplicate id, arrows never shown) — all fixed.

## 2026-10-04 (night) — Phosphor: tab system in the org kit, docdex ported

- User picked B + D with a toggle, C as a toolbar caret; then redirected: build it in the
  org design system and import. Found Phosphor (not in mdeditor; wxt-prompt phosphor
  worktree, `@abmex/ui`). Plan at `~/.claude/plans/resilient-skipping-snail.md`.
- Branch sync: mdeditor `main` bff3fed→f435cbd, `development` ee4ffec→f435cbd; wxt-prompt
  `main` c1e9573→63c22c3. 7 local mdeditor branches have gone upstreams (not deleted).
- Lane 1 (Opus sub-agent, 25-min gate, finished 6m12s): tabs family in the kit, 0.5.0.
- Lane 2 inline: React 19 bump (fixed `useRef()` arg, unused React imports), stylesheet
  rewired to the Phosphor shadcn adapter, kit linked → blank page (`Cannot read properties of
  null (reading 'useContext')` = duplicate React from the linked package's node_modules) →
  `resolve.dedupe`; switched to vendored tarball for Docker; wired Tabs; browser-verified
  Sheets/Rail/toggle/Ctrl+K/light on a static `vite preview :15252`.
- Nothing committed in either repo.


## 2026-10-03/04 — `/impeccable typeset` + tab-bar mockups

- **Typeset target:** editor app `src/` (user choice). Browser evidence before:
  markdown h1/h2/h3 computed 16px/400 = body; `ul` `list-style: none`.
  Cause: Tailwind preflight; live renderer `MarkdownRenderer_orig.tsx` set only
  inline hex borders/colours, never sizes.
- **Fix:** `.markdown-content` ramp in `src/styles/index.css` (unlayered, so it
  beats preflight); inline styles deleted from renderer; textarea
  `leading-relaxed caret-primary`; preview badges 10.4px → 12px. After:
  h1 30/700, h2 24/700, h3 20/600, body 16/1.6, measure 688px, bullets back.
  Light + dark screenshots checked.
- **Verification:** eslint `--max-warnings=0` on changed tsx clean;
  `pnpm test` 41 + 12 pass (first run flaked once on a db-sidecar
  "backup written" assertion, unrelated; rerun green). `tsc` printed nothing —
  not confirmed it checked files. Narrow viewport not checked.
- **Incident:** PowerShell bulk replace corrupted `UrlPreview.tsx` (`@(@(a,b))`
  flattened → every `t` became `e`). File was clean at HEAD; restored with
  `git checkout`, edit redone with Edit tool. Final diff 1 line.
- **Dev container:** `mdeditor-frontend-dev-1` had no source bind, so edits were
  `docker cp`'d in for verification (ephemeral). The parallel docker-dev-watch
  lane (`pnpm docker:dev`, compose `watch` sync) addresses this properly.
- **Tab-bar mockups:** user asked for 4 replacements of the current capsule bar.
  Design canvas https://claude.ai/artifact/ARmmm8pYeKfRKW8EHexF34 —
  A Ledger, B Sheets, C Switcher, D Index rail; all interactive, real tab
  names, docdex tokens. Recommended A + C's Ctrl K jump list. Not
  render-verified (canvas type forbids unrequested verification).
- Nothing committed this session.

## 2026-10-01 — Impeccable init + dual-agent critique + TabSystem CCC analysis

- **`/impeccable init`** — Target `design-system/ui` (inherits root PRODUCT.md +
  DESIGN.md). Existing PRODUCT.md confirmed current by user; untouched. Recorded
  `"buildPath": "code"` (code-first) to `.impeccable/config.json`.
- **`/impeccable critique` src/App.tsx** — First run for slug `src-app-tsx`,
  dual-agent (A design review, B detector evidence, isolated). **Score 21/40.
  Weak where Operate tools must be strong: control, efficiency, recovery.**
  Snapshot: `.impeccable/critique/2026-10-01T21-07-26Z__src-app-tsx.md`.
  - User priorities: safety+feedback first; all 5 issues in scope.
  - P0 no tab-close undo; P0 silent file rejection; P1 persistence reassurance;
    P1 new-tab menu (7 flat options); P2 DESIGN.md self-violations.
  - Detector: 114 findings, large demo-fixture/string-literal noise tail.
    Actionable core = legacy `.mexican-*` hex block + undocumented inline styles
    in 3 preview components. **Detector defect found: `impeccable.cmd:62` bare
    `exit /b` swallows exit code — 114 findings exited 0.**
- **TabSystem CCC violation** — user screenshotted the tab bar, flagged violation
  of `concept/composable-compound-components`. My analysis + GLM 5.3 review:
  - Stand: CCC-2 (root reaches into delegable internals), CCC-5 (parts
    file-internal, unexported, unforkable), CCC-6 (placement arbitration props).
  - Withdraw CCC-1 (TabSystem not labeled atom) and CCC-4 (cva variants are
    config-through-props, not subtype/inheritance).
  - **Sharpest correction (GLM): the `tabs` data-array prop + 12 behavioral
    props is the core config-over-composition sin — the close-button props are
    symptoms.**
  - Corrected refactor design: atoms (Tab.Icon, Tab.Label absorbing rename,
    Tab.CloseButton, ScrollArrow, NewTabButton); compounds (Tab, TabList with
    Arrow+NewTab slots, SortableTabList for opt-in DnD, TabPanel w/ explicit
    `value`); root Tabs = Radix Root + memoized Context, controlled/uncontrolled,
    no DnD ownership. Reviewer gaps to honor: per-tab `value` identity, per-part
    forwardRef, classNames slot keep-or-kill, demo-app migration plan.
- **KB write** — session note at
  `projects/mdeditor/session-2026-10-01-impeccable-init-critique-tabsystem-ccc`
  (master-kb). Linked from canonical `indices/index-agent-kb`.
  - **Incident:** `edit_note` with `operation: append` against the wrong
    identifier (`agent-kb/indices/index-agent-kb`) materialized a fresh minimal
    note rather than erroring — a near-miss of overwriting a KB index. Caught
    because the canonical index lives at `indices/index-agent-kb` and is intact.
    Deleted the materialized dupe. Lesson logged in INSTRUCTIONAL_INSIGHTS.

## 2026-07-26 — Persistence hardening: found and fixed live document loss

- **Both stacks up together for the first time.** prod (`5200`, nginx) and dev
  (`5250`, vite) now run side by side in one Compose project against a single
  `db-sidecar`. Proven, not assumed: both origins return an identical
  `instanceId` **and** `dbFileId` (host inode) from `/api/db/health`.
- **Root-caused the document loss. It is not a durability failure** —
  `synchronous=FULL`, `integrity_check=ok`, and the database survives SIGKILL
  with no orphaned journal. The loss is a **stale whole-array overwrite**:
  persisting `documents` is DELETE-then-INSERT and the existing guard only
  rejects an *empty* payload, so a client holding an outdated 11-document view
  silently deletes a 12th. Caught live — every row carried the same
  `updated_at`, written by a browser tab 13 s before a restart, destroying a
  document written seconds earlier.
- **Fix: optimistic concurrency.** `meta.revision` bumps on every documents
  write; `GET /state` returns `__revision`; the client echoes it on PUT; a
  mismatch is `409 stale_revision`, which routes into the re-read-and-merge
  reconcile path that already existed.
- **Four live defects that only running the containers could reveal:**
  1. `nginx.conf` used `location /api/db` (no trailing slash) with
     `proxy_pass .../`, so `/api/db/state` arrived at the sidecar as `//state`
     → 404. **Prod persistence was permanently offline, silently.**
  2. `frontend-dev` crash-looped: `pnpm dev` front-runs `scripts/adagio-dev.mjs`,
     a host-only supervisor that refuses any hostname but `adagio`. The
     container now runs `pnpm exec vite` directly.
  3. `vite.config.ts` merged `.env` *over* `process.env`, so the baked-in
     host-shaped `.env` overrode compose's container values. Precedence flipped.
  4. Dev TLS pointed at host Windows paths; the cert dir is now bind-mounted
     read-only at `/certs`.
- **The backup safety net did not exist.** `backup.ts` wrote snapshots to
  `/data/backups` while only the `.db` **file** was bind-mounted, so all ten
  snapshots lived in the container's writable layer and any recreate destroyed
  them. Rescued to the host first, then switched the mount to the directory.
- **Frontend loss vectors fixed:** the first-run placeholder no longer hard-codes
  `doc-1` and is not buffered until touched; merged state is re-adopted off a
  storage revision instead of a status edge that never fired; tombstones are
  offline-only and purged on hydrate; the unload flush no longer depends on
  `visibilityState`.
- **Tests: 0 → 41 persistence tests**, all `node --test`, no new dependencies.
  `db-schema.test.mjs` was orphaned (bare top-level asserts, wired to nothing)
  and is now `node:test` cases inside `pnpm test`. New suites: `state-http`,
  `durability` (SIGKILL round trip), `src/lib/storage.test.mjs`. Plus
  `scripts/verify-persistence.sh` — 16/16 green end-to-end across both stacks.
- **Branch audit:** all seven persistence branches were fully absorbed or
  deliberately superseded — nothing to merge. Archived as `archive/*` tags
  (pushed to origin) and deleted local + remote. `main` and `development`
  deliberately excluded.
- Commits `79a0465`, `f63ad35`; pushed.

## 2026-07-24 — 2nd continuity refresh; caught committed `.env.backup`

- Ran `/continuity` again. Location check clean (set under `docs/continuity/`,
  root clean). HEAD had advanced to `f847536 docs: continuity` — the 1st
  refresh's files were committed.
- **Finding:** `f847536` also committed `.env.backup-20260712212304` (a `.env`
  backup, not in `.gitignore`), swept in by a broad `git add`. It is
  **unpushed** (origin at `2795e44`, local ahead 1) → never left the machine, no
  secret exposure. Flagged for removal + gitignore before any push; not touching
  git history unprompted. See CURRENT_TASK_STATE / TASKS / REMEMBER.

## 2026-07-24 — Copy image/base64/source + iterations; continuity refresh

- Built copy-to-clipboard feature on new branch `feat/media-copy-snapshot`
  (off `feat/modal-diagram-zoom-pan`). Three decoupled layers:
  `media-capture.ts` (native SVG→PNG hot path + lazy `@zumer/snapdom` fallback,
  separate 46 KB-gzip chunk), `use-media-clipboard.ts` (headless status
  machine), `copy-icon-button.tsx` (presentational Copy→✓ morph). Commit
  `26218de`.
- Preceded by a 3-agent web-research team (web-search / Context7 / GitHub
  code-search), each returning 2 SOTA solutions. Convergent verdict: native
  primary + snapDOM fallback; image clipboard write is native
  `ClipboardItem(Promise<Blob>)` (Safari user-gesture); only `image/png` on the
  clipboard; secure context required.
- Iterations (commit `2795e44`): tuned base64 icon `Braces`→`Binary`; extended
  copy buttons to markdown images/videos (migrated off dead `copyLabel`/`onCopy`
  to `sourceText`=URL + `sourceLabel`); added `sonner` toasts via a decoupled
  `onResult(kind, ok)` callback; `<Toaster>` mounted in `main.tsx`.
- Verified live via Claude-in-Chrome (adagio.local:5250, computer-use): all
  three buttons morph to green ✓; "Source copied to clipboard" toast; Binary
  icon; copy-image resolves (snapDOM fallback fires for Mermaid foreignObject).
- Observed issue: snapDOM freezes the renderer ~30 s capturing the very large
  turn-flow Mermaid diagram. Attempted to measure its real element count — could
  not (renderer frozen). The "5000-node" figure is an unverified estimate.
- Both branches pushed to `origin`. Ran `/continuity`: created
  `docs/continuity/`, archived stale root docs (`PLANNING.md`, `TASKS.md`,
  `SESSION_HISTORY.md`, `HANDOFF.md`) under `docs/continuity/_archive/`, wrote
  the canonical six.

## 2026-07-23/24 — Modal diagram zoom + drag

- Branch `feat/modal-diagram-zoom-pan`. Added `react-zoom-pan-pinch@4` viewport
  to the expanded media modal (`MediaZoomViewport.tsx`). Rewired orphaned
  `__viewport*` CSS from the rewound April attempt. Commit `1a2bf4a`.
- Refined to spec (`d34de69`): replaced the library's zoom handlers with a
  controlled **exponential** model — wheel `scale*exp(-deltaY·k)`, buttons
  ×1.25/÷1.25 (exact inverses = symmetric curved zoom); live % via
  `useTransformComponent` (the `onTransformed` prop only fires on transform-end,
  so the readout was stuck); range 1%–5000%; middle-click reset; viewport fills
  modal with `overflow:hidden` (clip during pan).
- Verified live: symmetric zoom 100→244→…→5000% pinned at cap, clipped at
  extreme zoom, reset → 100%. Wheel + middle-click share the same
  `setTransform` code path but can't be driven by the Chrome extension
  (`scroll` gesture emits no DOM wheel; no middle-click primitive).

## Earlier (archived)

See `docs/continuity/_archive/` (`HANDOFF.md`, `SESSION_HISTORY.md`,
`PLANNING.md`, `TASKS.md`) for the April 2026 media-zoom incident and prior
history. Key durable facts extracted into REMEMBER.md.

---

_2026-10-05 (lane-d, append-only): generic lessons from this file promoted to master-kb: [[reference/tools/interactive-ui-library-quirks-dnd-kit-radix-tabs-react-zoom-pan-pinch]]; [[reference/patterns/whole-array-sync-needs-a-revision-not-a-size-check]] (client loss vectors). Local content above is unchanged._
