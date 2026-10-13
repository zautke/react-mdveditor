# Branch / Worktree Archaeology Audit

Date: 2026-10-12 (America/Denver)
Repository: C:/Users/me/dev/mdeditor
Audit HEAD: c75146f0bdd3baa8a41315ed4cce4588774a6803
Baseline: main and development at f435cbdf229180ffb09d47f0ccbebafe8d1477f9

## Executive decision

- 5250 serves the current React Preview import resolver behavior that fixes the MessageBubble subpath failure. Matching change is local commit c75146f0bdd3baa8a41315ed4cce4588774.
- main and development remain at f435cbdf; neither contains recent feat/tabs-polish commits.
- PR #1 is open against main. Its remote head is 9a2ffbc737639802768235577c1afae70fc82562. Local c75146f is one commit ahead and unpushed.
- One registered worktree exists: this active feat/tabs-polish worktree. Preserve it.
- Six stale local branch refs are deletion-safe by reachability: five tips are already ancestors of main, and feat/media-copy-snapshot is already contained in both current feature refs. Keep fix/react-doc-imports-adagio: it has two unique commits. Keep orphan commit f847536a until its continuity documents are reviewed. Its probe snapshot's six-line Dockerfile comment difference is a separate unreferenced-object question; deleting the branch ref does not newly orphan that snapshot.
- No refs, worktrees, or remotes were mutated. This report is the only repository file added.

## 5250 MessageBubble evidence

- CodeMunch found regression test in src/lib/react-preview/import-parser.test.mjs. It expects react-syntax-highlighter and react-syntax-highlighter/dist/esm/styles/prism as separate specifiers.
- GET https://127.0.0.1:5250/src/lib/react-preview/import-parser.ts returned HTTP 200 (6,290 bytes). Served transform retains each full specifier via isBareSpecifier(match[1]) and seen.add(match[1]).
- GET https://127.0.0.1:5250/src/components/markdown/ReactPreview.tsx returned HTTP 200 (73,328 bytes). It calls extractImportSpecifiers(code) and resolves package URLs with moduleUrl(specifier, external).
- c75146f adds that regression test and replaces CDN resolution with the module sidecar resolver. React Preview source is committed; the worktree still has the unrelated tracked .claude symlink deletion recorded below.
- This confirms the live dev server serves the fix's source behavior. The image has no app-source revision label, so exact container SHA is unproved. No in-browser render or application test ran in this audit.

## Worktrees — do not touch

| Path | Branch / HEAD | Status | Decision |
|---|---|---|---|
| C:/Users/me/dev/mdeditor | feat/tabs-polish, c75146f0bdd3baa8a41315ed4cce4588774a6803 | Ahead of origin by 1; .claude symlink deleted in worktree; 17 untracked agent/config dirs | CURRENT — DO NOT TOUCH |

.trees/final-mvp is empty and is not a registered worktree. No nested .git repo/worktree marker found.

## All local branches

Counts are main-only / branch-only from git rev-list --left-right --count main...branch.

| Branch | Tip and subject | Counts | Decision |
|---|---|---:|---|
| development | f435cbdf229180ffb09d47f0ccbebafe8d1477f9, 2026-08-16 hermetic dev image | 0/0 | RETAIN — NAMED BASELINE |
| feat/editable-tab-names-download-save | 9f686950ae4acff7583b77ac2a08a0b896795edb, 2026-05-29 interim | 75/0 | DELETE-SAFE BY REACHABILITY |
| feat/enhanced-makefile-docker | fe5d0dcea2854b7d0e541d1eaa48b7f3f5e7a299, 2026-07-05 docker makefile | 61/0 | DELETE-SAFE BY REACHABILITY |
| feat/graphviz-doctype | 30051925aca6805471e73a005f961ecbb885faef, 2026-03-28 Graphviz docs | 80/0 | DELETE-SAFE BY REACHABILITY |
| feat/media-copy-snapshot | 1d778df4d84aea5319d385d9e4d6cdb6ee9015e2, 2026-07-26 Docker dev fix | 34/1 | DELETE-SAFE BY REACHABILITY: tip is contained in current and origin feature refs; probe snapshot is separate |
| feat/modal-diagram-zoom-pan | d34de69913c407325601b0b30c277e080ade9304, 2026-07-24 media zoom | 40/0 | DELETE-SAFE BY REACHABILITY |
| feat/tab-system-redesign | 8de5c7fe81c9f0964796d9a12381ab45580a9c93, 2026-02-20 tab refactor | 93/0 | DELETE-SAFE BY REACHABILITY |
| feat/tabs-polish | c75146f0bdd3baa8a41315ed4cce4588774a6803, 2026-10-12 module sidecar | 0/21 | CURRENT — DO NOT TOUCH |
| fix/react-doc-imports-adagio | 769f5ed399354cf04fd38aa48eedeff0c8006aaf, 2026-03-28 life by design | 91/2 | SALVAGE THEN REVIEW |
| main | f435cbdf229180ffb09d47f0ccbebafe8d1477f9, 2026-08-16 hermetic dev image | 0/0 | RETAIN — NAMED BASELINE |

