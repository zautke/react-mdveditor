# Development integration and document-routing exercise — 2026-10-28

Status: PASS for the new-document Markdown regression and the canonical React base exercise.

- Branch/commit: `development`, `0d513a7` (`1.0.3.0-development`).
- Merged PRs: #3 (`064e9c3`, `v1.0.1.0`), #4 (`315e245`, `v1.0.2.0`), #5 (`0d513a7`, `v1.0.3.0`).
- Code fixes: `d7e8357`; final integration preparation: `0e612c6`.
- Static checks: 100 tests passed (42 persistence, 15 sidecar, 43 preview); typecheck and lint exit 0.
  Lint prints an advisory about old baseline-browser-mapping data; no ESLint warnings/errors.
- Independent review found and then cleared interpolation-only Tailwind and longer Markdown fence edge cases.
- Existing `.claude` symlink deletion preserved and excluded from commits; generated agent directories ignored.
- Profile: Chrome `Profile 2` = `me@lukezautke.com`, verified from Chrome Local State.
- Original state: 44 documents; active `doc-1793057614321-1`; editor visually hidden; horizontal tabs; dark theme.
  The stored `isExpanded` scalar was true before and after; visual pane state is recorded from screenshots.
- Input method: browser connector click/type for Markdown, then the project's window-scoped PowerShell
  click/type/SendKeys helpers for browser-level shortcuts and the React exercise. No DOM/JavaScript input.
- All browser images in this directory are before/after evidence, reviewed before subsequent action.

## Build and deployment

- Initial build cancelled before image completion; existing services remained healthy. Retried from pulled development.
- All five services healthy; frontend-dev rebuilt image `sha256:699b9ee462fb3e18915cfd99d3b00ea21b531cca4f4ea8517e18d9e4e7146a62`.
- Container SHA-256 matches host development source: `react-text.ts` = `fb009466114ca752480880d4bae67d724882075990c97f48787b1cc795c1915f`;
  `tailwind.ts` = `c880f8ace3b938a92f806f531c1cadc9e9f67391af81c48c764d6279e565d368`.
  Root and served detector endpoint returned HTTP 200. These checks establish serving identity, not UI behavior.
- Sidecars publish via `.env` `MDE_SIDECAR_BIND_ADDR=0.0.0.0`.
- Cold run used a newly created `mdeditor-module-cache-r20261028-development` volume; `/cache/node_modules`
  count was 0 before fixture 01. No fixture packages were preinstalled or fetched ahead of user input.

## Acceptance

| Gate | Result | Evidence |
|---|---|---|
| Rebuilt containers healthy, served source matches development | PASS | identity checks above; `01` |
| Bare + creates default document | PASS | `02` |
| Replace default input with new Markdown | PASS | `03`–`06` |
| MD identifier, heading, emphasis, list, fenced React code render as Markdown | PASS | `06`, `07` |
| Switch away/back preserves content and routing | PASS | `08`, `09` |
| Reload persistence | PASS | native Ctrl+R `14`; navigation completes in `73`, preserving latest Markdown |
| Native Ctrl+V runs pasted-content detection without routing Markdown to React | PASS | fixture 04, `68`–`70` |
| Fixture 01 Shared, revenue/West interaction, Isolated, return Shared | PASS | `22`–`29`: 1,619 units; 54,932 revenue and 3/4 active regions |
| Fixture 02 Shared, invalid title, add/move task, Isolated, return Shared | PASS | `34`–`45`: declared validation; 4 tasks/19 points; In progress 6 |
| Fixture 03 Shared, invalid version, save/history, Markdown preview, Isolated, return Shared | PASS | `50`–`64`: declared semver validation; v1.5.0/breaking; styled table/code |
| Console: zero new errors on exercised surfaces | PASS | `13`, `24`–`70`; baseline attribution below |
| Four test documents removed; original active document restored | PASS | `65`–`77`; state read-back: 44 documents, zero test ids, original active id |
| Cleanup console zero | PASS | `75`, `76` |

## Metrics

M001 uses paste/switch start timestamps and the first screenshot showing a complete expected render.
Values are **upper bounds**, not exact timings; screenshot cadence can overstate actual latency.
Bands below apply to the upper bound (15/30/60 s, report-only), not a claim that actual latency crossed it.

| Mode | Upper bound (s) | Bound band | Evidence |
|---|---:|---|---|
| F1 Shared, cold | 36.0 | high | `f1-start.txt` → `24` |
| F1 Isolated switch, module imports warm | 12.9 | below moderate | `f1-isolated-start.txt` → `28` |
| F2 Shared, new packages cold | 26.8 | moderate | `f2-start.txt` → `35` |
| F2 Isolated switch, module imports warm | 4.2 | below moderate | `f2-isolated-start.txt` → `44` |
| F3 Shared, new packages cold (zod already warm) | 38.4 | high | `f3-start.txt` → `51` |
| F3 Isolated switch, module imports warm | 3.1 | below moderate | `f3-isolated-start.txt` → `62` |

The filename `44-f2-isolated-loading.png` is misleading: its image already shows the complete board.
All timestamps use UTC; values derived from screenshot file mtimes and ISO start files.
Markdown-only stages do not trigger M001. Run id: `r2026-10-28-development-routing`.

## Defects and outcome

- Baseline: the original Markdown document includes malformed/zero-width code fences with raw SVG/placeholder
  elements. Rendering it changes the browser title to `{{SVG_ACCESSIBLE_TITLE}}` and emits 9 React DOM errors.
  These reproduce when restoring that unchanged document (`74`); they are separate from the new-document fix.
  Initial console also held two HTTP 409 persistence conflicts (`12`). Baseline cleared in `13`; tested
  surfaces stayed at zero errors. After restoring the original document, its known errors were recorded and
  cleared (`75`) before final cleanup. Issues-panel counts are not console error counts.
- Native Computer Use activation failed twice; a capture of an overlapping terminal was discarded and deleted.
  Browser connector identified the exact own tab in Profile 2. Its browser-level shortcut attempts had no
  visible effect; native project helpers handled DevTools/reload and all subsequent input. Connector later
  timed out waiting for Page.getFrameTree; native controls continued. No user windows received input.
- The F1 Isolated charts remain below the captured fold; their full isolated plotting/hover behavior was not
  exercised. This is a coverage limit of the canonical base, not a claim of full-path coverage.
- Deleted only test ids `doc-1793227842065-1`, `doc-1793228079754-2`, `doc-1793228253746-3`,
  `doc-1793228446007-4`. Confirmed absent; original 44 documents and active document restored.
- Restored clipboard, hidden editor, Shared mode, horizontal tabs, dark theme, and closed DevTools and own
  Chrome window (HWND 2624852; absence verified). Original module cache restored; temporary cache volume removed.
- No local model, temporary server, gateway, browser window, snapshot worktree, or test document left running.
  The existing application services intentionally remain running and healthy.
