#!/usr/bin/env pwsh
<#
.SYNOPSIS
  Drive Chrome's extension management UI from Windows UI Automation.

.DESCRIPTION
  chrome://extensions cannot be reached by CDP-less MCP browser tools, and
  Chrome ignores chrome:// URLs passed on the command line. The only reliable
  route on a running Chrome with no --remote-debugging-port is the OS
  accessibility layer: UI Automation to find controls, synthesized mouse input
  to activate them.

  Actions:
    windows  list every Chrome window with its HWND, title and avatar buttons
    profile  read the window's real Profile Path from chrome://version
    status   report whether the extension is loaded, and at what version
    load     Load unpacked from -Path (use a releases/<version> dir, not .output)
    reload   click the card's Reload button (unpacked + developer mode only)
    open     open -Url in a new tab of -Hwnd (works for chrome-extension:// URLs)
    shot     screenshot -Hwnd (or the primary screen) to -Out as PNG
    act      click window-relative -X,-Y and/or type -Text / send -Keys

  See docs/protocols/chrome-extension-reload.md for the full protocol and the
  failure modes this encodes.
#>

[CmdletBinding()]
param(
  [Alias('a')][ValidateSet('windows', 'profile', 'status', 'load', 'reload', 'open', 'shot', 'act')][string]$Action = 'status',
  [Alias('i')][string]$Id,
  [Alias('p')][string]$Path,
  [Alias('n')][string]$Name = 'Merlyn',
  [Alias('r')][string]$ProfileName = 'lukezautke.com',
  [Alias('w')][int]$Hwnd = 0,
  [Alias('u')][string]$Url,
  [Alias('o')][string]$Out,
  [Alias('px')][int]$X = -1,
  [Alias('py')][int]$Y = -1,
  [Alias('k')][string]$Keys,
  [Alias('t')][string]$Text,
  [Alias('d')][int]$DelayMs = 400,
  [Alias('e')][string]$ExpectTitle,
  [Alias('h')][switch]$Help
)

function Usage {
  @"
chrome-extension-ctl — drive chrome://extensions via Windows UI Automation

USAGE
  pwsh scripts/chrome-extension-ctl.ps1 -Action <windows|status|load|reload|open|shot|act> [options]

OPTIONS
  -a, -Action       <action>               What to do (default: status)
  -i, -Id           <extension id>         Default: derived from the pinned
                                           manifest key in wxt.config.ts
  -p, -Path         <dir>                  Directory to load. Required for -Action load.
                                           Use releases/<version>/chrome-mv3, NOT .output.
  -n, -Name         <name>                 Extension display name (default: Merlyn)
  -r, -ProfileName  <profile>              Chrome profile display name to target
  -w, -Hwnd         <handle>               Target this Chrome window directly,
                                           bypassing profile-name matching
                                           (use when the avatar button is not
                                           named after the profile). Required for
                                           -Action open|act.
  -u, -Url          <url>                  Required for -Action open.
  -o, -Out          <file.png>             Required for -Action shot.
  -px, -X           <px>                   Window-relative click X (-Action act)
  -py, -Y           <px>                   Window-relative click Y (-Action act)
  -t, -Text         <string>               Type this text char-by-char (-Action act)
  -k, -Keys         <sendkeys>             SendKeys string, e.g. '{ENTER}' (-Action act)
  -d, -DelayMs      <ms>                   Settle delay after each act step (default 400)
  -e, -ExpectTitle  <regex>                Abort -Action act|shot unless the window
                                           title matches. Use it on every act: the
                                           active tab can change under you.
  -h, -Help                                Show this message

EXAMPLES
  pwsh scripts/chrome-extension-ctl.ps1 -Action windows
  pwsh scripts/chrome-extension-ctl.ps1 -Action status
  pwsh scripts/chrome-extension-ctl.ps1 -Action reload
  pwsh scripts/chrome-extension-ctl.ps1 -Action load ``
    -Path C:\Users\me\dev\wxt-prompt\releases\0.2.6.1003-vercel-ai-release\chrome-mv3
  pwsh scripts/chrome-extension-ctl.ps1 -Action open -Hwnd 123456 ``
    -Url chrome-extension://fmepcdoebdjemcpkbppjaekjnjfmbokm/sidepanel.html
  pwsh scripts/chrome-extension-ctl.ps1 -Action shot -Hwnd 123456 -Out sp.png
  pwsh scripts/chrome-extension-ctl.ps1 -Action act -Hwnd 123456 -X 260 -Y 940 ``
    -Text 'hello' -Keys '{ENTER}'

NOTES
  All builds share the pinned manifest key, so every version resolves to the
  same extension id. Loading a different directory REPLACES the loaded one and
  preserves IndexedDB, because the origin (chrome-extension://<id>/) is stable.
"@
}

if ($Help) { Usage; exit 0 }

# The id is derivable, never hardcoded: Chrome computes it as the first 16 bytes
# of sha256 over the DER public key, hex digits 0-f remapped to a-p. Merlyn pins
# that key in wxt.config.ts, so this is exact and offline.
if (-not $Id -and @('status', 'load', 'reload') -contains $Action) {
  $RepoRoot =(Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Definition) '..')).Path
  $key = $null
  $cfg = Join-Path $RepoRoot 'wxt.config.ts'
  if (Test-Path -LiteralPath $cfg) {
    $m = [Regex]::Match((Get-Content -Raw -LiteralPath $cfg), "key:\s*['`"]([A-Za-z0-9+/=]{100,})['`"]")
    if ($m.Success) { $key = $m.Groups[1].Value }
  }
  if (-not $key) {
    Write-Error "Could not read the pinned manifest key from $cfg — pass -Id <extension id>."
    exit 2
  }
  $sha = [System.Security.Cryptography.SHA256]::Create().ComputeHash([Convert]::FromBase64String($key))
  $hex = ([BitConverter]::ToString([byte[]]($sha[0..15]))).Replace('-', '').ToLowerInvariant()
  $Id  = -join ($hex.ToCharArray() | ForEach-Object {
    [char]([int][char]'a' + [Convert]::ToInt32($_.ToString(), 16))
  })
  Write-Host "extension id: $Id  (derived from manifest key)"
}

Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes, System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public class ExtCtl {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L,T,R,B; }
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int X,int Y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f,uint a,uint b,uint c,IntPtr d);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr h, StringBuilder s, int c);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h,int n);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, IntPtr pid);
  [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
  [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, string l);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern IntPtr SendMessage(IntPtr h, uint m, IntPtr w, StringBuilder l);
  // WM_SETTEXT / WM_GETTEXT on a native Edit: the folder picker's field is
  // sometimes exposed to UIA as a bare Pane with no ValuePattern.
  public static void SetText(IntPtr h, string s){ SendMessage(h, 0x000C, IntPtr.Zero, s); }
  public static string GetText(IntPtr h){ var b = new StringBuilder(2048); SendMessage(h, 0x000D, (IntPtr)2048, b); return b.ToString(); }
  // SetForegroundWindow is refused when the caller is not the foreground app —
  // it returns false and input silently goes to whoever has focus. Borrowing
  // the foreground thread's input queue lifts that restriction.
  public static bool Focus(IntPtr h){
    uint cur = GetCurrentThreadId();
    uint fg  = GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero);
    AttachThreadInput(cur, fg, true);
    ShowWindow(h, 9); bool ok = SetForegroundWindow(h);
    AttachThreadInput(cur, fg, false);
    return ok;
  }
  // Chrome's WebUI buttons ignore UIA InvokePattern — real mouse input is required.
  public static void Click(int x,int y){
    SetCursorPos(x,y); System.Threading.Thread.Sleep(250);
    mouse_event(0x0002,0,0,0,IntPtr.Zero); System.Threading.Thread.Sleep(70);
    mouse_event(0x0004,0,0,0,IntPtr.Zero);
  }
  public static string FgClass(){ var s=new StringBuilder(128); GetClassName(GetForegroundWindow(),s,128); return s.ToString(); }
  public static IntPtr Fg(){ return GetForegroundWindow(); }
}
"@

