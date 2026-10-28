```yaml
# AGENT METAPROMPT — DO NOT REMOVE
# This header instructs agents on how to maintain this document as a living artifact.
# Based on ACE (Agentic Context Engineering, ICLR 2026) principles:
# - Treat this document as an evolving playbook
# - Prevent brevity bias: never drop domain insights for concise summaries
# - Prevent context collapse: structured incremental updates, never full rewrites
# - Generation → Reflection → Curation cycle on each update
#
# MAINTENANCE PROTOCOL:
# 1. After each browser testing session, APPEND findings to relevant sections
# 2. When a technique is proven wrong, move it to Anti-Patterns (never delete — context matters)
# 3. When adding new techniques, include: date discovered, test run reference, evidence path
# 4. Before modifying existing content, read CURATING_THE_BROWSER_AUTOMATION_DOC.md
# 5. Always preserve the session reference in browser-runs/ for each finding
#
# CURATION SCHEDULE:
# - After every browser test session: append new findings
# - Monthly: review for stale information, mark deprecated (don't delete)
# - Quarterly: restructure sections if they exceed 50 items
```

# Browser Automation and Testing — mdeditor

## Purpose

This document is the active browser-testing reference for the deployed mdeditor stack.

Target surfaces:

- production app: `http://adagio.local:5200/ping`
- remote dev app: `https://adagio.local:5250/ping`
- sidecar ops endpoint: `http://adagio.local:5280/health`

The app must continue to use same-origin `/api/extract`. Browser verification should prove that path succeeds through the frontend and should not treat direct app-to-sidecar calls as acceptable behavior.

## Preflight

Before any browser interaction:

```bash
unset DOCKER_HOST
docker context use adagio-ssh
lsof -ti:5200 | xargs -r kill
docker ps
curl -f http://adagio.local:5200/ping
curl --cacert docker/dev-https/ca.crt -f https://adagio.local:5250/ping
curl -f http://adagio.local:5280/health
```

If any of those fail, stop and fix deployment before opening the browser.

## Tool Order

1. Chrome DevTools MCP is the primary browser surface.
2. MCP browser automation is the fallback only if Chrome DevTools MCP is blocked.
3. Local Playwright CLI is out of scope for this verification plan.

## Evidence Standard

Each scenario must capture:

- a pre-action screenshot or DOM snapshot
- a post-action screenshot or DOM snapshot
- console messages after the action
- network evidence for relevant requests, especially `/api/extract`
- remote runtime proof such as `docker ps`, service health, or logs

Do not infer success from a rendered screen alone.

## Production Scenarios

Run these on `http://adagio.local:5200`.

### Author

- Load the app.
- Edit markdown.
- Confirm preview updates correctly.
- Confirm no blocking console errors.

### Researcher

- Submit a real URL through the product flow.
- Confirm a same-origin `/api/extract` request succeeds.
- Confirm extracted content and metadata render in the UI.

### Operator

- Confirm `http://adagio.local:5280/health` is healthy.
- Confirm the production frontend still uses same-origin `/api/extract`.
- Induce a controlled sidecar interruption or restart.
- Verify the UI fails clearly while the sidecar is unavailable.
- Verify the UI recovers after the sidecar returns.

## Remote Dev Smoke

Run this on `https://adagio.local:5250`.

- app loads
- markdown preview updates
- `/api/extract` works
- no blocking console errors appear

## Shell Verification Commands

Run these during or immediately around browser testing:

```bash
docker ps
curl -f http://adagio.local:5200/ping
curl --cacert docker/dev-https/ca.crt -f https://adagio.local:5250/ping
curl -f http://adagio.local:5280/health
```

When a scenario fails, collect targeted logs:

```bash
docker compose logs frontend-prod --tail=200
docker compose logs frontend-dev --tail=200
docker compose logs url-sidecar --tail=200
```

## Acceptance Gate

> **2026-10-12 — superseding gate (user directive):** the MANDATORY release protocol
> [`protocols/RELEASE_PROTOCOL.md`](protocols/RELEASE_PROTOCOL.md) governs every change: containers up first,
> user-impersonation-only proof (click/type) in profile me@lukezautke.com, console gate, kb run-ledger entry.
> The gates below still apply inside it.

