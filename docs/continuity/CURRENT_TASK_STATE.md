# CURRENT TASK STATE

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
