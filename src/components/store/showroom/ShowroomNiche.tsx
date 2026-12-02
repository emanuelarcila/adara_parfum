import React from 'react';
import { Plus } from 'lucide-react';
import { Product } from '../../../types';
import { getProductCommercialSummary } from '../../../services/productCatalogService';
import { ProductImage } from '../../common/ProductImage';
import {
  buildShowroomLightingVariables,
  FragranceAtmosphereTokens,
  ShowroomVisualProfile
} from './showroomAtmosphere';

export type ProductCommercialSummary = ReturnType<typeof getProductCommercialSummary>;

interface ShowroomNicheProps {
  product: Product;
  summary: ProductCommercialSummary;
  atmosphere: FragranceAtmosphereTokens;
  visual: ShowroomVisualProfile;
  revealDelayMs: number;
  shouldAnimateReveal: boolean;
  onInspect: (product: Product) => void;
  onAcquireDirect: (product: Product) => void;
}

/**
 * Nicho arquitectónico individual para exhibir una fragancia de ADARA PARFUM.
 *
 * @remarks
 * Presenta cada creación dentro de una cámara vertical de basalto oscuro con luz
 * cenital individual, halo sutil acorde a su familia olfativa, pedestal metálico y
 * placa museográfica tipográfica, adaptando sus capas gráficas al perfil AAEE vigente.
 */
