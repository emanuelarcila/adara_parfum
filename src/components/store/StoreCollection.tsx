import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Product } from '../../types';
import {
  CatalogSortOption,
  extractUniqueOlfactiveFamilies,
  getProductCommercialSummary,
  matchesProductSearch,
  sortCatalogProducts
} from '../../services/productCatalogService';
import { useAdaptiveExperience } from '../../engine/adaptive';
import {
  resolveFragranceAtmosphere,
  resolveShowroomVisualProfile
} from './showroom/showroomAtmosphere';
import { ShowroomToolbar } from './showroom/ShowroomToolbar';
import { ShowroomNiche } from './showroom/ShowroomNiche';

/**
 * Propiedades para la galería inmersiva de la colección de perfumes en la tienda pública.
 */
interface StoreCollectionProps {
  /** Catálogo completo de fragancias activas cargadas. */
  products: Product[];
  /** Cadena de búsqueda ingresada desde la barra superior. */
  searchQuery: string;
  /** Disparador para abrir la cámara de detalle inmersiva de la fragancia. */
  onSelectProduct: (product: Product) => void;
  /** Disparador para agregar una unidad directa de la fragancia a la bolsa de compras. */
  onAddToCart: (product: Product) => void;
}

/**
 * Galería arquitectónica principal (Immersive Showroom) de ADARA PARFUM.
 *
 * @remarks
 * Exhibe cada fragancia dentro de nichos individuales sobre basalto oscuro con iluminación
 * cenital e iluminación ambiental sutil acorde a su familia olfativa, manteniendo intacta la lógica
 * comercial (filtros dinámicos, búsqueda, ordenamiento, precios COP, variantes 30/50/100 ml
 * y disponibilidad real) y delegando por completo la clasificación adaptativa al
 * ADARA Adaptive Experience Engine (DESKTOP, ADVANCED, BALANCED, BASIC).
 *
 * @param props - Propiedades del componente {@link StoreCollectionProps}.
 * @returns Elemento JSX con la sala de exhibición y el riel de curaduría.
 */
export const StoreCollection: React.FC<StoreCollectionProps> = ({
  products,
  searchQuery,
  onSelectProduct,
  onAddToCart
}) => {
  const [selectedFamily, setSelectedFamily] = useState<string>('all');
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');
  const [hasEnteredViewport, setHasEnteredViewport] = useState<boolean>(false);
  const [initialRevealSettled, setInitialRevealSettled] = useState<boolean>(false);
  const sectionRef = useRef<HTMLElement | null>(null);

  const { profile, desktopPassthrough, limits } = useAdaptiveExperience();

  const visual = useMemo(
    () =>
      resolveShowroomVisualProfile({
        profile,
        desktopPassthrough,
        limits
      }),
    [profile, desktopPassthrough, limits]
  );

  // Familias olfativas dinámicas extraídas de los productos reales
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

  // Revelado controlado único al entrar en viewport (solo perfiles cinemáticos y sin retrasar interacciones)
  useEffect(() => {
    if (!visual.useScrollReveal) {
      setHasEnteredViewport(true);
      setInitialRevealSettled(true);
      return;
    }

    if (hasEnteredViewport) return;

    const target = sectionRef.current;
    if (!target || typeof IntersectionObserver === 'undefined') {
      setHasEnteredViewport(true);
      setInitialRevealSettled(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasEnteredViewport(true);
          observer.disconnect();
        }
      },
      { threshold: 0.08 }
    );

    observer.observe(target);
    return () => observer.disconnect();
  }, [visual.useScrollReveal, hasEnteredViewport]);

  // Evita volver a retrasar piezas con stagger al filtrar u ordenar después de la entrada inicial
  useEffect(() => {
    if (!hasEnteredViewport || initialRevealSettled) return;
    const timer = window.setTimeout(() => {
      setInitialRevealSettled(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [hasEnteredViewport, initialRevealSettled]);

  const shouldAnimateInitialReveal =
    visual.useScrollReveal && hasEnteredViewport && !initialRevealSettled;

  return (
    <section
      id="coleccion"
      ref={sectionRef}
      aria-labelledby="showroom-collection-title"
      className={visual.stageClassName}
    >
      <div className="adara-showroom-inner">
        {/* Cabecera curatorial de la galería */}
        <header
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            flexWrap: 'wrap',
            gap: '24px',
            marginBottom: 'clamp(2rem, 4vw, 3.25rem)'
          }}
        >
          <div>
            <div className="eyebrow" style={{ marginBottom: '14px' }}>
              Vitrina Privada de Alta Perfumería
            </div>
            <h2
              id="showroom-collection-title"
              style={{
                fontSize: 'clamp(2.4rem, 5vw, 4rem)',
                lineHeight: 1,
                margin: 0
              }}
            >
              La Colección
            </h2>
          </div>

          <p
            style={{
              fontSize: '13px',
              color: 'var(--color-text-secondary)',
              maxWidth: '380px',
              lineHeight: 1.75,
              margin: 0
            }}
          >
            {products.length} {products.length === 1 ? 'creación' : 'creaciones'} en exhibición. Extractos puros expuestos sobre basalto en calma editorial.
          </p>
        </header>

        {/* Riel curatorial de filtros por familia y ordenamiento */}
        <ShowroomToolbar
          families={families}
          selectedFamily={selectedFamily}
          onSelectFamily={setSelectedFamily}
          sortBy={sortBy}
          onSortChange={setSortBy}
          searchQuery={searchQuery}
          resultCount={filteredProducts.length}
          totalCount={products.length}
          visual={visual}
        />

        {/* Sala de nichos arquitectónicos o estado vacío */}
        {filteredProducts.length === 0 ? (
          <div
            style={{
              padding: '72px 24px',
              textAlign: 'center',
              backgroundColor:
                !visual.desktopPassthrough && visual.sourceProfile === 'BASIC'
                  ? '#11110f'
                  : 'rgba(17, 17, 15, 0.72)',
              border: '1px solid var(--color-border)',
              borderRadius: '2px'
            }}
          >
            <p
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '26px',
                color: 'var(--color-ivory)',
                marginBottom: '10px'
              }}
            >
              {searchQuery.trim()
                ? `No se encontraron fragancias para "${searchQuery}"`
                : 'No hay creaciones disponibles en esta familia'}
            </p>
            <p
              style={{
                fontSize: '13px',
                color: 'var(--color-text-secondary)',
                marginBottom: selectedFamily !== 'all' ? '22px' : 0
              }}
            >
              Intenta con otra nota olfativa o explora la colección completa.
            </p>
            {selectedFamily !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedFamily('all')}
                className="adara-showroom-btn-explore"
                style={{ transition: visual.buttonTransition }}
              >
                Ver todas las familias
              </button>
            )}
          </div>
        ) : (
          <div className="adara-showroom-grid">
            {filteredProducts.map((product, index) => {
              const summary = getProductCommercialSummary(product);
              const atmosphere = resolveFragranceAtmosphere(product);
              const revealDelayMs = shouldAnimateInitialReveal
                ? Math.min(index, 5) * visual.maxRevealStaggerMs
                : 0;

              return (
                <ShowroomNiche
                  key={product.id}
                  product={product}
                  summary={summary}
                  atmosphere={atmosphere}
                  visual={visual}
                  revealDelayMs={revealDelayMs}
                  shouldAnimateReveal={shouldAnimateInitialReveal}
                  onInspect={onSelectProduct}
                  onAcquireDirect={onAddToCart}
                />
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
