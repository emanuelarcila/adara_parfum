/**
 * ADARA PARFUM — Adaptive Experience Engine: Monitoreo Dirigido por Actividad e Histéresis
 *
 * @remarks
 * Vigila de forma pasiva la fluidez real exclusivamente en dispositivos móviles/tabletas
 * (nunca interviene en escritorio) bajo un modelo de consumo mínimo de batería:
 * - Solo activa `requestAnimationFrame` ante actividad real (`scroll`, `touchstart`,
 *   `touchmove`, `pointerdown`, `keydown`, `click` o eventos UI dedicados).
 * - Suspende automáticamente el bucle RAF tras ~2.5 segundos de inactividad.
 * - Cancela de inmediato el RAF cuando la pestaña queda oculta y lo reanuda limpiamente
 *   al recuperar visibilidad sin provocar falsos saltos de delta.
 * - Evita estrictamente que periodos de inactividad cuenten como recuperación de rendimiento.
 * - Conserva la histéresis asimétrica, degradación escalonada y cooldowns existentes.
 */

import { RuntimePerformanceState } from './types';

export interface HysteresisConfig {
  /** Duración aproximada de cada ventana de muestreo en ms */
  windowDurationMs: number;
  /** Mínimo de cuadros activos en una ventana para considerarla representativa */
  minSamplesPerWindow: number;
  /** Umbral de FPS por debajo del cual se considera caída de rendimiento */
  downgradeFpsThreshold: number;
  /** Umbral severo de FPS para acelerar respuesta manteniendo histéresis */
  severeFpsThreshold: number;
  /** Umbral alto de FPS exigido para recuperar nivel gradualmente */
  recoveryFpsThreshold: number;
  /** Ventanas consecutivas con caída persistente requeridas para degradar */
  downgradeRequiredWindows: number;
  /** Ventanas consecutivas saludables durante actividad real requeridas para recuperar nivel */
  recoveryRequiredWindows: number;
  /** Enfriamiento mínimo tras degradar antes de volver a cambiar (ms) */
  downgradeCooldownMs: number;
  /** Enfriamiento mínimo tras recuperar o degradar antes de subir de nivel (ms) */
  recoveryCooldownMs: number;
  /** Tiempo máximo sin interacción tras el cual se suspende el muestreo (ms) */
  inactivityTimeoutMs: number;
  /** Exige actividad vigente para computar cuadros y recuperación */
  enforceActivityTimeout: boolean;
}

export const DEFAULT_HYSTERESIS_CONFIG: HysteresisConfig = {
  windowDurationMs: 1200,
  minSamplesPerWindow: 15,
  downgradeFpsThreshold: 42,
  severeFpsThreshold: 24,
  recoveryFpsThreshold: 55,
  downgradeRequiredWindows: 3,
  recoveryRequiredWindows: 5,
  downgradeCooldownMs: 5000,
  recoveryCooldownMs: 12000,
  inactivityTimeoutMs: 2500,
  enforceActivityTimeout: true
};

export interface HysteresisTransitionEvent {
  previousLevel: 0 | 1 | 2;
  nextLevel: 0 | 1 | 2;
  direction: 'degrade' | 'recover';
  fpsEstimate: number;
  reason: string;
}

/** Evento global opcional para notificar actividad UI (apertura de modal, filtros, etc.). */
export const ADAPTIVE_ACTIVITY_EVENT = 'adara:adaptive-activity';

/**
 * Adaptador opcional de tiempo y RAF para pruebas determinísticas sin esperas reales.
 */
export interface RuntimeMonitorEnvironment {
  now: () => number;
  requestFrame: (cb: (timestampMs: number) => void) => number;
  cancelFrame: (id: number) => void;
  isHidden: () => boolean;
  onActivityEvents?: (trigger: () => void) => () => void;
  onVisibilityChange?: (handler: (hidden: boolean) => void) => () => void;
}

