# PHYSICAL_ACTION_LIBRARY.md

## Registry (`src/actions/PhysicalActionLibrary.ts`)

Defines the reusable physical action primitives (`PhysicalActionDefinition[]` exported in `PHYSICAL_ACTION_LIBRARY` and queried via `PhysicalActionLibrary`) mapped to `ScriptSemanticAnalyzer` and `StoryEventPlanner` event schemas.

## Action Categories Covered

| Action Key | Phases / Sub-Actions | Target & Contact Semantics | Verified Scenario(s) |
| --- | --- | --- | --- |
| `eat_meal` / `eat` | `establish-and-look`, `reach-utensil`, `grasp-and-scoop`, `lift-to-mouth`, `bite-and-chew`, `swallow-settle` | Right-hand finger-pinch utensil grip, plate scoop arc, mouth approach, chew/swallow morphs | `testA_restaurant` |
| `pursue` / `chase` | acceleration ramp, leaning sprint cadence, distance closing | Synchronized clip cycle (`arcLengthM / strideLengthM`) | `testB_police_arrest` |
| `catch` / `arrest` | `grab-shoulder-arm`, `arrest-stabilize`, suspect recoil | Bilateral shoulder/arm IK lock on suspect, startled mouth/gaze response | `testB_police_arrest` |
| `converse` / `speak` | idle gesture, anxious side-glance, attentive listener nods | Speaker-only coarticulated lip-sync + mutual eye gaze | `testC_emotional_conversation` |
| `enter_vehicle` | sidewalk walk, outward door swing (`+0.78 rad`), seat step-in, door closure | Hinged `doorHandle` IK tracking, seated car floorpan leg IK (`groundY: 0.43`) | `testD_vehicle_interaction` |
| `drive` | steering wheel two-hand grip, headlight beam activation, quadratic acceleration | Dual `armL`/`armR` wheel lock + wheel spin (`dist / 0.34`) | `testD_vehicle_interaction` |
| `walk_rain` | solitary slow walk, protective torso hunch, cautious glance | Slow-walk gait cadence on wet sidewalk under rain streaks | `testE_rainy_night_street` |

## Extending the Library

New action definitions register canonical default duration ranges, required props/sockets, locomotion speed class, grip presets, and facial expression templates in `PHYSICAL_ACTION_LIBRARY`, allowing `StoryEventPlanner` and `ActionTimelineCompiler` to expand high-level narrative verbs automatically.
