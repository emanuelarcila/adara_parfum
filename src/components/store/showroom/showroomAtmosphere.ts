/**
 * ADARA PARFUM — Showroom Arquitectónico: Atmósfera Lumínica y Mapeo Visual AAEE
 *
 * @remarks
 * Fuente única para derivar el matiz lumínico discreto de cada fragancia y traducir
 * directamente el perfil y límites ya resueltos por el ADARA Adaptive Experience Engine
 * (`desktopPassthrough`, `profile`, `limits`) sin duplicar ni reevaluar detección de dispositivo.
 * Respeta la paleta oficial (`assets/DESIGN.md`): basalto oscuro y acentos minerales
 * contenidos, evitando neones o saturaciones artificiales.
 */

import { FragranceSpecialty, Product } from '../../../types';
import {
  AdaptiveProfileId,
  GraphicComplexityLimits,
  TransitionComplexity
} from '../../../engine/adaptive';
import { SHOWROOM_VAULT_IMAGES, resolveImageUrl } from '../../../data/mockData';

export interface ShowroomSpecialtyDescriptor {
  id: FragranceSpecialty;
  numeral: string;
  eyebrow: string;
  title: string;
  tagline: string;
  vaultImageUrl: string;
  atmosphere: FragranceAtmosphereTokens;
}

export type FragranceToneId =
  | 'obsidian-gold'
  | 'amber-champagne'
  | 'crimson-velvet'
  | 'smoked-copper'
  | 'mineral-cedar';

export interface FragranceAtmosphereTokens {
  /** Identificador semántico de la atmósfera tonal asignada al nicho. */
  toneId: FragranceToneId;
  /** Canal RGB para la luz cenital descendente sobre el frasco. */
  spotlightRgb: string;
  /** Canal RGB para el halo ambiental sutil que acompaña a la fragancia. */
  ambientRgb: string;
  /** Color hexadecimal sutil para filigranas de foco y pedestal. */
  accentHex: string;
}

export interface ShowroomVisualProfileInput {
  /** Perfil ya resuelto por el AAEE. */
  profile: AdaptiveProfileId;
  /** Indicador passthrough de escritorio resuelto por el AAEE. */
  desktopPassthrough: boolean;
  /** Límites efectivos de complejidad gráfica emitidos por el AAEE. */
  limits: GraphicComplexityLimits;
}

export interface ShowroomVisualProfile {
  /** Perfil AAEE fuente sin reclasificación secundaria. */
  sourceProfile: AdaptiveProfileId;
  /** Verdadero en escritorio protegido por passthrough. */
  desktopPassthrough: boolean;
  /** Complejidad de transición heredada de `limits.transitionComplexity`. */
  transitionComplexity: TransitionComplexity;
  stageClassName: string;
  nicheModifierClassName: string;
  toolbarModifierClassName: string;
  modalModifierClassName: string;
  useBasaltNoiseTexture: boolean;
  useCenitalSpotlight: boolean;
  useFragranceAmbientAura: boolean;
  usePedestalReflection: boolean;
  useScrollReveal: boolean;
  useBackdropBlur: boolean;
  maxRevealStaggerMs: number;
  hoverZoomScale: number;
  nicheTransition: string;
  imageTransition: string;
  pillTransition: string;
  buttonTransition: string;
  spotlightOpacityIdle: number;
  spotlightOpacityHover: number;
  ambientOpacityIdle: number;
  ambientOpacityHover: number;
}

const OBSIDIAN_GOLD_ATMOSPHERE: FragranceAtmosphereTokens = {
  toneId: 'obsidian-gold',
  spotlightRgb: '226, 198, 146',
  ambientRgb: '188, 148, 84',
  accentHex: '#c6a15b'
};

const AMBER_CHAMPAGNE_ATMOSPHERE: FragranceAtmosphereTokens = {
  toneId: 'amber-champagne',
  spotlightRgb: '232, 188, 126',
  ambientRgb: '186, 118, 48',
  accentHex: '#d09b52'
};

const CRIMSON_VELVET_ATMOSPHERE: FragranceAtmosphereTokens = {
  toneId: 'crimson-velvet',
  spotlightRgb: '234, 202, 196',
  ambientRgb: '164, 96, 114',
  accentHex: '#c99890'
};

const SMOKED_COPPER_ATMOSPHERE: FragranceAtmosphereTokens = {
  toneId: 'smoked-copper',
  spotlightRgb: '222, 182, 144',
  ambientRgb: '148, 86, 52',
  accentHex: '#ba8356'
};

const MINERAL_CEDAR_ATMOSPHERE: FragranceAtmosphereTokens = {
  toneId: 'mineral-cedar',
  spotlightRgb: '226, 220, 208',
  ambientRgb: '148, 142, 128',
  accentHex: '#c6b99f'
};

