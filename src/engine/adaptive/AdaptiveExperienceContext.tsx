/**
 * ADARA PARFUM — Adaptive Experience Engine: Contexto React y Hooks Tipados
 *
 * @remarks
 * Provee una interfaz declarativa y centralizada para consultar el perfil activo,
 * los límites de complejidad gráfica y permisos de animaciones/partículas desde
 * cualquier componente React sin repetir lógica de detección.
 */

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  AdaptiveExperienceManager,
  adaptiveExperienceManager
} from './AdaptiveExperienceManager';
import {
  AdaptiveExperienceState,
  AdaptiveProfileId,
  AnimationCategory,
  DeviceCapabilities,
  GraphicComplexityLimits
} from './types';

export interface AdaptiveExperienceContextValue {
  /** Estado completo y reactivo del motor */
  state: AdaptiveExperienceState;
  /** Perfil activo actual (`BASIC`, `BALANCED`, `ADVANCED`) */
  profile: AdaptiveProfileId;
  /** Verdadero cuando la evaluación inicial y observadores están listos */
  isReady: boolean;
  /** Verdadero en escritorio cuando el motor preserva intacto el comportamiento original */
  desktopPassthrough: boolean;
  /** Capacidades detectadas del dispositivo */
  capabilities: DeviceCapabilities;
  /** Límites efectivos de complejidad gráfica */
  limits: GraphicComplexityLimits;
  /** Consulta si la categoría de animación está permitida */
  isAnimationAllowed: (category?: AnimationCategory) => boolean;
  /** Consulta si pueden habilitarse partículas */
  canUseParticles: () => boolean;
  /** Consulta si pueden habilitarse efectos de profundidad */
  canUseDepthEffects: () => boolean;
  /** Consulta si pueden habilitarse transparencias multicapa */
  canUseTransparencies: () => boolean;
  /** Obtiene una copia tipada de los límites de complejidad gráfica */
  getComplexityLimits: () => GraphicComplexityLimits;
}

const AdaptiveExperienceContext = createContext<AdaptiveExperienceContextValue | null>(null);

export interface AdaptiveExperienceProviderProps {
  children: React.ReactNode;
  /** Instancia opcional del gestor (por defecto usa la instancia compartida global) */
  manager?: AdaptiveExperienceManager;
  /**
   * Esqueleto opcional para entornos que decidan diferir vistas móviles durante inicialización.
   * En escritorio o por defecto el contenido se muestra de forma inmediata sin bloqueos.
   */
  skeletonFallback?: React.ReactNode;
}

/**
 * Envuelve la aplicación para ejecutar la detección ligera en paralelo al arranque inicial
 * y exponer el estado adaptativo sin bloquear la pintura de escritorio ni introducir benchmarks pesados.
 */
export const AdaptiveExperienceProvider: React.FC<AdaptiveExperienceProviderProps> = ({
  children,
  manager = adaptiveExperienceManager,
  skeletonFallback
}) => {
  const [state, setState] = useState<AdaptiveExperienceState>(() => manager.getState());

  useEffect(() => {
    const unsubscribe = manager.subscribe((nextState) => {
      setState(nextState);
    });

    const readyState = manager.initialize();
    setState(readyState);

    return () => {
      unsubscribe();
      manager.dispose();
    };
  }, [manager]);

  const contextValue = useMemo<AdaptiveExperienceContextValue>(() => {
    const { limits } = state;

    return {
      state,
      profile: state.activeProfile,
      isReady: state.status === 'ready',
      desktopPassthrough: state.desktopPassthrough,
      capabilities: state.capabilities,
      limits,
      isAnimationAllowed: (category: AnimationCategory = 'essential') => {
        if (category === 'essential') return limits.allowEssentialAnimations;
        if (category === 'moderate') {
          return limits.allowCinematicAnimations || limits.transitionComplexity === 'moderate';
        }
        return limits.allowCinematicAnimations;
      },
      canUseParticles: () => limits.allowParticles,
      canUseDepthEffects: () => limits.allowDepthEffects,
      canUseTransparencies: () => limits.allowTransparencies,
      getComplexityLimits: () => ({ ...limits })
    };
  }, [state]);

  // En escritorio o sin skeleton explícito, renderizado inmediato sin espera alguna
  if (!state.desktopPassthrough && state.status === 'initializing' && skeletonFallback) {
    return (
      <AdaptiveExperienceContext.Provider value={contextValue}>
        {skeletonFallback}
      </AdaptiveExperienceContext.Provider>
    );
  }

  return (
    <AdaptiveExperienceContext.Provider value={contextValue}>
      {children}
    </AdaptiveExperienceContext.Provider>
  );
};

/**
 * Hook principal para acceder a las capacidades, perfil y permisos del ADARA Adaptive Experience Engine.
 * Si se invoca fuera del provider, devuelve de forma segura el estado actual del gestor global.
 */
export function useAdaptiveExperience(): AdaptiveExperienceContextValue {
  const ctx = useContext(AdaptiveExperienceContext);
  if (ctx) {
    return ctx;
  }

  const fallbackState = adaptiveExperienceManager.getState();
  const { limits } = fallbackState;

  return {
    state: fallbackState,
    profile: fallbackState.activeProfile,
    isReady: fallbackState.status === 'ready',
    desktopPassthrough: fallbackState.desktopPassthrough,
    capabilities: fallbackState.capabilities,
    limits,
    isAnimationAllowed: (category: AnimationCategory = 'essential') =>
      adaptiveExperienceManager.isAnimationAllowed(category),
    canUseParticles: () => adaptiveExperienceManager.canUseParticles(),
    canUseDepthEffects: () => adaptiveExperienceManager.canUseDepthEffects(),
    canUseTransparencies: () => adaptiveExperienceManager.canUseTransparencies(),
    getComplexityLimits: () => adaptiveExperienceManager.getComplexityLimits()
  };
}

/** Atajo tipado para consultar únicamente el identificador de perfil activo. */
export function useAdaptiveProfile(): AdaptiveProfileId {
  return useAdaptiveExperience().profile;
}

/** Atajo tipado para consultar directamente los límites gráficos efectivos. */
export function useAdaptiveLimits(): GraphicComplexityLimits {
  return useAdaptiveExperience().limits;
}
