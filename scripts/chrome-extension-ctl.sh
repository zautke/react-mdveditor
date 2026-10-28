#!/usr/bin/env bash
# chrome-extension-ctl.sh — drive Chrome extension management on macOS from an
# agent, against a RUNNING Chrome that was NOT started with a debug port.
#
# macOS counterpart of scripts/chrome-extension-ctl.ps1 (Windows UIA). The mac
# route is far simpler: Chrome's AppleScript dictionary opens chrome:// URLs
# (which the command line silently ignores) and `execute javascript` runs code
# inside the chrome://extensions WebUI — a privileged page exposing
# chrome.developerPrivate + chrome.management. No UI clicking at all.
#
# Requirements:
#   * Chrome: View > Developer > Allow JavaScript from Apple Events (one-time).
#   * The invoking terminal has Automation permission for Chrome.
#
# Actions run in EVERY open Chrome window (one per profile) so multi-profile
# installs cannot drift — a stale profile was exactly the failure caught live
# on 2026-07-28 (window z-order shifts between osascript calls; never address
# windows by index across calls — this script holds a tab reference instead).
#
# See docs/protocols/chrome-extension-reload-macos.md.

set -euo pipefail

EXT_ID=""
ACTION=""

Usage() {
  cat <<'EOF'
Usage: chrome-extension-ctl.sh -a <action> [-i <extension-id>]

  -a, --action   status | reload | enable | verify
                   status  print per-window (per-profile) extension state
                   reload  developerPrivate.reload + re-enable in every window
                   enable  management.setEnabled(true) in every window
                   verify  status + assert every window enabled on the same
                           version_name (exit 1 on drift)
  -i, --id       Extension id. Default: resolved by scripts/extension-id.sh,
                 which derives it offline from the pinned manifest key.
  -h, --help     This help

Examples:
  scripts/chrome-extension-ctl.sh --action status
  scripts/chrome-extension-ctl.sh --action reload
  scripts/chrome-extension-ctl.sh -a verify -i abcdefghijklmnopabcdefghijklmnop
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -a|--action) ACTION="${2:-}"; shift 2 ;;
    -i|--id)     EXT_ID="${2:-}"; shift 2 ;;
    -h|--help)   Usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; Usage; exit 2 ;;
  esac
done

case "$ACTION" in
  status|reload|enable|verify) ;;
  "") echo "Missing --action" >&2; Usage; exit 2 ;;
  *)  echo "Invalid action: $ACTION" >&2; Usage; exit 2 ;;
esac

# Single source of truth for the id — never hardcode it here, it is derivable.
if [[ -z "$EXT_ID" ]]; then
  CTL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
  if ! EXT_ID="$("$CTL_DIR/extension-id.sh" --repo-root "$(cd "$CTL_DIR/.." && pwd)")"; then
    echo "Could not resolve the extension id — pass --id <extension-id>" >&2
    exit 2
  fi
fi

# The per-window JS payload. Runs inside chrome://extensions (privileged
# WebUI). Stashes its async result on window.__ctl; the AppleScript polls it.
# NOTE the 1500 ms settle before setEnabled after a reload — enabling too
# early races the reload and leaves the extension disabled (seen live).
js_payload() {
  local action="$1"
  cat <<EOF
    window.__ctl = 'pending';
    (function () {
      const id = '${EXT_ID}';
      const report = () => chrome.management.get(id, (m) => {
        const err = chrome.runtime.lastError;
        window.__ctl = JSON.stringify(err ? {error: err.message} : {
          enabled: m.enabled,
          versionName: m.versionName || m.version,
          hasAllPermissions: (m.permissions || []).length,
        });
      });
      if ('${action}' === 'status' || '${action}' === 'verify') { report(); return; }
      if ('${action}' === 'enable') { chrome.management.setEnabled(id, true, report); return; }
      chrome.developerPrivate.reload(id, {failQuietly: false}, () => {
        setTimeout(() => chrome.management.setEnabled(id, true, report), 1500);
      });
    })();
    'fired'
EOF
}

OSA_OUT=$(osascript - "$ACTION" <<APPLESCRIPT
on run argv
  set theAction to item 1 of argv
  set payload to "$(js_payload "$ACTION" | sed 's/\\/\\\\/g; s/"/\\"/g')"
  set results to {}
  tell application "Google Chrome"
    set i to 0
    repeat with w in windows
      set i to i + 1
      -- Hold ONE tab reference per window for the whole exchange; window
      -- indices shift as tabs open/activate (z-order), tab refs do not.
      -- Popup windows (OAuth sign-in, app windows) cannot hold a new tab:
      -- make new tab "succeeds" but the tab ref is dangling (-1728). Skip them
      -- instead of aborting the whole sweep (seen live on largo 2026-10-05).
      if mode of w is not "normal" and mode of w is not "incognito" then
        set end of results to ("window" & i & " SKIP: mode " & (mode of w))
      else
        try
          set theTab to make new tab at end of tabs of w with properties {URL:"chrome://extensions/"}
          set tabId to id of theTab
        on error errMsg
          set end of results to ("window" & i & " SKIP: cannot open a tab (" & errMsg & ")")
          set tabId to missing value
        end try
        if tabId is not missing value then
          delay 1.5
          try
            execute theTab javascript payload
            delay 2.5
            set r to execute theTab javascript "window.__ctl"
          on error errMsg
            set r to "OSAFAIL: " & errMsg
          end try
          close theTab
          set end of results to ("window" & i & " " & r)
        end if
      end if
    end repeat
  end tell
  set text item delimiters to linefeed
  return results as text
end run
APPLESCRIPT
)

echo "$OSA_OUT"

if [[ "$ACTION" == "verify" ]]; then
  fails=$(echo "$OSA_OUT" | grep -v " SKIP: " | grep -cv '"enabled":true' || true)
  versions=$(echo "$OSA_OUT" | grep -o '"versionName":"[^"]*"' | sort -u | wc -l | tr -d ' ')
  if [[ "$fails" -gt 0 || "$versions" -ne 1 ]]; then
    echo "VERIFY FAILED: ${fails} window(s) not enabled, ${versions} distinct version(s)" >&2
    exit 1
  fi
  echo "VERIFY OK: all windows enabled on one version"
fi
