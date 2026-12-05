# CHARACTER_SYSTEM_AUDIT

**Scope:** `3d-engine/src/characters/CharacterDesigner.ts`, `CharacterRig.ts`, `CharacterAnimator.ts`, `FacialAnimation.ts`, `CharacterIdentity.ts`, `CharacterRegistry.ts`.

## Defect Register

### DEF-CHAR-01: Primitive-Composite Mannequin Assembly Used for Realistic Humans
- **Affected subsystem:** `CharacterDesigner.buildDetailedHumanoid()`
- **Source file:** `3d-engine/src/characters/CharacterDesigner.ts` (lines 373–787)
- **Actual cause:** Constructs realistic humans out of separate primitive/lathe segments with visible seam gaps: `CapsuleGeometry` pelvis/waist/eyebrows/lips/nose/fingers/shoes, `CylinderGeometry` neck (`line 502`), `SphereGeometry` deltoid balls (`line 480`), `SphereGeometry` hair cap + `CapsuleGeometry` ponytail/crest (`lines 612–631`), and `BoxGeometry` palms (`line 678`).
- **Reproduction steps:** Build any `'realistic-human'` blueprint without `gltfScene` (e.g., `createHumanStoryWorld()`), render at `1.2m` camera distance; inspect shoulder joints, neck seam, hair cap, and hands.
- **Severity:** `CRITICAL`
- **Proposed repair:** Load professionally modeled, skinned GLTF/GLB human characters (`Michelle.glb`, `Soldier.glb`, `readyplayer.me.glb`, `Xbot.glb`, `LeePerrySmith.glb`) via `GLTFLoader` + `wrapGLTF()`, preserving true organic topology, facial geometry, hair meshes, and tailored clothing with skinning weights; disallow `buildDetailedHumanoid` primitive fallback for final productions.
- **Verification method:** Render Test 1 (`Realistic Human Character`) using validated GLB rigs from multiple angles, verify bone/skinning/morph deformation, and assert `AssetValidator` approves GLB geometry while rejecting primitive human fallbacks.

### DEF-CHAR-02: Hair Rendered as Glossy Sphere Caps + Capsules
- **Affected subsystem:** Character Hair Modeling & Shading
- **Source file:** `3d-engine/src/characters/CharacterDesigner.ts` (lines 430–438, 610–632)
- **Actual cause:** Hair uses `organic` material with `clearcoat: 0.2` on a `SphereGeometry` hemisphere + `CapsuleGeometry` tube (`ponytail` / `short-swept`), creating hard plastic-like specular highlights (`courtyard-story-30s_sheet.jpg`).
- **Reproduction steps:** Render `Maya` or `Alex` under studio key light; observe sharp spherical highlight hotspot on black hair cap.
- **Severity:** `CRITICAL`
- **Proposed repair:** Use real sculpted hair meshes/cards embedded in professional GLB assets with anisotropic/matte strand-varied PBR shading (`roughness >= 0.55`, `clearcoat: 0`, normal-mapped hair strands).
- **Verification method:** Visual inspection of front/side/3-4 close-up renders of GLB human characters showing hair strand silhouette and non-plastic specular response.

### DEF-CHAR-03: Wildlife, Bird & Microbe Characters Built from Stacked Spheres/Cones
- **Affected subsystem:** `CharacterDesigner.buildQuadrupedCreature()`, `buildWingedOrAquatic()`, `buildInsectOrMicrobe()`
- **Source file:** `3d-engine/src/characters/CharacterDesigner.ts` (lines 923–1011)
- **Actual cause:** Quadrupeds (`forest_fox`) combine one horizontal `CapsuleGeometry` body, one `SphereGeometry` head, two `ConeGeometry` ears, one `ConeGeometry` snout, and four lathe legs (`lines 936–952`); birds use scaled spheres + flat `BoxGeometry` wings (`lines 971–978`).
- **Reproduction steps:** Run `createNatureWorld()` (`test3_nature/f0120.png`) and observe `Red Fox`.
- **Severity:** `CRITICAL`
- **Proposed repair:** Route wildlife/animal characters through validated GLTF/GLB assets (e.g., Khronos CC0 `Fox.glb`, Three.js `Horse.glb`, `Stork.glb`, `Parrot.glb`, `Flamingo.glb`) wrapped with `AnimationMixer` / skeletal bone mapping; block primitive animal builders in final QA.
- **Verification method:** Render Test 4 (`Natural Environment`) with animated GLB wildlife (`Fox.glb` / `Stork.glb`) and verify skeletal gait + multi-angle inspection.

### DEF-CHAR-04: `wrapGLTF()` Lacks Bone-Space Grounding Calibration, AnimationClip Playback, and `AssetSource` Metadata
- **Affected subsystem:** `CharacterDesigner.wrapGLTF()` & `CharacterAnimator`
- **Source file:** `3d-engine/src/characters/CharacterDesigner.ts` (lines 170–348), `3d-engine/src/characters/CharacterAnimator.ts` (lines 1–157)
- **Actual cause:** `wrapGLTF()` assumes hardcoded bone names (`upperarm01.L`, `wristL`, `orbicularis03.L`) and ignores embedded GLTF `AnimationClip` tracks (walk/idle/run clips on `Michelle.glb`, `Soldier.glb`, `Fox.glb`) as well as Mixamo bone prefixes (`mixamorigHips`, `mixamorigSpine`, etc.) and root bounding-box height normalization.
- **Reproduction steps:** Pass a Mixamo/GLTF character GLB (`Soldier.glb` or `Michelle.glb`) to `wrapGLTF()` and inspect bone bindings, scale, and walk locomotion.
- **Severity:** `MAJOR`
- **Proposed repair:** Upgrade `wrapGLTF()` with universal skeleton bone alias matching (Mixamo `mixamorig*`, ReadyPlayerMe/VRM, MPFB, Khronos `Fox`), automatic ground-zeroing (`Box3.min.y === 0`) & height scaling to `blueprint.heightMeters`, deterministic `THREE.AnimationMixer` clip time-scrubbing (`mixer.setTime(t)` — zero cumulative drift!), plus layered procedural gaze/head/IK/morph overlays.
- **Verification method:** Vitest + headless render tests loading real GLB characters (`Soldier.glb`, `Michelle.glb`, `Fox.glb`), verifying deterministic `setTime` frame parity and ground-clearance `< 0.02m`.
