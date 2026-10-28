#!/usr/bin/env pwsh
<#
  Moves a window onto the RIGHT half of the work area of the monitor it is on
  (the user works on the left half). Per-monitor-DPI-aware so coordinates are
  physical pixels; restores a maximized/snapped window first.
  Refs: learn.microsoft.com GetMonitorInfo (rcWork), SetWindowPos,
  SetProcessDpiAwarenessContext(PER_MONITOR_AWARE_V2).
#>
param(
  [Alias('w')][long]$Hwnd = 0,
  [Alias('l')][switch]$List,
  [Alias('e')][string]$ExpectTitle,
  [Alias('h')][switch]$Help
)
function Usage { "window-right-half.ps1 (-w|-Hwnd) <hwnd> [(-e|-ExpectTitle) <regex>] | (-l|-List)   moves the window to the right half of its monitor's work area (refuses if the title does not match); -List prints monitors" }
if ($Help -or (-not $Hwnd -and -not $List)) { Usage; exit 0 }
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class WRH {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
  public delegate bool MonEnum(IntPtr h, IntPtr dc, ref RECT r, IntPtr d);
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint f);
  [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
  [DllImport("user32.dll")] public static extern bool EnumDisplayMonitors(IntPtr dc, IntPtr clip, MonEnum cb, IntPtr d);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int cx, int cy, uint f);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool IsWindow(IntPtr h);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, System.Text.StringBuilder s, int n);
}
'@
[WRH]::SetProcessDpiAwarenessContext([IntPtr]-4) | Out-Null   # PER_MONITOR_AWARE_V2
if ($List) {
  $mons = [System.Collections.Generic.List[IntPtr]]::new()
  $cb = [WRH+MonEnum]{ param($h, $dc, [ref]$r, $d) $mons.Add($h); $true }
  [WRH]::EnumDisplayMonitors([IntPtr]::Zero, [IntPtr]::Zero, $cb, [IntPtr]::Zero) | Out-Null
  foreach ($m in $mons) {
    $mi = New-Object WRH+MONITORINFO; $mi.cbSize = [Runtime.InteropServices.Marshal]::SizeOf($mi)
    [WRH]::GetMonitorInfo($m, [ref]$mi) | Out-Null
    "monitor {0}: full {1},{2}-{3},{4} work {5},{6}-{7},{8} primary={9}" -f $m, $mi.rcMonitor.L, $mi.rcMonitor.T, $mi.rcMonitor.R, $mi.rcMonitor.B, $mi.rcWork.L, $mi.rcWork.T, $mi.rcWork.R, $mi.rcWork.B, ($mi.dwFlags -band 1)
  }
  if (-not $Hwnd) { exit 0 }
}
$h = [IntPtr]$Hwnd
if (-not [WRH]::IsWindow($h)) { Write-Error "window $Hwnd does not exist"; exit 1 }
if ($ExpectTitle) {
  $sb = New-Object System.Text.StringBuilder 512; [WRH]::GetWindowText($h, $sb, 512) | Out-Null
  if ($sb.ToString() -notmatch $ExpectTitle) { Write-Error "window $Hwnd title '$($sb.ToString())' does not match '$ExpectTitle' - not touching it"; exit 1 }
}
[WRH]::ShowWindow($h, 9) | Out-Null   # SW_RESTORE: un-maximize / un-snap first
Start-Sleep -Milliseconds 300
$mi = New-Object WRH+MONITORINFO; $mi.cbSize = [Runtime.InteropServices.Marshal]::SizeOf($mi)
[WRH]::GetMonitorInfo([WRH]::MonitorFromWindow($h, 2), [ref]$mi) | Out-Null   # MONITOR_DEFAULTTONEAREST
$w = $mi.rcWork; $half = [int](($w.R - $w.L) / 2)
$x = $w.L + $half; $width = $w.R - $x; $height = $w.B - $w.T
[WRH]::SetWindowPos($h, [IntPtr]::Zero, $x, $w.T, $width, $height, 0x0014) | Out-Null   # NOZORDER|NOACTIVATE
$r = New-Object WRH+RECT; [WRH]::GetWindowRect($h, [ref]$r) | Out-Null
$ok = ($r.R - $r.L) -gt 0 -and $r.L -ge ($w.L + $half - 16)
"window {0}: now {1},{2}-{3},{4} (right half of work {5},{6}-{7},{8}) {9}" -f $Hwnd, $r.L, $r.T, $r.R, $r.B, $w.L, $w.T, $w.R, $w.B, $(if ($ok) { 'OK' } else { 'NOT ON RIGHT HALF' })
if (-not $ok) { exit 1 }