function createDefaultMonitorEnvironment(): RuntimeMonitorEnvironment {
  return {
    now: () =>
      typeof performance !== 'undefined' && typeof performance.now === 'function'
        ? performance.now()
        : Date.now(),
    requestFrame: (cb) => window.requestAnimationFrame(cb),
    cancelFrame: (id) => window.cancelAnimationFrame(id),
    isHidden: () => (typeof document !== 'undefined' ? Boolean(document.hidden) : false),
    onActivityEvents: (trigger) => {
      if (typeof window === 'undefined') return () => {};
      const windowEvents: Array<keyof WindowEventMap> = [
        'scroll',
        'touchstart',
        'touchmove',
        'pointerdown',
        'wheel',
        'keydown'
      ];
      const handleInteraction = () => trigger();

      windowEvents.forEach((evName) => {
        window.addEventListener(evName, handleInteraction, { passive: true });
      });
      window.addEventListener(ADAPTIVE_ACTIVITY_EVENT, handleInteraction);

      if (typeof document !== 'undefined') {
        document.addEventListener('click', handleInteraction, { passive: true });
      }

      return () => {
        windowEvents.forEach((evName) => {
          window.removeEventListener(evName, handleInteraction);
        });
        window.removeEventListener(ADAPTIVE_ACTIVITY_EVENT, handleInteraction);
        if (typeof document !== 'undefined') {
          document.removeEventListener('click', handleInteraction);
        }
      };
    },
    onVisibilityChange: (handler) => {
      if (typeof document === 'undefined') return () => {};
      const listener = () => handler(Boolean(document.hidden));
      document.addEventListener('visibilitychange', listener);
      return () => {
        document.removeEventListener('visibilitychange', listener);
      };
    }
  };
}

/**
 * Máquina de estados pura para evaluación de rendimiento con histéresis y control de actividad.
 */
export class RuntimeHysteresisEvaluator {
  private readonly config: HysteresisConfig;
  private state: RuntimePerformanceState;
  private minAllowedLevel: 0 | 1 | 2 = 0;

  private windowElapsedMs = 0;
  private windowFrameCount = 0;
  private activeUntilMs = 0;

  constructor(
    config: Partial<HysteresisConfig> = {},
    initialLevel: 0 | 1 | 2 = 0,
    isMonitoring = false
  ) {
    this.config = { ...DEFAULT_HYSTERESIS_CONFIG, ...config };
    this.minAllowedLevel = initialLevel;
    this.state = {
      fpsEstimate: 60,
      averageFrameTimeMs: 16.67,
      degradationLevel: initialLevel,
      consecutiveLowWindows: 0,
      consecutiveRecoveryWindows: 0,
      lastTransitionAtMs: 0,
      isMonitoring,
      isSamplingActive: false,
      lastActivityAtMs: 0
    };
  }

  public getState(): RuntimePerformanceState {
    return { ...this.state };
  }

  public getInactivityTimeoutMs(): number {
    return this.config.inactivityTimeoutMs;
  }

  public setMonitoring(active: boolean): void {
    this.state = {
      ...this.state,
      isMonitoring: active,
      isSamplingActive: active ? this.state.isSamplingActive : false
    };
  }

  public setFloorLevel(minLevel: 0 | 1 | 2): void {
    this.minAllowedLevel = minLevel;
    if (this.state.degradationLevel < minLevel) {
      this.state = {
        ...this.state,
        degradationLevel: minLevel,
        consecutiveRecoveryWindows: 0
      };
    }
  }

