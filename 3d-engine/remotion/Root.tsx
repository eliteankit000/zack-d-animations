/**
 * Root.tsx
 * Remotion studio & headless CLI composition catalog.
 */

import React from 'react';
import { Composition } from 'remotion';
import { UniversalWorldComposition } from './UniversalWorldComposition.js';

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="UniversalWorld1080p"
        component={UniversalWorldComposition}
        durationInFrames={300}
        fps={30}
        width={1920}
        height={1080}
        defaultProps={{
          projectName: 'human-story-studio',
          topicOrScript: 'Maya walks from her warm study room through a doorway into the courtyard garden',
          domain: 'human-story',
          stylePreset: 'hyperrealistic-cinematic',
        }}
      />
      <Composition
        id="UniversalWorld4K"
        component={UniversalWorldComposition}
        durationInFrames={180}
        fps={30}
        width={3840}
        height={2160}
        defaultProps={{
          projectName: 'precision-engine-4k',
          topicOrScript: 'Precision mechanical geared piston engine showcase in studio',
          domain: 'product',
          stylePreset: 'photorealistic',
        }}
      />
      <Composition
        id="UniversalMedicalVertical"
        component={UniversalWorldComposition}
        durationInFrames={300}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{
          projectName: 'medical-heart-vertical',
          topicOrScript: 'Continuous camera journey from human thorax into the beating heart',
          domain: 'medical',
          stylePreset: 'medical-visualization',
          showSubtitles: true,
        }}
      />
    </>
  );
};