export const ShowroomNiche: React.FC<ShowroomNicheProps> = ({
  product,
  summary,
  atmosphere,
  visual,
  revealDelayMs,
  shouldAnimateReveal,
  onInspect,
  onAcquireDirect
}) => {
  const { hasVariants, isPriced, isAvailable, canPurchase, priceDisplay } = summary;
  const isBasic = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC';

  const lightingVars = buildShowroomLightingVariables(atmosphere, visual);
  const volumeLabel = hasVariants
    ? product.variants!.map((v) => v.volume).join(' · ')
    : product.volume;

  const badgeSurface = isBasic ? '#0b0b0a' : 'rgba(11, 11, 10, 0.84)';
  const soldOutSurface = isBasic ? '#171714' : 'rgba(23, 23, 20, 0.92)';

  const handleInspect = () => onInspect(product);

  return (
    <article
      className={`adara-showroom-niche ${visual.nicheModifierClassName}${
        shouldAnimateReveal ? ' adara-showroom-reveal' : ''
      }`}
      style={{
        ...(lightingVars as React.CSSProperties),
        ...(shouldAnimateReveal && revealDelayMs > 0
          ? { animationDelay: `${revealDelayMs}ms` }
          : undefined)
      }}
    >
      {/* Cámara arquitectónica empotrada con iluminación cenital y pedestal */}
      <div
        className="adara-showroom-chamber"
        style={{
          transition: visual.nicheTransition
        }}
      >
        {/* Capas de luz ambiental condicionadas por AAEE */}
        {visual.useFragranceAmbientAura && (
          <div className="adara-showroom-aura" aria-hidden="true" />
        )}
        {visual.useCenitalSpotlight && (
          <div className="adara-showroom-spotlight" aria-hidden="true" />
        )}

        {/* Etiqueta superior discreta de familia e intensidad/disponibilidad */}
        <div
          className="adara-showroom-chamber-topbar"
          style={{
            position: 'absolute',
            top: '12px',
            left: '12px',
            right: '12px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '6px',
            zIndex: 4,
            pointerEvents: 'none'
          }}
        >
          {product.family ? (
            <span
              className="adara-showroom-family-tag"
              style={{
                padding: '3px 8px',
                backgroundColor: badgeSurface,
                border: '1px solid rgba(198, 161, 91, 0.2)',
                borderRadius: '2px',
                fontSize: '8.5px',
                textTransform: 'uppercase',
                letterSpacing: '0.11em',
                color: 'var(--color-gold)',
                fontWeight: 600,
                maxWidth: '74%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap'
              }}
            >
              {product.family}
            </span>
          ) : (
            <span />
          )}

          {!isAvailable ? (
            <span
              style={{
                padding: '3px 7px',
                backgroundColor: soldOutSurface,
                border: '1px solid rgba(255, 255, 255, 0.16)',
                borderRadius: '2px',
                fontSize: '8.5px',
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                color: 'var(--color-text-secondary)',
                fontWeight: 600
              }}
            >
              Agotado
            </span>
          ) : typeof product.intensity === 'number' && product.intensity > 0 ? (
            <span
              className="adara-showroom-intensity"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
                padding: '4px 6px',
                backgroundColor: badgeSurface,
                borderRadius: '2px'
              }}
              aria-label={`Intensidad ${product.intensity} de 5`}
              title={`Intensidad: ${product.intensity}/5`}
            >
              {[1, 2, 3, 4, 5].map((lvl) => (
                <span
                  key={lvl}
                  aria-hidden="true"
                  style={{
                    width: '4px',
                    height: '4px',
                    borderRadius: '50%',
                    backgroundColor:
                      lvl <= (product.intensity || 0) ? 'var(--color-gold)' : 'var(--color-border)'
                  }}
                />
              ))}
            </span>
          ) : null}
        </div>

        {/* Disparador principal accesible que envuelve la pieza fotográfica */}
        <button
          type="button"
          onClick={handleInspect}
          className="adara-showroom-specimen-trigger"
          data-cursor="EXHIBIR"
          aria-label={`Explorar ${product.name}`}
        >
          <div className="adara-showroom-specimen">
            <ProductImage
              product={product}
              loading="eager"
              imgClassName="adara-showroom-specimen-image"
              fallbackSize="card"
              imgStyle={{
                transition: visual.imageTransition,
                willChange: visual.useScrollReveal ? 'transform' : 'auto'
              }}
            />
            <div className="adara-showroom-vignette" aria-hidden="true" />

            {volumeLabel && (
              <span
                style={{
                  position: 'absolute',
                  bottom: '12px',
                  left: '14px',
                  right: '14px',
                  zIndex: 3,
                  fontSize: '9.5px',
                  letterSpacing: '0.14em',
                  color: 'var(--color-text-secondary)',
                  textTransform: 'uppercase',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis'
                }}
              >
                {volumeLabel}
              </span>
            )}
          </div>
        </button>

        {/* Repisa horizontal y reflejo controlado del pedestal */}
        <div className="adara-showroom-pedestal" aria-hidden="true" />
        {visual.usePedestalReflection && (
          <div className="adara-showroom-reflection" aria-hidden="true" />
        )}
      </div>

      {/* Placa museográfica inferior */}
      <div className="adara-showroom-placard">
        <p
          style={{
            fontSize: '11px',
            color: 'var(--color-gold-deep)',
            fontStyle: 'italic',
            margin: 0,
            lineHeight: 1.35,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }}
        >
          {product.subtitle || (product.brand ? `Casa ${product.brand}` : 'ADARA PARFUM')}
        </p>

        <h3 style={{ margin: 0 }}>
          <button
            type="button"
            onClick={handleInspect}
            data-cursor="DETALLE"
            className="adara-showroom-title-btn"
            style={{
              transition: visual.buttonTransition
            }}
          >
            {product.name}
          </button>
        </h3>

        <div className="adara-showroom-placard-footer">
          <div>
            <span
              style={{
                display: 'block',
                fontSize: '9px',
                textTransform: 'uppercase',
                letterSpacing: '0.14em',
                color: '#9a9389'
              }}
            >
              {isPriced ? 'Precio COP' : 'Cotización'}
            </span>
            <p
              style={{
                fontSize: isPriced ? '15.5px' : '12.5px',
                fontWeight: 600,
                color: isPriced ? 'var(--color-ivory)' : 'var(--color-gold-light)',
                margin: 0,
                whiteSpace: 'nowrap'
              }}
            >
              {priceDisplay}
            </p>
          </div>

          <div className="adara-showroom-actions">
            <button
              type="button"
              onClick={handleInspect}
              data-cursor="DETALLE"
              className="adara-showroom-btn-explore"
              aria-label={`Ver detalles de ${product.name}`}
              style={{ transition: visual.buttonTransition }}
            >
              {canPurchase && hasVariants ? 'Elegir' : 'Explorar'}
            </button>

            {canPurchase && !hasVariants && (
              <button
                type="button"
                onClick={() => onAcquireDirect(product)}
                data-cursor="AÑADIR"
                className="adara-showroom-btn-acquire"
                aria-label={`Añadir ${product.name} a la bolsa`}
                title="Añadir a la bolsa de compra"
                style={{ transition: visual.buttonTransition }}
              >
                <Plus size={13} aria-hidden="true" />
                <span>Añadir</span>
              </button>
            )}

            {!canPurchase && (
              <span
                style={{
                  fontSize: '9.5px',
                  textTransform: 'uppercase',
                  letterSpacing: '0.1em',
                  color: '#9a9389',
                  padding: '0 4px',
                  whiteSpace: 'nowrap'
                }}
              >
                {!isPriced ? 'Consulta' : 'Agotado'}
              </span>
            )}
          </div>
        </div>
      </div>
    </article>
  );
};
