# FACIAL_EXPRESSION_SYSTEM.md

## Capabilities (`src/characters/FacialAnimation.ts`, `FacialExpressionController.ts`, `EyeGazeController.ts`)

1. **16 Canonical Emotional States & Narrative Aliases**
   - `FacialAnimationEngine` supports blended morph weights and fallback brow/jaw/cheek rig transforms for:
     `neutral`, `fear`, `anger`, `sad`, `pain`, `surprise`, `happy`, `disgust`, `exhaustion`, `concentration`, `confidence`, `suspicion`, `nervousness`, `embarrassment`, `relief`, `determination` (plus narrative aliases `determined`, `worried`, `focused`, `curious`, `alert`, `serious`, `concerned`).
   - Verified across ARKit, ReadyPlayerMe (`Wolf3D_Head`), and Oculus viseme morph targets.

2. **Micro-Saccades, Blinking & Eye Gaze (`EyeGazeController`)**
   - `deterministicBlinkAt(timeSec, rateScale, seed)` synthesizes asymmetric natural blinks (`~0.16s` closure + soft easing) deterministically at any frame.
   - `EyeGazeController` projects world gaze targets (`eyeTargetWorld` -> e.g. plate of food, dialogue listener, pursuing officer, dark corridor) into character-local horizontal/vertical eye bone offsets (`LeftEye`, `RightEye`) with subtle deterministic micro-saccade drift.

3. **Chewing, Swallowing & Jaw Overrides**
   - Supports continuous `chewStrength` + `chewPhase` (`jawOpen` + subtle lateral mandible/cheek bulge) for eating sequences (`testA_restaurant`).
   - Supports `swallowPulse` and `jawOverride` (used when lifting a bite to the mouth or expressing sudden shock on arrest).

4. **Speaker-Aware Coarticulated Lip-Sync**
   - `AnimationDirector` queries `AudioSyncEngine.activeSpeakerAt(t)` and `TimelineEngine.lipSyncAt(t)` so mouth visemes activate selectively for the active speaker while listeners maintain silent attentive/concerned expressions (`testC_emotional_conversation`).
   - Phoneme-level digraph/vowel mapping (`wordToViseme` / `wordToCoarticulatedViseme`) interpolates smoothly between rest, bilabial (`BMP`), labiodental (`FV`), open vowel (`AA`, `O`), wide (`EE`), and rounded (`U`) targets.

5. **Temporal Cue Blending (`FacialExpressionController`)**
   - Blends consecutive `ExpressionCue` segments smoothly using `smootherstep` ramps rather than step-jumping morph values on emotion changes.
