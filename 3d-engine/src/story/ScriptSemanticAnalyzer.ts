/**
 * ScriptSemanticAnalyzer.ts
 * Parses raw narration scripts or line arrays into structured cinematic semantics
 * per sentence and semantic phrase: characters, identities, uniforms, locations,
 * time of day, weather, physical actions, targets, intentions, emotions, posture,
 * speed, object interactions, environmental responses, camera & sound intents.
 */

import type { CharacterCategory } from '../characters/CharacterIdentity.js';
import type { EnvironmentCategory } from '../environments/EnvironmentDesigner.js';
import { hashString } from '../core/DeterministicRuntime.js';

export type CanonicalEmotion =
  | 'happy'
  | 'sad'
  | 'fear'
  | 'anger'
  | 'surprise'
  | 'disgust'
  | 'confusion'
  | 'suspicion'
  | 'concentration'
  | 'pain'
  | 'relief'
  | 'nervousness'
  | 'confidence'
  | 'excitement'
  | 'exhaustion'
  | 'neutral';

export type MovementSpeedClass =
  | 'stationary'
  | 'slow-walk'
  | 'walk'
  | 'fast-walk'
  | 'run'
  | 'sprint'
  | 'sneak'
  | 'eating-controlled';

export type BodyPostureType =
  | 'standing'
  | 'seated'
  | 'seated-dining'
  | 'seated-driving'
  | 'walking'
  | 'running'
  | 'leaning-forward'
  | 'crouched-tense'
  | 'recoil';

export type PhysicalActionKind =
  | 'eat'
  | 'drink'
  | 'open-door'
  | 'enter-room'
  | 'enter-vehicle'
  | 'drive'
  | 'chase'
  | 'flee'
  | 'catch'
  | 'talk'
  | 'listen'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'sit'
  | 'stand'
  | 'look'
  | 'reach'
  | 'grab'
  | 'hold'
  | 'handoff'
  | 'react'
  | 'idle';

export type TimeOfDay = 'day' | 'dusk' | 'night' | 'dawn';
export type WeatherCondition = 'clear' | 'rain' | 'snow' | 'fog' | 'wind';

export interface UniformReferenceNote {
  isDocumentedApproximation: boolean;
  verifiedElements: string[];
  approximatedElements: string[];
  notes: string;
}

export interface SemanticCharacterSpec {
  id: string;
  displayName: string;
  role:
    | 'protagonist'
    | 'police-officer'
    | 'suspect'
    | 'listener'
    | 'driver'
    | 'waiter'
    | 'bystander';
  category: CharacterCategory;
  profession?: string;
  nationality?: string;
  clothingStyle: string;
  primaryColorHex: string;
  secondaryColorHex: string;
  uniformNote?: UniformReferenceNote;
  defaultEmotion: CanonicalEmotion;
  heightMeters: number;
  genderHint: 'male' | 'female' | 'neutral';
}

export interface SemanticObjectInteraction {
  objectId: string;
  objectType:
    | 'door'
    | 'chair'
    | 'table'
    | 'plate'
    | 'cutlery'
    | 'food'
    | 'glass'
    | 'vehicle'
    | 'vehicle-door'
    | 'steering-wheel'
    | 'mug'
    | 'prop';
  interaction:
    | 'sit-on'
    | 'grasp-utensil'
    | 'eat-from'
    | 'drink-from'
    | 'open-door'
    | 'close-door'
    | 'enter-seat'
    | 'grip-wheel'
    | 'drive'
    | 'hold'
    | 'touch';
}

export interface SemanticLocationSpec {
  id: string;
  label: string;
  environmentCategory: EnvironmentCategory;
  isInterior: boolean;
  hasDoorway: boolean;
  timeOfDay: TimeOfDay;
  weather: WeatherCondition;
  requiredFixtures: string[];
}

