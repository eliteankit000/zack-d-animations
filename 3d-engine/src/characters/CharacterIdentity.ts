/**
 * CharacterIdentity.ts
 * Complete Universal Character Category Detector & Identity Blueprint Specification.
 * Supports all 18 required character archetypes without forcing a single style.
 */

import type { VisualStylePreset } from '../core/StyleBible.js';

export type CharacterCategory =
  | 'realistic-human'
  | 'stylized-human'
  | 'historical'
  | 'fantasy'
  | 'scifi'
  | 'animal-wildlife'
  | 'bird-aquatic'
  | 'insect-microbe'
  | 'robot-android'
  | 'mechanical'
  | 'humanoid-creature'
  | 'monster-imaginary'
  | 'cartoon'
  | 'stick-figure'
  | 'voxel'
  | 'low-poly'
  | 'abstract'
  | 'hybrid-organic-mechanical';

export type RigArchetype = 'biped-human' | 'quadruped' | 'avian-winged' | 'aquatic' | 'hexapod-insect' | 'robot-articulated' | 'minimal-symbolic';

export interface CharacterProportions {
  headToBodyRatio: number;
  shoulderWidthM: number;
  hipWidthM: number;
  armLengthM: number;
  legLengthM: number;
  torsoLengthM: number;
  build: 'slender' | 'average' | 'athletic' | 'stocky' | 'heavy' | 'chibi' | 'lanky';
}

export interface CharacterIdentityBlueprint {
  id: string;
  version: number;
  name: string;
  category: CharacterCategory;
  visualStyle: VisualStylePreset;
  ageAppearance?: string;
  proportions: CharacterProportions;
  heightMeters: number;
  headShape: 'oval' | 'angular' | 'round' | 'heart' | 'helmeted' | 'animal-snout' | 'geometric';
  facialStructure: {
    jawWidth: number;
    cheekboneProminence: number;
    browRidge: number;
    hasFacialMusculature: boolean;
  };
  eyeShapeAndColor: {
    shape: 'almond' | 'round' | 'narrow' | 'visor' | 'compound' | 'symbolic';
    irisColor: string;
    scleraColor: string;
    glowEmissive?: string;
  };
  noseAndMouthStructure: {
    noseBridge: number;
    noseWidth: number;
    lipFullness: number;
    mouthWidth: number;
  };
  hair: {
    style: 'short-swept' | 'long-layered' | 'curly' | 'buzz' | 'ponytail' | 'mane' | 'none' | 'helmet' | 'crest';
    color: string;
    roughness: number;
  };
  surface: {
    kind: 'skin' | 'fur' | 'feathers' | 'scales' | 'chitin' | 'metal' | 'ceramic' | 'clay' | 'voxel' | 'matte';
    primaryColor: string;
    secondaryColor: string;
    roughness: number;
    subsurfaceColor?: string;
  };
  clothing: {
    style: string;
    topColor: string;
    bottomColor: string;
    footwearColor: string;
    accentColor: string;
    hasCoatOrCape?: boolean;
  };
  accessories: Array<{
    id: string;
    kind: 'glasses' | 'watch' | 'hat' | 'backpack' | 'stethoscope' | 'toolbelt' | 'visor' | 'collar' | 'crown' | 'prop-holster';
    color: string;
    attachedToBone: string;
  }>;
  distinguishingCharacteristics: string[];
  personalityProfile: {
    temperament: 'calm' | 'energetic' | 'focused' | 'anxious' | 'warm' | 'stoic' | 'playful';
    defaultExpression: string;
    postureConfidence: number; // 0..1
  };
  movementCharacteristics: {
    gaitStrideM: number;
    cadenceHz: number;
    armSwingAmp: number;
    weightShiftAmp: number;
    stiffness: number; // 0 fluid .. 1 mechanical
  };
  voiceAssociation?: {
    voiceId: string;
    pitchHz: number;
    speakingRateWps: number;
  };
  materialDefs: Record<string, string>;
  riggingConfig: {
    archetype: RigArchetype;
    ikLimbs: Array<'armL' | 'armR' | 'legL' | 'legR'>;
    hasFacialBlendShapes: boolean;
    hasFingerRig: boolean;
  };
  textureRefs: Record<string, string>;
  animationCapabilities: string[];
  modelUri?: string; // optional GLTF/GLB path (e.g. hero_male.glb or Blender export)
}

