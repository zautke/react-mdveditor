# REMEMBER

_Append-only durable facts, invariants, pitfalls. Dated entries._

## 2026-10-12 — React Preview source proof and branch refs

- For the MessageBubble React Preview failure, the live dev source at `https://127.0.0.1:5250/src/lib/react-preview/import-parser.ts` must retain the full npm package subpath (for example `react-syntax-highlighter/dist/esm/styles/prism`). `ReactPreview.tsx` must pass that specifier through the module sidecar resolver. `c75146f0bdd3baa8a41315ed4cce4588774a6803` adds this behavior and its regression test.
- HTTP 200 source from `:5250` proves the dev server serves the fix's source behavior. It does **not** prove the container image's exact source SHA or a successful browser render; state those limits explicitly.
- As of this audit, `main` and `development` both point at `f435cbdf229180ffb09d47f0ccbebafe8d1477f9`; PR #1's remote feature head is `9a2ffbc737639802768235577c1afae70fc82562`; local fix commit `c75146f` is not pushed. Do not conflate a running dev source with either branch head.
- `feat/media-copy-snapshot` tip is already reachable from current and origin `feat/tabs-polish`, so its local branch ref is deletion-safe by reachability. Its separate unreachable probe snapshot contains a six-line Dockerfile-comment difference; branch-ref safety and probe-object preservation are distinct decisions. Keep `fix/react-doc-imports-adagio` (two unique commits) and orphan `f847536a` (continuity changes) pending review.
- KB paths after agent-kb dissolution: root index permalink is `indices/index-agent-kb` (not `agent-kb/indices/index-agent-kb`); living-document playbook is `concept/agentic-living-document-playbook` (not `agent-kb/instructions/...`). May 27's migration audit lists that playbook as missing, but current `read_note` resolves it; treat that old finding as stale/conflicting until reconciled.
- Full branch/worktree evidence and reviewer corrections are retained at [[projects/mdeditor/reviews/mdeditor-branch-and-worktree-archaeology-audit-2026-10-12]]; read it before any branch cleanup or PR integration.
- KB audit note remains tentative until mirror projection can map required typed timestamps. The HTTP smoke query alone did not prove projection; project hub stores date-only `created_at`, linked session note lacks it, and live `entity` schema validation has no schema.

## 2026-10-05 — Dev container after merges

- **Rebuild `frontend-dev` after any merge that adds dependencies.** compose watch syncs `./src` into a running container but its node_modules stay as built; new imports then fail with Vite `Failed to resolve import`. `pnpm docker:dev` uses `--build --force-recreate`.
- Port 5250 listeners on Windows: `com.docker.backend.exe` (IPv4) and `wslrelay.exe` (::1) are both Docker Desktop forwarding to the dev container — not a second server. A host `pnpm dev` (`scripts/adagio-dev.mjs && vite`) also binds 5250 and blocks the container.
- The dev TLS cert covers `adagio.local`; use `https://adagio.local:5250`, not `localhost`, in Chrome.

## 2026-10-05 — Repo hazards

