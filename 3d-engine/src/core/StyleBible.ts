/**
 * StyleBible.ts
 * Establishes complete art direction before generating any assets.
 * Preserves technical quality while adapting visual language to any genre/style.
 */

export type VisualStylePreset =
  | 'photorealistic'
  | 'hyperrealistic-cinematic'
  | 'documentary-realism'
  | 'stylized-realism'
  | 'pixar-stylized'
  | 'anime'
  | 'low-poly'
  | 'voxel'
  | 'clay'
  | 'stop-motion'
  | 'scientific-visualization'
  | 'medical-visualization'
  | 'futuristic-scifi'
  | 'historical-cinematic';

export interface StyleBible {
  id: string;
  title: string;
  genre: string;
  stylePreset: VisualStylePreset;
  realismLevel: number; // 0 (abstract/low-poly) .. 1 (photoreal)
  explicitReferenceOverride: boolean;
  allowEditorialCuts: boolean;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  colorPalette: {
    primary: string;
    secondary: string;
    accent: string;
    background: string;
    shadowTint: string;
    highlightTint: string;
    semanticColors: Record<string, string>;
  };
  materialLanguage: {
    baseRoughnessBias: number;
    microDetailStrength: number;
    useSubsurfaceSkin: boolean;
    useStylizedBands: boolean;
    wearAndImperfection: number; // 0..1
  };
  characterDesignLanguage: {
    defaultProportionStyle: 'anatomical' | 'heroic' | 'chibi' | 'voxel' | 'low-poly' | 'stick';
    facialDetailLevel: 'full-musculature' | 'stylized-expressive' | 'minimal';
    clothingDetail: 'tailored-layered' | 'clean-sculpted' | 'schematic';
  };
  objectDesignLanguage: {
    edgeBevelPolicy: 'chamfered-realistic' | 'faceted-clean' | 'blocky-voxel';
    mechanicalDensity: 'high-precision' | 'readable-clean' | 'minimal';
  };
  environmentDesignLanguage: {
    worldScale: 'macro' | 'human' | 'architectural' | 'landscape' | 'cosmic';
    foliageDensity: number;
    proceduralVariation: number;
  };
  lightingDirection: {
    keyTemperatureK: number;
    fillRatio: number;
    rimStrength: number;
    volumetricAtmosphere: number;
    naturalBounce: boolean;
  };
  cameraLanguage: {
    defaultFovMm: number; // focal length in 35mm equiv (e.g. 35, 50, 85)
    smoothingC1: number;
    apertureFStop: number;
    motionBlurAmount: number;
    preferredMoves: Array<'dolly' | 'orbit' | 'crane' | 'tracking' | 'fly-through' | 'macro' | 'rack-focus'>;
  };
  animationStyle: {
    weightScale: number;
    anticipationAmount: number;
    secondaryMotionStrength: number;
    steppedFramerate?: number; // e.g. 12 for stop-motion on twos
  };
  renderingConfig: {
    toneMapping: 'aces' | 'agx' | 'neutral';
    exposure: number;
    maxBloom: number;
    saturation: number;
    contrast: number;
    grain: number;
    vignette: number;
  };
}

