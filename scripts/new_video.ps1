# Start a new ZackD video project from the engine template.
#   powershell -File new_video.ps1 -Name brain-freeze
# Creates <skill folder>\projects\<Name> (engine copy + junction to the shared assets).
param([Parameter(Mandatory)][string]$Name)
$Z = Split-Path $PSScriptRoot -Parent
$eng = "$Z\engine"; $p = "$Z\projects\$Name"
if (Test-Path $p) { throw "project already exists: $p (pick another name or delete it yourself)" }
New-Item -ItemType Directory $p | Out-Null
foreach ($d in @('fonts', 'src', 'tools', 'vendor', 'index.html', 'script.json')) { Copy-Item "$eng\$d" "$p\$d" -Recurse }
New-Item -ItemType Directory "$p\data", "$p\renders", "$p\review" | Out-Null
cmd /c mklink /J "$p\assets" "$Z\assets\shared" | Out-Null
Write-Output "NEW PROJECT $p"
Write-Output "Next: write script.json, then scripts\voice.ps1 -Project `"$p`", then rewrite src\shots.js"
