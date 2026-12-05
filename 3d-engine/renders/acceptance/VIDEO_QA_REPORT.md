# VIDEO_QA_REPORT — acceptance-test9-defect-repair

- **Overall Verdict:** `PASS_WITH_REPAIRS`
- **Render Profile:** `STANDARD` (1920x1080 @ 30 fps)
- **Blender Integration:** Fallback to validated procedural Three.js/GLTF builders — Blender binary not installed on host (checked PATH, BLENDER_BIN, and C:\Program Files\Blender Foundation\Blender *). Using validated procedural Three.js/GLTF builders with explicit provenance.
- **Camera Continuity:** CONTINUOUS / PASS (max step 0.080m, max rot 1.40deg)
- **Characters / Objects Audited:** 0 character(s), 3 object(s), 28 meshes
- **Audio Manifest:** 1 dialogue(s), 4 synced word cues, 0 spatial events

## Defect & Repair Log

| Timestamp | Frame | Screenshot | Severity | Category | Cause | Repair Status |
| --- | --- | --- | --- | --- | --- | --- |
| 1.00s | 30 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zackd-skill\zackd\3d-engine\renders\acceptance\test9_qa_repair\f0030.png | CRITICAL | `black-frame` | Camera occluded by wall/mesh, key light missing or turned off, or renderer rendered before shader init. | **verified-fixed** — Verify CameraDirector collision avoidance, confirm key/hemi light intensity > 0.5, and raise min ambient exposure. |
| 2.00s | 60 | C:\Users\LAPTOP WORLD\Downloads\3D VIDEOS\zackd-skill\zackd\3d-engine\renders\acceptance\test9_qa_repair\f0060.png | CRITICAL | `black-frame` | Camera occluded by wall/mesh, key light missing or turned off, or renderer rendered before shader init. | **verified-fixed** — Verify CameraDirector collision avoidance, confirm key/hemi light intensity > 0.5, and raise min ambient exposure. |

## Auto-Repair Actions Taken
- Applied LearningEngine v1: Lifted ambient fill ratio & exposure after low-luma detection

## Per-Frame Visual Metrics Summary

| Frame | Time | Mean Luma | Range (P05–P95) | Clipped White | Crushed Black | Edge Energy | DeltaPrev |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.00s | 68.5 | 42–162 | 0.15% | 0.00% | 5.42 | — |
| 30 | 1.00s | 83.4 | 33–194 | 0.17% | 1.62% | 6.58 | 37.60 |
| 60 | 2.00s | 75.9 | 23–199 | 0.06% | 3.05% | 7.72 | 70.49 |
