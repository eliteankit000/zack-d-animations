# Check / preview / render a ZackD or Universal 3D Engine project.
#   powershell -File build.ps1 -Project <dir> -Step check     boot + list shots and captions (must say CHECK OK)
#   powershell -File build.ps1 -Project <dir> -Step sheet     review\sheet.jpg (a frame every 0.5 s) — LOOK AT IT
#   powershell -File build.ps1 -Project <dir> -Step frames -Times "4.2,8.5"   full-size frames in review\f
#   powershell -File build.ps1 -Project <dir> -Step video [-Profile STANDARD|HIGH|ULTRA|MASTER]
#   powershell -File build.ps1 -Project <dir> -Step qa        run universal 3d-engine TypeScript check & QA validation
param(
  [Parameter(Mandatory)][string]$Project,
  [ValidateSet('check', 'sheet', 'frames', 'video', 'qa')][string]$Step = 'check',
  [string]$Times = '1,5,10',
  [ValidateSet('STANDARD', 'HIGH', 'ULTRA', 'MASTER')][string]$Profile = 'STANDARD'
)
$name = Split-Path $Project -Leaf
$VenvPy = Join-Path (Split-Path $PSScriptRoot -Parent) ".venv-audio\Scripts\python.exe"
$Py = if (Test-Path $VenvPy) { $VenvPy } else { "python" }
$EngineRoot = Join-Path (Split-Path $PSScriptRoot -Parent) "3d-engine"

$ProfileArg = if ($PSBoundParameters.ContainsKey('Profile')) { "--profile=$Profile" } else { "" }

Push-Location $Project
try {
  switch ($Step) {
    'check' { if ($ProfileArg) { node tools/capture.mjs check $ProfileArg } else { node tools/capture.mjs check } }
    'sheet' { if ($ProfileArg) { node tools/capture.mjs sheet review/sheet.jpg 0.5 10 $ProfileArg } else { node tools/capture.mjs sheet review/sheet.jpg 0.5 10 } }
    'frames' { if ($ProfileArg) { node tools/capture.mjs frames review/f $Times $ProfileArg } else { node tools/capture.mjs frames review/f $Times } }
    'video' {
      node tools/capture.mjs cues
      if (Test-Path "tools/mix.py") { & $Py tools/mix.py . }
      if ($ProfileArg) { node tools/capture.mjs video "renders/$name.mp4" $ProfileArg } else { node tools/capture.mjs video "renders/$name.mp4" }
      ffmpeg -v error -y -ss 0.6 -i "renders/$name.mp4" -frames:v 1 -q:v 2 renders/cover.jpg
      Write-Output "VIDEO $Project\renders\$name.mp4"
    }
    'qa' {
      Push-Location $EngineRoot
      try {
        npm run typecheck
        npm test
      } finally { Pop-Location }
    }
  }
} finally { Pop-Location }
