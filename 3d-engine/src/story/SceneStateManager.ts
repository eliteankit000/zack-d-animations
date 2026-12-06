/**
 * SceneStateManager.ts
 * Shared persistent scene-state container maintaining object transforms, door/vehicle hinge angles,
 * weather/lighting states, and attachment ownership across continuous takes and motivated cuts.
 */

export interface SceneObjectState {
  objectId: string;
  position: [number, number, number];
  rotationEuler: [number, number, number];
  attachedToCharacterId?: string;
  hingeAngleRad?: number;
  visible: boolean;
}

export interface PersistentSceneState {
  locationId: string;
  timeSec: number;
  weatherKind: 'clear' | 'rain' | 'snow' | 'fog' | 'wind';
  weatherIntensity: number;
  wetnessFactor: number;
  ambientLightScale: number;
  objects: Map<string, SceneObjectState>;
}

export class SceneStateManager {
  private current: PersistentSceneState;

  constructor(locationId: string, weatherKind: PersistentSceneState['weatherKind'] = 'clear') {
    this.current = {
      locationId,
      timeSec: 0,
      weatherKind,
      weatherIntensity: weatherKind === 'clear' ? 0 : 0.75,
      wetnessFactor: weatherKind === 'rain' ? 0.85 : 0,
      ambientLightScale: 1,
      objects: new Map(),
    };
  }

  public setObjectState(state: SceneObjectState): void {
    this.current.objects.set(state.objectId, {
      ...state,
      position: [...state.position],
      rotationEuler: [...state.rotationEuler],
    });
  }

  public getObjectState(objectId: string): SceneObjectState | undefined {
    return this.current.objects.get(objectId);
  }

  public setTimeAndWeather(timeSec: number, weatherIntensity?: number, wetnessFactor?: number): void {
    this.current.timeSec = timeSec;
    if (weatherIntensity != null) this.current.weatherIntensity = weatherIntensity;
    if (wetnessFactor != null) this.current.wetnessFactor = wetnessFactor;
  }

  public getState(): PersistentSceneState {
    return this.current;
  }
}
