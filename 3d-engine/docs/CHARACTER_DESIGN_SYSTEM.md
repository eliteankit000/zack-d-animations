# CHARACTER DESIGN SYSTEM

**Modules:** `src/characters/CharacterIdentity.ts`, `src/characters/CharacterRegistry.ts`, `src/core/IdentityManager.ts`  
**Audit Reference:** `CHARACTER_SYSTEM_AUDIT.md` (`DEF-CHAR-01..04`)

## 1. Design Blueprint Before Geometry

Every character begins as an explicit `CharacterIdentityBlueprint` created by `createCharacterBlueprint(...)`:

- **Supported Categories (18):** `realistic-human`, `stylized-human`, `historical`, `fantasy`, `scifi`, `animal-wildlife`, `bird-aquatic`, `insect-microbe`, `robot-android`, `mechanical`, `humanoid-creature`, `monster-imaginary`, `cartoon`, `stick-figure`, `voxel`, `low-poly`, `abstract`, and `hybrid-organic-mechanical`.
- **Anatomical & Styling Parameters:** `proportions` (`headToBodyRatio`, `shoulderWidthM`, `hipWidthM`, `armLengthM`, `legLengthM`, `torsoLengthM`, `build`), `heightMeters`, `headShape`, `facialStructure` (`jawWidth`, `cheekboneProminence`, `browRidge`, `hasFacialMusculature`), `hairStyle`, `clothingStyle`, skin/hair/eye/outfit color hexes, and `riggingConfig` (`archetype`, `ikLimbs`, `hasFacialBlendShapes`, `hasFingerRig`).

## 2. Category Detection & Style Consistency

`detectCharacterCategory(description, styleHint)` maps the subject and `VisualStylePreset` into one of the 18 archetypes without collapsing stylized genres into realism or realistic humans into toy proportions.

Once registered via `WorldEngine.addCharacter(...)` -> `IdentityManager.register(...)` & `CharacterRegistry.register(...)`:
- Physical traits (`heightMeters`, skin/clothing hexes, blueprint identity) are locked for the entire project lifecycle.
- Multi-shot videos query the same `RiggedCharacterInstance` by `id` instead of re-instantiating disconnected meshes.

## 3. Production Asset Resolution Rules

1. Complex organic categories (`realistic-human`, `stylized-human`, `historical`, `fantasy`, `scifi`, `animal-wildlife`, `bird-aquatic`, `insect-microbe`, `humanoid-creature`) require a validated GLB rig (`Michelle.glb`, `Soldier.glb`, `Xbot.glb`, `Fox.glb`, `LeePerrySmith.glb`, or user/licensed GLB).
2. Symbolic or stylized-geometric categories (`stick-figure`, `voxel`, `abstract`, `low-poly`, `robot-android`) may intentionally use parametric or voxel/faceted construction when explicitly selected by the project's `StyleBible`.