- **HEAD tracks `.claude` as a symlink to `/Users/luke/gdrive/mcp/.claude` (macOS).** On adagio it is a real directory (git shows ` D .claude`). Any `git stash`, `reset --hard`, `checkout -- .`, `restore .` replaces it with a dead link and deletes ~230 files. Recovery source: Windows shadow copies (`vssadmin list shadows`, mount via `mklink /d … \\?\GLOBALROOT\Device\HarddiskVolumeShadowCopyN\`).
- **Tool input escapes:** a backslash-b typed in a tool call can arrive as a backspace byte (0x08). Write regex word boundaries in generated files via `chr(92)+'b'`, and scan with `LC_ALL=C grep -rl $'\x08' <paths>`.
- `.dockerignore` must use `**/node_modules`; the root-only pattern lets `COPY . .` clobber workspace installs.

## 2026-10-05 — Tab system / kit facts

- **Closing a tab deletes the document in the shared db-sidecar.** Never exercise close against :5200/:5250/vite preview — use `apps/tabbar-harness`.
- `apps/tabbar-harness` (Next.js + Playwright, system Chrome, port from its `.env` `TABBAR_HARNESS_PORT`) is the parity suite for the kit tabs: `pnpm --filter @braisenly/tabbar-harness test:e2e` after a repack.
- dnd-kit under SSR needs a stable `DndContext id` (global DndDescribedBy counter).
- A background Chrome tab throttles smooth scroll and times out screenshots — assert with JS after a wait, or bring the tab forward.
- design-system/ui (`@braisenly/ui`) now exports `./new-tab-dropdown`, `./code-block`, `./utils`; its dts build needs React 19 types.

## 2026-10-04 — Phosphor / @abmex/ui consumption

- **Org design system = Phosphor**; SSoT values in `palette.py` in the wxt-prompt phosphor
  worktree; never hand-edit `phosphor.*.css`. docdex DESIGN.md is a pointer, not a palette.
- **A `link:` to a sibling repo breaks the Docker build** (outside context). Consume the kit
  as `vendor/abmex-ui-<v>.tgz` + `file:`; `COPY vendor vendor` before `pnpm install`.
- **Linked/packed kit with its own `node_modules/react` ⇒ two Reacts ⇒ blank page, no console
  error on first load** (`null.useContext`). `resolve.dedupe: ['react','react-dom','react/jsx-runtime']`.
- **Tailwind 4 does not scan node_modules**: `@source "../../node_modules/@abmex/ui/dist"` or the
  kit's `bg-ph-*` classes are missing.
- **`tsc --noEmit` on a `files: []` + references tsconfig checks nothing.** Use `-p tsconfig.app.json`
  or `tsc -b`.
- **pnpm `add pkg@file:vendor\x.tgz` on Windows writes a backslash specifier**; normalise to `/`.


## 2026-10-03 — Typography + CSS cascade

- **Live markdown renderer is `MarkdownRenderer_orig.tsx`** (via
  `src/lib/document-types/plugins/markdown.ts`). `MarkdownRenderer.tsx`,
  `MDRendererTW.tsx`, `AppTW.tsx` are dead legacy (mexican theme).
- **Tailwind preflight flattens h1–h6 and removes list bullets.** Rendered-doc
  typography lives in unlayered `.markdown-content` rules in
  `src/styles/index.css`; do not move them into a `@layer` or inline styles.
- **Unlayered `* { margin:0; padding:0 }` in index.css beats every Tailwind
  spacing utility** (layered). `p-4` etc. silently compute 0. Open bug.
- **`:where()` has zero specificity** — a `:where(...)` override loses to any
  plain class rule for the same property (bit the nested-list margin).
- **`ch` in a custom property resolves per element** (`--m: 72ch` on h1 = 72 ×
  h1's font). Use `rem` for a shared measure.
- **`mdeditor-frontend-dev-1` (`:5250`) bakes source into its image** unless
  started via compose `watch` (`pnpm docker:dev`). Edits otherwise never reach
  the dev server.
- **chrome-devtools MCP browser rejects the dev CA** (`ERR_CERT_AUTHORITY_INVALID`
  on `https://adagio.local:5250`); claude-in-chrome (user's Chrome) trusts it.

## 2026-10-01 — Design governance (impeccable critique + CCC)

- **The critique scored the app shell 21/40.** Weak exactly where Operate-mode
  tools must be strong: user control (no tab-close undo), efficiency (zero
  keyboard shortcuts), error recovery (silent file rejection). The chrome is
  stock shadcn around a genuinely signature tab system.
- **TabSystem (~380 lines, 19 props) violates CCC-2/5/6.** It is a god component:
  internally owns DnD, scroll, rename, announcements; parts unexported and
  unforkable; placement arbitrated by props. The `tabs` data-array prop is the
  core config-over-composition sin (per GLM review). Refactor target: atoms +
  dot-notation compounds, opt-in `SortableTabList` for DnD, explicit `value` on
  Tab and TabPanel. See CURRENT_TASK_STATE.md.
- **Detector defect：** `.claude/skills/impeccable/scripts/impeccable.cmd:62` bare
  `exit /b` swallows the findings exit code — a run with 114 findings exits 0.
  Anything keying on exit 2 misreads the run as clean. Fix: `exit /b %ERRORLEVEL%`.
- **Design tokens:** all new work consumes Layer-2 semantic tokens only. Raw
  palette utilities (`ring-white/30`, `bg-amber-500/10`, `text-emerald-400`) and
  the legacy `.mexican-*` hex block in `index.css` are DESIGN.md violations to
  sweep, not patterns to copy.

## 2026-07-26 — Persistence invariants (read before touching storage)

- **Two invariants, not one.** The old one still holds: *never write to a
  database you have not successfully read* (`hydrateOk`). The new one closes the
  hole it left: *never replace the document array from a revision you no longer
  hold*. The first stops a wipe by an unhydrated client; only the second stops a
  hydrated-but-stale client, and **that is the one that was actually losing
  documents.**
- **The empty-payload guard is not sufficient and never was.** Persisting
  `documents` is DELETE-then-INSERT. A one-element payload against a ten-row
  table is accepted and destroys nine. Size is not a signal — revision is.
- **`journal_mode = DELETE` is deliberate. Do not "upgrade" it to WAL.** The
  database sits on a Docker Desktop bind mount, and WAL's `-shm` shared-memory
  mmap is precisely the part that breaks over that filesystem layer. There is a
  test asserting `delete` + `synchronous=FULL`.
- **Bind the database DIRECTORY, never the `.db` file.** A single-file bind
  leaves the rollback journal and every backup snapshot in the container's
  writable layer, where a recreate destroys them. This is not theoretical: ten
  snapshots were stranded that way and had to be rescued with `docker cp`.
- **Container-internal paths are literals in compose, not env vars.** Sourcing
  `.env` in MSYS bash rewrites a value of `/data` to `C:/Program Files/Git/data`
  before it reaches the Windows docker binary, and the mount fails with "too
  many colons". Only the host side of a bind is configuration.
- **nginx prefix-strip needs the trailing slash on BOTH sides.**
  `location /api/db/ { proxy_pass http://db-sidecar:PORT/; }`. Without it on the
  location, `/api/db/state` arrives as `//state` → 404 → the client treats the
  sidecar as unreachable and prod runs permanently offline with no visible sign.
- **`pnpm dev` is host-only.** It front-runs `scripts/adagio-dev.mjs`, which
  refuses any hostname but `adagio`. Containers must run `pnpm exec vite`.
- **`vite.config.ts` must merge `process.env` LAST.** `.env` is baked into the
  dev image with host-shaped values; loading it last silently overrides every
  value compose injects.
- **`.env` had a UTF-8 BOM**, which makes bash `source .env` fail on line 1.
  Keep it BOM-free — `docker compose` tolerates it, shell scripts do not.
- Verify any persistence change with `bash scripts/verify-persistence.sh`
  (16 assertions, non-destructive, restores the live document set) and
  `pnpm test` (41 persistence tests).

## 2026-07-24 — Clipboard + capture invariants

- **Image clipboard write is native** — no library abstracts it. Use
  `navigator.clipboard.write([ new ClipboardItem({ 'image/png': makeBlob() }) ])`.
- **Safari user-gesture rule:** pass a `Promise<Blob>` (unawaited) to
  `ClipboardItem` and call `clipboard.write` synchronously in the click handler,
  so async rasterization resolves inside the retained gesture. Works in
  Chrome/Firefox too — single universal path.
- **Only `image/png` on the clipboard** (SVG-on-clipboard is unreliable in
  Firefox/Safari). Requires a **secure context** — app is HTTPS (adagio.local).
- **Native canvas taints on Mermaid `htmlLabels: true`** (`<foreignObject>` HTML
  labels): `canvas.toDataURL()` throws `SecurityError` → that's the signal
  `smartCapture` uses to fall back to snapDOM. So snapDOM is the common path for
  typical Mermaid flowcharts, not a rare one.
- **Capture target = the content element**, not the frame. The action-bar is a
  DOM **sibling** of `.mdeditor-media-asset__content`, so snapshotting the
  content naturally excludes the buttons.
- snapDOM = `@zumer/snapdom` (0-dep, MIT, ~46 KB gz). Chosen as fallback for its
  built-in font embedding + `exclude`/`filter` + best SVG story. Loaded via
  `import()` → separate chunk, 0 KB on the main bundle.

## 2026-07-24 — react-zoom-pan-pinch quirks

- `onTransformed` prop fires only on transform **end** → a live scale readout
  built on it stays stuck. Use `useTransformComponent(({state}) => …)` (it
  subscribes every tick).
- For symmetric "curved" zoom, drive it yourself via `setTransform` with a
  multiplicative/exponential factor; the library's own `zoomIn/zoomOut` step +
  wheel `smoothStep` produced erratic jumps.
- A green success ✓ morph appears only when the copy promise **resolves** →
  doubles as proof the clipboard write succeeded (failure → red ✕).

## 2026-07-24 — Environment

- Dev server origin: **`https://adagio.local:5250`** (`.env` `MDE_DEV_PORT`).
  App port 5200 is usually down. (Older notes citing `localhost:5200` are stale.)
- `pnpm` is the package manager. Zero-tolerance lint.

## 2026-07-24 — Pitfall: `.env.backup*` not gitignored

- `.gitignore` covers `.env.local` and `.env.*.local` but **not**
  `.env.backup-*`. A broad `git add`/`git commit -a` will sweep an env backup
  into a commit (happened in `f847536`). Keep `.env` backups out of git — add
  `.env.backup*` to `.gitignore`, and prefer explicit path adds over `git add -A`.

## 2026-04 (carried forward) — April media-zoom incident

- A smoothness-driven rewrite (GSAP + `@panzoom/panzoom` + fetch hardening)
  **destabilized the working app** and was fully rewound. That work was
  **never committed** (working-tree only). Baseline restored to the Motion +
  Radix path. **Do not reintroduce GSAP or `@panzoom/panzoom`.** Full account:
  `docs/continuity/_archive/HANDOFF.md`.

## 2026-10-05 — Promoted to global kb (pointers; entries above stay as written)

The generic parts of these entries now live in master-kb. The local entries stay canonical for mdeditor specifics.
- 2026-10-05 "Repo hazards", `.claude` stash: promoted to [[reference/patterns/working-tree-rewrite-hazards-stash-tracked-symlinks-and-recovery]].
- 2026-10-05 tool input escapes (0x08): promoted to [[reference/patterns/tool-input-escape-corruption-and-scripted-bulk-edit-hazards]].
- Docker items, promoted to [[reference/docker-desktop-dev-stack-gotchas-build-context-bind-mounts-proxies]]:
  - 2026-10-05: `.dockerignore` `**/node_modules`, and the rebuild-after-dependency-merge / port-5250 listeners;
  - 2026-10-04: `link:` breaking the Docker build;
  - 2026-07-26: bind the directory, journal_mode DELETE, nginx trailing slash, container paths as literals, `.env` BOM, and `process.env` merged last.
- 2026-10-04 two Reacts → blank page: promoted to [[reference/patterns/duplicate-react-instances-blank-page-and-cdn-element-mismatch]].
- 2026-10-04 Tailwind not scanning node_modules, plus 2026-10-03 preflight, unlayered `*` reset, `:where`, `ch`: promoted to [[reference/tailwind-v4-token-mechanics]] § "Cascade addendum 2026-10-05".
- 2026-10-04 `tsc --noEmit` on `files: []`, plus the 2026-10-01 detector `exit /b`: promoted to [[reference/patterns/verification-lessons-run-the-thing-identity-assertions-parity-specs]].
- 2026-10-04 pnpm `file:` backslash: promoted to [[reference/windows-host-adagio-git-for-windows-symlink-and-ssh-quoting-gotchas]] § 5 and [[reference/component-package-verification-gotchas]] § "Vendored tarball addendum".
- 2026-10-05 background tab throttling, plus 2026-10-03 chrome-devtools MCP rejecting the dev CA: promoted to [[reference/tools/web-app-browser-automation-gotchas-agent-driven]].
- 2026-07-24 clipboard and capture invariants: promoted to [[reference/tools/browser-image-clipboard-write-cross-browser]].
- 2026-07-26 two persistence invariants: the generic principle was promoted to [[reference/patterns/whole-array-sync-needs-a-revision-not-a-size-check]].
- These stay local, because they are mdeditor-specific:
  - tab close deletes the sidecar document;
  - tabbar-harness;
  - the live renderer file;
  - the TabSystem critique;
  - design-token sweep targets;
  - the dev origin;
  - the April media-zoom incident;
  - the react-zoom-pan-pinch quirks;
  - the `.env.backup*` ignore gap.
- Browser protocol for this repo: `docs/BROWSER_AUTOMATION_AND_TESTING.md` § "Web-App Browser Automation Protocol" (2026-10-05), mirrored to kb [[projects/mdeditor/protocols/mdeditor-web-app-browser-automation-protocol]].

## 2026-10-05 — UI pass 2 facts

- The claude-in-chrome tab group lives inside the user's MAIN Chrome window (HWND 197788 at the time). `resize_window` and OS keys on it disturb the user. Use a dedicated window: `chrome.exe --profile-directory=Default --new-window <url>`, then drive it with `chrome-extension-ctl.ps1 -Action act|shot -Hwnd <new>` and `SetForegroundWindow` first.
- Chrome's minimum window width is about 500px. A 390-CSS-px phone viewport comes from page zoom 150% on a ~601px window. Zoom persists per origin, so always reset it with `^0`. SendKeys strings must be sent one chord per call (`'^0^{ADD}'` is rejected).
- `flushOnUnload` (pagehide, beforeunload, visibilitychange→hidden) used to send `documents` without a revision. The sidecar treats revision as optional, so any stale tab going hidden overwrote the whole array. Fixed 2026-10-05: the beacon echoes `serverRevision`.
- Kit consumers that do not import `styles.css` must import `@abmex/ui/phosphor/mask.css` and `theme-transition.css` (0.6.2+), or `mask-fade` is silently absent.
- Dev container picks up a re-vendored kit about 80s after `pnpm install` (compose watch rebuild). Check with `docker exec mdeditor-frontend-dev-1 grep version node_modules/@abmex/ui/package.json`.
- NO Playwright, no headless browsers, no iframe viewport emulation (user, 2026-10-05).

## 2026-10-13 — durable facts

- adagio's local time is MDT, **UTC−6** (`Get-TimeZone` reports a base offset of −7, but DST applies). Convert Windows event times with the current offset, never the base offset.
- Windows Update can install WSL packages unattended, for example WSL 3.0.3.0 on 2026-10-13. The installer stops `wslservice`, which kills every WSL VM, including `docker-desktop`. Docker Desktop 4.79.0 recovery then logs `WSL update required` → `selected recovery action: Continue` and never retries.
- Fix for INC-2026-10-001: force-stop the `Docker Desktop` and `com.docker.*` processes (not `com.docker.service`), then start `Docker Desktop.exe`. The engine is up in about 23 s, and the containers return through `restart: unless-stopped`.
- Watchdog: the `DockerWatchdog` Scheduled Task runs `~/.agents/scripts/docker-watchdog.ps1`. Its config is `~/.agents/local/docker-watchdog.json`, gitignored. Its log is `~/.agents/local/docker-watchdog/watchdog.log`. Pause it with `Disable-ScheduledTask DockerWatchdog`, or it restarts a Docker Desktop you deliberately quit.
- Severity scale: 1 low, 2 medium, 3 high, 4 severe, 5 catastrophic. The whole adagio Docker engine down is always SEV-5. Resolution rating: 1 means not resolved, 5 means closed completely.
- kb incident rules:
  - Incident notes elsewhere in kb are registered in place, never moved or copied.
  - Every incident note needs the metadata frontmatter, a STAR runbook and a row in the run ledger.
  - Hub: `incident/incidents-readme-hub-index`.
- kb `edit_note` append on a non-existent permalink creates a new stub note; it does not fail. Resolve the real permalink first. The root index is `indices/index-agent-kb`, not `agent-kb/indices/...`.
- Notes with CRLF line endings fail `find_replace` when the search text spans a line break. Anchor on a single line.
- In the `~/.agents` repo, the live checkout is on local `main` with an unpushed `(interim)` commit by someone else. Use a worktree off `origin/development` for agent changes, as in PR #18.