const OFFICIAL_ATMOSPHERE_BY_ID: Record<string, FragranceAtmosphereTokens> = {
  'adara-oud-royal': OBSIDIAN_GOLD_ATMOSPHERE,
  'adara-rose-noire': CRIMSON_VELVET_ATMOSPHERE,
  'adara-ambre-imperial': AMBER_CHAMPAGNE_ATMOSPHERE,
  'adara-cuir-sauvage': SMOKED_COPPER_ATMOSPHERE,
  'adara-santal-blanc': MINERAL_CEDAR_ATMOSPHERE,
  'adara-vetiver-nocturne': {
    toneId: 'mineral-cedar',
    spotlightRgb: '206, 192, 160',
    ambientRgb: '126, 134, 114',
    accentHex: '#c2a66e'
  }
};

/**
 * Definición curatorial de las 3 bóvedas principales talladas en basalto negro.
 */
export const SHOWROOM_SPECIALTY_VAULTS: ReadonlyArray<ShowroomSpecialtyDescriptor> = [
  {
    id: 'Diseñador',
    numeral: '01',
    eyebrow: 'Alta Costura Contemporánea',
    title: 'Diseñador',
    tagline: 'Firmas icónicas, cortes precisos y estela refinada.',
    vaultImageUrl: resolveImageUrl(SHOWROOM_VAULT_IMAGES.Diseñador),
    atmosphere: MINERAL_CEDAR_ATMOSPHERE
  },
  {
    id: 'Árabes',
    numeral: '02',
    eyebrow: 'Oriente & Oud Imperial',
    title: 'Árabes',
    tagline: 'Resinas profundas, oud ahumado y maceración opulenta.',
    vaultImageUrl: resolveImageUrl(SHOWROOM_VAULT_IMAGES.Árabes),
    atmosphere: AMBER_CHAMPAGNE_ATMOSPHERE
  },
  {
    id: 'Nicho',
    numeral: '03',
    eyebrow: 'Perfumería de Autor',
    title: 'Nicho',
    tagline: 'Extractos de alta concentración y materias primas singulares.',
    vaultImageUrl: resolveImageUrl(SHOWROOM_VAULT_IMAGES.Nicho),
    atmosphere: CRIMSON_VELVET_ATMOSPHERE
  }
];

