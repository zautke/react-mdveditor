# r2026-11-16-empirical-live-csv-cm6 — CSV + CM6 live acceptance and two-tab storage proof

- Verdict: **PARTIAL** — C1 PASS except the export write (defect D1), C2 PASS, C3a–e PASS, C4 PASS for the plugins (two by-design 409 conflict lines and pre-existing CORS lines reported separately). Step D stopped on one non-content difference (`isExpanded`), see below.
- Resumes `r2026-11-12-empirical-live-csv-cm6` (stopped on an agent usage limit).
- Build: `frontend-dev` swapped to worktree `C:\Users\me\dev\mdeditor-worktrees\emp-live-csv-cm6` (detached `13cbe38` plus uncommitted csv/cm6 plugin files). Sidecars and `frontend-prod` untouched (hardening worktree). Restore: rebuilt from `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening` (lead override, never main).
- Browser: Chrome `Profile 2` (me@lukezautke.com). Own window HWND 3934076 (`--new-window`), moved to x 1280–2560 with `scripts\window-right-half.ps1`. Title guard `^Markdown Editor with Live Preview - Google Chrome$` on every act.
- Input: user impersonation only. Clicks/keys/text through `scripts\ctl-act-retry.ps1 -ExpectTitle` (wrapped by `tools\step.ps1`: shot before, act, shot after). Timing-critical two-tab steps used `tools\typer.ps1`, one process issuing OS keystrokes and one OS mouse click, refusing unless HWND 3934076 is foreground with the expected title; PrintWindow shots (`scripts\window-shot.ps1`) before and after. OS file dialogs (Save, Open) were driven with Alt+N, typed paths and Enter/Save click after checking the dialog title.
- Diagnosis only (never proof): `tools\diag.mjs` and `dbcmp.mjs` GET `/api/db/state`.
- Agent: live-qa (Claude Opus 5.5), session 02c8a0e9, 2026-11-16 16:10–17:2x MST (23:10–00:2x Z).

## A. Pre-check

| Check | Result | Evidence |
|---|---|---|
| dbcmp vs `baseline-4266.json` | rev 4418, 52/52, missing [], changed [], extra [], fffd 8249/8249, active `doc-1783801804080-1`, isExpanded true, settingsEqual true | `dbcmp-A.summary.json`, `dbcmp-A.json` |
| Docker labels | all 5 mdeditor containers healthy, working_dir = hardening worktree | `precheck-A.log` |
| `.env` | main, hardening and emp `.env` byte-identical (SHA-256 4A2026…3A92) | this file |
| Chrome windows before | HWND 2821200 (Prime Video), 12979390 (ChatGPT). Not touched | `chrome-windows-A.log` |

## B. Swap

`docker compose -p mdeditor -f compose.yml -f compose.dev.yml --env-file .env up -d --build --force-recreate --no-deps --wait frontend-dev` from the emp worktree: exit 0, 145.5 s, healthy, label = emp worktree. `--no-deps --force-recreate --wait` added to the lead's command (spec § 7.10) so no sidecar is recreated. Served `/src/lib/document-types/index.ts` registers `csvPlugin` and `cm6Plugin`; `/api/ping` `{"ok":true}`; `/` 200. Evidence `swap-B.log`, `served-check-B.log`.

## Field condition found at launch

The first `chrome.exe --profile-directory="Profile 2" --new-window` started Profile 2 cold, so Chrome restored the user's previous Profile 2 session (58 tabs, two of them old 5250 app tabs) into the new window HWND 14814182, plus the launch tab. I closed only the launch tab (`00c-*`), left the restored window to the user, and opened a second clean window HWND 3934076 for the run (`01-own-window-loaded.png`). The restored user 5250 tabs were a third client during the run (field condition, not provoked). Tab lists: `tabs-at-open.log`, `tabs-restored-after-close.log`.

## Results