$UIA  = [System.Windows.Automation.AutomationElement]
$SCOPE = [System.Windows.Automation.TreeScope]::Descendants

function Get-ByName([object]$Root, [string]$ItemName, [double]$MinY = 0) {
  $c = New-Object System.Windows.Automation.PropertyCondition($UIA::NameProperty, $ItemName)
  foreach ($e in $Root.FindAll($SCOPE, $c)) {
    if ($e.Current.BoundingRectangle.Y -ge $MinY) { return $e }
  }
  return $null
}

function Click-Element([object]$Element) {
  $r = $Element.Current.BoundingRectangle
  [ExtCtl]::Click([int]($r.X + $r.Width / 2), [int]($r.Y + $r.Height / 2))
}

function Get-ChromeWindow([string]$TitleMatch) {
  $root = $UIA::RootElement
  $c = New-Object System.Windows.Automation.PropertyCondition($UIA::ClassNameProperty, 'Chrome_WidgetWin_1')
  foreach ($w in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $c)) {
    if ($w.Current.Name -match $TitleMatch) { return $w }
  }
  return $null
}

# The profile that owns the extension is identified by its avatar button, whose
# name is the profile's first word. Targeting the wrong profile silently shows
# an empty extension list — the single most confusing failure mode here.
#
# The avatar does NOT always carry the profile name: a signed-out / paused
# account renames it to "Verify it's you", and the name match then finds
# nothing (2026-09-19). -Hwnd bypasses the whole guess; the error also prints
# the candidates so the caller can pick one.
function Get-ProfileWindow {
  $root = $UIA::RootElement
  $c = New-Object System.Windows.Automation.PropertyCondition($UIA::ClassNameProperty, 'Chrome_WidgetWin_1')
  $windows = @($root.FindAll([System.Windows.Automation.TreeScope]::Children, $c))

  if ($Hwnd) {
    foreach ($w in $windows) { if ($w.Current.NativeWindowHandle -eq $Hwnd) { return $w } }
    throw "no Chrome window with HWND $Hwnd"
  }

  $short = ($ProfileName -split '[@.]')[0]
  $seen = @()
  foreach ($w in $windows) {
    if (-not $w.Current.Name) { continue }
    $btn = New-Object System.Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
    foreach ($b in $w.FindAll($SCOPE, $btn)) {
      if ($b.Current.Name -and $b.Current.Name -match "^$short") { return $w }
    }
    $seen += "  HWND {0}  {1}" -f $w.Current.NativeWindowHandle, $w.Current.Name
  }
  if ($seen) {
    Write-Host "[chrome-extension-ctl] no avatar button matched '$short'. Chrome windows:"
    $seen | ForEach-Object { Write-Host $_ }
    Write-Host "[chrome-extension-ctl] re-run with -Hwnd <handle> to target one directly."
  }
  return $null
}