export interface SemanticPhraseAnalysis {
  id: string;
  sentenceIndex: number;
  phraseIndex: number;
  text: string;
  charactersPresent: string[];
  primaryActorId: string;
  action: PhysicalActionKind;
  actionTargetId?: string;
  intention: string;
  emotionalState: CanonicalEmotion;
  facialNotes: string[];
  posture: BodyPostureType;
  movementDirection:
    | 'stationary'
    | 'forward'
    | 'toward-target'
    | 'away-from-target'
    | 'into-interior'
    | 'into-vehicle'
    | 'along-street';
  movementSpeed: MovementSpeedClass;
  objectInteractions: SemanticObjectInteraction[];
  environmentalResponses: string[];
  cameraIntent: string;
  soundEffects: string[];
  continuityNotes: string[];
}

export interface SentenceAnalysis {
  index: number;
  text: string;
  phrases: SemanticPhraseAnalysis[];
}

export interface ScriptSemanticPlan {
  title: string;
  rawScript: string;
  location: SemanticLocationSpec;
  characters: SemanticCharacterSpec[];
  sentences: SentenceAnalysis[];
  allPhrases: SemanticPhraseAnalysis[];
  limitations: string[];
}

function splitSentences(raw: string): string[] {
  const cleaned = raw.trim().replace(/\s+/g, ' ');
  if (!cleaned) return ['A character stands calmly in the scene.'];
  const parts = cleaned
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts : [cleaned];
}

function splitSemanticPhrases(sentence: string): string[] {
  // Split compound clauses on meaningful action connectors ("and then", ", then", "while", "before", "after", "and")
  const rawClauses = sentence
    .split(/\s*(?:,\s*(?:and\s+then|then|while|before|after)|;\s*|\band\s+then\b|\bthen\b)\s*/i)
    .map((c) => c.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const clause of rawClauses) {
    // Further split "<action A> and <action B>" when both sides contain verbs
    const andSplit = clause.split(/\s+\band\b\s+/i);
    if (
      andSplit.length === 2 &&
      /\b(walks?|runs?|opens?|enters?|drives?|eats?|catches?|chases?|tells?|speaks?|looks?|sits?|grabs?|pulls?)\b/i.test(
        andSplit[0]
      ) &&
      /\b(walks?|runs?|opens?|enters?|drives?|eats?|catches?|chases?|tells?|speaks?|looks?|sits?|grabs?|pulls?|away|inside)\b/i.test(
        andSplit[1]
      )
    ) {
      out.push(andSplit[0].trim(), andSplit[1].trim());
    } else {
      out.push(clause);
    }
  }
  return out.length > 0 ? out : [sentence];
}

function detectTimeOfDay(text: string): TimeOfDay {
  if (/\b(night|midnight|dark|streetlamp|headlight|late|evening)\b/i.test(text)) return 'night';
  if (/\b(dawn|sunrise|early morning)\b/i.test(text)) return 'dawn';
  if (/\b(dusk|sunset|twilight)\b/i.test(text)) return 'dusk';
  return 'day';
}

function detectWeather(text: string): WeatherCondition {
  if (/\b(rain|rainy|pouring|drizzle|wet street|puddle|umbrella)\b/i.test(text)) return 'rain';
  if (/\b(snow|snowing|blizzard|frost)\b/i.test(text)) return 'snow';
  if (/\b(fog|foggy|mist|misty)\b/i.test(text)) return 'fog';
  if (/\b(wind|windy|gust|storm)\b/i.test(text)) return 'wind';
  return 'clear';
}

