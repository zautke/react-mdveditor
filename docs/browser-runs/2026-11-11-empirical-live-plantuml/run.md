# Run r2026-11-11-empirical-live-plantuml — empirical live gate: PlantUML from the spec alone

- **Status:** STOPPED before its own report (harness blocked the agent's final cleanup command at 07:31:18Z). This run.md was written afterwards by the lead (2026-11-11 session resume) from the agent's step trace (`agent-briefs-verbatim/emp-trace.txt`, durable copy in `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\`), the screenshots in this folder and the gate logs in `logs/`. The lead re-checked `04-rendered.png` and `05-devtools-console-after.png` by eye.
- **Agent:** `empirical-live-plantuml` (type live-qa, opus), fresh context, given only `docs/document-type-plugin-api.md` at `b811b35`.
- **Window:** 2026-11-11 07:16:00Z to 07:31:18Z (15 min). Screenshot file times are local (UTC-7).
- **Worktree:** `C:\Users\me\dev\mdeditor-worktrees\emp-live-plantuml`, detached `b811b35`. Removed by the lead on resume after saving its edits to `C:\Users\me\AppData\Local\mdeditor\session-02c8a0e9\emp-live-plantuml-files\` (`tracked-edits.patch` + 4 new files).

## Checklist (spec §7.9 PlantUML live-render checklist, §7.10 live check)

| Step | UTC | Result | Evidence |
|---|---|---|---|
| §7.0 setup: worktree, `pnpm install --frozen-lockfile`, add `plantuml-encoder` | 07:16-07:18 | PASS (install 73.6 s) | trace lines 11-14 |
| Plugin files: `plantuml-text.ts`, `plantuml-text.test.mjs`, `plantuml.ts`, `PlantUmlPreview.tsx`; registration in `index.ts`; `.env.example`, `compose.dev.yml`, `bin/mde.mjs` edits | 07:18 | PASS | `emp-live-plantuml-files/` |
| §7.7 gates: typecheck 6.8 s, lint 10.3 s, test:preview 2.3 s, node tests, parity; `pnpm test` 45/45 in 13.0 s | 07:18-07:20 | PASS, all exit 0 | `logs/g1..g7.log` |
| Pre-check: 5250 served the hardening worktree; restore target = main checkout; state-before 67 docs, revision 4238 | 07:20 | recorded | trace line 28, 36 |
| Main `.env` backed up (SHA-256 `4A202669…3A92`); `VITE_PLANTUML_SERVER_URL` added to main and worktree `.env` | 07:20 | PASS | trace line 39 |
| Swap frontend-dev to the worktree (`-p mdeditor`, `--build --no-deps --wait`) | 07:20-07:22 | PASS, 91.5 s; served module contains the server URL | `logs/swap.log` |
| Own Chrome window (Profile 2) moved to right half, app loads | 07:22 | PASS | `01-loaded.png` |
| New-tab menu lists "New PlantUML Diagram" | 07:22 | PASS | `02-open-menu-*.png` |
| Create PlantUML tab: tab `Uml-68`, chip `PUML`, default diagram (Alice -> Bob: hello) rendered as SVG | 07:23 | **PASS** | `03-new-plantuml-*.png`, `04-rendered.png` |
| Console gate (DevTools): only React DevTools hint + extension info line; "No issues" | 07:23 | **PASS** | `05-devtools-console-*.png` |
| Restore frontend-dev to main checkout | 07:23-07:25 | PASS, 107.4 s, healthy | `logs/restore.log` |
| Checklist step 9: reload after restore, PlantUML tab still renders | 07:25-07:30 | FAIL **by design (spec defect)**: the restore target (main) has no plantuml plugin, so the tab falls back to markdown. Also expected restart-window connection-drop console errors; Ctrl+K palette not visible on the old main UI | `06..12-*.png` |
| Close own test tab Uml-68 (doc deleted) | 07:30:49 | PASS | `13-close-uml68-*.png` |
| Data safety: 67 pre-existing docs unchanged (SHA + U+FFFD + order), revision 4245 | 07:31 | **PASS** | trace line 114 |
| Main `.env` restored, key removed, byte-identical to backup | 07:31 | PASS; lead re-verified on resume: SHA-256 `4A202669…3A92`, no PLANTUML key | — |
| Close window, copy logs, remove worktree | 07:31:18 | NOT RUN (harness blocked `Remove-Item` on a TEMP glob). Lead closed window HWND 11734382 after a title check; lead copied logs and removed the worktree on resume | — |

## Verdict

- PlantUML doctype built from the spec alone, gates green, **renders live in Chrome** (PUML chip, real diagram, clean console). Restore PASS. Data safety PASS.
- **Spec defect:** checklist step 9 expects the tab to render after restoring to a checkout without the plugin. Fix: after restore, check container health and that the `VITE_*` key persists; the render re-check applies only when the plugin is in the served checkout.
- Shell note for the spec's PowerShell snippets: `Set-Content -NoNewline` is not available in the agent's shell; the agent used `[IO.File]::WriteAllText` with LF.
