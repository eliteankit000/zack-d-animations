# One-time setup after unzipping the zackd skill (Windows).
#   powershell -ExecutionPolicy Bypass -File setup.ps1
# 1) links engine\assets and demo\*\assets to the shared assets folder
# 2) checks Node, Chrome, ffmpeg and Python, and installs the Python packages
# 3) downloads the free local Kokoro voice (~340 MB, once)
$Z = $PSScriptRoot
$shared = "$Z\assets\shared"
foreach ($p in @("$Z\engine") + (Get-ChildItem "$Z\demo" -Directory | ForEach-Object FullName)) {
  if (-not (Test-Path "$p\assets")) { cmd /c mklink /J "$p\assets" "$shared" | Out-Null; Write-Output "linked $p\assets" }
}
New-Item -ItemType Directory -Force "$Z\projects" | Out-Null
foreach ($d in 'demo\coffee', 'demo\sugar') { New-Item -ItemType Directory -Force "$Z\$d\review", "$Z\$d\renders" | Out-Null }

$ok = $true
if (-not (Get-Command node -EA SilentlyContinue)) { Write-Output 'MISSING Node.js 22+  -> winget install OpenJS.NodeJS'; $ok = $false }
if (-not (Get-Command ffmpeg -EA SilentlyContinue)) { Write-Output 'MISSING ffmpeg       -> winget install Gyan.FFmpeg'; $ok = $false }
if (-not (Get-Command python -EA SilentlyContinue)) { Write-Output 'MISSING Python 3.10+ -> winget install Python.Python.3.12'; $ok = $false }
if (-not ((Test-Path 'C:\Program Files\Google\Chrome\Application\chrome.exe') -or (Test-Path 'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe') -or $env:CHROME)) {
  Write-Output 'MISSING Google Chrome -> winget install Google.Chrome'; $ok = $false }
if (-not $ok) { Write-Output 'Install the missing tools, open a NEW terminal, and run setup.ps1 again.'; exit 1 }

python -m pip install --quiet kokoro-onnx faster-whisper numpy scipy soundfile
python "$Z\scripts\voice.py" --download
Write-Output 'SETUP OK - open Claude Code and say: "use the zackd skill to make a video about <topic>"'
