# r2026-11-10-doctype-contract-v2 — DocType contract v2 live exercise

- Verdict: **PARTIAL** — 9 of 11 items PASS. (b) and (i) FAIL.
- Build: worktree `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`, branch `fix/doctype-plugin-hardening` @ `cf74e8e`, served by `mdeditor-frontend-dev-1` on `https://adagio.local:5250`. The containers were not rebuilt; the lead had verified identity.
- Browser: the user's Chrome, `Profile 2` (me@lukezautke.com), own window HWND 7408846 opened with `--new-window`, moved to x 1280–2560 with `scripts/window-right-half.ps1`. The window was closed at the end.
- Input: user impersonation only. Clicks, keys and text went through `scripts/ctl-act-retry.ps1` with `-ExpectTitle`. The OS file picker was driven with SendKeys after checking the foreground title was `Open`. The URL drop was a real OS mouse drag of selected omnibox text onto the page.
- Screenshots: every `*.png` in this folder, taken before and after each action. Fixtures are in `fixtures/`.
- Agent: live-qa (Claude Opus 5.5), 2026-11-10.

## Results

| # | Item | Verdict | Evidence |
|---|---|---|---|
| a | Chips from the new-tab menu: MD, MMD, HTML, TSX, JSON, DRAW, DOT, URL | PASS | `a02-dropdown.png` (8 menu items), `a-tsx-created.png`, `a-url-created.png`, `a-md2-created.png` |
| b | Ctrl+K switcher groups Markdown / Diagrams / Data & web | **FAIL** | `b-ctrlk.png`, `b-ctrlk-type.png`, `b-click-input.png`, `b-ctlshot.png` |
| c | URL text drop, auto-fetch OFF: modal prefilled. ON: new URL tab | PASS | `c-off-dropped.png`, `c-autofetch-on.png`, `c-on-dropped.png`, `c-autofetch-off.png` |
| d | Malformed Excalidraw JSON gives the split shell. A valid scene gives the canvas | PASS | `d-emptied.png`, `d-malformed-pasted.png`, `d-valid-pasted.png` |
| e | `Article.url.html` opens as URL kind, title `Article` | PASS | `e-dialog.png`, `h-after-move.png` (chip `URL Article`) |
| f | The upload picker offers `.dot` files | PASS | `f-dialog-fixtures.png`, `f-dot-opened.png` |
| g | `\(x^2\)` becomes `$x^2$` in MD. JSON is unchanged | PASS | `g-md-pasted.png`, `g-json-pasted.png` |
| h | Empty `empty.md` opens an empty tab | PASS | `h-after-move.png` |
| i | `node bin\mde.mjs <file>.excalidraw` opens a tab | **FAIL** | `i-cli.log`, `i-cli-workaround.log` |
| j | Console: no new errors, no `[DocumentTypeRegistry]` warning at boot | PASS | `j-clear.png`, `j-reload-boot.png`, `z-capsule.png` |
| k | M001 cold render (report-only) | Recorded | `a-tsx-created.png` |

### b — defect: the switcher list is clipped and invisible

Ctrl+K opens the switcher. Only the `60 open` count shows, inside the toolbar row. The filter input, the group headers and the items are not visible, and typed text does not appear.

The keyboard path still works. During cleanup, Ctrl+K, typing `05-layered`, Down and Enter activated the right document (`z-r-enter.png`). The active document id confirmed it.

Root cause: `Tabs.Switcher` renders its dialog `absolute right-0 top-full` inside `ButtonGroup`. `ButtonGroup` has `overflow-hidden` (`node_modules/@abmex/ui/dist/components/button-group/ButtonGroup.js`). See `src/app/DocumentWorkspace.tsx:1040-1067`. The groups could not be checked visually. The grouping logic is at `DocumentWorkspace.tsx:609-619`.

### i — defect: the CLI cannot open files on the containerised dev server

Run 1 used `node bin\mde.mjs ...\fixtures\qa-cli.excalidraw` and exited 1 after 1142 ms:

