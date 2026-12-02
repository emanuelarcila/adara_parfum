/**
 * ADARA PARFUM — Adaptive Experience Engine: Contratos y Tipos Base
 *
 * @remarks
 * Define las estructuras estrictas para la detección de capacidades del dispositivo,
 * clasificación conservadora de perfiles de rendimiento, monitoreo dirigido por actividad
 * con histéresis y administración centralizada para componentes React.
 */

export type AdaptiveProfileId = 'BASIC' | 'BALANCED' | 'ADVANCED';

export type DeviceCategory = 'mobile' | 'tablet' | 'desktop';

export type PointerPrecision = 'coarse' | 'fine' | 'none';

export type ConnectionEffectiveType = 'slow-2g' | '2g' | '3g' | '4g' | 'unknown';

export type WebGLCapabilityLevel = 'none' | 'webgl1' | 'webgl2';

export type GpuAccelerationStatus = 'hardware' | 'software' | 'unknown';

export type TransitionComplexity = 'minimal' | 'moderate' | 'cinematic';

export type WebGLEngineMode = 'disabled' | 'lightweight' | 'full';

export type AnimationCategory = 'essential' | 'moderate' | 'cinematic';

/**
 * Snapshot no invasivo de las capacidades reales expuestas por el navegador y dispositivo.
 * Valores como `logicalCores` o `estimatedMemoryGB` se tratan estrictamente como
 * indicadores orientativos, nunca como garantías absolutas de rendimiento.
 */
export interface DeviceCapabilities {
  /** Categoría funcional deducida a partir de puntero primario, hover, entrada táctil y dimensiones */
  deviceType: DeviceCategory;
  /** Verdadero cuando se identifica un entorno de escritorio o equipo híbrido operando en modo escritorio */
  isDesktop: boolean;
  /** Verdadero en teléfonos o tabletas */
  isMobileOrTablet: boolean;
  /** Verdadero si dispone simultáneamente de puntero fino/hover y pantalla táctil (laptop táctil / 2-en-1) */
  isHybridDevice: boolean;
  /** Ancho actual del viewport en píxeles CSS */
  screenWidth: number;
  /** Alto actual del viewport en píxeles CSS */
  screenHeight: number;
  /** Relación de píxeles físicos por píxel CSS reportada */
  devicePixelRatio: number;
  /** Indica disponibilidad de entrada táctil */
  hasTouchInput: boolean;
  /** Precisión del mecanismo apuntador primario (`pointer`) */
  pointerPrecision: PointerPrecision;
  /** Verdadero si el mecanismo apuntador primario soporta hover real (`hover: hover`) */
  canHover: boolean;
  /** Verdadero si existe algún puntero de precisión (`any-pointer: fine`) */
  anyFinePointer: boolean;
  /** Verdadero si existe algún puntero táctil (`any-pointer: coarse`) */
  anyCoarsePointer: boolean;
  /** Número de hilos lógicos si `navigator.hardwareConcurrency` está disponible */
  logicalCores: number | null;
  /** Memoria aproximada en GB si `navigator.deviceMemory` está disponible (solo Chromium) */
  estimatedMemoryGB: number | null;
  /** Nivel de soporte WebGL (API disponible o contexto sondeado) */
  webglLevel: WebGLCapabilityLevel;
  /** Verdadero solo si se ejecutó sondeo real de contexto WebGL; falso en inspección pasiva sin contexto GPU */
  webglContextVerified: boolean;
  /** Cadena identificadora de renderizador WebGL cuando está expuesta */
  webglRendererHint: string | null;
  /** Estado inferido de aceleración por GPU */
  gpuAcceleration: GpuAccelerationStatus;
  /** Preferencia explícita de accesibilidad por movimiento reducido */
  prefersReducedMotion: boolean;
  /** Modo de ahorro de datos activo en navegador o red */
  saveDataEnabled: boolean;
  /** Tipo efectivo de conexión de red si `NetworkInformation` está disponible */
  connectionType: ConnectionEffectiveType;
  /** Ancho de banda estimado en Mbps cuando el navegador lo reporta */
  downlinkMbps: number | null;
  /** Lista de APIs ausentes o restringidas en el entorno actual */
  missingApis: string[];
}

/**
 * Límites operativos de complejidad gráfica asignados al perfil activo.
 */
export interface GraphicComplexityLimits {
  /** Cantidad máxima sugerida de partículas animadas en escena */
  maxParticles: number;
  /** Tope superior para `devicePixelRatio` en lienzos gráficos */
  maxPixelRatio: number;
  /** Frecuencia objetivo de refresco visual (FPS) */
  targetFps: number;
  /** Habilitación de antialiasing por hardware */
  antialias: boolean;
  /** Permite efectos de profundidad, blur por capas y refracción física */
  allowDepthEffects: boolean;
  /** Permite transparencias multicapa y cristal líquido */
  allowTransparencies: boolean;
  /** Permite sistemas de partículas en suspensión */
  allowParticles: boolean;
  /** Permite animaciones cinematográficas no esenciales */
  allowCinematicAnimations: boolean;
  /** Garantiza conservación de animaciones esenciales de interfaz (feedback/accesibilidad) */
  allowEssentialAnimations: boolean;
  /** Complejidad general de transiciones CSS/UI */
  transitionComplexity: TransitionComplexity;
  /** Modo operativo recomendado para renderizado WebGL */
  webglMode: WebGLEngineMode;
}

