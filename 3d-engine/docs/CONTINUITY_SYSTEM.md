# World & Narrative Continuity Engine

## Single Persistent `THREE.Scene`
Instead of tearing down and reconstructing disparate miniature sets between shots, `WorldEngine` maintains one continuous world containing connected zones, persistent actors, interactive props, atmospheric volume, and coherent lighting:

- **Connected Environment Zones (`EnvironmentRegistry.ts`, `WorldBuilder.ts`):**
  - Architectural interiors (`home`, `indoor`, `hospital`, `laboratory`, `industrial`) include clear framed doorway openings aligned cleanly to exterior pathways (`forest`, `outdoor`, `historical`, `mountain`) via `EnvironmentZoneConnection`.
  - Trail corridors remain cleanly grounded at threshold elevation (`pathClear`) so characters and tracking cameras glide through doorways without seam gaps or mesh collisions.
- **Identity & State Persistence (`IdentityManager.ts`):**
  - Characters and objects hold permanent IDs and structural records across the whole video (`stateTimeline` for gradual transitions like hero skin-to-X-ray translucency or handoff ownership).
- **Audio & Lip-Sync Continuity (`AudioSyncEngine.ts`, `TimelineEngine.ts`):**
  - Word timings drive deterministic jaw/lip viseme transitions (`wordToViseme`).
  - Spatial SFX tracks camera orientation (`pan` & inverse distance attenuation), while zone ambient beds perform equal-power cosine/sine crossfades (`evaluateAmbientCrossfade`) across zone thresholds.
- **Automated Continuity Audit (`ContinuityValidator.ts`):**
  - Scans multiple timeline checkpoints verifying zero missing/swapped IDs, grounded character footwear, grounded objects, and smooth C0/C1/C2 camera motion.