function detectLocation(script: string): SemanticLocationSpec {
  const timeOfDay = detectTimeOfDay(script);
  const weather = detectWeather(script);

  if (/\b(restaurant|cafe|bistro|diner|dining|waiter|menu|cutlery|fork|plate)\b/i.test(script)) {
    return {
      id: 'loc_restaurant',
      label: 'Restaurant Dining Room',
      environmentCategory: 'restaurant',
      isInterior: true,
      hasDoorway: true,
      timeOfDay: /\b(night|evening|candle|dinner)\b/i.test(script) ? 'night' : timeOfDay,
      weather,
      requiredFixtures: [
        'dining_table',
        'dining_chair',
        'ceramic_plate',
        'plated_food',
        'cutlery_fork',
        'cutlery_knife',
        'water_glass',
        'napkin',
        'restaurant_door',
        'pendant_lamps',
      ],
    };
  }

  if (/\b(car|vehicle|sedan|driver|drives away|steering|road|parking)\b/i.test(script)) {
    return {
      id: 'loc_street_road',
      label: 'Urban Street & Curbside Vehicle Zone',
      environmentCategory: 'city',
      isInterior: false,
      hasDoorway: false,
      timeOfDay,
      weather,
      requiredFixtures: ['asphalt_road', 'curb_sidewalk', 'street_lamp', 'sedan_car', 'trees', 'building_facades'],
    };
  }

  if (/\b(rain|rainy|street|alley|sidewalk|city|police|officer|catch|chase|arrest|suspect)\b/i.test(script)) {
    return {
      id: 'loc_city_street',
      label: timeOfDay === 'night' ? 'Night City Street' : 'Urban City Street',
      environmentCategory: 'street',
      isInterior: false,
      hasDoorway: false,
      timeOfDay,
      weather,
      requiredFixtures: [
        'asphalt_road',
        'curb_sidewalk',
        'street_lamp',
        'fire_hydrant',
        'trash_can',
        'wooden_bench',
        'building_facades',
      ],
    };
  }

  if (/\b(hospital|clinic|heart|brain|lung|anatomy|medical|artery)\b/i.test(script)) {
    return {
      id: 'loc_hospital',
      label: 'Clinical Diagnostic Room',
      environmentCategory: 'hospital',
      isInterior: true,
      hasDoorway: false,
      timeOfDay: 'day',
      weather: 'clear',
      requiredFixtures: ['exam_table', 'medical_monitor'],
    };
  }

  if (/\b(forest|mountain|woods|trail|wild|fox|river)\b/i.test(script)) {
    return {
      id: 'loc_nature',
      label: 'Woodland Clearing',
      environmentCategory: 'forest',
      isInterior: false,
      hasDoorway: false,
      timeOfDay,
      weather,
      requiredFixtures: ['trees', 'ferns', 'rocks'],
    };
  }

  return {
    id: 'loc_interior_room',
    label: 'Interior Living & Conversation Space',
    environmentCategory: 'home',
    isInterior: true,
    hasDoorway: true,
    timeOfDay,
    weather,
    requiredFixtures: ['table', 'chair', 'lamp', 'doorway'],
  };
}

