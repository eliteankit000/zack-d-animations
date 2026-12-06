# SCRIPT_TO_ACTION_ENGINE.md

## Overview

The Script-to-Action Engine converts narration scripts into structured cinematic plans (`ScriptSemanticPlan` -> `StoryProductionPlan` -> `CompiledProductionTimeline`) under `3d-engine/src/story/`.

## Modules

1. **`ScriptSemanticAnalyzer` (`src/story/ScriptSemanticAnalyzer.ts`)**
   - Splits input script into sentences and meaningful semantic clauses (`SentenceAnalysis`, `SemanticPhraseAnalysis`).
   - Extracts:
     - `characters`: `SemanticCharacterSpec[]` with persistent identity keys, role (`lead`, `officer`, `suspect`, `listener`, `driver`), appearance notes, clothing hex/style, default emotion (`CanonicalEmotion`), and whether the character speaks.
     - `location`: `SemanticLocationSpec` (`category`, `timeOfDay`, `weather`, lighting mood).
     - `objectInteractions`: `SemanticObjectInteraction[]` (e.g., `fork`/`plate`/`table` for dining; `car_door`/`steering_wheel` for driving).
     - `uniformReferenceNotes`: documents explicit limitations when an exact official badge/emblem scan is unavailable (e.g., Polish Police `Policja` dark navy `#0D1B36` uniform + peaked cap crest uses a documented geometric approximation rather than fabricating official insignia).

2. **`WordTimestampMapper` (`src/story/WordTimestampMapper.ts`)**
   - Integrates spoken narration arrays (`linesJson`, `wordsJson`, or deterministic synthetic timings when pre-synthesized files are absent) with semantic phrases (`MappedPhraseTiming`).
   - Allows visual lead-in / follow-through margins so actions span realistic physical durations rather than triggering abruptly per word.
   - Exports `wordToCoarticulatedViseme` for lip-sync keyframing.

3. **`StoryEventPlanner` (`src/story/StoryEventPlanner.ts`)**
   - Builds the ordered `StoryEvent[]` graph containing:
     - `eventId`, `startTime`, `endTime`, `startFrame`, `endFrame`
     - `characterIds`, `objectIds`, `locationId`
     - `actionType` (`PhysicalActionKind`), `actionParams` (including sub-phases like `reach-utensil`, `grasp-and-scoop`, `lift-to-mouth`, `bite-and-chew`)
     - `emotionalState`, `facialExpression` (`intent`, `intensity`), `bodyPosture`
     - `cameraInstruction` (`StoryCameraInstruction`: shot type, focal length, framing target)
     - `precedingEventIds`, `followingEventIds`

4. **`ActionTimelineCompiler` (`src/story/ActionTimelineCompiler.ts`)**
   - Compiles `StoryProductionPlan` into `TimelineEngine` beats/lip-sync tracks and `AudioSyncEngine` dialogue/spatial SFX cues.

5. **`CharacterStateManager` / `SceneStateManager` / `StoryContinuityValidator`**
   - Maintain identity consistency across cuts and validate event dependency ordering, spatial location coherence, and time-of-day/weather persistence via `StoryContinuityValidator.validate()`.
