# r2026-11-16-post-merge-cold-load — post-merge cold-load check of development 9948fbf (v1.1.0)

- Verdict: **PASS**. B, C, D, E and F all PASS. Data is byte-identical to the baseline at A and at G.
- Build: all 5 mdeditor containers from the main checkout `C:\Users\me\dev\mdeditor` (`development` @ `9948fbf`), healthy. No container and no checkout file was changed by this run.
- Browser: Chrome 157.0.8103.39, Profile 2. Own window HWND 8261662, moved to x 1280–2560 right after launch. The user's windows (2821200, 14814182, 12979390) were not touched.
- Input: user impersonation only, through `tools\step.ps1` (title guard `^Markdown Editor with Live Preview - Google Chrome$`, shot before and after every action). Every action waited until there had been no user input for 3–8 s (`tools\when-idle.ps1`). Diagnosis only: `dbcmp.mjs`, `tools\diag.mjs`, `tools\rtcheck.mjs` (read-only GET `/api/db/state`).
- Clipboard: the user's clipboard text (`X:\DockerDesktopWSL`) was saved to `clipboard-before.txt` before the paste steps and restored after D (verified).
- Agent: live-qa (Claude Opus 5.5), session 02c8a0e9, 2026-11-16 18:44–19:03 MST (01:44–02:03Z).

## A. Pre-check

- Labels: all 5 containers healthy, working_dir `C:\Users\me\dev\mdeditor`, created 01:44:57–01:45:25Z (`precheck-A.log`).
- dbcmp A: rev 4444, 52/52, missing [], changed [], extra [], fffd 8249/8249, active `doc-1793256858478-5`, isExpanded true, settingsEqual true (`dbcmp-A.summary.json`).

## Results

| # | Item | Verdict | Evidence |
|---|---|---|---|
| B | Fresh window cold load: app, tab rail with the user's documents, merlyn-astra#5 renders, no storage banner. Console after F5 with DevTools open: extension info lines only, no app error | PASS | `B-01`…`B-08-coldload.png`, `B-11-f5-with-console-after.png`, `m001.log` |
| C | New markdown doc; payload pasted from `%LOCALAPPDATA%\Temp\qa-rt\payload.txt` (2000 lines; accented Latin, arrows, box drawing, block, CJK, Hangul, emoji 🙂 ✓; 121999 chars, 201999 B). PUT documents 200 (2.45 s). Server copy: SHA-256 `387cef31…ad493` = pasted, U+FFFD 0, CRLF 0, 2000 lines. After F5: same on screen and on the server | PASS | `C-clipboard-set.txt`, `C-09-paste-block-after.png`, `C-rtcheck-after-paste.json`, `C-10-f5-after.png`, `C-rtcheck-after-reload.json` |
| D1 | Empty doc + paste `flowchart TD; A-->B`: becomes `mermaid` (chip MMD) and renders A → B | PASS | `D-04-paste-flowchart-after.png` |
| D2 | Empty doc + paste `Timeline; then nothing happened.`: stays `markdown` (chip MD) | PASS | `D-08-paste-timeline-after.png` |
| E | merlyn-astra#5: click "Read selected layer flow" (`#layer-flow`): the preview scrolls to "L2 / Turn orchestration + events" and stays rendered; no new console lines | PASS | `E-01-click-layer-flow-after.png` |
| F | Second tab, http://adagio.local:5200 (Chrome autocompleted to `/?qa=recheck…`; same origin and app). Same documents. Typed ` F-MARKER-5200` into Untitled-55; server has it (rev 4453); 5250 after F5 shows it. 5200 console: no errors, no 413/426 | PASS | `F-02-open-5200-after.png`, `F-04-*`, `F-05-5200-console-after.png`, `F-07-5250-f5-after.png` |

## G. Cleanup

- Deleted by UI (tab close button): Untitled-55, Untitled-54, Untitled-53 (`allowlist.txt`). The 5200 tab was closed with Ctrl+W.
- merlyn-astra#5 became active after the last close. isExpanded was restored with one click on the editor capsule.
- dbcmp G: rev 4456, 52/52, missing [], changed [], extra [], fffd 8249/8249, active `doc-1793256858478-5`, isExpanded true, settingsEqual true (`dbcmp-G.summary.json`).
- Window closed with WM_CLOSE after title and tab-list checks (`tabs-before-close.log`, `chrome-windows-end.log`). No files in Downloads.

## Metrics

| Metric | Value | Bands | Band |
|---|---|---|---|
| M001-analog: first render after the 5250 cold window launch | ≤ 5.9 s (first PrintWindow shot, already rendered) | 15 / 30 / 60 s | ok |
| M001-analog: Mermaid detect + render after paste | ≤ 9.3 s (before→after shot, incl. ~4 s tool start) | 15 / 30 / 60 s | ok |
| PUT documents latency | 2.2–2.7 s per save (11 samples, `C-*`, `D-*`, `G-*`) | none | observation |
| UTF-8 payload | 201999 B, U+FFFD 0, SHA equal after save and after reload | U+FFFD must be 0 | ok |

The container had been started by the lead minutes earlier, so the Vite dev server may already have been warm; "cold" here means a fresh browser window.

## Observations

- First paint in a window that is resized right after launch: the HTML preview iframe stayed about 200 px tall until the next reload (`B-01`…`B-08`). After F5 it was full height. Cosmetic.
- Each documents PUT takes about 2.2–2.7 s for a 0.1 kB response, also for small documents.
- Not run: nothing in B–G was skipped.