fix/react-doc-imports-adagio unique commits, preserve order:
1. ef32ad9f0e32962d01aee72d36c9d8f578b414da — 2026-03-12, 22 files, +1,793/-23. Earlier React Preview external-import prototype (ReactPreview, CDN/parser/scope), sample JSX, screenshots, project notes.
2. 769f5ed399354cf04fd38aa48eedeff0c8006aaf — 2026-03-28, adds 921-line life-by-design HTML and project metadata.

Both patches are unique against main. Current c75146f uses a different sidecar approach. Do not blindly cherry-pick old ReactPreview files; preserve commits or review selected assets before branch deletion.

## Remote heads and PRs

| Remote ref | SHA | Local counterpart |
|---|---|---|
| origin/main | f435cbdf229180ffb09d47f0ccbebafe8d1477f9 | main |
| origin/development | f435cbdf229180ffb09d47f0ccbebafe8d1477f9 | development |
| origin/feat/tabs-polish | 9a2ffbc737639802768235577c1afae70fc82562 | feat/tabs-polish, one commit behind |
| origin/HEAD | symbolic origin/main | main |

No remote-only heads. gh reports PR #1 open, base main, head origin/feat/tabs-polish, merge state CLEAN, no review decision; no other open PRs. Thirty-seven archive/* tags retained.

## Twenty latest reachable commits, descending

All rows are ancestors of current feat/tabs-polish. Rows 2–20 are also reachable from origin/feat/tabs-polish. Row 1 is local only. None is in main/development at audited SHAs.