/**
 * Resultado completo de clasificación de perfil adaptativo.
 */
export interface AdaptiveProfile {
  /** Identificador del perfil asignado */
  id: AdaptiveProfileId;
  /** Etiqueta descriptiva del perfil */
  label: string;
  /**
   * Verdadero en escritorio: indica que el motor deja intacto el comportamiento,
   * diseño y animaciones actuales de escritorio sin intervenir.
   */
  desktopPassthrough: boolean;
  /** Límites gráficos aplicables */
  limits: GraphicComplexityLimits;
  /** Trazabilidad legible de los criterios que motivaron la clasificación */
  reasons: string[];
}

/**
 * Estado del monitor continuo de rendimiento dirigido por actividad.
 */
export interface RuntimePerformanceState {
  /** Estimación suavizada de FPS actuales bajo actividad */
  fpsEstimate: number;
  /** Tiempo medio de cuadro observado en milisegundos */
  averageFrameTimeMs: number;
  /** Nivel progresivo de degradación por caídas sostenidas (0: normal, 1: sin efectos secundarios, 2: BASIC) */
  degradationLevel: 0 | 1 | 2;
  /** Ventanas consecutivas con caída persistente registradas */
  consecutiveLowWindows: number;
  /** Ventanas consecutivas estables durante actividad real para recuperación gradual */
  consecutiveRecoveryWindows: number;
  /** Marca temporal (ms) del último cambio de nivel para aplicar enfriamiento/histéresis */
  lastTransitionAtMs: number;
  /** Indica si el subsistema de monitoreo por eventos está armado para móviles/tabletas */
  isMonitoring: boolean;
  /** Indica si el bucle `requestAnimationFrame` está muestreando activamente en este instante */
  isSamplingActive: boolean;
  /** Marca temporal (ms) de la última interacción o evento UI relevante */
  lastActivityAtMs: number;
}

/**
 * Estado global expuesto por el Adaptive Experience Manager a toda la aplicación.
 */
export interface AdaptiveExperienceState {
  /** Ciclo de inicialización del motor */
  status: 'initializing' | 'ready';
  /** Perfil inicial determinado al abrir la aplicación */
  initialProfile: AdaptiveProfileId;
  /** Perfil actualmente activo tras aplicar degradación/recuperación dinámica */
  activeProfile: AdaptiveProfileId;
  /** Verdadero cuando el entorno es escritorio y se preserva intacto su comportamiento original */
  desktopPassthrough: boolean;
  /** Nivel de degradación gradual vigente */
  degradationLevel: 0 | 1 | 2;
  /** Capacidades detectadas del dispositivo */
  capabilities: DeviceCapabilities;
  /** Límites efectivos tras aplicar perfil e histéresis de runtime */
  limits: GraphicComplexityLimits;
  /** Telemetría ligera de rendimiento en tiempo real */
  runtime: RuntimePerformanceState;
  /** Motivos acumulados de clasificación y ajustes en runtime */
  reasons: string[];
}

/**
 * Entorno inyectable opcional para pruebas determinísticas sin depender del navegador real.
 */
export interface DetectionEnvironmentOverride {
  hasWindow?: boolean;
  hasDocument?: boolean;
  screenWidth?: number;
  screenHeight?: number;
  physicalScreenWidth?: number;
  physicalScreenHeight?: number;
  devicePixelRatio?: number;
  hasTouchInput?: boolean;
  pointerPrecision?: PointerPrecision;
  canHover?: boolean;
  anyFinePointer?: boolean;
  anyCoarsePointer?: boolean;
  maxTouchPoints?: number;
  userAgent?: string;
  logicalCores?: number | null;
  estimatedMemoryGB?: number | null;
  prefersReducedMotion?: boolean | null;
  saveDataEnabled?: boolean | null;
  connectionType?: ConnectionEffectiveType | null;
  downlinkMbps?: number | null;
  /** Si es `true`, ejecuta sondeo real de contexto WebGL; por defecto `false` si no hay funcionalidad 3D que lo exija */
  includeWebGLProbe?: boolean;
  hasWebGL2Api?: boolean;
  hasWebGL1Api?: boolean;
  webglProbe?: {
    level: WebGLCapabilityLevel;
    rendererHint: string | null;
    gpuAcceleration?: GpuAccelerationStatus;
  } | null;
}

export type AdaptiveStateListener = (state: AdaptiveExperienceState) => void;
