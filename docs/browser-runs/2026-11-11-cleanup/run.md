# r2026-11-11-cleanup — delete 15 leftover test docs, restore active doc

**VERDICT: PASS** — 15/15 test docs deleted via UI tab close; 52 user docs byte-identical; active/isExpanded/settings restored; own window closed. Addendum (5a/5b): tab-search audit redone with positive control; doc-1793256858478-5 renamed to "merlyn-astra#5" by UI (only change; content SHA unchanged).

- Agent: live-qa (dtp-live-qa-4, Opus 5.5), session 02c8a0e9. 2026-11-11 23:47:44Z – 2026-11-12 00:07:02Z (~19 min).
- Host adagio, PowerShell tool only. node v24.11.1. Served: main checkout via mdeditor-frontend-dev-1 (healthy, untouched); db-sidecar healthy (UTF-8 fix). Worktree `fix/doctype-plugin-hardening` @ 65219a8 (evidence folder only; nothing committed).
- Browser: Chrome Profile 2 (`Local State`: Profile 2 = me@lukezautke.com). Own window HWND 1772764 via `chrome.exe --profile-directory="Profile 2" --new-window https://adagio.local:5250/?qa=cleanup` at 23:49:49Z, moved right half (`window-right-half.ps1` OK 1280,0-2560,1392). Closed by WM_CLOSE after title check `about:blank#qa-cleanup-done - Google Chrome` at 00:06:29Z; `IsWindow` false.
- Input: click/keys/type via `ctl-act-retry.ps1 -ExpectTitle`; screenshot (PrintWindow) before and after every action; CopyFromScreen for Chrome bubbles. Every action gated on user idle >= 6 s (GetLastInputInfo) because the user was active on the machine (one wait of 48 s).
- Data tool: `dbcmp.mjs --baseline ...2026-11-10-doctype-contract-v2-final\fffd-hash-before.json` before AND after every action (`dbcmp-<step>-pre/post.txt`, `state-<step>-pre/post.json`).

## 1. Audit: no other agent driving mdeditor

| Check | Result | Evidence |
|---|---|---|
| Chrome windows before | one window, Default profile (user, Prime Video); no Profile 2 window | windows-before.txt |
| Revision stable 20 s | rev 4245 at 23:48:58Z and 23:49:20Z, 67 docs, extra = exactly the 15 ids | dbcmp-00a.txt, dbcmp-00b.txt |
| Profile 2 opened | restored ~60 user tabs into my window (session restore) | 00-loaded.png |
| Tab search `adagio` | 4 "Markdown Editor with Live Preview" adagio.local: 3 "10 hours ago" + mine "0 secs ago" (positive control met) + "ChatGPT Archive" | 02-tabsearch-adagio.png |
| Tab search `5250`, `qa=` | No Results (tab search matches title/host only; method invalid for query strings, see ledger addendum) | 03-, 04-tabsearch-*.png |
| Chrome Task Manager search `Markdown` | exactly ONE live mdeditor renderer: PID 34484 = my tab. The 3 restored tabs were unloaded (no process) and never woke | 07-taskmgr-search-markdown.png |
| App client count | no client-count endpoint on the main-checkout build; db-sidecar does not log requests | sidecar logs (4 lines, startup only) |

Task Manager closed by WM_CLOSE after title check (08-taskmgr-closed.png). Load of my tab moved rev 4245 -> 4247, user docs unchanged (state-01.json).

## 2. Deletes (click X of the active tab; refuse unless active id is in the 15-id list)

