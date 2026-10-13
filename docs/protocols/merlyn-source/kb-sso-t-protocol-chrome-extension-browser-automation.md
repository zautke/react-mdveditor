---
title: SSoT Protocol — Chrome extension browser automation from an agent
type: note
permalink: protocols/sso-t-protocol-chrome-extension-browser-automation-from-an-agent
tags:
- protocol
- ssot
- chrome
- extensions
- browser-automation
- ui-automation
- powershell
- windows
- macos
- agent-capability
- merlyn
---

# SSoT Protocol — Chrome extension browser automation from an agent

**Status:** ACTIVE — single source of truth. Established 2026-09-20.
**Verified:** 2026-09-20 on Windows 11 Pro 26200 + Chrome, extension `Merlyn`,
every command in this note executed live. The run that closed it: a build bump
to `0.3.9.6-development`, `pnpm check` exit 0, `-Action load` of
`releases/0.3.9.6-development/chrome-mv3`, card and sidepanel footer both
reading `0.3.9.6-development`, conversation history intact across the swap.
The script actions this note depends on landed in `wxt-prompt` commit `6ecdb45`.


## Part 0b — Chrome profile audit and target profile (user directive 2026-10-02)

**Rule: every build an agent loads for the user goes into the `me@lukezautke.com` profile** — that is
the profile the user watches, so that is where they must be able to see the work. Other profiles may
also carry Merlyn; they are not the target. (Before 2026-10-02 agents loaded into `Default` =
`lukezautke@gmail.com`; the user did not see `0.3.25.x` because of that.)

**Audit (run at the start of every browser session, before T1):** read Chrome's own records, never the
avatar text.

- Windows (`adagio`): `%LOCALAPPDATA%\Google\Chrome\User Data\Local State` →
  `profile.info_cache.<dir>.{name,user_name}`; per profile `<dir>\Secure Preferences` (fallback
  `Preferences`) → `extensions.settings.fmepcdoebdjemcpkbppjaekjnjfmbokm.path` = the loaded build dir.
- macOS (`largo`): same files under `~/Library/Application Support/Google/Chrome/`.
- Then map a window to a profile with `-Action profile -Hwnd <h>` (path ends in `\User Data\<dir>`).
  No window for the target profile? Open one: `chrome.exe --profile-directory="<dir>" about:blank`
  (macOS: `open -na "Google Chrome" --args --profile-directory="<dir>"`).

| Machine | Profile dir | Account | Avatar seen | Merlyn loaded (as of audit) | Target? |
|---|---|---|---|---|---|
| adagio | `Default` | lukezautke@gmail.com | "Luke" / "Home" / "You" | `0.3.25.2-phosphor-design-system` (2026-10-02) | no |
| adagio | `Profile 2` | **me@lukezautke.com** | "Work" (was "Verify it's you" while paused) | `0.3.9.6-development` → **`0.3.25.2-phosphor-design-system`** loaded 2026-10-02, footer verified, history intact | **yes** |
| largo | `Default` | **me@lukezautke.com** | "Work" | unpacked from `/Volumes/FLOUNDER/dev/wxt-prompt/.output/chrome-mv3`: `0.3.23.7-phosphor-console-theme` (2026-10-02, read-only audit via `ssh largo`), then **`0.3.25.8-theme-editor-oklch-single-picker`** (2026-10-05, loaded and verified on largo; card + footer + live run) | **yes** |
| largo | `Profile 1` | lukezautke@gmail.com | "Luke" | same `.output/chrome-mv3` path (both profiles share it) | no |

> largo note (2026-10-02): both profiles load the main checkout's `.output/chrome-mv3`, so whatever lane last built there is what the user sees. `0.3.25.2-phosphor-design-system` was copied to `releases/0.3.25.2-phosphor-design-system/chrome-mv3` on largo but NOT loaded — the user asked not to interrupt the active `feat/phosphor-console-theme` lane, which owns `.output` right now.

This note SUPERSEDES the following notes. They are kept for history only. Do not
follow procedure from them:

- [[protocols/protocol-drive-chrome-extension-management-from-an-agent-via-windows-ui-automation]] — DEPRECATED, folded in below
- [[protocols/protocol-drive-chrome-extension-management-from-an-agent-via-apple-script-js-mac-os]] — DEPRECATED, folded into Part 9
- [[merlyn/merlyn-protocol-verify-and-swap-the-running-chrome-build]] — DEPRECATED, folded into Part 8 and Part 10

---

## Part 0 — How to read this note

You do not need to reason about any of this. Do exactly what the numbered steps
say, in order, and stop at the first step whose check fails.

- Every command is copy-paste ready. Replace only the values written in
  `<angle brackets>`.
- Every task ends with a CHECK. If the CHECK fails, go to Part 11 (Failure
  modes), find the row whose SYMPTOM matches your output, and do its FIX.
- Never invent an alternative route. Part 2 lists the routes that do not work.
  They have all been tried. They still do not work.
- Working directory for every command is the repo root, e.g.
  `C:\Users\me\dev\wxt-prompt`.

---

## Part 1 — Scope

This protocol covers every agent-driven task against a Chrome extension in a
**running** Chrome that was **not** started with a debug port:

| # | Task | Part |
|---|---|---|
| T1 | Find the right Chrome window | Part 6 |
| T2 | Ask which build is loaded | Part 6 |
| T3 | Reload the extension after a rebuild | Part 6 |
| T4 | Swap the running build to another directory | Part 6 |
| T5 | Open the extension's sidepanel as an ordinary tab | Part 7 |
| T6 | Click and type inside the sidepanel | Part 7 |
| T7 | Read what the sidepanel rendered (screenshot) | Part 7 |
| T8 | Read the extension's runtime error page | Part 7 |
| T9 | Prove IndexedDB survived a build swap | Part 8 |
| T10 | Full live validation of a new build | Part 10 |
| T11 | Same tasks on macOS | Part 9 |

---

## Part 2 — Routes that DO NOT work (do not retry them)

Each was tried against a real running Chrome and failed. Do not spend time here.

| Route | What actually happens |
|---|---|
| `mcp__claude-in-chrome__navigate` to `chrome://extensions` | Refused: "Can't interact with browser-internal or unparseable URLs" |
| `mcp__claude-in-chrome__navigate` to `chrome-extension://<id>/sidepanel.html` | Refused, same error |
| `mcp__claude-in-chrome__computer` | Its schema REQUIRES `tabId`. Scoped to a tab viewport. Cannot reach browser chrome, the toolbar, or any OS dialog |
| `mcp__chrome-devtools__*` | Connects to its OWN spawned browser, not the user's Chrome. `list_pages` returning only `about:blank` is the tell. The extension is not installed there |
| `mcp__chrome-devtools__navigate_page` to `chrome-extension://…` | "Navigating to chrome-extension: URLs is not allowed" |
| CDP on `localhost:9222` / `9223` / `9229` | Nothing listening. The user's Chrome was launched with no flags |
| `chrome.exe "chrome://extensions/?id=<id>"` | Chrome SILENTLY ignores `chrome://` URLs from the command line. No window, no error |
| `chrome.runtime.reload()` | Needs execution inside an extension context, which needs CDP, which needs the debug port |
| Playwright / `pnpm test:extension:live` | **BANNED on this machine.** Installs ~539 MB of browsers on a disk that runs out of space. Never run it |
| Removing the extension to "install a newer one" | **DESTROYS USER DATA.** See Part 8 |

**What is left, and what works: the OS accessibility layer.** Windows UI
Automation (UIA) sees and drives every Chrome control, including browser chrome
and `chrome://` pages. That is what the script in Part 4 does.

---

## Part 3 — One-time setup

Do these once per machine. If a task fails, come back and re-verify them.

1. **PowerShell 7 is installed.** Check:
   ```powershell
   pwsh -NoProfile -Command '$PSVersionTable.PSVersion.Major'
   ```
   CHECK: prints `7` or higher. If it prints nothing, install PowerShell 7.

2. **Developer mode is ON in `chrome://extensions`.** Without it there is no
   `Load unpacked` button and no per-card `Reload` button. This toggle is in the
   top-right of the extensions page and is persistent per profile.

3. **The extension is already loaded once, by hand or by `-Action load`.**

4. **Chrome is running and visible.** A minimized window works (the script
   restores it), but a locked screen or a remote session with no desktop does
   NOT — UIA and synthesized mouse input need a real interactive desktop.

5. **No modal dialog is open in Chrome.** A stuck file picker or JS dialog
   blocks everything downstream.

---

## Part 4 — The command surface

