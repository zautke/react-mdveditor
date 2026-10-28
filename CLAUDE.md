# mdeditor — agent instructions

## ⛔ NON-NEGOTIABLE: evidence-based proof of a working feature

Before saying a change is done, working or verified, follow
[`docs/protocols/RELEASE_PROTOCOL.md`](docs/protocols/RELEASE_PROTOCOL.md):

1. Containers rebuilt and healthy FIRST; the app loads at `https://adagio.local:5250` in the browser.
2. Live exercise in the user's real Chrome, profile me@lukezautke.com, by **user-impersonation only**
   (click, type, keys, paste) with a screenshot before and after every action.
3. DevTools console gate: no new errors attributable to the change.
4. Every live run is chronicled in the kb run ledger `projects/mdeditor/mdeditor-automation-run-ledger-append-only`
   and in `docs/browser-runs/<run>/run.md`.
5. Never merge a PR before the Copilot/Codex reviews have posted and been addressed.

Unit tests, typecheck, curl and DOM/JS queries are preconditions, never proof. No Playwright.

Other references: [`docs/BROWSER_AUTOMATION_AND_TESTING.md`](docs/BROWSER_AUTOMATION_AND_TESTING.md),
`docs/continuity/` (resume state).
