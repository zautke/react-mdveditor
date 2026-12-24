# r2026-11-12-utf8-save-roundtrip — STOPPED (FAIL): QA page load reverted the incident restore

**Overall (attempt 3): PARTIAL.** UTF-8 round trip byte-exact and persisted (PASS). Negatives A and B left the data unchanged (PASS). Console gate FAIL: a 413 PUT loop on 5200. Attempts 1 and 2 FAILED and are kept below.

**Attempt 1 VERDICT: FAIL / STOPPED before the first action.** Loading the QA page wrote the 8 repaired documents back to their pre-restore (U+FFFD-corrupted) content. Round trip not run. Lead must decide.

- Agent dtp-live-qa-4 (live-qa, Opus 5.5). adagio, PowerShell tool. Baseline `C:\Users\me\AppData\Local\mdeditor\incidents\INC-2026-11-10\baseline-4266.json`.
- Clipboard: the user's clipboard held an IMAGE (formats Bitmap, PNG; no text). Saved to `C:\Users\me\AppData\Local\Temp\qa-rt\clipboard-saved.png` (83278 B, SHA-256 8EE84025...8DFA2) and `clipboard-saved-bitmap.png` (1281x594). The clipboard was never written by this run; at 00:25:44Z it still holds the same formats. Nothing to restore.
- Payload prepared, not used: `C:\Users\me\AppData\Local\Temp\qa-rt\payload.txt`, 2000 x the line from `line.txt`, LF, no trailing newline, 121999 chars, 201999 bytes, SHA-256 387cef31523c3d86866bc476b0b46c02db072809d585cf62c22ff73c687ad493, U+FFFD 0 (payload-build.json).

## Timeline (UTC)

| t | event | evidence | state |
|---|---|---|---|
| 00:22 | dbcmp vs baseline-4266 | dbcmp-00.txt, state-00.json | rev 4266, changed [], fffd 8249, active doc-5 |
| 00:23:47 | own window HWND 7212146 opened `https://adagio.local:5250/?qa=utf8rt` (Profile 2), right half OK | windows-before.txt, 00-loaded.png | (page load) |
| 00:24 | tab-search audit: `adagio`, `Markdown Editor` list own tab "0 secs ago" + 3 user tabs "11 hours ago" (unloaded); Escape | 02-, 03-, 04-*.png | |
| 00:24 | Profile 2 session file: only `?qa=` URLs are my own (cleanup, cleanup-rename) | session-scan.txt | |
| 00:25:0x | step 05 (+ button) pre-check dbcmp: REFUSED, exit 9 | dbcmp-05-plus-pre.txt | **rev 4268, changed 8, fffd 8349** |
| 00:25:16 | read-only dbcmp vs the OLD baseline (fffd-hash-before.json) | state-stop-vs-oldbaseline.json | changed only doc-5 (its rename), fffd 8349: the 8 docs are byte-identical to their PRE-restore content |
| 00:25:44 | own window WM_CLOSE (title checked) to stop the live client; no app input was ever sent | 90-stop-state.png, windows-after-stop.txt | |
| 00:25:54 | dbcmp after close | dbcmp-after-stop.txt | rev 4268, changed 8, extra 0, fffd 8349, active doc-5 |

Changed (reverted) ids: doc-1787443188378-3, doc-1791405033796-1, doc-1791827445058-3, doc-1791827506011-4, doc-1791859153075-1, doc-1793057614321-1, doc-1793061999807-2, doc-1793255495465-2.

## Cause (inference, evidence-backed)