function Focus-Window([object]$Window) {
  $h = [IntPtr]$Window.Current.NativeWindowHandle
  Focus-Target $h
  return $h
}

function Open-ExtensionsPage {
  # An already-open Extensions tab may be sitting on a subview — most often
  # chrome://extensions/?errors=<id>, which has no cards, so Get-Status reports
  # "NOT loaded" for an extension that is loaded (2026-09-19). Reuse the tab,
  # but always re-navigate it to the list.
  $win = if ($Hwnd) { $null } else { Get-ChromeWindow 'Extensions' }
  if ($win) {
    $h = Focus-Window $win
  }
  else {
    $win = Get-ProfileWindow
    if (-not $win) { throw "no Chrome window found for profile '$ProfileName'" }
    $h = Focus-Window $win
    [System.Windows.Forms.SendKeys]::SendWait('^t'); Start-Sleep -Milliseconds 900
  }

  return Set-OmniboxUrl $h 'chrome://extensions/'
}

# Chrome ignores chrome:// and chrome-extension:// URLs on the command line, and
# both MCP browser tools refuse them outright. The omnibox accepts them: set the
# Edit's value through ValuePattern, then Enter. This is also how the sidepanel
# is opened as an ordinary tab, which gives it a full extension context.
function Set-OmniboxUrl([IntPtr]$WindowHandle, [string]$Target) {
  $fresh = $UIA::FromHandle($WindowHandle)
  $ec = New-Object System.Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [System.Windows.Automation.ControlType]::Edit)
  $edit = $fresh.FindFirst($SCOPE, $ec)
  if (-not $edit) { throw "omnibox not found for window $WindowHandle" }
  $edit.SetFocus(); Start-Sleep -Milliseconds 300
  $edit.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($Target)
  Start-Sleep -Milliseconds 300
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
  Start-Sleep -Seconds 3
  return $UIA::FromHandle($WindowHandle)
}