| # | title | id | after (UTC) | rev | docs | missing | changed | verdict |
|---|---|---|---|---|---|---|---|---|
| z01 | Example Domain | doc-1794380764907-14 | 23:55:10 | 4248 | 66 | 0 | 0 | PASS |
| z02 | qa-cli | doc-ext-11f19b65c7bc | 23:55:39 | 4249 | 65 | 0 | 0 | PASS |
| z03 | empty | doc-1794380560091-13 | 23:56:15 | 4250 | 64 | 0 | 0 | PASS |
| z04 | qa-graph | doc-1794380531627-12 | 23:56:43 | 4251 | 63 | 0 | 0 | PASS |
| z05 | Article | doc-1794380486207-11 | 23:57:12 | 4252 | 62 | 0 | 0 | PASS |
| z06 | Untitled-62 | doc-1794380377667-10 | 23:58:43 | 4253 | 61 | 0 | 0 | PASS |
| z07 | Untitled-61 | doc-1794380124832-9 | 23:59:14 | 4254 | 60 | 0 | 0 | PASS |
| z08 | Article-60 | doc-1794380112806-8 | 23:59:41 | 4255 | 59 | 0 | 0 | PASS |
| z09 | Graph-59 | doc-1794380101148-7 | 00:00:10 | 4256 | 58 | 0 | 0 | PASS |
| z10 | Drawing-58 | doc-1794380087097-6 | 00:00:36 | 4257 | 57 | 0 | 0 | PASS |
| z11 | data-57 | doc-1794380073806-5 | 00:01:04 | 4258 | 56 | 0 | 0 | PASS |
| z12 | Component-56 | doc-1794380047945-4 | 00:01:32 | 4259 | 55 | 0 | 0 | PASS |
| z13 | Page-55 | doc-1794380036217-3 | 00:01:58 | 4260 | 54 | 0 | 0 | PASS |
| z14 | Diagram-54 | doc-1794380025164-2 | 00:02:22 | 4261 | 53 | 0 | 0 | PASS |
| z15 | Untitled-53 | doc-1794380012360-1 | 00:02:45 | 4262 | 52 | 0 | 0 | PASS |

Each step: `zNN-*-before.png`, `zNN-*-after.png`, `dbcmp-zNN-*-pre/post.txt`. Exactly one revision per close; no resurrection.

## 3. Restore

- Ctrl+K (r01; switcher clipped on the main-checkout UI, only "52 open" visible: known item-b defect, fixed on the branch), typed `05-layered` (r02), `{DOWN}{ENTER}` (r03) -> activeDocId doc-1793256858478-5 (the second of two docs titled `05-layered`; id confirmed by dbcmp). Title of doc-1793256858478-5 untouched (hash equal).
- isExpanded true and userSettings equal throughout; nothing to change.
- Tab navigated to `about:blank#qa-cleanup-done` (x01-x03; unique URL so Enter did not "switch to" an existing about:blank tab), so no mdeditor tab could become active and the saved Profile 2 session does not keep a `?qa=` tab. Then window WM_CLOSE.

## 4. Final verification (00:07:02Z, 20 s after window close) — dbcmp-final.txt

`revision 4262, baseline 52, now 52, missing [], changed [], extra [], fffdBefore 8349, fffdNow 8349, active doc-1793256858478-5, isExpanded true, settingsEqual true` -> PASS.

## 5. Leftovers / residual risk

