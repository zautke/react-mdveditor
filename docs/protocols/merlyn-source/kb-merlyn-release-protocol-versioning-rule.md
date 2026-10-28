<!-- Verbatim copy of kb master-kb note `projects/merlyn/merlyn-versioning-rule-every-commit-is-a-patch-bump`
     (the Merlyn "release protocol"), exported 2026-10-12. Source of truth stays in kb; mdeditor's adaptation is
     ../RELEASE_PROTOCOL.md. -->
---
title: Merlyn Versioning Rule — every commit is a patch bump
type: protocol
permalink: projects/merlyn/merlyn-versioning-rule-every-commit-is-a-patch-bump
tags:
- merlyn
- versioning
- release-lane
- protocol
---

> ⚠️ **The title and permalink of this note are LEGACY and wrong.** The rule is *not* "every commit is a patch bump" — that directive was corrected by the user on 2026-09-19. The file is now `projects/merlyn/merlyn-versioning-rule-build-bump-per-task-patch-for-feat.md`; the permalink is kept stable so existing backlinks and repo references keep resolving. **Read the Rule section below, not the title.**

## Current rule in one line (2026-09-19)

Ordinary task commit (`fix` / `docs` / `chore` / `refactor`) → bump the **build** number (`MERLYN_RELEASE_SLOT` in `.env`, then `pnpm release:sync`), base untouched, **no tag**. `feat` scope → bump the **patch** component of the base, and create + push the tag `vM.m.p` with the changelog.

- Stamped shape: `<base>.<build>-<branchLabel>` — e.g. `0.3.9.3-development`.
- The build counter was **reset from the pinned 1500 to 3** on 2026-09-19. First build under the corrected rule: `0.3.9.3-development`, commit `27325a4`.
- Docs corrected the same day: `CLAUDE.md`, `docs/build-release-lane.md`, `scripts/release-stamp.ts` NOTES, `docs/continuity/{PLANS,REMEMBER,TASKS,CURRENT_TASK_STATE}.md`.

# Merlyn Versioning Rule — every commit is a patch bump

Set 2026-09-16 by the user, recorded in `CLAUDE.md` (Commands section) of `wxt-prompt`.

## Rule
**Correction recorded 2026-09-19:** the previous directive that every commit bumps the patch version was wrong. Intended behavior: bump the build version for ordinary atomic tasks; if the scope is `feat`, bump the patch version instead.

- The stamped form is `<base>.<build>-<branchLabel>`; update the branch name in version code when necessary.
- Build-version bumps identify ordinary completed task builds.
- Patch-version bumps apply to `feat` scope and trigger the tag workflow below.
- A patch tag is `vM.m.p` with no build-version or branch suffix.
## Why
- The build version identifies each ordinary completed build so Chrome, the sidepanel footer, and `docs/releases/LEDGER.md` identify the running build.
- The patch version is reserved for `feat` scope and produces the `vM.m.p` Git tag plus changelog publication.
- The build number and branch label carry build and lane context in the stamped version.
## Relations

- relates_to [[Merlyn Harness Backfill 2026-09 — six-phase closure of gaps vs OpenClaw-Hermes-ECC]]
- relates_to [[Merlyn build release lane]]
- adapted_by [[Protocol — changeset semver release (project-agnostic)]] — generic SemVer lane for other repos (feat→minor, no build counter); this Merlyn rule stays authoritative for wxt-prompt


## Full pre-commit workflow

1. Finish an atomic task that warrants a commit.
2. Bump the build version. If the scope is `feat`, bump the patch version instead.
3. Update the branch name in the version code when necessary.
4. Build the extension.
5. Use browser automation to update the extension in the browser — in the **me@lukezautke.com** Chrome profile (adagio: `Profile 2`, avatar "Work"), so the user can see the build. Audit all profiles first (SSoT Part 0b); a load into any other profile does not satisfy this step. (User directive 2026-10-02.)
6. Use browser automation to produce evidence-based verification of all expected behavior pertinent to the new work.
7. Check browser Manage Extensions and DevTools for errors.
8. If any error occurs in steps 4–7, roll back and abort the entire flow, revert all version-code updates, debug/rework until ready, then restart from step 1.
9. Document locally and in `kb`: verification steps and result, acceptance criteria, and changelog.
10. If the patch version was bumped, create and push a new Git tag `vM.m.p` with no build-version or branch suffix, together with the updated changelog.

Source: user correction recorded 2026-09-19.

## Checkout divergence found 2026-09-20 (largo)

The corrected rule is **not** encoded in the largo checkout (`/Volumes/FLOUNDER/dev/wxt-prompt`):

- `CLAUDE.md` line 45 still reads "**Every commit is a patch bump.**" on BOTH `development` and
  `feat/context-accounting`. So does `git show development:CLAUDE.md`.
