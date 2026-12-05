# OBJECT MODELING STANDARD

**Modules:** `src/objects/ObjectBlueprint.ts`, `src/objects/ObjectDesigner.ts`, `src/objects/GeometryGenerator.ts`, `src/objects/InteractionEngine.ts`  
**Audit Reference:** `OBJECT_SYSTEM_AUDIT.md` (`DEF-OBJ-01..04`)

## 1. Blueprint Specification

Every important object is declared via `createObjectBlueprint(...)` (`ObjectBlueprint`):
- Domain category (`everyday`, `mechanical`, `natural`, `scientific`, `environmental`, `imaginary`) and subcategory (`furniture`, `container`, `engine`, `machine`, `tool`, `organ`, `tree`, `rock`, etc.).
- Real-world dimensions (`dimensionsM`), collision bounds (`collisionGeometry`), rest transform (`initialTransform`), interaction modes (`grab`, `hold`, `drop`, `slide`, `rotate`), and articulation hierarchy (`parentChildRelationships`).

## 2. GLB-First Integration (`ObjectDesigner.wrapGLB`)

Complex objects (`organ`, `tree`, `furniture`, `container`, hero tools/machinery) use validated GLB/GLTF models via `WorldEngine.addObject(bp, glbScene, glbOptions)`:
- `fitMode: 'height' | 'maxDim' | 'none'` scales the loaded GLB accurately to real metric dimensions while preserving proportions.
- `centerXZ` centers base X/Z around `[0,0]` and grounds bottom bounds flush on `y = 0` before applying `bp.initialTransform`.
- Preserves GLB animations in an `AnimationMixer` (`ChronographWatch.glb` `Anim_0`, `gears.glb` articulated rotation) and enables shadow casting/receiving across child meshes.

## 3. Specialized Parametric & Articulated Geometry

Where parametric procedural construction is genuinely appropriate (`GeometryGenerator.ts`):
- **Precision Involute Gears (`createGearGeometry`):** Root fillets, trapezoidal/tapered teeth, recessed web ring, central hub & bore, beveled rim chamfers, plus automatic `ensureBoxUVs(geo)` so metallic brushed maps never stretch.
- **Chamfered Hardware (`createBeveledBoxGeometry`):** Extruded bevels + `ensureBoxUVs(geo)`.
- **Vessels & Pistons (`createVesselGeometry`):** Lathe curves with finite wall thickness and clean cap normals.

## 4. Physical Grounding & Interaction Stability

`InteractionEngine.placeOnSurface(obj, surfaceY)` aligns `Box3.min.y` flush to `surfaceY`.  
`InteractionEngine.restoreToRestSurface(obj, surfaceY)` deterministically resets X, Z, scale, and Euler rotation when evaluating scrub/non-sequential timelines after character handoffs (`holdInHand` / `handoff`), eliminating stale transform drift across frames.