- Nothing of mine open or running: windows-final.txt lists only the user's Default window; no dbcmp/ctl processes.
- Profile 2's saved session still holds the user's ~60 restored tabs, including 3 unloaded "Markdown Editor with Live Preview" adagio.local tabs (last active 10 h ago). They were not touched. URL check without waking them: the Profile 2 session snapshot `Sessions\Session_13438915194409863` (written 23:59:54Z, mid-run, opened read-only with FileShare ReadWrite) holds mdeditor URLs `http(s)://adagio.local:5200|5250/`, `localhost:5250/` and exactly one `?qa=` URL: my own `?qa=cleanup` (navigated to `about:blank#qa-cleanup-done` before close). No stale `?qa=r20261110*`/`?qa=recheck` tab remains. Residual: the post-close session file `Session_13438915199426143` is locked by Chrome and was not read.
- A Windows Snipping Tool toast appeared at ~23:51Z (not triggered by this agent's input; the user was active).
- Scratch helpers (outside worktree): `...\scratchpad\cl\{a,ss,bubble,idle,step}.ps1`.

## 5a. Correction (user observation, relayed by lead): tab-search `qa=` check was invalid

- What happened: frames 01-04 used Chrome tab search; query `qa=` (04-tabsearch-qa.png) gave "No Results Found" while my own tab was `?qa=cleanup`. Tab search matches titles/hosts only, so that query cannot detect `?qa=` tabs: positive control failed, verdict from that query INVALID. I was not relying on it: the popup was open while I tried host/title queries (`adagio`, frame 02, which DID list my own tab "0 secs ago") and before switching to Chrome Task Manager (05-08). The popup closed when Task Manager took focus (my guarded `{ESC}` was refused because the foreground had already changed).
- Redo (00:13-00:15Z, second own window HWND 2559276, `?qa=cleanup-rename`): Escape verified (n05-tabsearch-escaped.png). `adagio` (n02): 4 open "Markdown Editor with Live Preview" adagio.local rows, 3 x "11 hours ago" + mine "0 secs ago", plus ChatGPT Archive. `Markdown Editor` (n04): same 4 open rows (mine "0 secs ago"). Positive control met both times. Hovering each row without clicking (n03-hover-row1..4) shows NO URL tooltip: tab search cannot reveal URLs. URLs were read instead from the Profile 2 session file `Session_13438915199426143` (written 00:06:27Z, read-only open): the only `?qa=` URL is `?qa=cleanup` (mine, positive control); other mdeditor URLs are plain `adagio.local:5200|5250/`, `localhost:5250/`.
- Pointer-target rule: every click's before-screenshot shows the intended element. Closes z01-z15 hit the active tab's X at 1209/1210,190 inside the mdeditor tab rail (y 190, below Chrome's tab strip at y 19 and omnibox at y 63); the rename double-click hit the `05-layered` label of the HTML tab at 531,190 (n05/n06).

## 5b. Added task: rename doc-1793256858478-5 to "merlyn-astra#5" (user decision 2026-11-11)

| # | action | evidence | result |
|---|---|---|---|
| n06 | OS double-click (user32, title-guarded `dbl.ps1`) on label of active HTML tab `05-layered` at 531,190 | n06-rename-before.png, n06-rename-after-dblclick.png | rename input open, text selected |
| n07 | Ctrl+A | n07-selectall.png | all selected |
| n08 | type `merlyn-astra#5` | n08-typed.png | input shows merlyn-astra#5 |
| n09 | Enter | n09-entered.png | tab label `merlyn-astra#5` |

- dbcmp pre (dbcmp-n06-pre.txt): rev 4264, changed []. Post (dbcmp-n09-post.txt) and final 20 s after window close (dbcmp-final-rename.txt, 00:18:29Z): rev 4265, now 52, missing [], changed [doc-1793256858478-5] (only allowed change: title is in the hash), extra [], fffd 8349/8349, active doc-1793256858478-5, isExpanded true, settingsEqual true.
- Content check (`doc5.mjs`, SHA-256 of content alone, UTF-8): baseline `...-final\state-before.json` title "05-layered" contentSha b77de8cc7ab01fd5eac2c66d376f34efbf061998a0947c6d0d52ef84b14232e2 len 389759; after: title "merlyn-astra#5" (exact), same contentSha, same length. Content unchanged.
- No restore script run. Tab navigated to `about:blank#qa-rename-done`, window WM_CLOSE at 00:17:58Z after title check; IsWindow false; windows-final-rename.txt lists only the user's window.

## 5c. Read-only recheck 00:20:29Z (after the lead's "do the rename now" message, which crossed with my 5b report)

- Rename NOT repeated (already done at 00:15Z, rev 4265). No window opened; only the user's window exists.
- dbcmp (state-recheck-rename.json): rev 4266 (one write after my 4265), now 52, missing [], extra [], active doc-1793256858478-5, isExpanded true, settingsEqual true, but changed = 9 docs (doc-1787443188378-3, doc-1791405033796-1, doc-1791827445058-3, doc-1791827506011-4, doc-1791859153075-1, doc-1793057614321-1, doc-1793061999807-2, doc-1793255495465-2, doc-1793256858478-5) and fffdNow 8249 (was 8349). The 8 extra changes and -100 U+FFFD are not from this agent (no input or window of mine after 00:17:58Z); consistent with the lead's incident restore having run. doc-5: title "merlyn-astra#5", content SHA b77de8cc...14232e2 unchanged.

## 6. Blocker solutions

- Literal step "Chrome tab search lists tabs" cannot see query strings -> added Chrome Task Manager (Shift+Esc, search `Markdown`) to prove which mdeditor tabs are live renderers; own tab = only live one.
- Tab-search bubble is a separate HWND that `ctl act` cannot target -> `bubble.ps1` sends keys only when the foreground window's root owner is the QA HWND.
- User active on the machine -> `idle.ps1` gate (>= 6 s no input) before every focus-taking action.