  /**
   * Registra actividad real del usuario o interfaz y habilita el muestreo durante `inactivityTimeoutMs`.
   */
  public markActivity(nowMs: number): void {
    const validNow = Number.isFinite(nowMs) ? nowMs : 0;
    const wasExpired =
      this.state.lastActivityAtMs === 0 || validNow > this.activeUntilMs;

    if (wasExpired) {
      // Al despertar tras inactividad descartamos ventanas parciales previas para no mezclar
      // deltas antiguos ni acumular recuperaciones falsas a partir de colas en reposo.
      this.resetWindow();
    }

    this.activeUntilMs = validNow + this.config.inactivityTimeoutMs;
    this.state = {
      ...this.state,
      lastActivityAtMs: validNow,
      isSamplingActive: this.state.isMonitoring
    };
  }

  /**
   * Indica si en el instante `nowMs` sigue vigente la ventana de actividad (<= 2.5s sin interacción).
   */
  public isWithinActivityLease(nowMs: number): boolean {
    if (!this.config.enforceActivityTimeout) {
      return true;
    }
    return this.state.lastActivityAtMs > 0 && nowMs <= this.activeUntilMs;
  }

  /**
   * Suspende el muestreo activo sin alterar los niveles ni los cooldowns vigentes.
   */
  public suspendSampling(): void {
    this.resetWindow();
    if (this.state.isSamplingActive) {
      this.state = {
        ...this.state,
        isSamplingActive: false
      };
    }
  }

  public resetWindow(): void {
    this.windowElapsedMs = 0;
    this.windowFrameCount = 0;
  }

  /**
   * Registra la duración de un cuadro (`deltaMs`) y evalúa si corresponde transición gradual.
   * Si el periodo de actividad ya expiró (> `inactivityTimeoutMs`), suspende el muestreo y
   * nunca contabiliza el cuadro como recuperación de rendimiento.
   */
  public recordFrame(deltaMs: number, nowMs: number): HysteresisTransitionEvent | null {
    if (this.config.enforceActivityTimeout && !this.isWithinActivityLease(nowMs)) {
      this.suspendSampling();
      return null;
    }

    // Ignorar intervalos inválidos o pausas por cambio de pestaña / bloqueo de pantalla
    if (!Number.isFinite(deltaMs) || deltaMs <= 0 || deltaMs > 250) {
      return null;
    }

    this.windowElapsedMs += deltaMs;
    this.windowFrameCount += 1;

    if (
      this.windowElapsedMs < this.config.windowDurationMs ||
      this.windowFrameCount < this.config.minSamplesPerWindow
    ) {
      return null;
    }

    const avgFrameMs = this.windowElapsedMs / this.windowFrameCount;
    const instantFps = Math.min(120, 1000 / avgFrameMs);
    const smoothedFps = Number((this.state.fpsEstimate * 0.35 + instantFps * 0.65).toFixed(1));

    this.windowElapsedMs = 0;
    this.windowFrameCount = 0;

    let {
      degradationLevel,
      consecutiveLowWindows,
      consecutiveRecoveryWindows,
      lastTransitionAtMs
    } = this.state;

    const elapsedSinceTransition =
      lastTransitionAtMs === 0 ? Number.MAX_SAFE_INTEGER : nowMs - lastTransitionAtMs;

    let transition: HysteresisTransitionEvent | null = null;

    if (smoothedFps < this.config.downgradeFpsThreshold) {
      consecutiveRecoveryWindows = 0;

      if (elapsedSinceTransition < this.config.downgradeCooldownMs) {
        consecutiveLowWindows = 0;
      } else {
        consecutiveLowWindows += 1;

        const requiredForDegrade =
          smoothedFps < this.config.severeFpsThreshold
            ? Math.max(2, this.config.downgradeRequiredWindows - 1)
            : this.config.downgradeRequiredWindows;

        if (consecutiveLowWindows >= requiredForDegrade && degradationLevel < 2) {
          const nextLevel = (degradationLevel + 1) as 0 | 1 | 2;
          transition = {
            previousLevel: degradationLevel,
            nextLevel,
            direction: 'degrade',
            fpsEstimate: smoothedFps,
            reason: `Caída sostenida de rendimiento (~${smoothedFps} FPS en ${consecutiveLowWindows} ventanas activas): degradación gradual a nivel ${nextLevel}.`
          };
          degradationLevel = nextLevel;
          consecutiveLowWindows = 0;
          lastTransitionAtMs = nowMs;
        }
      }
    } else if (smoothedFps >= this.config.recoveryFpsThreshold) {
      consecutiveLowWindows = 0;

      if (elapsedSinceTransition < this.config.recoveryCooldownMs) {
        consecutiveRecoveryWindows = 0;
      } else {
        consecutiveRecoveryWindows += 1;

        if (
          consecutiveRecoveryWindows >= this.config.recoveryRequiredWindows &&
          degradationLevel > this.minAllowedLevel
        ) {
          const nextLevel = (degradationLevel - 1) as 0 | 1 | 2;
          transition = {
            previousLevel: degradationLevel,
            nextLevel,
            direction: 'recover',
            fpsEstimate: smoothedFps,
            reason: `Rendimiento estable recuperado bajo actividad real (~${smoothedFps} FPS en ${consecutiveRecoveryWindows} ventanas): retorno gradual a nivel ${nextLevel}.`
          };
          degradationLevel = nextLevel;
          consecutiveRecoveryWindows = 0;
          lastTransitionAtMs = nowMs;
        }
      }
    } else {
      // Zona muerta (banda de histéresis entre umbral de caída y umbral de recuperación)
      consecutiveLowWindows = Math.max(0, consecutiveLowWindows - 1);
      consecutiveRecoveryWindows = 0;
    }

    this.state = {
      ...this.state,
      fpsEstimate: smoothedFps,
      averageFrameTimeMs: Number(avgFrameMs.toFixed(2)),
      degradationLevel,
      consecutiveLowWindows,
      consecutiveRecoveryWindows,
      lastTransitionAtMs
    };

    return transition;
  }
}

