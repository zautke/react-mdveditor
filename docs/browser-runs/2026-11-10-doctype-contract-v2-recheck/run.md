# r2026-11-10-doctype-contract-v2-recheck — FAIL

Recheck of items (b), (i) and (j) from `r2026-11-10-doctype-contract-v2` after fixes `66dde50` and `965c271`.
Runner: live-qa subagent `dtp-live-qa-2` (Claude Opus 5.5), lead session `02c8a0e9`. Time window: 06:12Z to 06:30Z on 2026-11-11.

## Build identity
- Worktree `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`, branch `fix/doctype-plugin-hardening` @ `965c271`.
- `docker inspect mdeditor-frontend-dev-1` working_dir label = worktree path (checked at 06:12Z and 06:16Z).
- The container was **started at 06:15:21Z by an actor outside this run**: restart count 0, and no compose command was issued here.
  - Before that start, the Vite middleware was stale: `POST /api/mde-open` with a content payload returned `opened:0`.
  - After it, the middleware returned `opened:1`.
- No rebuild was done by this run.

## Results
| Item | Verdict | Evidence |
|---|---|---|
| b Ctrl+K | **PASS** | `b-01-ctrlk.png` shows the full popup with input, list, MARKDOWN header, footer and "54 open". `b-02-filter-qa.png` shows DIAGRAMS with 2× qa-cli Excalidraw. `b-04-filter-untitled15.png` shows DATA & WEB. In `b-05-enter.png`, Enter switched to Untitled-15 (html), confirmed via `/api/db/state`. |
| b narrow | residual, reported | Chrome clamps the window at about 673 px, so a viewport under 640 px was not reachable this way. At that width the popup is fully visible (`b-07-narrow-ctrlk.png`). |
| i CLI `--help` | **FAIL** | `i-cli.log`: exit 1, "File not found: …\--help". No usage handler exists; `--help` is treated as a path. |
| i CLI field run | **FAIL** | `i-cli.log`, 2 runs: exit 1 after about 0.6–1.1 s, "Failed to open files after 3 error(s)". |
| i CLI workaround (deviation) | PASS, labelled | `i-cli-workaround.log`: with `MDE_CANDIDATE_ORIGINS=https://127.0.0.1:5250`, exit 0, wall 743 ms, "Opened 1 file(s)". A DRAW tab `qa-cli` shows the fixture rectangle (`i-05-after-workaround.png`, `i-07-close-stray.png`). |
| j console | **FAIL** | `j-02-reload-console.png`: the boot after reload is clean (only extension info lines). In the run session, 2× `Failed to load resource 409 /api/db/state/documents` plus `[storage] write rejected (409); re-reading and merging server state`. The 6× "Permissions policy violation: unload" lines are HTML-preview content (baseline). |

## Defects
1. **CLI picks prod :5200 first.** The prod nginx SPA fallback answers `GET /api/mde-status` with HTML 200, which the legacy probe in `isServerReady` accepts. `POST /api/mde-open` then fails there. Recovery treats 127.0.0.1 as local and runs `launchLocalDevServer`.
2. **Recovery spawns a detached host `pnpm dev`.** That runs `node --env-file=.env scripts/adagio-dev.mjs`, which runs `docker compose up --detach --wait db-sidecar module-sidecar` from the worktree. Two trees were spawned on every failing run, and this runner killed them. The containers were unaffected: sidecars were up 27 h throughout.
3. **`openBrowser` opens app tabs at `127.0.0.1:5200` / `127.0.0.1:5250`.** These are origins other than `adagio.local:5250`, and they opened in the agent window.
4. **One CLI open created two documents.** Both `doc-1794378005477-1` and `doc-1794378013194-1` were titled qa-cli. Two connected clients each handled `mde:open-files` and/or `/api/mde-pending`.
5. **DATA CHANGE to 8 user docs.** Content gained UTF-8 mojibake: a dash became U+FFFD sequences. Ids: 1787443188378-3, 1791405033796-1, 1791827445058-3, 1791827506011-4, 1791859153075-1, 1793057614321-1, 1793061999807-2, 1793255495465-2. The probable cause is the extra-origin tabs from defect 3 syncing stale local caches; the 409s fit this. Attribution is unverified because the db-sidecar has no logs. Pre-run content is in `state-before.json`. The lead was alerted, and no restore was written.
6. **`--help` is unsupported.**

## Data safety
- Count 52 before, 52 after; `Compare-Object` on the id set shows 0 differences. The allow-list was the 2 qa-cli docs, and both were closed by click (`z-04`, `z-05`).
- `activeDocId` was restored to `doc-1793256858478-5` (05-layered html) by Ctrl+K, Down, Enter. `isExpanded` True/True, and userSettings are equal.
- Content differs for the 8 documents in defect 5. Capture is deterministic: two piped re-reads are hash-identical to `state-after.json`. The byte-exact read is `state-after-bytes.json`.
- Freeze: no files were written under mounted paths by this run. `git status` at the start showed ` M docs/document-type-plugin-api.md`; at the end it was clean except for the browser-runs dirs. Another actor committed or reverted that docs file, which is outside the mounts. Another actor also started the container at 06:15:21Z.

## Lead corrections and containment (06:32Z)
- The 06:15:21Z container start was the lead's rebuild at 965c271 (194 s). The container does not hot-reload: only `/certs` is mounted. Evidence for b and i taken before 06:15:21Z ran against the old build. This means the 06:13–06:14 CLI runs were pre-fix; the 06:19 and 06:20 runs, b, and j ran on the rebuilt container.
- The earlier r2026-11-10 run's "contamination window" could not have affected the container: there are no mounts and no file watch, and those files appeared after the build.
- Containment: every tab that the CLI's openBrowser opened (at 127.0.0.1:5200 and 127.0.0.1:5250) was already closed by Ctrl+W inside the QA window, shown in `i-01`, `i-02`, `i-06` and `i-07`. The QA window itself was closed afterwards.
  - The Chrome window list now shows only the user's own window (`z-containment-windows.txt`). No other mdeditor tab or window is open in Profile 2.
- `state-contained.json` compared with `state-after-bytes.json`: 52 documents in both, id-set diff 0, and no further content or title change in any document.
- `doc-1793256858478-5` is left exactly as found, with title `05-layered`. Per the lead, it was not renamed.

## Cleanup
- Stray tabs from the CLI were closed with Ctrl+W (`i-01`, `i-02`, `i-06`, `i-07`). The QA window was closed with Ctrl+Shift+W.
- Spawned `pnpm dev` trees were killed; none remain.

## Metrics
| metric | value | band |
|---|---|---|
| CLI open wall (field) | 621–1099 ms, failing | n/a |
| CLI open wall (workaround) | 743 ms | ok |
| M001 | not measured (no React render in scope) | n/a |

## Helpers
- `r.ps1` is `a.ps1` with HWND 6950252. Its ExpectTitle regex adds `qa-cli|merlyn|layered|127\.0\.0\.1`.
- `win-size.ps1` is a title-guarded SetWindowPos used for the narrow test. Both are in the scratchpad.
