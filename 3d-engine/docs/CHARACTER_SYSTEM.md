# Universal Character System

## Supported Character Categories (`CharacterIdentity.ts`)
`CharacterCategory` classifies and builds 18 character archetypes automatically via `detectCharacterCategory(description)`:
- **Realistic & Stylized Humans:** `realistic-human`, `stylized-human`, `historical`, `fantasy`, `scifi`, `cartoon`
- **Creatures & Wildlife:** `animal-wildlife` (quadruped), `bird-aquatic` (winged/aquatic), `insect-microbe` (hexapod/chitin), `humanoid-creature`, `monster-imaginary`
- **Synthetic & Geometric Styles:** `robot-android`, `mechanical`, `hybrid-organic-mechanical`, `voxel`, `low-poly`, `stick-figure`, `abstract`

## Permanent Identity Blueprint & Consistency
Every character created via `createCharacterBlueprint(...)` receives:
- Persistent `id` and `version` registered in `CharacterRegistry` and `IdentityManager`.
- Immutable anatomical ratios (`proportions`), `heightMeters`, facial structure, eye/iris palette, hair geometry, surface material (`skin | fur | feathers | scales | chitin | metal | ceramic | clay | voxel | matte`), wardrobe (`clothing`), accessories attached to specific bone sockets (`glasses`, `watch`, `stethoscope`, etc.), temperament, and voice association (`voiceId`, `pitchHz`, `speakingRateWps`).
- **Consistency Rule:** Identity traits never regenerate across frames or zones; emotional/X-ray/wardrobe state transitions modify active parameters cleanly without replacing the underlying identity record.

## Modeling, Rigging, IK & Facial Expression
- **`CharacterDesigner.ts`:** Wraps external glTF/GLB rigs (`wrapGLTF`) or synthesizes articulated anatomical humanoids (lathe limbs, beveled jaw/brow cranium, SSS skin, layered tailored torso, footwear), articulated servo robots, quadrupeds, avian/aquatic rigs, insects, voxel characters, and stick figures.
- **`CharacterRig.ts`:** Analytic 2-bone Inverse Kinematics for `armL`, `armR`, `legL`, and `legR`, finger curl constraints, hand grip orientation frames, ground elevation clamping, and named attachment sockets (`handL`, `handR`, `head`, `torso`).
- **`CharacterAnimator.ts`:** Stride-phase-locked locomotion (`dist / strideLen * 2π`) eliminating foot sliding, idle weight shift + natural breathing, head/eye gaze tracking, and word-synchronized viseme speech.
- **`FacialAnimation.ts`:** Supports 12 emotion presets, deterministic micro-blinks (`deterministicBlinkAt`), brow/jaw/lid morph targets and bone articulation, gaze focus, and word-to-viseme mouth shapes (`rest | AA | EE | OH | OO | MBP | FV | LTH`).
