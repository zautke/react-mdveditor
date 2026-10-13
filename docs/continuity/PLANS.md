# PLANS

_Source of truth for goals/phases. Rewritten in place; supersede stale facts._
_Last refreshed: 2026-10-13._

## Current checkpoint — 2026-10-13

- **Goal:** ship the React-preview stack (module-sidecar, Tailwind in previews, pnpm batched installs) through `development` to `main` under the new org release rules.
  - The work is stacked as PR #4, then PR #5 on top of it. PR #3 (salvage) is independent.
  - `main` and `development` = `539e9ff`. `feat/preview-tailwind` = `8815bb5`.
- **Release protocol** (`docs/protocols/RELEASE_PROTOCOL.md`, mandatory):
  - containers healthy first;
  - live click/type proof in Chrome profile 2;
  - console gate;
  - kb run ledger;
  - registered metrics reported (M001, cold render time; bands 15/30/60 s; report-only);
  - no merge before the bots post.
- **Org version policy:**
  - Version format is `MAJOR.MINOR.PATCH.BUILD-<branch>`.
  - BUILD +1 on every commit.
  - PATCH bumps only on a merge into `development`. It resets BUILD to 0, needs a `changeset.md` entry, and gets a `v` tag pushed.
  - MINOR bumps on `development` → `main`. It resets PATCH and BUILD to 0, is tagged and pushed, and needs no changeset entry.
  - `package.json` mirrors the deployed version in full.
  - Planned: a 100 % E2E + cross-concern battery gates `main`.
- **Session protocol S001:**
  - Start each session from a clean slate.
  - Commit uncommitted work immediately.
  - Do feature work in a worktree off `development`, on a `<cc-type>/<slug>` branch.
  - Open a draft PR and push every commit.
  - kb hub: `protocols/session/session-protocols-readme-hub-index`.
- **Ops rule:** adagio Docker must never be down. An outage is SEV-4/5; the whole engine down is SEV-5. `DockerWatchdog` is now the permanent control (INC-2026-10-001).
- **RDX v1.1.0:** the React doctype exercise is frozen. Fixtures 01–03 are hash-tested in `test_samples/react-doctype-exercise/`. Extend with 04+, and never modify the base.

## Historical checkpoint — 2026-10-12 (superseded by 2026-10-13)

- The React Preview MessageBubble npm-subpath fix is committed locally as `c75146f0bdd3baa8a41315ed4cce4588774a6803` on `feat/tabs-polish`.
- Live GETs from `https://127.0.0.1:5250` returned the transformed `import-parser.ts` and `ReactPreview.tsx`; parser preserves full package subpaths and ReactPreview resolves them through the module sidecar. The regression test is in the commit.
- This proves the dev server serves the fix's source behavior. No app render/test ran in this audit; image revision remains unproved because no app-source SHA is exposed.
- `main` and `development` both remain at `f435cbdf229180ffb09d47f0ccbebafe8d1477f9`. PR #1 remains open against `main`, remote head `9a2ffbc737639802768235577c1afae70fc82562`; local `c75146f` is unpushed. Shipping this fix to those branches needs PR integration, which this audit did not perform.
- Complete inventory and evidence: [`BRANCH_WORKTREE_ARCHAEOLOGY_2026-10-12.md`](../../BRANCH_WORKTREE_ARCHAEOLOGY_2026-10-12.md). One registered worktree; preserve current branch/worktree. Six stale local refs are reachable elsewhere; `fix/react-doc-imports-adagio` has unique commits and orphan `f847536a` has significant continuity changes, so retain both for review.
- Canonical KB audit note: [[projects/mdeditor/reviews/mdeditor-branch-and-worktree-archaeology-audit-2026-10-12]]. It includes the complete commit inventory, reviewer corrections, KB bootstrap discrepancies, and unresolved schema/mirror limits.
- KB mirror check remains unresolved: Neo4j HTTP smoke query passed, but no note projection ran. The live entity schema has no registered validator, and existing project/session timestamp fields do not meet typed-node requirements. Audit note stays tentative.
- Audit made no ref/worktree/remote changes. Preserve the tracked `.claude` symlink deletion and 17 untracked agent/config directories; never sweep them into cleanup.

## Historical plan snapshot — 2026-10-05 (superseded by checkpoint above)

## Current goal at 2026-10-05

- 2026-10-05: UI pass 2. The plan is `~/.claude/plans/resilient-skipping-snail.md`. The kit is at 0.6.4 with masks, folder tabs, theme toggle family and button group. The app has the toolbar regroup, phone drawer, capsule and viewport fill. Everything is uncommitted.

**Port docdex onto the org design system (Phosphor, `@abmex/ui`).** The tab system is
the first module: built in the kit, imported here (2026-10-04, uncommitted). The rest of
the chrome follows in the Step 4 sweep. Supersedes the "Kiln Workbench" DESIGN.md and
the in-repo TabSystem CCC refactor (phase 4): the kit's `Tabs` compound IS that refactor.

