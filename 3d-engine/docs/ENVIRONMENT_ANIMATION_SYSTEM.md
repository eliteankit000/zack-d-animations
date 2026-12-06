# ENVIRONMENT_ANIMATION_SYSTEM.md

## Overview

Transforms static architectural room boxes into active, believable environments (`src/environments/`) synchronized with scene weather, time-of-day, background life, and material response.

## Modules & Capabilities

1. **`WorldBuilder` (`src/environments/WorldBuilder.ts`) & `EnvironmentDesigner` (`src/environments/EnvironmentDesigner.ts`)**
   - Supports dedicated environment categories including `'restaurant'` (wood wainscoted dining room, pendant mounting beams, framed exterior view window with wooden mullions) and outdoor `'street'`/`'city'` (split out from enclosed indoor room boxes into curb-separated asphalt lanes, dashed markings, concrete sidewalks, multi-story facades, horizon ground skirts, and distant corridor blocks).
   - Automatically differentiates daytime tinted reflective building glass (`testB_police_arrest`, `testD_vehicle_interaction`) from nighttime warm lit apartment windows (`testE_rainy_night_street`), plus solid overhead ceilings with structural beams in interiors.

2. **`EnvironmentAnimationController` (`src/environments/EnvironmentAnimationController.ts`)**
   - Wired directly into `WorldEngine.evaluateAtTime(t)` alongside `AtmosphereEngine`:
     - **`BackgroundCharacterManager`:** Animates background patrons (seated conversing diners, walking restaurant waiter with continuous cycle timing, sidewalk pedestrians) with zero interference on hero blocking.
     - **`WeatherController`:** Modulates rain streak intensity, pavement wetness reflectance (low-roughness clearcoat asphalt & sidewalks), and damp garment shading (`testE_rainy_night_street`).
     - **`AmbientMotionController`:** Manages subtle rising food steam wisps (`testA_restaurant`), flickering warm practical lights, and multi-part distant traffic sedans with spinning wheels, headlights, and taillights (`testB_police_arrest`, `testE_rainy_night_street`).
     - **`EnvironmentalInteractionController`:** Tracks footsteps/splashes and localized environmental responses to character motion.

3. **`AtmosphereEngine` (`src/environments/AtmosphereEngine.ts`)**
   - Renders directional streak rain particles (`THREE.LineSegments`), floating indoor dust motes, exponential fog updates, and HDRI sky domes (`ShaderLibrary.ts`).
