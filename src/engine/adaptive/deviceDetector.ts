/**
 * ADARA PARFUM — Adaptive Experience Engine: Detección Ligera de Capacidades
 *
 * @remarks
 * Realiza una inspección instantánea y no invasiva de las capacidades reales del entorno
 * sin ejecutar benchmarks pesados ni clasificar dispositivos por su marca comercial.
 * - Distingue PC estrechos (`(pointer: fine)` + `(hover: hover)` sin táctil) como escritorio.
 * - Identifica tablets táctiles de alta resolución sin límite rígido de 1366px.
 * - Trata equipos híbridos (laptops táctiles vs convertibles en modo tablet) por su entrada primaria activa.
 * - Ignora cambios de alto por teclado virtual o barras del navegador en `resize`.
 * - Evita asignar contextos WebGL en GPU cuando ninguna funcionalidad activa lo requiere.
 */

import {
  ConnectionEffectiveType,
  DetectionEnvironmentOverride,
  DeviceCapabilities,
  DeviceCategory,
  GpuAccelerationStatus,
  PointerPrecision,
  WebGLCapabilityLevel
} from './types';

interface NetworkConnectionLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

interface NavigatorExtended extends Navigator {
  deviceMemory?: number;
  connection?: NetworkConnectionLike;
  mozConnection?: NetworkConnectionLike;
  webkitConnection?: NetworkConnectionLike;
}

interface WebGLProbeResult {
  level: WebGLCapabilityLevel;
  rendererHint: string | null;
  gpuAcceleration: GpuAccelerationStatus;
}

export interface ViewportChangeSnapshot {
  width: number;
  height: number;
  orientationAngle?: number | null;
}

/** Patrones conocidos de rasterizadores por software (sin aceleración GPU real) */
const SOFTWARE_RENDERER_PATTERNS = [
  'swiftshader',
  'llvmpipe',
  'softpipe',
  'software',
  'mesa offscreen',
  'microsoft basic render',
  'gdi generic',
  'subzero'
];

let cachedBrowserWebGLProbe: WebGLProbeResult | null = null;

/**
 * Clasifica si una cadena de renderizador WebGL corresponde a hardware real o emulación por software.
 */
export function inferGpuAcceleration(
  level: WebGLCapabilityLevel,
  rendererHint: string | null,
  failedCaveatCheck = false
): GpuAccelerationStatus {
  if (level === 'none' || failedCaveatCheck) {
    return 'software';
  }

  if (rendererHint) {
    const normalized = rendererHint.toLowerCase();
    const isSoftware = SOFTWARE_RENDERER_PATTERNS.some((pattern) => normalized.includes(pattern));
    if (isSoftware) {
      return 'software';
    }
    return 'hardware';
  }

  return level === 'webgl2' ? 'hardware' : 'unknown';
}

/**
 * Sondeo único y ligero de WebGL usando un lienzo 1x1 desechable que libera su contexto de inmediato.
 * Solo se invoca bajo demanda cuando una funcionalidad requiere verificación real de GPU.
 */
