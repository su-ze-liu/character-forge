# Build the single-file EXE: WebView2 managed libs, native loader, UI html and icon are all embedded.
# Pure ASCII on purpose: Windows PowerShell 5.1 reads .ps1 as ANSI and would mangle non-ASCII text.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$native = $PSScriptRoot
$csc = "C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"

if (-not (Test-Path $csc)) { throw "csc.exe not found" }

$pkg = Join-Path $env:TEMP "wv2"
if (-not (Test-Path $pkg)) { throw "WebView2 SDK missing at $pkg" }

$lib = Join-Path $native "lib"
$assets = Join-Path $native "assets"
New-Item -ItemType Directory -Force -Path $lib, $assets | Out-Null

Copy-Item (Join-Path $pkg "lib\net462\Microsoft.Web.WebView2.Core.dll") $lib -Force
Copy-Item (Join-Path $pkg "lib\net462\Microsoft.Web.WebView2.WinForms.dll") $lib -Force
Copy-Item (Join-Path $pkg "build\native\x64\WebView2Loader.dll") $lib -Force

# UI: newest .html under release/ (avoid hardcoding a non-ASCII path here)
$htmlSrc = Get-ChildItem (Join-Path $root "release") -Filter "*.html" |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
if (-not $htmlSrc) { throw "no html in release/, run: npm run standalone" }
Copy-Item $htmlSrc.FullName (Join-Path $assets "app.html") -Force
Copy-Item (Join-Path $root "build\icon.ico") (Join-Path $assets "icon.ico") -Force

# Output name is read from a UTF-8 file so this script can stay pure ASCII.
$nameFile = Join-Path $native "appname.txt"
$appName = if (Test-Path $nameFile) {
  [System.IO.File]::ReadAllText($nameFile, [System.Text.Encoding]::UTF8).Trim()
} else {
  "CharacterForge"
}
$exe = Join-Path $root ("release\" + $appName + ".exe")

Remove-Item (Join-Path $root "release\*.exe") -Force -ErrorAction SilentlyContinue

$cscArgs = @(
  "/nologo",
  "/target:winexe",
  "/platform:x64",
  "/optimize+",
  "/codepage:65001",
  "/win32manifest:$native\app.manifest",
  "/out:$exe",
  "/r:$lib\Microsoft.Web.WebView2.Core.dll",
  "/r:$lib\Microsoft.Web.WebView2.WinForms.dll",
  "/r:System.dll",
  "/r:System.Core.dll",
  "/r:System.Drawing.dll",
  "/r:System.Windows.Forms.dll",
  "/resource:$lib\Microsoft.Web.WebView2.Core.dll,WebView2.Core.dll",
  "/resource:$lib\Microsoft.Web.WebView2.WinForms.dll,WebView2.WinForms.dll",
  "/resource:$lib\WebView2Loader.dll,WebView2Loader.dll",
  "/resource:$assets\app.html,app.html",
  "/resource:$assets\icon.ico,app.ico",
  "$native\Program.cs"
)

& $csc $cscArgs
if ($LASTEXITCODE -ne 0) { throw "compile failed: $LASTEXITCODE" }

$size = [math]::Round((Get-Item $exe).Length / 1KB)
Write-Host "OK -> $exe ($size KB)"
