import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Heart } from 'lucide-react';
import { Product, ShowroomOriginRect, isPricedVariant } from '../../../types';
import { formatCOP } from '../../../data/mockData';
import {
  getProductCommercialSummary,
  getVisibleProductVariants,
  resolveDefaultSelectableVariant
} from '../../../services/productCatalogService';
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
  /** True si esta fragancia forma parte de los favoritos guardados por el usuario. */
  isFavorite?: boolean;
  /** Alterna el guardado de la fragancia en favoritos sin abrir el modal de detalle. */
  onToggleFavorite?: (product: Product) => void;
  onInspect: (
    product: Product,
    originRect?: ShowroomOriginRect | null,
    initialVariantId?: string | null
  ) => void;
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
  isFavorite = false,
  onToggleFavorite,
  onInspect
}) => {
  const cavityRef = useRef<HTMLDivElement | null>(null);
  const sizeRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const visibleVariants = useMemo(() => getVisibleProductVariants(product), [product]);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    () => resolveDefaultSelectableVariant(product)?.id ?? null
  );

  useEffect(() => {
    if (visibleVariants.length === 0) {
      setSelectedVariantId(null);
      return;
    }
    setSelectedVariantId((current) => {
      if (current && visibleVariants.some((variant) => variant.id === current)) {
        return current;
      }
      return resolveDefaultSelectableVariant(product)?.id ?? visibleVariants[0].id;
    });
  }, [product, visibleVariants]);

  const activeVariant = useMemo(
    () => visibleVariants.find((variant) => variant.id === selectedVariantId) ?? null,
    [visibleVariants, selectedVariantId]
  );

  const isPriced = activeVariant ? isPricedVariant(activeVariant) : summary.isPriced;
  const isAvailable = activeVariant
    ? typeof activeVariant.stock === 'number' &&
      activeVariant.stock > 0 &&
      activeVariant.status === 'active'
    : summary.isAvailable;
  const activePriceText = activeVariant
    ? isPriced
      ? formatCOP(activeVariant.priceCOP!)
      : 'Bajo consulta'
    : summary.priceDisplay;

  const lightingVars = buildShowroomLightingVariables(atmosphere, visual);
  const { leading, accent } = splitEditorialAccentTitle(product.name);

  const metaLine = !isAvailable ? `${activePriceText} · Agotado` : activePriceText;
  const accessibleLabel = `Explorar ${product.name}${
    activeVariant ? ` (${activeVariant.volume})` : ''
  }${product.family ? `, familia ${product.family}` : ''}, ${metaLine}`;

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
    onInspect(product, originRect, activeVariant?.id ?? null);
  };

  const handleSizeKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (visibleVariants.length <= 1) return;
    let nextIndex = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIndex = (index + 1) % visibleVariants.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIndex = (index - 1 + visibleVariants.length) % visibleVariants.length;
    }
    if (nextIndex >= 0) {
      event.preventDefault();
      const target = visibleVariants[nextIndex];
      setSelectedVariantId(target.id);
      sizeRefs.current[nextIndex]?.focus();
    }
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

      {visibleVariants.length > 0 && (
        <div
          className="adara-showroom-card-sizes"
          role="radiogroup"
          aria-label={`Tamaños disponibles para ${product.name}`}
        >
          {visibleVariants.map((variant, index) => {
            const isSelected = variant.id === activeVariant?.id;
            const variantPriced = isPricedVariant(variant);
            const variantAvailable =
              typeof variant.stock === 'number' && variant.stock > 0 && variant.status === 'active';

            return (
              <button
                key={variant.id}
                ref={(el) => {
                  sizeRefs.current[index] = el;
                }}
                type="button"
                role="radio"
                aria-checked={isSelected}
                aria-label={`${product.name} ${variant.volume}${
                  variantPriced ? `, ${formatCOP(variant.priceCOP!)}` : ', Bajo consulta'
                }${!variantAvailable ? ' (Agotado)' : ''}`}
                onClick={() => setSelectedVariantId(variant.id)}
                onKeyDown={(e) => handleSizeKeyDown(e, index)}
                className={`adara-showroom-card-size-btn${
                  isSelected ? ' is-selected' : ''
                }${!variantAvailable ? ' is-sold-out' : ''}`}
              >
                {variant.volume}
              </button>
            );
          })}
        </div>
      )}

      {onToggleFavorite && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite(product);
          }}
          className={`adara-card-fav-btn${isFavorite ? ' is-active' : ''}`}
          aria-pressed={isFavorite}
          aria-label={isFavorite ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`}
          data-testid={`card-fav-${product.id}`}
        >
          <Heart
            size={15}
            fill={isFavorite ? 'var(--color-gold)' : 'none'}
            color={isFavorite ? 'var(--color-gold)' : 'currentColor'}
            aria-hidden="true"
          />
        </button>
      )}
    </article>
  );
};