function detectCharacters(script: string, limitations: string[]): SemanticCharacterSpec[] {
  const chars: SemanticCharacterSpec[] = [];

  if (/\b(polish\s+police|policja|police\s+officer|officer)\b/i.test(script)) {
    const isPolish = /\b(polish|policja)\b/i.test(script);
    if (isPolish) {
      limitations.push(
        'Polish Police (Policja) uniform uses verified dark navy (Granat #101B2E), silver reflective striping, "POLICJA" chest/back markings, peaked cap, and standard duty belt/holster/radio/handcuffs geometry; the miniature national eagle cap crest is a documented geometric approximation rather than a scanned official emblem.'
      );
    }
    chars.push({
      id: 'char_officer',
      displayName: isPolish ? 'Polish Police Officer' : 'Police Officer',
      role: 'police-officer',
      category: 'realistic-human',
      profession: isPolish ? 'polish-police-officer' : 'police-officer',
      nationality: isPolish ? 'Polish' : undefined,
      clothingStyle: isPolish ? 'polish-police-patrol-uniform' : 'police-patrol-uniform',
      primaryColorHex: '#101B2E',
      secondaryColorHex: '#D8DEE9',
      uniformNote: isPolish
        ? {
            isDocumentedApproximation: true,
            verifiedElements: [
              'Dark navy blue (Granat) patrol jacket and tactical trousers',
              'Silver-white reflective safety striping across chest, back, and sleeves',
              'Bold white/silver "POLICJA" lettering on back and chest patch',
              'Dark navy peaked patrol cap (czapka sluzbowa) with silver-gray band',
              'Black duty belt with holster, baton, radio with shoulder mic, and handcuffs',
            ],
            approximatedElements: [
              'Peaked cap national eagle crest modeled as a stylized silver geometric shield approximation without copyrighted emblem bitmap',
            ],
            notes: 'No generic security guard attire used; tailored specifically to Policja patrol references.',
          }
        : undefined,
      defaultEmotion: 'concentration',
      heightMeters: 1.81,
      genderHint: 'male',
    });

    chars.push({
      id: 'char_suspect',
      displayName: 'Fleeing Man',
      role: 'suspect',
      category: 'realistic-human',
      clothingStyle: 'casual-hoodie-jeans',
      primaryColorHex: '#3A3E48',
      secondaryColorHex: '#252B36',
      defaultEmotion: 'fear',
      heightMeters: 1.76,
      genderHint: 'male',
    });
    return chars;
  }

  // Two-person conversation ("frightened man tells another person")
  if (
    /\b(tells|explains|whispers|warns|confesses|asks)\b/i.test(script) &&
    /\b(another\s+person|someone|friend|listener|woman|partner|detective|other\s+man|person)\b/i.test(script)
  ) {
    const isScared = /\b(frightened|scared|terrified|afraid|panicked|nervous|anxious)\b/i.test(script);
    chars.push({
      id: 'char_lead',
      displayName: isScared ? 'Frightened Man' : 'Speaker',
      role: 'protagonist',
      category: 'realistic-human',
      clothingStyle: 'casual-jacket',
      primaryColorHex: '#34414F',
      secondaryColorHex: '#22262E',
      defaultEmotion: isScared ? 'fear' : 'nervousness',
      heightMeters: 1.77,
      genderHint: 'male',
    });
    chars.push({
      id: 'char_listener',
      displayName: 'Listener',
      role: 'listener',
      category: 'realistic-human',
      clothingStyle: 'smart-casual',
      primaryColorHex: '#4A5D52',
      secondaryColorHex: '#262A32',
      defaultEmotion: 'suspicion',
      heightMeters: 1.75,
      genderHint: /\b(woman|she|her|maya)\b/i.test(script) ? 'female' : 'male',
    });
    return chars;
  }

  // Single primary protagonist
  const isFemale = /\b(woman|she|her|maya|girl|lady)\b/i.test(script);
  const isNight = detectTimeOfDay(script) === 'night';
  const isRain = detectWeather(script) === 'rain';
  chars.push({
    id: 'char_lead',
    displayName: isFemale ? 'Woman' : 'Man',
    role: /\b(car|drives?)\b/i.test(script) ? 'driver' : 'protagonist',
    category: 'realistic-human',
    clothingStyle: isRain || isNight ? 'trench-coat-or-jacket' : 'smart-casual',
    primaryColorHex: isRain || isNight ? '#2B313B' : '#324861',
    secondaryColorHex: '#1F242D',
    defaultEmotion: isRain && /\balone\b/i.test(script) ? 'nervousness' : 'neutral',
    heightMeters: isFemale ? 1.68 : 1.78,
    genderHint: isFemale ? 'female' : 'male',
  });

  return chars;
}

