/**
 * browser.ts
 * Browser / WebGL2 entrypoint bundled cleanly for headless Chrome & browser preview.
 * Excludes Node-only fs/child_process adapters so browser harnesses never bundle Node built-ins.
 */

export * from './core/DeterministicRuntime.js';
export * from './core/TimelineEngine.js';
export * from './core/IdentityManager.js';
export * from './core/AssetRegistry.js';
export * from './core/GLBAssetLoader.js';
export * from './core/StyleBible.js';
export * from './core/WorldEngine.js';

export * from './materials/TextureEngine.js';
export * from './materials/ShaderLibrary.js';
export * from './materials/PBRMaterialEngine.js';
export * from './materials/MaterialRegistry.js';

export * from './characters/CharacterIdentity.js';
export * from './characters/CharacterRegistry.js';
export * from './characters/FacialAnimation.js';
export * from './characters/FacialExpressionController.js';
export * from './characters/EyeGazeController.js';
export * from './characters/IKController.js';
export * from './characters/BodyAnimationController.js';
export * from './characters/MotionRetargetingController.js';
export * from './characters/CharacterRig.js';
export * from './characters/CharacterDesigner.js';
export * from './characters/CharacterAnimator.js';
export * from './characters/CharacterPerformanceController.js';

export * from './objects/ObjectBlueprint.js';
export * from './objects/ObjectRegistry.js';
export * from './objects/GeometryGenerator.js';
export * from './objects/ObjectDesigner.js';
export * from './objects/InteractionEngine.js';
export * from './objects/CharacterInteractionController.js';

export * from './environments/AtmosphereEngine.js';
export * from './environments/EnvironmentDesigner.js';
export * from './environments/EnvironmentRegistry.js';
export * from './environments/WorldBuilder.js';
export * from './environments/BackgroundCharacterManager.js';
export * from './environments/WeatherController.js';
export * from './environments/AmbientMotionController.js';
export * from './environments/EnvironmentalInteractionController.js';
export * from './environments/EnvironmentAnimationController.js';

export * from './lighting/ColorManager.js';
export * from './lighting/HDRIManager.js';
export * from './lighting/ShadowEngine.js';
export * from './lighting/LightingDirector.js';

export * from './camera/CameraPath.js';
export * from './camera/CameraContinuity.js';
export * from './camera/CameraContinuityValidator.js';
export * from './camera/FocusController.js';
export * from './camera/CinematographyEngine.js';
export * from './camera/CameraDirector.js';
export * from './camera/LensProfileManager.js';
export * from './camera/CameraShotLibrary.js';
export * from './camera/CameraRig.js';
export * from './camera/CameraTargetTracker.js';
export * from './camera/CameraPathController.js';
export * from './camera/CameraTransitionController.js';
export * from './camera/CinematicCameraDirector.js';

export * from './physics/SimulationCache.js';
export * from './physics/CollisionManager.js';
export * from './physics/PhysicsEngine.js';
export * from './physics/PhysicsAnimationBridge.js';

export * from './animation/StateEvaluator.js';
export * from './animation/ContinuityEngine.js';
export * from './animation/SecondaryMotion.js';
export * from './animation/SecondaryMotionController.js';
export * from './animation/MotionEngine.js';
export * from './animation/AnimationDirector.js';

export * from './story/ScriptSemanticAnalyzer.js';
export * from './story/WordTimestampMapper.js';
export * from './story/StoryEventPlanner.js';
export * from './story/ActionTimelineCompiler.js';
export * from './story/CharacterStateManager.js';
export * from './story/SceneStateManager.js';
export * from './story/StoryContinuityValidator.js';

export * from './actions/PhysicalActionLibrary.js';

export * from './audio/AudioSyncEngine.js';

export * from './rendering/QualityProfiles.js';
export * from './rendering/PostProcessing.js';
export * from './rendering/HardwareProfiler.js';
export * from './rendering/TiledRenderer.js';
export * from './rendering/RenderManager.js';
export * from './rendering/RenderDirector.js';

export * from './adapters/MedicalAdapter.js';
export * from './adapters/HumanStoryAdapter.js';
export * from './adapters/NatureAdapter.js';
export * from './adapters/ScienceAdapter.js';
export * from './adapters/HistoricalAdapter.js';
export * from './adapters/ProductAdapter.js';
export * from './adapters/UniversalAdapter.js';
export * from './productions/GLBTestProductions.js';
export * from './productions/MysteriousLetterThriller.js';
export * from './productions/CinematicPropsAndWardrobe.js';
export * from './productions/CinematicTestProductions.js';
export * from './qa/ContinuityValidator.js';
export * from './qa/AssetValidator.js';
