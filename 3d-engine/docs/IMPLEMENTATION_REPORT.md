# IMPLEMENTATION_REPORT.md

## Executive Summary

Upgraded `zack-d-animations/3d-engine` from its baseline `checkpoint/pre-cinematic-upgrade` (`f3aafc6`) into a Blender-free, deterministic, script-driven 3D film direction engine, and verified all five real 1080p narrative productions (`testA_restaurant` through `testE_rainy_night_street`), the 11-test engine acceptance suite (including 4K MP4 and 8K tiled seam verification), unit tests, TypeScript check, and deterministic Remotion frame captures.

---

## 1. Verified Implemented Systems

### Automated Unit & Type Checks (Latest Run After All Code Edits)
- `npm run typecheck` (`tsc --noEmit`): **PASS** (`0` errors)
- `npm test` (`vitest run`): **PASS** — `5` test files (`cinematic.upgrade.test.ts` 4 tests, `physics.camera.adapters.test.ts` 4 tests, `characters.and.objects.test.ts` 3 tests, `qa.and.learning.test.ts` 3 tests, `core.determinism.test.ts` 4 tests), **`18 passed (18)`** in `22.74s`
- `npm run build` (`node scripts/build.mjs`): **PASS**

### Five Script-Driven Cinematic Test Productions (`1920x1080 @ 30fps` MP4 + `mix.wav` Audio + Contact Sheets + `VIDEO_QA_REPORT.md`)

All 5 productions rendered cleanly via `3d-engine/scripts/render-cinematic-tests.mjs` + `scripts/cinematic_mix.py`, passed `ContinuityValidator`, `AssetValidator` (`primitivePlaceholders=0`), and `VisualInspector`, and had their `*_sheet.jpg` contact sheets and PNG keyframes visually inspected:

| ID | Script Prompt | Duration / Frames | Audio Sync | QA Verdict & Visual Metrics |
| --- | --- | --- | --- | --- |
| `testA_restaurant` | *"A man is eating food in a restaurant."* | 8.0s / 240f (`187.3s`) | Kokoro TTS + Whisper (`8` words) + restaurant ambience | **`PASS`**, `0` defects (`Mean Luma 117.6–157.7`, `Clipped White <= 1.82%`, `4` chars, `11` props, `110` meshes) |
| `testB_police_arrest` | *"A Polish police officer catches a man."* | 8.0s / 240f (`196.6s`) | Kokoro TTS + Whisper (`7` words) + street ambience | **`PASS`**, `0` defects (`Mean Luma 76.9–105.8`, `Clipped White <= 3.57%`, `3` chars, `4` props, `142` meshes) |
| `testC_emotional_conversation` | *"A frightened man tells another person what happened."* | 8.0s / 240f (`155.8s`) | Kokoro TTS + Whisper (`8` words) + home ambience | **`PASS`**, `0` defects (`Mean Luma 157.4–190.1`, `Clipped White <= 0.36%`, `2` chars, `3` props, `49` meshes) |
| `testD_vehicle_interaction` | *"A man enters a car and drives away."* | 9.0s / 270f (`185.6s`) | Kokoro TTS + Whisper (`8` words) + street ambience | **`PASS`**, `0` defects (`Mean Luma 65.1–111.9`, `Clipped White <= 2.26%`, `1` char, `3` props, `114` meshes) |
| `testE_rainy_night_street` | *"A man walks alone through a rainy city street at night."* | 8.0s / 240f (`172.3s`) | Kokoro TTS + Whisper (`11` words) + rain ambience | **`PASS`**, `0` defects (`Mean Luma 55.1–93.8`, `Clipped White <= 0.86%`, `1` char, `6` props, `179` meshes) |

