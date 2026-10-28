# Protocol — reload/load a Chrome extension from an agent

> **SSoT:** the full, step-by-step protocol — covering window discovery,
> load/reload/status, opening and driving the sidepanel, screenshots, the error
> page, the IndexedDB proof and macOS — lives in kb:
> `protocols/sso-t-protocol-chrome-extension-browser-automation-from-an-agent`
> (file `protocols/chrome-extension-browser-automation-ssot.md`), titled
> *SSoT Protocol — Chrome extension browser automation from an agent*.
> This file is the repo-local companion: the script's own reference and the
> failure-mode registry.

Driving `chrome://extensions` on a **running** Chrome that was not started with
a debug port. Verified working on Windows 11 + Chrome, 2026-07-27.

> **macOS?** Use `docs/protocols/chrome-extension-reload-macos.md` +
> `scripts/chrome-extension-ctl.sh` — AppleScript's `execute javascript` on the
> extensions WebUI replaces the entire UI-automation dance (verified 2026-07-28).

Script: `scripts/chrome-extension-ctl.ps1`

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action windows             # HWND + avatar of every Chrome window
pwsh scripts/chrome-extension-ctl.ps1 -Action profile -Hwnd <h>   # the window's REAL profile path
pwsh scripts/chrome-extension-ctl.ps1 -Action status  -Hwnd <h>
pwsh scripts/chrome-extension-ctl.ps1 -Action reload  -Hwnd <h>
pwsh scripts/chrome-extension-ctl.ps1 -Action load    -Hwnd <h> -Path <releases>\<version>\chrome-mv3
```

**The avatar name does not identify the profile.** Two windows can show the same
avatar and be the same profile, and a paused account renames the avatar
entirely. `-Action profile` reads `Profile Path` from `chrome://version`, which
is the only proof. Verified 2026-09-20: two windows both showing "Luke" both
resolved to `…\User Data\Default` — one store, not two. Claims about
*independent per-profile IndexedDB* require two **different** paths here.

Exercising the loaded build — the sidepanel opened as an ordinary tab is a full
extension context (`chrome.runtime`, the service worker, the same IndexedDB
origin), which is why this works with no CDP:

```powershell
pwsh scripts/chrome-extension-ctl.ps1 -Action open -Hwnd <h> `
  -Url chrome-extension://<id>/sidepanel.html
pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd <h> -Out sp.png
pwsh scripts/chrome-extension-ctl.ps1 -Action act  -Hwnd <h> -X <w/2> -Y <h-100> `
  -ExpectTitle 'Merlyn - Google Chrome' -Text 'hello'
pwsh scripts/chrome-extension-ctl.ps1 -Action act  -Hwnd <h> -ExpectTitle 'Merlyn - Google Chrome' -Keys '{ENTER}'
```

**Evidence gates.** A captured request carrying tool *definitions* followed by a
plain-text answer does **not** prove a tool round-trip — the JSON view must show
a tool-call part and its matching tool-result part. Visible conversation
survival after a swap proves the conversation store survived, not every store.
State what was captured, not what it implies.

`windows`, `open`, `shot` and `act` never navigate anything; `status`, `load`
and `reload` open a new tab on `chrome://extensions/`.

## Why the obvious routes fail

Establish this first, or you will burn a lot of time. Each was tried and failed:

| Route | Result |
| --- | --- |
| `mcp__claude-in-chrome__navigate` to `chrome://extensions` | Refused: "Can't interact with browser-internal or unparseable URLs" |
| Same, to `chrome-extension://<id>/...` | Refused, same error |
| `mcp__claude-in-chrome__computer` | Schema **requires `tabId`** — scoped to a tab viewport. Cannot reach browser chrome, toolbar, or OS. |
| `mcp__chrome-devtools__*` | Connects to its own browser instance (`about:blank`), not the user's running Chrome |
| CDP on `localhost:9222/9223/9229` | Nothing listening — Chrome was launched with no flags |
| `chrome.exe chrome://extensions/?id=<id>` | Chrome **silently ignores** `chrome://` URLs from the command line |
| `chrome.runtime.reload()` | Requires executing inside an extension context, which requires CDP, which requires the debug port |

What is left, and what works: **the OS accessibility layer.** Windows UI
Automation can see and drive every Chrome control, including browser chrome.

## Happy path

