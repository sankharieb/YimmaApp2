param([int]$Port = 8095)
$ErrorActionPreference = 'Stop'
$taskRoot = Split-Path $PSScriptRoot -Parent
Set-Location -LiteralPath $taskRoot
$taskAdb = Join-Path $env:LOCALAPPDATA 'Android/Sdk/platform-tools/adb.exe'
if (!(Test-Path -LiteralPath $taskAdb)) { throw 'Android platform-tools adb is unavailable.' }
& $taskAdb get-state
if ($LASTEXITCODE -ne 0) { throw 'Connect the Motorola before starting its preview.' }
New-Item -ItemType Directory -Force -Path '.tmp/motorola-qa' | Out-Null
# Preserve the original recovery snapshot; never replace it with a later test bundle.
& $taskAdb shell run-as com.michelbeit.yimmaapp2yms87ai1fxzcrwycekuo test -f files/BridgelessReactNativeDevBundle.before-expanded-20261002.js
if ($LASTEXITCODE -ne 0) { throw 'Original recovery bundle is missing. Preserve the currently working bundle before updating.' }
& node node_modules/expo/bin/cli export:embed --platform android --dev true --entry-file node_modules/expo-router/entry.js --bundle-output .tmp/motorola-qa/current.bundle
if ($LASTEXITCODE -ne 0) { throw 'Bundle export failed; device was not changed.' }
& $taskAdb reverse tcp:8081 "tcp:$Port"
if ($LASTEXITCODE -ne 0) { throw 'ADB reverse failed; device was not restarted.' }
Write-Output 'After the server reports ready, restart the app or select Reload in its developer menu.'
& node scripts/serve-motorola-care-preview.js .tmp/motorola-qa/current.bundle $Port
