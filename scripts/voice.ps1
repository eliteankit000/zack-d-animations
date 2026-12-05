# Narration + word timing for a project: script.json -> data\narration.wav, lines.json, words.json.
#   powershell -File voice.ps1 -Project "<skill folder>\projects\<name>"
# Local Kokoro voice (am_michael by default, set in script.json) + local faster-whisper word timing. Free, no API.
param([Parameter(Mandatory)][string]$Project)

$VenvPy = Join-Path (Split-Path $PSScriptRoot -Parent) ".venv-audio\Scripts\python.exe"
$Py = if (Test-Path $VenvPy) { $VenvPy } else { "python" }

# Kokoro model files live in %USERPROFILE%\.faceless-shorts\kokoro (or set $env:FACELESS_HOME); run voice.py --download once
# strip a UTF-8 BOM if PowerShell added one (json.loads would fail)
& $Py -c "import sys;p=sys.argv[1];b=open(p,'rb').read();open(p,'wb').write(b.lstrip(b'\xef\xbb\xbf'))" "$Project\script.json"
& $Py "$PSScriptRoot\voice.py" $Project; if (-not $?) { throw 'voice.py failed' }
& $Py "$PSScriptRoot\words.py" $Project; if (-not $?) { throw 'words.py failed' }
& $Py -c "import json,sys;d=json.load(open(sys.argv[1]));print('DURATION %.2f s' % d['duration'])" "$Project\data\lines.json"
