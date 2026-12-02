/**
 * ADARA PARFUM — Adaptive Experience Engine: Clasificador Conservador de Perfiles
 *
 * @remarks
 * Determina el perfil inicial (`BASIC`, `BALANCED`, `ADVANCED`) de forma conservadora:
 * - Si el entorno es de escritorio (`isDesktop === true`), activa `desktopPassthrough: true`
 *   para dejar intactos el diseño, animaciones, transiciones y escena 3D actuales.
 * - En móviles y tabletas, nunca asigna `ADVANCED` ante incertidumbre o ausencia de
 *   indicadores clave (`deviceMemory`, `hardwareConcurrency`, WebGL2 por hardware).
 * - Los valores de memoria y núcleos se ponderan como heurísticas de respaldo y nunca
 *   como garantías absolutas de fluidez.
 */

import {
  AdaptiveProfile,
  AdaptiveProfileId,
  DeviceCapabilities,
  GraphicComplexityLimits
} from './types';

/**
 * Configuraciones base inmutables de complejidad gráfica por perfil.
 */
export const PROFILE_PRESETS: Record<AdaptiveProfileId, Omit<AdaptiveProfile, 'desktopPassthrough' | 'reasons'>> = {
  BASIC: {
    id: 'BASIC',
    label: 'Básico · Fluidez Esencial',
    limits: {
      maxParticles: 0,
      maxPixelRatio: 1.0,
      targetFps: 30,
      antialias: false,
      allowDepthEffects: false,
      allowTransparencies: false,
      allowParticles: false,
      allowCinematicAnimations: false,
      allowEssentialAnimations: true,
      transitionComplexity: 'minimal',
      webglMode: 'disabled'
    }
  },
  BALANCED: {
    id: 'BALANCED',
    label: 'Equilibrado · Optimizado',
    limits: {
      maxParticles: 40,
      maxPixelRatio: 1.5,
      targetFps: 60,
      antialias: true,
      allowDepthEffects: false,
      allowTransparencies: false,
      allowParticles: true,
      allowCinematicAnimations: false,
      allowEssentialAnimations: true,
      transitionComplexity: 'moderate',
      webglMode: 'lightweight'
    }
  },
  ADVANCED: {
    id: 'ADVANCED',
    label: 'Avanzado · Alta Fidelidad',
    limits: {
      maxParticles: 75,
      maxPixelRatio: 1.75,
      targetFps: 60,
      antialias: true,
      allowDepthEffects: true,
      allowTransparencies: true,
      allowParticles: true,
      allowCinematicAnimations: true,
      allowEssentialAnimations: true,
      transitionComplexity: 'cinematic',
      webglMode: 'full'
    }
  }
};

/**
 * Límite preservado para entorno de escritorio (sin alterar el comportamiento original actual).
 */
const DESKTOP_PASSTHROUGH_LIMITS: GraphicComplexityLimits = {
  maxParticles: 130,
  maxPixelRatio: 1.75,
  targetFps: 60,
  antialias: true,
  allowDepthEffects: true,
  allowTransparencies: true,
  allowParticles: true,
  allowCinematicAnimations: true,
  allowEssentialAnimations: true,
  transitionComplexity: 'cinematic',
  webglMode: 'full'
};

/**
 * Clasifica de forma determinística y conservadora las capacidades detectadas en un perfil inicial.
 */
