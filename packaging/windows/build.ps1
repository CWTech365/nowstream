# Builds NowStream.exe: the launcher with the server and the app packed inside.
#
#   build.ps1 -Version 1.0.0 -App app.zip -FrankenPhp frankenphp-windows-x86_64.zip -WebView2 webview2.zip -Out NowStream.exe
#
# app.zip holds the output of packaging/build-app.sh in a folder called "app".
# webview2.zip is Microsoft's package for showing the page in a window.
param(
    [Parameter(Mandatory)][string]$Version,
    [Parameter(Mandatory)][string]$App,
    [Parameter(Mandatory)][string]$FrankenPhp,
    [Parameter(Mandatory)][string]$WebView2,
    [Parameter(Mandatory)][string]$Out
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem

$expected = (Get-Content "$PSScriptRoot\..\frankenphp.sha256" | Where-Object { $_ -match 'windows-x86_64\.zip$' }).Split(' ')[0]
if ((Get-FileHash $FrankenPhp -Algorithm SHA256).Hash -ne $expected) { throw 'The FrankenPHP download does not match packaging/frankenphp.sha256.' }
$expected = (Get-Content "$PSScriptRoot\webview2.sha256").Split(' ')[0]
if ((Get-FileHash $WebView2 -Algorithm SHA256).Hash -ne $expected) { throw 'The WebView2 download does not match packaging/windows/webview2.sha256.' }

$work = Join-Path ([IO.Path]::GetTempPath()) "nowstream-build-$PID"
New-Item -ItemType Directory $work | Out-Null

try {
    # Only what the app uses; the full download is twice the size.
    $files = @('frankenphp.exe', 'php8ts.dll', 'libcrypto-3-x64.dll', 'libssl-3-x64.dll', 'libssh2.dll', 'nghttp2.dll',
        'libsqlite3.dll', 'brotlicommon.dll', 'brotlidec.dll', 'brotlienc.dll', 'pthreadVC3.dll', 'libwatcher-c.dll', 'license.txt',
        'ext/php_curl.dll', 'ext/php_fileinfo.dll', 'ext/php_mbstring.dll', 'ext/php_openssl.dll', 'ext/php_pdo_sqlite.dll')

    # PHP needs Microsoft's C runtime, which a fresh Windows does not have, and
    # crashes with one older than the compiler it was built with (14.44).
    $candidates = @("$env:SystemRoot\System32\vcruntime140.dll")
    $vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
    if (Test-Path $vswhere) {
        $candidates += & $vswhere -products * -find 'VC\Redist\MSVC\*\x64\Microsoft.VC*.CRT\vcruntime140.dll'
    }
    $crt = Get-Item $candidates | Sort-Object { $_.VersionInfo.FileVersionRaw } | Select-Object -Last 1
    if ($crt.VersionInfo.FileVersionRaw -lt [version]'14.44') { throw "Visual C++ runtime 14.44 or newer is needed; found $($crt.VersionInfo.FileVersion)." }

    $source = [IO.Compression.ZipFile]::OpenRead((Resolve-Path $FrankenPhp))
    $target = [IO.Compression.ZipFile]::Open("$work\runtime.zip", 'Create')
    foreach ($name in $files) {
        $entry = $source.Entries | Where-Object { $_.FullName.Replace('\', '/') -eq $name }
        if (-not $entry) { throw "$name is missing from the FrankenPHP download." }
        $in = $entry.Open()
        $to = $target.CreateEntry("runtime/$name", 'Optimal').Open()
        $in.CopyTo($to); $to.Dispose(); $in.Dispose()
    }
    [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($target, $crt.FullName, 'runtime/vcruntime140.dll', 'Optimal') | Out-Null
    $source.Dispose()

    $source = [IO.Compression.ZipFile]::OpenRead((Resolve-Path $WebView2))
    foreach ($name in 'lib/net462/Microsoft.Web.WebView2.Core.dll', 'lib/net462/Microsoft.Web.WebView2.WinForms.dll', 'runtimes/win-x64/native/WebView2Loader.dll', 'LICENSE.txt') {
        $entry = $source.GetEntry($name)
        if (-not $entry) { throw "$name is missing from the WebView2 download." }
        $file = if ($name -eq 'LICENSE.txt') { 'webview2-license.txt' } else { $entry.Name }
        [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, "$work\$file")
        [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($target, "$work\$file", "runtime/$file", 'Optimal') | Out-Null
    }
    $target.Dispose(); $source.Dispose()

    $number = if ($Version -match '^(\d+\.\d+\.\d+)') { "$($Matches[1]).0" } else { '0.0.0.0' }
    Set-Content "$work\BuildInfo.cs" -Encoding UTF8 -Value @"
[assembly: System.Reflection.AssemblyVersion("$number")]
[assembly: System.Reflection.AssemblyFileVersion("$number")]
[assembly: System.Reflection.AssemblyInformationalVersion("$Version")]
namespace NowStream { static class BuildInfo { public const string Version = "$Version"; } }
"@

    $csc = "$env:SystemRoot\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    & $csc /nologo /target:winexe /platform:x64 /optimize+ "/out:$Out" `
        "/win32icon:$PSScriptRoot\..\..\public\favicon.ico" "/win32manifest:$PSScriptRoot\app.manifest" `
        "/resource:$work\runtime.zip,runtime.zip" "/resource:$(Resolve-Path $App),app.zip" `
        /reference:System.IO.Compression.dll /reference:System.IO.Compression.FileSystem.dll `
        "/reference:$work\Microsoft.Web.WebView2.Core.dll" "/reference:$work\Microsoft.Web.WebView2.WinForms.dll" `
        "$PSScriptRoot\Launcher.cs" "$PSScriptRoot\Setup.cs" "$PSScriptRoot\Window.cs" "$work\BuildInfo.cs"
    if ($LASTEXITCODE -ne 0) { throw 'The launcher did not compile.' }
    Get-Item $Out | Select-Object Name, Length
} finally {
    Remove-Item $work -Recurse -Force
}
