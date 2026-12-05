# ENVIRONMENT GENERATION STANDARD

**Modules:** `src/environments/EnvironmentDesigner.ts`, `src/environments/WorldBuilder.ts`, `src/environments/AtmosphereEngine.ts`  
**Audit Reference:** `ENVIRONMENT_SYSTEM_AUDIT.md` (`DEF-ENV-01..03`)

## 1. Environment Typologies & Design Spec

`EnvironmentDesigner` derives `EnvironmentZoneBlueprint` from scene requirements, supporting continuous connected zones (`interior-room`, `outdoor-garden`, `forest`, `street-city`, `workshop-industrial`, `anatomical-interior`, `laboratory`, `space`, etc.) via `WorldEngine.connectEnvironmentZones(...)` without hard teleport cuts.

## 2. Architectural Interiors (`WorldBuilder.buildZone`)

Interior zones reject empty 4-primitive stages and enforce architectural enclosure:
- Solid hardwood/stone floor slabs with textured diffuse + roughness + bump maps.
- Four-wall structural perimeter with selective portal openings (`openPortals?: ('north' | 'south' | 'east' | 'west')[]`) so interiors remain enclosed rather than open voids unless explicitly connected to an adjacent exterior garden.
- Real architectural trim: perimeter baseboards, paneled ceiling beams, and framed window apertures (`includeWindow`) with emissive exterior daylight/sky backing and structural mullions.
- Furnished with real GLB furniture and props (`WoodenTable_01.glb`, `SheenChair.glb`, `desk_lamp_arm_01.glb`, `wooden_bookshelf_worn.glb`, `book_encyclopedia_set_01.glb`, `potted_plant_01.glb`, `coffeeMug.glb`) grounded cleanly on floors and desktops via `InteractionEngine.placeOnSurface`.

## 3. Natural Landscapes & Horizon Continuity

Outdoor environments avoid miniature floating terrain patches ending in void drop-offs:
- Multi-frequency simplex/fBm heightfield terrain meshes (`terrainHeightAt(x, z)`) synced with camera obstacle avoidance.
- **160 m Outer Horizon Skirt:** Continuous lower-elevation distant skirt terrain band surrounding the detailed center stage so cameras orbiting `0..360°` never frame an abrupt slab cliff over void.
- Animated GLSL water shader (`uTime` evaluated deterministically inside `WorldEngine.evaluateAt`) with specular wave ripples.
- Validated nature GLB assets (`pine_tree_01.glb`, `fern_02.glb`, `coast_rocks_02.glb`, `Fox.glb`) placed flush onto `terrainHeightAt(x, z)`.
- Atmospheric depth via `AtmosphereEngine` (`THREE.FogExp2`, sky shader dome, sun elevation/azimuth synchronized with `LightingDirector`).
