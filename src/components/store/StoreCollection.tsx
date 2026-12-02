import React, { useState, useMemo } from 'react';
import { Product } from '../../types';
import {
  CatalogSortOption,
  extractUniqueOlfactiveFamilies,
  getProductCommercialSummary,
  matchesProductSearch,
  sortCatalogProducts
} from '../../services/productCatalogService';
import { ProductImage } from '../common/ProductImage';
import { useAdaptiveExperience } from '../../engine/adaptive';
import { Eye, Plus, SlidersHorizontal } from 'lucide-react';

/**
 * Configuración visual preservada para escritorio y perfil móvil ADVANCED sin degradación.
 */
const FULL_COLLECTION_VISUAL = {
  toolbarClassName: 'liquid-glass collection-toolbar',
  cardClassName: 'liquid-glass-card collection-card',
  pillTransition: 'all 0.25s ease',
  selectBackgroundColor: 'rgba(23, 23, 20, 0.9)',
  selectTransition: undefined as string | undefined,
  cardOverlayGradient: 'linear-gradient(to top, rgba(11, 11, 10, 0.85) 0%, transparent 45%)',
  familyTagBg: 'rgba(11, 11, 10, 0.88)',
  stockBadgeBg: 'rgba(23, 23, 20, 0.9)',
  intensityBadgeBg: 'rgba(11, 11, 10, 0.75)',
  titleTransition: 'color 0.2s ease',
  eyeBackgroundColor: 'rgba(23, 23, 20, 0.8)',
  eyeTransition: 'all 0.2s ease',
  ctaTransition: 'all 0.25s ease',
  enableHoverHandlers: true
};

/**
 * Propiedades para la galería de la colección de perfumes en la tienda pública.
 */
interface StoreCollectionProps {
  /** Catálogo completo de fragancias cargadas. */
  products: Product[];
  /** Cadena de búsqueda ingresada desde la barra superior. */
  searchQuery: string;
  /** Disparador para abrir el modal inmersivo con el detalle olfativo de la fragancia. */
  onSelectProduct: (product: Product) => void;
  /** Disparador para agregar una unidad directa de la fragancia a la bolsa de compras. */
  onAddToCart: (product: Product) => void;
}

/**
 * Componente de galería y catálogo principal de la tienda web ADARA PARFUM.
 *
 * @remarks
 * Administra el filtrado por familia olfativa dinámica (extraída de los productos reales),
 * ordenamientos deterministas (destacados, precios ascendentes/descendentes, alfabético)
 * y cálculo dinámico de etiquetas de precio ("Desde $ X" o "Bajo consulta") según la presencia
 * de variantes por volumen (30ml, 50ml, 100ml) y existencias disponibles.
 * En escritorio (`desktopPassthrough === true`) conserva intactos estilos, zoom hover, sombras y
 * transiciones originales; en móviles y tabletas adapta progresivamente la barra y tarjetas
 * según el perfil del ADARA Adaptive Experience Engine (BASIC, BALANCED, ADVANCED).
 *
 * @param props - Propiedades del componente {@link StoreCollectionProps}.
 * @returns Elemento JSX con la grilla de tarjetas de fragancias y barra de herramientas.
 */
