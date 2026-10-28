# Run r2026-10-13-react-doctype-exercise — React doctype full exercise

Ledger (stage-by-stage): kb `projects/mdeditor/mdeditor-automation-run-ledger-append-only`, entry of the same id.

- adagio, branch `feat/preview-tailwind`; module-sidecar on a **cold** pnpm volume (nothing pre-warmed); frontend-dev rebuilt.
- Chrome Profile 2 (me@lukezautke.com), own window HWND 13175580 on the right half; every act title-guarded (`-ExpectTitle '^Markdown Editor'`); screenshots focus-free.

| Fixture | Paste → rendered (cold) | Shared | Interaction | Isolated | Console |
|---|---|---|---|---|---|
| 01 analytics dashboard | ≤ 17 s (`05`–`07`) | PASS | revenue + West off (`08`) | PASS (`10`) | 0 errors (`11`) |
| 02 kanban store | ≤ 15 s (`14`–`16`) | PASS | zod error, add, move (`17`–`19`) | PASS (`20`) | 0 errors (`21`) |
| 03 release composer | ≤ 15 s (`24`–`26`) | PASS | semver error, save, history, preview (`27`–`33`) | PASS (`34`) | 0 errors (`35`) |
| Cleanup | — | — | 3 test docs closed = deleted (`37`–`39`), verified server-side | — | 0 errors (`40`) |

Pre-existing (not this change): a 409 console error from the persistence conflict path at page load; DevTools issue "Define @import rules at the top of the stylesheet".

Outcome: PASS.
