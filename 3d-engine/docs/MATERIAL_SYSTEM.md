# PBR Material, Texture & Lighting System

## Procedural Texture Synthesis (`src/materials/TextureEngine.ts`)
- Generates deterministic, seamlessly tiled `DataTexture` PBR map suites (512px to 8K resolutions capped safely per hardware profile):
  - **Albedo (`albedoMap`, sRGB)** with natural color micro-variation
  - **Normal Map (`normalMap`, Linear)** via heightfield Sobel derivative
  - **Roughness Map (`roughnessMap`, Linear)** modulating specular response (zero uniformly glassy plastics)
  - **Ambient Occlusion (`aoMap`, Linear)** & **Height Map**
  - Surface categories: `skin`, `wood`, `metal`, `brushed-metal`, `stone`, `concrete`, `fabric`, `leather`, `organic`, `foliage`, `bark`, `soil`, `glass`, `water`, `ceramic`, `clay`, `plastic`, `rubber`, `organ-wet`, `emissive`, `xray-glass`.

## Material Library (`src/materials/PBRMaterialEngine.ts`, `MaterialRegistry.ts`)
- Instantiates `THREE.MeshPhysicalMaterial` configured per material physics:
  - **Skin & Wet Organs:** Subsurface attenuation (`attenuationColor`, `attenuationDistance`), micro-pore normal bump, subtle clearcoat for moist tissue.
  - **Metals & Brushed Alloys:** Physical `metalness: 0.9+`, directional micro-grooves, edge wear.
  - **Glass & Fluid Vessels:** `transmission`, `ior: 1.5`, restrained fresnel reflectance.
  - **Custom GLSL Shaders (`ShaderLibrary.ts`):** Rayleigh/Mie atmospheric sky dome, wind-swaying foliage vertex offset, animated Fresnel water ripples, and X-ray rim translucency shader.

## Color Science, HDRI & Shadow Architecture (`src/lighting/`)
- **Color Workflow (`ColorManager.ts`):** Linear rendering space, sRGB display conversion, ACES Filmic / AgX / Neutral tone mapping, Planckian locus Kelvin-to-RGB converter (`kelvinToColor(K)`).
- **Environment Lighting (`HDRIManager.ts`):** Procedural 32-bit float equirectangular HDR environment maps + external `.hdr` `RGBELoader` compiled via `PMREMGenerator` for physically accurate IBL.
- **Shadows & Direction (`ShadowEngine.ts`, `LightingDirector.ts`):** Three-point motivated key/fill/rim + hemisphere bounce lighting, `PCFSoftShadowMap` (up to 4096px) whose shadow frustum tracks the camera focal point cleanly, optional additive volumetric light shafts, and gradual Kelvin lighting evolution.