Browser verification passes only if all of the following are directly observed in the current session:

- production app behavior on `5200`
- remote dev smoke on `5250`
- healthy sidecar ops endpoint on `5280`
- successful end-to-end extraction through same-origin `/api/extract`
- no unresolved blocking console or network failures

## Web-App Browser Automation Protocol — carried over from the global SSoT (Discovered 2026-10-05)

**Source:** kb `protocols/sso-t-protocol-chrome-extension-browser-automation-from-an-agent` (Merlyn/wxt-prompt SSoT, sections dated 2026-09-20 → 2026-10-05).
**kb mirror:** `projects/mdeditor/protocols/mdeditor-web-app-browser-automation-protocol`.
**Companion (still active):** kb `projects/mdeditor/protocols/docdex-docker-dev-browser-automation` (2026-10-02 compose-watch + HMR sentinel protocol).
**Run:** none yet. This section adapts a protocol; the first run under it adds its `browser-runs/` file here.

Additive only; nothing above was changed. Where this section and the 2026-02 "Tool Order" conflict, this section is newer: claude-in-chrome is the surface that trusts the dev CA (REMEMBER 2026-10-03: chrome-devtools MCP rejects it with `ERR_CERT_AUTHORITY_INVALID`).

### Constants (read values from `.env`, never hardcode)

| Constant | Source |
|---|---|
| Dev origin | `.env` `MDE_DEV_ORIGIN` / `MDE_DEV_PORT`, currently `https://adagio.local:5250`. The TLS cert covers `adagio.local`, not `localhost` |
| App origin | `.env` `MDE_APP_ORIGIN` / `MDE_APP_PORT` (5200, usually down during dev) |
| Persistence | db-sidecar behind same-origin `/api/db/state` (`MDE_DB_SIDECAR_PORT`, `MDE_DB_PROXY_ORIGIN`) |
| Destructive-action harness | `apps/tabbar-harness`, port `TABBAR_HARNESS_PORT` in `apps/tabbar-harness/.env` |
| Browser surface | claude-in-chrome in the user's real Chrome, plus `chrome-extension-ctl.ps1` for window-level actions. No Playwright, no headless browser |

### 0b — Chrome profile audit (every browser session, before the first action)

- The target profile is **`me@lukezautke.com`**: adagio `Profile 2`, largo `Default`. It is the profile the user watches.
- Read Chrome's own records, never the avatar text: `%LOCALAPPDATA%\Google\Chrome\User Data\Local State` → `profile.info_cache.<dir>.{name,user_name}` (macOS: `~/Library/Application Support/Google/Chrome/`).
- In claude-in-chrome, call `list_connected_browsers` / `tabs_context_mcp` and confirm the connected browser is that profile. If it is not:
  - switch with `select_browser`, or
  - open a window with `chrome.exe --profile-directory="Profile 2"`.

  Never fall back to another profile. Record the profile in the run doc.
- mdeditor mapping: the app has no per-profile store of record. Documents live in the shared db-sidecar, so **every profile sees and mutates the same documents**. The profile rule decides what the user sees; it does not isolate data.

### Evidence gates 1–8, mapped onto mdeditor

1. **Identity of what is running.** Compare the requested commit or branch with what the container serves. Check:
   - the `docker ps` container id;
   - the age of the `frontend-dev` image;
   - a source sentinel visible in the page.

   A stale dev container is the usual mismatch. Per REMEMBER 2026-10-05, rebuild `frontend-dev` after any merge that adds dependencies; `pnpm docker:dev` uses `--build --force-recreate`.
2. **Target identity.** Record the tab id, URL and verified Chrome profile separately. A tab title is not identity.
3. **Use the supported route first.** That is claude-in-chrome on the dev origin. Do not repair unrelated automation, such as chrome-devtools MCP CA trust or CDP ports, to avoid using the route that works.
4. **Long commands.** For `pnpm docker:dev` and `pnpm build`:
   - record the process or session and the exit status;
   - poll with a bound and report progress at least every 60 s;
   - treat a quiet build as quiet, not as hung.