/**
 * Monitor pasivo basado en `requestAnimationFrame` dirigido por actividad para móviles y tabletas.
 */
export class RuntimePerformanceMonitor {
  private readonly evaluator: RuntimeHysteresisEvaluator;
  private readonly onUpdate: (
    state: RuntimePerformanceState,
    transition: HysteresisTransitionEvent | null
  ) => void;
  private readonly env: RuntimeMonitorEnvironment;
  private readonly hasCustomScheduler: boolean;

  private rafId: number | null = null;
  private lastTimestamp = 0;
  private running = false;
  private wasSamplingBeforeHide = false;
  private cleanupActivity: (() => void) | null = null;
  private cleanupVisibility: (() => void) | null = null;

  constructor(
    onUpdate: (state: RuntimePerformanceState, transition: HysteresisTransitionEvent | null) => void,
    config: Partial<HysteresisConfig> = {},
    initialLevel: 0 | 1 | 2 = 0,
    envOverride?: Partial<RuntimeMonitorEnvironment>
  ) {
    this.evaluator = new RuntimeHysteresisEvaluator(
      { enforceActivityTimeout: true, ...config },
      initialLevel,
      false
    );
    this.onUpdate = onUpdate;
    this.hasCustomScheduler = Boolean(envOverride?.requestFrame);
    this.env = { ...createDefaultMonitorEnvironment(), ...envOverride };
  }

  public getState(): RuntimePerformanceState {
    return this.evaluator.getState();
  }

  public setFloorLevel(level: 0 | 1 | 2): void {
    this.evaluator.setFloorLevel(level);
  }

  /**
   * Señala interacción o evento UI relevante para despertar/prolongar el muestreo 2.5s.
   */
  public notifyActivity(): void {
    if (!this.running || this.env.isHidden()) {
      return;
    }

    const nowMs = this.env.now();
    const wasSampling = this.evaluator.getState().isSamplingActive;
    this.evaluator.markActivity(nowMs);

    if (!wasSampling || this.rafId === null) {
      this.lastTimestamp = 0;
      this.scheduleNextTick();
    }

    if (!wasSampling) {
      this.onUpdate(this.evaluator.getState(), null);
    }
  }