function probeBrowserWebGL(): WebGLProbeResult {
  if (cachedBrowserWebGLProbe) {
    return cachedBrowserWebGLProbe;
  }

  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return { level: 'none', rendererHint: null, gpuAcceleration: 'unknown' };
  }

  let canvas: HTMLCanvasElement | null = null;
  let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;

  try {
    if (!window.WebGLRenderingContext) {
      cachedBrowserWebGLProbe = { level: 'none', rendererHint: null, gpuAcceleration: 'software' };
      return cachedBrowserWebGLProbe;
    }

    canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;

    const contextAttrs: WebGLContextAttributes = {
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: true
    };

    let level: WebGLCapabilityLevel = 'none';
    let failedCaveatCheck = false;

    const gl2 = canvas.getContext('webgl2', contextAttrs) as WebGL2RenderingContext | null;
    if (gl2) {
      gl = gl2;
      level = 'webgl2';
    } else {
      const gl1 =
        (canvas.getContext('webgl', contextAttrs) as WebGLRenderingContext | null) ||
        (canvas.getContext('experimental-webgl', contextAttrs) as WebGLRenderingContext | null);
      if (gl1) {
        gl = gl1;
        level = 'webgl1';
      } else {
        const softGl2 = canvas.getContext('webgl2') as WebGL2RenderingContext | null;
        const softGl1 =
          softGl2 ||
          (canvas.getContext('webgl') as WebGLRenderingContext | null) ||
          (canvas.getContext('experimental-webgl') as WebGLRenderingContext | null);
        if (softGl1) {
          gl = softGl1;
          level = softGl2 ? 'webgl2' : 'webgl1';
          failedCaveatCheck = true;
        }
      }
    }

    let rendererHint: string | null = null;
    if (gl) {
      try {
        const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
        if (debugExt) {
          const unmasked = gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL);
          if (typeof unmasked === 'string' && unmasked.trim().length > 0) {
            rendererHint = unmasked.trim();
          }
        }
        if (!rendererHint) {
          const basicRenderer = gl.getParameter(gl.RENDERER);
          if (typeof basicRenderer === 'string' && basicRenderer.trim().length > 0) {
            rendererHint = basicRenderer.trim();
          }
        }
      } catch {
        // Bloqueado por privacidad del navegador
      }
    }

    const gpuAcceleration = inferGpuAcceleration(level, rendererHint, failedCaveatCheck);

    if (gl) {
      try {
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      } catch {
        // Extensión no disponible
      }
    }

    cachedBrowserWebGLProbe = { level, rendererHint, gpuAcceleration };
    return cachedBrowserWebGLProbe;
  } catch {
    cachedBrowserWebGLProbe = { level: 'none', rendererHint: null, gpuAcceleration: 'software' };
    return cachedBrowserWebGLProbe;
  } finally {
    gl = null;
    canvas = null;
  }
}

/**
 * Determina de forma segura el estado de `matchMedia`.
 */
function safeMatchMedia(query: string): boolean | null {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return null;
  }
  try {
    return Boolean(window.matchMedia(query).matches);
  } catch {
    return null;
  }
}

/**
 * Normaliza el tipo de conexión efectivo reportado por `NetworkInformation`.
 */
function normalizeConnectionType(rawType?: string | null): ConnectionEffectiveType {
  if (!rawType) return 'unknown';
  const normalized = rawType.toLowerCase();
  if (normalized === 'slow-2g' || normalized === '2g' || normalized === '3g' || normalized === '4g') {
    return normalized;
  }
  return 'unknown';
}

/**
 * Obtiene el ángulo de orientación actual de pantalla de forma segura si existe la API.
 */
function getSafeOrientationAngle(): number | null {
  if (typeof window === 'undefined' || typeof window.screen === 'undefined') {
    return null;
  }
  try {
    const angle = window.screen.orientation?.angle;
    return typeof angle === 'number' && Number.isFinite(angle) ? angle : null;
  } catch {
    return null;
  }
}

/**
 * Determina si un cambio de viewport amerita reevaluación del motor.
 * Filtra reducciones o expansiones puramente verticales (teclado virtual o barras del navegador).
 */
export function shouldReEvaluateOnViewportChange(
  prev: ViewportChangeSnapshot,
  next: ViewportChangeSnapshot
): boolean {
  const widthChanged = Math.abs(next.width - prev.width) > 2;
  const orientationChanged =
    prev.orientationAngle !== undefined &&
    next.orientationAngle !== undefined &&
    prev.orientationAngle !== null &&
    next.orientationAngle !== null &&
    prev.orientationAngle !== next.orientationAngle;

  return widthChanged || orientationChanged;
}

/**
 * Clasifica la categoría del dispositivo (`mobile` | `tablet` | `desktop`).
 *
 * @remarks
 * Prioriza el mecanismo de interacción primario (`pointerPrecision` + `canHover` + `hasTouchInput`)
 * sobre umbrales rígidos de píxeles:
 * 1. Ordenador convencional (`fine` + `hover` sin entrada táctil): siempre `'desktop'`, aun en ventanas de 600px o 900px.
 * 2. Híbrido operando con puntero fino + hover (laptop táctil): `'desktop'` salvo pantalla física de bolsillo (`< 600px`).
 * 3. Entorno táctil primario (`coarse` o sin `hover` con entrada táctil): distingue `'mobile'` vs `'tablet'`
 *    contemplando rotación horizontal, apertura de teclado virtual y tablets >= 1400px sin límite de 1366px.
 */