function normalizeTokenText(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Resuelve de manera pura y determinista los tokens de iluminación ambiental del nicho
 * según la creación y su familia olfativa real (tolera familias nuevas o campos nulos).
 */
export function resolveFragranceAtmosphere(
  product?: Pick<Product, 'id' | 'family' | 'name'> | null
): FragranceAtmosphereTokens {
  if (!product) {
    return OBSIDIAN_GOLD_ATMOSPHERE;
  }

  if (product.id && OFFICIAL_ATMOSPHERE_BY_ID[product.id]) {
    return OFFICIAL_ATMOSPHERE_BY_ID[product.id];
  }

  const familyNorm = normalizeTokenText(product.family);
  const nameNorm = normalizeTokenText(product.name);
  const combined = `${familyNorm} ${nameNorm}`;

  if (/(floral|rosa|rose|violet|iris|jazmin)/.test(combined)) {
    return CRIMSON_VELVET_ATMOSPHERE;
  }
  if (/(cuero|cuir|humo|tabaco|fougere|especiad)/.test(combined)) {
    return SMOKED_COPPER_ATMOSPHERE;
  }
  if (/(ambar|oriental|vainilla|resina|miel|oud)/.test(combined)) {
    return AMBER_CHAMPAGNE_ATMOSPHERE;
  }
  if (/(madera|amaderad|sandalo|santal|vetiver|cedro|acuat|citric|chipre)/.test(combined)) {
    return MINERAL_CEDAR_ATMOSPHERE;
  }

  return OBSIDIAN_GOLD_ATMOSPHERE;
}

const TRANSITION_PRESETS: Record<
  TransitionComplexity,
  Pick<
    ShowroomVisualProfile,
    'nicheTransition' | 'imageTransition' | 'pillTransition' | 'buttonTransition'
  >
> = {
  cinematic: {
    nicheTransition: 'border-color 0.45s var(--ease-cinematic), box-shadow 0.45s var(--ease-cinematic)',
    imageTransition: 'transform 0.65s var(--ease-cinematic)',
    pillTransition: 'color 0.25s ease, border-color 0.25s ease',
    buttonTransition: 'background-color 0.25s ease, border-color 0.25s ease, color 0.25s ease'
  },
  moderate: {
    nicheTransition: 'border-color 0.22s ease',
    imageTransition: 'transform 0.28s ease',
    pillTransition: 'color 0.18s ease, border-color 0.18s ease',
    buttonTransition: 'background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease'
  },
  minimal: {
    nicheTransition: 'none',
    imageTransition: 'none',
    pillTransition: 'none',
    buttonTransition: 'none'
  }
};

/**
 * Consume directamente el perfil y límites ya resueltos por el AAEE para configurar
 * los efectos arquitectónicos del Showroom sin crear un segundo clasificador de dispositivos.
 */
export function resolveShowroomVisualProfile(
  input: ShowroomVisualProfileInput
): ShowroomVisualProfile {
  const { profile, desktopPassthrough, limits } = input;

  const isBasic = !desktopPassthrough && profile === 'BASIC';
  const allowDepth = desktopPassthrough || limits.allowDepthEffects;
  const allowBlur = desktopPassthrough || limits.allowTransparencies;
  const allowCinematic = desktopPassthrough || limits.allowCinematicAnimations;
  const effectiveComplexity: TransitionComplexity = desktopPassthrough
    ? 'cinematic'
    : limits.transitionComplexity;
  const transitions = TRANSITION_PRESETS[effectiveComplexity];

  const stageModifier = isBasic
    ? 'adara-showroom-stage-basic'
    : allowDepth
    ? 'adara-showroom-stage-texture'
    : 'adara-showroom-stage-balanced';

  const nicheModifier = isBasic
    ? 'adara-showroom-niche-basic'
    : allowDepth
    ? 'adara-showroom-niche-high'
    : 'adara-showroom-niche-balanced';

  const toolbarModifier = isBasic
    ? 'adara-showroom-toolbar-basic'
    : allowBlur
    ? 'adara-showroom-toolbar-high'
    : 'adara-showroom-toolbar-balanced';

  const modalModifier = isBasic
    ? 'adara-showroom-modal-basic'
    : allowBlur && allowDepth
    ? 'adara-showroom-modal-high'
    : 'adara-showroom-modal-balanced';

  const hoverZoomScale = desktopPassthrough
    ? 1.03
    : allowCinematic
    ? 1.025
    : effectiveComplexity === 'moderate'
    ? 1.015
    : 1;

  return {
    sourceProfile: profile,
    desktopPassthrough,
    transitionComplexity: effectiveComplexity,
    stageClassName: `adara-showroom-stage ${stageModifier}`,
    nicheModifierClassName: nicheModifier,
    toolbarModifierClassName: toolbarModifier,
    modalModifierClassName: modalModifier,
    useBasaltNoiseTexture: allowDepth,
    useCenitalSpotlight: !isBasic,
    useFragranceAmbientAura: allowDepth,
    usePedestalReflection: allowDepth,
    useScrollReveal: allowCinematic,
    useBackdropBlur: allowBlur,
    maxRevealStaggerMs: allowCinematic ? 80 : 0,
    hoverZoomScale,
    ...transitions,
    spotlightOpacityIdle: isBasic ? 0 : allowDepth ? 0.22 : 0.14,
    spotlightOpacityHover: isBasic ? 0 : allowDepth ? 0.36 : 0.2,
    ambientOpacityIdle: allowDepth ? 0.14 : 0,
    ambientOpacityHover: allowDepth ? 0.24 : 0
  };
}

/**
 * Divide un título editorial en su tramo principal y su última palabra para acento itálico.
 */
export function splitEditorialAccentTitle(title: string): { leading: string; accent: string } {
  const clean = typeof title === 'string' ? title.trim() : '';
  if (!clean) return { leading: '', accent: '' };
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return { leading: clean, accent: '' };
  const accent = parts.pop() || '';
  return { leading: parts.join(' '), accent };
}

/**
 * Construye las variables CSS personalizadas de iluminación para un nicho o cámara de detalle.
 */
export function buildShowroomLightingVariables(
  atmosphere: FragranceAtmosphereTokens,
  visual: Pick<
    ShowroomVisualProfile,
    | 'spotlightOpacityIdle'
    | 'spotlightOpacityHover'
    | 'ambientOpacityIdle'
    | 'ambientOpacityHover'
    | 'hoverZoomScale'
  >
): Record<string, string> {
  return {
    '--niche-spotlight-rgb': atmosphere.spotlightRgb,
    '--niche-ambient-rgb': atmosphere.ambientRgb,
    '--niche-accent': atmosphere.accentHex,
    '--niche-spotlight-alpha': String(visual.spotlightOpacityIdle),
    '--niche-spotlight-alpha-hover': String(visual.spotlightOpacityHover),
    '--niche-ambient-alpha': String(visual.ambientOpacityIdle),
    '--niche-ambient-alpha-hover': String(visual.ambientOpacityHover),
    '--niche-hover-scale': String(visual.hoverZoomScale)
  };
}
