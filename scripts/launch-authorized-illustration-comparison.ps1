# Run manually from a standalone Windows PowerShell/Terminal, outside ChatGPT.
# No application termination, RAM polling, retries, downloads or model changes.
$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$results = Join-Path $repo 'data/local-visual-runtime/bounded-plus-v1/first-illustration-comparison-v1'
$python = Join-Path $repo '.venv-yimma-control-probe/Scripts/python.exe'
$runner = Join-Path $repo 'python/local-visual-runtime/first_illustration_comparison.py'
$renderer = Join-Path $repo 'python/local-visual-runtime/render_comparison_results.py'
$lock = $null
$logFolder = $null
try {
    if (!(Test-Path -LiteralPath $python) -or !(Test-Path -LiteralPath $results)) { throw 'Existing runtime or prepared comparison package is missing.' }
    # An exclusive lock prevents two manually launched copies running together.
    $lockPath = Join-Path $results 'manual-launch.lock'
    $lock = [System.IO.File]::Open($lockPath, [System.IO.FileMode]::OpenOrCreate, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
    $launchId = (Get-Date -Format 'yyyyMMdd-HHmmss') + '-' + ([guid]::NewGuid().ToString('N').Substring(0, 6))
    $logFolder = Join-Path $results ('manual-launch-' + $launchId)
    New-Item -ItemType Directory -Path $logFolder | Out-Null
    $statusPath = Join-Path $logFolder 'launcher-status.json'
    $status = [ordered]@{status='waiting_30_seconds'; launchedAtUtc=[DateTime]::UtcNow.ToString('o'); graceSeconds=30; ramGateChecks=0; automaticRetries=0; paidCalls=0; downloads=0; episodeChanges=0}
    $status | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $statusPath -Encoding UTF8
    Write-Host 'Waiting 30 seconds. You may now close ChatGPT and unused windows. Keep this standalone terminal open.'
    Write-Host "Logs: $logFolder"
    Start-Sleep -Seconds 30
    # The existing runner performs ONE launch RAM check before model work.
    # Its supervisors retain ongoing safety monitoring and per-stage gates.
    $status.status = 'running_existing_comparison'
    $status | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $statusPath -Encoding UTF8
    $arguments = '"' + $runner + '" --resume-preflight'
    $invocationStarted = ([DateTime]::UtcNow - [DateTime]::SpecifyKind([DateTime]'1970-01-01', [DateTimeKind]::Utc)).TotalSeconds
    $process = Start-Process -FilePath $python -ArgumentList $arguments -WorkingDirectory $repo -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logFolder 'comparison.stdout.log') -RedirectStandardError (Join-Path $logFolder 'comparison.stderr.log')
    $null = $process.Handle
    $process.WaitForExit()
    $status.comparisonExitCode = $process.ExitCode
    $gatePath = Join-Path $results 'launch-preflight.json'
    if (Test-Path -LiteralPath $gatePath) {
        $gate = Get-Content -LiteralPath $gatePath -Raw | ConvertFrom-Json
        if ($gate.checkedAtUnixSeconds -ge $invocationStarted) {
            $status.ramGateChecks = 1
            $status.availableRamBytes = $gate.availableBytes
            $status.shortfallBytes = $gate.shortfallBytes
            $status.status = if (!$gate.passes) {'ram_shortfall_exit'} elseif ($process.ExitCode -eq 0) {'comparison_finished'} else {'comparison_failed_stop'}
        } else { $status.status = 'comparison_refused_before_ram_gate' }
    } else { $status.status = 'comparison_refused_before_ram_gate' }
    # Rendering saved logs/images does not load models or generate anything.
    $renderArguments = '"' + $renderer + '"'
    $render = Start-Process -FilePath $python -ArgumentList $renderArguments -WorkingDirectory $repo -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logFolder 'report.stdout.log') -RedirectStandardError (Join-Path $logFolder 'report.stderr.log')
    $null = $render.Handle
    $render.WaitForExit()
    $status.reportExitCode = $render.ExitCode
    $status.finishedAtUtc = [DateTime]::UtcNow.ToString('o')
    $status | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $statusPath -Encoding UTF8
    Write-Host "Outcome: $($status.status)"
    if ($status.status -eq 'ram_shortfall_exit') { Write-Host ('RAM shortfall: {0:N3} GiB. Exiting without a model worker.' -f ($status.shortfallBytes / 1GB)) }
    Write-Host "Open saved results: $(Join-Path $results 'review.html')"
    Write-Host "Logs: $logFolder"
} catch {
    if ($logFolder) { $_.ToString() | Set-Content -LiteralPath (Join-Path $logFolder 'launcher-error.txt') -Encoding UTF8 }
    Write-Error $_
} finally {
    if ($lock) { $lock.Dispose() }
}
