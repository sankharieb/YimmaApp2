param([ValidateSet('A','B')][string]$Profile='B',[int]$MaxSeconds=750,[string]$RunLabel='')
$ErrorActionPreference='Stop'
$adb=Join-Path $env:LOCALAPPDATA 'Android/Sdk/platform-tools/adb.exe'
if(!$RunLabel){$RunLabel=$Profile}
if($RunLabel -notmatch '^[AB][a-zA-Z0-9-]*$'){throw 'Invalid run label'}
$out=Join-Path $PSScriptRoot "../.tmp/illustrated-brush-review/device-$RunLabel"
New-Item -ItemType Directory -Force -Path $out | Out-Null
$started=Get-Date; $previous=''; $observations=@(); $sceneSeen=@{}; $complete=$false
while(((Get-Date)-$started).TotalSeconds -lt $MaxSeconds){
 & $adb shell uiautomator dump /sdcard/yimma-illustrated-qa.xml | Out-Null
 & $adb pull /sdcard/yimma-illustrated-qa.xml "$out/current-ui.xml" 2>$null | Out-Null
 [xml]$ui=Get-Content "$out/current-ui.xml" -Raw
 $nodes=@($ui.SelectNodes('//node') | Where-Object {$_.text -ne '' -or $_.'content-desc' -ne ''})
 $image=$nodes | Where-Object {$_.'content-desc' -like 'Storyboard expanded_*'} | Select-Object -First 1
 $scene=if($image){$image.'content-desc'}else{'no_story_image'}
 $text=($nodes | Where-Object {$_.text -ne ''} | ForEach-Object {$_.text}) -join ' | '
 if($observations.Count -eq 0 -and $RunLabel -like '*-full'){
  $expected=if($Profile -eq 'B'){'Hello, Sam.'}else{'Hello, Alex.'}
  if($text -notlike "*$expected*"){throw "Expected $Profile starting caption ($expected), observed: $text"}
 }
 $key="$scene|$text"
 if($key-ne$previous){
  $n=$observations.Count; $file=('state-{0:D3}'-f$n)
  $row=[ordered]@{time=(Get-Date).ToString('o');elapsedSeconds=[math]::Round(((Get-Date)-$started).TotalSeconds,2);scene=$scene;text=$text;imageBounds=if($image){$image.bounds}else{$null};screenshot="$file.png"}
  $observations+=$row
  Copy-Item -LiteralPath "$out/current-ui.xml" -Destination "$out/$file.xml"
  & $adb shell screencap -d 4627039422300187648 -p /sdcard/yimma-illustrated-qa.png
  & $adb pull /sdcard/yimma-illustrated-qa.png "$out/$file.png" 2>$null | Out-Null
  $observations | ConvertTo-Json -Depth 5 | Set-Content "$out/observations.json"
  if(!$sceneSeen.ContainsKey($scene)){$sceneSeen[$scene]=$true;Write-Output "[$Profile] $scene : $text"}
  $previous=$key
 }
 if($nodes | Where-Object {$_.text -eq 'Watch again'}){$complete=$true;break}
 if($nodes | Where-Object {$_.text -eq 'Voice unavailable. Try again or open My stories.'}){Write-Output "[$Profile] Voice failure";break}
 Start-Sleep -Seconds 2
}
& $adb logcat -d -v threadtime ReactNativeJS:V '*:S' | Set-Content "$out/native-log.txt"
[ordered]@{profile=$Profile;completed=$complete;distinctSceneStates=@($sceneSeen.Keys);observationCount=$observations.Count;started=$started.ToString('o');ended=(Get-Date).ToString('o')} | ConvertTo-Json -Depth 5 | Set-Content "$out/result.json"
Write-Output "[$Profile] completed=$complete; observed states=$($observations.Count)"
