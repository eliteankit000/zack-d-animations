/**
 * ColorManager.ts
 * Linear color workflow, Kelvin color temperature conversion,
 * ACES/AgX/Neutral tone mapping, and balanced cinematic color science.
 */

import * as THREE from 'three';
import { clamp } from '../core/DeterministicRuntime.js';
import type { StyleBible } from '../core/StyleBible.js';

export interface ColorGradingParams {
  toneMapping: 'aces' | 'agx' | 'neutral';
  exposure: number;
  saturation: number;
  contrast: number;
  whiteBalanceK: number; // ~2500..9000K
  highlightPreserve: number; // 0..1
  shadowLift: number; // 0..0.12 (prevents crushed shadows)
}

/**
 * Convert correlated color temperature in Kelvin (1800K..12000K)
 * to a physically normalized THREE.Color (Tanner Helland / Planckian fit).
 */
export function kelvinToColor(kelvin: number): THREE.Color {
  const temp = clamp(kelvin, 1800, 12000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }

  return new THREE.Color(clamp(r / 255, 0, 1), clamp(g / 255, 0, 1), clamp(b / 255, 0, 1)).convertSRGBToLinear();
}

export class ColorManager {
  public static configureRenderer(renderer: THREE.WebGLRenderer, style: StyleBible): void {
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    const tm = style.renderingConfig.toneMapping;
    renderer.toneMapping =
      tm === 'agx'
        ? THREE.AgXToneMapping
        : tm === 'neutral'
          ? THREE.NeutralToneMapping
          : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = clamp(style.renderingConfig.exposure, 0.4, 2.2);
  }

  public static buildGradingFromStyle(style: StyleBible, exposureOverride?: number): ColorGradingParams {
    return {
      toneMapping: style.renderingConfig.toneMapping,
      exposure: clamp(exposureOverride ?? style.renderingConfig.exposure, 0.4, 2.2),
      saturation: clamp(style.renderingConfig.saturation, 0.65, 1.25),
      contrast: clamp(style.renderingConfig.contrast, 0.85, 1.18),
      whiteBalanceK: style.lightingDirection.keyTemperatureK,
      highlightPreserve: 0.72,
      shadowLift: 0.015,
    };
  }
}