```
Starting dev server...
Error: spawn pnpm ENOENT
```

There are three causes:

1. **Stale CA path.** `bin/mde.mjs` hardcodes `~/.local/state/mdeditor/dev-https/ca.crt`. That file does not sign the served certificate (`CERT_SIGNATURE_FAILURE`). The `.env` SSoT `MDE_DEV_TLS_DIR=C:/Users/me/AppData/Local/mdeditor/dev-https` holds the right CA, and it verifies with HTTP 200.
2. **Host path versus container.** `/api/mde-open` calls `fs.readFileSync` on the posted path inside the container. The container mounts only `/certs`, so a Windows host path is never readable. The CLI treats that as a failure and tries to restart the server.
3. **Restart fallback.** The restart spawns `pnpm` without a shell. On Windows `pnpm` is `pnpm.ps1`/`.cmd`, so the spawn fails with ENOENT and the process crashes on an unhandled `error` event.

Run 2 redirected `USERPROFILE` to a scratch home that held the correct CA. It is labelled as a deviating environment. It fixed cause 1 only, and exited 1 after 422 ms with the same ENOENT. The CLI targets `https://127.0.0.1:5250` (`DEFAULT_CANDIDATE_ORIGINS`), which is the same server as `https://adagio.local:5250`.

## Console (j)

The console was cleared, then the page reloaded with DevTools open (`j-reload-boot.png`). Boot logged no errors and no `[DocumentTypeRegistry]` warning.

These baseline entries are not from the change:

- Four `[Violation] Permissions policy violation: unload` lines from `utils.ts:1087`. That file is not in `src/`; it belongs to a Chrome extension content script.
- The `Content script active (Isolated Ollama Mode)` info line, also from an extension.
- An `aria-hidden` focus warning when the editor capsule hid the source editor while the textarea had focus. This is an accessibility warning in the app, not part of this change.

The Issues badge showed one item that was not opened.

## Metrics

| Metric | Value | Baseline / bands | Band |
|---|---|---|---|
| M001 React doctype cold render | ≤ 1.2 s | 15 / 30 / 60 s | ok |
| CLI wall time (run 1) | 1142 ms, exit 1 | none | n/a |

M001 is limited by screenshot cadence. It was measured on the default component, which has no npm imports, so it is not an RDX fixture run.

## Data safety

- Documents before: 52 (`state-before.json`). Documents after: 52 (`state-after.json`, `state-after-bytes.json`).
- The id sets are identical. The comparison found 0 differences.
- All 13 test documents were deleted through the tab close button.
- Content comparison found 0 documents with an ASCII-level difference. The byte-level differences came from decoding curl's console output, not from the data.
- Settings were restored with `urlDragAutoFetch=false`. The active document was restored to `doc-1793256858478-5`, and `isExpanded=true`.
- Observation: document `doc-1793256858478-5` had the title `merlyn-astra#5` in `state-before.json` and `05-layered` afterwards. It already appeared as `05-layered` in the first action screenshot, before any edit. It looks like the app retitled the HTML document on load. This is unconfirmed and was left as found.

## Contamination window check

The lead reported that another agent put temporary plugin files (csv, board, plantuml, toml) in the hot-reloaded worktree from about 05:34Z to 05:38Z. The page first loaded at 05:36:13, inside that window.

Every new-tab menu screenshot shows exactly the 8 expected items and no CSV, Board, PlantUML or TOML entry. This covers `a02-dropdown.png`, all of `a-*-menu.png` and `d-menu.png`. No tab chip of those kinds appears in any screenshot.

The console boot check for item j came from the 05:54 reload, after the window closed. No steps needed to be redone.

## Blockers solved

- kb MCP unreachable (master-kb ECONNREFUSED, no kb tools in the session). The ledger block was staged to `~/.claude/deferred-kb-sync/`.
- The automation tooling has no drag-and-drop. A real OS mouse drag (`mouse_event`) carried selected omnibox text onto the page.