export function createStyleBible(
  preset: VisualStylePreset,
  overrides: Partial<StyleBible> & { title?: string; genre?: string } = {}
): StyleBible {
  const presets: Record<VisualStylePreset, Omit<StyleBible, 'id' | 'title' | 'genre'>> = {
    'photorealistic': {
      stylePreset: 'photorealistic',
      realismLevel: 1.0,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: {
        primary: '#D9C5B2',
        secondary: '#4A5D6E',
        accent: '#E08E45',
        background: '#1C2229',
        shadowTint: '#1E2833',
        highlightTint: '#FFF6E8',
        semanticColors: { key: '#FFF4E0', danger: '#C83E37', safe: '#4CA673' },
      },
      materialLanguage: { baseRoughnessBias: 0.0, microDetailStrength: 0.9, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.75 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'full-musculature', clothingDetail: 'tailored-layered' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'high-precision' },
      environmentDesignLanguage: { worldScale: 'human', foliageDensity: 1.0, proceduralVariation: 0.85 },
      lightingDirection: { keyTemperatureK: 5400, fillRatio: 0.35, rimStrength: 0.45, volumetricAtmosphere: 0.35, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 45, smoothingC1: 0.88, apertureFStop: 2.8, motionBlurAmount: 0.35, preferredMoves: ['dolly', 'tracking', 'orbit', 'rack-focus'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 0.85, secondaryMotionStrength: 0.85 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.14, saturation: 1.0, contrast: 1.04, grain: 0.012, vignette: 0.22 },
    },
    'hyperrealistic-cinematic': {
      stylePreset: 'hyperrealistic-cinematic',
      realismLevel: 0.98,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: {
        primary: '#E0C8B0',
        secondary: '#2D4159',
        accent: '#E39A48',
        background: '#121821',
        shadowTint: '#16202C',
        highlightTint: '#FFF1DB',
        semanticColors: { warm: '#FF9E44', cool: '#6CB4EE', alert: '#D9433B' },
      },
      materialLanguage: { baseRoughnessBias: -0.04, microDetailStrength: 1.0, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.82 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'full-musculature', clothingDetail: 'tailored-layered' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'high-precision' },
      environmentDesignLanguage: { worldScale: 'landscape', foliageDensity: 1.0, proceduralVariation: 0.9 },
      lightingDirection: { keyTemperatureK: 4800, fillRatio: 0.28, rimStrength: 0.65, volumetricAtmosphere: 0.48, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 38, smoothingC1: 0.92, apertureFStop: 2.2, motionBlurAmount: 0.4, preferredMoves: ['dolly', 'fly-through', 'crane', 'tracking'] },
      animationStyle: { weightScale: 1.05, anticipationAmount: 0.9, secondaryMotionStrength: 0.9 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.02, maxBloom: 0.18, saturation: 1.02, contrast: 1.06, grain: 0.014, vignette: 0.26 },
    },
    'documentary-realism': {
      stylePreset: 'documentary-realism',
      realismLevel: 0.94,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: {
        primary: '#DFD7CC',
        secondary: '#52708A',
        accent: '#E3A842',
        background: '#5BC4F0',
        shadowTint: '#2B4257',
        highlightTint: '#FFFDF8',
        semanticColors: { highlight: '#FFB23F', oxygen: '#D62839', neural: '#4FD1E8' },
      },
      materialLanguage: { baseRoughnessBias: 0.0, microDetailStrength: 0.85, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.55 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'full-musculature', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'high-precision' },
      environmentDesignLanguage: { worldScale: 'human', foliageDensity: 0.85, proceduralVariation: 0.8 },
      lightingDirection: { keyTemperatureK: 5600, fillRatio: 0.45, rimStrength: 0.5, volumetricAtmosphere: 0.22, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 50, smoothingC1: 0.95, apertureFStop: 4.0, motionBlurAmount: 0.25, preferredMoves: ['dolly', 'orbit', 'macro'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 0.7, secondaryMotionStrength: 0.75 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.14, saturation: 0.96, contrast: 1.02, grain: 0.01, vignette: 0.2 },
    },
    'medical-visualization': {
      stylePreset: 'medical-visualization',
      realismLevel: 0.9,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '9:16',
      colorPalette: {
        primary: '#E8A5B0',
        secondary: '#5BC4F0',
        accent: '#FFB23F',
        background: '#5BC4F0',
        shadowTint: '#1F3147',
        highlightTint: '#FFF8F0',
        semanticColors: { artery: '#C81E32', vein: '#3B429E', nerve: '#FFD447', drug: '#2F9BFF', toxin: '#9E47E6' },
      },
      materialLanguage: { baseRoughnessBias: -0.1, microDetailStrength: 0.88, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.35 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'full-musculature', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'macro', foliageDensity: 0.0, proceduralVariation: 0.65 },
      lightingDirection: { keyTemperatureK: 5500, fillRatio: 0.5, rimStrength: 0.65, volumetricAtmosphere: 0.25, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 58, smoothingC1: 0.95, apertureFStop: 3.5, motionBlurAmount: 0.2, preferredMoves: ['dolly', 'fly-through', 'macro', 'orbit'] },
      animationStyle: { weightScale: 0.95, anticipationAmount: 0.6, secondaryMotionStrength: 0.8 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.22, saturation: 1.0, contrast: 1.03, grain: 0.008, vignette: 0.24 },
    },
    'scientific-visualization': {
      stylePreset: 'scientific-visualization',
      realismLevel: 0.88,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: {
        primary: '#64B5F6',
        secondary: '#1B2838',
        accent: '#4DD0E1',
        background: '#0F1824',
        shadowTint: '#09101A',
        highlightTint: '#E8F7FF',
        semanticColors: { energy: '#FFB74D', membrane: '#BA68C8', active: '#4DB6AC' },
      },
      materialLanguage: { baseRoughnessBias: -0.08, microDetailStrength: 0.8, useSubsurfaceSkin: false, useStylizedBands: false, wearAndImperfection: 0.3 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'stylized-expressive', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'high-precision' },
      environmentDesignLanguage: { worldScale: 'macro', foliageDensity: 0.0, proceduralVariation: 0.7 },
      lightingDirection: { keyTemperatureK: 6000, fillRatio: 0.42, rimStrength: 0.75, volumetricAtmosphere: 0.45, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 52, smoothingC1: 0.94, apertureFStop: 4.5, motionBlurAmount: 0.25, preferredMoves: ['fly-through', 'macro', 'orbit'] },
      animationStyle: { weightScale: 0.9, anticipationAmount: 0.5, secondaryMotionStrength: 0.7 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.25, saturation: 1.02, contrast: 1.05, grain: 0.005, vignette: 0.22 },
    },
    'stylized-realism': {
      stylePreset: 'stylized-realism',
      realismLevel: 0.75,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#E8B898', secondary: '#3E6B99', accent: '#F29F3D', background: '#263342', shadowTint: '#202B38', highlightTint: '#FFF4E0', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.08, microDetailStrength: 0.55, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.45 },
      characterDesignLanguage: { defaultProportionStyle: 'heroic', facialDetailLevel: 'stylized-expressive', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'human', foliageDensity: 0.85, proceduralVariation: 0.75 },
      lightingDirection: { keyTemperatureK: 4900, fillRatio: 0.42, rimStrength: 0.65, volumetricAtmosphere: 0.3, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 42, smoothingC1: 0.9, apertureFStop: 3.2, motionBlurAmount: 0.3, preferredMoves: ['dolly', 'orbit', 'tracking'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 1.0, secondaryMotionStrength: 0.85 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.02, maxBloom: 0.16, saturation: 1.05, contrast: 1.03, grain: 0.008, vignette: 0.2 },
    },
    'pixar-stylized': {
      stylePreset: 'pixar-stylized',
      realismLevel: 0.68,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#F2C4A2', secondary: '#3D7DC4', accent: '#FFB833', background: '#88C8F2', shadowTint: '#2E3B59', highlightTint: '#FFF6E3', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.12, microDetailStrength: 0.42, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.3 },
      characterDesignLanguage: { defaultProportionStyle: 'heroic', facialDetailLevel: 'stylized-expressive', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'human', foliageDensity: 0.9, proceduralVariation: 0.75 },
      lightingDirection: { keyTemperatureK: 4500, fillRatio: 0.48, rimStrength: 0.72, volumetricAtmosphere: 0.25, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 40, smoothingC1: 0.9, apertureFStop: 2.8, motionBlurAmount: 0.3, preferredMoves: ['dolly', 'crane', 'tracking'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 1.25, secondaryMotionStrength: 1.0 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.05, maxBloom: 0.15, saturation: 1.1, contrast: 1.02, grain: 0.004, vignette: 0.16 },
    },
    'anime': {
      stylePreset: 'anime',
      realismLevel: 0.35,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#FCE1CE', secondary: '#2E5A88', accent: '#FF6B4A', background: '#74B9FF', shadowTint: '#3A4A7A', highlightTint: '#FFFFFF', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.25, microDetailStrength: 0.15, useSubsurfaceSkin: false, useStylizedBands: true, wearAndImperfection: 0.1 },
      characterDesignLanguage: { defaultProportionStyle: 'heroic', facialDetailLevel: 'stylized-expressive', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'faceted-clean', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'landscape', foliageDensity: 0.8, proceduralVariation: 0.6 },
      lightingDirection: { keyTemperatureK: 5500, fillRatio: 0.55, rimStrength: 0.85, volumetricAtmosphere: 0.2, naturalBounce: false },
      cameraLanguage: { defaultFovMm: 45, smoothingC1: 0.85, apertureFStop: 5.6, motionBlurAmount: 0.2, preferredMoves: ['dolly', 'crane', 'orbit'] },
      animationStyle: { weightScale: 0.9, anticipationAmount: 1.2, secondaryMotionStrength: 0.9 },
      renderingConfig: { toneMapping: 'neutral', exposure: 1.05, maxBloom: 0.18, saturation: 1.12, contrast: 1.06, grain: 0.0, vignette: 0.14 },
    },
    'low-poly': {
      stylePreset: 'low-poly',
      realismLevel: 0.2,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#E8B89A', secondary: '#457B9D', accent: '#F4A261', background: '#A8DADC', shadowTint: '#1D3557', highlightTint: '#F1FAEE', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.3, microDetailStrength: 0.05, useSubsurfaceSkin: false, useStylizedBands: false, wearAndImperfection: 0.05 },
      characterDesignLanguage: { defaultProportionStyle: 'low-poly', facialDetailLevel: 'minimal', clothingDetail: 'schematic' },
      objectDesignLanguage: { edgeBevelPolicy: 'faceted-clean', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'landscape', foliageDensity: 0.65, proceduralVariation: 0.65 },
      lightingDirection: { keyTemperatureK: 5000, fillRatio: 0.45, rimStrength: 0.4, volumetricAtmosphere: 0.18, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 38, smoothingC1: 0.9, apertureFStop: 8.0, motionBlurAmount: 0.15, preferredMoves: ['orbit', 'fly-through', 'crane'] },
      animationStyle: { weightScale: 0.9, anticipationAmount: 1.0, secondaryMotionStrength: 0.4 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.08, saturation: 1.06, contrast: 1.0, grain: 0.0, vignette: 0.15 },
    },
    'voxel': {
      stylePreset: 'voxel',
      realismLevel: 0.15,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#E8B692', secondary: '#3B6E8C', accent: '#F2B134', background: '#8ED1FC', shadowTint: '#213447', highlightTint: '#FFF8E7', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.35, microDetailStrength: 0.08, useSubsurfaceSkin: false, useStylizedBands: false, wearAndImperfection: 0.1 },
      characterDesignLanguage: { defaultProportionStyle: 'voxel', facialDetailLevel: 'minimal', clothingDetail: 'schematic' },
      objectDesignLanguage: { edgeBevelPolicy: 'blocky-voxel', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'landscape', foliageDensity: 0.7, proceduralVariation: 0.6 },
      lightingDirection: { keyTemperatureK: 5200, fillRatio: 0.45, rimStrength: 0.35, volumetricAtmosphere: 0.15, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 42, smoothingC1: 0.88, apertureFStop: 8.0, motionBlurAmount: 0.1, preferredMoves: ['orbit', 'dolly', 'crane'] },
      animationStyle: { weightScale: 0.85, anticipationAmount: 1.1, secondaryMotionStrength: 0.25 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.08, saturation: 1.05, contrast: 1.0, grain: 0.0, vignette: 0.12 },
    },
    'clay': {
      stylePreset: 'clay',
      realismLevel: 0.55,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#E2A687', secondary: '#4C7A9E', accent: '#E07A5F', background: '#F4F1DE', shadowTint: '#3D405B', highlightTint: '#FFF9EC', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.25, microDetailStrength: 0.6, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.5 },
      characterDesignLanguage: { defaultProportionStyle: 'chibi', facialDetailLevel: 'stylized-expressive', clothingDetail: 'clean-sculpted' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'human', foliageDensity: 0.75, proceduralVariation: 0.7 },
      lightingDirection: { keyTemperatureK: 4200, fillRatio: 0.45, rimStrength: 0.55, volumetricAtmosphere: 0.1, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 50, smoothingC1: 0.9, apertureFStop: 2.8, motionBlurAmount: 0.15, preferredMoves: ['dolly', 'orbit', 'macro'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 1.15, secondaryMotionStrength: 0.6 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.08, saturation: 1.0, contrast: 1.0, grain: 0.01, vignette: 0.18 },
    },
    'stop-motion': {
      stylePreset: 'stop-motion',
      realismLevel: 0.65,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#D9A78A', secondary: '#556B7A', accent: '#D66840', background: '#2A2521', shadowTint: '#1C1917', highlightTint: '#FFEBD6', semanticColors: {} },
      materialLanguage: { baseRoughnessBias: 0.22, microDetailStrength: 0.75, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.7 },
      characterDesignLanguage: { defaultProportionStyle: 'chibi', facialDetailLevel: 'stylized-expressive', clothingDetail: 'tailored-layered' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'readable-clean' },
      environmentDesignLanguage: { worldScale: 'human', foliageDensity: 0.8, proceduralVariation: 0.75 },
      lightingDirection: { keyTemperatureK: 3900, fillRatio: 0.35, rimStrength: 0.6, volumetricAtmosphere: 0.15, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 55, smoothingC1: 0.85, apertureFStop: 2.0, motionBlurAmount: 0.0, preferredMoves: ['dolly', 'orbit', 'macro'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 1.1, secondaryMotionStrength: 0.5, steppedFramerate: 12 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.1, saturation: 0.98, contrast: 1.05, grain: 0.018, vignette: 0.24 },
    },
    'futuristic-scifi': {
      stylePreset: 'futuristic-scifi',
      realismLevel: 0.94,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#B8C6D4', secondary: '#1B2D42', accent: '#2EE6D6', background: '#0A1018', shadowTint: '#09111A', highlightTint: '#E6F7FF', semanticColors: { plasma: '#33E6FF', warning: '#FF5A36' } },
      materialLanguage: { baseRoughnessBias: -0.06, microDetailStrength: 0.9, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.65 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'full-musculature', clothingDetail: 'tailored-layered' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'high-precision' },
      environmentDesignLanguage: { worldScale: 'architectural', foliageDensity: 0.1, proceduralVariation: 0.7 },
      lightingDirection: { keyTemperatureK: 6200, fillRatio: 0.28, rimStrength: 0.8, volumetricAtmosphere: 0.55, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 35, smoothingC1: 0.92, apertureFStop: 2.4, motionBlurAmount: 0.35, preferredMoves: ['fly-through', 'tracking', 'dolly'] },
      animationStyle: { weightScale: 1.0, anticipationAmount: 0.8, secondaryMotionStrength: 0.85 },
      renderingConfig: { toneMapping: 'aces', exposure: 1.0, maxBloom: 0.22, saturation: 1.0, contrast: 1.06, grain: 0.01, vignette: 0.24 },
    },
    'historical-cinematic': {
      stylePreset: 'historical-cinematic',
      realismLevel: 0.96,
      explicitReferenceOverride: false,
      allowEditorialCuts: false,
      aspectRatio: '16:9',
      colorPalette: { primary: '#D2B496', secondary: '#594A3C', accent: '#C87D32', background: '#26201A', shadowTint: '#1F1812', highlightTint: '#FFE9C8', semanticColors: { torch: '#FF9238', daylight: '#EAE4D8' } },
      materialLanguage: { baseRoughnessBias: 0.05, microDetailStrength: 0.95, useSubsurfaceSkin: true, useStylizedBands: false, wearAndImperfection: 0.9 },
      characterDesignLanguage: { defaultProportionStyle: 'anatomical', facialDetailLevel: 'full-musculature', clothingDetail: 'tailored-layered' },
      objectDesignLanguage: { edgeBevelPolicy: 'chamfered-realistic', mechanicalDensity: 'high-precision' },
      environmentDesignLanguage: { worldScale: 'landscape', foliageDensity: 0.95, proceduralVariation: 0.9 },
      lightingDirection: { keyTemperatureK: 3800, fillRatio: 0.32, rimStrength: 0.55, volumetricAtmosphere: 0.45, naturalBounce: true },
      cameraLanguage: { defaultFovMm: 40, smoothingC1: 0.9, apertureFStop: 2.8, motionBlurAmount: 0.3, preferredMoves: ['dolly', 'crane', 'tracking'] },
      animationStyle: { weightScale: 1.08, anticipationAmount: 0.85, secondaryMotionStrength: 0.9 },
      renderingConfig: { toneMapping: 'aces', exposure: 0.98, maxBloom: 0.14, saturation: 0.92, contrast: 1.05, grain: 0.016, vignette: 0.28 },
    },
  };

  const base = presets[preset];
  return {
    id: overrides.id ?? `style-${preset}`,
    title: overrides.title ?? `Production (${preset})`,
    genre: overrides.genre ?? preset,
    ...base,
    ...overrides,
    colorPalette: { ...base.colorPalette, ...(overrides.colorPalette ?? {}), semanticColors: { ...base.colorPalette.semanticColors, ...(overrides.colorPalette?.semanticColors ?? {}) } },
    materialLanguage: { ...base.materialLanguage, ...(overrides.materialLanguage ?? {}) },
    characterDesignLanguage: { ...base.characterDesignLanguage, ...(overrides.characterDesignLanguage ?? {}) },
    objectDesignLanguage: { ...base.objectDesignLanguage, ...(overrides.objectDesignLanguage ?? {}) },
    environmentDesignLanguage: { ...base.environmentDesignLanguage, ...(overrides.environmentDesignLanguage ?? {}) },
    lightingDirection: { ...base.lightingDirection, ...(overrides.lightingDirection ?? {}) },
    cameraLanguage: { ...base.cameraLanguage, ...(overrides.cameraLanguage ?? {}) },
    animationStyle: { ...base.animationStyle, ...(overrides.animationStyle ?? {}) },
    renderingConfig: { ...base.renderingConfig, ...(overrides.renderingConfig ?? {}) },
  };
}