# Focus, then PROVE it. SetForegroundWindow is refused when the caller is not the
# foreground app: it fails silently and every subsequent click and keystroke goes
# to whatever actually has focus. On 2026-09-20 that typed a whole prompt into an
# unrelated terminal window while the target's own title still matched, so
# checking the target's title is not enough — check GetForegroundWindow().
function Focus-Target([IntPtr]$WindowHandle) {
  for ($i = 0; $i -lt 3; $i++) {
    [ExtCtl]::Focus($WindowHandle) | Out-Null
    Start-Sleep -Milliseconds 600
    if ([ExtCtl]::Fg() -eq $WindowHandle) { return }
  }
  throw "could not bring window $WindowHandle to the foreground (foreground is $([ExtCtl]::Fg())) — input would have gone to another application; nothing was sent"
}

# The active tab can still change under a focused window, so -ExpectTitle guards
# the surface as well as the focus.
function Assert-Title([IntPtr]$WindowHandle) {
  if (-not $ExpectTitle) { return }
  $title = ($UIA::FromHandle($WindowHandle)).Current.Name
  if ($title -notmatch $ExpectTitle) {
    throw "window $WindowHandle title '$title' does not match -ExpectTitle '$ExpectTitle' — the active tab changed; re-run -Action open"
  }
}

function Get-WindowRect([IntPtr]$WindowHandle) {
  $r = New-Object ExtCtl+RECT
  [ExtCtl]::GetWindowRect($WindowHandle, [ref]$r) | Out-Null
  return $r
}

# The page lists every installed extension, so version strings are ambiguous
# until the list is filtered down to one card. Without this, Get-Status happily
# reports a neighbouring extension's version.
function Set-Filter([object]$Window, [string]$Query) {
  $box = Get-ByName $Window 'Search extensions'
  if (-not $box) { return }
  $box.SetFocus(); Start-Sleep -Milliseconds 250
  $box.GetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern).SetValue($Query)
  Start-Sleep -Milliseconds 1500
}

function Get-Status([object]$Window) {
  Set-Filter $Window $Name
  $tc = New-Object System.Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)
  $found = @{ loaded = $false; version = $null; failed = $false }
  foreach ($t in $Window.FindAll($SCOPE, $tc)) {
    $n = $t.Current.Name
    if (-not $n) { continue }
    if ($n -eq "ID: $Id") { $found.loaded = $true }
    if ($n -match '^\d+\.\d+\.\d+\.\d+(-\S+)?$') { $found.version = $n }
    if ($n -match 'Failed to load extension') { $found.failed = $true }
  }
  return $found
}

# Only the chrome://extensions actions need the page. windows/open/shot/act must
# NOT navigate anything — they are the discovery and runtime-exercise half of the
# protocol and are expected to leave the current tab alone.
if (@('status', 'load', 'reload') -contains $Action) {
  # A native dialog left open (e.g. a folder picker from an aborted load) blocks
  # every click AND the omnibox navigation below, which then fails with
  # "operation was canceled by the user (0x800704C7)". Check before navigating.
  # The picker can sit under the Chrome window in the UIA tree, not under root.
  $dc = New-Object System.Windows.Automation.PropertyCondition($UIA::ClassNameProperty, '#32770')
  $target = if ($Hwnd) { $UIA::FromHandle([IntPtr]$Hwnd) } else { $null }
  if ($UIA::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children, $dc) -or
      ($target -and $target.FindFirst($SCOPE, $dc))) {
    throw 'a native dialog is already open — close it first (a stuck folder picker blocks every click)'
  }
}
$win = if (@('status', 'load', 'reload') -contains $Action) { Open-ExtensionsPage } else { $null }

