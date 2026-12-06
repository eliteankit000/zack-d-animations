# WORD_LEVEL_SYNCHRONIZATION.md

## Hierarchy & Pipeline

Integrates TTS narration synthesis and Whisper word timestamps with semantic action planning:

```text
Script Text
  -> Kokoro ONNX TTS + faster-whisper (base.en, local_files_only=True) -> words.json, lines.json, mix.wav
  -> WordTimestampMapper.buildTimings(...)                              -> phraseTimings (with natural spans)
  -> StoryEventPlanner.plan(...)                                        -> StoryEvent[] (startTime, endTime, startFrame, endFrame)
  -> ActionTimelineCompiler.compile(...)                                -> TimelineEngine + AudioSyncEngine
  -> AnimationDirector.evaluateAt(t)                                    -> AudioSyncEngine.activeSpeakerAt(t) + TimelineEngine.lipSyncAt(t)
```

## Key Behaviors Implemented

1. **Semantic Span vs. Per-Word Robotic Animation:**
   - Spoken word timestamps (`words.json`) anchor phrase boundaries precisely, while `WordTimestampMapper` and `StoryEventPlanner` assign multi-phase physical action durations (e.g., reach -> scoop -> lift -> chew -> return in `testA_restaurant`; pursue -> shoulder grab -> recoil stabilize in `testB_police_arrest`) rather than triggering discrete twitches on every spoken token.
2. **Coarticulated Lip-Sync (`TimelineEngine.ts` & `WordTimestampMapper.ts`):**
   - `wordToViseme` / `wordToCoarticulatedViseme` map digraphs (`th`, `ch`, `sh`, `oo`, `ee`, bilabials `p/b/m`, labiodentals `f/v`) into smoothly blended `Viseme` frames (`LipSyncSample`).
3. **Speaker-Aware Mouth Gating (`AnimationDirector.ts` & `AudioSyncEngine.ts`):**
   - `AudioSyncEngine.activeSpeakerAt(t)` resolves which `speakerId` owns active dialogue at `t`. Listeners keep closed/reactive mouths (`talking: false`) while speakers articulate synchronized visemes (`testC_emotional_conversation`).
4. **Narration + SFX Audio Mix (`scripts/cinematic_mix.py`):**
   - Synthesizes narration with Kokoro (`kokoro-onnx`), extracts word timestamps with cached `faster-whisper`, and mixes synchronized spatial/event SFX + scene ambience (`restaurant`, `street`, `home`, `rain`) into `mix.wav` muxed by FFmpeg into each rendered MP4.