- The commit this note cites for the reset, `27325a4`, and the builds `0.3.9.3` … `0.3.9.7-development`
  do not exist in largo's object store (`git cat-file -t 27325a4` → `Not a valid object name`;
  `docs/releases/LEDGER.md` jumps `0.3.8.1500-development` → `0.3.10.1500-context-accounting`).
  They live on the adagio checkout (`C:\Users\me\dev\wxt-prompt`), which is ahead on `development`.
- Consequence: the whole largo context-accounting lane (`0.3.10` → `0.3.19`) bumped the **base patch**
  on every commit, including `fix` and `docs` commits that the corrected rule wants as build bumps.
  `MERLYN_RELEASE_SLOT` stayed pinned at 1500 for all of them.
- First largo build under the corrected rule: **`0.3.19.1501-context-accounting`** (slot 1500 → 1501,
  base untouched, no tag), commit `29ef0bc`.

Action still open: land the doc correction on largo's `CLAUDE.md` / `docs/build-release-lane.md` /
`scripts/release-stamp.ts` NOTES, and reconcile the two checkouts' `development` histories before merging.

- [gotcha] A rule recorded in kb is not a rule the repo encodes — check `CLAUDE.md` in the checkout you are actually committing from before bumping #cross-checkout-drift
- [fact] Slot numbering diverged between hosts: adagio reset the build counter to 3, largo pinned 1500 and moved to 1501 #verified-2026-09-20

## Step 7 hardened — ALL errors cleared from the extension card before committing (user directive 2026-09-22)

Step 7 of the pre-commit workflow ("check Manage Extensions and DevTools for errors") is not a glance. The gate is: **the extension card on `chrome://extensions` shows NO errors — zero entries behind the "Errors" button — after the new build has been loaded and the verification turns have run.** Pre-existing errors count: clear them first, then reload, then verify, then re-read. Any entry that reappears is a defect in the build under test → step 8 (roll back the version edit, fix, restart from step 1).

Procedure (largo, macOS — `scripts/chrome-extension-ctl.sh` / `scripts/chrome-extension-eval.sh`; adagio uses the `.ps1` twins):
1. Enable error collection once per profile: `chrome.developerPrivate.updateExtensionConfiguration({ extensionId, errorCollection: true })` (session helper `collect.js`).
2. Clear: on `chrome://extensions/?errors=<id>` press "Clear all" (or `chrome.developerPrivate.deleteExtensionErrors({ extensionId, errorIds: [...] })` after reading them).
3. Load / reload the build, run the verification turns.
4. Read: `chrome.developerPrivate.getExtensionsInfo()` → entry for the id → `manifestErrors` and `runtimeErrors` must both be `[]` (session helper `errs.js`). Also the sidepanel DevTools console: no uncaught errors.
5. Only then commit. Record the zero-error read in the run ledger entry ([[Merlyn Automation Run Ledger (append-only)]]).

- [rule] Zero extension-card errors is a hard pre-commit gate, not advisory #release-protocol #user-directive-2026-09-22
- [gotcha] A service-worker restart race right after reload ("Receiving end does not exist") is not a build error, but it IS an entry on the card if it fires inside the extension — clear, wait ~6 s, reload the panel, re-read before judging

## 2026-09-23 — Gate waiver: `docmunch connect.error` (user directive)

User directive, 2026-09-23: "we will deal with the docmunch issue downstream. for now the error is acceptable and should be ignored."

- The extension error-card gate (Step 7) **ignores** entries whose message is `[mcp] … docmunch connect.error …`. Seen as `Access to the specified native messaging host is forbidden.` on adagio (recurs about every 50 s) and as reconnect-backoff errors on largo.
- Narrow scope: every other `manifestErrors` / `runtimeErrors` entry still fails the gate. Report the ignored count in the run ledger; do not block or revert a commit on it.
- Lift the waiver when the downstream docmunch / MCP retry-spam fix lands.
- Evidence: run ledger `r2026-09-23-adagio-picker`, `r2026-09-23-pr5-review`; PR #5.

## Rule — all feature work on a feature branch off `development` (user directive 2026-09-24)

