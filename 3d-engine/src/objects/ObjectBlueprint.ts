/**
 * ObjectBlueprint.ts
 * Universal Object Category Recognition & Permanent Object Identity Blueprint (Section 3.1 & 3.2).
 */

export type ObjectDomainCategory =
  | 'everyday'
  | 'mechanical'
  | 'natural'
  | 'scientific'
  | 'environmental'
  | 'imaginary';

export type ObjectSubcategory =
  | 'furniture'
  | 'electronics'
  | 'household'
  | 'clothing'
  | 'tool'
  | 'vehicle'
  | 'container'
  | 'food'
  | 'accessory'
  | 'engine'
  | 'machine'
  | 'motor'
  | 'industrial'
  | 'robotics'
  | 'mechanical-assembly'
  | 'rock'
  | 'tree'
  | 'leaf'
  | 'flower'
  | 'soil'
  | 'water'
  | 'ice'
  | 'fire'
  | 'organic-structure'
  | 'molecule'
  | 'cell'
  | 'microorganism'
  | 'organ'
  | 'biological-structure'
  | 'scientific-instrument'
  | 'particle-system'
  | 'building'
  | 'road'
  | 'bridge'
  | 'architecture'
  | 'terrain'
  | 'infrastructure'
  | 'interior'
  | 'fantasy-artifact'
  | 'futuristic-tech'
  | 'fictional-machine'
  | 'alien-structure'
  | 'abstract-geometry'
  | 'magical-object';

export interface ObjectBlueprint {
  id: string;
  version: number;
  name: string;
  category: ObjectDomainCategory;
  subcategory: ObjectSubcategory;
  visualDescription: string;
  dimensionsM: [number, number, number]; // width (x), height (y), depth (z)
  proportions: {
    aspectRatioXY: number;
    wallThicknessM?: number;
    bevelRadiusM: number;
  };
  geometryType:
    | 'parametric-machine'
    | 'parametric-furniture'
    | 'lathe-vessel'
    | 'procedural-tree'
    | 'procedural-rock'
    | 'scientific-organ'
    | 'scientific-molecule'
    | 'architectural-module'
    | 'custom-gltf'
    | 'composite-prop';
  topologyRequirements: {
    manifoldRequired: boolean;
    lodLevels: number;
    instanced?: boolean;
  };
  materialAssignments: Record<string, string>;
  textureRefs: Record<string, string>;
  surfaceImperfections: {
    scratches: number;
    wear: number;
    dust: number;
  };
  massKg: number;
  centerOfMassLocal: [number, number, number];
  collisionGeometry: {
    shape: 'box' | 'sphere' | 'capsule' | 'cylinder' | 'compound';
    halfExtents?: [number, number, number];
    radius?: number;
    height?: number;
  };
  interactionCapabilities: Array<'grab' | 'hold' | 'drop' | 'slide' | 'roll' | 'rotate' | 'open-close' | 'deform' | 'break' | 'fluid'>;
  animationCapabilities: string[];
  parentChildRelationships: {
    parentId?: string;
    childIds: string[];
    jointPivotLocal?: [number, number, number];
    jointAxis?: [number, number, number];
  };
  environmentalRelationships: {
    groundedOn?: string;
    containedIn?: string;
    zoneId?: string;
  };
  initialTransform: {
    position: [number, number, number];
    rotationEuler: [number, number, number];
    scale: [number, number, number];
  };
  initialState: string;
  modelUri?: string;
}

const SUBCAT_PATTERNS: Array<[ObjectDomainCategory, ObjectSubcategory, RegExp]> = [
  ['mechanical', 'engine', /\b(engine|piston|crank|turbine|compressor|gearbox)\b/i],
  ['mechanical', 'machine', /\b(machine|press|lathe|clockwork|gear|turntable|generator)\b/i],
  ['mechanical', 'robotics', /\b(robotic arm|actuator|servo|drone|manipulator)\b/i],
  ['everyday', 'furniture', /\b(chair|table|desk|bench|stool|cabinet|shelf|bed)\b/i],
  ['everyday', 'vehicle', /\b(car|truck|bike|bicycle|rover|boat|train|aircraft)\b/i],
  ['everyday', 'container', /\b(mug|cup|glass|bottle|jar|crate|box|can|beaker|flask)\b/i],
  ['everyday', 'tool', /\b(wrench|hammer|screwdriver|scalpel|tweezers|probe|microscope)\b/i],
  ['everyday', 'electronics', /\b(laptop|phone|monitor|oscilloscope|sensor|terminal|console)\b/i],
  ['natural', 'tree', /\b(tree|oak|pine|birch|sapling|trunk|branch)\b/i],
  ['natural', 'rock', /\b(rock|boulder|stone|cliff|pebble|crystal)\b/i],
  ['natural', 'water', /\b(pond|river|stream|water|lake|ocean)\b/i],
  ['natural', 'flower', /\b(flower|fern|bush|shrub|grass|leaf)\b/i],
  ['scientific', 'organ', /\b(heart|brain|lung|liver|stomach|kidney|artery|vein|organ)\b/i],
  ['scientific', 'cell', /\b(cell|neuron|synapse|membrane|mitochondria)\b/i],
  ['scientific', 'molecule', /\b(molecule|dna|helix|protein|enzyme|atom)\b/i],
  ['environmental', 'building', /\b(building|house|lab|workshop|hospital|tower|corridor|doorway|arch)\b/i],
  ['environmental', 'bridge', /\b(bridge|archway|catwalk)\b/i],
  ['imaginary', 'futuristic-tech', /\b(hologram|portal|warp|reactor|energy core|cyber)\b/i],
  ['imaginary', 'fantasy-artifact', /\b(artifact|orb|relic|rune|crystal staff)\b/i],
];