5. **Separate capability claims.** "The page rendered", "the sidecar persisted" and "a reload restored it" are three claims. Each needs its own artifact: DOM state, a `/api/db/state` read, and a read after reload.
6. **Before/after persistence evidence in the same session.** Read `/api/db/state` (document count, ids and revision) before and after any mutating step.
7. **Baseline errors, then delta.** Capture console and network failures right after load (`read_console_messages`, `read_network_requests`), then compare the full lists after the run. A screenshot cannot prove there are no new errors.
8. **Leave the app usable.** Restore every setting the run changed (theme, orientation, editor collapsed). Report each acceptance gate as PASS / FAIL / NOT TESTED with its artifact path.

### Rule — verify against the user's real state, not a fresh profile

- Drive the real input surface: click, type, paste, keyboard. React ignores a plain `.value =` on the editor textarea; use the native setter plus an `input` event (see "Payload skeleton").
- Run at least one pass with the state a real user accumulates, and record that state in the probe output:
  - many tabs (overflow);
  - a saved non-default theme;
  - a collapsed editor;
  - a non-default orientation.
- Assert on rendered state and persisted state, not on a toast or a status message.
- **Hazard (mdeditor-specific): closing a tab deletes its document in the shared db-sidecar.** Never exercise tab close, bulk close or document delete against `:5200`, `:5250` or `vite preview`. Use `apps/tabbar-harness` for every destructive tab flow.
- Cleanup runs after all verification turns, never between them.

### 13.1 — Payload skeleton (claude-in-chrome `javascript_tool`)

```js
(async () => {
  const out = {}; const START = Date.now();
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const setText = (ta, t) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, t); ta.dispatchEvent(new Event('input', { bubbles: true })); };
  const state = async () => (await fetch('/api/db/state', { cache: 'no-store' })).json();
  try { /* one question per payload */ } catch (e) { out.error = String(e && e.stack || e); }
  out.START = START; return JSON.stringify(out);
})()
```

- One payload per question. Return a JSON string so the result is machine-readable.
- `/api/db/state` is read-only here. Never PUT from a probe.
- The extension's stash-and-poll (`window.__eval`, `localStorage.__eval`) is not needed, because `javascript_tool` returns the awaited value. If a payload must survive a reload, write progress to `sessionStorage.__probe` and read it after the reload.

### 13.3 — Assert on state, not on prose

- Tabs: `[role="tab"]` with `aria-selected`. Compare the active tab id with the document ids from `/api/db/state`.
- Theme:
  - `document.documentElement.classList` (`light`/`dark`);
  - `getComputedStyle(document.documentElement).colorScheme`;
  - the stored preference.
- Layout: assert `main.getBoundingClientRect().height === innerHeight` and `document.documentElement.scrollWidth === clientWidth` (no horizontal scroll).
- Overflow fades: read the scroller's `data-overflow-*` attributes and computed `mask-image` before and after changing `scrollLeft`.
- Persistence: compare document count, ids and revision before and after.
  - A changed revision with an unchanged count is a successful edit.
  - A lower count is data loss: stop.

### 13.4 — CSS cascade and animation probes

- Sample `getComputedStyle(el).{transform,opacity}` every 16 ms from the first frame, and record `el.getAnimations().map(a => a.playState)`. For SMIL, record that `<animate>` fired: `beginElement` was called and `endEvent` was seen.
- Record `matchMedia('(prefers-reduced-motion: reduce)').matches`.
- "Class present but style not applied": walk every stylesheet recursively, because `@layer` blocks nest `cssRules` and have no `selectorText`. List the matching rules for the property. In this repo, an unlayered `* { margin:0; padding:0 }` in `src/styles/index.css` beats every layered Tailwind spacing utility (REMEMBER 2026-10-03).
- Pseudo-elements: use `getComputedStyle(el, '::before')` for the tab flares and indicator.

### 13.9 — Gotchas that apply to this app