export function classifyDeviceProfile(capabilities: DeviceCapabilities): AdaptiveProfile {
  const reasons: string[] = [];

  // =========================================================================
  // SEPARACIÓN ABSOLUTA DE ESCRITORIO
  // =========================================================================
  if (capabilities.isDesktop) {
    reasons.push(
      'Entorno de escritorio detectado: passthrough completo preservando diseño, estilos y Hero 3D originales sin modificaciones.'
    );
    if (capabilities.prefersReducedMotion) {
      reasons.push('Preferencia prefers-reduced-motion detectada (respetada de forma nativa por CSS y Hero actuales).');
    }
    return {
      id: 'ADVANCED',
      label: 'Escritorio · Passthrough Original',
      desktopPassthrough: true,
      limits: { ...DESKTOP_PASSTHROUGH_LIMITS },
      reasons
    };
  }

  // =========================================================================
  // REGLAS CONSERVADORAS PARA MÓVILES Y TABLETAS
  // =========================================================================

  // 1. Restricciones duras de accesibilidad, ahorro de datos o red muy lenta -> BASIC
  if (capabilities.prefersReducedMotion) {
    reasons.push('Accesibilidad: prefers-reduced-motion activo -> perfil BASIC (animaciones esenciales).');
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  if (capabilities.saveDataEnabled) {
    reasons.push('Red: modo ahorro de datos (Save-Data) activo -> perfil BASIC.');
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  if (capabilities.connectionType === 'slow-2g' || capabilities.connectionType === '2g') {
    reasons.push(`Red muy restringida (${capabilities.connectionType}) -> perfil BASIC.`);
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  // 2. Capacidad gráfica WebGL / aceleración GPU -> sin WebGL o renderizador por software -> BASIC
  if (capabilities.webglLevel === 'none') {
    reasons.push('Gráficos: WebGL no disponible -> perfil BASIC sin efectos costosos.');
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  if (capabilities.gpuAcceleration === 'software') {
    reasons.push(
      `Gráficos: aceleración por software o advertencia severa (${capabilities.webglRendererHint || 'software'}) -> perfil BASIC.`
    );
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  // 3. Indicadores orientativos bajos de memoria o CPU -> BASIC conservador
  if (capabilities.estimatedMemoryGB !== null && capabilities.estimatedMemoryGB <= 2) {
    reasons.push(`Memoria orientativa baja (${capabilities.estimatedMemoryGB} GB <= 2 GB) -> perfil BASIC.`);
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  if (capabilities.logicalCores !== null && capabilities.logicalCores <= 2) {
    reasons.push(`Núcleos lógicos limitados (${capabilities.logicalCores} <= 2) -> perfil BASIC.`);
    return {
      ...PROFILE_PRESETS.BASIC,
      desktopPassthrough: false,
      limits: { ...PROFILE_PRESETS.BASIC.limits },
      reasons
    };
  }

  // 4. Compuerta estricta para ADVANCED en móvil/tableta:
  // Ante ausencia de APIs clave o dudas sobre GPU/red/hardware, NO promociona a ADVANCED.
  const hasHighMemory = capabilities.estimatedMemoryGB !== null && capabilities.estimatedMemoryGB >= 6;
  const hasHighCores = capabilities.logicalCores !== null && capabilities.logicalCores >= 6;
  // Si el sondeo WebGL fue requerido y ejecutado (`webglContextVerified === true`), exigir hardware confirmado.
  // Si ninguna funcionalidad requirió contexto WebGL (`webglContextVerified === false`), basta API WebGL2 + hardware alto.
  const hasAcceptableWebGL =
    capabilities.webglLevel === 'webgl2' &&
    (capabilities.webglContextVerified ? capabilities.gpuAcceleration === 'hardware' : true);
  const isNetworkAcceptable = capabilities.connectionType !== '3g';

  if (hasAcceptableWebGL && hasHighMemory && hasHighCores && isNetworkAcceptable) {
    reasons.push(
      `Capacidades móviles elevadas confirmadas (${
        capabilities.webglContextVerified ? 'WebGL2 hardware' : 'API WebGL2'
      }, ~${capabilities.estimatedMemoryGB} GB, ${capabilities.logicalCores} núcleos) -> perfil ADVANCED.`
    );
    return {
      ...PROFILE_PRESETS.ADVANCED,
      desktopPassthrough: false,
      limits: {
        ...PROFILE_PRESETS.ADVANCED.limits,
        maxParticles: capabilities.deviceType === 'tablet' ? 75 : 55
      },
      reasons
    };
  }

  // 5. Clasificación conservadora intermedia -> BALANCED
  if (capabilities.estimatedMemoryGB === null || capabilities.logicalCores === null) {
    reasons.push(
      'APIs de hardware parcialmente ausentes (deviceMemory o hardwareConcurrency): clasificación conservadora en BALANCED para evitar sobrecarga.'
    );
  } else if (capabilities.connectionType === '3g') {
    reasons.push('Red 3G detectada: se limita a BALANCED conservador.');
  } else if (capabilities.gpuAcceleration === 'unknown' || capabilities.webglLevel === 'webgl1') {
    reasons.push(`Capacidad gráfica moderada (${capabilities.webglLevel}, GPU ${capabilities.gpuAcceleration}) -> perfil BALANCED.`);
  } else {
    reasons.push(
      `Hardware móvil de gama media (~${capabilities.estimatedMemoryGB} GB, ${capabilities.logicalCores} núcleos, ${capabilities.webglLevel}) -> perfil BALANCED.`
    );
  }

  return {
    ...PROFILE_PRESETS.BALANCED,
    desktopPassthrough: false,
    limits: {
      ...PROFILE_PRESETS.BALANCED.limits,
      maxParticles: capabilities.deviceType === 'tablet' ? 48 : 30
    },
    reasons
  };
}

/**
 * Aplica degradación escalonada sobre el perfil base sin alterar el entorno de escritorio.
 *
 * - Nivel 0: Perfil base completo.
 * - Nivel 1: Desactiva primero efectos secundarios (partículas, profundidad y transparencias)
 *            conservando transiciones moderadas/esenciales.
 * - Nivel 2: Descenso completo a límites `BASIC` manteniendo animaciones esenciales.
 */
export function resolveEffectiveProfile(
  baseProfile: AdaptiveProfile,
  degradationLevel: 0 | 1 | 2
): { activeProfile: AdaptiveProfileId; limits: GraphicComplexityLimits } {
  if (baseProfile.desktopPassthrough || degradationLevel === 0) {
    return {
      activeProfile: baseProfile.id,
      limits: { ...baseProfile.limits }
    };
  }

  if (baseProfile.id === 'BASIC' || degradationLevel === 2) {
    return {
      activeProfile: 'BASIC',
      limits: { ...PROFILE_PRESETS.BASIC.limits }
    };
  }

  // Degradación Nivel 1: apaga primero efectos secundarios costosos antes de bajar transiciones esenciales
  return {
    activeProfile: 'BALANCED',
    limits: {
      ...baseProfile.limits,
      maxParticles: 0,
      maxPixelRatio: Math.min(baseProfile.limits.maxPixelRatio, 1.25),
      antialias: false,
      allowParticles: false,
      allowDepthEffects: false,
      allowTransparencies: false,
      allowCinematicAnimations: false,
      allowEssentialAnimations: true,
      transitionComplexity: 'moderate',
      webglMode: 'lightweight'
    }
  };
}