export function detectObjectCategory(description: string): { category: ObjectDomainCategory; subcategory: ObjectSubcategory } {
  for (const [category, subcategory, re] of SUBCAT_PATTERNS) {
    if (re.test(description)) return { category, subcategory };
  }
  return { category: 'everyday', subcategory: 'household' };
}

export function createObjectBlueprint(
  input: Partial<ObjectBlueprint> & { id: string; name: string; description?: string }
): ObjectBlueprint {
  const detected = detectObjectCategory(input.description ?? input.name);
  const category = input.category ?? detected.category;
  const subcategory = input.subcategory ?? detected.subcategory;
  const dims: [number, number, number] = input.dimensionsM ?? [0.4, 0.4, 0.4];

  const defaultGeomType: ObjectBlueprint['geometryType'] =
    subcategory === 'engine' || subcategory === 'machine' || subcategory === 'robotics' || subcategory === 'mechanical-assembly'
      ? 'parametric-machine'
      : subcategory === 'furniture'
        ? 'parametric-furniture'
        : subcategory === 'container'
          ? 'lathe-vessel'
          : subcategory === 'tree'
            ? 'procedural-tree'
            : subcategory === 'rock'
              ? 'procedural-rock'
              : subcategory === 'organ' || subcategory === 'cell'
                ? 'scientific-organ'
                : subcategory === 'molecule'
                  ? 'scientific-molecule'
                  : subcategory === 'building' || subcategory === 'bridge' || subcategory === 'architecture'
                    ? 'architectural-module'
                    : 'composite-prop';

  return {
    id: input.id,
    version: input.version ?? 1,
    name: input.name,
    category,
    subcategory,
    visualDescription: input.visualDescription ?? input.description ?? input.name,
    dimensionsM: dims,
    proportions: {
      aspectRatioXY: dims[0] / Math.max(1e-4, dims[1]),
      wallThicknessM: input.proportions?.wallThicknessM ?? 0.008,
      bevelRadiusM: input.proportions?.bevelRadiusM ?? 0.006,
    },
    geometryType: input.geometryType ?? defaultGeomType,
    topologyRequirements: {
      manifoldRequired: true,
      lodLevels: 2,
      ...(input.topologyRequirements ?? {}),
    },
    materialAssignments: input.materialAssignments ?? {},
    textureRefs: input.textureRefs ?? {},
    surfaceImperfections: {
      scratches: category === 'mechanical' ? 0.55 : 0.25,
      wear: 0.4,
      dust: 0.15,
      ...(input.surfaceImperfections ?? {}),
    },
    massKg: input.massKg ?? (category === 'mechanical' ? 25 : category === 'natural' ? 40 : 1.5),
    centerOfMassLocal: input.centerOfMassLocal ?? [0, dims[1] * 0.45, 0],
    collisionGeometry: input.collisionGeometry ?? {
      shape: 'box',
      halfExtents: [dims[0] * 0.5, dims[1] * 0.5, dims[2] * 0.5],
    },
    interactionCapabilities: input.interactionCapabilities ?? ['grab', 'hold', 'drop', 'slide'],
    animationCapabilities: input.animationCapabilities ?? ['transform', 'state'],
    parentChildRelationships: input.parentChildRelationships ?? { childIds: [] },
    environmentalRelationships: input.environmentalRelationships ?? {},
    initialTransform: input.initialTransform ?? {
      position: [0, 0, 0],
      rotationEuler: [0, 0, 0],
      scale: [1, 1, 1],
    },
    initialState: input.initialState ?? 'rest',
    modelUri: input.modelUri,
  };
}