```mermaid
flowchart TD
    A[Find Chrome window for the RIGHT profile] --> B[Ctrl+T, set omnibox via UIA ValuePattern]
    B --> C[chrome://extensions]
    C --> D{Extension loaded?}
    D -->|yes| E[Filter list to the name]
    E --> F[Click card Reload<br/>synthesized mouse click]
    D -->|no| G[Click Load unpacked]
    G --> H[Folder picker #32770]
    H --> I[Type full path into field aid=1152]
    I --> J[Click Select Folder aid=1, y&gt;1200<br/>DO NOT press Enter]
    F --> K[Verify: filter list, read version text]
    J --> K
```

## Failure modes — every one of these was hit

1. **Wrong profile.** Chrome had two profiles open. Navigating the wrong one
   showed an *empty* extensions page, which reads like "the extension is gone"
   rather than "wrong profile". **Superseded 2026-09-23 by failure mode 16:**
   choose the window by profile PATH (`-Action profile`), not by avatar name —
   see also failure mode 9, the avatar does not always carry that name.
   **Corrected 2026-09-19:** `Default` = avatar "Luke" (`lukezautke@gmail.com`)
   and **does** carry Merlyn; `Profile 2` = `lukezautke.com`
   (`me@lukezautke.com`), avatar reading "Verify it's you" while the account is
   paused. Both profiles hold the same extension id with **separate IndexedDB
   stores** — loading or removing in one does nothing to the other.

2. **`chrome://` URLs are ignored from the command line.** `Start-Process chrome
   "chrome://extensions/"` opens nothing. Drive the omnibox instead: find the
   `Edit` named "Address and search bar", `ValuePattern.SetValue(url)`, SendKeys
   `{ENTER}`.

3. **UIA `InvokePattern` does nothing on Chrome WebUI buttons.** They are custom
   elements; Invoke returns success and nothing happens. Use synthesized mouse
   input (`SetCursorPos` + `mouse_event`) at the element's centre.

4. **The folder picker is not a child of the UIA root.** `FindAll(Children)` on
   RootElement does not list it. Use `GetForegroundWindow()` and check for
   `ClassName == "#32770"`.

5. **Pressing Enter in the folder field selects the WRONG directory.** Enter
   *navigates into* the typed folder, leaving its first child selected — so
   "Select Folder" returned `chrome-mv3\chunks` and Chrome reported
   *"Manifest file is missing or unreadable"*. Type the path, then **click
   Select Folder**. Never press Enter.

6. **`Select Folder` matched by AutomationId `1` returns the wrong element.**
   There are several `aid=1` nodes; the first match sat at y=176 (top of the
   dialog). Match by **Name** `Select Folder` *and* require `y > 1200`.

7. **Version text is ambiguous until the list is filtered.** The page lists every
   installed extension, so a naive "find text matching a version pattern" scan
   reported a neighbouring extension's version (`26.202.2.46`, Tag Assistant).
   Set the "Search extensions" box first, then read.

8. **A failed load leaves the page in an error-only state** where `Load unpacked`
   is no longer in the a11y tree. Press F5 before retrying.

9. **The avatar button is not always named after the profile.** A signed-out or
   paused account renames it to *"Verify it's you"*, so the profile-name match
   finds nothing and the script throws `no Chrome window found for profile ...`
   — which reads as "Chrome isn't running". The script now lists every Chrome
   window with its HWND on that failure; re-run with `-Hwnd <handle>`
   (2026-09-19).

10. **An already-open Extensions tab may be on a subview.**
    `chrome://extensions/?errors=<id>` renders no cards, so a status read
    reported *"Merlyn NOT loaded"* while the extension was loaded and running.
    The script now re-navigates a reused tab to `chrome://extensions/` before
    reading (2026-09-19).

11. **`-Action load` can silently no-op.** On 2026-09-19 a load of
    `releases/0.3.9.4-development/chrome-mv3` reported success while the card
    still read `0.3.9.3-development`, with no error banner and no stuck dialog;
    `Secure Preferences` still pointed at the old directory. An identical retry
    worked. Suspected cause: the folder picker's `Select Folder` button (matched
    by name with `y > 1200`) not being where the filter expects when the dialog
    opens at a different position. **Always verify the load by re-reading the
    card version, never by the script's own success line.**

    **Do not use `Secure Preferences` as the fast check** — it is flushed
    lazily. Right after a successful `0.3.9.4` → `0.3.9.5` load the card already
    read `0.3.9.5` while the prefs file still said `0.3.9.4`; it caught up a few
    seconds later. Prefs lag looks exactly like a failed load. The card text and
    the sidepanel footer are the immediate truth.

