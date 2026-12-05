# Universal Object System

## 6 Object Domains & 45 Subcategories (`ObjectBlueprint.ts`)
`detectObjectCategory(description)` and `createObjectBlueprint(...)` cover:
1. **Everyday:** `furniture`, `electronics`, `household`, `clothing`, `tool`, `vehicle`, `container`, `food`, `accessory`
2. **Mechanical:** `engine`, `machine`, `motor`, `industrial`, `robotics`, `mechanical-assembly`
3. **Natural:** `rock`, `tree`, `leaf`, `flower`, `soil`, `water`, `ice`, `fire`, `organic-structure`
4. **Scientific:** `molecule`, `cell`, `microorganism`, `organ`, `biological-structure`, `scientific-instrument`, `particle-system`
5. **Environmental:** `building`, `road`, `bridge`, `architecture`, `terrain`, `infrastructure`, `interior`
6. **Imaginary:** `fantasy-artifact`, `futuristic-tech`, `fictional-machine`, `alien-structure`, `abstract-geometry`, `magical-object`

## Geometry & Structural Integrity (`GeometryGenerator.ts`, `ObjectDesigner.ts`)
- **Mechanical Assemblies:** Involute-toothed meshing gears (`createGearGeometry` with exact tooth ratio phasing), beveled cast-metal baseplates, corner hex bolts, bearing pedestals, shafts, and transparent reciprocating glass pistons.
- **Furniture & Architecture:** Multi-part beveled chairs/tables/desks with separate frame legs, seats, backrests, and pivoting doorways (`doorHinge` articulation).
- **Vessels & Containers:** `LatheGeometry` profile vessels with wall thickness and grip handles.
- **Natural Objects:** Multi-branch tapered trunks & foliage crowns (`createProceduralTreeGroup`) and eroded subdivided `IcosahedronGeometry` boulders (`createRockGeometry`).
- **Scientific Specimens:** Wet subsurface clearcoat beating organs (`buildBiologicalOrgan`) and glowing atomic lattice bonds (`buildMolecule`).
- All meshes verify valid box-projected UVs (`ensureBoxUVs`) and optionally generate LOD levels (`buildGeometryLOD`).

## Grounding & Physical Interactions (`InteractionEngine.ts`)
- `InteractionEngine.placeOnSurface(obj, surfaceY)`: Computes exact world-space `Box3.min.y` and aligns bottom contact flush onto `surfaceY` with zero floating or intersection.
- `InteractionEngine.holdInHand(char, obj, side, blend)`: Drives arm IK toward hand socket and snaps object `gripPointLocal` into hand frame.
- `InteractionEngine.evaluateHandoff(spec)`: Coordinates bilateral arm reach between giver and receiver around midpoint without hand clipping or frame discontinuities.
