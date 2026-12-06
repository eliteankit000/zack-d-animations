/**
 * EnvironmentDesigner.ts & EnvironmentRegistry.ts
 * Universal environment taxonomy & blueprint specification covering all 19 environment types:
 * indoor, outdoor, city, forest, mountain, ocean, desert, laboratory, hospital,
 * historical, industrial, home, street, space, underground, fantasy, abstract, studio-void, medical-macro.
 */

export type EnvironmentCategory =
  | 'indoor'
  | 'restaurant'
  | 'outdoor'
  | 'city'
  | 'forest'
  | 'mountain'
  | 'ocean'
  | 'desert'
  | 'laboratory'
  | 'hospital'
  | 'historical'
  | 'industrial'
  | 'home'
  | 'street'
  | 'space'
  | 'underground'
  | 'fantasy'
  | 'abstract'
  | 'studio-void'
  | 'medical-macro';

export interface EnvironmentZoneConnection {
  fromZoneId: string;
  toZoneId: string;
  portalPosition: [number, number, number];
  portalDirection: [number, number, number];
  kind: 'doorway' | 'corridor' | 'path' | 'window-portal' | 'scale-dive';
}

export interface EnvironmentBlueprint {
  id: string;
  name: string;
  category: EnvironmentCategory;
  origin: [number, number, number];
  sizeM: [number, number, number];
  terrainReliefM: number;
  waterLevelM?: number;
  foliageCount: number;
  rockCount: number;
  architectureProps: boolean;
  openPortals?: Array<'-z' | '+z' | '-x' | '+x'>;
  includeWindow?: boolean;
  atmosphere: {
    skyZenith: string;
    skyHorizon: string;
    sunColor: string;
    fogColor: string;
    fogDensity: number;
    windStrength: number;
    particleKind: 'none' | 'dust' | 'pollen' | 'rain' | 'snow' | 'spores';
  };
  seed: string;
}

export function detectEnvironmentCategory(description: string): EnvironmentCategory {
  const rules: Array<[EnvironmentCategory, RegExp]> = [
    ['medical-macro', /\b(blood vessel|synapse|cell membrane|inside body|artery|organ cavity|x-ray)\b/i],
    ['studio-void', /\b(studio void|seamless backdrop|sky void)\b/i],
    ['forest', /\b(forest|woods|trees|jungle|grove|pine|clearing)\b/i],
    ['mountain', /\b(mountain|alpine|peak|cliff|ridge|canyon)\b/i],
    ['ocean', /\b(ocean|sea|underwater|coast|reef|lake)\b/i],
    ['desert', /\b(desert|dune|sand|arid|sahara)\b/i],
    ['laboratory', /\b(lab|laboratory|cleanroom|research room|microscope room)\b/i],
    ['hospital', /\b(hospital|clinic|operating room|ward|icu)\b/i],
    ['restaurant', /\b(restaurant|cafe|bistro|diner|dining room|eatery)\b/i],
    ['industrial', /\b(workshop|factory|industrial|foundry|hangar|machine shop)\b/i],
    ['city', /\b(city|downtown|skyline|urban|metropolis)\b/i],
    ['street', /\b(street|road|alley|sidewalk|avenue)\b/i],
    ['home', /\b(home|kitchen|living room|bedroom|apartment|cabin)\b/i],
    ['historical', /\b(ancient|temple|castle|medieval|ruins|roman|historical)\b/i],
    ['space', /\b(space|orbit|planet|asteroid|nebula|spaceship|cosmos)\b/i],
    ['underground', /\b(cave|cavern|tunnel|subway|mine|underground)\b/i],
    ['fantasy', /\b(fantasy|floating island|magic|enchanted|mystical)\b/i],
    ['abstract', /\b(abstract|minimalist void|geometric world)\b/i],
    ['indoor', /\b(room|interior|hallway|corridor|office|studio)\b/i],
  ];
  for (const [cat, re] of rules) {
    if (re.test(description)) return cat;
  }
  return 'outdoor';
}

export class EnvironmentDesigner {
  public static createBlueprint(
    input: Partial<EnvironmentBlueprint> & { id: string; name: string; description?: string }
  ): EnvironmentBlueprint {
    const category = input.category ?? detectEnvironmentCategory(input.description ?? input.name);
    const isOutdoor = ['forest', 'mountain', 'ocean', 'desert', 'city', 'street', 'historical', 'fantasy', 'outdoor'].includes(category);
    const isSpace = category === 'space' || category === 'abstract';

    return {
      id: input.id,
      name: input.name,
      category,
      origin: input.origin ?? [0, 0, 0],
      sizeM: input.sizeM ?? (isOutdoor ? [40, 16, 40] : [10, 4.5, 10]),
      terrainReliefM: input.terrainReliefM ?? (category === 'mountain' ? 4.5 : category === 'forest' ? 1.4 : 0),
      waterLevelM: input.waterLevelM,
      foliageCount: input.foliageCount ?? (category === 'forest' ? 28 : category === 'mountain' ? 10 : category === 'street' ? 4 : 0),
      rockCount: input.rockCount ?? (category === 'forest' || category === 'mountain' || category === 'desert' ? 18 : 0),
      architectureProps: input.architectureProps ?? !isOutdoor,
      openPortals: input.openPortals ?? (category === 'home' ? ['+z'] : []),
      includeWindow: input.includeWindow ?? (category === 'home' || category === 'indoor' || category === 'laboratory' || category === 'hospital'),
      atmosphere: {
        skyZenith: isSpace ? '#060A14' : category === 'industrial' ? '#495866' : '#2E6299',
        skyHorizon: isSpace ? '#121E36' : category === 'desert' ? '#EAD3B3' : '#C2DFF2',
        sunColor: category === 'industrial' ? '#FFD7A3' : '#FFF4DE',
        fogColor: isSpace ? '#0A1020' : category === 'forest' ? '#B9D1C8' : '#C8DCE8',
        fogDensity: category === 'forest' ? 0.018 : isSpace ? 0.004 : 0.008,
        windStrength: category === 'forest' || category === 'mountain' ? 0.75 : 0.15,
        particleKind: category === 'forest' ? 'pollen' : category === 'space' ? 'spores' : 'dust',
        ...(input.atmosphere ?? {}),
      },
      seed: input.seed ?? input.id,
    };
  }
}