function inferEmotion(phrase: string, fallback: CanonicalEmotion): CanonicalEmotion {
  if (/\b(frightened|terrified|scared|fear|afraid|panick|startled)\b/i.test(phrase)) return 'fear';
  if (/\b(angry|furious|shout|yell|rage|confront)\b/i.test(phrase)) return 'anger';
  if (/\b(happy|smile|smiling|delight|enjoy|delicious|laugh)\b/i.test(phrase)) return 'happy';
  if (/\b(sad|grief|cry|lonely|alone|melanchol)\b/i.test(phrase)) return 'sad';
  if (/\b(surpris|shock|gasp|suddenly)\b/i.test(phrase)) return 'surprise';
  if (/\b(disgust|sick|gross|spoil)\b/i.test(phrase)) return 'disgust';
  if (/\b(confus|puzzl|bewilder)\b/i.test(phrase)) return 'confusion';
  if (/\b(suspici|doubt|cautious|glance|wary)\b/i.test(phrase)) return 'suspicion';
  if (/\b(focus|concentrat|careful|slowly|inspect|aim|catch|chase)\b/i.test(phrase)) return 'concentration';
  if (/\b(pain|hurt|wince|ache|injur)\b/i.test(phrase)) return 'pain';
  if (/\b(relief|sigh|relax|safe|calm)\b/i.test(phrase)) return 'relief';
  if (/\b(nervous|tense|worried|anxious|uneasy)\b/i.test(phrase)) return 'nervousness';
  if (/\b(confident|determined|proud|stride)\b/i.test(phrase)) return 'confidence';
  if (/\b(excit|eager|thrill)\b/i.test(phrase)) return 'excitement';
  if (/\b(exhaust|tired|weary|fatigue)\b/i.test(phrase)) return 'exhaustion';
  return fallback;
}

function inferAction(
  phrase: string,
  fullScript: string,
  location: SemanticLocationSpec
): PhysicalActionKind {
  if (/\b(eat|eating|dine|dining|bite|chew|meal|fork|food)\b/i.test(phrase)) return 'eat';
  if (/\b(drink|sip|drinking|coffee|wine|water)\b/i.test(phrase)) return 'drink';
  if (/\b(catches|catch|arrest|apprehend|grab|intercept|tackl|restrain)\b/i.test(phrase)) return 'catch';
  if (/\b(chases|chase|pursues|pursue|runs after)\b/i.test(phrase)) return 'chase';
  if (/\b(flee|flees|escapes|runs away)\b/i.test(phrase)) return 'flee';
  if (/\b(drives away|drive away|drives|driving|steers|accelerates)\b/i.test(phrase)) return 'drive';
  if (/\b(enters?\s+(?:a\s+|the\s+)?car|gets?\s+in(?:to)?\s+(?:a\s+|the\s+)?car|car door)\b/i.test(phrase)) {
    return 'enter-vehicle';
  }
  if (/\b(opens?\s+(?:the\s+|a\s+)?(?:restaurant\s+)?door)\b/i.test(phrase)) return 'open-door';
  if (/\b(walks?\s+inside|enters?\s+(?:the\s+)?restaurant|steps?\s+inside)\b/i.test(phrase)) return 'enter-room';
  if (/\b(tells|explains|speaks|says|talks|talking|confesses|what happened)\b/i.test(phrase)) return 'talk';
  if (/\b(listens|listening|reacts|nods)\b/i.test(phrase)) return 'listen';
  if (/\b(sprint|sprinting)\b/i.test(phrase)) return 'sprint';
  if (/\b(run|runs|running)\b/i.test(phrase)) return 'run';
  if (/\b(walk|walks|walking|stroll|strides?)\b/i.test(phrase)) return 'walk';
  if (/\b(sit|sits|sitting|seated)\b/i.test(phrase)) return 'sit';
  if (/\b(stand|stands|standing|rises?)\b/i.test(phrase)) return 'stand';
  if (/\b(looks?|gazes?|watches?|stares?)\b/i.test(phrase)) return 'look';
  if (/\b(reaches?|reach)\b/i.test(phrase)) return 'reach';
  if (/\b(holds?|holding|carries?)\b/i.test(phrase)) return 'hold';
  if (/\b(hands?|passes?|gives?)\b/i.test(phrase)) return 'handoff';
  // Infer from overall scene context if single-clause description
  if (location.environmentCategory === 'restaurant' && /\b(eat|food)\b/i.test(fullScript)) return 'eat';
  if (/\b(car|drives?)\b/i.test(fullScript)) return 'enter-vehicle';
  return 'idle';
}

