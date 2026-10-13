#!/usr/bin/env bash
# chrome-extension-eval — run JavaScript inside a Chrome tab and read the result
# back (macOS). The read half of docs/protocols/chrome-extension-reload-macos.md:
# that protocol drives the extensions WebUI, this one drives (and reads) any page,
# including the extension's own `chrome-extension://…/sidepanel.html`.
#
# Why it exists: no MCP browser tool attaches to a chrome-extension:// URL, and
# Chrome here runs without a debug port, so AppleScript is the only channel. Two
# hard-won details are baked in:
#
#   1. The payload travels base64-encoded and is decoded in the page. Passing it
#      as an AppleScript string literal silently mangles escapes — `/a\/b/` came
#      back as `/a/b/` and threw "Invalid regular expression flags".
#   2. `execute javascript` serializes only synchronous values, so an async
#      payload must stash its result and the caller must poll for it. The payload
#      assigns `window.__eval` (or localStorage `__eval`, which survives a
#      reload); this script polls both.
set -euo pipefail

Usage() {
  cat <<'EOF'
chrome-extension-eval — run JavaScript in a Chrome tab and print the result (macOS)

USAGE
  scripts/chrome-extension-eval.sh --url <url> --js-file <path> [options]

OPTIONS
  -u, --url        <url>   URL to open in a new tab (required)
  -j, --js-file    <path>  JS payload; it must assign the result to
                           window.__eval (or localStorage '__eval') (required)
  -w, --window     <n>     Chrome window index (default: 1)
  -W, --window-id  <id>    Chrome window id (stable; preferred). AppleScript window
                           indices shift and can even exceed the window count
                           (seen 2026-10-05: 2 windows, target at index 4).
  -s, --settle-ms  <ms>    Wait after navigation before firing (default: 3000)
  -p, --poll-ms    <ms>    Wait between polls (default: 1000)
  -n, --polls      <n>     Maximum polls (default: 20)
  -k, --keep-tab           Leave the tab open (default: close it)
  -h, --help               Show this message

EXAMPLES
  scripts/chrome-extension-eval.sh \
    --url "chrome-extension://$(scripts/extension-id.sh)/sidepanel.html" \
    --js-file probe.js --poll-ms 4000 --polls 25

REQUIREMENTS
  Chrome menu -> View -> Developer -> "Allow JavaScript from Apple Events", and
  Automation permission for Chrome for the invoking terminal.
EOF
}

URL=""; JS_FILE=""; WIN=1; WIN_ID=0; SETTLE=3000; POLL=1000; POLLS=20; KEEP=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    -u|--url)       URL="${2:-}"; shift 2 ;;
    -j|--js-file)   JS_FILE="${2:-}"; shift 2 ;;
    -w|--window)    WIN="${2:-}"; shift 2 ;;
    -W|--window-id) WIN_ID="${2:-}"; shift 2 ;;
    -s|--settle-ms) SETTLE="${2:-}"; shift 2 ;;
    -p|--poll-ms)   POLL="${2:-}"; shift 2 ;;
    -n|--polls)     POLLS="${2:-}"; shift 2 ;;
    -k|--keep-tab)  KEEP=1; shift ;;
    -h|--help)      Usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; Usage; exit 2 ;;
  esac
done

[[ -n "$URL" ]]     || { echo "Missing --url" >&2; Usage; exit 2; }
[[ -n "$JS_FILE" ]] || { echo "Missing --js-file" >&2; Usage; exit 2; }
[[ -f "$JS_FILE" ]] || { echo "No such file: $JS_FILE" >&2; exit 2; }

# base64 keeps every backslash, quote and slash intact across the AppleScript
# string boundary; the page decodes and evals it.
B64=$(base64 < "$JS_FILE" | tr -d '\n')
SETTLE_S=$(awk "BEGIN{print $SETTLE/1000}")
POLL_S=$(awk "BEGIN{print $POLL/1000}")

osascript - "$URL" "$B64" "$WIN" "$SETTLE_S" "$POLL_S" "$POLLS" "$KEEP" "$WIN_ID" <<'APPLESCRIPT'
on run argv
  set theUrl to item 1 of argv
  set b64 to item 2 of argv
  set winIdx to (item 3 of argv) as integer
  set settleS to (item 4 of argv) as real
  set pollS to (item 5 of argv) as real
  set maxPolls to (item 6 of argv) as integer
  set keepTab to (item 7 of argv) as integer
  set winId to (item 8 of argv) as integer
  set fireJs to "(function(){ try { (0,eval)(atob('" & b64 & "')); return 'fired'; } catch (e) { window.__eval = 'PAYLOAD-ERROR ' + e.message; return 'payload-error'; } })()"
  set pollJs to "(window.__eval !== undefined ? String(window.__eval) : (function(){ try { return localStorage.getItem('__eval') || 'undefined'; } catch (e) { return 'undefined'; } })())"
  set outText to "undefined"
  tell application "Google Chrome"
    -- Hold ONE tab reference for the whole exchange: window indices shift as
    -- tabs open and activate, tab references do not.
    if winId > 0 then
      set theWin to window id winId
    else
      set theWin to window winIdx
    end if
    set theTab to make new tab at end of tabs of theWin with properties {URL:theUrl}
    delay settleS
    try
      execute theTab javascript fireJs
      set i to 0
      repeat while (i < maxPolls)
        set i to i + 1
        delay pollS
        try
          set outText to (execute theTab javascript pollJs)
        on error errMsg
          set outText to "POLLFAIL: " & errMsg
        end try
        if outText is not "pending" and outText is not "undefined" and outText is not missing value then exit repeat
      end repeat
    on error errMsg
      set outText to "OSAFAIL: " & errMsg
    end try
    if keepTab is 0 then close theTab
  end tell
  return outText
end run
APPLESCRIPT
