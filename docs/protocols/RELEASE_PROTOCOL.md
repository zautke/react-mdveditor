# Release Protocol — mdeditor (NON-NEGOTIABLE, MANDATORY)

**Status:** ACTIVE. Adopted 2026-10-12 by user directive.
**Source:** the Merlyn / wxt-prompt release protocol and its browser-automation SSoT, copied verbatim into
[`merlyn-source/`](merlyn-source/) and adapted here for a web app.
**kb:** `projects/mdeditor/protocols/mdeditor-release-protocol-mirror` (mirror) ·
run ledger `projects/mdeditor/mdeditor-automation-run-ledger-append-only` (append-only).

> A feature is **not done** until a live run in the user's real Chrome has proved it by
> **user-impersonation only** (click, type, keys, paste), with screenshots, and the run is
> chronicled in the run ledger. Unit tests, typecheck, curl and DOM queries are
> preconditions, never proof. No agent may say "done", "works" or "verified" without this.

User directive, 2026-10-12 (verbatim, abridged): "how the fuck can you call the sidecar work done
when you haven't even live tested the working app ... get the app containers up and working FIRST,
then navigate this feature and provide USER-IMPERSONATION NAVIGATION ONLY (click and type)
evidence-based proof ... the protocol REQUIRES all live-runs be chronicled in a run-ledger note."

## The workflow (every commit that changes behaviour)

0. **Survey concurrent work** before any commit, push or PR: `git fetch --all --prune --tags`,
   `git log <base>..origin/development`, `gh pr list --state all`, remote branches,
   `git worktree list`. Other agents and hosts commit here too.