function inferSpeed(phrase: string, action: PhysicalActionKind): MovementSpeedClass {
  if (/\b(sprint|full speed|bolt)\b/i.test(phrase)) return 'sprint';
  if (/\b(slowly|slow|carefully|gently|lingers?)\b/i.test(phrase)) return 'slow-walk';
  if (/\b(sneak|tiptoe|quietly)\b/i.test(phrase)) return 'sneak';
  if (/\b(quickly|hurry|purposeful|brisk|fast)\b/i.test(phrase)) return 'fast-walk';
  if (action === 'run' || action === 'chase' || action === 'flee' || action === 'catch') return 'run';
  if (action === 'sprint') return 'sprint';
  if (action === 'walk' || action === 'enter-room' || action === 'open-door' || action === 'enter-vehicle') {
    return 'walk';
  }
  if (action === 'eat' || action === 'drink') return 'eating-controlled';
  return 'stationary';
}

function inferPosture(action: PhysicalActionKind): BodyPostureType {
  switch (action) {
    case 'eat':
    case 'drink':
      return 'seated-dining';
    case 'sit':
      return 'seated';
    case 'drive':
      return 'seated-driving';
    case 'run':
    case 'sprint':
    case 'chase':
    case 'flee':
    case 'catch':
      return 'running';
    case 'walk':
    case 'enter-room':
    case 'open-door':
    case 'enter-vehicle':
      return 'walking';
    default:
      return 'standing';
  }
}

