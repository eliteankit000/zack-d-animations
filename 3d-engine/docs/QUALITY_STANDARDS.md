# Permanent Visual Quality Constitution & Production Quality Standards

## Universal Hybrid 3D Cinematic Production Standard

### 1. Permanent Creative Direction
Every production uses a **Universal Hybrid Visual Direction with Professional 3D Asset Creation First**:
- Supported visual directions:
  1. Premium stylized realism
  2. Photorealistic cinematic realism
  3. Scientific and anatomical realism
  4. Industrial and product realism
  5. Historical cinematic realism
  6. Nature and wildlife realism
  7. Fantasy and science-fiction realism
  8. Abstract and artistic 3D
- Visual direction is selected intentionally from script, subject, genre, audience, visual references, character/object requirements, environment, storytelling purpose, and explicit user instructions (explicit instructions and reference styles override automatic selection).
- Never force one style onto every project or mix incompatible styles unintentionally. Maintain the approved visual direction consistently across the entire video.

### 2. Professional Asset-First Policy
For all important characters and objects, prioritize strictly in order:
1. Existing approved assets (`AssetRegistry`)
2. User-provided assets
3. Professional Blender models (`blender/` CLI pipeline)
4. Licensed and validated GLB/GLTF/OBJ models (`assets/shared/`)
5. Specialized procedural modeling (`GeometryGenerator` involute gears, sculpted meshes)
6. Primitive geometry **only** for suitable simple objects, blockouts, and prototypes

> [!CAUTION]
> Procedural modeling must never become an excuse for poor-quality characters, organs, machines, animals, or other complex objects. Never use collections of spheres, cylinders, capsules, or rounded boxes as final substitutes for professionally modeled complex subjects.

### 3. Character & Object Quality Standards
- **Characters:** Professional geometry, correct proportions, consistent identity (`CharacterIdentity` / `CharacterRegistry`), detailed facial structure, appropriate hair, proper clothing geometry, distinct PBR materials, valid skeletal rigging, natural deformation, realistic animation, and consistent appearance across all shots.
- **Objects:** Accurate proportions, clean topology, verified UV attributes, distinct PBR optical characteristics (roughness, metallic, normal, displacement, AO, subsurface scattering, transmission, refraction, wear imperfections — never uniform plastic gloss), consistent identity, and valid physical interactions.

### 4. Lighting, Color, Animation & Continuous Cinematography
- **Lighting & Color (`LightingDirector`, `HDRIManager`, `ColorManager`):** HDRI + Kelvin lighting direction, natural shadows, realistic reflections, balanced exposure, ACES/AgX color management, consistent white balance, restrained bloom (`threshold >= 0.92`, `maxBloom <= 0.28`), contrast `0.88–1.15`, saturation `0.72–1.22`.
- **Animation (`AnimationDirector`, `PhysicsEngine`):** Weight, momentum, anticipation, acceleration/deceleration, follow-through, secondary motion, Rapier physical grounding, smooth blending, and deterministic frame evaluation (`Math.random()` prohibited).
- **Cinematography (`CameraDirector`, `CinematographyEngine`):** Persistent camera, continuous C1/C2 Catmull-Rom trajectories, velocity/orientation continuity, subject-aware framing, natural focus, appropriate focal lengths, and spatially connected zones.

### 5. Asset Approval Gate & Final Video Quality Gate (`NON-NEGOTIABLE`)
- **Asset Approval Gate (`AssetValidator`):**
  - Verifies that every referenced external GLB/GLTF/OBJ/HDRI asset file exists on disk (no phantom registry entries).
  - Inspects geometry, proportions, UVs, PBR materials, provenance, and rigging.
  - **Rejects (`CRITICAL` defect)** any complex character, anatomical organ, or hero animal constructed from primitive-composite placeholders unless explicitly flagged as `blockout`/`prototype`.
- **Final Video Quality Gate (`VisualInspector` + `ReportGenerator`):**
  - Every final video must be inspected visually (contact sheets + keyframes + `VIDEO_QA_REPORT.md`) across character quality, object quality, materials, lighting, color, animation smoothness, camera continuity, environment consistency, temporal stability, audio sync, and rendering defects.
  - **Never** prioritize faster generation over required visual quality, claim photorealism from resolution alone, accept primitive placeholders as final assets, or declare a video production-ready without inspecting rendered visual evidence.

## Tiered Rendering Profiles (`QualityProfiles.ts`)
- **`STANDARD`:** `1920x1080` @ 30fps, 4x MSAA, 2048px shadows, GTAO
- **`HIGH`:** `2560x1440` @ 60fps, 4x MSAA, 2048px shadows, GTAO + Bokeh DOF
- **`ULTRA`:** `3840x2160` (4K) @ 30/60fps, 8x MSAA, 4096px shadows, GTAO + Bokeh DOF + Full PBR maps
- **`MASTER`:** `7680x4320` (8K optional) with `resolveSafeDimensions()` hardware renderbuffer clamping warning if GPU limits apply
