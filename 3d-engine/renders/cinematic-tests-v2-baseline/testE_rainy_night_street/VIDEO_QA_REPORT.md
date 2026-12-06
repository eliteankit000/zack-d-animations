# VIDEO_QA_REPORT — testE_rainy_night_street

- **Overall Verdict:** `PASS`
- **Render Profile:** `STANDARD` (1920x1080 @ 30 fps)
- **Asset Architecture:** Blender-free Three.js + RPM GLB + PolyHaven + Specialized Parametric (51 registered assets, primitivePlaceholders=0)
- **Camera Continuity:** CONTINUOUS / PASS (max step 0.250m, max rot 5.00deg)
- **Characters / Objects Audited:** 1 character(s), 6 object(s), 179 meshes
- **Audio Manifest:** 1 dialogue(s), 11 synced word cues, 0 spatial events

## Defect & Repair Log

| Timestamp | Frame | Screenshot | Severity | Category | Cause | Repair Status |
| --- | --- | --- | --- | --- | --- | --- |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |
| 0.00s | 0 | — | MINOR | `geometry-or-uv` | Flat unlit material bypasses PBR lighting & shadows. | **detected** — Replace with PBRMaterialEngine MeshPhysicalMaterial preset. |

## Per-Frame Visual Metrics Summary

| Frame | Time | Mean Luma | Range (P05–P95) | Clipped White | Crushed Black | Edge Energy | DeltaPrev |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 0 | 0.00s | 60.8 | 17–204 | 0.06% | 1.10% | 7.82 | — |
| 30 | 1.00s | 56.9 | 7–212 | 0.07% | 5.43% | 9.48 | 17.20 |
| 60 | 2.00s | 57.2 | 15–209 | 0.04% | 2.05% | 10.63 | 17.11 |
| 90 | 3.00s | 61.9 | 17–164 | 0.86% | 2.14% | 6.57 | 41.14 |
| 120 | 4.00s | 72.0 | 26–233 | 0.00% | 2.35% | 6.32 | 37.73 |
| 150 | 5.00s | 68.9 | 1–233 | 0.22% | 12.72% | 7.22 | 48.67 |
| 180 | 6.00s | 93.8 | 1–241 | 0.00% | 8.67% | 6.72 | 75.49 |
| 210 | 7.00s | 55.1 | 0–144 | 0.06% | 12.52% | 9.17 | 77.94 |
| 239 | 7.97s | 55.9 | 0–141 | 0.06% | 10.12% | 8.98 | 15.79 |