export const StoreCollection: React.FC<StoreCollectionProps> = ({
  products,
  searchQuery,
  onSelectProduct,
  onAddToCart
}) => {
  const [selectedFamily, setSelectedFamily] = useState<string>('all');
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');

  // Familias olfativas dinámicas: extraídas automáticamente de los productos presentes
  // sin excluir ninguna categoría válida del catálogo maestro o de futuras cargas
  const families = useMemo(() => {
    const uniqueFamilies = extractUniqueOlfactiveFamilies(products);
    return [
      { id: 'all', label: 'Todas las Familias' },
      ...uniqueFamilies.map((fam) => ({ id: fam, label: fam }))
    ];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const matching = products.filter((product) => {
      const matchesFamily = selectedFamily === 'all' || product.family === selectedFamily;
      return matchesFamily && matchesProductSearch(product, searchQuery);
    });
    return sortCatalogProducts(matching, sortBy);
  }, [products, selectedFamily, searchQuery, sortBy]);

  const {
    desktopPassthrough,
    profile,
    isAnimationAllowed,
    canUseDepthEffects,
    canUseTransparencies
  } = useAdaptiveExperience();

  const allowBlur = desktopPassthrough || canUseTransparencies();
  const allowDepth = desktopPassthrough || canUseDepthEffects();
  const allowCinematic = desktopPassthrough || (profile === 'ADVANCED' && isAnimationAllowed('cinematic'));
  const allowModerate = desktopPassthrough || isAnimationAllowed('moderate');
  const isBasicMobile = !desktopPassthrough && profile === 'BASIC';
  const isBalancedMobile =
    !desktopPassthrough && !isBasicMobile && (!allowBlur || !allowDepth || !allowCinematic);

  const visual = useMemo(() => {
    if (desktopPassthrough || (!isBasicMobile && !isBalancedMobile)) {
      return FULL_COLLECTION_VISUAL;
    }

    if (isBasicMobile) {
      return {
        toolbarClassName: 'collection-toolbar adara-toolbar-basic',
        cardClassName: 'liquid-glass-card collection-card adara-collection-card-basic',
        pillTransition: 'none',
        selectBackgroundColor: '#171714',
        selectTransition: 'none',
        cardOverlayGradient: 'linear-gradient(to top, rgba(11, 11, 10, 0.88) 0%, transparent 40%)',
        familyTagBg: '#0b0b0a',
        stockBadgeBg: '#171714',
        intensityBadgeBg: '#0b0b0a',
        titleTransition: 'none',
        eyeBackgroundColor: '#171714',
        eyeTransition: 'none',
        ctaTransition: 'none',
        enableHoverHandlers: false
      };
    }

    return {
      toolbarClassName: allowBlur ? 'liquid-glass collection-toolbar' : 'collection-toolbar adara-toolbar-balanced',
      cardClassName: allowDepth && allowCinematic
        ? 'liquid-glass-card collection-card'
        : 'liquid-glass-card collection-card adara-collection-card-balanced',
      pillTransition: allowModerate ? 'background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease' : 'none',
      selectBackgroundColor: 'rgba(23, 23, 20, 0.96)',
      selectTransition: allowModerate ? 'border-color 0.18s ease' : 'none',
      cardOverlayGradient: 'linear-gradient(to top, rgba(11, 11, 10, 0.86) 0%, transparent 44%)',
      familyTagBg: 'rgba(11, 11, 10, 0.92)',
      stockBadgeBg: 'rgba(23, 23, 20, 0.94)',
      intensityBadgeBg: 'rgba(11, 11, 10, 0.88)',
      titleTransition: allowModerate ? 'color 0.18s ease' : 'none',
      eyeBackgroundColor: 'rgba(23, 23, 20, 0.92)',
      eyeTransition: allowModerate ? 'border-color 0.18s ease, color 0.18s ease' : 'none',
      ctaTransition: allowModerate ? 'background-color 0.18s ease' : 'none',
      enableHoverHandlers: allowModerate
    };
  }, [desktopPassthrough, isBasicMobile, isBalancedMobile, allowBlur, allowDepth, allowCinematic, allowModerate]);

  return (
    <section
      id="coleccion"
      style={{
        padding: '120px var(--page-gutter)',
        backgroundColor: 'var(--color-obsidian)',
        position: 'relative'
      }}
    >
      <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
        {/* Section Heading */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '24px',
            marginBottom: '48px'
          }}
        >
          <div>
            <div className="eyebrow" style={{ marginBottom: '14px' }}>
              Selección de Alta Gama
            </div>
            <h2 style={{ fontSize: 'clamp(2.4rem, 5vw, 4rem)', lineHeight: 1 }}>
              La Colección
            </h2>
          </div>
          <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', maxWidth: '340px' }}>
            {products.length} declaraciones olfativas formuladas como extractos puros. Densas, magnéticas e irrepetibles.
          </p>
        </div>

        {/* Toolbar: Filters & Sorting */}
        <div
          className={visual.toolbarClassName}
          style={{
            padding: '16px 24px',
            borderRadius: '6px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '18px',
            marginBottom: '56px'
          }}
        >
          {/* Family Pills */}
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {families.map((fam) => {
              const active = selectedFamily === fam.id;
              return (
                <button
                  key={fam.id}
                  type="button"
                  onClick={() => setSelectedFamily(fam.id)}
                  data-cursor="FILTRO"
                  style={{
                    padding: '8px 16px',
                    borderRadius: '20px',
                    border: active ? '1px solid var(--color-gold)' : '1px solid var(--color-border)',
                    backgroundColor: active ? 'rgba(198, 161, 91, 0.15)' : 'transparent',
                    color: active ? 'var(--color-gold)' : 'var(--color-text-secondary)',
                    fontSize: '11px',
                    letterSpacing: '0.08em',
                    fontWeight: 600,
                    textTransform: 'uppercase',
                    transition: visual.pillTransition
                  }}
                >
                  {fam.label}
                </button>
              );
            })}
          </div>

          {/* Sort Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <SlidersHorizontal size={14} color="var(--color-gold)" />
            <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.1em', color: 'var(--color-text-tertiary)' }}>
              Ordenar:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              style={{
                backgroundColor: visual.selectBackgroundColor,
                border: '1px solid var(--color-border)',
                color: 'var(--color-ivory)',
                padding: '6px 14px',
                borderRadius: '4px',
                fontSize: '12px',
                outline: 'none',
                transition: visual.selectTransition
              }}
            >
              <option value="featured">Destacados ADARA</option>
              <option value="price-asc">Precio: Menor a Mayor</option>
              <option value="price-desc">Precio: Mayor a Menor</option>
              <option value="name">Alfabético</option>
            </select>
          </div>
        </div>

        {/* Product Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div
            style={{
              padding: '80px 20px',
              textAlign: 'center',
              backgroundColor: 'var(--color-surface-dark)',
              borderRadius: '8px',
              border: '1px dashed var(--color-border)'
            }}
          >
            <p style={{ fontSize: '18px', color: 'var(--color-ivory)', marginBottom: '8px' }}>
              No se encontraron fragancias para "{searchQuery}"
            </p>
            <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)' }}>
              Intenta con otra nota o selecciona "Todas las Familias".
            </p>
          </div>
        ) : (
          <div
            className="collection-grid"
            style={{
              display: 'grid',
              gap: '40px'
            }}
          >
            {filteredProducts.map((product) => {
              const {
                hasVariants,
                isPriced,
                isAvailable,
                canPurchase,
                priceDisplay
              } = getProductCommercialSummary(product);

              const notesTopList = Array.isArray(product.notesTop) ? product.notesTop : [];
              const notesBaseList = Array.isArray(product.notesBase) ? product.notesBase : [];
              const accordsList = Array.isArray(product.accords) ? product.accords : [];

              return (
                <article
                  key={product.id}
                  className={visual.cardClassName}
                  style={{
                    borderRadius: '6px',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    position: 'relative'
                  }}
                >
                  {/* Image Container with Hover Zoom & Luxury Fallback */}
                  <div
                    style={{
                      position: 'relative',
                      paddingTop: '120%',
                      overflow: 'hidden',
                      backgroundColor: '#141412',
                      cursor: 'pointer'
                    }}
                    onClick={() => onSelectProduct(product)}
                    data-cursor="DETALLE"
                  >
                    <ProductImage
                      product={product}
                      loading="eager"
                      imgClassName="collection-card-image"
                      fallbackSize="card"
                      imgStyle={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                    />

                    {/* Gradient bottom overlay */}
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: visual.cardOverlayGradient,
                        pointerEvents: 'none'
                      }}
                    />

                    {/* Family Tag */}
                    {product.family && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '16px',
                          left: '16px',
                          padding: '4px 10px',
                          backgroundColor: visual.familyTagBg,
                          borderRadius: '4px',
                          border: '1px solid rgba(198, 161, 91, 0.25)',
                          fontSize: '9px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.14em',
                          color: 'var(--color-gold)',
                          fontWeight: 600
                        }}
                      >
                        {product.family}
                      </div>
                    )}

                    {/* Stock status indicator badge */}
                    {!isAvailable && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '16px',
                          right: '16px',
                          padding: '4px 8px',
                          backgroundColor: visual.stockBadgeBg,
                          border: '1px solid rgba(255, 255, 255, 0.15)',
                          borderRadius: '4px',
                          fontSize: '9px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.1em',
                          color: 'var(--color-text-tertiary)',
                          fontWeight: 600
                        }}
                      >
                        Agotado
                      </div>
                    )}

                    {/* Intensity Rating (Only shown if evaluated) */}
                    {isAvailable && typeof product.intensity === 'number' && product.intensity > 0 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: '16px',
                          right: '16px',
                          display: 'flex',
                          gap: '3px',
                          padding: '4px 8px',
                          backgroundColor: visual.intensityBadgeBg,
                          borderRadius: '4px'
                        }}
                        title={`Intensidad: ${product.intensity}/5`}
                      >
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <span
                            key={lvl}
                            style={{
                              width: '5px',
                              height: '5px',
                              borderRadius: '50%',
                              backgroundColor:
                                lvl <= (product.intensity || 0) ? 'var(--color-gold)' : 'var(--color-border)'
                            }}
                          />
                        ))}
                      </div>
                    )}

                    {/* Volume Stamp */}
                    {(hasVariants || product.volume) && (
                      <div
                        style={{
                          position: 'absolute',
                          bottom: '16px',
                          left: '16px',
                          fontSize: '10px',
                          letterSpacing: '0.12em',
                          color: 'var(--color-text-secondary)',
                          textTransform: 'uppercase'
                        }}
                      >
                        {hasVariants
                          ? product.variants!.map((v) => v.volume).join(' · ')
                          : product.volume}
                      </div>
                    )}
                  </div>

                  {/* Card Info */}
                  <div style={{ padding: '24px 20px 20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                    <div style={{ marginBottom: '14px' }}>
                      <h3
                        onClick={() => onSelectProduct(product)}
                        data-cursor="DETALLE"
                        style={{
                          fontSize: '22px',
                          lineHeight: 1.1,
                          cursor: 'pointer',
                          color: 'var(--color-ivory)',
                          transition: visual.titleTransition
                        }}
                        onMouseEnter={(e) => {
                          if (visual.enableHoverHandlers) {
                            e.currentTarget.style.color = 'var(--color-gold)';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (visual.enableHoverHandlers) {
                            e.currentTarget.style.color = 'var(--color-ivory)';
                          }
                        }}
                      >
                        {product.name}
                      </h3>
                      <p style={{ fontSize: '11px', color: 'var(--color-gold-deep)', marginTop: '2px', fontStyle: 'italic' }}>
                        {product.subtitle || (product.brand ? `Casa ${product.brand}` : 'ADARA PARFUM')}
                      </p>
                    </div>

                    {/* Notes or Accords snippet */}
                    <div
                      style={{
                        display: 'flex',
                        gap: '6px',
                        flexWrap: 'wrap',
                        marginBottom: '20px'
                      }}
                    >
                      {notesTopList.length > 0 ? (
                        <>
                          {notesTopList.slice(0, 2).map((note, idx) => (
                            <span
                              key={idx}
                              style={{
                                fontSize: '10px',
                                padding: '3px 8px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(255, 255, 255, 0.04)',
                                color: 'var(--color-text-secondary)'
                              }}
                            >
                              {note}
                            </span>
                          ))}
                          {notesBaseList[0] && (
                            <span
                              style={{
                                fontSize: '10px',
                                padding: '3px 8px',
                                borderRadius: '3px',
                                backgroundColor: 'rgba(198, 161, 91, 0.08)',
                                color: 'var(--color-gold)'
                              }}
                            >
                              +{notesBaseList[0]}
                            </span>
                          )}
                        </>
                      ) : accordsList.length > 0 ? (
                        accordsList.slice(0, 2).map((acc, idx) => (
                          <span
                            key={idx}
                            style={{
                              fontSize: '10px',
                              padding: '3px 8px',
                              borderRadius: '3px',
                              backgroundColor: 'rgba(198, 161, 91, 0.08)',
                              color: 'var(--color-gold)'
                            }}
                          >
                            {acc}
                          </span>
                        ))
                      ) : (
                        <span style={{ fontSize: '10px', color: 'var(--color-text-tertiary)', fontStyle: 'italic' }}>
                          Composición en catalogación
                        </span>
                      )}
                    </div>

                    {/* Bottom: Price & Actions */}
                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: '16px',
                        borderTop: '1px solid var(--color-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '12px'
                      }}
                    >
                      <div>
                        <span style={{ fontSize: '9px', textTransform: 'uppercase', letterSpacing: '0.12em', color: 'var(--color-text-tertiary)' }}>
                          Precio COP
                        </span>
                        <p
                          style={{
                            fontSize: isPriced ? '17px' : '13px',
                            fontWeight: 600,
                            color: isPriced ? 'var(--color-ivory)' : 'var(--color-gold-light)',
                            margin: 0
                          }}
                        >
                          {priceDisplay}
                        </p>
                      </div>

                      <div style={{ display: 'flex', gap: '8px' }}>
                        <button
                          type="button"
                          onClick={() => onSelectProduct(product)}
                          data-cursor="DETALLE"
                          style={{
                            padding: '10px',
                            borderRadius: '4px',
                            backgroundColor: visual.eyeBackgroundColor,
                            border: '1px solid var(--color-border)',
                            color: 'var(--color-ivory)',
                            transition: visual.eyeTransition
                          }}
                          aria-label={`Ver detalles de ${product.name}`}
                          onMouseEnter={(e) => {
                            if (!visual.enableHoverHandlers) return;
                            e.currentTarget.style.borderColor = 'var(--color-gold)';
                            e.currentTarget.style.color = 'var(--color-gold)';
                          }}
                          onMouseLeave={(e) => {
                            if (!visual.enableHoverHandlers) return;
                            e.currentTarget.style.borderColor = 'var(--color-border)';
                            e.currentTarget.style.color = 'var(--color-ivory)';
                          }}
                        >
                          <Eye size={15} />
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            if (!canPurchase) return;
                            if (hasVariants) {
                              onSelectProduct(product);
                            } else {
                              onAddToCart(product);
                            }
                          }}
                          disabled={!canPurchase}
                          data-cursor={canPurchase ? (hasVariants ? 'ELEGIR' : 'AÑADIR') : undefined}
                          title={
                            !isPriced
                              ? 'Fragancia bajo consulta. No habilitada para compra directa.'
                              : !isAvailable
                              ? 'Sin existencias en este momento.'
                              : hasVariants
                              ? 'Seleccionar presentación (30 ml, 50 ml, 100 ml)'
                              : 'Añadir a la bolsa de compra'
                          }
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '10px 16px',
                            borderRadius: '4px',
                            backgroundColor: canPurchase ? 'var(--color-gold)' : 'rgba(255, 255, 255, 0.04)',
                            border: canPurchase ? 'none' : '1px solid var(--color-border)',
                            color: canPurchase ? 'var(--color-obsidian)' : 'var(--color-text-tertiary)',
                            fontSize: '11px',
                            fontWeight: 700,
                            letterSpacing: '0.1em',
                            textTransform: 'uppercase',
                            cursor: canPurchase ? 'pointer' : 'not-allowed',
                            transition: visual.ctaTransition
                          }}
                          onMouseEnter={(e) => {
                            if (visual.enableHoverHandlers && canPurchase) {
                              e.currentTarget.style.backgroundColor = 'var(--color-gold-light)';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (visual.enableHoverHandlers && canPurchase) {
                              e.currentTarget.style.backgroundColor = 'var(--color-gold)';
                            }
                          }}
                        >
                          {canPurchase && <Plus size={14} />}
                          <span>
                            {canPurchase
                              ? (hasVariants ? 'Elegir' : 'Añadir')
                              : (!isPriced ? 'Consulta' : 'Agotado')}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