export class ScriptSemanticAnalyzer {
  public static analyze(rawScript: string, title = 'Cinematic Production'): ScriptSemanticPlan {
    const limitations: string[] = [];
    const location = detectLocation(rawScript);
    const characters = detectCharacters(rawScript, limitations);
    const sentenceStrings = splitSentences(rawScript);
    const sentences: SentenceAnalysis[] = [];
    const allPhrases: SemanticPhraseAnalysis[] = [];

    sentenceStrings.forEach((sentenceText, sIdx) => {
      const phraseStrings = splitSemanticPhrases(sentenceText);
      const phrases: SemanticPhraseAnalysis[] = [];

      phraseStrings.forEach((phraseText, pIdx) => {
        const action = inferAction(phraseText, rawScript, location);
        const speed = inferSpeed(phraseText, action);
        const posture = inferPosture(action);
        const primaryActor = characters[0];
        const secondaryActor = characters[1];
        const emotion = inferEmotion(phraseText, primaryActor.defaultEmotion);

        const interactions: SemanticObjectInteraction[] = [];
        const envResponses: string[] = [];
        const sounds: string[] = [];

        if (action === 'eat') {
          interactions.push(
            { objectId: 'dining_chair', objectType: 'chair', interaction: 'sit-on' },
            { objectId: 'dining_table', objectType: 'table', interaction: 'touch' },
            { objectId: 'utensil_fork', objectType: 'cutlery', interaction: 'grasp-utensil' },
            { objectId: 'ceramic_plate', objectType: 'plate', interaction: 'eat-from' },
            { objectId: 'water_glass', objectType: 'glass', interaction: 'drink-from' }
          );
          envResponses.push('background-diners', 'waiter-walking', 'hot-food-steam', 'warm-lamp-flicker');
          sounds.push('restaurant-ambience', 'cutlery-clink', 'chew-soft', 'glass-clink');
        } else if (action === 'open-door' || action === 'enter-room') {
          interactions.push({ objectId: 'entry_door', objectType: 'door', interaction: 'open-door' });
          envResponses.push('door-swing', 'interior-light-spill');
          sounds.push('footsteps', 'door-latch', 'door-creak');
        } else if (action === 'catch' || action === 'chase' || action === 'flee') {
          envResponses.push('street-pedestrians', 'distant-traffic', 'wind-cloth-flutter');
          sounds.push('footsteps-fast', 'cloth-rustle', 'scuffle-grab', 'street-ambience');
        } else if (action === 'enter-vehicle' || action === 'drive') {
          interactions.push(
            { objectId: 'sedan_door_fl', objectType: 'vehicle-door', interaction: 'open-door' },
            { objectId: 'sedan_car', objectType: 'vehicle', interaction: 'enter-seat' },
            { objectId: 'sedan_wheel', objectType: 'steering-wheel', interaction: 'grip-wheel' },
            { objectId: 'sedan_car', objectType: 'vehicle', interaction: 'drive' }
          );
          envResponses.push('headlight-cones', 'wheel-rotation', 'exhaust-shimmer', 'street-traffic');
          sounds.push('footsteps', 'car-door-open', 'car-door-close', 'car-engine-start', 'tire-roll');
        } else if (action === 'talk' || action === 'listen') {
          envResponses.push('subtle-ambient-light', 'room-tone');
          sounds.push('dialogue-speech', 'cloth-rustle');
        } else if (action === 'walk' || action === 'run' || action === 'sprint') {
          envResponses.push(
            ...(location.weather === 'rain' ? ['rain-streaks', 'puddle-splashes', 'wet-surface-reflections'] : []),
            'wind-cloth-flutter',
            'street-pedestrians',
            'distant-traffic'
          );
          sounds.push(
            location.weather === 'rain' ? 'footsteps-wet' : 'footsteps',
            ...(location.weather === 'rain' ? ['rain-ambience'] : ['street-ambience'])
          );
        }

        const analysis: SemanticPhraseAnalysis = {
          id: `phrase_${sIdx}_${pIdx}_${hashString(phraseText).toString(16).slice(0, 6)}`,
          sentenceIndex: sIdx,
          phraseIndex: pIdx,
          text: phraseText,
          charactersPresent: characters.map((c) => c.id),
          primaryActorId: primaryActor.id,
          actionTargetId: secondaryActor?.id ?? interactions[0]?.objectId,
          action,
          intention:
            action === 'eat'
              ? 'enjoy-meal-at-table'
              : action === 'catch' || action === 'chase'
                ? 'apprehend-fleeing-suspect'
                : action === 'enter-vehicle' || action === 'drive'
                  ? 'board-and-drive-vehicle'
                  : action === 'talk'
                    ? 'convey-urgent-event'
                    : 'navigate-environment',
          emotionalState: emotion,
          facialNotes:
            action === 'eat'
              ? ['gaze-at-plate', 'jaw-chew', 'cheek-motion', 'swallow-pulse', 'natural-blink']
              : emotion === 'fear'
                ? ['wide-eyes', 'raised-inner-brows', 'parted-lips', 'tense-breathing', 'darting-gaze']
                : emotion === 'anger' || emotion === 'concentration'
                  ? ['lowered-brows', 'locked-gaze', 'set-jaw']
                  : ['natural-blink', 'eye-saccades'],
          posture,
          movementDirection:
            action === 'catch' || action === 'chase'
              ? 'toward-target'
              : action === 'enter-room'
                ? 'into-interior'
                : action === 'enter-vehicle' || action === 'drive'
                  ? 'into-vehicle'
                  : action === 'walk' || action === 'run'
                    ? 'along-street'
                    : 'stationary',
          movementSpeed: speed,
          objectInteractions: interactions,
          environmentalResponses: envResponses,
          cameraIntent:
            action === 'eat'
              ? 'establishing-then-ots-cutlery-insert-eating-closeup'
              : action === 'catch' || action === 'chase'
                ? 'wide-tracking-reverse-interception-closeup'
                : action === 'enter-vehicle' || action === 'drive'
                  ? 'approach-door-interior-entry-pullout-tracking'
                  : action === 'talk'
                    ? 'two-shot-ots-dialogue-reaction-pair'
                    : 'cinematic-tracking-push-in',
          soundEffects: sounds,
          continuityNotes: [
            `Preserve ${characters.map((c) => c.id).join(', ')} identity & wardrobe`,
            `Maintain continuous ${location.id} geography and screen direction`,
          ],
        };

        phrases.push(analysis);
        allPhrases.push(analysis);
      });

      sentences.push({ index: sIdx, text: sentenceText, phrases });
    });

    return {
      title,
      rawScript,
      location,
      characters,
      sentences,
      allPhrases,
      limitations,
    };
  }
}
