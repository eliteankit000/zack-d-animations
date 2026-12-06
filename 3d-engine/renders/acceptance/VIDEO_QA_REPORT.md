# VIDEO_QA_REPORT — acceptance-test9-defect-repair

- **Overall Verdict:** `PASS_WITH_REPAIRS`
- **Render Profile:** `STANDARD` (1920x1080 @ 30 fps)
- **Asset Architecture:** Blender-free Three.js + GLB/GLTF + GLSL + FFmpeg (6 registered assets, primitivePlaceholders=0)
- **Camera Continuity:** CONTINUOUS / PASS (max step 0.080m, max rot 1.40deg)
- **Characters / Objects Audited:** 0 character(s), 3 object(s), 28 meshes
- **Audio Manifest:** 1 dialogue(s), 4 synced word cues, 0 spatial events

## Defect & Repair Log

| Timestamp | Frame | Screenshot | Severity | Category | Cause | Repair Status |
| --- | --- | --- | --- | --- | --- | --- |
| 0.00s | 0 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zack-d-animations\3d-engine\renders\acceptance\test9_qa_repair\f0000.png | CRITICAL | `black-frame` | Camera occluded by wall/mesh, key light missing or turned off, or renderer rendered before shader init. | **verified-fixed** — Verify CameraDirector collision avoidance, confirm key/hemi light intensity > 0.5, and raise min ambient exposure. |
| 0.00s | 0 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zack-d-animations\3d-engine\renders\acceptance\test9_qa_repair\f0000.png | CRITICAL | `flat-frame` | Camera pointing into blank backdrop with subject out of frustum or geometry missing. | **verified-fixed** — Inspect camera lookAt track vs subject world bounding box and ensure hero subject fills central frustum. |
| 1.00s | 30 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zack-d-animations\3d-engine\renders\acceptance\test9_qa_repair\f0030.png | CRITICAL | `black-frame` | Camera occluded by wall/mesh, key light missing or turned off, or renderer rendered before shader init. | **verified-fixed** — Verify CameraDirector collision avoidance, confirm key/hemi light intensity > 0.5, and raise min ambient exposure. |
| 1.00s | 30 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zack-d-animations\3d-engine\renders\acceptance\test9_qa_repair\f0030.png | CRITICAL | `flat-frame` | Camera pointing into blank backdrop with subject out of frustum or geometry missing. | **verified-fixed** — Inspect camera lookAt track vs subject world bounding box and ensure hero subject fills central frustum. |
| 2.00s | 60 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zack-d-animations\3d-engine\renders\acceptance\test9_qa_repair\f0060.png | CRITICAL | `black-frame` | Camera occluded by wall/mesh, key light missing or turned off, or renderer rendered before shader init. | **verified-fixed** — Verify CameraDirector collision avoidance, confirm key/hemi light intensity > 0.5, and raise min ambient exposure. |
| 2.00s | 60 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zack-d-animations\3d-engine\renders\acceptance\test9_qa_repair\f0060.png | CRITICAL | `flat-frame` | Camera pointing into blank backdrop with subject out of frustum or geometry missing. | **verified-fixed** — Inspect camera lookAt track vs subject world bounding box and ensure hero subject fills central frustum. |

## Auto-Repair Actions Taken
- Applied LearningEngine v2: Lifted ambient fill ratio & exposure after low-luma detection

## Per-Frame Visual Metrics Summary

| Frame | Time | Mean Luma | Range (P05–P95) | Clipped White | Crushed Black | Edge Energy | DeltaPrev |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.00s | 81.7 | 25–126 | 0.09% | 0.10% | 5.87 | — |
| 30 | 1.00s | 82.8 | 37–135 | 0.30% | 1.49% | 6.48 | 30.09 |
| 60 | 2.00s | 77.7 | 29–138 | 0.22% | 2.03% | 6.45 | 26.39 |
