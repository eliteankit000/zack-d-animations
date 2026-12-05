# CINEMATIC LIGHTING STANDARD

**Modules:** `src/lighting/LightingDirector.ts`, `src/lighting/HDRIManager.ts`, `src/lighting/ShadowEngine.ts`, `src/lighting/ColorManager.ts`  
**Audit Reference:** `ENVIRONMENT_SYSTEM_AUDIT.md`, `MATERIAL_TEXTURE_AUDIT.md`

## 1. Real HDRI Environment IBL + Calibrated Physical Rigs

`LightingDirector` supports loading calibrated 2K OpenEXR/RGBE HDRI maps (`studio_small_09_2k.hdr`, `forest_slope_2k.hdr`, `machine_shop_01_2k.hdr` via `WorldEngine.hdriUrl` -> `loadHDRIUrl` / `RGBELoader` + `PMREMGenerator`) backed by procedural `HDRIManager` room/outdoor IBL synthesis when running headless or offline.

## 2. Three-Point + Practical + Volumetric Lighting

- **Key Light (`keyLight`):** Driven by Kelvin color temperature (`kelvinToColor`) and time-interpolated solar/lamp azimuth without discrete frame pops.
- **Shadow Stabilization (`ShadowEngine`):** `THREE.PCFSoftShadowMap` with tight world-bounded orthographic frustums (`near`, `far`, frustum extents) and carefully biased shadow offsets to avoid shadow acne or Peter Panning.
- **Practical Lights (`practicalLights`):** Localized interior point lights paired with emissive bulb/lamp meshes (`desk_lamp_arm_01.glb`, `AnisotropyBarnLamp.glb`).
- **Fill / Rim / Hemisphere Separation:** Cool ambient fill (`fillLight`, `hemiLight`) and subtle warm/cool rim separation prevent crushed flat shadows without lifting shadows to washed-out gray.

## 3. Tone Mapping & Anti-Slop Constraints

- **ACESFilmicToneMapping** with calibrated `toneMappingExposure` tuned per `StyleBible` preset.
- **Anti-Bloom Ceiling (`PostProcessing.ts` & `StyleBible.ts`):** `bloomThreshold >= 0.90` and clamped `maxBloom` strength prevent glowing haze across skin, matte fabric, and architectural plaster.
- **Continuous Exposure Interpolation:** `LightingDirector.evaluateAt(timeSec)` smoothly interpolates exposure and white balance across zones (`interior-room` -> `outdoor-garden`) rather than snapping between indoor and outdoor stops.