export function resolveDeviceCategory(params: {
  screenWidth: number;
  screenHeight: number;
  physicalScreenWidth?: number;
  physicalScreenHeight?: number;
  pointerPrecision: PointerPrecision;
  canHover: boolean;
  hasTouchInput: boolean;
  maxTouchPoints: number;
}): DeviceCategory {
  const {
    screenWidth,
    screenHeight,
    physicalScreenWidth,
    physicalScreenHeight,
    pointerPrecision,
    canHover,
    hasTouchInput,
    maxTouchPoints
  } = params;

  const hasAnyTouch = hasTouchInput || maxTouchPoints > 0;

  // 1. Ordenador convencional con ratón/trackpad sin pantalla táctil:
  // Conserva 'desktop' sin importar cuán estrecha sea la ventana del navegador (600px, 900px, etc.).
  if (pointerPrecision === 'fine' && canHover && !hasAnyTouch) {
    return 'desktop';
  }

  // Usar dimensiones físicas cuando existen para que el teclado virtual que encoge innerHeight
  // no disfraza una tablet portrait en móvil ni un smartphone en otra categoría.
  const stableWidth =
    physicalScreenWidth && physicalScreenWidth > 0 ? physicalScreenWidth : screenWidth;
  const stableHeight =
    physicalScreenHeight && physicalScreenHeight > 0 ? physicalScreenHeight : screenHeight;
  const stableShortestEdge = Math.min(stableWidth, stableHeight);
  const stableLongestEdge = Math.max(stableWidth, stableHeight);
  const viewportShortestEdge = Math.min(screenWidth, screenHeight);

  // 2. Equipo híbrido con puntero fino y hover activos (p. ej. laptop táctil o 2-en-1 con teclado acoplado)
  if (pointerPrecision === 'fine' && canHover && hasAnyTouch) {
    // Si está en una pantalla física de smartphone muy pequeña (< 600px en ambos ejes) con mouse OTG -> mobile
    if (stableShortestEdge < 600 && stableLongestEdge < 960 && screenWidth < 768) {
      return 'mobile';
    }
    return 'desktop';
  }

  // 3. Dispositivo táctil primario (coarse o sin hover): teléfonos y tablets (incluidas > 1400px)
  if (pointerPrecision === 'coarse' || (hasAnyTouch && !canHover)) {
    // Si tenemos dimensiones físicas de pantalla (window.screen), el lado menor distingue teléfono (< 600px) de tablet (>= 600px)
    // incluso cuando el teclado virtual reduce temporalmente `window.innerHeight`.
    const effectiveShortEdge =
      physicalScreenWidth && physicalScreenHeight ? stableShortestEdge : viewportShortestEdge;
    const effectiveLongEdge =
      physicalScreenWidth && physicalScreenHeight
        ? stableLongestEdge
        : Math.max(screenWidth, screenHeight);

    // Teléfono en vertical, horizontal o con teclado virtual abierto
    if (effectiveShortEdge < 600) {
      return 'mobile';
    }

    // Dispositivo estrecho sin dimensiones físicas de tablet (fallback cuando no se pasó physicalScreen)
    if (screenWidth < 768 && (!physicalScreenWidth || stableShortestEdge < 768)) {
      return 'mobile';
    }

    // Tablet táctil de cualquier resolución (768px, 1024px, 1400px, 1480px+, sin tope de 1366px)
    if (effectiveShortEdge >= 600 && effectiveLongEdge >= 768) {
      return 'tablet';
    }

    return 'mobile';
  }

  // 4. Respaldo cuando `matchMedia` no existe (`pointerPrecision === 'none'`)
  if (!hasAnyTouch && screenWidth >= 768) {
    return 'desktop';
  }
  if (screenWidth < 768) {
    return 'mobile';
  }
  return hasAnyTouch ? 'tablet' : 'desktop';
}

/**
 * Detecta todas las capacidades del entorno actual de forma rápida y segura.
 */