Previous goal (design governance, critique fixes) stays open underneath; the five
critique issues are unchanged and now land on Phosphor parts.


**Design governance pass: fix the critique's 5 priority issues and execute the
TabSystem CCC refactor.** The persistence layer is correct and tested (2026-07-26);
this cycle is about the chrome around it breaking the product's own promises
(tab close with no undo, silent file rejection, invisible healthy sync state)
and the tab system violating the CCC composability directive.

Previous goal (complete 2026-07-26): **stop losing documents** — optimistic
concurrency + both stacks on one shared db-sidecar. See `_archive` and prior
phase notes below.

## Historical phases (status snapshot 2026-10-05)

1. **Persistence: stand stacks, find loss mechanism, fix, safety net, tests** —
   ALL DONE (2026-07-26). Optimistic concurrency (`meta.revision` →
   `409 stale_revision`), directory bind, 49 tests + 16 e2e assertions.
2. **Critique** — DONE (2026-10-01). Dual-agent `/impeccable critique` of the
   app shell scored 21/40; five priority issues identified and user-prioritized
   (safety+feedback first).
3. **Critique fixes** — OPEN. `/impeccable harden` (tab-close undo) →
   `clarify` (file-rejection toasts) → `onboard` (persistence reassurance) →
   `layout` (new-tab menu grouping) → `polish` (token sweep). User approved all 5.
4. **TabSystem CCC refactor** — DESIGNED, not implemented. Replace the 19-prop
   god component with dot-notation compound composition per
   `concept/composable-compound-components`. See CURRENT_TASK_STATE.md.
4a. **Typography** — DONE in working tree (2026-10-03), uncommitted.
    Rendered-document ramp; see DESIGN.md.
4b. **Tab-bar visual replacement** — DONE in working tree (2026-10-04): B Sheets + D Rail
    with toggle, C Switcher as toolbar caret, all as `@abmex/ui` `Tabs` parts. Uncommitted.
4c. **Phosphor port** — remediated 2026-10-05 (see TASKS); dev container verified on :5250. Remaining: `ph-` rename (blocked on extraction). Done: React 19.2, stylesheet on the shadcn adapter,
    kit vendored (`vendor/abmex-ui-0.5.0.tgz`), tabs wired. Open: docker rebuild verify,
    Step 4 colour sweep, theme switch, commits in both repos. See TASKS.md.
5. **CI** — deferred by decision ("tag for downstream"); all 49 tests are
   hermetic and CI-ready.

## Current facts at 2026-10-05 (superseded)

- HEAD `134d6ec` on `feat/tabs-polish` (2026-10-05); working tree carries uncommitted
  typeset + docker-dev-watch + Phosphor-port changes (28 files). `main`/`development`
  fast-forwarded to `f435cbd`.
- Org DS kit: `C:/Users/me/dev/wxt-prompt/.worktrees/phosphor` `feat/phosphor-design-system`
  HEAD `3b16926` + uncommitted tabs family (0.5.0).
- React 19.2.7, Tailwind 4.3.3. `pnpm typecheck` = `tsc -p tsconfig.app.json --noEmit`.
- One `db-sidecar` serves both stacks; verified by matching `instanceId` and
  host inode `dbFileId`.
- Database: `${MDE_DB_DIR}/${MDE_DB_FILENAME}` =
  `C:/Users/me/AppData/Local/mdeditor/data/mdeditor.db`, directory-bound at
  `/data`. Snapshots in `data/backups/` on the host.
- `journal_mode=DELETE`, `synchronous=FULL` — asserted by test.
- Test surface: `pnpm test` (49), `bash scripts/verify-persistence.sh` (16).
- Branch state: all absorbed persistence branches archived as `archive/*` tags
  on origin and deleted. `main` and `development` untouched.

## Non-goals

- Keeping a docdex-local palette. DESIGN.md points at Phosphor; values are generated in
  the kit's `palette.py`.
- A `link:` to the sibling kit repo in `package.json` — outside the Docker build context.

- **Switching SQLite to WAL.** Its `-shm` mmap is what breaks over a Docker
  Desktop bind mount. There is a test pinning `DELETE`.
- Adding a second test runner or a DOM test environment — `storage.ts` resolves
  `fetch`/`localStorage` off the global at call time, so `node --test` with
  global stubs covers it with zero dependencies.
- Env-indirecting container-internal paths — only the host side of a bind is
  configuration.
- Reintroducing GSAP or `@panzoom/panzoom` (the April 2026 rewrite that
  destabilised the app; fully rewound — see REMEMBER.md).

---

_2026-10-05 (lane-d, append-only): generic lessons from this file promoted to master-kb: [[reference/patterns/verification-lessons-run-the-thing-identity-assertions-parity-specs]] (no DOM test env). Local content above is unchanged._
