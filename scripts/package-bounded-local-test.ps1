$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$out = Join-Path $root 'data/local-visual-runtime/bounded-plus-v1'
$protected = @{
  'docs/moon-garden-approved-source.json' = '8d0b36e9537a80798735c417e6c62cb36ecfa186be6e1b1114c91e9b71024768'
  '.tmp/motorola-qa/current.bundle' = '7da56cc117d834fb186e832ad4e6f77fd9a3df67e1006e25b2f5c0d309cd66d0'
  '.tmp/pre-expanded-device.bundle' = '656ee094bb0f87d15cd11ef670361f82d1b91c6585b3fb223de56d26cdbc5622'
  '.tmp/illustrated-brush-review/review-voice-recovery-v3.bundle' = 'cd0c13d17f0397006752975cad7f0285414777d0676f17ae9399b437bf0f5efb'
  '.tmp/approved-panels/review-v4-final.bundle' = '7849f40a01ab563887c71ab0ab93650a5f62eb15e89e1981dec02d3dbc70e246'
}
$verified = foreach ($p in $protected.Keys) {
  $hash = (Get-FileHash -LiteralPath (Join-Path $root $p) -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($hash -ne $protected[$p]) { throw "Protected hash changed: $p" }
  @{path=$p; sha256=$hash; unchanged=$true}
}
$catalog = Get-Content (Join-Path $root 'data/care-episodes/brush-panel-library-v1/catalog.json') -Raw | ConvertFrom-Json
$imageCount = 0
foreach ($entry in $catalog.assets.PSObject.Properties) {
  $asset = $entry.Value
  foreach ($p in @($asset.sourceFile, ('data/care-episodes/brush-panel-library-v1/' + $asset.file))) {
    if ((Get-FileHash -LiteralPath (Join-Path $root $p)).Hash.ToLowerInvariant() -ne $asset.sha256) { throw "Artwork changed: $p" }
  }
  $imageCount++
}
$ledger = Get-Content (Join-Path $out 'attempt-ledger.json') -Raw | ConvertFrom-Json
$result = [ordered]@{
  status='stopped_before_model_execution'; generatedStills=0; modelDownloadsCompleted=0
  actualGenerationAttempts=0; furtherAttemptsRun=$false
  downloadBlocker='Authorized pinned URL failed before receiving bytes: WinError 10054, connection forcibly closed. Initial inherited proxy also refused connection (10061). No weight file retained.'
  executionBlocker=$ledger.attempts[0].error
  preflightRuntimeSeconds=$ledger.attempts[0].runtimeSeconds
  peakModelMemoryBytes=$null
  peakMemoryExplanation='Model stages never ran; no model peak measurement exists. Available system memory at the stopped preflight was 4912631808 bytes, below the 8589934592-byte start budget.'
  implementation='Staged reference, text, denoise, decode and safety workers implemented; offline guard checks passed. Model execution and visible reference conditioning are unverified.'
  assessment=@{identity='Not assessable: no candidate'; style='Not assessable: no candidate'; anatomy='Not assessable: no candidate'; handTool='Not assessable: no candidate'; teachingClarity='Not assessable: no candidate'; continuity='Not assessable: no candidate'}
  minimumRemedy='At least 8 GiB free system RAM and working HTTPS access to the single authorized pinned file. No automatic retry; stopped ledger retained.'
  preservation=@{protectedFiles=$verified; originalAndImportedArtworkHashesVerified=$imageCount; deviceChanges=0; realLearnerWrites=0; paidCalls=0; narrationChanges=0}
}
$result | ConvertTo-Json -Depth 10 | Set-Content (Join-Path $out 'trial-result.json') -Encoding utf8
$html = @'
<!doctype html><html lang="en"><meta charset="utf-8"><title>Bounded local illustration test — stopped</title>
<style>body{font:17px system-ui;margin:30px;max-width:1100px;background:#f5f7fa;color:#172433}h1{font-size:27px}.grid{display:grid;grid-template-columns:1fr 1fr 1fr;gap:20px}figure{margin:0;background:white;padding:15px;border:1px solid #bcc8d3}img{max-width:100%;max-height:620px;object-fit:contain}.absent{min-height:390px;display:flex;align-items:center;justify-content:center;border:2px dashed #a6afb9;padding:20px}code{overflow-wrap:anywhere}a{color:#18549a}</style>
<h1>Bounded local illustration test: stopped before generation</h1>
<p><strong>Zero generated stills.</strong> No visual conditioning verdict is possible. The approved reference below is original artwork, not a generated result.</p>
<div class="grid"><figure><img src="../../care-episodes/brush-panel-library-v1/images/K1.png" alt="Approved K1 reference"><figcaption>Approved K1: friend, Yimma and established style. Its action is not a library-book demonstration.</figcaption></figure>
<figure><h2>Scale 0 / seed 42</h2><div class="absent">No candidate: first memory preflight stopped before model loading.</div></figure>
<figure><h2>Scale .65 / seed 42</h2><div class="absent">Not run. Conditioning comparison and remaining four stills withheld.</div></figure></div>
<p>Start guard: <code>MEMORY_START_BLOCKED: available=4912631808, required=8589934592</code> (4.58 GiB free / 8 GiB required). Pinned model download also failed before bytes: Windows connection error 10054. No additional model downloads were made.</p>
<p>Preflight runtime: 0.0 seconds as recorded by the ledger. Model runtime and peak memory: unavailable because model stages never executed.</p>
<p>Identity, style, anatomy, hand/tool relationships, teaching clarity and continuity are all <strong>not assessable without outputs</strong>. The implementation exists; executable generation and effective conditioning are not demonstrated.</p>
<p><a href="trial-result.json">Exact result and preservation hashes</a> · <a href="attempt-ledger.json">Stopped ledger</a> · <a href="comparison-0-request.json">Scale 0 request</a> · <a href="comparison-065-request.json">Scale .65 request</a> · <a href="../../care-episodes/library-book-knowledge-review-v1/review.html">Actual library-book draft</a></p>
<p>Smallest remedy: free at least 8 GiB RAM and restore HTTPS access to the single authorized pinned file. No retry is scheduled. No integration, device change or child release occurred.</p>
</html>
'@
$html | Set-Content (Join-Path $out 'comparison.html') -Encoding utf8
Write-Output "Protected files verified: $($verified.Count); original and imported artwork verified: $imageCount; comparison package written."
