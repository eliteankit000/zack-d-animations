/**
 * PhysicalActionLibrary.ts
 * Reusable library of multi-phase physical action blueprints defining:
 * entryPose -> anticipation -> mainAction -> contactMoment -> reaction -> followThrough -> exitPose.
 */

export interface PhysicalActionDefinition {
  id: string;
  label: string;
  entryPose: string;
  anticipation: string;
  mainAction: string;
  contactMoment: string;
  reaction: string;
  followThrough: string;
  exitPose: string;
  defaultDurationSec: number;
  requiredProps: string[];
}

export const PHYSICAL_ACTION_LIBRARY: Record<string, PhysicalActionDefinition> = {
  'eat-at-table': {
    id: 'eat-at-table',
    label: 'Seated Restaurant Meal Consumption',
    entryPose: 'seated-upright-hands-rest',
    anticipation: 'gaze-at-plate-shoulder-lean-forward',
    mainAction: 'reach-utensil-scoop-food-lift-to-mouth',
    contactMoment: 'fork-meets-open-mouth-bite',
    reaction: 'jaw-chew-cheek-motion-happy-satisfaction',
    followThrough: 'swallow-pulse-lower-utensil-to-plate',
    exitPose: 'seated-relaxed-breathing',
    defaultDurationSec: 8.0,
    requiredProps: ['dining_table', 'dining_chair', 'ceramic_plate', 'utensil_fork', 'water_glass'],
  },
  'open-door-enter': {
    id: 'open-door-enter',
    label: 'Approach, Open Hinged Door & Walk Inside',
    entryPose: 'walking-approach',
    anticipation: 'decelerate-shift-weight-extend-hand',
    mainAction: 'grasp-handle-swing-door-hinge-step-through',
    contactMoment: 'fingers-wrap-door-handle',
    reaction: 'torso-adjusts-around-door-frame',
    followThrough: 'release-handle-door-closes-behind-continue-walk',
    exitPose: 'walking-inside-interior',
    defaultDurationSec: 6.5,
    requiredProps: ['entry_door'],
  },
  'pursue-and-catch': {
    id: 'pursue-and-catch',
    label: 'Officer Pursuit, Interception & Restraint',
    entryPose: 'alert-stance-forward-lean',
    anticipation: 'sprint-acceleration-suspect-flees',
    mainAction: 'pursuit-closing-distance-lunge-reach',
    contactMoment: 'officer-hands-grasp-suspect-shoulder-and-arm',
    reaction: 'suspect-momentum-stumble-and-fear-recoil',
    followThrough: 'officer-stabilizes-stance-restrains-arm',
    exitPose: 'controlled-arrest-hold',
    defaultDurationSec: 8.5,
    requiredProps: [],
  },
  'enter-and-drive-car': {
    id: 'enter-and-drive-car',
    label: 'Open Car Door, Enter Driver Seat, Close Door & Drive Away',
    entryPose: 'standing-beside-driver-door',
    anticipation: 'reach-car-door-handle',
    mainAction: 'pull-door-open-step-duck-sit-inside',
    contactMoment: 'hand-on-handle-then-hands-grip-steering-wheel',
    reaction: 'suspension-settle-door-slam-headlights-ignite',
    followThrough: 'wheels-spin-car-accelerates-down-road',
    exitPose: 'seated-driving',
    defaultDurationSec: 9.0,
    requiredProps: ['sedan_car'],
  },
  'emotional-dialogue': {
    id: 'emotional-dialogue',
    label: 'Frightened Witness Recounting Event to Listener',
    entryPose: 'tense-facing-listener',
    anticipation: 'inhale-wide-eyes-hand-lift',
    mainAction: 'lip-synced-speech-urgent-gestures',
    contactMoment: 'direct-eye-contact-gaze-lock',
    reaction: 'listener-nods-brow-furrows-suspicious-alarm',
    followThrough: 'speaker-exhales-shoulders-tense-look-around',
    exitPose: 'vigilant-stance',
    defaultDurationSec: 8.0,
    requiredProps: [],
  },
  'rainy-night-walk': {
    id: 'rainy-night-walk',
    label: 'Solitary Walk Through Rainy Night Street',
    entryPose: 'walking-along-wet-sidewalk',
    anticipation: 'coat-collar-tucked-slight-forward-lean',
    mainAction: 'measured-stride-footsteps-through-puddles',
    contactMoment: 'heel-strike-wet-pavement-splash',
    reaction: 'glances-toward-streetlamp-mist-and-passing-headlights',
    followThrough: 'coat-hem-wind-flutter-continuous-stride',
    exitPose: 'walking-into-night-street',
    defaultDurationSec: 8.0,
    requiredProps: ['street_lamp'],
  },
};

export class PhysicalActionLibrary {
  public static get(id: string): PhysicalActionDefinition | undefined {
    return PHYSICAL_ACTION_LIBRARY[id];
  }

  public static list(): PhysicalActionDefinition[] {
    return Object.values(PHYSICAL_ACTION_LIBRARY);
  }
}
