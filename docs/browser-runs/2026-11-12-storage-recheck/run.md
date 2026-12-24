# r2026-11-12-storage-recheck: quota banner gone, 5200 saves non-ASCII byte-exact

**VERDICT: PASS.** One side effect is noted below: loading 5200 changed the shared activeDocId and isExpanded, and both were restored.

- Agent dtp-live-qa-4 (live-qa, Opus 5.5). adagio, PowerShell tool, node v24.11.1. 2026-11-12 01:19:49Z-01:33:27Z.
- Served: frontend-dev (01:18:02Z), frontend-prod (01:18:43Z) and db-sidecar (00:57:50Z) all run from the worktree `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening` and are healthy. HEAD b894425 (nginx body cap lifted) on top of 60418ba (recovery stash in IndexedDB) and 70e6fa0.
- Baseline `C:\Users\me\AppData\Local\mdeditor\incidents\INC-2026-11-10\baseline-4266.json`. Pre rev 4306: changed [] extra [], fffd 8249 (dbcmp-00.txt).
- Browser: Chrome Profile 2, own window HWND 6163758 (`https://adagio.local:5250/?qa=recheck`, opened 01:20:11Z), right half. The session restore again brought back the user's tabs, unloaded. Every action waited for >= 6 s of user idle. The clipboard was never used: the line was typed. The user's image clipboard is unchanged (PNG SHA 8EE84025...8DFA2).

| # | step | evidence | result |
|---|---|---|---|
| 1 | cold load 5250; dbcmp +5 s / +60 s | dbcmp-A-5s.txt, dbcmp-A-60s.txt | rev 4307 / 4308, changed [] extra [] -> PASS |
| 1b | banner and console on 5250 | 00-loaded.png, 01-console-5250.png | no "Local backup is full" banner, no banner at all; console shows only the extension INFO line -> PASS |
| 1c | diagnosis (not proof): DevTools > Application | 03-, 04-, 05-*.png | Local storage for https://adagio.local:5250 holds only `mdeditor:theme` (no `mdeditor:recovered-buffer`); IndexedDB has `mdeditor-recovery` |
| 2 | Ctrl+T, `http://adagio.local:5200/?qa=recheck-prod`, Enter at 01:24:21Z; dbcmp +5 s / +60 s | dbcmp-B-5s.txt, dbcmp-B-60s.txt | rev 4310 both; missing [] changed [] extra [] -> data PASS. Side effect: the 5200 load set activeDocId to doc-1793251097387-1 and isExpanded to false (shared UI state, not document content); restored in steps 7-8 |
| 2b | 5200 banner and console | 09-5200-loaded.png, 10-5200-console.png, 11-5200-warnings.png | no "Storage offline" banner, no 413, no errors; badge shows 4 warnings that are not listed in the `top` context (source not identified) -> PASS |
| 3 | + on 5200 | 12-5200-plus-before/after.png | new MD doc doc-1794446843333-1 "Untitled-53" (rev 4311) |
| 4 | click editor, Ctrl+A, type `UTF-8 recheck ü → 日本` (01:28:37Z) | 13-, 14-, 15-typed.png | editor and preview show the line |
| 5 | +5 s: dbcmp + byte check (rt2.mjs) | dbcmp-16-after-type.txt, rt2-after-type.json | rev 4312, extra = exactly [doc-1794446843333-1]; content equals the expected line, SHA-256 3a35be4542b082d0d9ad589cefd91efa5aafd03085459e2b56cafd3da63dd740, 27 B, U+FFFD 0 -> PASS |
| 6 | F5 on 5200, +8 s | 17-5200-reloaded.png, dbcmp-18-after-reload.txt, rt2-after-reload.json | rev 4314, same content and SHA, U+FFFD 0; console has no errors -> PASS |
| 7 | close the test tab X at (1215,190); allowed only for the listed id | 19-close-test-before/after.png | rev 4315, now 52, extra []; active doc-5 (the neighbour tab) |
| 8 | edge capsule click (isExpanded false -> true) | 20-capsule-restore-*.png | isExpanded true |
| 9 | 5200 tab -> `about:blank#qa-recheck-prod-stopped`; window closed by WM_CLOSE at 01:33:10Z after a title check | 22-typed.png, 23-5200-stopped.png, windows-final.txt | IsWindow false; only the user's window remains |
| final | dbcmp 01:33:27Z | dbcmp-final.txt, state-final.json | rev 4315, now 52, missing [], changed [], extra [], fffd 8249, active doc-1793256858478-5, isExpanded true, settingsEqual true -> PASS |

## Notes

- The 5250 `?qa=recheck` tab was loaded in the background (new client) when the window closed. It was not navigated away first, so Profile 2's saved session may restore it. It runs the new client, so this is harmless.
- `rt2.mjs` printed a complete, correct result each time, but node exited with 0xC0000409 (Windows fast-fail) after the fetch: a tooling quirk, not a product issue.
- Open (minor): loading on 5200 rewrote the shared activeDocId and isExpanded from that origin's own UI state. Document content was unaffected.
