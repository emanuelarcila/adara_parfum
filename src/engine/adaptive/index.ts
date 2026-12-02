/**
 * ADARA PARFUM — Adaptive Experience Engine
 *
 * @remarks
 * Punto de exportación público del motor adaptativo multiplataforma.
 */

export * from './types';
export {
  detectDeviceCapabilities,
  inferGpuAcceleration,
  resolveDeviceCategory,
  shouldReEvaluateOnViewportChange,
  subscribeToDeviceChanges,
  resetWebGLProbeCacheForTest,
  type ViewportChangeSnapshot
} from './deviceDetector';
export {
  PROFILE_PRESETS,
  classifyDeviceProfile,
  resolveEffectiveProfile
} from './profileClassifier';
export {
  ADAPTIVE_ACTIVITY_EVENT,
  DEFAULT_HYSTERESIS_CONFIG,
  RuntimeHysteresisEvaluator,
  RuntimePerformanceMonitor,
  type HysteresisConfig,
  type HysteresisTransitionEvent,
  type RuntimeMonitorEnvironment
} from './runtimeMonitor';
export {
  AdaptiveExperienceManager,
  adaptiveExperienceManager,
  createAdaptiveExperienceManager,
  type AdaptiveManagerOptions
} from './AdaptiveExperienceManager';
export {
  AdaptiveExperienceProvider,
  useAdaptiveExperience,
  useAdaptiveProfile,
  useAdaptiveLimits,
  type AdaptiveExperienceContextValue,
  type AdaptiveExperienceProviderProps
} from './AdaptiveExperienceContext';
