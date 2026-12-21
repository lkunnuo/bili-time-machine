param([switch]$Check)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Path $PSScriptRoot -Parent)
New-Item -ItemType Directory -Path .work -Force | Out-Null
$wv = '1.0.4402.50'
$zip = '.work/webview2.zip'
if (-not (Test-Path -LiteralPath $zip)) {
    Invoke-WebRequest -Uri "https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/$wv/microsoft.web.webview2.$wv.nupkg" -OutFile $zip -UseBasicParsing
}
if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne 'CE932A5FC2E49A050839434EEC3D31F8FF0B7CB8E2FFCC79CB541B256F4B1F2B') {
    throw 'Unexpected WebView2 package content.'
}
$lib = '.work\wv2\lib\net462'
$native = '.work\wv2\runtimes\win-x64\native\WebView2Loader.dll'
Expand-Archive -LiteralPath $zip -DestinationPath .work\wv2 -Force
$appName = 'B'+[char]0x7ad9+[char]0x65f6+[char]0x5149+[char]0x673a
$out = "$appName-3.0.exe"
$core = 'Microsoft.Web.WebView2.Core.dll'
$forms = 'Microsoft.Web.WebView2.WinForms.dll'
$flags = @(
  '/nologo','/optimize+','/target:winexe','/platform:x64','/codepage:65001',
  '/win32manifest:desktop\app.manifest','/win32icon:src\assets\app.ico',
  '/reference:System.Windows.Forms.dll','/reference:System.Drawing.dll','/reference:System.Web.dll',
  '/reference:System.Web.Extensions.dll',"/reference:$lib\$core","/reference:$lib\$forms",
  "/resource:$lib\$core,$core","/resource:$lib\$forms,$forms","/resource:$native,WebView2Loader.dll",
  '/resource:.work\wv2\LICENSE.txt,LICENSE.txt','/resource:.work\wv2\NOTICE.txt,NOTICE.txt',
  '/resource:src\read-search.js,read-search.js',"/resource:$appName.html,index.html"
)
if ($Check) {
    $out = '.work\check.exe'
    $flags += '/define:CHECK'
}
$flags += @("/out:$out",'desktop\Program.cs','desktop\Media.cs')
if ($Check) { $flags += 'tests\DesktopCheck.cs' }
$compiler = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
& $compiler @flags
if ($LASTEXITCODE -ne 0) { throw 'The compiler reported errors.' }
Get-Item -LiteralPath $out | Select-Object FullName, Length