| # | Item | Verdict | Evidence |
|---|---|---|---|
| C1.1 | Menu shows "New CSV Table" (and "New CodeMirror Note") | PASS | `10-csv-open-newtab-menu-after.png` |
| C1.2 | Create: tab `Table-53`, chip `CSV`, default table renders | PASS | `11-csv-click-new-csv-after.png`, `diag-11.json` |
| C1.3 | Type CSV text, table preview updates live | PASS | `13-csv-type-row-after.png` |
| C1.4 | Ctrl+K lists it under "DATA & WEB" ("CSV Table") | PASS | `25-ctrlk-type-table-after.png` |
| C1.5 | Export extension: Save picker suggests `Table-53.csv`, type "CSV Table file (*.csv)" | PASS (name/type) | `14-csv-export-click-after.png`, `16b-*`, `17b-*` |
| C1.5b | Export write | **FAIL (D1)** | 3 saves (AppData path, home subfolder, default Downloads via Save button): no file written, title not renamed, no console warning. `15-*`, `16c-*`, `17c-*` |
| C1.6 | Paste detection: empty Markdown doc + Ctrl+V of CSV text becomes CSV | PASS | `20-*`, `21-paste-csv-text-after.png`, `diag-21.json` (kind csv) |
| C1.7 | File open: Upload button, OS picker, `Sales.csv` opens CSV tab titled `Sales` | PASS | `22-*`, `23-open-dialog.png`, `23b-*`, `23c-sales-opened.png`, `diag-23.json` |
| C1.8 | F5 persistence | PASS | `36-f5-check-table53-after.png` |
| C1.9 | CLI open (`node bin\mde.mjs`) | NOT RUN (optional per spec; Upload route used) | — |
| C2.1 | Create CodeMirror Note: `Note-56`, chip `CM`, editor shows default | PASS | `31-cm6-click-new-codemirror-after.png` |
| C2.2 | Type in the CodeMirror surface | PASS | `32-cm6-type-after.png`, `diag-34.json` |
| C2.3 | Switch away and back keeps the text | PASS | `33-*`, `34-cm6-switch-back-after.png` |
| C2.4 | F5 persistence | PASS | `35-f5-persistence-after.png` |
| C2.5 | Ctrl+K lists it under "DATA & WEB" ("CodeMirror Note") | PASS | `38-ctrlk-type-note-after.png` |
| C3a | 640 chars typed continuously (~30 s, act 41.9 s incl. shots) with Network open, filter `api/db`: one PUT `documents` 200, no 409; text on server (len 726) and after F5 | PASS | `40-*`–`44-c3a-f5-after.png`, `diag-43.json` |
| C3b | Tab 1 edits Table-53, tab 2 edits Sales ~1.5 s later (burst 16:43:46–16:43:55); both reload; both edits present; no "(local copy)"; docs 56 | PASS | `55-c3b-burst-*.png`, `56-*`, `58-*`, `diag-55.json`, `diag-58.json` |
| C3c | Tab 2 types and switches; tab 1 typed 270 chars for 16.9 s while tab 2's save landed and merged in: every char on server (`c3c-verify.json` contains+endsWith true), no local copy | PASS | `62-c3c-*`, `diag-62.json` |
| C3d | Tab 2 typed marker, Ctrl+W ~62 ms after the last key; after 20 s marker on server; visible in tab 1 **without reload** (Ctrl+K to Sales) | PASS (no reload needed) | `72-c3d-*`, `diag-73.json`, `75-c3d-tab1-open-sales-no-reload-after.png` |
| C3e | Tab 2 saved Sales (last key 16:51:50.41), tab 1 closed Untitled-54 at 16:51:52.92; both reloaded; doc stays closed (docs 55) | PASS | `87-c3e-*`, `88-*`, `90-c3e-tab2-f5-after.png`, `diag-87.json`, `diag-90.json` |
| C4 | Console: boot clean, no `[DocumentTypeRegistry]` warning, no plugin error | PASS | `04-reload-with-console-after.png`, `92-c4-console-panel-after.png` |

## Console (C4)

