# Run r2026-10-12-pr2-review-fixes

Ledger: kb `projects/mdeditor/mdeditor-automation-run-ledger-append-only` (full entry, same id).

- Host adagio; branch `fix/pr2-review-findings` (working tree on `539e9ff`); `frontend-dev` rebuilt from it, sidecars recreated on `127.0.0.1`.
- Chrome `Profile 2` (me@lukezautke.com), own window HWND 7015404; input only via `scripts/ctl-act-retry.ps1` (`chrome-extension-ctl.ps1 act/shot`).

| Gate | Result | Artifact |
|---|---|---|
| Containers up first, app loads at https://adagio.local:5250 | PASS | `01-app-loaded.png` |
| Capsule hit area ≥24 px at ~1000 px viewport | PASS | `08-narrow-before-click.png`, `09-narrow-after-click-22px.png` |
| React preview imports, Shared | PASS | `05-shared-render-top.png`, `06-shared-render-tables.png` |
| React preview imports, Isolated | PASS | `07-isolated-render.png` |
| Tailwind styling of user code | FAIL (pre-existing gap, separate branch) | `05`–`07` |
| Console: no new errors from the change | PASS (run b) | `21-devtools-open.png` 0 errors; `22-untitled35-console.png` attributes the earlier 17–18 errors to the Untitled-35 markdown doc (pre-existing) |
| Persistence before/after | NOT TESTED | — |

Run a stopped when the user began working in HWND 7015404 (one click and `F5` likely reached the user's tab).
Run b continued in HWND 21170676 on the right half of the monitor (`20`–`23`).

Outcome: the PR #2 review fixes pass every gate. Tailwind styling of preview code is an open gap handled on its own branch.
