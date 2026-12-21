$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath (Split-Path -Path $PSScriptRoot -Parent)

# Both editions must contain the same catalog, layout and client code.
& node tools/build.cjs
if ($LASTEXITCODE -ne 0) { throw 'Page build failed.' }
& node tools/addon.cjs
if ($LASTEXITCODE -ne 0) { throw 'Browser add-on build failed.' }
& node --test tests/core.test.cjs tests/features.test.cjs
if ($LASTEXITCODE -ne 0) { throw 'Date filter tests failed.' }
& node tests/audit.cjs
if ($LASTEXITCODE -ne 0) { throw 'Catalog check failed.' }
& (Join-Path $PSScriptRoot 'windows.ps1')
& node -e "const fs=require('node:fs');require('node:assert/strict').ok(fs.readFileSync('B站时光机-3.0.exe').includes(fs.readFileSync('B站时光机.html')))"
if ($LASTEXITCODE -ne 0) { throw 'Embedded document does not match the built page.' }

$files = @(
    'B站时光机-3.0.exe', 'B站时光机.html', '使用说明.txt',
    '.work\wv2\LICENSE.txt', '.work\wv2\NOTICE.txt'
)
Add-Type -AssemblyName System.IO.Compression.FileSystem
$extension = 'B站年份筛选插件'
$addonFiles = @('manifest.json','popup.js','popup.html','popup.css','content.js','shared.js',
                'reader.js','core.js','features.js','16.png','32.png','48.png','128.png','sea.webp','使用说明.txt')
function New-VerifiedYearBundle([string]$package,[string[]]$rootFiles) {
    $members = [ordered]@{}
    foreach ($file in $rootFiles) { $members[[System.IO.Path]::GetFileName($file)] = $file }
    foreach ($name in $addonFiles) { $members["$extension/$name"] = Join-Path $extension $name }
    # Explicit member list. Never include private browser profiles, logs or sample exports.
    $destination = Join-Path (Get-Location).Path $package
    $buffer = New-Object System.IO.MemoryStream
    try {
        $zip = [System.IO.Compression.ZipArchive]::new($buffer,[System.IO.Compression.ZipArchiveMode]::Create,$true)
        try {
            foreach ($name in $members.Keys) {
                $item = (Resolve-Path -LiteralPath $members[$name]).Path
                [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$item,$name) | Out-Null
            }
        } finally { $zip.Dispose() }
        $buffer.Position = 0
        $archive = [System.IO.Compression.ZipArchive]::new($buffer,[System.IO.Compression.ZipArchiveMode]::Read,$true)
        try {
            if ($archive.Entries.Count -ne $members.Count) { throw 'Unexpected number of files in the bundle.' }
            foreach ($name in $members.Keys) {
                $entry = $archive.GetEntry($name)
                if ($null -eq $entry) { throw "Missing file in bundle $name" }
                $stream = $entry.Open()
                try {
                    $packedHash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash
                    $sourceHash = (Get-FileHash -LiteralPath $members[$name] -Algorithm SHA256).Hash
                    if ($packedHash -ne $sourceHash) { throw "Unexpected contents in bundle $name" }
                } finally { $stream.Dispose() }
            }
        } finally { $archive.Dispose() }
        [System.IO.File]::WriteAllBytes($destination,$buffer.ToArray())
    } finally { $buffer.Dispose() }
    Get-Item -LiteralPath $destination | Select-Object FullName, Length
}
New-VerifiedYearBundle "$extension.zip" @()
New-VerifiedYearBundle 'B站时光机-便携版.zip' $files
