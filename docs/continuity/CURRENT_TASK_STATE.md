# CURRENT TASK STATE

## Resume — 2026-11-17 ~02:20Z: 1.1.0 released

- **Released.** PR #8 merged into `development` as `9948fbf`, tag `v1.1.0` (doctype plugin contract v2, storage merge rewrite with per-tab slots, INC-2026-11-10 fix). PR #7 closed as superseded. `package.json` is `1.1.0`; `changeset.md` is folded into `CHANGELOG.md`.
- **Containers.** All five run the main checkout `C:\Users\me\dev\mdeditor` (`development` at `9948fbf`), healthy. 5250 is https; 5200 is plain http. The DockerWatchdog stack config points at the main checkout again.
- **Data.** Byte-identical to `C:\Users\me\AppData\Local\mdeditor\incidents\INC-2026-11-10\baseline-4266.json` (U+FFFD 8249), active document `doc-1793256858478-5` ("merlyn-astra#5"). Compare tool: `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\tools\dbcmp.mjs`.
- **Evidence.**
  - Storage fix: independent Opus review, four rounds, PASS at `8aa32a0`; live two-tab proof in `docs/browser-runs/2026-11-16-empirical-live-csv-cm6/run.md`.
  - Spec `docs/document-type-plugin-api.md`: review round 19 at `9cccb5d` scored 91 / 92 / 92 (bar: each at least 90). Verbatim kb copy at `1672743`: `projects/mdeditor/doctype/document-type-plugin-api-v2-verbatim`.
  - Post-merge live run `docs/browser-runs/2026-11-16-post-merge-cold-load/run.md`: cold load, 2000-line UTF-8 round trip (SHA-256 equal, U+FFFD 0), single-line Mermaid, in-page preview links, 5200 and 5250 on one database: all PASS.
  - Codex review of PR #8: two P2 findings, both fixed in `d29b6fd` before the merge.
- **Open.**
  - "Download file" (Save): under automated input Chrome rejects `showSaveFilePicker` with `AbortError` for every confirmed save, the same as a cancel, so no file is written (all kinds). Not established whether a hand-driven save is affected; the user was asked to try one. The handler now logs `[FileSave] No file chosen: <message>` and falls back to a download when a write to a chosen file fails.
  - Cosmetic, from the post-merge run: in a browser window resized right after launch, the HTML preview frame stayed about 200 px tall until a reload.
  - Every documents PUT takes 2.2–2.7 s: the whole list (about 3.8 MB) is sent on each save.
  - Docker Desktop was unstable on 2026-11-15/16 (kb incident `INC-2026-11-009`; another session moved the Docker disk image to X: on 2026-11-16).
  - User priorities 2 (directory-tree renderer, worktree `directory-tree`) and 3 (release-format cleanup): not started.
