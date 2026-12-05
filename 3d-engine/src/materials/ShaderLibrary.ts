/**
 * ShaderLibrary.ts
 * Custom GLSL shaders for atmospheric scattering sky dome, Fresnel x-ray glass,
 * animated water surface, deterministic wind-swayed foliage, and triplanar detail blending.
 */

import * as THREE from 'three';

/** Physically inspired Rayleigh + Mie sky dome shader with sun disc and horizon haze. */
export function createAtmosphericSkyShader(options: {
  sunDirection?: THREE.Vector3;
  zenithColor?: string;
  horizonColor?: string;
  sunColor?: string;
  turbidity?: number;
} = {}): THREE.ShaderMaterial {
  const sunDir = (options.sunDirection ?? new THREE.Vector3(0.45, 0.55, -0.7)).clone().normalize();
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uSunDir: { value: sunDir },
      uZenith: { value: new THREE.Color(options.zenithColor ?? '#285B94') },
      uHorizon: { value: new THREE.Color(options.horizonColor ?? '#BFE0F5') },
      uSunCol: { value: new THREE.Color(options.sunColor ?? '#FFF2D6') },
      uTurbidity: { value: options.turbidity ?? 0.35 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunDir;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uSunCol;
      uniform float uTurbidity;
      varying vec3 vWorldDir;
      void main() {
        vec3 d = normalize(vWorldDir);
        float up = clamp(d.y, 0.0, 1.0);
        float hGlow = pow(1.0 - up, 3.2);
        vec3 sky = mix(uZenith, uHorizon, hGlow);
        float sunCos = max(dot(d, normalize(uSunDir)), 0.0);
        float mie = pow(sunCos, 12.0) * (0.35 + 0.45 * uTurbidity) + pow(sunCos, 420.0) * 1.4;
        vec3 col = sky + uSunCol * mie;
        // subtle ground bounce below horizon
        if (d.y < 0.0) {
          col = mix(uHorizon * 0.72, uZenith * 0.25, clamp(-d.y * 3.0, 0.0, 1.0));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** Skinning-aware Fresnel X-ray / medical glass shader (zero NaN guarantee). */
export function createMedicalGlassShader(color = '#E6FAFF', strength = 1.0): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uCol: { value: new THREE.Color(color) },
      uS: { value: strength },
    },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      #include <common>
      #include <skinning_pars_vertex>
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        #include <beginnormal_vertex>
        #include <skinbase_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
        vN = normalize(normalMatrix * objectNormal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uCol;
      uniform float uS;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vec3 n = vN / max(length(vN), 1e-5);
        vec3 v = vV / max(length(vV), 1e-5);
        float f = pow(clamp(1.0 - abs(dot(n, v)), 0.0, 1.0), 2.1);
        float a = clamp((0.08 + 0.85 * f) * uS, 0.0, 1.0);
        vec3 col = uCol * (0.82 + 0.38 * f);
        if (any(isnan(col))) col = vec3(0.0);
        gl_FragColor = vec4(col, a);
      }
    `,
  });
}

/** Deterministic animated water shader with Fresnel reflection & Gerstner-like wave ripples. */
export function createWaterShader(options: {
  shallowColor?: string;
  deepColor?: string;
  sunDirection?: THREE.Vector3;
} = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    uniforms: {
      uTime: { value: 0 },
      uShallow: { value: new THREE.Color(options.shallowColor ?? '#3BA8C4') },
      uDeep: { value: new THREE.Color(options.deepColor ?? '#12394D') },
      uSunDir: { value: (options.sunDirection ?? new THREE.Vector3(0.4, 0.7, -0.5)).clone().normalize() },
    },
    vertexShader: /* glsl */ `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec3 p = position;
        float w1 = sin(p.x * 2.4 + uTime * 1.6) * cos(p.z * 2.1 + uTime * 1.2) * 0.04;
        float w2 = sin(p.x * 5.7 - p.z * 4.3 + uTime * 2.7) * 0.016;
        p.y += w1 + w2;
        float dx = cos(p.x * 2.4 + uTime * 1.6) * 2.4 * 0.04 * cos(p.z * 2.1 + uTime * 1.2)
                 + cos(p.x * 5.7 - p.z * 4.3 + uTime * 2.7) * 5.7 * 0.016;
        float dz = -sin(p.x * 2.4 + uTime * 1.6) * sin(p.z * 2.1 + uTime * 1.2) * 2.1 * 0.04
                 - cos(p.x * 5.7 - p.z * 4.3 + uTime * 2.7) * 4.3 * 0.016;
        vec3 n = normalize(vec3(-dx, 1.0, -dz));
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWorldPos = wp.xyz;
        vNormalW = normalize(mat3(modelMatrix) * n);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uShallow;
      uniform vec3 uDeep;
      uniform vec3 uSunDir;
      varying vec3 vWorldPos;
      varying vec3 vNormalW;
      void main() {
        vec3 V = normalize(cameraPosition - vWorldPos);
        vec3 N = normalize(vNormalW);
        float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
        vec3 base = mix(uDeep, uShallow, 0.35 + 0.45 * fresnel);
        vec3 H = normalize(V + normalize(uSunDir));
        float spec = pow(max(dot(N, H), 0.0), 180.0) * 1.4;
        vec3 col = base + vec3(0.85, 0.94, 1.0) * fresnel * 0.55 + vec3(1.0, 0.96, 0.88) * spec;
        gl_FragColor = vec4(col, clamp(0.82 + 0.16 * fresnel, 0.0, 1.0));
      }
    `,
  });
}

/** Hook deterministic wind sway vertex shader onto foliage MeshStandardMaterial/MeshPhysicalMaterial. */
export function attachFoliageWindShader(
  material: THREE.MeshStandardMaterial,
  windStrengthRef: { value: number },
  timeRef: { value: number }
): void {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = timeRef;
    shader.uniforms.uWindStrength = windStrengthRef;
    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindStrength;\n` +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vec4 wpWind = modelMatrix * vec4(transformed, 1.0);
         float hFactor = clamp(position.y * 0.45, 0.0, 1.5);
         float sway = sin(uWindTime * 1.9 + wpWind.x * 1.3 + wpWind.z * 0.9) * 0.06 * uWindStrength * hFactor;
         float flutter = cos(uWindTime * 4.3 + wpWind.x * 5.1 + wpWind.y * 3.7) * 0.015 * uWindStrength * hFactor;
         transformed.x += sway + flutter;
         transformed.z += sway * 0.6 - flutter * 0.5;`
      );
  };
  material.customProgramCacheKey = () => 'foliage-wind-v3';
  material.needsUpdate = true;
}