1. **Branch.** Feature work lives on `feat/*` / `fix/*` off `development`, lands by PR into
   `development`, and `development` is promoted to `main` by PR. **Never merge a PR before the
   review bots (Copilot, Codex) have posted and every finding is fixed or answered.** (2026-10-12:
   PR #2 was merged 3 minutes before two bot reviews landed with 7 findings.)
   **Triage bot findings; do not obey them.** The bots lack this org's and project's context. A finding
   whose premise does not hold here, or whose fix breaks a project rule (config SSoT in `.env`, no
   hardcoded duplicates, unique ports, …), is declined with a PR reply naming the rule. (2026-10-12:
   an in-file `${MDE_SIDECAR_BIND_ADDR:-127.0.0.1}` default suggested by Codex was applied, then
   reverted in `50b0df3` by user directive.)
2. **Static gates:** `pnpm typecheck` 0, `pnpm lint` 0 warnings, `pnpm test` green. A known flake is
   named in the run ledger with its evidence, never silently ignored.
3. **Containers up FIRST.** Rebuild and recreate every container that serves the change
   (`docker compose -f compose.yml -f compose.dev.yml up -d --build --wait --no-deps frontend-dev`
   for :5250; sidecars with plain `compose.yml`). Then:
   - `docker compose ps`: every service `healthy`;
   - prove identity: the dev server serves the changed source (fetch a changed file through the
     dev origin and find the new code), not a stale image;
   - open `https://adagio.local:5250` (https, not http) in the target profile and screenshot the
     loaded app **before** touching the feature.
4. **Live exercise — user-impersonation only.**
   - Real Chrome, target profile **me@lukezautke.com** (adagio `Profile 2`, largo `Default`).
     Audit profiles from Chrome's `Local State`; map the window with
     `pwsh scripts/chrome-extension-ctl.ps1 -Action profile -Hwnd <h>`.
   - Drive it like a user: `pwsh scripts/ctl-act-retry.ps1 -Action act -Hwnd <h> -X -Y / -Text / -Keys`
     (or claude-in-chrome `computer` clicks and typing when its extension is connected **in the
     target profile**). JavaScript/DOM evaluation may help diagnose; it is **never** evidence.
   - Screenshot before and after every action into `docs/browser-runs/<YYYY-MM-DD>-<slug>/`
     (`-Action shot -Out <file>`). Read every screenshot before the next action.
   - Exercise every acceptance criterion of the change, including both branches of any switch
     (e.g. Shared and Isolated preview; narrow and wide viewport).
   - Run against the user's real state (their documents), never a fresh profile.
5. **Error gate.** Open DevTools by keyboard (`Ctrl+Shift+J`), clear, reload, exercise, read the
   console. Zero new errors attributable to the change. Baseline errors are listed with their
   source, not waved away.
6. **Failure in 3–5** → stop. Fix, then restart from step 2. Never report partial success as done.
7. **Chronicle.** Append a run entry to the kb run ledger
   (`projects/mdeditor/mdeditor-automation-run-ledger-append-only`) and write
   `docs/browser-runs/<run>/run.md`: build/commit identity, profile, every step, a gate table
   (PASS / FAIL / NOT TESTED with artifact path), defects found. Only then commit.
8. **Leave the app as found:** restore orientation, theme, editor state and preview mode.

## adagio (Windows) only — agent windows live on the RIGHT half of the monitor

User directive 2026-10-12, confirmed live: the user works on the **left half** of adagio's single
monitor (2560×1440, work area 0,0–2560,1392). Every browser window an agent drives sits on the
**right half** (x 1280–2560). Not applicable to largo/macOS.

1. Open your own window; never drive a window the user is using:
   `chrome.exe --profile-directory="Profile 2" --new-window https://adagio.local:5250/`
   (Chrome ignores `--window-position/--window-size` when it is already running, so do not rely on them.)
2. Find its HWND (diff `chrome-extension-ctl.ps1 -Action windows` before/after) and move it at once:
   `pwsh scripts/window-right-half.ps1 -Hwnd <h>` — per-monitor-DPI-aware (`PER_MONITOR_AWARE_V2`),
   `SW_RESTORE` first, `GetMonitorInfo(MonitorFromWindow).rcWork`, `SetWindowPos` to the right half;
   prints `OK` or exits 1. `-List` prints the monitors.
3. Screenshots that need no input: `pwsh scripts/window-shot.ps1 -Hwnd <h> -OutFile <png>`
   (`PrintWindow` with `PW_RENDERFULLCONTENT`, does not take focus).
4. **Taking focus is allowed** for click/type/keys (user-impersonation requires it; user 2026-10-12:
   "You can take focus ... I'm watching educational videos"). Never move, resize or type into a window
   the agent did not open.
5. Re-run `window-right-half.ps1` whenever the window may have moved (it is idempotent).

Sources (checked 2026-10-12): learn.microsoft.com "Positioning Objects on Multiple Display Monitors",
"Multiple Monitor System Metrics" (use `GetMonitorInfo`, not `SM_CXSCREEN`/`SPI_GETWORKAREA`),
`PROCESS_DPI_AWARENESS` (unaware callers get virtualized coordinates); AutoHotkey forum t=83895
(Chrome ignores position switches when already running).

## Hazards specific to mdeditor

- **All state is shared.** Documents, `activeDocId`, `isExpanded` and `userSettings` live in the
  db-sidecar and every open client (any profile, any machine) reads and writes them. Never close a
  tab or delete a document on :5200/:5250 (closing deletes the document); use
  `apps/tabbar-harness` for destructive flows.
- **The user may be at the keyboard.** If `act` reports `could not bring window`, the user holds the
  foreground: `scripts/ctl-act-retry.ps1` retries. If the user is working **in the window you are
  driving** (new tabs appear, the window moves), stop sending input, open your own window
  (`chrome.exe --profile-directory="Profile 2" --new-window <url>`) and tell the user at once
  which window may have received input.
- `-Action profile` opens a `chrome://version` tab; close it (`-Keys '^w'`) before screenshots.
- `curl.exe` on Windows needs `--ssl-no-revoke` for the private dev CA.

## Tooling (copied from wxt-prompt, `67f35fc`)

- `scripts/chrome-extension-ctl.ps1` — Windows UI Automation: `windows`, `profile`, `open`, `shot`,
  `act` (window-relative click, `-Text`, `-Keys`). The extension-management actions
  (`status`/`load`/`reload`) are Merlyn-specific and unused here.
- `scripts/chrome-extension-ctl.sh`, `scripts/chrome-extension-eval.sh` — macOS twins (largo).
- `scripts/ctl-act-retry.ps1` — foreground-contention retry wrapper.

Related: [`../BROWSER_AUTOMATION_AND_TESTING.md`](../BROWSER_AUTOMATION_AND_TESTING.md) (web-app
evidence gates 1–8, payload skeletons, gotchas).