Every feature starts as `feat/<name>` created from `development` (`git worktree add .worktrees/<name> -b feat/<name> development`) and lands in `development` only through a pull request. Never commit feature work directly on `development`; `development` receives merges and the occasional post-merge `fix`/`docs` only, and is promoted to `main` by PR (first promotion: PR #6, 0.3.21.27).

Why: review bots (Copilot, Codex) run on PRs; the release lane stamps the branch label into `version_name` so a build names its lane; `development` stays promotable at all times. Related: [[Merlyn Automation Run Ledger (append-only)]], [[SSoT Protocol — Chrome extension browser automation from an agent]].

## Rule — Step 0: survey concurrent work before ANY bump, commit, push or PR (user directive 2026-09-24)

User directive, 2026-09-24: "you need to check the status of other work already done on development … you are not the only one working in this project."

Several agents and hosts (adagio Windows, largo macOS, Codex, Claude sessions) commit to this repo at the same time. Version numbers, tags and files are shared. Before step 1 of the pre-commit workflow, and again right before push:

1. `git fetch --all --prune --tags`.
2. `git log --oneline <your-branch-base>..origin/development`: read what landed since you branched, including the continuity-doc commits, which say what other lanes are doing.
3. `gh pr list --state all --limit 10`, then list remote branches by recency (`git for-each-ref --sort=-committerdate refs/remotes`) and `git worktree list`. Know every open lane.
4. Pick the next UNCLAIMED version:
   - read `docs/releases/LEDGER.md` on `origin/development` plus every open lane's head;
   - run `git tag --list 'v*'`;
   - the build slot must be above every stamped build, and a `feat` patch must be above every existing or open-PR tag.
   - Never reuse a slot or tag another lane already stamped.
5. Check file overlap with every open lane (`git diff --stat origin/development...<lane>`). When you share a file with an open lane, say so in the PR and coordinate before you edit.
6. Rebase or merge `origin/development` into your branch before bumping. Re-run `pnpm check` on the result.
7. Repeat steps 1–2 immediately before `git push`. If anything moved, go back to step 4.

Evidence (2026-09-24, adagio): an agent was about to bump `fix/adagio-picker-automation` to slot 27 and to tag `v0.3.22` for a codemunch default. Meanwhile, since its branch point:
- `origin/development` had gained 11 commits, including `0.3.21.27-development` (`f8cfb04`).
- PR #6 had promoted `development` to `main`.
- `v0.3.22` and `v0.3.23` were already tagged (PR #7 motion merged, PR #8 theme editor open).
- `feat/mcp-refactor` (worktree `.worktrees/mcp-refactor`) edits the same MCP test files.

The user stopped the run.

- [rule] Survey `origin/development`, open PRs, remote branches, worktrees, ledger and tags before every bump, commit, push and PR #release-protocol #user-directive-2026-09-24
- [gotcha] A version number is a shared resource across lanes: pick the next unclaimed slot and tag, never "mine + 1" #concurrency


## Rule — target Chrome profile = me@lukezautke.com (user directive 2026-10-02)

User directive, 2026-10-02: "audit all google profiles and add to those to the release protocol in kb, then add that i want you to use the latter of my profiles [me@lukezautke.com], so i am able to see the work myself."

- Every build loaded for the user (step 5) and every verification turn (step 6) and card-gate read (step 7) happens in the **me@lukezautke.com** profile on whichever host runs the release.
- Profile inventory, audit procedure and how to open a window for that profile: [[SSoT Protocol — Chrome extension browser automation from an agent]] § Part 0b.
- adagio (audited 2026-10-02): `Default` = lukezautke@gmail.com, `Profile 2` = **me@lukezautke.com** (target). `0.3.25.2-phosphor-design-system` now loaded in both; Profile 2 had been stale at `0.3.9.6-development`.
- largo: audited 2026-10-05 — see below.

- largo (audited and loaded 2026-10-05): `Default` = **me@lukezautke.com** (target), `Profile 1` = lukezautke@gmail.com. `0.3.25.8-theme-editor-oklch-single-picker` was loaded and verified in `Default`; ledger `r2026-10-05-theme-editor-release-gate`.
- [gotcha] Headless Playwright verification is NOT steps 5–7. Builds 0.3.25.3–0.3.25.7 were committed and pushed after Playwright-only checks with the card gate "open"; the user called it out on 2026-10-05. A build is not committable until it has been loaded into the target profile, verified there, and the card read 0/0 #release-protocol #user-directive-2026-10-05

- [rule] The user-visible target profile is me@lukezautke.com on every host #release-protocol #user-directive-2026-10-02
- [gotcha] Two Google profiles share one extension id with separate IndexedDB; a build loaded into the other profile is invisible to the user #profiles

## Rule — NO Playwright, ever (user directive 2026-10-05)

User directive, 2026-10-05: "QUIT FUCKING USING PLAYWRIGHT". (Already recorded as "Playwright banned" in run-ledger entry `r2026-10-02-phosphor-design-sync`, 2026-10-02. It was ignored on 2026-10-05 by an agent that ran `tests/e2e/theme.live.spec.ts` as a pre-commit gate for builds 0.3.25.3–0.3.25.9.)

- Do not run `playwright test`, `pnpm test:extension:live`, `playwright install`, or Playwright-driven scripts (e.g. `docs/evidence/theme-audit/run.mjs`), as a gate or for evidence.
- The pre-commit gates are `pnpm check` + Vitest + **real-Chrome** steps 5–7 in the me@lukezautke.com profile (AppleScript `chrome-extension-ctl.sh` / `chrome-extension-eval.sh` on largo, the `.ps1` twins on adagio). Live behaviour is verified only in the user's real Chrome.
- [rule] No Playwright for verification, evidence or gates #release-protocol #user-directive-2026-10-05
