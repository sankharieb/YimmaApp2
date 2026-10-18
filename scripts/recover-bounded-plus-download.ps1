$ErrorActionPreference='Stop'
$root=(Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$folder=Join-Path $root 'data/local-visual-runtime/bounded-plus-v1'
$url='https://huggingface.co/h94/IP-Adapter/resolve/018e402774aeeddd60609b4ecdb7e298259dc729/models/ip-adapter-plus_sd15.bin'
$expected='1cb77fc0613369b66be1531cc452b823a4af7d87ee56956000a69fc39e3817ba'
$target=Join-Path $folder 'ip-adapter-plus_sd15.bin'
$partial=Join-Path $folder 'ip-adapter-plus_sd15.recovery.partial'
$record=[ordered]@{url=$url; expectedSha256=$expected; expectedBytes=158033179; maxAttempts=3; attempts=@(); status='pending'; paidCalls=0; additionalModels=0}
if(Test-Path -LiteralPath $target){
  if((Get-FileHash -LiteralPath $target).Hash.ToLowerInvariant() -ne $expected){throw 'Retained model hash mismatch; stop without loading or overwriting'}
  $record.status='verified_retained'
} else {
  for($attempt=1;$attempt -le 3;$attempt++){
    $timer=[System.Diagnostics.Stopwatch]::StartNew()
    & curl.exe --silent --show-error --fail --location --noproxy '*' --connect-timeout 15 --max-time 180 --max-filesize 170000000 --output $partial $url
    $exit=$LASTEXITCODE
    $timer.Stop()
    $bytes=if(Test-Path -LiteralPath $partial){(Get-Item -LiteralPath $partial).Length}else{0}
    $record.attempts+=@{attempt=$attempt;exitCode=$exit;bytes=$bytes;seconds=[math]::Round($timer.Elapsed.TotalSeconds,3)}
    if($exit -eq 0){
      $hash=(Get-FileHash -LiteralPath $partial).Hash.ToLowerInvariant()
      if($hash -ne $expected -or $bytes -ne 158033179){$record.status='integrity_failed_stop';break}
      Move-Item -LiteralPath $partial -Destination $target
      $record.status='downloaded_integrity_verified';$record.sha256=$hash;$record.bytes=$bytes
      break
    }
    $record.status='connection_failed'
    if($attempt -lt 3){Start-Sleep -Seconds 2}
  }
}
$record|ConvertTo-Json -Depth 8|Set-Content (Join-Path $folder 'download-recovery.json') -Encoding utf8
$record|ConvertTo-Json -Depth 8|Write-Output
if($record.status -notin @('downloaded_integrity_verified','verified_retained')){exit 1}