const CATEGORY_KEYWORDS: Array<[CharacterCategory, RegExp]> = [
  ['stick-figure', /\b(stick[- ]?figure|stickman)\b/i],
  ['voxel', /\b(voxel|blocky|minecraft)\b/i],
  ['low-poly', /\b(low[- ]?poly|faceted)\b/i],
  ['cartoon', /\b(cartoon|toon|chibi|comic)\b/i],
  ['abstract', /\b(abstract|geometric spirit|energy being|silhouette)\b/i],
  ['hybrid-organic-mechanical', /\b(cyborg|biomech|bionic|hybrid)\b/i],
  ['robot-android', /\b(robot|android|automaton|droid|ai body)\b/i],
  ['mechanical', /\b(mech|mechanical|clockwork|golem|turret-walker|machine-character)\b/i],
  ['insect-microbe', /\b(insect|ant|bee|beetle|spider|microbe|bacteria|virus|cell creature)\b/i],
  ['bird-aquatic', /\b(bird|eagle|owl|crow|fish|whale|dolphin|shark|octopus|penguin)\b/i],
  ['animal-wildlife', /\b(dog|cat|wolf|fox|lion|deer|horse|bear|elephant|wildlife|animal)\b/i],
  ['monster-imaginary', /\b(monster|dragon|beast|kaiju|leviathan|kraken)\b/i],
  ['humanoid-creature', /\b(elf|orc|goblin|alien humanoid|mermaid|centaur|creature)\b/i],
  ['scifi', /\b(astronaut|space|scifi|sci-fi|cyberpunk|pilot|spaceman)\b/i],
  ['fantasy', /\b(wizard|mage|knight|sorcerer|paladin|fantasy)\b/i],
  ['historical', /\b(ancient|roman|medieval|victorian|historical|pharaoh|samurai|18th century|19th century)\b/i],
  ['stylized-human', /\b(stylized|pixar|anime|clay|stop-motion)\b/i],
];

export function detectCharacterCategory(description: string, styleHint?: VisualStylePreset): CharacterCategory {
  for (const [cat, re] of CATEGORY_KEYWORDS) {
    if (re.test(description)) return cat;
  }
  if (styleHint === 'voxel') return 'voxel';
  if (styleHint === 'low-poly') return 'low-poly';
  if (styleHint === 'anime' || styleHint === 'pixar-stylized' || styleHint === 'clay' || styleHint === 'stop-motion' || styleHint === 'stylized-realism') {
    return 'stylized-human';
  }
  if (styleHint === 'futuristic-scifi') return 'scifi';
  if (styleHint === 'historical-cinematic') return 'historical';
  return 'realistic-human';
}

