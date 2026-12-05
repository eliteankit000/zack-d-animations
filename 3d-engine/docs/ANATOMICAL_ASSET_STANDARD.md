# ANATOMICAL ASSET STANDARD

**Registry Category:** `anatomy/` (`assets/shared/asset-manifest.json`)  
**Audit Reference:** `OBJECT_SYSTEM_AUDIT.md` (`DEF-OBJ-02`), `CHARACTER_SYSTEM_AUDIT.md`

## 1. Prohibition of Primitive Organ Substitutes

Anatomical explainers (`@zackd` / medical visualizations) MUST NOT represent human organs, vasculature, bones, or neural structures using primitive deformed spheres, tori, or simple extruded tubes as final assets. Under `AssetValidator.validateWorld(world)`, any `organ` object carrying `isPrimitivePlaceholder === true` triggers a `critical` validation failure.

## 2. Verified Anatomical GLB Library

The local asset repository provides open-licensed, scientifically segmented anatomical meshes simplified via `meshoptimizer` to run smoothly within integrated-GPU memory limits while preserving multi-part anatomical boundaries:

| Asset File | Source / License | Optimized Triangles | Meshes / Materials | Use Case |
| --- | --- | --- | --- | --- |
| `anatomy/heart.glb` | BodyParts3D (CC BY-SA 2.1 JP) | `71,224` | `41` meshes / `18` mats | Cardiac chamber/coronary valve cutaways & pulse animation |
| `anatomy/cardiovascular_system.glb` | Z-Anatomy (CC BY-SA 4.0) | `128,425` (down from `3.8M`) | Multi-branch arterial/venous vessels | Systemic blood-flow macro journeys |
| `anatomy/skeletal_system.glb` | Z-Anatomy (CC BY-SA 4.0) | `84,946` (down from `702k`) | Articulated ribcage, spine, cranium, pelvis | Orthopedic & thoracic reference framing |
| `anatomy/brain_cortex.glb` | Z-Anatomy (CC BY-SA 4.0) | `54,965` | Gyri/sulci cerebral hemispheres | Neurological signal & cortex visualization |

## 3. Integration Inside Rigged Human Shells

For continuous external-to-internal camera flights (`MedicalAdapter` & Test Production 2):
1. Outer human character (`Xbot.glb` or `Soldier.glb`) is scaled to anatomical metric height (`1.75 m`) and placed in X-ray translucent glass mode (`setXray(true)`).
2. `skeletal_system.glb`, `cardiovascular_system.glb`, `heart.glb`, and `brain_cortex.glb` are registered anatomically at matching human scale inside the thoracic and cranial cavities so the camera glides seamlessly from an external medium shot straight past translucent ribcage bones into the beating four-chamber heart without abrupt teleport cuts or floating un-anchored parts.
3. Physiological heartbeat animation modulates `heart.glb` systolic/diastolic expansion curves at authentic `60–140 BPM` synced cleanly to timeline time `t` (`evaluateAt(t)`).