- A modal popover or drawer makes everything outside it `inert`. That covers react-aria, HeroUI and the phone rail drawer.
  - A synthetic click outside is then a silent no-op, and `elementFromPoint` returns `BODY`.
  - Close the overlay first, as a user would, and wait for `!el.closest('[inert]')`.
- Dispatch Escape on an element inside the overlay: `focus()` an element in the dialog, then dispatch `keydown` `Escape` on it. Dispatching on `document.body` does nothing.
- Before a run, snapshot user state: the `localStorage` keys the app owns, the theme preference, and `userSettings` from `/api/db/state`. Afterwards, restore every changed key.

### Failure rows 12–15, mapped

| # | Symptom | mdeditor mapping and fix |
|---|---|---|
| 12 | A screenshot after an action shows a different page | The action hit whichever tab was active. Screenshot before and after every action, and re-select the tab by id. A background tab also throttles rAF and smooth scroll, so screenshots time out (REMEMBER 2026-10-05); bring the tab forward, or assert in JS after a wait |
| 13 | Typed punctuation comes out wrong | Only SendKeys does this; claude-in-chrome `type` and the native-setter payload are unaffected. The analogue here is tool-input escapes: a backslash-b in tool JSON can arrive as a 0x08 byte (REMEMBER 2026-10-05) |
| 14 | Everything stops responding | A browser modal is open. Never trigger `alert`/`confirm`/`prompt`. Never call `navigator.clipboard.read*()` from a probe: its permission prompt freezes the renderer (INSTRUCTIONAL_INSIGHTS 2026-07-24) |
| 15 | A bash script reports "absent" for files that exist | Quote every path. Never field-split on `:` with Windows paths, and note that an unquoted `User Data/Profile 2` word-splits |

### Extension-only parts — N/A for mdeditor

These parts of the global protocol do not apply: Parts 2–12, and 13.2, 13.5–13.8 and 13.10. They cover:
- `chrome://extensions` and `chrome-extension://` sidepanels;
- UI Automation via `chrome-extension-ctl.ps1`, and the AppleScript eval route;
- build swap and reload, and IndexedDB survival across swaps;
- the extension error-card gate, release archives, and the PR bot loop.

mdeditor is a plain web app on an HTTPS origin, and claude-in-chrome attaches to it directly. Read those parts in the kb note when an mdeditor task touches the Merlyn "Open in mde" bridge (`docs/merlyn-open-in-mde.md`).

### CORRECTION — No Playwright, ever (user directive, 2026-10-05)

**Supersedes** any line in this file that permits Playwright.

The user, 2026-10-05: "STOP USING FUCKIHNG PLAYWRIGHT … i told where to get the fuckinhg browser automation."

Binding rules:
1. **No Playwright of any kind.** That covers `@playwright/test`, the `apps/tabbar-harness` Playwright suite, Playwright MCP, Playwright WebKit and Firefox projects, and `npx playwright`.
2. **No headless or isolated browser.** That covers `chrome-devtools` MCP (it spawns its own headless Chrome; protocol Part 2), headless-Chrome screenshot scripts, and iframe emulation used in place of a real viewport.
3. **The only browser surfaces** are the ones in kb `protocols/sso-t-protocol-chrome-extension-browser-automation-from-an-agent`:
   - claude-in-chrome in the user's real Chrome, profile `me@lukezautke.com` (adagio `Profile 2`). Run `tabs_context_mcp` first, then use a new tab.
   - The OS-level script `pwsh C:\Users\me\dev\wxt-prompt\scripts\chrome-extension-ctl.ps1 -Action windows|open|shot|act -Hwnd <h>` for window selection, screenshots and synthesized input.
4. **Viewport sizes** come from resizing the real window, via claude-in-chrome `resize_window` or the OS-level script. If neither changes `innerWidth`, report that as a blocker with evidence; do not fall back to an iframe or a headless browser.
5. **Engine coverage** is limited to what the user's Chrome renders. Safari and Firefox checks are "not tested" unless the user's own browsers are driven through the OS layer.