switch ($Action) {
  # Step 0 of every task: which window is which. The avatar button normally
  # carries the profile's first word, but a paused/signed-out account renames it
  # ("Verify it's you"), so print every button name and let the caller choose.
  'windows' {
    $root = $UIA::RootElement
    $c = New-Object System.Windows.Automation.PropertyCondition($UIA::ClassNameProperty, 'Chrome_WidgetWin_1')
    foreach ($w in $root.FindAll([System.Windows.Automation.TreeScope]::Children, $c)) {
      if (-not $w.Current.Name) { continue }

      # Electron apps (VS Code, Obsidian, Docker Desktop) share Chrome's window
      # class, so filter to real Chrome: its main menu button is always named
      # "Chrome", and its window titles end with "Google Chrome".
      $btn = New-Object System.Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [System.Windows.Automation.ControlType]::Button)
      $buttons = @($w.FindAll($SCOPE, $btn) | Where-Object { $_.Current.Name })
      $menu = $buttons | Where-Object { $_.Current.Name -eq 'Chrome' } | Select-Object -First 1
      if (-not $menu -and $w.Current.Name -notmatch 'Google Chrome$') { continue }

      $r = $w.Current.BoundingRectangle
      # A minimized window reports an empty rect (-inf), which is also the tell
      # that SetForegroundWindow alone will not surface it — ShowWindow(9) first.
      $size = if ([double]::IsInfinity($r.Width) -or $r.Width -le 0) { 'minimized' }
              else { "{0}x{1}" -f [int]$r.Width, [int]$r.Height }
      "HWND {0}  [{1}]  {2}" -f $w.Current.NativeWindowHandle, $size, $w.Current.Name

      # The profile avatar is the toolbar button immediately left of that menu
      # button. Deriving it positionally avoids depending on the avatar's own
      # name, which a paused account rewrites to "Verify it's you".
      if ($menu) {
        $my = $menu.Current.BoundingRectangle.Y
        $mx = $menu.Current.BoundingRectangle.X
        $avatar = $buttons |
          Where-Object { [Math]::Abs($_.Current.BoundingRectangle.Y - $my) -lt 10 -and $_.Current.BoundingRectangle.X -lt $mx } |
          Sort-Object { $_.Current.BoundingRectangle.X } | Select-Object -Last 1
        if ($avatar) { "    profile avatar: {0}" -f $avatar.Current.Name }
      }
    }
  }

  # The avatar name does NOT identify the profile: two windows can share an
  # avatar and be the same profile, and a paused account renames it entirely.
  # chrome://version's Profile Path is the only proof. Verified 2026-09-20:
  # two "Luke" windows both resolved to ...\User Data\Default — one store, not
  # two, contradicting an earlier claim of independent per-window profiles.
  'profile' {
    if (-not $Hwnd) { throw '-Hwnd is required for -Action profile (run -Action windows first)' }
    $h = [IntPtr]$Hwnd
    Focus-Target $h
    [System.Windows.Forms.SendKeys]::SendWait('^t'); Start-Sleep -Milliseconds 900
    $w = Set-OmniboxUrl $h 'chrome://version/'
    $tc = New-Object System.Windows.Automation.PropertyCondition($UIA::ControlTypeProperty, [System.Windows.Automation.ControlType]::Text)
    $path = $null
    foreach ($t in $w.FindAll($SCOPE, $tc)) {
      $n = $t.Current.Name
      if ($n -and $n -match 'User Data' -and $n -notmatch '^Profile Path') { $path = $n.Trim(); break }
    }
    if (-not $path) { throw "could not read Profile Path from chrome://version in HWND $Hwnd" }
    "[chrome-extension-ctl] HWND {0} profile path: {1}" -f $Hwnd, $path
  }

  'open' {
    if (-not $Hwnd) { throw '-Hwnd is required for -Action open (run -Action windows first)' }
    if (-not $Url) { throw '-Url is required for -Action open' }
    $h = [IntPtr]$Hwnd
    Focus-Target $h
    [System.Windows.Forms.SendKeys]::SendWait('^t'); Start-Sleep -Milliseconds 900
    $w = Set-OmniboxUrl $h $Url
    "[chrome-extension-ctl] opened {0} in HWND {1} — title now: {2}" -f $Url, $Hwnd, $w.Current.Name
  }

  # Screenshots are the only way to read what the sidepanel rendered: it is a
  # normal tab, but no MCP browser tool will attach to a chrome-extension:// URL.
  'shot' {
    if (-not $Out) { throw '-Out is required for -Action shot' }
    if ($Hwnd) {
      $h = [IntPtr]$Hwnd
      Assert-Title $h   # before focusing: never steal focus from a window that is not ours
      Focus-Target $h
      $r = Get-WindowRect $h
      $sx = $r.L; $sy = $r.T; $sw = $r.R - $r.L; $sh = $r.B - $r.T
    }
    else {
      $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
      $sx = $b.X; $sy = $b.Y; $sw = $b.Width; $sh = $b.Height
    }
    $dir = Split-Path -Parent $Out
    if ($dir -and -not (Test-Path -LiteralPath $dir)) { New-Item -ItemType Directory -Force -Path $dir | Out-Null }
    $bmp = New-Object System.Drawing.Bitmap $sw, $sh
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($sx, $sy, 0, 0, (New-Object System.Drawing.Size($sw, $sh)))
    $bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose()
    # Report the effect, not the attempt — a failed Save must not print success.
    if (-not (Test-Path -LiteralPath $Out)) { throw "shot did not write '$Out'" }
    "[chrome-extension-ctl] shot {0} ({1} x {2})" -f $Out, $sw, $sh
  }

  # Coordinates are window-relative so they survive the window being moved.
  # -Text is typed character by character because SendKeys treats +^%~(){}[] as
  # modifiers; sending a whole prompt in one call silently mangles punctuation.
  'act' {
    if (-not $Hwnd) { throw '-Hwnd is required for -Action act' }
    $h = [IntPtr]$Hwnd
    Assert-Title $h   # before focusing: never steal focus from a window that is not ours
    Focus-Target $h
    if ($X -ge 0 -and $Y -ge 0) {
      $r = Get-WindowRect $h
      [ExtCtl]::Click(($r.L + $X), ($r.T + $Y))
      Start-Sleep -Milliseconds $DelayMs
      "[chrome-extension-ctl] clicked {0},{1} (screen {2},{3})" -f $X, $Y, ($r.L + $X), ($r.T + $Y)
    }
    if ($Text) {
      foreach ($ch in $Text.ToCharArray()) {
        $esc = if ('+^%~(){}[]'.Contains($ch)) { "{$ch}" } else { [string]$ch }
        [System.Windows.Forms.SendKeys]::SendWait($esc)
        Start-Sleep -Milliseconds 15
      }
      "[chrome-extension-ctl] typed {0} chars" -f $Text.Length
    }
    if ($Keys) {
      [System.Windows.Forms.SendKeys]::SendWait($Keys)
      "[chrome-extension-ctl] keys {0}" -f $Keys
    }
    Start-Sleep -Milliseconds $DelayMs
  }

  'status' {
    $s = Get-Status $win
    if ($s.failed) { Write-Host "[chrome-extension-ctl] page shows a FAILED LOAD error" }
    if ($s.loaded) { Write-Host "[chrome-extension-ctl] $Name loaded — version $($s.version)" }
    else {
      # Name the window actually read, not the -ProfileName default, which is
      # meaningless once -Hwnd is used and reads as evidence about a profile.
      $where = if ($Hwnd) { "HWND $Hwnd" } else { "profile '$ProfileName'" }
      Write-Host "[chrome-extension-ctl] $Name NOT loaded in $where (re-check: the tab may be on a ?errors= subview, failure mode 10)"
    }
  }

  'reload' {
    $btn = Get-ByName $win 'Reload' 380   # y filter excludes the toolbar's page-reload button
    if (-not $btn) { throw "no card Reload button — is the extension loaded and developer mode on?" }
    Click-Element $btn
    Start-Sleep -Seconds 3
    $s = Get-Status $win
    Write-Host "[chrome-extension-ctl] reloaded — version $($s.version)"
  }

  'load' {
    if (-not $Path) { throw '-Path is required for -Action load' }
    if (-not (Test-Path (Join-Path $Path 'manifest.json'))) {
      throw "no manifest.json in '$Path' — point at the build directory itself"
    }
    $btn = Get-ByName $win 'Load unpacked'
    if (-not $btn) { throw "'Load unpacked' not found — is developer mode on?" }
    Click-Element $btn

    $dlgH = [IntPtr]::Zero
    for ($i = 0; $i -lt 20; $i++) {
      Start-Sleep -Milliseconds 500
      if ([ExtCtl]::FgClass() -eq '#32770') { $dlgH = [ExtCtl]::Fg(); break }
    }
    if ($dlgH -eq [IntPtr]::Zero) { throw 'folder picker never appeared' }

    $dlg = $UIA::FromHandle($dlgH)
    $fc = New-Object System.Windows.Automation.PropertyCondition($UIA::AutomationIdProperty, '1152')
    $fld = $dlg.FindFirst($SCOPE, $fc)
    if (-not $fld) { throw 'folder picker has no filename field (AutomationId 1152)' }

    # Set the path through ValuePattern — NEVER type it. Typing depends on the
    # click having landed in the field; when it missed, the keystrokes went to
    # the file list, started an inline RENAME, and a path's backslashes tripped
    # "A file name can't contain any of the following characters", leaving a
    # modal that blocked every later action (observed 2026-09-20).
    # Some sessions expose the field as a bare Pane with no ValuePattern
    # (observed 2026-09-23): fall back to WM_SETTEXT on its native handle.
    $vp = $null
    if ($fld.TryGetCurrentPattern([System.Windows.Automation.ValuePattern]::Pattern, [ref]$vp)) {
      $fld.SetFocus(); Start-Sleep -Milliseconds 300
      $vp.SetValue($Path); Start-Sleep -Milliseconds 500
      $got = $vp.Current.Value
    } else {
      $fh = [IntPtr]$fld.Current.NativeWindowHandle
      [ExtCtl]::SetText($fh, $Path); Start-Sleep -Milliseconds 500
      $got = [ExtCtl]::GetText($fh)
    }
    if ($got -ne $Path) { throw "folder field holds '$got', not '$Path' — aborting before Select Folder" }

    # CRITICAL: click Select Folder. Pressing ENTER navigates INTO the typed
    # folder and then selects its first child (e.g. chunks/), which fails with
    # "Manifest file is missing or unreadable".
    #
    # Pick the BOTTOM-MOST match rather than filtering on an absolute y > 1200:
    # the dialog does not always open at the same position, and a fixed
    # threshold silently matched nothing, which is the suspected cause of the
    # silent no-op in failure mode 11.
    $sc = New-Object System.Windows.Automation.PropertyCondition($UIA::NameProperty, 'Select Folder')
    $sel = @($dlg.FindAll($SCOPE, $sc)) | Sort-Object { $_.Current.BoundingRectangle.Y } | Select-Object -Last 1
    if (-not $sel) { throw 'Select Folder button not found' }
    Click-Element $sel
    Start-Sleep -Seconds 5

    $fresh = Get-ChromeWindow 'Extensions'
    $s = Get-Status $fresh
    if ($s.failed) { throw "Chrome reported a failed load for '$Path'" }

    # Failure mode 11: the load can silently no-op — no error banner, no stuck
    # dialog — and every earlier version of this line printed success anyway.
    # The manifest on disk says what SHOULD now be on the card; compare them and
    # fail loudly when they differ, so no caller has to know to re-check.
    $want = (Get-Content -Raw -LiteralPath (Join-Path $Path 'manifest.json') | ConvertFrom-Json).version_name
    if (-not $want) {
      $want = (Get-Content -Raw -LiteralPath (Join-Path $Path 'manifest.json') | ConvertFrom-Json).version
    }
    if ($s.version -ne $want) {
      throw "load did NOT take: card reads '$($s.version)', '$Path' is '$want'. Retry the identical command (failure mode 11)."
    }
    Write-Host "[chrome-extension-ctl] loaded $Name — version $($s.version) (matches manifest)"
  }
}