  private cancelPendingTick(): void {
    if (this.rafId !== null) {
      this.env.cancelFrame(this.rafId);
      this.rafId = null;
    }
  }

  private scheduleNextTick(): void {
    if (!this.running || this.rafId !== null || this.env.isHidden()) {
      return;
    }

    this.rafId = this.env.requestFrame((nowMs: number) => {
      this.rafId = null;
      this.handleFrameTick(nowMs);
    });
  }

  private handleFrameTick(nowMs: number): void {
    if (!this.running) return;

    if (this.env.isHidden()) {
      this.lastTimestamp = 0;
      this.evaluator.suspendSampling();
      return;
    }

    if (!this.evaluator.isWithinActivityLease(nowMs)) {
      // Superados ~2.5s sin interacción: cancelar bucle RAF para consumo cero en reposo
      this.lastTimestamp = 0;
      this.evaluator.suspendSampling();
      this.onUpdate(this.evaluator.getState(), null);
      return;
    }

    if (this.lastTimestamp > 0) {
      const deltaMs = nowMs - this.lastTimestamp;
      const transition = this.evaluator.recordFrame(deltaMs, nowMs);
      if (transition) {
        this.onUpdate(this.evaluator.getState(), transition);
      }
    }

    this.lastTimestamp = nowMs;

    if (this.evaluator.isWithinActivityLease(nowMs)) {
      this.scheduleNextTick();
    } else {
      this.lastTimestamp = 0;
      this.evaluator.suspendSampling();
    }
  }

  /**
   * Gestiona la transición de visibilidad de la pestaña del navegador.
   */
  public handleVisibilityStateChange(hidden: boolean): void {
    if (!this.running) return;

    if (hidden) {
      this.wasSamplingBeforeHide = this.evaluator.getState().isSamplingActive;
      this.cancelPendingTick();
      this.lastTimestamp = 0;
      this.evaluator.suspendSampling();
      this.onUpdate(this.evaluator.getState(), null);
      return;
    }

    // Al recuperar visibilidad, reiniciar marcas temporales y reanudar solo si venía muestreando activo
    this.lastTimestamp = 0;
    if (this.wasSamplingBeforeHide) {
      this.wasSamplingBeforeHide = false;
      this.evaluator.markActivity(this.env.now());
      this.scheduleNextTick();
      this.onUpdate(this.evaluator.getState(), null);
    }
  }

  public start(): void {
    if (this.running) return;
    if (
      !this.hasCustomScheduler &&
      (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function')
    ) {
      return;
    }

    this.running = true;
    this.evaluator.setMonitoring(true);
    this.lastTimestamp = 0;

    if (this.env.onActivityEvents) {
      this.cleanupActivity = this.env.onActivityEvents(() => {
        this.notifyActivity();
      });
    }

    if (this.env.onVisibilityChange) {
      this.cleanupVisibility = this.env.onVisibilityChange((hidden) => {
        this.handleVisibilityStateChange(hidden);
      });
    }

    // Arranque inicial breve (2.5s) para observar la apertura si la pestaña está visible;
    // tras 2.5s sin interacción entra en suspensión hasta que ocurra scroll/táctil/pointerdown.
    if (!this.env.isHidden()) {
      this.evaluator.markActivity(this.env.now());
      this.scheduleNextTick();
    }
  }

  public stop(): void {
    this.running = false;
    this.wasSamplingBeforeHide = false;
    this.cancelPendingTick();
    this.lastTimestamp = 0;
    this.evaluator.suspendSampling();
    this.evaluator.setMonitoring(false);

    if (this.cleanupActivity) {
      this.cleanupActivity();
      this.cleanupActivity = null;
    }
    if (this.cleanupVisibility) {
      this.cleanupVisibility();
      this.cleanupVisibility = null;
    }
  }
}
