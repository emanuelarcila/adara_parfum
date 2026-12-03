import React, { useRef } from 'react';
import { Product, ShowroomOriginRect } from '../../../types';
import { getProductCommercialSummary } from '../../../services/productCatalogService';
import {
  buildShowroomLightingVariables,
  FragranceAtmosphereTokens,
  ShowroomVisualProfile,
  splitEditorialAccentTitle
} from './showroomAtmosphere';
import { ShowroomFragranceFrame } from './ShowroomFragranceFrame';

export type ProductCommercialSummary = ReturnType<typeof getProductCommercialSummary>;

interface ShowroomNicheProps {
  product: Product;
  summary: ProductCommercialSummary;
  atmosphere: FragranceAtmosphereTokens;
  visual: ShowroomVisualProfile;
  revealDelayMs: number;
  shouldAnimateReveal: boolean;
  /** True cuando esta tarjeta es el origen actualmente expandido hacia el escenario de detalle. */
  isActiveOrigin?: boolean;
  /** True cuando otro perfume está abierto y esta tarjeta retrocede a segundo plano. */
  isDimmedBackground?: boolean;
  onInspect: (product: Product, originRect?: ShowroomOriginRect | null) => void;
}

/**
 * Nicho arquitectónico empotrado en basalto para exhibir una fragancia individual
 * dentro de la sala abierta de una especialidad.
 *
 * @remarks
 * Comparte la arquitectura {@link ShowroomBasaltCavity} con el escenario de detalle,
 * captura sus coordenadas al pulsar para expandir el empotrado mediante FLIP y retrocede
 * suavemente al segundo plano cuando otro frasco está abierto.
 */
export const ShowroomNiche: React.FC<ShowroomNicheProps> = ({
  product,
  summary,
  atmosphere,
  visual,
  revealDelayMs,
  shouldAnimateReveal,
  isActiveOrigin = false,
  isDimmedBackground = false,
  onInspect
}) => {
  const cavityRef = useRef<HTMLDivElement | null>(null);
  const { isPriced, isAvailable, priceDisplay } = summary;
  const lightingVars = buildShowroomLightingVariables(atmosphere, visual);
  const { leading, accent } = splitEditorialAccentTitle(product.name);

  const metaLine = !isAvailable ? `${priceDisplay} · Agotado` : priceDisplay;
  const accessibleLabel = `Explorar ${product.name}${
    product.family ? `, familia ${product.family}` : ''
  }, ${metaLine}`;

  const handleActivate = () => {
    const rect = cavityRef.current?.getBoundingClientRect();
    const originRect: ShowroomOriginRect | null = rect
      ? {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height
        }
      : null;
    onInspect(product, originRect);
  };

  return (
    <article
      className={`adara-showroom-niche ${visual.nicheModifierClassName}${
        shouldAnimateReveal ? ' adara-showroom-reveal' : ''
      }${isActiveOrigin ? ' adara-showroom-niche-origin-active' : ''}${
        isDimmedBackground ? ' adara-showroom-second-plane' : ''
      }`}
      style={{
        ...(lightingVars as React.CSSProperties),
        ...(shouldAnimateReveal && revealDelayMs > 0
          ? { animationDelay: `${revealDelayMs}ms` }
          : undefined)
      }}
    >
      <button
        type="button"
        onClick={handleActivate}
        className="adara-showroom-niche-trigger"
        data-cursor="EXHIBIR"
        aria-label={accessibleLabel}
      >
        <ShowroomFragranceFrame
          product={product}
          visual={visual}
          variant="gallery"
          fallbackSize="card"
          frameRef={cavityRef}
        />

        {/* Reflejo especular controlado sobre piso negro pulido */}
        {visual.usePedestalReflection && (
          <div className="adara-showroom-floor-reflection" aria-hidden="true" />
        )}

        {/* Placa tipográfica discreta directamente sobre el zócalo de piedra */}
        <div className="adara-showroom-caption">
          <h3 className="adara-showroom-caption-title">
            {leading}
            {accent && (
              <>
                {' '}
                <em style={{ fontStyle: 'italic', color: 'var(--color-gold-light)' }}>{accent}</em>
              </>
            )}
          </h3>
          <p
            className="adara-showroom-caption-meta"
            style={{
              color: !isAvailable ? '#8e887f' : isPriced ? '#9a9389' : 'var(--color-gold-deep)'
            }}
          >
            {metaLine}
          </p>
        </div>
      </button>
    </article>
  );
};
