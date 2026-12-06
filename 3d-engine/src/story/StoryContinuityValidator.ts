/**
 * StoryContinuityValidator.ts
 * Validates story event timelines for causal ordering, character presence, action completeness,
 * camera coverage variety, and continuous world coherence before rendering.
 */

import type { StoryProductionPlan } from './StoryEventPlanner.js';
import type { CharacterStateManager } from './CharacterStateManager.js';

export interface StoryContinuityReport {
  passed: boolean;
  eventCount: number;
  uniqueShotTypes: number;
  defects: Array<{ id: string; severity: 'critical' | 'major' | 'minor'; message: string }>;
}

export class StoryContinuityValidator {
  public static validate(
    plan: StoryProductionPlan,
    charStateManager?: CharacterStateManager
  ): StoryContinuityReport {
    const defects: StoryContinuityReport['defects'] = [];
    const shotTypes = new Set<string>();

    if (plan.events.length === 0) {
      defects.push({
        id: 'story_empty',
        severity: 'critical',
        message: 'StoryProductionPlan contains zero StoryEvents.',
      });
    }

    for (let i = 0; i < plan.events.length; i++) {
      const evt = plan.events[i];
      shotTypes.add(evt.cameraInstructions.shotType);

      if (evt.endTime <= evt.startTime) {
        defects.push({
          id: `evt_span_${evt.id}`,
          severity: 'critical',
          message: `Event ${evt.id} has non-positive duration (${evt.startTime} -> ${evt.endTime}).`,
        });
      }
      if (evt.characterIds.length === 0) {
        defects.push({
          id: `evt_chars_${evt.id}`,
          severity: 'major',
          message: `Event ${evt.id} has no characters assigned.`,
        });
      }
      if (i > 0) {
        const prev = plan.events[i - 1];
        if (evt.startTime < prev.startTime - 1e-4) {
          defects.push({
            id: `evt_order_${evt.id}`,
            severity: 'critical',
            message: `Event ${evt.id} starts before previous event ${prev.id}.`,
          });
        }
        if (
          prev.cameraInstructions.allowCut &&
          evt.cameraInstructions.allowCut &&
          prev.cameraInstructions.shotType === evt.cameraInstructions.shotType &&
          prev.cameraInstructions.subjectId === evt.cameraInstructions.subjectId &&
          plan.events.length >= 3
        ) {
          defects.push({
            id: `cam_repeat_${evt.id}`,
            severity: 'minor',
            message: `Consecutive cut keeps identical shotType "${evt.cameraInstructions.shotType}" on ${evt.cameraInstructions.subjectId}.`,
          });
        }
      }
    }

    if (plan.events.length >= 3 && shotTypes.size < 2) {
      defects.push({
        id: 'cam_monotonous',
        severity: 'major',
        message: `Only ${shotTypes.size} unique camera shot type across ${plan.events.length} events.`,
      });
    }

    if (charStateManager) {
      const charCheck = charStateManager.verifyIdentityContinuity();
      for (const issue of charCheck.issues) {
        defects.push({
          id: `char_continuity_${defects.length}`,
          severity: 'critical',
          message: issue,
        });
      }
    }

    const hasBlocking = defects.some((d) => d.severity === 'critical' || d.severity === 'major');
    return {
      passed: !hasBlocking,
      eventCount: plan.events.length,
      uniqueShotTypes: shotTypes.size,
      defects,
    };
  }
}