export function detectDeviceCapabilities(override?: DetectionEnvironmentOverride): DeviceCapabilities {
  const missingApis: string[] = [];

  const hasWindow = override?.hasWindow ?? typeof window !== 'undefined';
  const hasDocument = override?.hasDocument ?? typeof document !== 'undefined';
  const nav: NavigatorExtended | undefined =
    hasWindow && typeof navigator !== 'undefined' ? (navigator as NavigatorExtended) : undefined;

  if (!hasWindow) missingApis.push('window');
  if (!hasDocument) missingApis.push('document');

  // 1. Dimensiones y relación de píxeles (sanitizadas ante 0, negativos o NaN)
  const rawWidth =
    override?.screenWidth ??
    (hasWindow && Number.isFinite(window.innerWidth) && window.innerWidth > 0 ? window.innerWidth : 1280);
  const screenWidth = Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : 1280;

  const rawHeight =
    override?.screenHeight ??
    (hasWindow && Number.isFinite(window.innerHeight) && window.innerHeight > 0 ? window.innerHeight : 800);
  const screenHeight = Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 800;

  const physicalScreenWidth =
    override?.physicalScreenWidth ??
    (hasWindow && typeof window.screen !== 'undefined' && Number.isFinite(window.screen.width) && window.screen.width > 0
      ? window.screen.width
      : undefined);
  const physicalScreenHeight =
    override?.physicalScreenHeight ??
    (hasWindow && typeof window.screen !== 'undefined' && Number.isFinite(window.screen.height) && window.screen.height > 0
      ? window.screen.height
      : undefined);

  const rawDpr =
    override?.devicePixelRatio ??
    (hasWindow && Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
      ? window.devicePixelRatio
      : 1);
  const devicePixelRatio = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;

  // 2. Puntero, hover y capacidad táctil
  const maxTouchPoints =
    override?.maxTouchPoints ??
    (nav && typeof nav.maxTouchPoints === 'number' ? nav.maxTouchPoints : 0);
  const hasTouchInput =
    override?.hasTouchInput ??
    (hasWindow ? 'ontouchstart' in window || maxTouchPoints > 0 : false);

  let pointerPrecision: PointerPrecision = override?.pointerPrecision ?? 'none';
  if (!override?.pointerPrecision) {
    const fine = safeMatchMedia('(pointer: fine)');
    const coarse = safeMatchMedia('(pointer: coarse)');
    if (fine === null && coarse === null) {
      missingApis.push('matchMedia');
      pointerPrecision = hasTouchInput ? 'coarse' : 'none';
    } else if (fine) {
      pointerPrecision = 'fine';
    } else if (coarse) {
      pointerPrecision = 'coarse';
    } else {
      pointerPrecision = 'none';
    }
  }

  let canHover: boolean;
  if (override && typeof override.canHover === 'boolean') {
    canHover = override.canHover;
  } else if (override?.pointerPrecision) {
    // Inferencia coherente en overrides sintéticos donde no se especificó `canHover`
    canHover = override.pointerPrecision === 'fine';
  } else {
    const hoverMatch = safeMatchMedia('(hover: hover)');
    canHover = hoverMatch ?? pointerPrecision === 'fine';
  }

  const anyFinePointer =
    override?.anyFinePointer ??
    (safeMatchMedia('(any-pointer: fine)') ?? (pointerPrecision === 'fine'));
  const anyCoarsePointer =
    override?.anyCoarsePointer ??
    (safeMatchMedia('(any-pointer: coarse)') ?? (pointerPrecision === 'coarse' || hasTouchInput));

  // 3. Núcleos lógicos (indicador heurístico opcional)
  let logicalCores: number | null = null;
  if (override && 'logicalCores' in override) {
    logicalCores = override.logicalCores ?? null;
    if (logicalCores === null) missingApis.push('hardwareConcurrency');
  } else if (nav && typeof nav.hardwareConcurrency === 'number' && Number.isFinite(nav.hardwareConcurrency) && nav.hardwareConcurrency > 0) {
    logicalCores = Math.floor(nav.hardwareConcurrency);
  } else {
    missingApis.push('hardwareConcurrency');
  }

  // 4. Memoria estimada (indicador aproximado; Safari/Firefox no la exponen)
  let estimatedMemoryGB: number | null = null;
  if (override && 'estimatedMemoryGB' in override) {
    estimatedMemoryGB = override.estimatedMemoryGB ?? null;
    if (estimatedMemoryGB === null) missingApis.push('deviceMemory');
  } else if (nav && typeof nav.deviceMemory === 'number' && Number.isFinite(nav.deviceMemory) && nav.deviceMemory > 0) {
    estimatedMemoryGB = nav.deviceMemory;
  } else {
    missingApis.push('deviceMemory');
  }

  // 5. Preferencia de accesibilidad: movimiento reducido
  let prefersReducedMotion = false;
  if (override && 'prefersReducedMotion' in override) {
    if (override.prefersReducedMotion === null || override.prefersReducedMotion === undefined) {
      missingApis.push('matchMedia(prefers-reduced-motion)');
    } else {
      prefersReducedMotion = override.prefersReducedMotion;
    }
  } else {
    const reducedMatch = safeMatchMedia('(prefers-reduced-motion: reduce)');
    if (reducedMatch === null) {
      if (!missingApis.includes('matchMedia')) {
        missingApis.push('matchMedia(prefers-reduced-motion)');
      }
    } else {
      prefersReducedMotion = reducedMatch;
    }
  }

  // 6. Información de red y ahorro de datos (`NetworkInformation`)
  const connection = nav?.connection || nav?.mozConnection || nav?.webkitConnection;

  let saveDataEnabled = false;
  if (override && 'saveDataEnabled' in override) {
    saveDataEnabled = Boolean(override.saveDataEnabled);
    if (override.saveDataEnabled === null) missingApis.push('NetworkInformation');
  } else if (connection && typeof connection.saveData === 'boolean') {
    saveDataEnabled = connection.saveData;
  } else if (!connection) {
    missingApis.push('NetworkInformation');
  }

  let connectionType: ConnectionEffectiveType = 'unknown';
  if (override && 'connectionType' in override) {
    connectionType = normalizeConnectionType(override.connectionType);
  } else if (connection) {
    connectionType = normalizeConnectionType(connection.effectiveType);
  }

  let downlinkMbps: number | null = null;
  if (override && 'downlinkMbps' in override) {
    downlinkMbps = override.downlinkMbps ?? null;
  } else if (connection && typeof connection.downlink === 'number' && Number.isFinite(connection.downlink)) {
    downlinkMbps = connection.downlink;
  }

  // 7. Categoría del dispositivo (calculada antes para decidir si el sondeo WebGL es necesario)
  const deviceType = resolveDeviceCategory({
    screenWidth,
    screenHeight,
    physicalScreenWidth,
    physicalScreenHeight,
    pointerPrecision,
    canHover,
    hasTouchInput,
    maxTouchPoints
  });
  const isDesktop = deviceType === 'desktop';
  const isHybridDevice = canHover && pointerPrecision === 'fine' && (hasTouchInput || maxTouchPoints > 0 || anyCoarsePointer);

  // 8. WebGL y aceleración gráfica (evita trabajo GPU innecesario si nada requiere contexto activo)
  const includeWebGLProbe = override?.includeWebGLProbe ?? false;
  const hasWebGL2Api =
    override?.hasWebGL2Api ??
    Boolean(hasWindow && typeof window.WebGL2RenderingContext !== 'undefined');
  const hasWebGL1Api =
    override?.hasWebGL1Api ??
    Boolean(hasWindow && typeof window.WebGLRenderingContext !== 'undefined');
  const passiveWebGLApiLevel: WebGLCapabilityLevel = hasWebGL2Api
    ? 'webgl2'
    : hasWebGL1Api
    ? 'webgl1'
    : 'none';

  let webglLevel: WebGLCapabilityLevel = 'none';
  let webglContextVerified = false;
  let webglRendererHint: string | null = null;
  let gpuAcceleration: GpuAccelerationStatus = 'unknown';

  const alreadyForcedBasic =
    prefersReducedMotion ||
    saveDataEnabled ||
    connectionType === 'slow-2g' ||
    connectionType === '2g' ||
    (estimatedMemoryGB !== null && estimatedMemoryGB <= 2) ||
    (logicalCores !== null && logicalCores <= 2);

  const hasExplicitWebGLApiOverride =
    override !== undefined &&
    ('hasWebGL2Api' in override || 'hasWebGL1Api' in override);

  if (override && 'webglProbe' in override) {
    if (override.webglProbe === null) {
      missingApis.push('WebGLRenderingContext');
      webglLevel = 'none';
      webglContextVerified = false;
      gpuAcceleration = 'unknown';
    } else if (override.webglProbe) {
      webglLevel = override.webglProbe.level;
      webglContextVerified = true;
      webglRendererHint = override.webglProbe.rendererHint;
      gpuAcceleration =
        override.webglProbe.gpuAcceleration ?? inferGpuAcceleration(webglLevel, webglRendererHint);
    }
  } else if ((!hasWindow || !hasDocument) && !hasExplicitWebGLApiOverride) {
    missingApis.push('WebGLRenderingContext');
    webglLevel = 'none';
    webglContextVerified = false;
    gpuAcceleration = 'unknown';
  } else if (
    !includeWebGLProbe ||
    isDesktop ||
    alreadyForcedBasic ||
    passiveWebGLApiLevel === 'none' ||
    !hasWindow ||
    !hasDocument
  ) {
    // Inspección pasiva de coste cero: preserva la capacidad de detectar soporte WebGL por API
    // sin inicializar contextos GPU innecesarios cuando ninguna escena 3D activa lo solicita.
    webglLevel = passiveWebGLApiLevel;
    webglContextVerified = false;
    gpuAcceleration = passiveWebGLApiLevel === 'none' ? 'software' : 'unknown';
    if (passiveWebGLApiLevel === 'none') {
      missingApis.push('WebGLRenderingContext');
    }
  } else {
    const probe = probeBrowserWebGL();
    webglLevel = probe.level;
    webglContextVerified = true;
    webglRendererHint = probe.rendererHint;
    gpuAcceleration = probe.gpuAcceleration;
    if (webglLevel === 'none') {
      missingApis.push('WebGLRenderingContext');
    }
  }

  return {
    deviceType,
    isDesktop,
    isMobileOrTablet: !isDesktop,
    isHybridDevice,
    screenWidth,
    screenHeight,
    devicePixelRatio,
    hasTouchInput,
    pointerPrecision,
    canHover,
    anyFinePointer,
    anyCoarsePointer,
    logicalCores,
    estimatedMemoryGB,
    webglLevel,
    webglContextVerified,
    webglRendererHint,
    gpuAcceleration,
    prefersReducedMotion,
    saveDataEnabled,
    connectionType,
    downlinkMbps,
    missingApis: Array.from(new Set(missingApis))
  };
}