- Attributable to the CSV/CM6 plugins: none.
- Storage (13cbe38), during C3d/C3e: 2 × `PUT /api/db/state/documents 409 (Conflict)`, each followed by `[storage] write rejected (409); re-reading and merging server state`. Isolated, not a loop (max 1 consecutive). This is the designed conflict path; Chrome logs the 409 as an error line.
- Pre-existing, not from this change: Ollama extension `content.js` info lines; Issues badge 1–2. After step 100 (my click landed on the user's `merlyn-astra#5` HTML preview), 6 CORS / `net::ERR_FAILED` errors for `@vite/client`, `@react-refresh`, `src/main.tsx` from origin `null` at `:5250/#layer-flow` (defect D2).

## Metrics

| Metric | Value | Baseline / bands | Band |
|---|---|---|---|
| M001-analog: CSV doctype first render (click → shot) | ≤ 8.7 s (before-shot → after-shot incl. ~4 s tool start) | 15 / 30 / 60 s | ok (below moderate) |
| M001-analog: CM6 doctype first render (lazy codemirror chunk) | ≤ 8.9 s (same method) | 15 / 30 / 60 s | ok |
| First app load after the swap (cold Vite transform) | > 39.8 s and ≤ 137.3 s (blank at +39.8 s, rendered at the next shot; cadence-limited) | 15 / 30 / 60 s | high or critical (bound only) |
| Swap `up --build` frontend-dev | 145.5 s | 91.5 / 132 s prior | n/a |
| Boot `/api/db/state` GETs per page load | 3–4 × 3.78 MB (≈ 11–15 MB per load) | none | new observation |
| 409s per two-tab session | 2 isolated | > 5 consecutive = stop | ok |

M001 is registered for the React doctype; no React fixture ran here. The rows are labelled analogs.

## Defects

- **D1 export write silently does nothing (Chrome Save picker).** Repro: open any doc (here CSV `Table-53`), click the download button (toolbar, "Download file"), pick any folder (tested `C:\Users\me\mde-live-qa-2026-11-16\`, `%LOCALAPPDATA%\…\export\`, default Downloads), press Save. Expected file written and tab retitled to the file name. Observed: no file, title unchanged, no console warning (`handleSave` returns silently on `AbortError`, `DocumentWorkspace.tsx:954-956`); the target folder's mtime changed (a `.crswap` was created and removed). Host code, not the plugins. Root cause unverified.
- **D2 HTML preview anchor navigates the sandboxed iframe to the app.** Repro: open `merlyn-astra#5`, click an in-page `#layer-flow` link inside the HTML preview: the iframe loads `https://adagio.local:5250/#layer-flow` from origin `null`, the preview turns blank and the console logs 6 CORS/ERR_FAILED errors. No data effect (dbcmp clean).

## D. Cleanup and data

- Deleted by UI (tab close button): Untitled-54 (in C3e), Sales, Table-53, Note-56. Allow-list `allowlist.txt`.
- Active doc: closing Note-56 activated `merlyn-astra#5` (`doc-1793256858478-5`) by itself. My Ctrl+K at step 100 went to the Chrome omnibox because the click had focused the HTML preview iframe; the text was cancelled with Esc (`101-*`, `102-*`), nothing submitted.
- dbcmp D: rev 4438, 52/52, missing [], changed [], extra [], fffd 8249/8249, **active `doc-1793256858478-5`**, settingsEqual true, **isExpanded false** (A: true). Cause: my step 12 capsule click (show editor). STOP per rule; reported to the lead at 16:57; no reply by 17:00; not repaired by me. E and F then ran under the brief's "finish D, E, F regardless" clause (both are data-neutral).

## E. Restore

From `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`: same compose command, exit 0, 145.8 s. All 5 containers healthy, working_dir = hardening worktree; served `index.ts` has no csv/cm6 lines; `/` 200. dbcmp E: rev 4438, 52/52, changed [], extra [], fffd 8249/8249, active `doc-1793256858478-5`, isExpanded false, settingsEqual true. Evidence `restore-E.log`, `dbcmp-E.summary.json`, `103-after-restore.png`.

## F. Close-out

- Own window HWND 3934076 closed with Ctrl+W after its tab list showed one tab, the 5250 app (`tabs-own-before-close.log`, `104-*`, `chrome-windows-F.log`). Both QA tab-2 instances had been closed earlier (C3d Ctrl+W, step 91).
- Window HWND 14814182 (the user's restored Profile 2 session, 58 tabs including two old 5250 tabs) is left open: its tabs are the user's, not mine. Decision for the lead/user (it is a live 5250 client).
- Temp folder `C:\Users\me\mde-live-qa-2026-11-16` removed; `Sales.csv` kept in `fixtures\`. No processes left running (all tool processes exited).

## Blockers solved

- Chrome DevTools MCP failed to connect this session: console/network read from DevTools UI screenshots in the own window.
- Profile 2 cold start restored the user's session into the launch window: opened a second, clean window for all driving.
- One-process timing for two-tab steps (tool start-up is ~4 s per act): `tools\typer.ps1` (OS keystrokes + one OS click, foreground and title checked).

## Amendment (lead request, 2026-11-16 17:07–17:13 MST, on the restored hardening build)

- Own window HWND 48235930 (new, single tab, right half). The user's restored window HWND 14814182 was not touched.
- **isExpanded repair:** one click on the editor capsule (`111-*`). dbcmp: isExpanded true, changed [], extra [], active `doc-1793256858478-5`.
- **Export control (markdown, no csv plugin served):** new test doc Untitled-53 (`doc-1794874150228-1`). I used a new doc, not an existing one, because a successful save retitles the doc (`title: handle.name`), which would change a user document.
  - Route 1: typed the full path `…\export-control\Untitled-53.md` (durable run folder) in File name, then Enter (`114`, `115*`). No file.
  - Route 2: default Downloads with the suggested name `Untitled-53.md`, type "Markdown file (*.md)", Save button click (`116`, `117*`). No file, and the title was not renamed.
  - **Result:** markdown behaves exactly like CSV, so D1 is not a csv-plugin defect. It sits in the host save path, or in how the picker reacts to synthesized input (unverified). Downloads holds older `.md` files from 2026, so saves have worked for the user before.
- Cleanup: Untitled-53 closed by UI (`118-*`); `export-control\` was empty and removed. Final dbcmp: rev 4440, 52/52, missing [], changed [], extra [], fffd 8249/8249, active `doc-1793256858478-5`, isExpanded true, settingsEqual true (`dbcmp-amend-final.summary.json`). Window closed (`chrome-windows-amend.log`).

## The two 409s in C3 (console of tab 1, preserved log)

- **409 #1, C3d:** between 16:46:58 and 16:49:08. It is absent from the Network list in `62-c3c-typing-after.png` and present in `75-*`. It followed two `documents` 200s, so most likely tab 1's write raced the flush from closed tab 2. The tab stayed online: no offline indicator, the `events` stream stayed open (200), it re-read state and the next writes landed.
- **409 #2, C3e:** between 16:50:05 and 16:52:18, around tab 1's close of Untitled-54 at 16:51:52, 2.5 s after tab 2 saved Sales. The tab stayed online on the same evidence, and the close persisted (docs 55 after both reloads).
- Each 409 was followed by `[storage] write rejected (409); re-reading and merging server state`; never more than one in a row.

## Amendment 2 (lead request, 2026-11-16 17:16–17:25 MST): live check of 69eb9a4 (save + anchor fixes)

- Build: hardening worktree `69eb9a4`; frontend-dev healthy, recreated 00:16:02Z; served `DocumentWorkspace.tsx` contains `Writing the chosen file failed`. Chrome running 157.0.8103.39 (installed 157.0.8103.78 pending "Relaunch to update"). Own window HWND 18680286; user's window HWND 14814182 untouched.
- **V2 (D2 anchors): PASS.** merlyn-astra#5 active, preview full width. The `<a class="button" href="#layer-flow">Read selected layer flow</a>` (located in the doc source by read-only diagnosis) clicked at 397,578 (`122-*`). The preview stayed rendered and scrolled to "WITHIN THE SELECTED LAYER / L2 / Turn orchestration + events". Console unchanged: no CORS or ERR_FAILED lines. Document not edited; it stays the active doc.
- **V1 (D1 save): NOT FIXED by 69eb9a4.**
  - Steps: DevTools console open; new markdown test doc Untitled-53 (`doc-1794874869713-1`); Download file; the picker opened (window title "Warning: this site can see edits you make", default Downloads, type "Markdown file (*.md)") (`126-*`); Alt+N, typed `mde-save-check-172135.md`, Enter (`126b`, `127`).
  - Result: no file, tab not renamed, **no console line at all** (neither `[FileSave] Writing the chosen file failed…` nor `[FileSave] Save picker failed…`), and no fallback download in Downloads.
  - No blocking bubble or banner appeared in the window; the picker title is the one quoted above.
  - Reading of the served code (diagnosis, not a guess at Chrome's reason): the only silent exit is `catch … if (error.name === 'AbortError') return` around `showSaveFilePicker`. So the picker promise itself rejected with AbortError after Save was confirmed, and the new write-failure branch was never reached.
  - The AbortError message is not logged by the app, so it was not captured. Next diagnostic: log the error in the AbortError branch, or "Pause on caught exceptions" in DevTools.
- Cleanup: Untitled-53 closed by UI; no files were created. dbcmp: rev 4442, 52/52, missing [], changed [], extra [], fffd 8249/8249, active `doc-1793256858478-5`, isExpanded true, settingsEqual true. Window closed (`chrome-windows-amend2.log`).

## Amendment 3 (lead request, 2026-11-16 17:27 MST onward): capture of the save-abort message on 551e635 (STOPPED, Docker engine down)

- Precheck 17:27: `551e635` served (`console.info("[FileSave] No file chosen:", error.message)` present). frontend-dev healthy, recreated 00:27:13Z. dbcmp rev 4442 clean, active `doc-1793256858478-5`, isExpanded true. Own window HWND 8128380. Console open (Default levels, which include Info). Test doc Untitled-53 (`doc-1794875339089-1`) created (`130`–`132-*`).
- 17:29–17:32, attempt 1, first try: `ctl-act-retry` could not take the foreground in 30 tries. The foreground was "Settings - Docker Desktop" (HWND 4657548), which fully covered my window on the right half. No input was sent.
- Added `tools\when-idle.ps1` (waits for no user input) and `tools\raise.ps1`. raise.ps1 sets my window topmost without activating it, clicks once on its own empty tab strip, then sets it back to not-topmost. Docker Desktop was never touched.
- 17:38:51, attempt 1, second try: my window came to the front, but the 5250 tab already showed "Storage offline — changes are saved locally and will sync automatically" and a stream of `net::ERR_CONNECTION_REFUSED` on `/api/db/health` and `/api/db/state`. No picker appeared, so there is no save result (`134-a3-route1-console.png`).
- 17:42: `docker ps` and `docker info` return "500 Internal Server Error … dockerDesktopLinuxEngine/v1.56"; curl to 5250 exits 7. Docker engine down = STOP condition; reported to the lead at 17:43. Holding.
- Open: test doc Untitled-53 is still on the server (delete by UI once 5250 is back). My window is still open on a single 5250 tab, which holds no edits other than that doc. Attempts 2 and 3 were not run.
- 17:45 HOLD per lead (Docker Desktop stopped deliberately). No helper loops running; own window HWND 8128380 closed with WM_CLOSE after a title check (no input sent). Left: test doc Untitled-53 (doc-1794875339089-1) in the DB; the user's window HWND 14814182 untouched. Amendment 3 resumes on the lead's message.
- 17:46 RESUME attempt: lead reported Docker back, but at 17:46 docker ps fails (npipe dockerDesktopLinuxEngine not found), no Docker Desktop processes, 5250 curl 000. My new window HWND 524360 opened at the left (3,10) on a 'connection' page (135-a3-resume-5250-down.png); closed at once with WM_CLOSE after a title check, no input sent. Holding again.
- 17:59 RESUME (lead: Docker stable for 9 min). My own check found all 5 containers "Up 9 minutes (healthy)", 5250 200, `No file chosen` served; dbcmp rev 4443 = baseline + Untitled-53 (active). Own window HWND 46663318, moved to the right half right after launch. F5: no storage banner (`137-a3-f5-after.png`). Every attempt was gated on user idle (`when-idle.ps1`).

| # | Route | Console line (exact) | File written |
|---|---|---|---|
| 1 | typed `mde-save-check-180030.md` + Enter | `[FileSave] No file chosen: Failed to execute 'showSaveFilePicker' on 'Window': The user aborted a request.` (`DocumentWorkspace.tsx:946`) | no |
| 2 | suggested name, mouse click on Save | same line (repeat counter 2) | no |
| 3 | mouse click on Cancel (control) | same line (repeat counter 3) | no |
| 4 | typed `mde-save-check-180305.md`, 2 s pause, Alt+S | same line (repeat counter 4) | no |

- **Result:** every confirm route gives exactly the Cancel message, so Chrome receives the dialog result as a cancel, whether the dialog is confirmed by Enter, a mouse click on Save, or Alt+S after a 2 s pause. No route wrote a file. The OS dialog does close on each confirm (`dialog still open: False`). Not established: why Chrome treats a confirmed native Save dialog as a cancel (Chrome 157.0.8103.39, update .78 pending). This was not tested with a physical human click.
- Cleanup: Untitled-53 closed by UI (`142-*`). The server needed about 3–6 s to drop it (rev 4443 → 4444). dbcmp: rev 4444, 52/52, changed [], extra [], fffd 8249/8249, active `doc-1793256858478-5`, isExpanded true, settingsEqual true. No files in Downloads. Window closed with WM_CLOSE after title and tab-list checks (`chrome-windows-amend3.log`).
- Environment event: Docker engine down 17:31–17:43 MST, up 17:43–17:46, down 17:47 until about 17:50 (deliberate quit plus WSL shutdown; maintenance per the lead).