One committed script does every task: `scripts/chrome-extension-ctl.ps1` in the
`wxt-prompt` repo. It is project-agnostic except for its defaults (`-Name
Merlyn`, the id derived from that repo's pinned manifest key).

```
pwsh scripts/chrome-extension-ctl.ps1 -Action <action> [options]
```

| Action | What it does | Required options |
|---|---|---|
| `windows` | Lists every real Chrome window: HWND, size, title, profile avatar | none |
| `status` | Says whether the extension is loaded, and at what version | none |
| `load` | `Load unpacked` from `-Path` | `-Path` |
| `reload` | Clicks the card's Reload button | none |
| `open` | Opens `-Url` in a new tab of `-Hwnd` | `-Hwnd`, `-Url` |
| `shot` | Saves a PNG of `-Hwnd` (or the whole primary screen) | `-Out` |
| `act` | Clicks window-relative `-X,-Y`, types `-Text`, sends `-Keys` | `-Hwnd` |

| Option | Alias | Meaning |
|---|---|---|
| `-Action` | `-a` | one of the actions above. Default `status` |
| `-Hwnd` | `-w` | target window handle from `-Action windows`. **Always pass it.** |
| `-Id` | `-i` | extension id. Omit — it is derived from the pinned manifest key |
| `-Path` | `-p` | build directory to load. Use `releases/<version>/chrome-mv3` |
| `-Name` | `-n` | extension display name used to filter the card list. Default `Merlyn` |
| `-ProfileName` | `-r` | profile name to guess the window by. Prefer `-Hwnd` instead |
| `-Url` | `-u` | URL for `-Action open` |
| `-Out` | `-o` | output PNG path for `-Action shot` |
| `-X` / `-Y` | `-px` / `-py` | window-relative click point for `-Action act` |
| `-Text` | `-t` | text typed one character at a time |
| `-Keys` | `-k` | SendKeys string, e.g. `{ENTER}`, `^a{DEL}` |
| `-DelayMs` | `-d` | settle delay after each act step. Default 400 |
| `-Help` | `-h` | usage |

`status`, `load` and `reload` open a NEW tab on `chrome://extensions/` and leave
it there. `windows`, `open`, `shot` and `act` never navigate anything.

---

## Part 5 — The two rules you can break user data with

Read these before any `load`.

1. **NEVER Remove the extension to switch versions.** All builds share the
   pinned manifest `key`, so every build resolves to the same extension id.
   `Load unpacked` on a different directory **replaces the running build in
   place**. Uninstalling deletes the extension's IndexedDB: conversations,
   themes, provider settings, MCP secrets, and the whole `fs_*` virtual
   filesystem. Verified across four consecutive in-place swaps
   (`0.3.9.1500` → `3` → `4` → `5` on 2026-09-19, → `6` on 2026-09-20) with
   conversation history intact every time.

2. **NEVER load from `.output/`.** The next build overwrites it, and the loaded
   extension then silently diverges from what you think is running. Load from
   `releases/<version>/<browser>-mv<N>/`, which is immutable and carries a
   `RELEASE.json`.

---

## Part 6 — Tasks T1–T4: the extensions page

### T1 — Find the right Chrome window (do this FIRST, every session)

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action windows
```

Output looks like:

```
HWND 67244  [1294x1399]  Watch MobLand … - Google Chrome
    profile avatar: Luke
HWND 723542  [1294x1392]  Merlyn - Google Chrome
    profile avatar: Work
HWND 132144  [1294x1399]  Inspect with Chrome Developer Tools - Google Chrome
    profile avatar: Home
```

Rules for picking the HWND, in order:

1. If exactly one window is listed, use it.
2. If the user named a profile, use the window whose `profile avatar` matches.
3. If a window's title is already the extension's name (`Merlyn - Google
   Chrome`), that window already has the sidepanel open — prefer it.
4. Otherwise **do not ask** — resolve by profile PATH, never by avatar (user
   directive 2026-09-23: "update the protocol so there's no questions"). Run
   `-Action profile -Hwnd <h>` on each window and take the first window whose
   path is the **me@lukezautke.com** profile (Part 0b; on adagio
   `\User Data\Profile 2`); among several such windows prefer the
   one titled `Extensions - …`, then any other. If no window is on that
   profile, OPEN one (Part 0b) — never fall back to another profile.
   (Superseded 2026-10-02: the old target was `\User Data\Default`.) Record HWND + profile path in the
   report. Each profile has its OWN IndexedDB, so the recorded path is what
   scopes every later claim.
   - Default target verified 2026-09-23: HWND `1573322`, avatar "Home",
     path `…\User Data\Default` (avatars drift — "Home" and "Luke" have both
     been seen on `Default`; trust only the path).

Write the chosen number down. Every later command takes `-Hwnd <that number>`.

Notes:
- Electron apps (VS Code, Obsidian, Docker Desktop) use Chrome's window class.
  The script filters them out. If you see one, the filter failed — ignore it.
- `[minimized]` is fine. The script restores the window before acting.
- The avatar name is derived positionally (the toolbar button left of the
  "Chrome" menu button), so it stays correct even when a paused Google account
  renames it to "Verify it's you".

### T2 — Ask which build is loaded

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action status -Hwnd <HWND>
```

Expected output:

```
extension id: fmepcdoebdjemcpkbppjaekjnjfmbokm  (derived from manifest key)
[chrome-extension-ctl] Merlyn loaded — version 0.3.9.5-development
```

CHECK: the line contains `loaded — version` and a 4-component version with a
branch suffix. A BARE 3-component version with no suffix means the build
predates the release lane and is stale.

If it says `NOT loaded`, go to Part 11 row 10 before believing it.

### T3 — Reload the extension after a rebuild

Unpacked extensions NEVER auto-reload when their files change. Rebuilding the
directory Chrome points at does not change the running code.

```powershell
pnpm check                                    # or pnpm build:chrome
pwsh scripts/chrome-extension-ctl.ps1 -Action reload -Hwnd <HWND>
pwsh scripts/chrome-extension-ctl.ps1 -Action status -Hwnd <HWND>
```

CHECK: `status` prints the version you just built.

### T4 — Swap the running build to another directory

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action load -Hwnd <HWND> `
  -Path C:\Users\me\dev\wxt-prompt\releases\<version>\chrome-mv3
```

CHECK, and this one is mandatory:

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action status -Hwnd <HWND>
```

The card version must be the version you asked for. **Do not trust the script's
own success line** — `-Action load` has silently no-opped while printing
success, with no error banner and no stuck dialog (Part 11 row 11). An identical
retry fixed it.

**Do not use the profile's `Secure Preferences` file as the fast check.** It is
flushed lazily. Right after a successful `0.3.9.4` → `0.3.9.5` load the card
already read `0.3.9.5` while the prefs file still said `0.3.9.4`, catching up
seconds later. Prefs lag looks exactly like a failed load.

---

## Part 7 — Tasks T5–T8: driving the sidepanel

### T5 — Open the sidepanel as an ordinary tab

`chrome-extension://<id>/sidepanel.html` opened as a normal tab is a **full
extension context**: `chrome.runtime`, the service worker, and the same
IndexedDB origin. This is not true of the same file served over HTTP. This is
how you exercise the extension without CDP.

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action open -Hwnd <HWND> `
  -Url chrome-extension://<extension id>/sidepanel.html
```

Get `<extension id>` from the first line of any `-Action status` run.

CHECK: the command prints `title now: Merlyn - Google Chrome` (the extension's
name). If the title is anything else, the navigation went to the wrong window.

### T6 — Click and type inside the sidepanel

Coordinates are **window-relative**, so they survive the window being moved.

Finding the composer without guessing:

- Take a screenshot first (T7) and read the pixel position off it, OR
- use the rule of thumb, which held on a 1294x1392 window: the composer is at
  `X = <window width> / 2`, `Y = <window height> - 100`.

Click, then type, then send:

```powershell
# 1. focus the composer and type (no send)
pwsh scripts/chrome-extension-ctl.ps1 -Action act -Hwnd <HWND> `
  -X 650 -Y 1292 -Text 'Reply with exactly: MERLYN-LIVE-OK'

# 2. screenshot and CONFIRM the text landed in the composer (see T7)

# 3. send
pwsh scripts/chrome-extension-ctl.ps1 -Action act -Hwnd <HWND> -Keys '{ENTER}'
```

To clear the composer: `-Keys '^a{DEL}'`.

Rules:

- **Always screenshot between typing and sending.** A click lands on whatever
  tab is active at that instant, which is not guaranteed to be the tab you
  opened — the user may have switched tabs, or another window may have taken
  the foreground. Observed live on 2026-09-20: one `act` call typed into a
  different tab, and the next screenshot showed an unrelated page.
- `-Text` types one character at a time on purpose. SendKeys treats
  `+ ^ % ~ ( ) { } [ ]` as modifiers; the script escapes each one. Sending a
  whole prompt in a single SendKeys call mangles punctuation instead.
- Use `-Keys` only for control sequences: `{ENTER}`, `{ESC}`, `{TAB}`,
  `^a{DEL}`, `{F5}`.
- Never trigger a JavaScript `alert`/`confirm`/`prompt` or any browser modal.
  A modal blocks every subsequent automation event until a human dismisses it.

### T7 — Read what the sidepanel rendered

There is no DOM read path here — no MCP browser tool will attach to a
`chrome-extension://` URL. Screenshots are the read channel.

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <HWND> `
  -Out <scratchpad>\sidepanel-1.png
```

Then open that PNG with your file-reading tool and look at it.

What to look for, in order:

1. The omnibox shows `chrome-extension://…` — you are on the right tab.
2. The footer at the bottom-left, in parentheses, e.g. `(0.3.9.5-development)`
   — this is `manifest.version_name` and names the exact build and lane.
3. The conversation content.

Notes:

- `shot` captures the screen region under the window rect, so anything covering
  the window is captured instead. If a screenshot shows the wrong page, re-run
  it rather than reasoning about what you saw.
- Omit `-Hwnd` to capture the entire primary screen (useful when a native
  dialog is in the way).

### T8 — Read the extension's runtime errors

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action open -Hwnd <HWND> `
  -Url "chrome://extensions/?errors=<extension id>"
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <HWND> -Out <scratchpad>\errors.png
```

When done, navigate back to `chrome://extensions/` — a tab left on the
`?errors=` subview renders NO cards, and a later `-Action status` on it will
report "NOT loaded" for a perfectly healthy extension (Part 11 row 10).

---

## Part 8 — T9: prove IndexedDB survived

The point of the pinned manifest `key` is that the origin
`chrome-extension://<id>/` never changes, so stored data survives a build swap.
To prove it after a swap:

1. Before the swap, open the sidepanel (T5) and screenshot the conversation
   list (T7).
2. Swap (T4).
3. Open the sidepanel again and screenshot again.
4. CHECK: the same conversations, with the same content, are still listed.

Verified this way on 2026-09-19 for `0.3.9.1500` → `0.3.9.3` → `0.3.9.4` →
`0.3.9.5`.

Forensic fallback, only when the manifest-level check is ambiguous and you must
prove what code is actually EXECUTING:

- `<profile>/Service Worker/ScriptCache/<hash>_0` is the script body, plain JS
  after a ~27-byte header. `<hash>_1` is V8 code cache, binary, not text.
- MV3 service workers start **lazily**. Immediately after a load, the old
  registration's script may still be the only entry there. A stale `_0` is NOT
  evidence the new code failed to load. Check the card version first.
- When comparing, discriminate builds by a marker you have verified is actually
  present in one build and absent in the other.

---

## Part 9 — T11: macOS

macOS needs none of the UI automation. Chrome's AppleScript dictionary opens
`chrome://` URLs, and `execute javascript` runs inside the `chrome://extensions`
WebUI, which exposes `chrome.developerPrivate` and `chrome.management` — the
same APIs the page's own buttons call.

Reference implementation: `scripts/chrome-extension-ctl.sh`
(`-a/--action status|reload|enable|verify`). Local doc:
`docs/protocols/chrome-extension-reload-macos.md`.

One-time setup: Chrome menu → View → Developer → **Allow JavaScript from Apple
Events**, and grant the terminal Automation permission for Chrome.

Core calls:

- reload: `chrome.developerPrivate.reload(id, {failQuietly:false}, cb)`
- enable: `chrome.management.setEnabled(id, true, cb)`
- inspect: `chrome.management.get(id, cb)`

macOS-specific gotchas:

- AppleScript `window N` indices SHIFT between `osascript` calls as tabs open.
  Hold ONE tab reference per window inside a single script.
- Reload is per-profile. Enumerate ALL windows or a stale profile keeps old code.
- Adding a permission (e.g. `downloads`) leaves the extension DISABLED after
  reload. `setEnabled` fixes it — but wait ~1.5 s after `reload()` or the two
  race and it stays disabled.
- `execute javascript` serializes only sync values; async results come back
  `missing value`. Stash on `window.__x` in the callback and poll with a second
  execute.
- `developerPrivate.loadUnpacked()` opens a native folder picker, so
  load-unpacked still needs UI input on macOS too. Only reload/enable/status are
  fully scriptable.

---

## Part 10 — T10: the full live-validation run

Use this whole sequence whenever a build must be validated in the browser.

```powershell
# 1. version bump per the repo rule (ordinary task = BUILD bump)
#    edit MERLYN_RELEASE_SLOT in .env, then:
pnpm release:sync

# 2. build + typecheck gate
pnpm check

# 3. find the window
pwsh scripts/chrome-extension-ctl.ps1 -Action windows

# 4. load the archived build (never .output)
pwsh scripts/chrome-extension-ctl.ps1 -Action load -Hwnd <HWND> `
  -Path C:\Users\me\dev\wxt-prompt\releases\<version>\chrome-mv3

# 5. VERIFY the load actually happened
pwsh scripts/chrome-extension-ctl.ps1 -Action status -Hwnd <HWND>

# 6. open the sidepanel and confirm the footer
pwsh scripts/chrome-extension-ctl.ps1 -Action open -Hwnd <HWND> `
  -Url chrome-extension://<id>/sidepanel.html
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <HWND> -Out <scratchpad>\sp.png

# 7. exercise a real turn
pwsh scripts/chrome-extension-ctl.ps1 -Action act -Hwnd <HWND> -X <w/2> -Y <h-100> `
  -Text 'Reply with exactly: MERLYN-LIVE-OK'
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <HWND> -Out <scratchpad>\typed.png
pwsh scripts/chrome-extension-ctl.ps1 -Action act -Hwnd <HWND> -Keys '{ENTER}'
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <HWND> -Out <scratchpad>\turn.png

# 8. check the error page
pwsh scripts/chrome-extension-ctl.ps1 -Action open -Hwnd <HWND> -Url "chrome://extensions/?errors=<id>"
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <HWND> -Out <scratchpad>\errors.png
```

Acceptance, all four required:

1. `status` reports the version you built.
2. The sidepanel footer reads `(<version>)`.
3. The turn produced a response, and any tool call round-tripped.
4. The error page shows no error class that was not already known.

---

## Part 11 — Failure modes

Match your SYMPTOM literally. Do the FIX. Do not improvise.

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 1 | `chrome://extensions` shows an EMPTY list | You are on the wrong profile's window | Re-run `-Action windows`, pick by avatar, pass `-Hwnd` |
| 2 | `Start-Process chrome "chrome://extensions/"` opens nothing | Chrome ignores `chrome://` from the command line | Use `-Action status` / `-Action open`, which drive the omnibox |
| 3 | A UIA `InvokePattern.Invoke()` returns success and nothing happens | Chrome WebUI buttons are custom elements | Synthesized mouse input at the element centre (the script already does this) |
| 4 | The folder picker is not in the UIA tree | It is not a child of RootElement | `GetForegroundWindow()` + `ClassName == "#32770"` |
| 5 | "Manifest file is missing or unreadable" after typing a path | ENTER in the folder field navigates INTO the folder and selects its first child (e.g. `chunks/`) | Type the path, then CLICK "Select Folder". Never press Enter |
| 6 | "Select Folder" click hits the wrong control | Several nodes share AutomationId `1` | Match by Name AND require `y > 1200` |
| 7 | `status` reports a version that is not your extension's | The page lists every extension; version-shaped text is ambiguous | Filter the "Search extensions" box first (the script does) |
| 8 | After a failed load, "Load unpacked" is gone from the tree | The page is in an error-only state | Press F5, then retry |
| 9 | `no Chrome window found for profile '<name>'` | The avatar was renamed, e.g. to "Verify it's you" on a paused account | Run `-Action windows`, pass `-Hwnd` |
| 10 | `NOT loaded` for an extension that is running | The reused tab sits on `chrome://extensions/?errors=<id>`, which renders no cards | The script re-navigates reused tabs; if you navigated by hand, go back to `chrome://extensions/` |
| 11 | `-Action load` prints success but the card still shows the old version | Silent no-op; the picker's Select Folder was not where the filter expected | Verify by card version, never by the success line or by `Secure Preferences` (flushed lazily). Retry the identical command |
| 12 | A screenshot after `act` shows a different page | The click landed on whatever tab was active; the foreground changed | Screenshot BEFORE and AFTER every act. Re-open the sidepanel (T5) and redo the act |
| 13 | Typed punctuation comes out wrong or triggers shortcuts | SendKeys treats `+^%~(){}[]` as modifiers | Use `-Text` (escapes per character), not `-Keys`, for prose |
| 14 | Everything stops responding mid-session | A browser modal dialog is open | A human must dismiss it. Never trigger `alert`/`confirm`/`prompt` |
| 16 | `-Action load` throws `SetFocus … Target element cannot receive focus` / `Unsupported Pattern` on the folder field, then every later action fails with `operation was canceled by the user (0x800704C7)` | The picker's field (AutomationId `1152`) is exposed as a bare `Pane` with no ValuePattern, and the aborted run leaves the picker OPEN — it lives under the Chrome window in the UIA tree, not under root, so the old pre-check missed it | Fixed in the script (2026-09-23, uncommitted at time of writing): falls back to Win32 `WM_SETTEXT`/`WM_GETTEXT` on the field's native handle, and the stuck-dialog pre-check also searches the Chrome window. If a picker is already stuck: `GetDlgItem(dialog, 1)` + `BM_CLICK` accepts it, or Esc cancels it. Never improvise beyond this row |
| 15 | A bash script reports "absent" for files that exist | Splitting a `"path:label"` string on `:` mangles `C:\...` into `C`; unquoted `$(...)` word-splits `User Data/Profile 2` | Always quote. Never field-split on `:` when Windows paths are involved |

---

## Part 12 — Constants (Merlyn / wxt-prompt)

- Repo: `C:\Users\me\dev\wxt-prompt`
- Extension id: `fmepcdoebdjemcpkbppjaekjnjfmbokm` (derived from the pinned
  manifest `key` in `wxt.config.ts` — **never change or remove that key**)
- Extension display name: `Merlyn`
- Sidepanel URL: `chrome-extension://fmepcdoebdjemcpkbppjaekjnjfmbokm/sidepanel.html`
- Load from: `releases/<version>/chrome-mv3`
- Build identity: `manifest.version_name` = `<base>.<build>-<branchLabel>`; the
  sidepanel footer renders it
- Profiles (2026-09-20): **both** carry Merlyn, over **separate** IndexedDB
  stores. `Default` = avatar "Luke" (`lukezautke@gmail.com`); `Profile 2` =
  `me@lukezautke.com`, avatar currently reads "Work" and previously read
  "Verify it's you" while the account was paused
- Repo-local companion docs: `docs/protocols/chrome-extension-reload.md`,
  `docs/protocols/chrome-extension-reload-macos.md`,
  `docs/build-release-lane.md`

## Observations

- [fact] Windows UI Automation exposes the FULL Chrome UI — toolbar, omnibox, tab strip, extension cards and `chrome://` pages — which every browser-level automation tool refuses to touch #ui-automation
- [fact] `chrome-extension://<id>/sidepanel.html` opened as an ordinary tab is a full extension context (chrome.runtime, service worker, same IndexedDB origin), which is what makes agent-driven exercise possible with no CDP #verified
- [fact] `Load unpacked` on a different build directory replaces the running build IN PLACE and preserves IndexedDB, because the origin is stable under the pinned manifest key #verified
- [gotcha] Removing an extension to switch versions deletes conversations, themes, provider settings, MCP secrets and the `fs_*` VFS — the instruction to Remove first was actively dangerous and is retracted #data-loss
- [gotcha] `-Action load` can print success for a load that did not happen; verify by re-reading the card version #verify-the-effect
- [gotcha] `Secure Preferences` is flushed lazily, so it lags a successful load by seconds and reads exactly like a failed one #false-negative
- [gotcha] An `act` click lands on whatever tab is active at that instant, which is not guaranteed to be the one you opened — screenshot before and after #observed-2026-09-20
- [gotcha] SendKeys treats `+^%~(){}[]` as modifiers; type prose one escaped character at a time #sendkeys
- [gotcha] Electron apps share Chrome's `Chrome_WidgetWin_1` window class, so a naive window scan lists VS Code, Obsidian and Docker Desktop as Chrome #window-discovery
- [gotcha] A minimized window reports an infinite bounding rectangle; cast it to int and the listing throws #window-discovery
- [decision] Screenshots are the read channel for the sidepanel, because no MCP browser tool will attach to a `chrome-extension://` URL #decision
- [decision] One committed script owns every action, so no step of this protocol depends on a session-local scratch file #ssot

## Relations

- supersedes [[Protocol — drive Chrome extension management from an agent via Windows UI Automation]]
- supersedes [[Protocol — drive Chrome extension management from an agent via AppleScript JS (macOS)]]
- supersedes [[Merlyn protocol — verify and swap the running Chrome build]]
- relates_to [[Merlyn build and release lane — branch-slot version stamping and preserved builds]]
- relates_to [[Browser Extension CDP Testing Patterns]]
- used_by [[project/wxt-prompt]]


## Retrospectives

- [[protocols/chrome-extension-browser-automation-retrospective-2026-09-20]] — current-build miss, live-validation friction, and proposed hardening. Evidence: [[projects/wxt-prompt/merlyn-live-extension-validation-0.3.9.7-development-2026-09-20]].


## Latest verification — 2026-09-20
Build/load smoke result, corrected scope: pnpm check exited 0 for 0.3.9.7-development; load/status commands targeted HWNDs 198046 and 198162 and returned that version. Sidepanel screenshots showed matching footers and existing conversation content; one fresh model turn returned MERLYN-LIVE-OK. The request included tool definitions, but no actual tool request/result pair was captured. Independent profile identities and a complete fresh-error check were not established. This is not full tool-path sign-off. Evidence and limits: [[projects/wxt-prompt/merlyn-live-extension-validation-0.3.9.7-development-2026-09-20]]. Retrospective: [[protocols/chrome-extension-browser-automation-retrospective-2026-09-20]].

## Evidence gates learned across agents — 2026-09-20

Apply these checks with Parts 6–10; historical “Verified” paragraphs describe dated runs, not the browser's present state.

1. Compare the requested source/build identity, archived RELEASE.json and manifest, card version, and sidepanel footer. Reuse an already-current artifact when appropriate; do not invent another version bump merely to inspect it. A mismatched running build must be loaded before claiming current-build behavior.
2. Enumerate target windows freshly. Record HWND and verified profile identity separately. Avatar text or two HWNDs alone cannot prove independent profiles. Follow Part 6 target-selection rules; ambiguous identity is not license to install into every profile.
3. Read the existing supported route before repairing unrelated automation infrastructure. The historical HTTP, debugging-attach, and native-bridge failures did not block UI Automation of the real extension. Never revive the retracted Remove-before-load procedure.
4. Capture process/session identity and exit status for each long command. Preserve returned session IDs, poll boundedly, and report progress at least every 60 seconds. A quiet build is not proof of a hung process; inspect liveness before stopping only task-owned processes.
5. Separate capability claims: a successful plain-text turn proves model response; a request's tool catalogue proves advertised schemas; a named tool call with matching result proves execution. For tool validation, use a harmless read-only call against a known target and capture its actual result in the debug trace. A model's prose assertion is insufficient. Record internal browser-tool and remote MCP-tool coverage separately.
6. Capture before/after conversation evidence in the same verified profile for persistence claims. Visible surviving content does not prove every IndexedDB store survived.
7. Preserve baseline errors and compare entries attributable to the new run. Inspect the relevant full list; a screenshot of retained errors in one viewport cannot establish absence of new failures. Label any uninspected portion.
8. Return management tabs from the errors subview to the extension list as Part 7 requires, then leave the intended sidepanel usable. Report each acceptance gate as passed, failed, or not tested, with its artifact.

Sources: [[project/wxt-prompt/incidents/wxt-prompt-build-browser-validation-failure-2026-09-19]], [[project/wxt-prompt/wxt-prompt-live-extension-validation-0.3.9.1500-development-2026-09-19]], and [[protocols/chrome-extension-browser-automation-retrospective-2026-09-20]].

## Evolution log

- 2026-10-05 (largo, user directive "run the full release protocol"):
  - Largo CTA closed. Re-audit matched Part 0b: `Default` = me@lukezautke.com (target), `Profile 1` = lukezautke@gmail.com, both on `.output/chrome-mv3`.
  - Loaded `0.3.25.8-theme-editor-oklch-single-picker`; card and footer verified in `Default` (window mapped by `chrome://version` Profile Path). Theme editor exercised live, GATE-OK turn on `deepseek-v4.1-flash:cloud`, card 0/0. Ledger `r2026-10-05-theme-editor-release-gate`.
  - New gotchas, recorded in Part 13.9: an OAuth popup window broke `ctl.sh` (fixed: skip); HeroUI modal popovers make the panel `inert`; Escape must be dispatched on an element inside the popover.

- 2026-10-02: Part 0b added (user directive): profile audit procedure + inventory; target profile is **me@lukezautke.com** (adagio `Profile 2`), T1 rule 4 retargeted from `Default`. Adagio audited: `Default`=lukezautke@gmail.com had 0.3.25.2, `Profile 2`=me@lukezautke.com had stale 0.3.9.6 → loaded 0.3.25.2, footer + history verified. Temporary CTA added for largo. Also hit row 16 twice (stuck picker; WM_CLOSE + PR #5 script from `origin/fix/adagio-picker-automation` with `-Id` worked).
- 2026-09-23: T1 rule 4 no longer asks — target is chosen by profile PATH (`Default` first). Failure row 16 added (degraded folder-picker UIA; script gains WM_SETTEXT fallback and window-scoped stuck-picker check). Verified on adagio: patched `-Action load` of `0.3.20.20-development` → status + sidepanel footer match, conversations intact, `fs_write`/`fs_read` turn returned `KIT-MAIN-OK` (prose only; JSON tool-call pair and error-page gate NOT captured — user stopped the run).

- 2026-09-20: Linked validation report and retrospective.
- 2026-09-20: Corrected the 0.3.9.7 verification scope and added evidence gates after comparing agent failures with recorded commands and screenshots. Existing procedure retained; tool execution and independent-profile coverage remain unproven for that run.

## Part 9b — macOS gained the read half (2026-09-20)

Part 9 could manage the extension but never read or drive it; Part 7's screenshot/act route is
Windows-only. `scripts/chrome-extension-eval.sh` (wxt-prompt, commit `29ef0bc`) closes that gap:
it opens a URL in one held tab, runs a JS payload, and polls the result back.

```bash
scripts/chrome-extension-eval.sh \
  --url "chrome-extension://$(scripts/extension-id.sh)/sidepanel.html" \
  --js-file probe.js --settle-ms 4000 --poll-ms 4000 --polls 25
```

What the sidepanel-as-a-tab context actually gives you — Part 7's claim that it is a "full extension
context" is **too strong on the AppleScript route**:

| Available | Not available |
|---|---|
| Page DOM, including `aria-label` and `title` — read the meter and token counter as text, not pixels | `chrome.runtime`, `chrome.tabs`, any extension API. Use `chrome://extensions` for `chrome.developerPrivate` / `chrome.management` |
| The extension origin's IndexedDB: `indexedDB.open('OllamaDatabase')` (Dexie v10 ⇒ `db.version === 100`), stores `chatHistory`, `conversations`, `providerSettings`, `appState` | |
| React event dispatch: native `value` setter + `new Event('input',{bubbles:true})` enables Send; `.click()` on `[aria-label="Send message"]` sends the turn | |

Rules the script encodes, each learned from a failure:

1. **base64 the payload.** AppleScript string literals swallow `\/`, so a payload containing
   `/Tokens n\/a/` reaches the page as `/Tokens n/a/` and throws
   `Uncaught SyntaxError: Invalid regular expression flags` — which then appears on the
   *extension's* error page and reads like an app bug.
2. **Stash and poll.** `execute javascript` serializes only synchronous values; the payload assigns
   `window.__eval` (plus `localStorage.__eval` when the page might reload) and the caller polls.
3. **One payload per question that spans a turn.** The JSON view's transport log lives in page memory,
   so a turn sent in one tab is invisible to a tab opened afterwards.
4. **Never close tabs while iterating `tabs of w`** — collect `contents of t` first, then close, or
   AppleScript throws `Invalid index (-1719)`.

Prefer `chrome.developerPrivate.getExtensionInfo(id, cb)` over screenshotting `?errors=<id>`: it returns
`manifestErrors`, `runtimeErrors` (severity, source, message) and the live `views[]` — which is how an
`offscreen.html OFFSCREEN_DOCUMENT` was caught mid-parse during the run below.

Worked example with real numbers, including how the 11 errors on the page were classified (2 of them
caused by the harness itself):
[[Merlyn live verification — context accounting, 0.3.19.1501-context-accounting (2026-09-20)]].

## 2026-09-22 — release gate cross-reference

> **Waiver 2026-09-23 (user directive):** `docmunch connect.error` entries are acceptable and ignored by the card gate until the downstream docmunch fix lands. All other errors still block. Details: [[Merlyn Versioning Rule — every commit is a patch bump]] § "Gate waiver".

Before any commit that ships a build: **ALL errors must be cleared from the extension card** (`chrome://extensions` → Errors: zero `manifestErrors` / `runtimeErrors` after load + verification). Procedure and rationale live in the release protocol: [[Merlyn Versioning Rule — every commit is a patch bump]] § "Step 7 hardened". This note's swap/reload parts feed that gate; they do not replace it.

## Rule — verify user-facing flows against the user's real state, not a fresh profile (added 2026-09-24)

**Incident:** image attachments (PR #4, 0.3.21.21–23) passed three live rounds, then failed for the user on the first real paste. The live probes used genuine `paste` events, but every run started from a profile with no soft-delete tombstones under `/attachments/`. The runs' own cleanup wrote the first tombstones; from then on every attach crashed (`Cannot read properties of undefined (reading 'size')` in `totalUsedBytes`, because the Dexie `reading` hook leaves `undefined` entries in `toArray()`). Root cause and fix: commit `76b3353`, ledger entry `r2026-09-24-tombstone-attach` in [[Merlyn Automation Run Ledger (append-only)]].

**Binding rules for every live verification turn:**

1. **Drive the real input surface.** Paste = `ClipboardEvent('paste')` with a `DataTransfer` holding a `File` dispatched on `textarea[aria-label="Chat input"]`; drop = `DragEvent('drop')`. Never call the hook/handler directly and never pre-seed rows in Dexie for a flow the user reaches through the UI.
2. **Exercise both branches of every size/format switch.** For images that means one pass-through file (small png/jpeg) **and** one re-encode file (>1.5 MB or long edge >1568 px, e.g. a 1024×1024 noisy PNG ≈ 4 MB).
3. **Exercise the empty-text path when the feature allows it.** Image-only send: assert the send button is enabled with an empty textarea, click it, and wait for the assistant row.
4. **Run at least one turn with dirty state that a real user accumulates.** Before the first attach, ensure at least one tombstoned `/attachments/` row exists (remove a chip through the UI, or leave the previous run's tombstones in place). Record `tombstonesBefore` in the probe output. Generalise: any table with soft-delete hooks (`conversations`, `chatHistory`, `appState`, `vfsStore`, …) must be scanned with tombstones present.
5. **Assert on the chip, not on the send.** A red/`error` chip has `title` = the error message and class `border-chat-error-text`; the probe must fail the run when any chip ends in `error` — an error chip silently degrades to a text-only send, which is exactly how this shipped.
6. **Read the persisted row and the wire, not the reply text.** Pass criteria: user row `parts` contains `{type:'image', vfsPath, width, height, bytes}`, VFS row exists at that path, JSON view shows a `"type":"file"` part with `<base64 N bytes>` redaction, bubble shows `ul[aria-label="Attached images"] img`.
7. **Cleanup must not hide the bug.** Cleanup runs *after* all verification turns; never clean between turns of the same run. When cleanup tombstones rows, note that the next run starts with the dirty state rule 4 requires — that is desired.

Reference probe: scratchpad `verify26.js` shape (new chat → big paste → image-only send → small paste + text → read rows/VFS/wire → cleanup), reproduced in the ledger entry above.

## Rule — model for every live verification turn (added 2026-09-24, user directive)

**All live tests run on `deepseek-v4.1-flash:cloud` (Ollama provider, `https://ollama2.braisenly.com`).** Select it through the UI (`button[aria-label="Select model"]` → option text) or confirm `appState.lastUsedModel` is `{providerId:'ollama', modelId:'deepseek-v4.1-flash:cloud'}` before the first turn, and record the model id in the probe output and the ledger entry.

**Only fallback: `gemini-2.5-flash` (Gemini provider), and only when deepseek-v4.1-flash is not available** — i.e. it is missing from `GET /api/tags` on ollama2, or the endpoint itself is down (`curl -sS --max-time 6 https://ollama2.braisenly.com/api/tags` fails). Record the reason for the fallback in the ledger entry. No other model is permitted for verification turns: not `gpt-oss:*` (metered), not `nemotron-3-nano:30b-cloud`, not a local model (see [[non-negotiable-no-local-large-files-on-largo]]).

Model wait cap stays 30 s per turn; a slower reply is a defect to investigate, not a reason to switch model.

## Part 13 — macOS sidepanel cookbook (learned 2026-09-23/24, all verified on largo)

Everything below runs through `scripts/chrome-extension-eval.sh` (Part 9b). One payload per question; each call opens a fresh tab and closes it.

### 13.1 Payload skeleton (every payload, no exceptions)

```js
localStorage.removeItem('__eval'); delete window.__eval;          // line 1, always
(async () => {
  const out = {}; const sleep = (ms) => new Promise(r => setTimeout(r, ms)); const START = Date.now();
  const db = await new Promise((res, rej) => { const q = indexedDB.open('OllamaDatabase'); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const getAll = (store, range, index) => new Promise((res, rej) => { const tx = db.transaction(store, 'readonly'); const s = tx.objectStore(store); const src = index ? s.index(index) : s; const q = src.getAll(range); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const click = (el) => { for (const t of ['pointerdown','mousedown','pointerup','mouseup']) el.dispatchEvent(new MouseEvent(t, {bubbles:true})); el.click(); };
  try { /* … */ } catch (e) { out.error = String(e && e.stack || e); }
  out.START = START; window.__eval = JSON.stringify(out); localStorage.__eval = window.__eval;   // last lines, always
})();
```

- Line 1 exists because the script also reads `localStorage.__eval`; without it a payload that throws early returns the **previous** run's result and looks like a pass.
- Long payloads: write `localStorage.__eval_progress` at each step so a timeout still leaves evidence.
- Idle waits belong in `--settle-ms` on the script call (`--settle-ms 100000` for the 100 s card idle), not in shell `sleep` chains — the agent harness blocks chained sleeps.

### 13.2 Selectors that are stable (kit 0.3.1 / app 0.3.22)

| Surface | Selector / action |
|---|---|
| New chat | `button[aria-label="Open conversations"]` → button with text `New Chat`; new conversation = newest `conversations.updatedAt ≥ START` |
| Composer | `textarea[aria-label="Chat input"]`; set text with the native setter + `input` event: `Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(ta, t); ta.dispatchEvent(new Event('input',{bubbles:true}))` |
| Send | `button[aria-label="Send message"]`; enabled = `!disabled && aria-disabled !== 'true'` |
| Model | `button[aria-label="Select model"]` → option text; or read `appState.lastUsedModel` `{providerId, modelId}` |
| Paste an image | `new DataTransfer(); dt.items.add(file); ta.dispatchEvent(new ClipboardEvent('paste',{clipboardData: dt, bubbles:true, cancelable:true}))` — this IS the real path (`handlePaste → imageFilesFromDataTransfer → addFiles → ingestImage`) |
| Pending chips | `ul[aria-label="Pending attachments"] li` — `title` = file name (ready/pending) or the error message (error); error class `border-chat-error-text`; remove = `button[aria-label^="Remove"]` |
| Bubble thumbnails | `ul[aria-label="Attached images"] li img`; badge `button` labelled `Remove image from context` / `Restore image to context`, `aria-pressed` |
| Text / JSON view | `[role="radio"]` with text `Text` / `JSON`, `aria-checked`; bubbles render only in Text; the JSON wire log is per tab, so scrape it in the tab that sent the turn |
| Assistant reply | poll `chatHistory` (index `createdAt`, `IDBKeyRange.lowerBound(START)`) for `role==='assistant' && usage && !deletedAt` in the conversation; cap 30 s |
| Test images | draw on a `<canvas>` → `toBlob('image/png')` → `new File([blob], name, {type:'image/png'})`; solid colour for "what colour" turns, `createImageData` noise ≥ 1024² for the > 1.5 MB re-encode branch, `fillText` for a code screenshot |

### 13.3 Assert on state, not on prose

- Rows: `chatHistory` user row `parts` with `{type:'image', vfsPath, width, height, bytes}`; assistant row `usage.{inputTokens,outputTokens}`; `error` field on a failed row.
- VFS: `vfsStore` rows by `mtime ≥ START`; `deletedAt != null` = tombstone. Count `tombstonesBefore` before the first attach (Rule above).
- Wire: JSON view `document.body.innerText`, count `"type":"file"` and `<base64 N bytes>`; a raw base64 run ≥ 2000 chars in the wire or in a persisted tool result is a defect.
- Provider errors: when the row's error text is empty, reproduce against the endpoint directly (`curl https://ollama2.braisenly.com/api/chat …`) and read the provider's serialiser in `node_modules/<provider>/dist` — that is how the image-only `content: []` 400 was pinned in minutes (`f8cfb04`).

### 13.4 Verifying CSS animation and cascade

- Sample `getComputedStyle(el).transform` (`matrix(a,…)` → scale = `a`) and `opacity` every 16 ms from the first frame; record `animationName`, `animationDuration`, `el.getAnimations().map(a => a.playState)`. For an exit, poll until the element is gone and record `unmountedAfterMs`. Evidence shape: ledger `r2026-09-24-thumbnail-motion-2`.
- Reduced motion: `matchMedia('(prefers-reduced-motion: reduce)').matches` — record it; `motion-safe:` classes fire no animation there.
- "Class present but style not applied": walk every stylesheet **recursively** (`@layer` blocks nest `cssRules` and have no `selectorText`) and list rules whose selector `el.matches()` and set the property. An **unlayered** rule always wins over `@layer utilities` — that is how the white × on the white disc was found (`normalize.css`, fixed `85b1821`).

### 13.5 Card gate, as it really behaves (2026-09-24)

- A reload restarts the `docmunch` reconnect backoff from zero (~12 s, ~47 s, ~1 min, ~2 min …). The card is 0/0 only **inside** a step. Working sequence: clear → run the verification payload → cleanup payload → clear → read with `--settle-ms 8000`. A 100 s idle read will usually show 1–4 `docmunch connect.error` entries; record them as the waived class, then clear + short read for the gate. Any **other** class blocks.
- Payloads: `clear-errs.js` = `updateExtensionConfiguration({errorCollection:true})` + `deleteExtensionErrors` + `getExtensionsInfo`; `errs.js` = `getExtensionsInfo` with `runtimeErrors[].{message,source,contextUrl,severity}`. Both run on `--url chrome://extensions`.

### 13.6 Worktree builds and the swap

- Fresh worktree: `pnpm install` (≈ 55 s, offline fails → online), then `pnpm postinstall` (`wxt prepare`) or vitest dies on `.wxt/tsconfig.json`; `pnpm --filter @abmex/ui check` before any typecheck of tests importing the kit (dist is gitignored).
- Chrome loads from the **main checkout's** `.output/chrome-mv3`. Worktree build → `rsync -a --delete releases/<v>/chrome-mv3/ /Volumes/FLOUNDER/dev/wxt-prompt/.output/chrome-mv3/` → `scripts/chrome-extension-ctl.sh --action reload` → `--action status` shows the branch-labelled `versionName`.
- Removing a worktree with `node_modules` takes minutes; run it in the background and wait on the directory, never on a fixed sleep.

### 13.7 Cleanup per run

Hard-delete by conversation id + `START`: `chatHistory` rows of that conversation, the `conversations` row, `vfsStore` rows `mtime ≥ START` under `/attachments/` or `/screenshots/`. Leave the user's conversations and `appState` alone unless the run changed a key (then restore it). Report `{deleted, leftConv:false, leftVfs:0}`.

### 13.8 PR bot loop

- Copilot reviews on open and on every push; it cannot be re-requested through the API (422, not a collaborator). Codex reviews on `@codex review` (issue comment). Read: `gh api repos/<o>/<r>/pulls/<n>/comments` (threads, `in_reply_to_id == null` = roots) plus `gh pr view <n> --json reviews`.
- Reply per root thread: `gh api -X POST repos/<o>/<r>/pulls/<n>/comments/<id>/replies -f body=…`, quoting the fixing commit and build; then re-request Codex. A stale PR body is itself a finding — refresh it or close/reopen.
- Feature work is `feat/<name>` off `development` via PR; a promotion PR (`development` → `main`) resurfaces every historical finding, including committed secrets (`.codex/config.toml`, 2026-07-26). Report those with evidence; revoke/rewrite is the user's action.

- 2026-09-24: Part 13 added (macOS sidepanel cookbook: payload skeleton, stable selectors, state-not-prose assertions, animation/cascade probes, card-gate timing after reload, worktree build + swap, per-run cleanup, PR bot loop). Two rules added earlier the same day (real user state; deepseek-only model). Repo mirror: `docs/protocols/chrome-extension-reload-macos.md` § "Sidepanel cookbook". Evidence: ledger `r2026-09-24-*`.

### 13.9 Gotchas learned 2026-10-05 (largo, 0.3.25.8)

- **Popup windows (OAuth sign-in, app windows) report `mode: normal` but cannot hold a new tab.** `make new tab` returns a dangling ref and the next call fails with `-1728`, which aborted the whole `chrome-extension-ctl.sh` sweep. The script now wraps tab creation in `try` and reports `windowN SKIP: …`; `verify` ignores SKIP lines (wxt-prompt `fix/theme-editor-oklch-single-picker`).
- **Map the window to a profile by `chrome://version`**: open the tab inside a `tell w` block and read `#profile_path` from the active tab. Window ids are stable inside one script, unlike indices.
- **A HeroUI/react-aria modal popover makes everything outside it `inert`.** A synthetic `press()` on an outside button (Reset All) is then a silent no-op, and `elementFromPoint` returns `BODY`. Close the popover first, as a user would.
- **Escape must be dispatched inside the popover.** Dispatching it on `document.activeElement` (the body) does nothing; `focus()` an input inside the dialog and dispatch `keydown` `Escape` (keyCode 27) on it. Wait for `!btn.closest('[inert]')` before the outside press.
- **Screenshots without CDP:** `osascript … get bounds of window id <w>` then `screencapture -x -R x,y,w,h`. Run the payload with `--keep-tab` so the tab is still active, then close it with `if URL of active tab contains "sidepanel.html" then close active tab`.
- **Restore user state after a chat turn:** snapshot the whole `appState` store into `localStorage` before the turn. Afterwards, restore every changed key (here `lastUsedModel`), hard-delete the new conversation's `chatHistory` + `conversations` rows, and delete test theme rows by id against the baseline id list.

### 13.10 Window addressing and build-archive gotchas (2026-10-05, largo)

- **Address windows by id, never by index.** AppleScript `index of window id X` returned 4 with only two windows open, and `window 4` then failed (`-1719 Invalid index`). An OAuth popup also took index 1 after a reload. `scripts/chrome-extension-eval.sh --window-id <id>` now addresses the window directly. Get the id once per session from `chrome://version` (Profile Path) and re-check it after the user reopens a window (ids change).
- **`pnpm check` re-archives into `releases/<current slot>/`.** Running it after a code change but before bumping the slot overwrites the previous build's archive. Before comparing against an old build, verify its archive (`RELEASE.json` sha, a content grep), or rebuild it from its commit.
- **`git stash pop` does not restore the index.** Re-stage before committing, and check `git status` after any stash round-trip.


## Project adaptations (bridge)

- 2026-10-05: ADAPTED_BY :: [[projects/mdeditor/protocols/mdeditor-web-app-browser-automation-protocol]]. It carries this protocol's web-app-applicable parts into mdeditor: 0b, gates 1–8, the real-state rule, 13.1, 13.3, 13.4, 13.9 and failure rows 12–15. Extension-only parts are marked N/A there.


## 2026-10-07 — two adagio gotchas when the user is active at the keyboard (run `r2026-10-07-tombstone-docmunch`)
- **Foreground contention.** With the user working in Windows Terminal, `act` intermittently fails with `could not bring window <h> to the foreground` — and once, mid-`-Text`, the terminal took focus and ~148 typed characters went to it instead of the composer. Rules: (1) put prompts on the clipboard (`Set-Clipboard`, restore the user's clipboard afterwards) and send ONE `-Keys '^v'`, never long `-Text`; (2) retry `act` in a loop on that exact error (1–2 s sleep); (3) if typing was cut short, tell the user immediately which window may have received input.
- **Two-step confirms die on blur.** UI confirms that cancel on `blur` (e.g. the drawer's Delete → "Delete? Delete Cancel") get disarmed when focus leaves Chrome between two `act` calls. Click the menu item AND confirm in the SAME call: `-Action act -X <menu item> -Y <…> -Keys '{ENTER}'` (the confirm button auto-focuses).
- Also: `chrome-extension-ctl.ps1` on `development`/feature lanes still lacks the PR #5 folder-picker fix; run `git show origin/fix/adagio-picker-automation:scripts/chrome-extension-ctl.ps1` into the scratchpad and use that copy.


## Part 14 — Windows sidepanel cookbook (adagio, verified live 2026-10-07)

All steps verified on build `0.3.25.18-tombstone-crash-docmunch-host` (Phosphor UI), Chrome 155, window **1294 × 1392**, sidepanel opened as a tab (T5). Coordinates are window-relative; on a different window size re-measure from a `shot` first. Narrative and wrong turns: [[projects/merlyn/retros/retrospective-delete-chat-crash-docmunch-native-host-adagio-2026-10-07]].

### 14.0 Session start in 4 commands (copy-paste)

```powershell
$s = '<scratchpad>'                                   # every PNG/script goes here
# 1. ctl script WITH the PR #5 folder-picker fix (lanes without it leave a stuck picker)
git show origin/fix/adagio-picker-automation:scripts/chrome-extension-ctl.ps1 | Set-Content "$s\ctl.ps1" -Encoding utf8
# 2. which build runs where — Chrome's own records, never the avatar
$ud="$env:LOCALAPPDATA\Google\Chrome\User Data"; $ls=Get-Content "$ud\Local State" -Raw | ConvertFrom-Json
$ls.profile.info_cache.PSObject.Properties | % { "$($_.Name) = $($_.Value.user_name)" }
foreach($p in 'Default','Profile 2'){ $e=(Get-Content "$ud\$p\Secure Preferences" -Raw|ConvertFrom-Json).extensions.settings.fmepcdoebdjemcpkbppjaekjnjfmbokm; "$p -> $($e.path)" }
# 3. map windows to profiles
pwsh -NoProfile -File "$s\ctl.ps1" -Action windows
pwsh -NoProfile -File "$s\ctl.ps1" -Action profile -Hwnd <h>
# 4. the sha of what is running
Get-Content '<loaded path>\RELEASE.json'
```

Then inspect the code **at that sha** (`git show <sha>:<file>`), not at HEAD of whatever is checked out.

### 14.1 Robust `act` wrapper (the user may be typing in another window)

`act` refuses with `could not bring window <h> to the foreground (foreground is <h2>)` whenever another app holds focus — on 2026-10-07 the user's Windows Terminal. Wrap every call:

```powershell
function C([string[]]$a){ foreach($i in 1..10){ $r = pwsh -NoProfile -File "$s\ctl.ps1" -Hwnd <HWND> @a 2>&1 | Out-String
  if($r -notmatch 'could not bring'){ return "ok($i) $($a -join ' ')" }; Start-Sleep 1 }; "FAILED $a" }
function Shot($n){ pwsh -NoProfile -File "$s\ctl.ps1" -Action shot -Hwnd <HWND> -Out "$s\$n.png" | Out-Null }
```

Identify the thief: `GetForegroundWindow` + `GetWindowThreadProcessId` (P/Invoke) → process name. If it is the user's terminal, you are sharing the keyboard with them — **see 14.4**.

### 14.2 Map — Merlyn sidepanel tab (Phosphor UI, 1294 × 1392)

| Target | X,Y | Notes |
|---|---|---|
| Hamburger (conversations drawer) | 36,145 | opens drawer; clicking a row closes it again |
| Drawer · **New Chat** | 125,149 | creates + selects an empty chat |
| Drawer · close × | 256,149 | |
| Drawer · row *n* | 150, 271 + 52·(n-1) | clicking selects + closes the drawer |
| Drawer · row ⋮ (options) | 253, 271 + 52·(n-1) | invisible until hover; clicking it works anyway |
| Options menu · Rename | 297,319 (row 1) | |
| Options menu · Delete | 297,357 (row 1) | arms a two-step confirm `Delete? Delete Cancel`; confirm auto-focused |
| Settings gear | 1258,145 | settings slide-over on the right |
| Settings · tabs | General 1000,190 · Utility 1061 · Tools 1115 · **MCP 1166** · Ollama 1222 (y 190) | |
| Settings close × | 1256,147 | |
| Model picker | 233,188 | |
| Text / JSON toggle | 1177,240 / 1240,240 | JSON = harness request/response log (per-turn usage, tool steps) |
| Composer | 640,1270 | |
| Send / Stop | 1251,1317 | |
| Footer `version_name` | bottom-left ~ 220,1370 | |

### 14.3 Map — `chrome://extensions/?errors=<id>` (same window)

| Target | X,Y |
|---|---|
| Clear all | ~1055,263 (moves a few px with the reload icon; re-read from a shot) |
| First error row (expand) | 640,338 |
| Back arrow | 292,263 |
| Card · Errors button (list view) | 564,508 |

The card's search box remembers its last query (e.g. `Merlyn`); harmless.

### 14.4 Frictionless procedures

**Type a prompt** — never long `-Text` when the user is active (on 2026-10-07 ~148 chars went into the user's terminal). Use the clipboard, one keystroke, restore it:
```powershell
$prev = Get-Clipboard -Raw -ErrorAction SilentlyContinue
Set-Clipboard -Value '<prompt>'
C @('-Action','act','-X','640','-Y','1270','-Keys','^v','-DelayMs','800')   # composer must be EMPTY
if ($null -ne $prev) { Set-Clipboard -Value $prev }
Shot 'typed'   # read it BEFORE sending
C @('-Action','act','-Keys','{ENTER}')
```
Do not use `^a{DEL}` to clear the composer — on 2026-10-07 it behaved like Home+Del and left residue. Start from a New Chat instead.

**Start a scratch chat (never test in the user's open conversation):** `C 36,145` → `C 125,149` → paste → send.

**Delete a chat through the UI (the real user flow):**
```powershell
C @('-Action','act','-X','36','-Y','145','-DelayMs','1200')            # drawer
C @('-Action','act','-X','253','-Y','271','-DelayMs','900')            # row 1 ⋮
C @('-Action','act','-X','297','-Y','357','-Keys','{ENTER}','-DelayMs','1500')   # Delete + confirm, SAME call
C @('-Action','act','-X','36','-Y','145','-DelayMs','1200'); Shot 'after-delete' # row gone?
```
The confirm cancels on `blur` and on any outside pointerdown; a separate `act` for the confirm loses it whenever focus bounces through another window.

**MCP health in 5 seconds:** gear → MCP tab → screenshot "SERVER STATUS". Every server must be `READY` with a non-zero tool count (2026-10-07 baseline: kb 21, context7 2, codemunch 90, docmunch 63). If it says "No servers connected yet", the workspace was still loading — close, wait, reopen.

**Prove a tool turn is real (oracle):** ask the model to call one deterministic tool and report a count, then call the same tool yourself from the agent side (e.g. docmunch `doc_list_repos` → `count: 12` + names) and compare. A matching count *and* names = the tool round-tripped through the extension.

**Card gate:** open `?errors=` → `Shot` (record what pre-exists) → Clear all → `Shot` (empty) → do the verification → idle ≥ 60 s → reopen `?errors=` → `Shot`. Old entries survive a build swap (same id), so always clear first.

**Swap / reload:** `-Action load -Path <releases/...>` for both a swap and a same-path reload (in place). Ignore `load did NOT take: card reads ''` — confirm with `-Action status`. `-Action reload` fails with `no card Reload button` when the tab it reuses sits on `?errors=`.

### 14.5 What did NOT work here (do not retry)

- UI Automation text dump of the errors page: collapsed rows are not exposed as text; only the expanded entry + code viewer come back. Screenshots are the Windows read channel. (macOS has the JS route, Part 9b/13.)
- `{END}` to scroll the errors list after clicking into it: the click expanded an entry instead.

## Part 11c — Troubleshooting additions (2026-10-07)

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 16 | Card floods with `[mcp] docmunch connect.error Specified native messaging host not found.` | the `com.merlyn.shell` manifest `path` points at a file that no longer exists — on adagio it pointed into the main checkout, and a branch without `companion/native-host/` was checked out | `reg query HKCU\Software\Google\Chrome\NativeMessagingHosts\com.merlyn.shell /ve` → open the JSON → `Test-Path` its `path`. Reinstall with `companion/native-host/install.ps1` from a lane that has it (≥ PR #18 installs to `%LOCALAPPDATA%\Merlyn\native-host`, never the checkout). Then host smoke (below). |
| 17 | Two interleaved retry series for one server | init + first config poll raced and orphaned a server (fixed in PR #18) | builds before `0.3.25.18-tombstone-crash-docmunch-host` have it; reload ≠ fix |
| 18 | Settings › MCP `READY · 0 tools` for a remote server (kb) | first connect timed out, retry succeeded, tools never registered (fixed in PR #18). Other causes: m2026-09-16 table in the debug ledger | reload the extension as a stopgap; real fix is the build |
| 19 | `act` → `could not bring window … to the foreground` | another app (often the user's terminal) holds focus | retry wrapper 14.1; never assume keystrokes landed — screenshot |
| 20 | Typed prompt truncated in the composer | focus moved mid-`-Text`; the rest went to another window | clipboard + `^v`; **tell the user** which window may have received input |
| 21 | Two-step delete "did nothing" | confirm cancelled on blur between two `act` calls | menu click + `{ENTER}` in one `act` (14.4) |
| 22 | `TypeError: Cannot read properties of undefined (reading '<field>')` after deleting/removing anything | soft-delete tombstone came back as an `undefined` entry of `toArray()` | wrap the reader in `liveRows()` (`src/shared/softDelete.ts`); test with a tombstone present |

**Native-host smoke (no Chrome needed)** — resolves the manifest through HKCU exactly like Chrome and runs one docmunch round trip. Saved verbatim in the session retro; minimal form:
```js
// node host-smoke.mjs — expect: mcp.started, initialize -> jdocmunch-mcp, tools/list -> N tools
import { spawn, execSync } from 'node:child_process'; import { readFileSync } from 'node:fs';
const m = JSON.parse(readFileSync(execSync('reg query "HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.merlyn.shell" /ve').toString().match(/REG_SZ\s+(.+)/)[1].trim(), 'utf8'));
const p = spawn('cmd.exe', ['/d','/c', m.path, 'chrome-extension://fmepcdoebdjemcpkbppjaekjnjfmbokm/'], { stdio: ['pipe','pipe','inherit'] });
const send = (o) => { const b = Buffer.from(JSON.stringify(o)), h = Buffer.alloc(4); h.writeUInt32LE(b.length); p.stdin.write(Buffer.concat([h,b])); };
// read 4-byte LE length frames from p.stdout; on mcp.started send mcp.send{payload: initialize}, then notifications/initialized + tools/list; then mcp.stop
send({ type: 'mcp.start', sessionId: 's1', command: ['jdocmunch-mcp','serve'] });
```
Baseline 2026-10-07: `mcp.started` 205 ms, `jdocmunch-mcp 1.28.1` initialize 1.8 s, 63 tools.

## Evolution log (append)
- 2026-10-07 — Part 14 (Windows sidepanel cookbook: session start, `act` wrapper, coordinate maps for sidepanel + errors page, paste/delete/MCP-health/oracle/card-gate procedures, non-working routes) and Part 11c (rows 16–22 + native-host smoke) added after run `r2026-10-07-tombstone-docmunch`. Trigger: user directive to pass every reusable path and snag to future teammates.


> **Reconciliation note (2026-10-07, Part 14 vs repo `docs/protocols/chrome-extension-reload.md` modes 12–13):** `-Text` (one escaped char at a time) remains right on an idle desktop; the clipboard + single `^v` rule applies when the user is active, because a long `-Text` can be split by a focus change. The 14.1 retry wrapper is for *brief* contention only — if `act` keeps refusing, stop and wait (mode 12, "do not fight for focus"). Pass `-ExpectTitle 'Merlyn'` on `act`/`shot` where the script supports it. The repo doc now carries the same content as modes 15–21.


### Part 11c — rows 23–24 (2026-10-07, later the same session)

| # | Symptom | Cause | Fix |
|---|---|---|---|
| 23 | Settings › MCP says "No servers connected yet" right after a load/reload | `McpManager.applyConfig` connects servers one after another and publishes the status snapshot only after the last one; a slow first attempt (kb: up to 30 s) delays the whole snapshot | wait ≥ 60 s after a SW start before reading MCP status; verified 2026-10-07: empty at ~30 s, all four READY with tools at ~3 min |
| 24 | The user's conversation shows **"Session interrupted"** right after you loaded/reloaded a build | `-Action load` / reload restarts the service worker and kills any in-flight turn — the user was using Merlyn while the agent swapped `0.3.25.18` → `.19` at 10:21:28Z | before any load/reload, screenshot the sidepanel tab (and ask if the user is active); never swap during a running turn; if it happens, tell the user which turn was cut off |

## User directive 2026-10-09 (largo) — live exercise runs in the user's existing Chrome profile

- [directive] (user, verbatim) "you need to use the existing me@lukezautke.com profile!! add this to kb and permanent memory".
- [rule] On largo, every live exercise, screenshot and footer/card verification of Merlyn runs in the user's **existing Google Chrome profile `Default` (me@lukezautke.com)** where the extension is already installed with its IndexedDB. Never launch a fresh `--user-data-dir` (`.chrome-data/evidence`), Chrome for Testing, or any other throwaway profile for the live view: it shows an empty, gateway-less Merlyn and proves nothing about the real install.
- [context] Trigger: an agent launched Chrome for Testing with `--load-extension` after branded Chrome 154 ignored the flag (`ERR_BLOCKED_BY_CLIENT` on the extension URL). The correct route is this protocol's macOS section: `scripts/chrome-extension-ctl.sh --action status|reload|verify` against the running Chrome (AppleScript + `chrome.developerPrivate`), loading the build from `releases/<version>/chrome-mv3`.
- Mirrored in the agent's permanent memory (`feedback_live_exercise_real_chrome_profile`).


## Addendum 2026-10-09 — macOS: Load-unpacked (re-point to a different build dir) WITHOUT a human, plus eval-script gotchas

Source run: [[projects/merlyn/merlyn-automation-run-ledger]] entry `r2026-10-09-open-sidepanel-in-tab` (largo, Claude Code, build `0.3.29.25-open-sidepanel-in-tab`).

### T11 correction: the native picker IS drivable
Part 9 said `developerPrivate.loadUnpacked()` "opens a native picker requiring UI input — not covered". It is covered now. Verified 2026-10-09 on largo, Chrome `Default` profile (me@lukezautke.com), swapping `.output/chrome-mv3` (0.3.28.26) → `.worktrees/open-in-tab/releases/0.3.29.25-open-sidepanel-in-tab/chrome-mv3` in place, same id, conversations intact:

1. Payload run through `scripts/chrome-extension-eval.sh --url chrome://extensions/`:
   `deleteExtensionErrors` (RUNTIME + MANIFEST) first, then `chrome.developerPrivate.loadUnpacked({failQuietly:true, populateError:true}, cb)`. No user gesture needed for the call itself.
2. In a parallel shell (`sleep 4` first, so the NSOpenPanel exists): System Events on process "Google Chrome" → `keystroke "g" using {command down, shift down}` → `delay 0.8` → `keystroke "<absolute build dir>"` → `delay 0.5` → `keystroke return` → `delay 1.2` → `keystroke return`.
3. Prove it with `scripts/chrome-extension-ctl.sh --action status` (`versionName`) **and** `developerPrivate.getExtensionsInfo` → `path` (the only field that shows WHICH directory is loaded).

Requirements: Accessibility permission for the invoking terminal (System Events keystrokes) on top of the Automation + "Allow JavaScript from Apple Events" prerequisites. The picker needs Chrome frontmost — it was, because `make new tab` had just activated it.

### Eval-script gotchas found the same run
- **Stale `localStorage.__eval` masquerades as a result.** `chrome-extension-eval.sh` polls `window.__eval` OR `localStorage.__eval`; the latter survives across sessions, so a payload that never sets `__eval` returns the PREVIOUS run's JSON (we got a `0.3.25.17` probe result weeks old). Every payload must start with `localStorage.removeItem('__eval')`.
- **An async payload whose result is set late loses the race to a stale value** — same fix.
- **Testing "navigate the active tab" from a sidepanel-as-tab:** open the sidepanel tab with `--keep-tab`, have the payload `setTimeout(click, 6000)`, and in a parallel shell create + activate a throwaway tab (`https://example.com/`) at ~4 s. `tabs.update` without `tabId` then hits the throwaway tab, not the probe tab, which mirrors the real side-panel case (the panel is not a tab). Proof = `URL of every tab of window 1` afterwards; the example.com entry is gone and a second `sidepanel.html` entry exists.
- **`screencapture` is not evidence when Chrome is on another Space/display** — it captured iTerm. Window-id capture (`-l`) returned "could not create image from window" (screen-recording permission). DOM text (aria-label, footer version) read back through the eval script is the reliable evidence on largo.

### Repo/worktree gotchas that cost time
- `pnpm <script>` inside a worktree whose `node_modules` is a symlink to the main checkout aborts with `ERR_PNPM_ABORTED_REMOVE_MODULES_DIR_NO_TTY` (it wants to reinstall and would REMOVE the dir). Run `node_modules/.bin/{tsc,wxt,tsx}` directly; `tsx scripts/release-stamp.ts --action archive --browser chrome` does the release copy.
- largo home disk hit 0 B free mid-run (Bash tool itself failed with ENOSPC writing its output file). `~/.cache/uv` was 15 GB — `uv cache clean`. Always `df -h $HOME` before a build; `/Volumes/FLOUNDER` has its own budget and is where `.output` / `releases/` go.
- After re-pointing, the profile loads from the worktree's `releases/` dir: removing that worktree breaks the installed extension until it is re-pointed again.

## 2026-10-09 (largo) — macOS: switching the loaded directory WITHOUT the user (GUI-scripted Load unpacked) — VERIFIED

The macOS route previously stopped at "reload"; changing the install path (e.g. `.worktrees/<x>/releases/<v>/chrome-mv3` → `releases/<v>/chrome-mv3`) needed a human in the file picker. Verified working 2026-10-09 on Chrome 154, user profile `Default`:

1. In a `chrome://extensions/` tab (AppleScript `execute … javascript`): `chrome.developerPrivate.updateProfileConfiguration({inDeveloperMode:true}, () => chrome.developerPrivate.loadUnpacked({failQuietly:true, populateError:true}, r => { window.__l = JSON.stringify(r ?? {ok:true}) }))` — opens the native NSOpenPanel.
2. System Events → process "Google Chrome": `keystroke "g" using {command down, shift down}` (Go to Folder), `keystroke "<absolute dir>"`, `return`, wait ~1.2 s, `return` (Select). Needs Accessibility permission for the invoking terminal; Chrome must be frontmost (`activate`).
3. Poll `window.__l` → `{"ok":true}`; then `getExtensionsInfo().path` shows the new directory and `scripts/chrome-extension-ctl.sh --action verify` passes. Because the manifest `key` is pinned, the id and IndexedDB survive (it is a replace, not a remove).

Script used: `/tmp/ext-load.applescript` pattern (open tab → JS → GUI keystrokes → read `__l` → close tab). Also verified this session: `chrome.developerPrivate.deleteExtensionErrors({extensionId})` clears the card before an exercise, and grouping `runtimeErrors` by stripped message (drop `%c`/`color:`/timestamps) gives a readable gate readout. Branded Chrome 154 ignores `--load-extension` (`ERR_BLOCKED_BY_CLIENT`), so the user-profile route is the only one on largo.

## Companion protocol — the server half (added 2026-10-12)

The steps above drive the extension in Chrome. The gateway and both of its stores underneath (local SQLite, adagio Postgres) are tested from an agent through a separate note: [[protocols/sso-t-protocol-cross-machine-gateway-and-database-testing-from-an-agent-largo-adagio]]. It covers:

- the ssh ControlMaster forward from largo to adagio's Docker Postgres;
- side-by-side SQLite and Postgres suites;
- regression proofs against the commit before the fix;
- genuine store outages for tests;
- schema parity;
- mandatory cleanup of test databases on adagio.

A release that touches `gateway/**` runs both protocols: this note for the live extension, the companion note for the server.

- companion_to [[protocols/sso-t-protocol-cross-machine-gateway-and-database-testing-from-an-agent-largo-adagio]]