### Key Before/After Visual Defects Found & Fixed During Render Verification
1. **`testA_restaurant`:** Initial render scored `FAIL` (`Mean Luma 234`, `35% Clipped White`, `7` bloom defects) because `createVesselGeometry(0.145, 0.026, 0.008, 32)` passed `32` as `neckScale`, expanding the ceramic plate to `9.28m` diameter. Replaced with explicit `0.29m` `LatheGeometry` plate profile, reduced steam spheres (`0.025m -> 0.01m`, `opacity 0.055`), balanced pendant lighting, framed the interior window with mullions, and aligned the fork grip to finger proximal bones (`RightHandMiddle`/`Index`). Re-render passed with `0` defects.
2. **`testB_police_arrest`:** First render crashed on `ReportGenerator` (`d.timestampSec` stripped in `harness.ts`), rendered pale grey fabric because `PBRMaterialEngine`'s `fabric` preset applied bright `#EAE6E0` sheen (`0.65`) onto dark `#0D1B36` navy, positioned the cap visor at eye level with hair poking through, illuminated daytime windows like white lightboxes, and duplicated `_aged` PolyHaven hydrants. Fixed `harness.ts`/`ReportGenerator.ts`, set `sheen: 0.04` dark Granat navy, switched officer to fitted `rpm_char_5.glb` with raised cap brow placement, hid `_aged` duplicate meshes, darkened daytime windows, and adjusted two-shot framing so officer and suspect stand clearly side-by-side making arm contact. Re-render passed with `0` defects.
3. **`testC_emotional_conversation`:** Initial render had `1` `excessive-bloom-or-exposure` defect (`Clipped White 14.04%` in frame 90) from an unmullioned bright interior `-X` wall window behind the speaker. Replaced with muted frosted twilight glass + wood mullions and `#C8CED6` speaker top albedo, cutting clipped white to `<= 0.36%` (`PASS`, `0` defects).
4. **`testD_vehicle_interaction`:** First visual check caught inward driver-door swing (`-1.16 rad` intersecting the seat), premature steering grip before door closure, sneakers dipping below floorpan (`groundY: 0`), checkerboard glass normal glare, high fabric seat sheen, and streetlamp pole crossing the dolly shot. Fixed outward `+0.78 rad` door pivot, `groundY: 0.43` footwell clearance, clean tinted glass material, softer car clearcoat (`0.16`), and relocated streetlamp (`[-6.2, 0, -9.2]`). Re-render passed cleanly.
5. **`testE_rainy_night_street`:** First visual check caught black boxcar placeholders in `addDistantTrafficCar`, foreground streetlamp pole bisecting the walker in frame 120, and wet-plastic shirt specular highlight (`roughness: 0.42`). Upgraded traffic cars to multi-part sedans, alternated curb streetlamps away from the camera pass, adjusted coat roughness (`0.65`) and night hemisphere fill (`0.58`), passing with `0` defects.

### General Engine Acceptance & Remotion Verification
- **`3d-engine/scripts/run-acceptance-tests.mjs` (`11/11 PASS`, `Browser errors: 0`):**
  - Out-of-order RGBA determinism (`Test 7`): `sha256=d859e80b92e0e566... match=true`
  - 4K ULTRA `3840x2160@30/1` (`Test 8`): `ffprobe` verified, elapsed `81.7s`, `clamp=none`
  - Defect injection & `LearningEngine` repair (`Test 9`): `detectedBad=6 (black-frame)`, `repairedPass=true`
  - Strictly audited GLB gate + Hardware-aware 8K `7680x4320` 4x4 tiled render seam audit (`Test 11`): `glbPassed=true`, `meshes=44`, `seamMax=1.95 luma`
- **Remotion Single-Frame Determinism:**
  - `npx remotion still remotion/index.ts UniversalWorld1080p ... --frame=45` rendered twice with matching SHA-256 (`7a57b5b483952b48`).

---

## 2. Documented Approximations, Failed Checks & Untested Items

1. **Polish Police (`Policja`) Insignia Approximation (Honest Limitation):**
   - `ScriptSemanticAnalyzer` and `CinematicPropsAndWardrobe` implement verified Granat dark navy (`#0D1B36`), silver reflective striping, bold `"POLICJA"` chest/back patches, duty belt gear, and a silver shield cap crest (`policja_cap_crest_approx`) using a **documented geometric emblem approximation**, without fabricating or scanning an official coat-of-arms eagle bitmap.
2. **Legacy v2 `demo/coffee` Check Failed (Missing External Asset):**
   - `node demo/coffee/tools/capture.mjs check` exited with code `1` (`fetch for "http://127.0.0.1:64123/assets/models/hero_male.glb" responded with 404: Not Found`) because legacy Mixamo/Meshy demo GLBs are not checked into `demo/coffee/assets/`. Legacy `v2` code and `scripts/build.ps1` were preserved intact (with `scripts/build.ps1` updated to forward `--profile` only when explicitly passed).
3. **Skipped Remote Asset (`pine_tree_01`):**
   - `fetch-assets.mjs` populated `51` local GLB/HDRI/animation assets in `assets/shared/`; `nature/pine_tree_01` skipped due to remote 8k `.bin` download timeout (remaining nature trees/props populated cleanly).
4. **Full Multi-Second Remotion CLI Video Encode (`npx remotion render`):**
   - Deterministic `npx remotion still` dual render on `UniversalWorld1080p` (`frame 45`) passed (`7a57b5b483952b48`). Full multi-second `npx remotion render` video encoding via `@remotion/cli` was **not** executed (`render-cinematic-tests.mjs` and `run-acceptance-tests.mjs` encoded all full MP4 deliverables directly via headless Chrome WebGL + FFmpeg). Note also that `UniversalWorld1080p` default props render procedural geometry unless fed a GLB/cinematic production scene config.
