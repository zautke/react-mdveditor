#!/usr/bin/env pwsh
<#
  Screenshot one window WITHOUT focusing it (PrintWindow, PW_RENDERFULLCONTENT),
  so the user's foreground window keeps focus. adagio (Windows) only.
#>
param(
  [Alias('w')][long]$Hwnd = 0,
  [Alias('o')][string]$OutFile,
  [Alias('h')][switch]$Help
)
function Usage { "window-shot.ps1 (-w|-Hwnd) <hwnd> (-o|-OutFile) <png>   capture a window without focusing it" }
if ($Help -or -not $Hwnd -or -not $OutFile) { Usage; exit 0 }
Add-Type -AssemblyName System.Drawing
Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
public static class WSH {
  [StructLayout(LayoutKind.Sequential)] public struct RECT { public int L, T, R, B; }
  [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr v);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr dc, uint f);
}
'@
[WSH]::SetProcessDpiAwarenessContext([IntPtr]-4) | Out-Null
$r = New-Object WSH+RECT; [WSH]::GetWindowRect([IntPtr]$Hwnd, [ref]$r) | Out-Null
$bmp = New-Object System.Drawing.Bitmap ($r.R - $r.L), ($r.B - $r.T)
$g = [System.Drawing.Graphics]::FromImage($bmp); $dc = $g.GetHdc()
$ok = [WSH]::PrintWindow([IntPtr]$Hwnd, $dc, 2)
$g.ReleaseHdc($dc); $bmp.Save($OutFile, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
if (-not $ok -or -not (Test-Path -LiteralPath $OutFile)) { throw "PrintWindow failed for $Hwnd" }
"[window-shot] {0} ({1}x{2}) at {3},{4}" -f $OutFile, ($r.R - $r.L), ($r.B - $r.T), $r.L, $r.T