12. **Input goes to whatever has the FOREGROUND, not to the window you passed.**
    `SetForegroundWindow` is refused when the caller is not itself the
    foreground application: it returns `false`, the script carried on, and every
    click and keystroke went to the window that actually had focus. Observed
    twice on 2026-09-20 — once a screenshot captured a video the user was
    watching instead of `chrome://version`, and once a whole prompt was typed
    into the user's *other terminal session*. The target window's own title
    still matched throughout, so checking that is not enough.
    **Fixed in the script:** `Focus-Target` attaches to the foreground thread's
    input queue (the documented way to lift the restriction), retries three
    times, then **verifies `GetForegroundWindow()` equals the target** and
    aborts with `nothing was sent` if it does not. `-ExpectTitle <regex>`
    additionally guards the active tab on `act` and `shot`. Pass it on every
    `act`. If the abort fires, the desktop is genuinely busy — wait, do not
    fight for focus.

13. **SendKeys treats `+ ^ % ~ ( ) { } [ ]` as modifiers.** Sending a whole
    prompt through `-Keys` mangles its punctuation and can fire browser
    shortcuts. `-Text` types one escaped character at a time — use it for prose
    and reserve `-Keys` for control sequences (`{ENTER}`, `^a{DEL}`, `{F5}`).

14. **Electron apps share Chrome's window class** (`Chrome_WidgetWin_1`), so a
    naive window scan lists VS Code, Obsidian and Docker Desktop as Chrome.
    `-Action windows` filters on the "Chrome" menu button and the
    `Google Chrome` title suffix. A minimized window also reports an *infinite*
    bounding rectangle, which throws if cast to `int` — it is printed as
    `[minimized]`.

15. **The user is typing in another window (2026-10-07).** `act` refused with
    `could not bring window … to the foreground (foreground is <h>)` — the
    user's Windows Terminal — and once focus moved *during* a long `-Text`, so
    ~148 characters went into the terminal. Mode 13 still holds on an idle
    desktop; when the user is active, put the prompt on the clipboard
    (`Set-Clipboard`, restore theirs afterwards) and send one `-Keys '^v'` into
    an empty composer, screenshot, then `{ENTER}`. Retry a refused `act` a few
    times with a 1–2 s pause; if it keeps refusing, stop (mode 12). If typing
    was cut short, tell the user which window may have received input.

16. **Two-step confirms die on blur.** The drawer's Delete →
    `Delete? Delete Cancel` confirm cancels on blur and on any outside
    pointerdown, so a separate `act` for the confirm is lost whenever focus
    bounces through another window. Click the menu item and send `{ENTER}` in
    the same call: `-Action act -X 297 -Y 357 -Keys '{ENTER}'` (the confirm
    button auto-focuses).

17. **`^a{DEL}` in the composer left residue** (behaved like Home+Del). Start
    from a New Chat, paste into the empty composer, and read a screenshot
    before sending.

18. **`-Action load` printed `load did NOT take: card reads ''`** for a load
    that did take (its post-check raced the card). Confirm with
    `-Action status`. **`-Action reload` → `no card Reload button`** when the
    tab it reuses is on `?errors=`; `-Action load` on the same `releases/`
    path reloads in place instead.

19. **Old error-card entries survive a build swap** (same extension id). Clear
    the card before verifying, or pre-existing errors read as regressions.

20. **The errors page is not readable as text through UIA** — collapsed rows
    are not exposed; only the expanded entry and its code viewer are. Read it
    by screenshot on Windows.

21. **`chrome-extension-ctl.ps1` on lanes without PR #5** cannot drive the
    folder picker. Run PR #5's copy from the scratchpad:
    `git show origin/fix/adagio-picker-automation:scripts/chrome-extension-ctl.ps1`.

Windows coordinate maps for the sidepanel (drawer, New Chat, row ⋮ menu,
Settings › MCP, Text/JSON toggle, composer) and the errors page, plus
copy-paste procedures for "delete a chat", "MCP health", "prove a tool turn
with an oracle" and "card gate", live in the kb SSoT protocol Part 14
(`protocols/sso-t-protocol-chrome-extension-browser-automation-from-an-agent`).
Native-host triage (registry → manifest → `Test-Path` → host smoke) is Part
11c rows 16–22.
15. **The folder picker can be blind to UI Automation.** On 2026-09-23 (adagio)
    the filename field (AutomationId `1152`) was exposed as a bare `Pane` with
    no ValuePattern: `SetFocus` threw "Target element cannot receive focus" and
    the run aborted with the picker still OPEN, after which every omnibox
    action failed with "The operation was canceled by the user (0x800704C7)".
    The picker also sat under the Chrome window in the UIA tree, so the
    root-only stuck-dialog check missed it. `-Action load` now falls back to
    Win32 `WM_SETTEXT`/`WM_GETTEXT` on the field's native handle and checks the
    Chrome window for a stuck picker too.

