/**
 * PostProcessing.ts
 * Restraint-first cinematic post-processing pipeline:
 * RenderPass -> GTAOPass -> BokehPass (optional) -> UnrealBloomPass (subtle highlight bloom only) -> OutputPass -> CinematicGradePass.
 */

import * as THREE from 'three';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { clamp } from '../core/DeterministicRuntime.js';
import type { StyleBible } from '../core/StyleBible.js';
import type { QualityProfile } from './QualityProfiles.js';

export const CINEMATIC_GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSaturation: { value: 1.0 },
    uContrast: { value: 1.02 },
    uVignette: { value: 0.14 },
    uGrainAmount: { value: 0.008 },
    uTime: { value: 0.0 },
    uTileOffset: { value: new THREE.Vector2(0, 0) },
    uTileScale: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignette;
    uniform float uGrainAmount;
    uniform float uTime;
    uniform vec2 uTileOffset;
    uniform vec2 uTileScale;
    varying vec2 vUv;

    float hash12(vec2 p, float t) {
      vec3 p3 = fract(vec3(p.xyx + t * 0.17) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec4 tex = texture2D(tDiffuse, vUv);
      vec3 col = tex.rgb;
      vec2 fullUv = uTileOffset + vUv * uTileScale;

      // Gentle contrast pivot at mid-grey 0.5
      col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

      // Luma-preserving saturation adjustment
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation);

      // Subtle optical edge falloff in full-frame UV coordinates (seamless across tiles)
      vec2 d = fullUv - vec2(0.5);
      float vig = 1.0 - dot(d, d) * uVignette;
      col *= clamp(vig, 0.78, 1.0);

      // Deterministic subtle film grain in full-frame coordinates to prevent tile seams or banding
      float n = (hash12(fullUv * 1024.0, uTime) - 0.5) * uGrainAmount;
      col = clamp(col + n, 0.0, 1.0);

      gl_FragColor = vec4(col, tex.a);
    }
  `,
};

export interface PostPipelineHandles {
  composer: EffectComposer;
  renderPass: RenderPass;
  gtaoPass?: GTAOPass;
  bokehPass?: BokehPass;
  bloomPass?: UnrealBloomPass;
  outputPass: OutputPass;
  gradePass?: ShaderPass;
  updateFocus: (focusDistanceM: number, aperture: number, maxBlur: number) => void;
  updateTime: (timeSec: number) => void;
  setTileViewport: (offsetX: number, offsetY: number, scaleX: number, scaleY: number) => void;
  setSize: (w: number, h: number) => void;
  dispose: () => void;
}

export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  profile: QualityProfile,
  style: StyleBible
): PostPipelineHandles {
  const maxHwSamples = Math.min(4, renderer.capabilities.maxSamples ?? 4);
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: clamp(profile.msaaSamples, 0, maxHwSamples),
  });
  const composer = new EffectComposer(renderer, rt);
  composer.setSize(width, height);
  composer.setPixelRatio(1);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  let gtaoPass: GTAOPass | undefined;
  if (profile.enableAO && width < 3840) {
    gtaoPass = new GTAOPass(scene, camera, width, height);
    gtaoPass.output = GTAOPass.OUTPUT.Default;
    gtaoPass.blendIntensity = clamp(profile.aoBlendIntensity, 0.3, 0.85);
    gtaoPass.updateGtaoMaterial({
      radius: 0.35,
      distanceExponent: 1.5,
      thickness: 1.0,
      scale: 1.0,
      samples: width >= 3840 ? 8 : 12,
    });
    composer.addPass(gtaoPass);
  }

  const dofStrength = clamp(style.realismLevel * 0.85, 0, 1);
  let bokehPass: BokehPass | undefined;
  // Screen-space 41-tap BokehPass on 4K/8K exhausts iGPU command queues; preserve optical clarity & speed on >= 3840px
  if (profile.enableDOF && dofStrength > 0.05 && width < 3840) {
    bokehPass = new BokehPass(scene, camera, {
      focus: 3.5,
      aperture: 0.00018 * dofStrength,
      maxblur: 0.0045 * dofStrength,
    });
    composer.addPass(bokehPass);
  }

  let bloomPass: UnrealBloomPass | undefined;
  if (profile.enableBloom && style.renderingConfig.maxBloom > 0.005) {
    // Anti-AI-Slop rule: strict threshold (> 1.0 HDR highlights only) & capped low bloom strength so matte shirts/plaster/windows never glow
    const bloomStrength = clamp(style.renderingConfig.maxBloom, 0, 0.16);
    const bloomThreshold = 1.18;
    bloomPass = new UnrealBloomPass(new THREE.Vector2(width, height), bloomStrength, 0.26, bloomThreshold);
    composer.addPass(bloomPass);
  }

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  let gradePass: ShaderPass | undefined;
  if (profile.enableColorGrade) {
    gradePass = new ShaderPass(CINEMATIC_GRADE_SHADER);
    gradePass.uniforms.uSaturation.value = clamp(style.renderingConfig.saturation, 0.72, 1.22);
    gradePass.uniforms.uContrast.value = clamp(style.renderingConfig.contrast, 0.88, 1.15);
    gradePass.uniforms.uVignette.value = clamp(style.renderingConfig.vignette, 0, 0.28);
    gradePass.uniforms.uGrainAmount.value = clamp(style.renderingConfig.grain, 0, 0.02);
    composer.addPass(gradePass);
  }

  return {
    composer,
    renderPass,
    gtaoPass,
    bokehPass,
    bloomPass,
    outputPass,
    gradePass,
    updateFocus(focusDistanceM: number, aperture: number, maxBlur: number) {
      if (!bokehPass) return;
      const uniforms = bokehPass.uniforms as Record<string, THREE.IUniform>;
      if (uniforms.focus) uniforms.focus.value = clamp(focusDistanceM, 0.1, 200);
      if (uniforms.aperture) uniforms.aperture.value = clamp(aperture * dofStrength, 0, 0.0012);
      if (uniforms.maxblur) uniforms.maxblur.value = clamp(maxBlur * dofStrength, 0, 0.012);
    },
    updateTime(timeSec: number) {
      if (gradePass) gradePass.uniforms.uTime.value = timeSec;
    },
    setTileViewport(offsetX: number, offsetY: number, scaleX: number, scaleY: number) {
      if (gradePass) {
        (gradePass.uniforms.uTileOffset.value as THREE.Vector2).set(offsetX, offsetY);
        (gradePass.uniforms.uTileScale.value as THREE.Vector2).set(scaleX, scaleY);
      }
    },
    setSize(w: number, h: number) {
      composer.setSize(w, h);
    },
    dispose() {
      composer.dispose();
      rt.dispose();
    },
  };
}