/**
 * Suscribe un callback seguro a cambios en `prefers-reduced-motion`, tipo de puntero, orientación
 * y cambios reales de ancho del viewport. Ignora variaciones exclusivas de altura causadas por
 * teclado virtual o barras colapsables del navegador.
 */
export function subscribeToDeviceChanges(onChange: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  const cleanups: Array<() => void> = [];

  let lastViewport: ViewportChangeSnapshot = {
    width: window.innerWidth,
    height: window.innerHeight,
    orientationAngle: getSafeOrientationAngle()
  };

  if (typeof window.matchMedia === 'function') {
    const queries = [
      '(prefers-reduced-motion: reduce)',
      '(pointer: fine)',
      '(pointer: coarse)',
      '(hover: hover)'
    ];
    for (const q of queries) {
      try {
        const mql = window.matchMedia(q);
        const handler = () => onChange();
        if (typeof mql.addEventListener === 'function') {
          mql.addEventListener('change', handler);
          cleanups.push(() => mql.removeEventListener('change', handler));
        } else if (typeof mql.addListener === 'function') {
          mql.addListener(handler);
          cleanups.push(() => mql.removeListener(handler));
        }
      } catch {
        // Ignorar consultas no soportadas
      }
    }
  }

  let resizeTimer: ReturnType<typeof setTimeout> | null = null;
  const evaluateViewportChange = () => {
    const nextViewport: ViewportChangeSnapshot = {
      width: window.innerWidth,
      height: window.innerHeight,
      orientationAngle: getSafeOrientationAngle()
    };

    if (shouldReEvaluateOnViewportChange(lastViewport, nextViewport)) {
      lastViewport = nextViewport;
      onChange();
    } else {
      // Actualizamos solo la referencia de altura sin recalificar para evitar trabajo por teclado virtual
      lastViewport = {
        ...lastViewport,
        height: nextViewport.height
      };
    }
  };

  const handleResize = () => {
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    resizeTimer = setTimeout(evaluateViewportChange, 180);
  };

  window.addEventListener('resize', handleResize, { passive: true });
  window.addEventListener('orientationchange', handleResize, { passive: true });
  cleanups.push(() => {
    if (resizeTimer !== null) clearTimeout(resizeTimer);
    window.removeEventListener('resize', handleResize);
    window.removeEventListener('orientationchange', handleResize);
  });

  return () => {
    cleanups.forEach((fn) => fn());
  };
}

/**
 * Limpia el caché del sondeo WebGL interno (uso exclusivo en pruebas unitarias).
 */
export function resetWebGLProbeCacheForTest(): void {
  cachedBrowserWebGLProbe = null;
}
