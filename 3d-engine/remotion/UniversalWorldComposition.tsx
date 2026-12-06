/**
 * UniversalWorldComposition.tsx
 * Remotion + React Three Fiber (@remotion/three) deterministic frame-driven 3D composition.
 * Calls WorldEngine.evaluateFrame(frame) per Remotion frame without mutating cumulative RAF state,
 * supporting out-of-order frame rendering and optional hardware-accelerated WebGL output.
 */

import '@react-three/fiber';
import { useThree } from '@react-three/fiber';
import { ThreeCanvas } from '@remotion/three';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { AbsoluteFill, Audio, continueRender, delayRender, useCurrentFrame, useVideoConfig } from 'remotion';
import * as THREE from 'three';
import {
  createUniversalProduction,
  type ProductionDomain,
} from '../src/adapters/UniversalAdapter.js';
import type { VisualStylePreset } from '../src/core/StyleBible.js';
import type { WorldEngine } from '../src/core/WorldEngine.js';

export interface UniversalWorldProps {
  projectName?: string;
  topicOrScript?: string;
  domain?: ProductionDomain;
  stylePreset?: VisualStylePreset;
  showSubtitles?: boolean;
  audioSrc?: string;
  preloadedWorld?: WorldEngine;
}

const WorldFrameDriver: React.FC<{ world: WorldEngine }> = ({ world }) => {
  const frame = useCurrentFrame();
  const { gl, camera, size } = useThree();
  const [initialized, setInitialized] = useState(false);

  useLayoutEffect(() => {
    if (!initialized) {
      world.initGraphics(gl);
      gl.toneMappingExposure = world.style.renderingConfig.exposure;
      setInitialized(true);
    }
  }, [gl, world, initialized]);

  useLayoutEffect(() => {
    world.evaluateFrame(frame, gl);

    // Synchronize R3F active PerspectiveCamera with WorldEngine.cameraDirector.camera
    const srcCam = world.cameraDirector.camera;
    const persp = camera as THREE.PerspectiveCamera;
    persp.position.copy(srcCam.position);
    persp.quaternion.copy(srcCam.quaternion);
    persp.fov = srcCam.fov;
    persp.aspect = size.width / Math.max(1, size.height);
    persp.near = srcCam.near;
    persp.far = srcCam.far;
    persp.updateProjectionMatrix();
    persp.updateMatrixWorld(true);
  }, [frame, world, gl, camera, size.width, size.height]);

  return <primitive object={world.scene} />;
};

export const UniversalWorldComposition: React.FC<UniversalWorldProps> = ({
  projectName = 'universal-cinema',
  topicOrScript = 'Maya walks from a sunlit study into the garden with a warm cup of coffee',
  domain,
  stylePreset,
  showSubtitles = false,
  audioSrc,
  preloadedWorld,
}) => {
  const { width, height, durationInFrames, fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const [world, setWorld] = useState<WorldEngine | null>(preloadedWorld ?? null);
  const [handle] = useState(() => (preloadedWorld ? null : delayRender('Initializing 3D WorldEngine + Rapier physics')));

  useEffect(() => {
    if (preloadedWorld) {
      setWorld(preloadedWorld);
      return;
    }
    let cancelled = false;
    let builtWorld: WorldEngine | null = null;
    const aspectRatio = width < height ? '9:16' : width === height ? '1:1' : '16:9';
    createUniversalProduction({
      projectName,
      topicOrScript,
      domain,
      stylePreset,
      aspectRatio,
      durationSec: durationInFrames / fps,
      fps,
    })
      .then((res) => {
        if (!cancelled) {
          builtWorld = res.world;
          setWorld(res.world);
          if (handle !== null) continueRender(handle);
        } else {
          res.world.dispose();
        }
      })
      .catch((err) => {
        console.error('UniversalWorldComposition init failed:', err);
        if (handle !== null) continueRender(handle);
      });
    return () => {
      cancelled = true;
      builtWorld?.dispose();
    };
  }, [preloadedWorld, projectName, topicOrScript, domain, stylePreset, width, height, durationInFrames, fps, handle]);

  const activeWord = world ? world.timeline.activeWordAt(world.timeline.timeAtFrame(frame))?.w ?? '' : '';

  return (
    <AbsoluteFill style={{ backgroundColor: '#0A0D12' }}>
      {audioSrc ? <Audio src={audioSrc} /> : null}
      {world ? (
        <ThreeCanvas
          width={width}
          height={height}
          shadows
          dpr={1}
          camera={{ fov: 40, near: 0.05, far: 320, position: [1.5, 1.5, 3.0] }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            outputColorSpace: THREE.SRGBColorSpace,
          }}
        >
          <WorldFrameDriver world={world} />
        </ThreeCanvas>
      ) : null}

      {showSubtitles && activeWord ? (
        <div
          style={{
            position: 'absolute',
            bottom: Math.round(height * 0.07),
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '10px 24px',
            borderRadius: 12,
            background: 'rgba(10, 14, 20, 0.72)',
            color: '#F7F9FC',
            fontFamily: 'system-ui, -apple-system, Segoe UI, sans-serif',
            fontSize: Math.max(22, Math.round(height * 0.036)),
            fontWeight: 600,
            letterSpacing: '0.02em',
          }}
        >
          {activeWord}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};