| # | Full SHA | Date | Subject | Where | Contents |
|---:|---|---|---|---|---|
| 1 | c75146f0bdd3baa8a41315ed4cce4588774a6803 | 2026-10-12 | feat(react-preview): resolve npm imports through module sidecar | local feature only | 27 files, +1,390/-353. Adds sidecar service/tests and Compose/Nginx/Vite wiring; exact npm/subpath resolution in ReactPreview; MessageBubble regression test. |
| 2 | 9a2ffbc737639802768235577c1afae70fc82562 | 2026-10-07 | feat(ui): ExpandToggleButton shows Edit/Hide text label beside chevron | local + origin feature | 1 UI file, +4/-1. |
| 3 | 22b02e75ec46b95661e4831a6a5a893e3f0642f7 | 2026-10-06 | docs: web-app browser protocol, no-Playwright rule, kb promotion pointers, continuity | local + origin feature | 33 docs, +395. Browser automation protocol and continuity/acceptance/browser-run updates. |
| 4 | ee08fa6091a464edf80a52ce8a31598bb42d7e44 | 2026-10-06 | feat(ui): folder tabs, toolbar regroup, theme toggle, responsive shell, edge capsule | local + origin feature | 20 files, +447/-291. Editor shell, theme/settings, responsive UI; adds EdgeCapsule; removes OpenInMdePanel; vendors UI 0.6.4. |
| 5 | b1fca3ca41e2541ec66ebc239eaa572162a84886 | 2026-10-06 | fix(persistence): unload beacon echoes the documents revision | local + origin feature | 2 storage files, +26/-1; unload flush now carries revision. |
| 6 | 1c833535cf6c3568a82a15fe8257a9f933a23953 | 2026-10-05 | docs(continuity): dev stack rebuilt on 5250, Excalidraw overlay root cause | local + origin feature | 6 continuity docs, +27/-7; records 5250 rebuild and overlay diagnosis. |
| 7 | e7fb33125ffa4cac81a8871b5ec6f1ed267e8f1d | 2026-10-05 | docs(continuity): fix control bytes in REMEMBER hazard entry | local + origin feature | 1 continuity doc, +2/-2. |
| 8 | ebd38305b1d3a89083e88d6ed42f7e765b112d68 | 2026-10-05 | docs(continuity): open items closed; .claude stash hazard and recovery | local + origin feature | 5 continuity docs, +29/-5; status/recovery notes. |
| 9 | a59ab5ad03c7b7337f4e2f9f5619e67ae21f7b51 | 2026-10-05 | fix(docker): exclude nested node_modules from the build context; vendor kit b448e26 | local + origin feature | 4 files, +5/-5 plus vendor binary; Docker context and lock/vendor update. |
| 10 | 0f425e3759d62a8dd709d3ecd50166b34a1fd3e5 | 2026-10-05 | feat(tabs): app-owned Ctrl+K switcher; lean @abmex/ui/tabs imports | local + origin feature | 5 files, +29/-9 plus vendor binary; app shortcut and narrower package imports. |
| 11 | bd684ba7eb58ee7e33850b3450135774450d07ad | 2026-10-05 | docs(continuity): regression remediation, harness parity suite, lessons | local + origin feature | 6 continuity docs, +44/-1. |
| 12 | 20c3aac3f2d707f34545f70458198f630052fe3d | 2026-10-05 | fix(tabs): vendor kit 7fb00cc (overflow arrows bind via callback ref) | local + origin feature | Lockfile and vendor binary update. |
| 13 | 7de6cec6524baaf1015fb872bbd53438a15201c6 | 2026-10-05 | feat(tabs): kit parity fixes vendored; harness retargeted to @abmex/ui | local + origin feature | 13 files, +209/-718. Moves dropdown into design-system package; retargets app/harness imports. |
| 14 | 331323f250c440ca5f1dbebd0e2b58805b9eb160 | 2026-10-05 | fix(ui): restore light theme, preview scrolling, motion and React parity | local + origin feature | 17 files, +239/-79. Restores theme/preview behavior; adds theme helpers and vendor scripts. |
| 15 | 988527f1d51cecdb8a8e5f0f2f6dcadcdfe6d85a | 2026-10-05 | merge: origin/main into feat/tabs-polish | local + origin feature | Merge of main into feature; first-parent diff is 101 files, +36,747/-150 (baseline import). |
| 16 | 0244cf982375c87a18609387ea07f0f4b5659847 | 2026-10-05 | docs(continuity): Phosphor port state, regressions, lessons | local + origin feature | 6 continuity docs, +463/-123. |
| 17 | 2d21811c6e814a5ad6b1487a104f827a0fb49726 | 2026-10-05 | feat(ui)!: replace tab system with @abmex/ui Phosphor Tabs; React 19 | local + origin feature | 55 files, +1,696/-6,401. Replaces legacy tabs with vendored Phosphor Tabs; updates React/styles/dependencies. |
| 18 | ca3abedc17b1f4c9f8250866c67f4240002db394 | 2026-10-05 | feat(typography): rendered-document ramp; drop inline renderer styles | local + origin feature | 8 files, +257/-113. Typography ramp and renderer style changes. |
| 19 | b54ee48546d3983427dbbf9dc1e62c2cd16f3c41 | 2026-10-05 | feat(docker): compose watch dev loop via pnpm docker:dev | local + origin feature | 10 files, +96/-2 plus screenshots; Compose watch, tests, recorded desktop/mobile runs. |
| 20 | 134d6ec4660b3bdf8531854f71e6117554a1197c | 2026-10-01 | feat(tabs): polish tab system per DESIGN.md; add PRODUCT.md and DESIGN.md | local + origin feature | 15 files, +809/-80. Adds PRODUCT/DESIGN docs and tab/overflow/settings polish. |

Active lane has 21 commits beyond main; older branch-only commit 1d778df4d84aea5319d385d9e4d6cdb6ee9015e2 (2026-07-26 Docker fix) is also reachable on both feature refs.

## Unreachable and less-than-commit work

git stash list is empty. git fsck --full --no-reflogs --unreachable found 12 unreachable commits, 23 unreachable trees, and 24 unreachable blobs. The three probe commits share one tree; index/WIP snapshots account for the other commit objects.

