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
   **Versions (org-wide policy, release-branch exceptions of 2026-10-26):** `development` and `main` use
   exactly `MAJOR.MINOR.PATCH`. A merge into `development` bumps MINOR (PATCH resets to 0); promoting
   `development` into `main` bumps MAJOR (MINOR and PATCH reset to 0). See § "Org-wide branch and version policy".
2. **Static gates:** `pnpm typecheck` 0, `pnpm lint` 0 warnings, `pnpm test` green (for a new document type, `docs/document-type-plugin-api.md` § 7.7 says which suites gate the plugin and how an environment-only failure elsewhere is reported). A known flake is
   named in the run ledger with its evidence, never silently ignored.
3. **Containers up FIRST.** Rebuild and recreate every container that serves the change
   (`docker compose -p mdeditor -f compose.yml -f compose.dev.yml up -d --build --force-recreate --wait --no-deps frontend-dev`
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
   - Screenshot before and after every action. While :5250 serves the checkout you are testing, write them outside it (it is frozen during the run) and copy them into `docs/browser-runs/<YYYY-MM-DD>-<slug>/` afterwards
     (`-Action shot -Out <file>`). Read every screenshot before the next action.
   - Exercise every acceptance criterion of the change, including both branches of any switch
     (e.g. Shared and Isolated preview; narrow and wide viewport).
   - Run against the user's real state (their documents), never a fresh profile.
   - **Field conditions only** (user directive 2026-10-12): never pre-warm caches, pre-install a
     fixture's packages or seed anything so the run passes. Cold paths (a first-time package
     install) are part of the test, and their latency is an acceptance metric: a stall is a bug.
5. **Error gate.** Open DevTools by keyboard (`Ctrl+Shift+J`), clear, reload, exercise, read the
   console. Zero new errors attributable to the change. Baseline errors are listed with their
   source, not waved away.
6. **Failure in 3–5** → stop. Fix, then restart from step 2. Never report partial success as done.
7. **Chronicle.** Append a run entry to the kb run ledger
   (`projects/mdeditor/mdeditor-automation-run-ledger-append-only`) and write
   `docs/browser-runs/<run>/run.md`: build/commit identity, profile, every step, a gate table
   (PASS / FAIL / NOT TESTED with artifact path), defects found. Only then commit.
   The entry includes a **Metrics** block reporting every registered metric for the subsystems the run
   exercised (kb `projects/mdeditor/testing/metrics/mdeditor-test-metrics-registry`), and each value is
   appended to that metric's own append-only ledger citing the run id.
8. **Leave the app as found:** restore orientation, theme, editor state and preview mode.

## Org-wide branch and version policy (user directive 2026-10-13)

Organization-wide (kb `protocols/release/protocol-org-wide-branch-and-version-policy-development-and-main`):

- `development` is the working branch; every feature/fix branch is cut from it and returns by PR.
- `main` is the progression of thoroughly tested and verified, across-the-board working versions; it only
  receives `development` by PR.
- **Release branches use exactly three numbers.** `development` and `main` carry `MAJOR.MINOR.PATCH`, never a
  BUILD, a fourth number or a branch suffix (user correction 2026-10-26; supersedes the 2026-10-13 table):

  | Event | Bump | Resets |
  |---|---|---|
  | PR merged into `development` | MINOR + 1, e.g. `1.4.2` → `1.5.0`, + a new entry in `CHANGELOG.md` in the version-bump commit + the version tagged in git and pushed | PATCH → 0 |
  | `development` promoted into `main` | MAJOR + 1, e.g. `1.5.0` → `2.0.0` + the version tagged in git and pushed; no new `CHANGELOG.md` entry | MINOR → 0, PATCH → 0 |

- Other internal branches may keep `MAJOR.MINOR.PATCH.BUILD-<branch>` with BUILD + 1 per commit. Externally
  constrained version fields, **including npm `package.json`**, always follow their ecosystem's format:
  never a four-number stamp there, even on a feature branch.
- **Deterministic, non-negotiable:** `package.json` `version` is updated in the same step as every bump and
  immediately afterwards mirrors **exactly** the current release version (`MAJOR.MINOR.PATCH`); never ahead of
  or behind what is deployed.
- **Release notes:** `CHANGELOG.md` is the single release-notes file. There is no `changeset.md`.
- **Tag format:** `v` prefix, **no branch name** and no fourth number — `vMAJOR.MINOR.PATCH`, e.g. `v1.5.0`
  (merge into `development`) or `v2.0.0` (promotion to `main`).
- Canonical protocol: kb `protocols/release/protocol-org-wide-branch-and-version-policy-development-and-main`.

- **Planned, mandatory once built:** a battery of end-to-end and cross-concern tests — a full exercise of
  the set of all possible user paths through all functionality — must pass **in its 100 % entirety** before
  any merge into `main` is allowed. Noted here only; design deferred.

## Hard metrics, deliberate negatives, deviating environments (user directive 2026-10-13)

- **Metrics registry:** kb `projects/mdeditor/testing/metrics/mdeditor-test-metrics-registry` (under the
  testing hub `projects/mdeditor/testing/mdeditor-testing-hub`). Each registered metric has its own
  append-only ledger; once registered, it is recorded on every later run of its subsystem for the rest of the
  project. First metric: **M001 React doctype cold render time** — bands moderate 15 s / high 30 s / critical
  60 s, **record and report only** (no limit) until a major degradation trend appears.
