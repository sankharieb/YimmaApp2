param(
  [string]$PythonPath = "",
  [string]$VenvPath = ".venv-yimma-visual"
)

$ErrorActionPreference = "Stop"

$projectRoot = Split-Path -Parent $PSScriptRoot
$resolvedVenvPath = Join-Path $projectRoot $VenvPath
$requirementsDir = Join-Path $projectRoot "requirements"
$manifestPath = Join-Path $requirementsDir "local-visual-runtime.txt"

if (-not $PythonPath) {
  $candidate = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
  if (Test-Path $candidate) {
    $PythonPath = $candidate
  } else {
    throw "No Python path provided and bundled Codex Python was not found."
  }
}

if (-not (Test-Path $PythonPath)) {
  throw "Python executable not found at $PythonPath"
}

if (-not (Test-Path $resolvedVenvPath)) {
  & $PythonPath -m venv $resolvedVenvPath
}

$venvPython = Join-Path $resolvedVenvPath "Scripts\python.exe"
if (-not (Test-Path $venvPython)) {
  throw "Virtual environment Python missing at $venvPython"
}

& $venvPython -m pip install --upgrade pip
& $venvPython -m pip install openvino optimum-intel "diffusers<0.36" "transformers<5" "huggingface_hub<1.0" "safetensors<0.8" pillow

New-Item -ItemType Directory -Force -Path $requirementsDir | Out-Null
& $venvPython -m pip freeze | Sort-Object | Set-Content -Path $manifestPath -Encoding UTF8

Write-Host "YIMMA local visual runtime environment ready."
Write-Host "Venv: $resolvedVenvPath"
Write-Host "Manifest: $manifestPath"
