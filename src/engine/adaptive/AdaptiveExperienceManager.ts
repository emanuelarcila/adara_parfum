/**
 * ADARA PARFUM — Adaptive Experience Engine: Administrador Centralizado
 *
 * @remarks
 * Centraliza la detección, clasificación inicial y monitoreo dirigido por actividad
 * en una única instancia reutilizable para toda la aplicación, evitando que cada componente
 * vuelva a sondear el hardware o asignar trabajo gráfico innecesario.
 */

import { detectDeviceCapabilities, subscribeToDeviceChanges } from './deviceDetector';
import { classifyDeviceProfile, resolveEffectiveProfile } from './profileClassifier';
import {
  HysteresisConfig,
  HysteresisTransitionEvent,
  RuntimeMonitorEnvironment,
  RuntimePerformanceMonitor
} from './runtimeMonitor';
import {
  AdaptiveExperienceState,
  AdaptiveProfile,
  AdaptiveProfileId,
  AdaptiveStateListener,
  AnimationCategory,
  DetectionEnvironmentOverride,
  GraphicComplexityLimits
} from './types';

export interface AdaptiveManagerOptions {
  /** Entorno inyectable opcional para pruebas automatizadas */
  environmentOverride?: DetectionEnvironmentOverride;
  /** Parámetros personalizados de histéresis del monitor */
  hysteresisConfig?: Partial<HysteresisConfig>;
  /** Adaptador opcional de tiempo/RAF del monitor para pruebas determinísticas */
  monitorEnvironment?: Partial<RuntimeMonitorEnvironment>;
  /** Desactiva la suscripción a eventos DOM/RAF (útil en tests estáticos) */
  disableBrowserObservers?: boolean;
  /**
   * Indica si la aplicación utiliza activamente capacidades WebGL que ameriten sondeo GPU.
   * Por defecto `false`: evita asignar contextos WebGL innecesarios al cargar.
   */
  requiresWebGL?: boolean;
}

/**
 * Orquestador central del motor adaptativo ADARA.
 */
export class AdaptiveExperienceManager {
  private readonly options: AdaptiveManagerOptions;
  private readonly listeners = new Set<AdaptiveStateListener>();

  private requiresWebGL: boolean;
  private baseProfile: AdaptiveProfile;
  private state: AdaptiveExperienceState;
  private monitor: RuntimePerformanceMonitor | null = null;
  private unsubscribeDevice: (() => void) | null = null;
  private initialized = false;

  constructor(options: AdaptiveManagerOptions = {}) {
    this.options = options;
    this.requiresWebGL = Boolean(options.requiresWebGL);

    const capabilities = detectDeviceCapabilities(this.buildDetectionOverride(options.environmentOverride));
    this.baseProfile = classifyDeviceProfile(capabilities);
    const effective = resolveEffectiveProfile(this.baseProfile, 0);

    this.state = {
      status: 'initializing',
      initialProfile: this.baseProfile.id,
      activeProfile: effective.activeProfile,
      desktopPassthrough: this.baseProfile.desktopPassthrough,
      degradationLevel: 0,
      capabilities,
      limits: effective.limits,
      runtime: {
        fpsEstimate: 60,
        averageFrameTimeMs: 16.67,
        degradationLevel: 0,
        consecutiveLowWindows: 0,
        consecutiveRecoveryWindows: 0,
        lastTransitionAtMs: 0,
        isMonitoring: false,
        isSamplingActive: false,
        lastActivityAtMs: 0
      },
      reasons: [...this.baseProfile.reasons]
    };
  }

  private buildDetectionOverride(
    customOverride?: DetectionEnvironmentOverride
  ): DetectionEnvironmentOverride | undefined {
    if (!customOverride && !this.requiresWebGL) {
      return { includeWebGLProbe: false };
    }
    if (!customOverride) {
      return { includeWebGLProbe: true };
    }
    if ('includeWebGLProbe' in customOverride) {
      return customOverride;
    }
    return {
      ...customOverride,
      includeWebGLProbe: this.requiresWebGL
    };
  }

  /**
   * Activa la fase operativa del motor en paralelo con la carga de la página
   * y enciende observadores únicamente cuando aplica (móviles/tabletas).
   */
  public initialize(): AdaptiveExperienceState {
    if (this.initialized) {
      return this.getState();
    }
    this.initialized = true;

    this.state = {
      ...this.state,
      status: 'ready'
    };

    if (!this.options.disableBrowserObservers) {
      this.syncRuntimeMonitor();

      this.unsubscribeDevice = subscribeToDeviceChanges(() => {
        this.reEvaluateEnvironment();
      });
    }

    this.notifyListeners();
    return this.getState();
  }

  /**
   * Habilita bajo demanda el sondeo de contexto WebGL si una funcionalidad 3D pasa a requerirlo.
   */
  public enableWebGLVerification(): AdaptiveExperienceState {
    if (!this.requiresWebGL) {
      this.requiresWebGL = true;
      return this.reEvaluateEnvironment();
    }
    return this.getState();
  }

  /**
   * Notifica interacción o transición de interfaz para activar el muestreo temporal en móviles.
   * No ejecuta ninguna acción en escritorio (`desktopPassthrough === true`).
   */
  public notifyActivity(): void {
    if (this.baseProfile.desktopPassthrough || !this.monitor) {
      return;
    }
    this.monitor.notifyActivity();
  }