- No click/key reached the app: the only inputs were Ctrl+Shift+A, typing and Escape into Chrome's tab-search bubble (guarded by root-owner = QA HWND). The two writes 4267-4268 coincide with the page load (each earlier page load in this session also wrote exactly +2 revisions: 4245->4247, 4262->4264).
- The written content equals the pre-restore state exactly, which this Chrome profile last saw in my previous tab (rev 4265). So the client boots from a browser-side copy of the documents (Profile 2 origin storage) and saves it over the server state on load. A server-side restore is undone by the next load of any browser that holds a pre-restore copy.
- Consequence for the lead: re-applying the restore will be reverted again by any client with a stale copy (this profile, the user's 3 unloaded mdeditor tabs, other profiles/browsers) unless the client-side copy is cleared or the app prefers server state on boot. Unverified: which storage (localStorage / IndexedDB) holds it.

## Data safety

- Missing 0, extra 0. 44 other user docs byte-identical to baseline-4266. doc-5 title "merlyn-astra#5" and content intact. isExpanded true, settings equal.
- 8 user docs changed by the page load (reverted to pre-restore). No restore attempted by this agent.

## Attempt 2 (2026-11-12 00:46-00:50Z) — FAIL (STOPPED): fixed build still reverts the 8 docs, via a 409 write loop

- Served: frontend-dev working_dir `C:\Users\me\dev\mdeditor-worktrees\doctype-plugin-hardening`, healthy, created 00:45:48Z, mounts only /certs, no --watch; HEAD 40548a5 "fix(storage): only edited documents win a merge". Served `/src/lib/storage.ts` contains the new warning text (served-storage.ts.txt). Worktree showed ` M src/lib/storage.ts` / `storage.test.mjs` (mtime 00:47:01Z) but `git diff` is empty (stat-only).
- Pre: dbcmp vs baseline-4266 at rev 4269: changed [], extra [], fffd 8249 (dbcmp-a2-00.txt). Profile 2 localStorage holds the legacy key `mdeditor:pending:documents` (a2-leveldb-keys-before.txt).
- Declared negative (cold load with legacy buffer): window HWND 30805022 opened 00:47:50.5Z; dbcmp at 00:47:56.5Z: rev 4269 (no write), changed [], extra [] -> PASS at +5 s (dbcmp-a2-coldload.txt).
- Console (a2-01-devtools.png, opened 00:48 by Ctrl+Shift+J, no other input): warn `[storage] buffered documents carry no edit tracking; keeping the server state and stashing the buffer` (storage.ts:522) ONCE, as expected; then 2x error `Failed to load resource: 409` (documents:1) and warn `[storage] write rejected (409); re-reading and merging server state` (storage.ts:435). Banner: "Local backup is full — new changes may not be saved. Free up browser storage." -> console gate FAIL (new errors).
- Step a2-02 (+ button) pre-check at ~00:48:50Z REFUSED (exit 9): rev 4279, changed = the 8 restored docs, fffd 8349. No app input had been sent (only Ctrl+Shift+J).
- Watch without input: rev 4282 (00:49:02) -> 4284 (00:49:10) -> 4285 (00:49:16). Console (a2-90-stop-console.png): 20 errors, repeated `PUT https://adagio.local:5250/api/db/state/documents 409 (Conflict)` from storage.ts:415; banner "Storage offline — changes are saved locally and will sync automatically."
- Window closed 00:50:08Z (WM_CLOSE after title check). Revision then stays at 4298 for 25 s (a2-rev-after-close.txt) -> the writer was this QA tab: ~29 writes 4269->4298, interleaved with 409s, re-writing the pre-restore content of the 8 docs.
- After close: leveldb holds `mdeditor:pending:documents` and `mdeditor:recovered-buffer` (a2-leveldb-keys-after.txt).
- Final state 00:50:33Z: rev 4298, missing 0, extra 0, changed 8 (same 8 ids), fffd 8349, active doc-5; the other 44 docs byte-identical to baseline-4266.
- Clipboard never written; still the user's image, PNG SHA-256 8EE84025...8DFA2 = saved copy. Round trip NOT run.
- Defect: on the fixed build, the cold load keeps server state, but within ~60 s the tab enters a 409 conflict/merge/PUT loop that writes stale buffered content (the 8 pre-restore docs) over the server. The likely path is the 409 re-read-and-merge (storage.ts:415/435) re-applying the stashed or in-memory legacy documents; plus the localStorage quota is full. Unverified which.

## Attempt 3 (2026-11-12 01:00-01:15Z): round trip PASS, negatives PASS on data, console gate FAIL on 5200

- Served: db-sidecar, frontend-dev and frontend-prod all have working_dir = worktree, healthy, created 00:57:50Z, 00:58:09Z and 00:59:04Z; HEAD 70e6fa0 (sidecar 426 gate) on top of 2b2e069 and 40548a5. Pre-state rev 4299: changed [], extra [], fffd 8249 (dbcmp-a3-00.txt).
- Profile 2 load: own window HWND 40567436 opened 01:00:20Z (`?qa=utf8rt`), right half. Session restore brought back ~60 user tabs, including mdeditor tabs on 5200/5250 (unloaded). Tab search `adagio` (a3-16) listed open mdeditor tabs last active "5 mins", "7 mins", "19 mins" and 3x "12 hours" ago. The 19-minute one is the attempt-2 tab I closed with WM_CLOSE without navigating it away, which the session restore brought back.

| # | step | evidence | result |
|---|---|---|---|
| A | cold load 5250 `?qa=utf8rt`; dbcmp +5 s / +60 s | dbcmp-a3-A-5s/-60s.txt | rev 4299 then 4301; changed [] extra [] at both -> PASS |
| A-con | console of 5250 tab | a3-01-console-5250.png | no errors (extension INFO only); banner "Local backup is full" |
| B | Ctrl+T, `http://adagio.local:5200/?qa=utf8rt-prod`, Enter at 01:02:29Z; dbcmp +5 s / +60 s | dbcmp-a3-B-5s/-60s.txt | rev 4301 both; changed [] extra [] -> data PASS |
| B-con | console of 5200 tab | a3-06-5200-console.png, a3-08-filter-storage.png | warn `[storage] buffered documents carry no edit tracking; keeping the server state and stashing the buffer` once (expected); BUT a continuous loop of `PUT http://adagio.local:5200/api/db/state/documents 413 (Request Entity Too Large)` (index-DtOFDg6d.js:66), 46 errors at 01:03:40Z and 78 at 01:04:47Z; banner "Storage offline — changes are saved locally and will sync automatically" -> console gate FAIL |
| B-stop | 5200 tab navigated to `about:blank#qa-5200-stopped` (title verified 01:06:52Z); not closed by Ctrl+W, because the tab activated next could be a stale mdeditor tab; closed with the window | a3-14-5200-stopped.png | rev 4301, changed [] |
| 1 | back to own 5250 tab via tab search (most recent row; URL `?qa=utf8rt` and console history confirm) | a3-17-switched.png | |
| 2 | + button | a3-20-plus-before/after.png | new MD doc **doc-1794445701899-1 "Untitled-53"** (rev 4302) |
| 3 | edge capsule to show the editor (isExpanded true->false) | a3-21-capsule-* | |
| 4 | Set-Clipboard from payload.txt (read back: 121999 chars, SHA 387cef31..., CRLF 0); click editor; Ctrl+A; Ctrl+V at 01:10:09Z | a3-clipboard-set.txt, a3-22..24 | 2000 lines shown in editor and preview |
| 5 | +5 s: dbcmp + byte check | dbcmp-a3-30-after-paste.txt, rtcheck-after-paste.json | rev 4303, changed [], extra [test id]; content **equal**, SHA-256 387cef31523c3d86866bc476b0b46c02db072809d585cf62c22ff73c687ad493 = expected, 201999 B, U+FFFD 0, CRLF 0, 2000 lines; no trailing-newline normalisation -> PASS |
| 6 | F5, +8 s: dbcmp + byte check | a3-33-reloaded.png, dbcmp-a3-34-after-reload.txt, rtcheck-after-reload.json | rev 4305, changed [], equal, same SHA, U+FFFD 0 -> persisted PASS |
| 7 | capsule again (isExpanded back to true) | a3-40-* | exp true |
| 8 | close test tab X (1210,219), allow-listed id only | a3-41-close-test-* | rev 4306, now 52, extra [] |
| 9 | Ctrl+K (switcher now visible: input, group DATA & WEB, "52 open"), type `merlyn-astra`, Enter | a3-42..44 | active doc-1793256858478-5 |
| 10 | omnibox `about:blank#qa-utf8rt-done`, WM_CLOSE 01:14:53Z | a3-46/47, a3-windows-final.txt | IsWindow false |
| 11 | clipboard restored from clipboard-saved.png (PNG + bitmap) | | PNG SHA-256 8EE84025...8DFA2 = saved, bitmap 1281x594, no text. Not restored: the metadata formats CanUploadToCloudClipboard / CanIncludeInClipboardHistory |
| final | dbcmp 01:15:12Z | dbcmp-a3-final.txt | rev 4306, now 52, missing [], changed [], extra [], fffd 8249, active doc-5, isExpanded true, settingsEqual true -> PASS |

- 5250 console after paste and after reload: no errors (a3-46-typed.png).
- Defects:
  1. **5200 (frontend-prod) cannot save.** Every documents PUT returns 413 Request Entity Too Large in a retry loop, and the banner says "Storage offline". The data stayed safe because the server refused the writes, but the loop runs without end and edits on 5200 never reach the server. The likely cause is a request-body limit on the prod proxy smaller than the dev proxy's (unverified).
  2. **"Local backup is full" banner on 5250.** The origin's localStorage quota is used up by the stashed `mdeditor:recovered-buffer` plus the pending copy. The server save still worked.

## Nothing left open

Own window closed (IsWindow false). No processes started. Clipboard unchanged.