16. **Pick the window by profile PATH, never ask.** With several windows open,
    run `-Action profile -Hwnd <h>` on each and target the first whose path
    ends in `\User Data\Default` (prefer the `Extensions - …` window), then pass
    that `-Hwnd` to every later command. Avatar labels drift: "Home" and "Luke"
    have both been seen on `Default`. The kb SSoT protocol (Part 6, T1 rule 4)
    carries the same rule.

## Which directory to load

Load from `releases/<version>/<browser>-mv<N>/`, **not** `.output/`.

`.output` is overwritten by the next build, so an extension loaded from it
silently diverges from what is running. `releases/<version>/` is immutable and
carries a `RELEASE.json`. See `docs/build-release-lane.md`.

## Verification

Verify at the manifest level from Chrome's own UI — filter the list and read the
card:

```
Merlyn
0.2.6.1003-vercel-ai-release        <- version_name, carries the branch
ID: fmepcdoebdjemcpkbppjaekjnjfmbokm
```

Runtime-level verification is separate: the MV3 service worker starts **lazily**,
so immediately after a load the old registration's script may still be the only
thing in
`<profile>/Service Worker/ScriptCache/`. A cache entry `<hash>_0` is the script
body; `<hash>_1` is V8 code cache, not text. Do not treat a stale `_0` as proof
the new code is not loaded — check the manifest version first.

## Constraints that do not change

- All builds share the pinned manifest `key`, so **every version resolves to the
  same extension id**. Chrome runs one at a time; `Load unpacked` on a different
  directory **replaces the running one in place — there is no Remove step.**
- **IndexedDB survives** the swap because the origin
  `chrome-extension://<id>/` is stable. This is why the key must never change.
  Verified 2026-09-19: loading `releases/0.3.9.3-development/chrome-mv3` over a
  running `0.3.9.1500` build kept the conversation history. **Never Remove to
  switch versions** — uninstalling deletes conversations, themes, provider
  settings, MCP secrets and the `fs_*` VFS.
- Unpacked extensions **never auto-reload** on file change.

## A better long-term option

Launching Chrome with `--remote-debugging-port=<port>` (>10000, per the repo
port rule) makes all of this unnecessary: attach to the extension's service
worker target and call `chrome.runtime.reload()`. That costs one Chrome restart
to adopt. The UI Automation path above is what works on an **already running**
Chrome that you must not disturb.

## Rule — verify against the user's real state, not a fresh profile (2026-09-24)

Image attachments passed three live rounds and then failed on the user's first real paste, because every probe ran on a profile with no `/attachments/` tombstones. Full rule set lives in kb `protocols/sso-t-protocol-chrome-extension-browser-automation-from-an-agent`, section "verify user-facing flows against the user's real state". Summary for every live verification turn:

1. Drive the real input surface (`ClipboardEvent('paste')` / `DragEvent('drop')` on `textarea[aria-label="Chat input"]`), never the handler directly.
2. Cover both branches of every size/format switch (pass-through png **and** a >1.5 MB re-encode file).
3. Exercise the empty-text path when allowed (image-only send).
4. Run with dirty state a real user accumulates: at least one soft-delete tombstone in every table with a `reading` hook; record `tombstonesBefore`.
5. Fail the run on any chip in `error` state (`title` = message, class `border-chat-error-text`).
6. Assert on the persisted row `parts`, the VFS row, the wire (`"type":"file"`, `<base64 N bytes>`) and the bubble thumbnail, not on reply text.
7. Cleanup after all turns, never between them.

Incident: commit `76b3353`, ledger `r2026-09-24-tombstone-attach`.

## Rule — model for every live verification turn (2026-09-24, user directive)

All live tests run on `deepseek-v4.1-flash:cloud` (Ollama, `https://ollama2.braisenly.com`). Select it via `button[aria-label="Select model"]` or confirm `appState.lastUsedModel` before the first turn; record the model id in the probe output and the ledger entry.

Only fallback: `gemini-2.5-flash` (Gemini provider), and only when deepseek-v4.1-flash is not available (missing from `/api/tags` or the endpoint is down). Record the reason in the ledger. No other model for verification turns; never `gpt-oss:*`, never a local model. Model wait cap stays 30 s.
