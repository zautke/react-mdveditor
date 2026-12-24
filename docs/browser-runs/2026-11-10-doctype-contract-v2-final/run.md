# r2026-11-10-doctype-contract-v2-final: doctype live battery a-k (replay)

**Verdict: PASS. 11 of 11 items PASS. Data safety PASS: 52 of 52 pre-existing documents byte-identical, U+FFFD total 8349 before and after.**

## Build identity and freeze

- Worktree `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`, branch `fix/doctype-plugin-hardening`, HEAD `e2f260c`. The lead declared `489489e`; `git diff --stat 489489e e2f260c` touches only `docs/document-type-plugin-api.md`, so served code equals `489489e`.
- `mdeditor-frontend-dev-1` id `69d3e4d01b4d`, created 2026-11-11T06:49:28Z, healthy, compose `working_dir` = the worktree. Mounts: only `/certs` (ro). No `docker compose --watch` process running.
- `mdeditor-db-sidecar-1` created 2026-11-11T06:47:29Z, healthy (UTF-8 body fix `e7528b1`).
- Containers were not touched. No dev server started.
- `git status --porcelain` at start and end: identical apart from this run folder (untracked: the three `docs/browser-runs/2026-11-10-doctype-contract-v2*` folders).
- Run window: 06:50:22Z (orientation) to 07:13:04Z (final parity read).

## Browser

- Chrome `Profile 2` = `me@lukezautke.com` (Local State `profile.info_cache`).
- Pre-check: `chrome-extension-ctl.ps1 -Action windows` listed one Chrome window (user's, Prime Video). `POST /api/mde-open {"files":[]}` returned `clients:0` at 06:51:40Z, so no mdeditor page was connected. After my page loaded: `clients:1`.
- Page opened with `chrome.exe --profile-directory="Profile 2" --new-window https://adagio.local:5250/?qa=r20261110final`, HWND `11210248`, moved to right half (`window-right-half.ps1` OK).
- **Finding:** HWND 11210248 also holds many restored tabs, among them a discarded `https://adagio.local:5250/?qa=recheck` tab from an earlier agent run. A discarded tab does not connect, so the client-count check could not see it. After my tab was closed with `Ctrl+W` it became the active tab (blank, `clients:0`, data unchanged at 07:13:04Z). Not on my allow-list, so left open for the lead. Window not closed because it holds the user's tabs.
- Input: `ctl-act-retry.ps1` click/type/keys with `-ExpectTitle`, `dlg.ps1` SendKeys guarded on title `Open`, `drag.ps1` user32 OS drag guarded on foreground title. Screenshot after every action.

## Results

| Item | Verdict | Observed | Evidence |
|---|---|---|---|
| a new-tab menu | PASS | 8 items (GraphViz, Mermaid, Excalidraw, React, JSON, Web Article, HTML, Markdown); 9 tabs created with chips MD MMD HTML TSX JSON DRAW DOT URL MD (`Untitled-53` ... `Untitled-61`) | `a02-dropdown.png`, `a-*-menu.png`, `a-*-created.png` |
| b Ctrl+K switcher | PASS (regression fixed) | dialog visible with input, `61 open`; `Draw` filters to `Drawing-58`; `-5` shows groups MARKDOWN / DIAGRAMS / DATA & WEB | `b-ctrlk.png`, `b-ctrlk-type.png`, `b-ctrlk-groups.png`, `b-escape.png` |
| c URL drop | PASS | OFF: "Fetch URL" modal prefilled `https://example.com`; Cancel; ON: tab "Example Domain" (URL); restored `urlDragAutoFetch=false` | `c-*.png` |
| d Excalidraw paste | PASS | malformed: kind DRAW, "Excalidraw scene is invalid", "Expected double-quoted property name in JSON at position 74"; valid: canvas with one rectangle | `d-malformed-pasted.png`, `d-valid-pasted2.png` |
| e upload `.url.html` | PASS | chip URL, title `Article`, preview "hi" | `e-dialog.png` |
| f upload `.dot` | PASS | filter "Custom Files (...)" lists `qa-graph.dot`; opens as DOT with nodes a, b and an arrow | `f-dialog-fixtures.png`, `f-dot-opened.png` |
| g LaTeX paste | PASS | MD: `$x^2$` rendered as x squared; JSON: `\(x^2\)` verbatim plus "Invalid JSON" badge | `g-md-pasted.png`, `g-json-refocus.png` |
| h upload empty | PASS | chip MD, title `empty`, empty editor, no toast | `h-after-move.png` |
| i CLI | PASS (regression fixed) | `--help` exit 0, 94 ms, usage printed; open exit 0, 158 ms, "Opened 1 file(s) in mdeditor"; exactly one `qa-cli` doc (`doc-ext-11f19b65c7bc`, excalidraw); no new window, no new browser tab (Chrome active tab stayed on the QA page); `MDE_CANDIDATE_ORIGINS` unset | `i-cli-help.log`, `i-cli.log`, `i-cli-tab.png` |
| j boot console | PASS | after clear and F5: only "Navigated to" and extension info "Content script active (Isolated Ollama Mode)" (`content.js:2`); no errors; no `[DocumentTypeRegistry]` line; 1 Issue, 4 hidden (verbose) | `j-clear.png`, `j-reload-boot.png`, `j-issues.png` |
| k M001 | PASS (recorded) | default React component rendered in `a-tsx-created.png` taken 1200 ms after the click: M001 <= 1.2 s, band ok | `a-tsx-created.png` |

Negatives: c OFF (modal, no tab) PASS; d malformed (declared parse error, no canvas) PASS; g JSON (no conversion) PASS.

## Console

- Before reload (session): 6 grouped `[Violation] Permissions policy violation: unload` (Chrome extension, as run 1 baseline) and one `aria-hidden` focus warning on the toolbar after closing Settings (app-side accessibility warning, also in run 1 baseline, not from this change).
- Boot after reload: clean, see item j.

## Data safety

- Hash = SHA-256 of UTF-8 `title + U+0000 + content`; U+FFFD counted in title+content; JSON parsed as UTF-8 by Node.
- Before: 52 docs, 8349 U+FFFD, active `doc-1793256858478-5`, isExpanded true, settings `{"urlDragAutoFetch":false,"tabOrientation":"horizontal","theme":"dark","themeTransitionMs":550}`.
- After: 52 docs, 8349 U+FFFD, 0 missing, 0 extra, 0 changed; same active, isExpanded, settings. Re-checked at 07:13:04Z after the old QA tab surfaced: identical.
- 15 test documents created and closed by an id allow-list (ids absent from `state-before.json`): 9 menu, `Untitled-62` (d), `Article`, `qa-graph`, `empty`, `qa-cli`, `Example Domain`.
- `doc-1793256858478-5` title untouched (`05-layered`). No restore script run.
- Files: `state-before.json`, `state-after.json`, `state-after-2.json`, `fffd-hash-before.json`, `fffd-hash-after.json`, `fffd-hash-after-2.json`, `fffd-hash-table.md`.

## Tooling notes

- `ctl` SendKeys rejects `^a^v` as one string; sent as two actions.
- When the QA window lost foreground, `window-shot.ps1` returned a stale frame (`g-json-pasted.png`, `g-json-pasted2.png`); a click to refocus gave the true frame (`g-json-refocus.png`). DB state confirmed the paste.
- JSON tab reached by Ctrl+K keyboard path (tab rail scrolled).

## Blockers solved

- Discarded tabs are invisible to the connected-client check. Route used: session-file scan (inconclusive), client count via empty `/api/mde-open`, then visual check after closing. Recorded as finding; recommend a pre-run tab audit of the profile window.
