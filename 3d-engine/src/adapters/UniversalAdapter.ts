/**
 * UniversalAdapter.ts
 * Top-level script/prompt classifier & production builder routing any story,
 * documentary, scientific explanation, medical journey, nature film, or product reveal
 * into a unified deterministic WorldEngine production.
 */

import { AudioSyncEngine } from '../audio/AudioSyncEngine.js';
import { createStyleBible, type VisualStylePreset } from '../core/StyleBible.js';
import type { WorldEngine } from '../core/WorldEngine.js';
import { createScriptDrivenCinematicProduction } from '../productions/CinematicTestProductions.js';
import { createHistoricalWorld } from './HistoricalAdapter.js';
import { createHumanStoryWorld } from './HumanStoryAdapter.js';
import { createMedicalWorld } from './MedicalAdapter.js';
import { createNatureWorld } from './NatureAdapter.js';
import { createProductWorld } from './ProductAdapter.js';
import { createScienceWorld } from './ScienceAdapter.js';

export type ProductionDomain = 'medical' | 'human-story' | 'nature' | 'science' | 'historical' | 'product';

export interface UniversalScriptSpec {
  projectName?: string;
  topicOrScript: string;
  domain?: ProductionDomain;
  stylePreset?: VisualStylePreset;
  durationSec?: number;
  fps?: number;
  aspectRatio?: '16:9' | '9:16' | '1:1' | '2.39:1';
  allowOfflineProceduralFallback?: boolean;
}

export function detectProductionDomain(text: string): ProductionDomain {
  if (/\b(heart|brain|stomach|digestion|blood|organ|caffeine|alcohol|sugar|cell|anatomy|body|symptom)\b/i.test(text)) {
    return 'medical';
  }
  if (/\b(engine|gear|piston|machine|turbine|watch|product|device|mechanical|motor|teardown)\b/i.test(text)) {
    return 'product';
  }
  if (/\b(forest|river|mountain|wildlife|fox|bird|ocean|desert|nature|ecosystem|trees)\b/i.test(text)) {
    return 'nature';
  }
  if (/\b(molecule|atom|electron|quantum|physics|gravity|collision|experiment|laboratory)\b/i.test(text)) {
    return 'science';
  }
  if (/\b(ancient|roman|medieval|castle|amphora|temple|history|historical|artifact)\b/i.test(text)) {
    return 'historical';
  }
  return 'human-story';
}

export async function createUniversalProduction(spec: UniversalScriptSpec): Promise<{
  domain: ProductionDomain;
  world: WorldEngine;
  audio: AudioSyncEngine;
}> {
  const domain = spec.domain ?? detectProductionDomain(spec.topicOrScript);
  const dur = spec.durationSec ?? 10;
  const fps = spec.fps ?? 30;

  // Route cinematic story prompts through the new Script-Driven Cinematic Engine when not Maya's legacy coffee/garden demo
  const isCinematicNarrative =
    !spec.domain &&
    domain === 'human-story' &&
    !/\b(maya|liam)\b/i.test(spec.topicOrScript) &&
    /\b(restaurant|eating|food|police|officer|catches|frightened|tells|car|drives|rain|rainy|night|street|door|opens)\b/i.test(
      spec.topicOrScript
    );

  if (isCinematicNarrative) {
    const prod = await createScriptDrivenCinematicProduction({
      projectName: spec.projectName ?? 'script-driven-cinema',
      scriptText: spec.topicOrScript,
      durationSec: spec.durationSec,
      fps,
      aspectRatio: spec.aspectRatio === '9:16' ? '9:16' : '16:9',
      allowOfflineProceduralFallback: spec.allowOfflineProceduralFallback ?? true,
    });
    return { domain, world: prod.world, audio: prod.audio };
  }

  let res: { world: WorldEngine; audio: AudioSyncEngine };
  switch (domain) {
    case 'medical':
      res = await createMedicalWorld({
        projectName: spec.projectName,
        durationSec: dur,
        fps,
        topic: spec.topicOrScript,
        aspectRatio: spec.aspectRatio === '9:16' ? '9:16' : '16:9',
      });
      break;
    case 'product':
      res = await createProductWorld({
        projectName: spec.projectName,
        durationSec: dur,
        fps,
        productName: spec.topicOrScript.slice(0, 48),
      });
      break;
    case 'nature':
      res = await createNatureWorld({
        projectName: spec.projectName,
        durationSec: dur,
        fps,
      });
      break;
    case 'science':
      res = await createScienceWorld({
        projectName: spec.projectName,
        durationSec: dur,
        fps,
        mode: /physics|collision|gravity|drop/i.test(spec.topicOrScript) ? 'physics-mechanism' : 'molecular-orbital',
      });
      break;
    case 'historical':
      res = await createHistoricalWorld({
        projectName: spec.projectName,
        durationSec: dur,
        fps,
      });
      break;
    default:
      res = await createHumanStoryWorld({
        projectName: spec.projectName,
        durationSec: dur,
        fps,
      });
      break;
  }

  if (spec.stylePreset) {
    const style = createStyleBible(spec.stylePreset, {
      title: spec.projectName ?? 'Universal Production',
      aspectRatio: spec.aspectRatio ?? '16:9',
    });
    res.world.lighting.applyStyle(style);
  }

  return { domain, ...res };
}
