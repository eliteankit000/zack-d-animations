# CHARACTER MODELING STANDARD

**Modules:** `src/characters/CharacterDesigner.ts`, `src/characters/CharacterRig.ts`, `src/characters/FacialAnimation.ts`, `src/core/GLBAssetLoader.ts`  
**Audit Reference:** `CHARACTER_SYSTEM_AUDIT.md`

## 1. GLB Rig Wrapping & Normalization

`CharacterDesigner.wrapGLTF(bp, gltfScene, opts)` is the mandatory production path for realistic humans and wildlife:

- **Skinned Mesh Cloning:** `GLBAssetLoader.load(...)` uses `SkeletonUtils.clone(gltf.scene)` so shared GLB characters (`Soldier.glb`, `Michelle.glb`, `Xbot.glb`, `Fox.glb`) can appear concurrently or across worlds with independent skeletons and `THREE.AnimationMixer` instances.
- **Scale & Grounding:** Bounding boxes are computed with `Box3.setFromObject(...)`, uniformly scaled to match `bp.heightMeters` (`normalizeHeight !== false`), and grounded cleanly to `min.y = 0` plus `bp.initialTransform.position`.
- **Skeleton Discovery:** Bone matching resolves Mixamo (`mixamorig*`), Three.js/Unity (`Hips`, `Spine`, `Head`, `LeftArm`, `RightForeArm`, etc.), and quadruped naming (`Fox.glb` 24-joint hierarchy) into `CharacterSkeleton` sockets (`head`, `handL`, `handR`, `footL`, `footR`).
- **Repair on Load:** Missing UVs get box-projected UVs (`applyBoxUVsToGeometry`), missing normals run `computeVertexNormals()`, albedo/emissive maps enforce `THREE.SRGBColorSpace`, and anisotropy is clamped cleanly (`<= 8`).

## 2. Procedural Fallback Containment

`CharacterDesigner.build(bp)` retains parametric builders strictly tagged with `group.userData.isPrimitivePlaceholder = true` and `assetSource = 'procedural-primitive-fallback'` for non-production blockouts or stylized archetypes. Under strict production QA, `AssetValidator.validateWorld(world)` flags any complex human/animal placeholder as a `critical` defect (`asset-missing`).

## 3. Facial Detail, Hair, Clothing & X-Ray Support

- **Realistic Busts & Macro Shots:** `LeePerrySmith.glb` provides high-detail facial topology (`17,684` tris) with scanned albedo (`Map-COL.jpg`) and tangent normal map (`Infinite-Level_02_Tangent_SmoothUV.jpg`).
- **Facial Expressions & Lip-Sync:** `FacialAnimationEngine` drives blend-shape / morph targets where present and synchronizes `TimelineEngine.lipSyncAt(timeSec)` visemes cleanly onto jaw/mouth targets.
- **Medical X-Ray Mode:** `RiggedCharacterInstance.setXray(true, color)` swaps body meshes to translucent `MeshPhysicalMaterial` (`transmission`/`opacity`, back-to-front depth settings) while preserving silhouettes so internal anatomy (`heart.glb`, `cardiovascular_system.glb`, `skeletal_system.glb`) remains clearly legible inside the human shell.