  /**
   * Reevalúa capacidades ante cambios de orientación, ancho relevante o preferencias del sistema.
   */
  public reEvaluateEnvironment(nextOverride?: DetectionEnvironmentOverride): AdaptiveExperienceState {
    const capabilities = detectDeviceCapabilities(
      this.buildDetectionOverride(nextOverride ?? this.options.environmentOverride)
    );
    const nextBaseProfile = classifyDeviceProfile(capabilities);
    const prevCaps = this.state.capabilities;

    // En escritorio continuo sin cambios de puntero o accesibilidad, evitar re-renders innecesarios al redimensionar
    if (
      !nextOverride &&
      this.state.desktopPassthrough &&
      nextBaseProfile.desktopPassthrough &&
      prevCaps.prefersReducedMotion === capabilities.prefersReducedMotion &&
      prevCaps.pointerPrecision === capabilities.pointerPrecision &&
      prevCaps.hasTouchInput === capabilities.hasTouchInput &&
      prevCaps.webglContextVerified === capabilities.webglContextVerified
    ) {
      this.state = {
        ...this.state,
        capabilities
      };
      return this.getState();
    }

    this.baseProfile = nextBaseProfile;

    const currentDeg = this.baseProfile.desktopPassthrough ? 0 : this.state.degradationLevel;
    const effective = resolveEffectiveProfile(this.baseProfile, currentDeg);

    this.state = {
      ...this.state,
      status: 'ready',
      initialProfile: this.baseProfile.id,
      activeProfile: effective.activeProfile,
      desktopPassthrough: this.baseProfile.desktopPassthrough,
      degradationLevel: currentDeg,
      capabilities,
      limits: effective.limits,
      reasons: [...this.baseProfile.reasons]
    };

    if (!this.options.disableBrowserObservers) {
      this.syncRuntimeMonitor();
    }

    this.notifyListeners();
    return this.getState();
  }

  private syncRuntimeMonitor(): void {
    const shouldMonitor =
      !this.baseProfile.desktopPassthrough && this.baseProfile.id !== 'BASIC';

    if (!shouldMonitor) {
      if (this.monitor) {
        this.monitor.stop();
        this.monitor = null;
      }
      this.state = {
        ...this.state,
        runtime: {
          ...this.state.runtime,
          isMonitoring: false,
          isSamplingActive: false
        }
      };
      return;
    }

    if (!this.monitor) {
      this.monitor = new RuntimePerformanceMonitor(
        (runtimeState, transition) => {
          this.handleRuntimeTransition(runtimeState, transition);
        },
        this.options.hysteresisConfig,
        this.state.degradationLevel,
        this.options.monitorEnvironment
      );
      this.monitor.start();
      this.state = {
        ...this.state,
        runtime: this.monitor.getState()
      };
    }
  }

  private handleRuntimeTransition(
    runtimeState: AdaptiveExperienceState['runtime'],
    transition: HysteresisTransitionEvent | null
  ): void {
    if (this.baseProfile.desktopPassthrough) {
      return;
    }

    if (!transition) {
      this.state = {
        ...this.state,
        runtime: runtimeState
      };
      return;
    }

    const nextDegradation = runtimeState.degradationLevel;
    const effective = resolveEffectiveProfile(this.baseProfile, nextDegradation);
    const updatedReasons = [...this.baseProfile.reasons, transition.reason];

    this.state = {
      ...this.state,
      activeProfile: effective.activeProfile,
      degradationLevel: nextDegradation,
      limits: effective.limits,
      runtime: runtimeState,
      reasons: updatedReasons
    };

    this.notifyListeners();
  }

  private notifyListeners(): void {
    const snapshot = this.getState();
    this.listeners.forEach((listener) => {
      try {
        listener(snapshot);
      } catch (err) {
        console.warn('[ADARA Adaptive Engine] Error en suscriptor de estado:', err);
      }
    });
  }

  public subscribe(listener: AdaptiveStateListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getState(): AdaptiveExperienceState {
    return {
      ...this.state,
      capabilities: { ...this.state.capabilities },
      limits: { ...this.state.limits },
      runtime: { ...this.state.runtime },
      reasons: [...this.state.reasons]
    };
  }

  public getProfile(): AdaptiveProfileId {
    return this.state.activeProfile;
  }

  public isDesktopPassthrough(): boolean {
    return this.state.desktopPassthrough;
  }

  public isAnimationAllowed(category: AnimationCategory = 'essential'): boolean {
    if (category === 'essential') {
      return this.state.limits.allowEssentialAnimations;
    }
    if (category === 'moderate') {
      return (
        this.state.limits.allowCinematicAnimations ||
        this.state.limits.transitionComplexity === 'moderate'
      );
    }
    return this.state.limits.allowCinematicAnimations;
  }

  public canUseParticles(): boolean {
    return this.state.limits.allowParticles;
  }

  public canUseDepthEffects(): boolean {
    return this.state.limits.allowDepthEffects;
  }

  public canUseTransparencies(): boolean {
    return this.state.limits.allowTransparencies;
  }

  public getComplexityLimits(): GraphicComplexityLimits {
    return { ...this.state.limits };
  }

  public dispose(): void {
    if (this.monitor) {
      this.monitor.stop();
      this.monitor = null;
    }
    if (this.unsubscribeDevice) {
      this.unsubscribeDevice();
      this.unsubscribeDevice = null;
    }
    this.listeners.clear();
    this.initialized = false;
  }
}

/** Crea instancias independientes para pruebas o contextos aislados. */
export function createAdaptiveExperienceManager(
  options: AdaptiveManagerOptions = {}
): AdaptiveExperienceManager {
  return new AdaptiveExperienceManager(options);
}

/** Instancia central compartida de ADARA Adaptive Experience Engine. */
export const adaptiveExperienceManager = new AdaptiveExperienceManager();