| Object | Evidence | Decision |
|---|---|---|
| 6c45fc2d5bd26def7fb3be29c663a7163df3f0b9 | Probe WIP, tree 1b3a6cac009c6338d2c07db33ee8b264e7acc9f5. Its sidecar retry/test/Vite work is already represented on active feature. Compared with media branch tip, only Dockerfile comments differ. | No code cherry-pick. Review comment deletion before cleanup. |
| 90d74c948504a086d4328797ebb850744a1976dc | Same tree as 6c45fc2. | Duplicate probe snapshot. |
| 2e7ab4a1c7b4afa0cde75b8aa8f1e326716394da | Same tree as 6c45fc2. | Duplicate probe snapshot. |
| 85e69f84176b4ebf37ab88f1ea2c4ca8242b8ab6 | Malformed-persistence-payload fix. Patch ID 71eaa3d73b728ebb9a2410e041032419f2957b88 equals reachable f63ad35e0c6f1654c39914ac8ab36580d8d851e3 on main/development/feature refs. | Duplicate, preserved elsewhere. |
| f847536a8c74058cab8199656ebc4933ac7c37c1 | Orphan continuity migration from 2026-07-26. Current docs differ: diff stat reports 10 continuity files, +1,037/-71. | REVIEW REQUIRED; keep object. Suggested, not run: git branch rescue/orphan-continuity-f847 f847536a8c74058cab8199656ebc4933ac7c37c1. |
| b9d0599fda925de54298e498d72a69b52b415237 | WIP on 0244cf9; empty first-parent diff. | No content to recover. |
| 923e65d63378337fa8a16def0d1b8f5b69ca27c4 | WIP on bd684ba. Shortcut/import changes are in later commits; current CodeMunch confirms them. Old vendor binary superseded by 0.6.4. | No unique code found; preserve object until cleanup review. |
| 7a460eab1851c907cca4942e8bf4b994e54a6610; 46a7d632a7a329a4521ab9a2053b647d7a046b7f; 0ccd5bc535ceaef3d980acebcdf4d7a49c499082; 7d923ffd4150e964b5457a6263a729bbeae33069; 68547257c761b69ab391e84f5246dba04126ec9e | Five automatic index-on snapshots attached as WIP second parents; bookkeeping, not authored commits. | Do not cherry-pick. |

Verbatim unique probe delta against the reachable media branch tip:

```diff
@@ Dockerfile pnpm cache documentation
-#
-# Measured on this repo (608 packages): cold store 33.8s, warm store 7.2s
-# ("reused 608, downloaded 0"). NOTE when benchmarking: `docker build --no-cache`
-# starts the cache mount EMPTY, so it always reports "reused 0, downloaded 608"
-# and makes a working mount look broken. Force a re-run with a changed build arg
-# instead if you want to time a warm install.
```

Three probe commits share one exact tree, 1b3a6cac009c6338d2c07db33ee8b264e7acc9f5. Keep one object to preserve snapshot. No gc, pruning, reset, branch deletion, or stash apply ran.

## Uncommitted active-worktree state

- Tracked .claude symlink is deleted; a .claude directory with local files exists at that path.
- 17 untracked top-level agent/config directories: .agents, .augment, .codebuddy, .codewhale, .continue, .design, .factory, .gemini, .github, .kilocode, .kiro, .opencode, .qoder, .roo, .trae, .warp, .windsurf.
- No other tracked source changes.

Left untouched. Do not use git add -A or remove these during branch cleanup.

## Cleanup sequence — recommended, not executed

1. Preserve feat/tabs-polish and current worktree.
2. Keep f847536a8c74058cab8199656ebc4933ac7c37c1 until continuity carry-over is reviewed.
3. Keep fix/react-doc-imports-adagio until its prototype/demo is rejected or preserved.
4. Review whether to preserve the six-line Dockerfile comment difference in unreferenced probe tree 1b3a6cac009c6338d2c07db33ee8b264e7acc9f5. This object review is independent of branch-ref cleanup.
5. Six local refs are deletion-safe by reachability: feat/editable-tab-names-download-save, feat/enhanced-makefile-docker, feat/graphviz-doctype, feat/media-copy-snapshot, feat/modal-diagram-zoom-pan, feat/tab-system-redesign. No deletion command ran.
6. Keep remote refs and archive tags.

## Verification and limits

- Git: status, worktree list, branch/ref inventory, ls-remote, ahead/behind and patch checks, log --all --date-order -n 20, stash list, all 184 reflog entries, fsck, focused show/diff.
- GitHub CLI: open PR list and PR #1 details; PR #1 is only open result.
- CodeMunch: incremental refresh succeeded at 2026-10-12 20:13 UTC, 23,613 symbols. Nineteen files over 512 KB were skipped; absence cannot be proven for those files.
- Live dev: both module GETs returned 200.
- Disk preflight: C: had 165.51 GB free; cloud endpoint responded. No local model weights downloaded.
- DocMunch tool is unavailable. Historical document summaries use Git subjects, paths, and stats; not every old document body was re-read through DocMunch.
- Superpowers path is a broken symlink with no readable SKILL.md; its workflow could not be loaded. Branch-worktree-archaeology skill was followed.
- No tests/build/browser render ran; this was history/runtime-source audit. Context7, web, and GitHub code search were not needed for Git reachability or endpoint-source evidence.