export function createCharacterBlueprint(
  input: Partial<CharacterIdentityBlueprint> & { id: string; name: string; description?: string; visualStyle?: VisualStylePreset }
): CharacterIdentityBlueprint {
  const style = input.visualStyle ?? 'hyperrealistic-cinematic';
  const category = input.category ?? detectCharacterCategory(input.description ?? input.name, style);
  const isNonHumanRig =
    category === 'animal-wildlife' || category === 'bird-aquatic' || category === 'insect-microbe';

  const defaultRig: RigArchetype =
    category === 'animal-wildlife'
      ? 'quadruped'
      : category === 'bird-aquatic'
        ? 'avian-winged'
        : category === 'insect-microbe'
          ? 'hexapod-insect'
          : category === 'robot-android' || category === 'mechanical'
            ? 'robot-articulated'
            : category === 'stick-figure'
              ? 'minimal-symbolic'
              : 'biped-human';

  const defaultHeight =
    category === 'insect-microbe'
      ? 0.08
      : category === 'bird-aquatic'
        ? 0.55
        : category === 'animal-wildlife'
          ? 0.95
          : category === 'monster-imaginary'
            ? 2.6
            : 1.76;

  return {
    id: input.id,
    version: input.version ?? 1,
    name: input.name,
    category,
    visualStyle: style,
    ageAppearance: input.ageAppearance ?? (isNonHumanRig ? undefined : 'adult'),
    heightMeters: input.heightMeters ?? defaultHeight,
    proportions: {
      headToBodyRatio: category === 'cartoon' || style === 'clay' ? 0.24 : 0.135,
      shoulderWidthM: 0.43,
      hipWidthM: 0.31,
      armLengthM: 0.63,
      legLengthM: 0.88,
      torsoLengthM: 0.54,
      build: 'average',
      ...(input.proportions ?? {}),
    },
    headShape: input.headShape ?? (category === 'robot-android' || category === 'mechanical' ? 'helmeted' : category === 'voxel' ? 'geometric' : 'oval'),
    facialStructure: {
      jawWidth: 0.5,
      cheekboneProminence: 0.5,
      browRidge: 0.45,
      hasFacialMusculature: !['stick-figure', 'voxel', 'abstract', 'mechanical'].includes(category),
      ...(input.facialStructure ?? {}),
    },
    eyeShapeAndColor: {
      shape: category === 'robot-android' || category === 'mechanical' ? 'visor' : category === 'insect-microbe' ? 'compound' : 'almond',
      irisColor: '#486B82',
      scleraColor: '#F3EFEA',
      ...(input.eyeShapeAndColor ?? {}),
    },
    noseAndMouthStructure: {
      noseBridge: 0.5,
      noseWidth: 0.48,
      lipFullness: 0.48,
      mouthWidth: 0.5,
      ...(input.noseAndMouthStructure ?? {}),
    },
    hair: {
      style: category === 'robot-android' || category === 'mechanical' || category === 'animal-wildlife' || category === 'bird-aquatic' || category === 'insect-microbe' ? 'none' : 'short-swept',
      color: '#3A281C',
      roughness: 0.68,
      ...(input.hair ?? {}),
    },
    surface: {
      kind:
        category === 'robot-android' || category === 'mechanical'
          ? 'metal'
          : category === 'animal-wildlife'
            ? 'fur'
            : category === 'bird-aquatic'
              ? 'feathers'
              : category === 'insect-microbe'
                ? 'chitin'
                : category === 'voxel'
                  ? 'voxel'
                  : style === 'clay'
                    ? 'clay'
                    : 'skin',
      primaryColor: category === 'robot-android' || category === 'mechanical' ? '#8D99A6' : '#E0AF92',
      secondaryColor: category === 'robot-android' || category === 'mechanical' ? '#2A3440' : '#C88E6E',
      roughness: category === 'robot-android' || category === 'mechanical' ? 0.32 : 0.52,
      subsurfaceColor: '#D96452',
      ...(input.surface ?? {}),
    },
    clothing: {
      style: category === 'historical' ? 'woven-tunic' : category === 'scifi' ? 'flight-suit' : 'tailored-casual',
      topColor: '#2B4C73',
      bottomColor: '#232B3A',
      footwearColor: '#2B2522',
      accentColor: '#C8914B',
      ...(input.clothing ?? {}),
    },
    accessories: input.accessories ?? [],
    distinguishingCharacteristics: input.distinguishingCharacteristics ?? [],
    personalityProfile: {
      temperament: 'focused',
      defaultExpression: 'neutral',
      postureConfidence: 0.72,
      ...(input.personalityProfile ?? {}),
    },
    movementCharacteristics: {
      gaitStrideM: 0.72,
      cadenceHz: 1.75,
      armSwingAmp: 0.35,
      weightShiftAmp: 0.024,
      stiffness: category === 'robot-android' || category === 'mechanical' ? 0.8 : 0.15,
      ...(input.movementCharacteristics ?? {}),
    },
    voiceAssociation: input.voiceAssociation,
    materialDefs: input.materialDefs ?? {},
    riggingConfig: {
      archetype: defaultRig,
      ikLimbs: defaultRig === 'biped-human' || defaultRig === 'robot-articulated' ? ['armL', 'armR', 'legL', 'legR'] : [],
      hasFacialBlendShapes: !['stick-figure', 'voxel', 'abstract'].includes(category),
      hasFingerRig: defaultRig === 'biped-human',
      ...(input.riggingConfig ?? {}),
    },
    textureRefs: input.textureRefs ?? {},
    animationCapabilities: input.animationCapabilities ?? ['idle', 'walk', 'turn', 'reach', 'grab', 'hold', 'hand-off', 'look', 'speak', 'react'],
    modelUri: input.modelUri,
  };
}