- **Deliberate-error tests are first-class** and reported positively: a negative test PASSES when exactly its
  declared failure appears (error text, console entries, status) and nothing else; its console is compared
  with the declared set, then cleared before the next test.
- **Environment-deviating runs** (e.g. blocking the package registry) are avoided in almost all cases. A
  small case with significant, considered value may run only if **two independent reviews agree**; its
  results are labelled and never count toward field-condition metrics.

## Console must be empty before cleanup (user directive 2026-10-12)

Before any agent cleans up or closes down open work after a live run, the DevTools console of the
window under test must show **zero errors** (screenshot of the console with the error counter).
Errors attributable to an unrelated, pre-existing document are recorded with their source in the
run ledger; errors from the change under test block cleanup and send the run back to step 6.

## React doctype — full exercise (canonical, user directive 2026-10-12)

> **FROZEN STANDARD (RDX v1.0.0, ratified 2026-10-13): closed for modification, open for extension.**
> Fixtures 01–03 are the non-negotiable canonical base; `test_samples/react-doctype-exercise/canonical-fixtures.test.mjs`
> fails on any byte change. Extend with `04+` fixtures and added stages only; never edit 01–03 or weaken a gate.
> Full standard (fixtures verbatim, gates G0–G12, pressure matrix, coverage gaps): kb
> `projects/mdeditor/protocols/react-doctype-exercise-canonical-standard`. Reference run and the quality bar for
> every future agent: kb ledger entry "★ r2026-10-13-react-doctype-exercise — CANONICAL CONSOLIDATED ENTRY".
> Restore includes the **active document** (closing tabs activates a neighbour; `activeDocId` is global).

Required for any change touching the React Component doctype (`src/lib/react-preview/**`,
`src/components/markdown/ReactPreview.tsx`, `module-sidecar/**`). Fixtures:
[`test_samples/react-doctype-exercise/`](../../test_samples/react-doctype-exercise/):

| # | Fixture | Pressure |
|---|---|---|
| 1 | `01-analytics-dashboard.tsx` | recharts (ResizeObserver/SVG), date-fns + `date-fns/locale` subpath, lucide-react, clsx, generics, reducer union, `satisfies` |
| 2 | `02-kanban-store.tsx` | zustand + `zustand/middleware/immer` subpath (package hooks need one React), immer, framer-motion, nanoid, zod, TS `enum` |
| 3 | `03-form-markdown-tabs.tsx` | react-hook-form + `@hookform/resolvers/zod` scoped subpath, `@radix-ui/react-tabs`, react-markdown + remark-gfm, react-syntax-highlighter style subpath, context, forwardRef, useId, dynamic Tailwind class |

Procedure, user-impersonation only (click and type; paste with Ctrl+V counts as typing):

1. Containers up and the app loaded (step 3). DevTools console open (`Ctrl+Shift+J`) and cleared.
2. For each fixture in order:
   1. Click the new-tab menu (the chevron beside "+") → **New React Component**.
   2. Show the editor (edge capsule) if hidden, click into the editor, `Ctrl+A`, `Ctrl+V` the fixture
      (put it on the clipboard first: `Get-Content -Raw <fixture> | Set-Clipboard`).
   3. Wait for "Loading N packages" to clear; screenshot the render pane. Review it against the
      fixture's expected render (charts drawn / board with three columns / composer with tabs).
   4. Exercise one interaction in the render pane by click/type (toggle a region; add a task;
      switch to the Preview tab).
   5. Switch the preview to **Isolated**, screenshot, back to **Shared**.
   6. Screenshot the console: **zero errors** before loading the next fixture.
3. Cleanup: close the three test tabs (closing deletes their documents — required here), then
   screenshot the console one last time: zero errors.
4. Ledger entry with every screenshot and a PASS/FAIL row per fixture × mode.

## New-document Markdown routing regression

Run this extension when document creation, editing, or type detection changes. It does not replace
the frozen React fixtures above.

1. Record the active document and editor state. Click the **+ button itself**, without selecting or
   forcing a document type from its menu. Screenshot the new document and its default input.
2. Show the input pane, click inside it, select all, and type or paste a new Markdown document with
   a heading, emphasis, and a list. Capture screenshots before and after each action.
3. Verify the visible document-type identifier says **Markdown**, and the preview renders the heading,
   emphasis, and list. React Preview controls, starter component, and compilation errors must be absent.
   Do not manually choose Markdown to make this check pass.
4. Switch to another document and back, then reload. Verify the Markdown input, identifier, and rendered
   output remain correct. Record the console gate and the test document's identity in the run report.
5. Remove only the test-created document and restore the original active document and editor state.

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
5. Re-run `window-right-half.ps1 -Hwnd <h> -ExpectTitle '^Markdown Editor'` whenever the window may
   have moved (it is idempotent and refuses a window whose title does not match).
6. **Every `act` carries `-ExpectTitle '^Markdown Editor'`.** `ctl-act-retry.ps1` refuses `act` without
   it, and the title is checked *before* the window is focused. A handle is not an identity: on
   2026-10-12 the handle being driven ended up showing the user's Merlyn tab while they typed, and an
   F5 meant for the preview reloaded their tab. If the title does not match, stop and open a new window.
7. If the user is typing in Chrome, do not take focus; wait until the input surface is free.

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