- **Worktrees that can go.** `doctype-plugin-hardening` (merged; holds the untracked screenshots of the live runs, mirrored under `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\browser-runs\`), `doctype-plugin-public-api` (PR #7, closed), `emp-live-csv-cm6` (scratch plugin files, copy in `session-02c8a0e9\emp-live-csv-cm6-files\`). Not removed yet.
## Resume — 2026-11-16 ~23:20Z: storage per-tab slots done; CSV + CM6 live gate running

- **Branch.** `fix/doctype-plugin-hardening` at `13cbe38`, pushed, draft PR #8.
- **Storage per-tab buffer slots: DONE.** Commits `53b56c0`, `b203c0d`, `b6af62b`, `8aa32a0`, `13cbe38`. Independent Opus review, four rounds (FAIL, FAIL, FAIL, PASS). Gates: tests 91/27/67, typecheck, lint, build.
  - `src/lib/storage.ts`: one slot per tab (`mdeditor:pending:documents:<tab>`, changed documents only), foreign slots merged first, stale-slot merge after 10 s, close record instead of tombstones, slot `versions`, bounded re-merge on a 409.
  - `src/lib/adopt-merged.ts` (new) + `DocumentWorkspace.tsx`: a published merge is adopted per document; unsaved typing is kept.
  - Reviewer's repro scripts: `C:\Users\me\AppData\Local\Temp\storage-review\` (temp; the cases that matter are unit tests now).
  - Residual, unproven: Chromium's 64 KiB beacon limit (a close always leaves a slot; the design relies on the stale-slot merge); copy ids use `Date.now()`.
- **Containers.** All run this worktree at `13cbe38`, except frontend-dev while the live gate runs (emp worktree; the agent restores it here).
- **Why frontend-dev kept reverting to main: found.** The `DockerWatchdog` task runs `compose up -d` with the stack files in `C:\Users\me\.agents\local\docker-watchdog.json` after each Docker Desktop restart; they pointed at the main checkout. Now they point at this worktree (backup `docker-watchdog.json.bak-2026-11-16-pre-pr8`). **At release: point them back at `C:\Users\me\dev\mdeditor`.** Docker Desktop restarted 4 times on 2026-11-15/16; kb incident `INC-2026-11-009` (SEV-5, RES-2, wedge cause unknown).
- **Data.** Byte-identical to `baseline-4266.json` (U+FFFD 8249) after the deploy.
- **Running.** Agent `empirical-live-csv-cm6-2` (live-qa, opus), run `r2026-11-16-empirical-live-csv-cm6`: CSV + CM6 acceptance and the two-tab storage proof on 5250 from worktree `emp-live-csv-cm6` (`13cbe38` + uncommitted plugin files), then cleanup, active doc back to `merlyn-astra#5`, restore of frontend-dev to this worktree, run.md, ledger.
- **Then.** Review round 13 (bar 90), verbatim kb copy of the spec and the two deprecations, release 1.1.0 (CHANGELOG, bots, merge, close PR #7, rebuild all 3 from main, watchdog back to main, cold-load check, INC-2026-11-10 to RES-4/5), user priorities 2 and 3.
## Resume — 2026-11-16: session 02c8a0e9 paused (subagents hit usage limit 2026-11-12 ~02:01Z)

- **Branch.** `fix/doctype-plugin-hardening` at `5114862`, pushed, draft PR #8.
- **Containers (lead-verified 2026-11-16).** db-sidecar, frontend-prod and frontend-dev all run this worktree.
  - frontend-dev was found running from the MAIN checkout. It had been recreated ~20 h earlier; the cause was not verified.
  - The old client was refused by the sidecar's 426 gate: no data harm, but 5250 could not save.
  - The lead rebuilt frontend-dev from this worktree on 2026-11-16. Served `storage.ts` contains `docLaneBusy`.
  - Rule unchanged: never rebuild any of the three from main before PR #8 merges.
- **Data.** Rev 4418, byte-identical to `C:\Users\me\AppData\Local\mdeditor\incidents\INC-2026-11-10\baseline-4266.json` (U+FFFD 8249). The INC-2026-11-10 restore holds (RES-3).
  - Active doc is `doc-1783801804080-1`; it must go back to `doc-1793256858478-5` ("merlyn-astra#5") by UI (Ctrl+K).
- **IN FLIGHT 1: storage per-tab buffer slots.** The fix is not written yet. An Opus review of `a7ec4c3` found two defects:
  - **(🔴, reproduced)** One shared `mdeditor:pending:documents` slot means a closed tab's last edit is lost when another tab is open. The owner key stops clearing, not overwriting. Repro: `repro-close-tab.mjs` (in the tools folder below); copy it into `storage.test.mjs`.
  - **(🟡)** An online delete is resurrected by a 409 merge.
  - **Design** (agreed, to implement in `src/lib/storage.ts`):
    - Per-tab keys `pending:documents:<TAB_ID>` and `pending:dirtyIds:<TAB_ID>`; each tab writes and clears only its own.
    - Foreign slots (closed tabs, previous loads, the legacy shared key) are merged with the same three-way rule, foreign first and own last. A foreign slot is deleted only if it is unchanged since it was read.
    - Live tabs merge on the `storage` event for a new `pending:documents:*` key.
    - Three-way delete: an id in the base, missing from the own list, with the server copy equal to the base, is dropped.
    - `OWNER_KEY` is removed.
  - TDD first. Repro scripts (durable) are in `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\tools\`. They import the worktree `storage.ts` by absolute URL: `repro-overlap2.mjs`, `repro-resurrect.mjs`, `repro-reconcile-409-heal.mjs`, `repro-close-tab.mjs`. Tests are currently 34/34; full gates are green at `5114862`.
- **IN FLIGHT 2: empirical live gate, CSV + CM6** (`r2026-11-12-empirical-live-csv-cm6`, agent stopped by the usage limit).
  - Worktree `C:\Users\me\dev\mdeditor-worktrees\emp-live-csv-cm6`: `959774b` + `f5f0b09` (cherry-pick of `a7ec4c3`) + uncommitted plugin files. A durable copy is in `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\emp-live-csv-cm6-files\`.
  - Plugin gates were all green (test:preview 83/83, build, parity, sanctioned-edits). The live run was blocked by the storage self-race, which is now fixed in `5114862` and NOT yet cherry-picked.
  - Evidence: `docs/browser-runs/2026-11-12-empirical-live-csv-cm6/` (60 files, no run.md yet; durable mirror under `session-02c8a0e9\browser-runs\`). No ledger block yet.
  - Next: finish the per-tab fix, cherry-pick `5114862` plus that fix into the emp worktree, swap, run the live CSV + CM6 acceptance with TWO tabs, restore to THIS worktree (lead override), then write run.md and the ledger.
- **Then.** Review round 13 (rounds 10–12: 85/88/80 → 88/88/85 → 86/88/88), the verbatim kb copy of the spec, the release (1.1.0 plus CHANGELOG, bots, merge), and close PR #7 on merge (user-approved). After the merge, rebuild all 3 containers from main and re-run the cold-load check to move INC-2026-11-10 to RES-4/5. Then user priorities 2 and 3.
- **Spec doc follow-up.** Reviewers asked that the step 3 "restore to main" in § 7.10 note that a pending fix may require restoring to another checkout. That is optional.

## Resume — 2026-11-12 ~01:30Z: session 02c8a0e9 continued

- **Containers.** db-sidecar, frontend-dev and frontend-prod (5200) all run this worktree (last deploy at `b894425`). Do NOT rebuild any of them from the main checkout before PR #8 merges. The old client replays stale localStorage buffers, and it reverted the incident restore twice. After the merge, rebuild all three from main.
- **Data.** The INC-2026-11-10 restore (user chose option a) holds at rev 4306, U+FFFD 8249. Byte-exact baseline: `C:\Users\me\AppData\Local\mdeditor\incidents\INC-2026-11-10\baseline-4266.json`. Compare tool: `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\tools\dbcmp.mjs`.
- **Doc-5** renamed to `merlyn-astra#5` (user's decision). The 15 test docs are deleted.
- **New fixes this resume.**
  - `40548a5`, `2b2e069`: storage three-way merge (only edited docs win; conflict means a "(local copy)"; no resurrection; overlapping saves).
  - `70e6fa0`: sidecar 426 for clients without storage protocol 2.
  - `60418ba`: recovery stash in IndexedDB.
  - `b894425`: nginx body cap lifted; prod had never been able to save.
  - `e026574`: compose `name: mdeditor`.
- **Spec review.** Rounds 10/11/12 scored 85/88/80, 88/88/85 and 86/88/88; latest fixes are in `ead9bf0`. Next: an empirical live gate for CSV + CM6 (the residual every reviewer names), then round 13. Its restore target is this worktree, not main.
- **Then.** Verbatim kb copy of the spec, the release (1.1.0, CHANGELOG, bots, merge), close PR #7 on merge (user approved), and user priorities 2 and 3.
- **Evidence.** `docs/browser-runs/2026-11-11-cleanup`, `2026-11-12-utf8-save-roundtrip`: run.md committed; PNGs mirrored in kb `projects/mdeditor/testing/browser-runs/` (user decision: screenshots in kb, not git).

## Resume — 2026-11-11: DocType Plugin API v2 (session 02c8a0e9, stopped by the user)

- **Worktree and branch.** The worktree is `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`, branch `fix/doctype-plugin-hardening`, draft PR #8. Everything is pushed.
  - The last spec commit is `b17e16e`. The last code commit is `489489e`. The docs-only commit `d0142f4` comes after both.
  - PR #7 (`docs/doctype-plugin-public-api`) is superseded and still open. Closing it is the user's call.
- **Plan.** `docs/superpowers/plans/2026-11-10-doctype-plugin-api-v2.md`. The handoff, session hub and respawn briefs are in kb under `projects/mdeditor/sessions/` (2026-11-10/11 notes).
- **Done.**
  - Contract v2 (types, registry, host): there are zero kind literals in the host. The host is renamed to `src/app/DocumentWorkspace.tsx`.
  - Fixed: detection false positives, the Ctrl+K clip, the `mde` CLI, the stale-tab flush, and the db-sidecar per-chunk UTF-8 decode (`e7528b1`).
  - Spec v2.0.0 has 5 worked examples, all verified literally: 101/101 tests and every gate green.
  - The live battery a–k passed 11/11 with data byte-identical.
- **Review.** The user's bar is ≥90 per reviewer. The last round (9) scored 86/92/85. The weakest type is PlantUML, because its live render has not been proven end to end.
- **Containers.**
  - `frontend-dev` runs from the MAIN checkout, with old UI code.
  - The db-sidecar runs the UTF-8 fix, built from the worktree. Do NOT rebuild the db-sidecar from the main checkout before the PR merges, or the corruption bug comes back.
- **Incident INC-2026-11-10 (kb `incident/`).** Pre-existing U+FFFD corruption exists in user docs. The fix is deployed; restore awaits the user's choice.
  - Artifacts (durable): `C:\Users\me\AppData\Local\mdeditor\incidents\INC-2026-11-10\`, including `restore-docs.mjs` (dry-run by default) and `reconstructed.json`.
- **Leftovers.**
  - 15 test docs from the final replay sit in the DB ("Uml-68" is already gone). Their ids are in `docs/browser-runs/2026-11-10-doctype-contract-v2-final/stale/`.
  - Scratch files are saved durably in `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\`.
  - The worktree `C:\Users\me\dev\mdeditor-worktrees\emp-live-plantuml` still exists.
  - The active doc was not restored.
  - Doc `doc-1793256858478-5` title: "05-layered" vs "merlyn-astra#5" is the user's decision.
- **Next, in order.**
  1. Clean up the leftovers.
  2. Run the empirical live PlantUML gate.
  3. Review rounds until every reviewer is ≥90.
  4. Write the verbatim kb copy of the spec and deprecate the old spec notes.
  5. The user decides the restore.
  6. Release: bump to 1.1.0, add the CHANGELOG entry, triage the bots, merge PR #8.
  7. The user's priorities 2 and 3: the directory-tree renderer, then the release-format cleanup.
- **Rules learned this session.**
  - Byte-exact data checks (SHA plus U+FFFD count per doc), never ASCII.
  - Use `docker compose -p mdeditor` on every command.
  - The container has no source mounts: rebuild after every edit.
  - Close every QA tab you open.
  - Agent shells do not keep variables between calls.

## Resume — 2026-10-28: development integrated and exercised

- Root checkout: `C:\Users\me\dev\mdeditor`, `development`.
- PR #3 merged as `064e9c3`, tag `v1.0.1.0`; #4 as `315e245`, `v1.0.2.0`;
  #5 as `0d513a7`, `v1.0.3.0`. All six original review threads addressed and resolved.
- `d7e8357` fixes conditional Tailwind detection and React misclassification of fenced Markdown examples.
  Independent review caught and cleared template interpolation and longer fence closer edge cases.
- Static gates: 100 tests passed, typecheck and lint exit 0. Frozen React fixtures 01–03 unchanged.
- Rebuilt 5250 from pulled development 1.0.3.0. New-document bare **+**, replacement input,
  MD identifier, heading/emphasis/list/code, switch/back, native paste, and reload persistence exercised.
- React fixtures 01–03 render in Shared and Isolated; revenue/region, task validation/add/move,
  semver validation/save/history and Markdown preview exercised. Zero new console errors.
- Evidence: `docs/browser-runs/2026-10-28-development-routing/run.md`; run id
  `r2026-10-28-development-routing`. M001 values are screenshot-derived upper bounds, not exact latency.
- Four test documents removed; 44 original documents and active `doc-1793057614321-1` restored.
  Clipboard and visual settings restored; own Chrome window closed; temporary cache removed, original restored.
- PR #6 documents the run. Its two-parent development merge commit applies `1.0.4.0-development`,
  changeset entry and `v1.0.4.0` tag. Feature proof is bound to tested source `0d513a7`;
  this release changes documentation/version only. Rebuild 5250 from the merged development stamp.
- Root `D .claude` is pre-existing and explicitly excluded. Never commit or discard it without resolving
  the existing user-work conflict. Generated agent directories remain ignored.
- Known baseline: original Markdown document's malformed fences expose raw SVG/placeholder HTML,
  generating 9 React DOM console errors and changing the browser title. HTTP 409 persistence conflicts
  appeared before the exercise. See run report; these are not fixed by the routing regression.
- Coverage limit: F1 Isolated charts below the captured fold and hover details were not exercised.
- Historic feature commits lack BUILD stamps; preserved history rather than rewriting it.
- Older watchdog recovery-path, other-stack registration, and Disk 2 follow-ups remain unverified;
  see dated `TASKS.md` sections. No unrelated operational status was refreshed.

## Historical checkpoint — 2026-10-13 (superseded)

- Repo `C:\Users\me\dev\mdeditor`, branch `feat/preview-tailwind` at `8815bb5`, pushed. It is 17 commits ahead of `origin/development`. `main` and `development` are both `539e9ff`, the merge of PR #2.
- Open PRs, none of them draft. Do not merge any before the review bots have posted and been triaged:
  - #3 `chore/consolidate-salvage-2026-10-12` into `development`.
  - #4 `fix/pr2-review-findings` into `development`.
  - #5 `feat/preview-tailwind` into `fix/pr2-review-findings` (stacked on #4).
- Working tree: `D .claude` is the tracked symlink deletion. Never commit it, even under session rule S001; this is an open conflict for the user to decide. The untracked agent dirs stay untracked.
- `package.json` still reads `1.0.0`. No bump has run under the new version policy, so the first merge into `development` must bump PATCH, add a `changeset.md` entry, and tag `v`-prefixed.
- 2026-10-13 incident INC-2026-10-001 (SEV-5, RES-5) is closed. kb: `incident/inc-2026-10-13-adagio-docker-desktop-down-mdeditor-5250-down-sev-5-critical`.
- Watchdog: the `DockerWatchdog` Scheduled Task runs `~/.agents/scripts/docker-watchdog.ps1` with config `~/.agents/local/docker-watchdog.json`. Only the mdeditor stack is registered.
- Draft PR zautke/dot-agents#18 holds the watchdog script and the global-memory edits. The live `~/.agents` checkout is on local `main` with someone else's unpushed `(interim)` commit, so it is not pushed from there.
- kb hubs created today:
  - Session protocols, S001–S005: `protocols/session/session-protocols-readme-hub-index`.
  - Incidents: `incident/incidents-readme-hub-index` plus `incident/incident-run-ledger-append-only`. It holds 32 incidents and 3 ledgers, all registered in place, with no moves.
- Next:
  - triage the bot reviews on #3, #4 and #5 and merge in order, applying the version policy;
  - live-test the watchdog's recovery path in a planned window;
  - open a separate ticket for the Disk 2 hardware errors (System event 154).

_Compact resume point. Rewrite at each refresh._
_Updated: 2026-10-13._
