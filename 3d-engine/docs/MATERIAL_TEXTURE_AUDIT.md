# MATERIAL_TEXTURE_AUDIT

**Scope:** `3d-engine/src/materials/TextureEngine.ts`, `PBRMaterialEngine.ts`, `MaterialRegistry.ts`, `ShaderLibrary.ts`.

## Defect Register

### DEF-MAT-01: Procedural Texture Synthesis Hard-Capped at `512x512` (128x128 in Tests) Regardless of Profile
- **Affected subsystem:** `TextureEngine.getOrBuild()`
- **Source file:** `3d-engine/src/materials/TextureEngine.ts` (lines 73–83)
- **Actual cause:** `TextureEngine.maxSynthGrid` clamps every synthesized map to `512` pixels in runtime even when `QualityProfiles.ULTRA` (`4096`) or `MASTER` (`8192`) requests 2K/4K textures. Close-up camera shots (`focalLengthMm >= 50`) expose blurry texels on walls, desks, and skin.
- **Reproduction steps:** Request `textureResolution: 2048` in `PBRMaterialEngine.create()`; inspect `tex.albedoMap.image.width` (`512`).
- **Severity:** `MAJOR`
- **Proposed repair:** Support real high-resolution embedded GLB/KTX2 textures (1K–4K) for hero assets, raise hardware-aware `TextureEngine` synthesis cap cleanly for 1K/2K hero materials with mipmap/anisotropy filtering, and introduce multi-frequency detail normal blending so macro & close-up surfaces retain crisp micro-detail without OOM on 8 GB hosts.
- **Verification method:** Inspect texture dimensions and close-up surface sharpness in Test 1, Test 3, and Test 5 renders.

### DEF-MAT-02: Uniform `clearcoat` / Glossy Sheen Making Unrelated Surfaces Look Plastic
- **Affected subsystem:** `PBRMaterialEngine.create()` & `CharacterDesigner`
- **Source file:** `3d-engine/src/materials/PBRMaterialEngine.ts` (lines 120–253), `3d-engine/src/characters/CharacterDesigner.ts` (lines 425–438)
- **Actual cause:**
  - `clay` and `plastic` (`lines 245–252`) share identical parameters (`clearcoat: 0.25`, `roughness: 0.48`), and `ceramic` / `accent` / `hair` (`CharacterDesigner.ts:430`) apply `clearcoat: 0.2` and low `roughness`, creating harsh plastic specular reflections on skin, hair, and props.
  - `TextureSurfaceKind` maps `plastic`, `ceramic`, and `emissive` all onto `'clay'` (`lines 73–79`), and `rubber` onto `'stone'` (`line 75`).
- **Reproduction steps:** Render `HumanStoryAdapter` or `MedicalAdapter`; inspect specular glare across skin, hair cap, and polymer details.
- **Severity:** `MAJOR`
- **Proposed repair:** Separate material definitions cleanly across all surface classes (`skin` with matte micro-pore roughness `0.56–0.72` & `clearcoat: 0.02`, `hair` anisotropic matte/satin without plastic clearcoat, `fabric` high-roughness woven sheen `0.88+`, `matte-rubber`, `raw-concrete`, `brushed-steel`, `machined-brass`, `borosilicate-glass`, `wet-tissue`), and preserve authentic GLTF PBR texture sets (`map`, `normalMap`, `roughnessMap`, `metalnessMap`, `aoMap`) when loading GLB models without overwriting them with procedural plastic defaults.
- **Verification method:** Render material showcase comparison + inspect `VisualInspector` saturation/specularity metrics across Test 1–5.

### DEF-MAT-03: GLB Embedded Textures Not Automatically Audited for Color Space & Mipmaps
- **Affected subsystem:** GLTF/GLB Material Pipeline
- **Source file:** `3d-engine/src/characters/CharacterDesigner.ts` (`wrapGLTF`), `3d-engine/src/qa/AssetValidator.ts`
- **Actual cause:** No centralized `GLBAssetLoader` audits or normalizes imported GLTF material maps (`SRGBColorSpace` on `map`/`emissiveMap`, `NoColorSpace` on `normalMap`/`roughnessMap`/`metalnessMap`/`aoMap`, `anisotropy`, KTX2/Meshopt decoder initialization).
- **Reproduction steps:** Load an external compressed GLB (Draco/Meshopt/KTX2) directly into `WorldEngine` without `DRACOLoader` / `MeshoptDecoder` / `KTX2Loader` configured.
- **Severity:** `MAJOR`
- **Proposed repair:** Build a dedicated `AssetLoader.ts` configured with `GLTFLoader`, `MeshoptDecoder`, `DRACOLoader`, and `KTX2Loader`, automatically verifying color spaces, enabling shadow casting/receiving, and logging texture resolution telemetry.
- **Verification method:** Load Meshopt-optimized GLBs (`@gltf-transform`) in headless Chrome and verify crisp albedo/normal/roughness rendering with zero console warnings.
