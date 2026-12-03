import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, SlidersHorizontal } from 'lucide-react';
import { FragranceSpecialty, Product, ShowroomOriginRect } from '../../types';
import {
  CatalogSortOption,
  FRAGRANCE_SPECIALTIES,
  extractUniqueOlfactiveFamilies,
  getProductCommercialSummary,
  matchesProductSearch,
  resolveProductSpecialty,
  sortCatalogProducts
} from '../../services/productCatalogService';
import { getSpecialtyHref } from '../../lib/navigation';
import { useAdaptiveExperience } from '../../engine/adaptive';
import {
  SHOWROOM_SPECIALTY_VAULTS,
  resolveFragranceAtmosphere,
  resolveShowroomVisualProfile,
  splitEditorialAccentTitle
} from './showroom/showroomAtmosphere';
import { ShowroomToolbar } from './showroom/ShowroomToolbar';
import { ShowroomNiche } from './showroom/ShowroomNiche';
import { ShowroomSpecialtyVault } from './showroom/ShowroomSpecialtyVault';

/**
 * Propiedades para la galería inmersiva de la colección de perfumes en la tienda pública.
 */
interface StoreCollectionProps {
  /** Catálogo completo de fragancias activas cargadas. */
  products: Product[];
  /** Cadena de búsqueda ingresada desde la barra superior. */
  searchQuery: string;
  /** ID de la fragancia actualmente abierta en detalle para enviar el resto a segundo plano. */
  activeProductId?: string | null;
  /** Lista de IDs marcados como favoritos por el cliente. */
  favoriteIds?: string[];
  /** Alterna el estado de favorito de una fragancia desde tarjetas de sala. */
  onToggleFavorite?: (product: Product) => void;
  /** Especialidad controlada cuando se navega hacia una página dedicada de línea. */
  selectedSpecialty?: FragranceSpecialty | null;
  /** Callback para abrir la página dedicada de una especialidad (`Diseñador`, `Árabes`, `Nicho`). */
  onSelectSpecialty?: (specialty: FragranceSpecialty) => void;
  /** Callback para regresar a la página principal de inicio. */
  onBackToHome?: () => void;
  /** Disparador para abrir la cámara de detalle inmersiva con coordenada de origen FLIP y tamaño elegido. */
  onSelectProduct: (
    product: Product,
    originRect?: ShowroomOriginRect | null,
    initialVariantId?: string | null
  ) => void;
  /** Mantenido por compatibilidad con el orquestador comercial raíz. */
  onAddToCart: (product: Product) => void;
}

/**
 * Galería arquitectónica principal (Immersive Showroom) de ADARA PARFUM.
 *
 * @remarks
 * Presenta en la entrada exactamente tres bóvedas monumentales talladas y empotradas
 * en piedra basalto negra (**Diseñador**, **Árabes**, **Nicho**). Al seleccionar una
 * especialidad, transiciona en la misma página hacia todas las fragancias de esa sala,
 * conservando búsqueda global, filtros por familia olfativa, ordenamiento e integración
 * directa con el ADARA Adaptive Experience Engine (DESKTOP, ADVANCED, BALANCED, BASIC).
 *
 * @param props - Propiedades del componente {@link StoreCollectionProps}.
 * @returns Elemento JSX con el muro de bóvedas empotradas y la sala curatorial.
 */
export const StoreCollection: React.FC<StoreCollectionProps> = ({
  products,
  searchQuery,
  activeProductId = null,
  favoriteIds,
  onToggleFavorite,
  selectedSpecialty: controlledSpecialty,
  onSelectSpecialty,
  onBackToHome,
  onSelectProduct,
  onAddToCart: _onAddToCart
}) => {
  const isControlledNavigation = controlledSpecialty !== undefined;
  const [internalSpecialty, setInternalSpecialty] = useState<FragranceSpecialty | null>(null);
  const selectedSpecialty = isControlledNavigation ? controlledSpecialty : internalSpecialty;
  const [selectedFamily, setSelectedFamily] = useState<string>('all');
  const [sortBy, setSortBy] = useState<CatalogSortOption>('featured');
  const [hasEnteredViewport, setHasEnteredViewport] = useState<boolean>(false);
  const [initialRevealSettled, setInitialRevealSettled] = useState<boolean>(false);
  const [roomAnnouncement, setRoomAnnouncement] = useState<string>('');
  const sectionRef = useRef<HTMLElement | null>(null);
  const vaultRefs = useRef<Partial<Record<FragranceSpecialty, HTMLButtonElement | null>>>({});
  const lastEnteredSpecialtyRef = useRef<FragranceSpecialty | null>(null);

  useEffect(() => {
    setSelectedFamily('all');
  }, [selectedSpecialty]);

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

  // Conteo determinista por especialidad curatorial
  const countBySpecialty = useMemo(() => {
    const counts: Record<FragranceSpecialty, number> = {
      Diseñador: 0,
      Árabes: 0,
      Nicho: 0
    };
    for (const product of products) {
      const spec = resolveProductSpecialty(product);
      counts[spec] += 1;
    }
    return counts;
  }, [products]);

  const trimmedSearch = searchQuery.trim();
  const hasSearch = trimmedSearch.length > 0;
  const isHallExpanded = selectedSpecialty !== null || hasSearch;
  const favoriteSet = useMemo(() => new Set(favoriteIds || []), [favoriteIds]);

  // Subconjunto base dentro de la especialidad abierta (o catálogo completo durante búsqueda global)
  const specialtyScopedProducts = useMemo(() => {
    if (!selectedSpecialty) return products;
    return products.filter((p) => resolveProductSpecialty(p) === selectedSpecialty);
  }, [products, selectedSpecialty]);

  // Familias olfativas dinámicas dentro del subconjunto activo
  const families = useMemo(() => {
    const uniqueFamilies = extractUniqueOlfactiveFamilies(specialtyScopedProducts);
    return [
      { id: 'all', label: 'Todas las Familias' },
      ...uniqueFamilies.map((fam) => ({ id: fam, label: fam }))
    ];
  }, [specialtyScopedProducts]);

  const filteredProducts = useMemo(() => {
    const matching = specialtyScopedProducts.filter((product) => {
      const matchesFamily = selectedFamily === 'all' || product.family === selectedFamily;
      return matchesFamily && matchesProductSearch(product, trimmedSearch);
    });
    return sortCatalogProducts(matching, sortBy);
  }, [specialtyScopedProducts, selectedFamily, trimmedSearch, sortBy]);

  // Revelado controlado único al entrar en viewport (solo perfiles cinemáticos)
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

  // Evita re-animaciones repetitivas después del revelado inicial
  useEffect(() => {
    if (!hasEnteredViewport || initialRevealSettled) return;
    const timer = window.setTimeout(() => {
      setInitialRevealSettled(true);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [hasEnteredViewport, initialRevealSettled]);

  const scrollToCollectionHeaderIfScrolledPast = () => {
    if (typeof window === 'undefined') return;
    window.requestAnimationFrame(() => {
      const sectionEl = sectionRef.current;
      if (!sectionEl) return;
      const rect = sectionEl.getBoundingClientRect();
      if (rect.top < -40 || rect.top > window.innerHeight * 0.55) {
        const navOffset = 68;
        const targetY = Math.max(0, window.scrollY + rect.top - navOffset);
        window.scrollTo({
          top: targetY,
          behavior: 'auto'
        });
      }
    });
  };

  const handleOpenSpecialty = (specialty: FragranceSpecialty) => {
    lastEnteredSpecialtyRef.current = specialty;
    setSelectedFamily('all');
    setRoomAnnouncement(`Página Casa ${specialty} abierta con ${countBySpecialty[specialty]} fragancias`);

    if (onSelectSpecialty) {
      onSelectSpecialty(specialty);
      return;
    }

    setInternalSpecialty(specialty);
    scrollToCollectionHeaderIfScrolledPast();
  };

  const handleReturnToVaults = () => {
    setSelectedFamily('all');
    setRoomAnnouncement('Regresando a la página de inicio con las tres vitrinas: Diseñador, Árabes y Nicho');

    if (onBackToHome && selectedSpecialty !== null) {
      onBackToHome();
      return;
    }

    const prevSpecialty = lastEnteredSpecialtyRef.current;
    setInternalSpecialty(null);
    scrollToCollectionHeaderIfScrolledPast();

    if (prevSpecialty) {
      window.requestAnimationFrame(() => {
        vaultRefs.current[prevSpecialty]?.focus({ preventScroll: true });
      });
    }
  };

  const activeDescriptor = useMemo(
    () => SHOWROOM_SPECIALTY_VAULTS.find((v) => v.id === selectedSpecialty) ?? null,
    [selectedSpecialty]
  );

  const shouldAnimateInitialReveal =
    visual.desktopPassthrough && visual.useScrollReveal && hasEnteredViewport && !initialRevealSettled;

  const isCollectionReceded = Boolean(activeProductId);
  const secondPlaneClass = isCollectionReceded ? ' adara-showroom-second-plane' : '';

  const isBasic = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC';
  const selectBg = isBasic
    ? '#171714'
    : visual.useBackdropBlur
    ? 'rgba(17, 17, 15, 0.88)'
    : 'rgba(20, 20, 17, 0.96)';

  const headingParts = activeDescriptor
    ? splitEditorialAccentTitle(`Casa ${activeDescriptor.title}`)
    : hasSearch
    ? { leading: 'Resultados de', accent: 'Búsqueda' }
    : { leading: 'La', accent: 'Colección' };

  const isDedicatedSpecialtyPage = selectedSpecialty !== null;

  return (
    <section
      id="coleccion"
      ref={sectionRef}
      aria-labelledby="showroom-collection-title"
      className={`${visual.stageClassName}${isDedicatedSpecialtyPage ? ' adara-showroom-stage-standalone' : ''}`}
    >
      <div className="sr-only" aria-live="polite">
        {roomAnnouncement}
      </div>

      <div className="adara-showroom-inner">
        {!isHallExpanded ? (
          <>
            {/* Cornisa superior minimalista sobre muro de basalto */}
            <div className="adara-showroom-cornice">
              <div className="eyebrow">
                Vitrina Privada · Tres Especialidades
              </div>
              <span className="adara-showroom-cornice-note">
                Basalto Negro Tallado · Selección Curatorial
              </span>
            </div>

            {/* Muro monumental con únicamente los 3 nichos grandes empotrados */}
            <div className="adara-showroom-vault-grid">
              {SHOWROOM_SPECIALTY_VAULTS.map((vault, index) => (
                <ShowroomSpecialtyVault
                  key={vault.id}
                  vault={vault}
                  productCount={countBySpecialty[vault.id]}
                  visual={visual}
                  revealDelayMs={shouldAnimateInitialReveal ? index * visual.maxRevealStaggerMs : 0}
                  shouldAnimateReveal={shouldAnimateInitialReveal}
                  onEnterSpecialty={handleOpenSpecialty}
                  buttonRef={(el) => {
                    vaultRefs.current[vault.id] = el;
                  }}
                />
              ))}
            </div>
          </>
        ) : (
          <>
            {/* Barra superior de navegación de la línea dedicada (regreso directo al inicio + orden) */}
            <div className={`adara-showroom-cornice adara-showroom-hall-cornice${secondPlaneClass}`}>
              <div className="adara-showroom-hall-nav">
                {selectedSpecialty !== null && (
                  <a
                    href={getSpecialtyHref(null)}
                    onClick={(e) => {
                      e.preventDefault();
                      handleReturnToVaults();
                    }}
                    className="adara-showroom-back-btn"
                    style={{ transition: visual.buttonTransition, textDecoration: 'none' }}
                    data-cursor="INICIO"
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    <span>{isControlledNavigation ? 'Volver al inicio' : 'Volver a las 3 vitrinas'}</span>
                  </a>
                )}

                {isDedicatedSpecialtyPage && (
                  <nav
                    className="adara-showroom-specialty-tabs"
                    aria-label="Cambiar entre líneas de perfumería"
                  >
                    {FRAGRANCE_SPECIALTIES.map((specialty) => {
                      const isCurrent = selectedSpecialty === specialty;
                      return (
                        <a
                          key={specialty}
                          href={getSpecialtyHref(specialty)}
                          aria-current={isCurrent ? 'page' : undefined}
                          className={`adara-showroom-specialty-tab${isCurrent ? ' is-active' : ''}`}
                          onClick={(e) => {
                            e.preventDefault();
                            if (!isCurrent) {
                              handleOpenSpecialty(specialty);
                            }
                          }}
                          data-cursor={isCurrent ? undefined : 'ENTRAR'}
                        >
                          {specialty}
                        </a>
                      );
                    })}
                  </nav>
                )}

                {activeDescriptor && (
                  <span className="adara-showroom-cornice-note">
                    Línea {activeDescriptor.numeral} · {activeDescriptor.eyebrow}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
                {hasSearch && (
                  <span
                    style={{
                      fontSize: '11px',
                      color: 'var(--color-text-secondary)',
                      letterSpacing: '0.04em'
                    }}
                  >
                    {filteredProducts.length} resultados para "{trimmedSearch}"
                  </span>
                )}

                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <SlidersHorizontal size={13} color="var(--color-gold)" aria-hidden="true" />
                  <label
                    htmlFor="showroom-sort-select"
                    style={{
                      fontSize: '10px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.14em',
                      color: '#9a9389'
                    }}
                  >
                    Orden:
                  </label>
                  <select
                    id="showroom-sort-select"
                    aria-label="Ordenar colección de perfumes"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as CatalogSortOption)}
                    style={{
                      backgroundColor: selectBg,
                      border: '1px solid var(--color-border)',
                      color: 'var(--color-ivory)',
                      minHeight: '36px',
                      padding: '4px 10px',
                      borderRadius: '2px',
                      fontSize: '11.5px',
                      fontFamily: 'var(--font-ui)',
                      outline: 'none',
                      cursor: 'pointer',
                      transition: visual.buttonTransition
                    }}
                  >
                    <option value="featured">Destacados ADARA</option>
                    <option value="price-asc">Precio: Menor a Mayor</option>
                    <option value="price-desc">Precio: Mayor a Menor</option>
                    <option value="name">Alfabético</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Encabezado arquitectónico de página dedicada con filtros de esa única línea */}
            {isDedicatedSpecialtyPage && (
              <header className={`adara-showroom-page-header${secondPlaneClass}`}>
                <div>
                  <h1
                    id="showroom-collection-title"
                    style={{
                      fontFamily: 'var(--font-display)',
                      fontSize: 'clamp(2.25rem, 4.4vw, 3.6rem)',
                      fontWeight: 400,
                      lineHeight: 0.98,
                      margin: 0,
                      color: 'var(--color-ivory)'
                    }}
                  >
                    {headingParts.leading}{' '}
                    {headingParts.accent && (
                      <em style={{ fontStyle: 'italic', color: 'var(--color-gold)' }}>{headingParts.accent}</em>
                    )}
                  </h1>
                  <p
                    style={{
                      fontSize: '12.5px',
                      color: '#9a9389',
                      margin: '8px 0 0',
                      letterSpacing: '0.02em'
                    }}
                  >
                    {activeDescriptor
                      ? `${activeDescriptor.tagline} · ${filteredProducts.length} ${
                          filteredProducts.length === 1 ? 'fragancia de esta línea' : 'fragancias de esta línea'
                        }`
                      : ''}
                  </p>
                </div>

                <ShowroomToolbar
                  families={families}
                  selectedFamily={selectedFamily}
                  onSelectFamily={setSelectedFamily}
                  visual={visual}
                />
              </header>
            )}

            {/* Exhibición de todas las lociones de la especialidad seleccionada */}
            {filteredProducts.length === 0 ? (
              <div
                style={{
                  padding: '72px 24px',
                  textAlign: 'center',
                  backgroundColor: isBasic ? '#0f0f0d' : 'rgba(13, 12, 11, 0.72)',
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
                  {hasSearch
                    ? `No se encontraron fragancias para "${trimmedSearch}"`
                    : `No hay lociones disponibles en ${selectedSpecialty || 'esta selección'}`}
                </p>
                <p
                  style={{
                    fontSize: '13px',
                    color: 'var(--color-text-secondary)',
                    marginBottom: '22px'
                  }}
                >
                  {selectedSpecialty
                    ? 'Ajusta el filtro o regresa a la página de inicio para elegir otra línea.'
                    : 'Explora otra especialidad o regresa a las tres vitrinas principales.'}
                </p>
                <div style={{ display: 'flex', justifyContent: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  {selectedFamily !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSelectedFamily('all')}
                      style={{
                        minHeight: '44px',
                        padding: '0 18px',
                        border: '1px solid var(--color-gold)',
                        background: 'transparent',
                        color: 'var(--color-gold)',
                        fontSize: '10.5px',
                        letterSpacing: '0.14em',
                        textTransform: 'uppercase',
                        fontWeight: 600,
                        cursor: 'pointer'
                      }}
                    >
                      Ver todas las familias
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleReturnToVaults}
                    style={{
                      minHeight: '44px',
                      padding: '0 18px',
                      border: '1px solid var(--color-border)',
                      background: 'rgba(255,255,255,0.03)',
                      color: 'var(--color-ivory)',
                      fontSize: '10.5px',
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    {isControlledNavigation ? 'Volver al inicio' : 'Volver a las 3 vitrinas'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="adara-showroom-grid adara-showroom-hall-grid">
                {filteredProducts.map((product) => {
                  const summary = getProductCommercialSummary(product);
                  const atmosphere = resolveFragranceAtmosphere(product);

                  return (
                    <ShowroomNiche
                      key={product.id}
                      product={product}
                      summary={summary}
                      atmosphere={atmosphere}
                      visual={visual}
                      revealDelayMs={0}
                      shouldAnimateReveal={false}
                      isActiveOrigin={activeProductId === product.id}
                      isDimmedBackground={Boolean(activeProductId && activeProductId !== product.id)}
                      isFavorite={favoriteSet.has(product.id)}
                      onToggleFavorite={onToggleFavorite}
                      onInspect={onSelectProduct}
                    />
                  );
                })}
              </div>
            )}
          </>
        )}

        {/* Zócalo inferior en la vista de inicio o búsqueda global */}
        {!isDedicatedSpecialtyPage && (
          <footer className={`adara-showroom-plinth-bar${secondPlaneClass}`}>
            <div>
              <h2
                id="showroom-collection-title"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(2rem, 4vw, 3.25rem)',
                  fontWeight: 400,
                  lineHeight: 0.98,
                  margin: 0,
                  color: 'var(--color-ivory)'
                }}
              >
                {headingParts.leading}{' '}
                {headingParts.accent && (
                  <em style={{ fontStyle: 'italic', color: 'var(--color-gold)' }}>{headingParts.accent}</em>
                )}
              </h2>
              <p
                style={{
                  fontSize: '12px',
                  color: '#9a9389',
                  margin: '6px 0 0',
                  letterSpacing: '0.02em'
                }}
              >
                {hasSearch
                  ? `${filteredProducts.length} ${
                      filteredProducts.length === 1 ? 'coincidencia' : 'coincidencias'
                    } en el catálogo oficial`
                  : `Diseñador, Árabes y Nicho · ${products.length} ${
                      products.length === 1 ? 'creación' : 'creaciones'
                    } en exhibición permanente`}
              </p>
            </div>

            {isHallExpanded ? (
              <ShowroomToolbar
                families={families}
                selectedFamily={selectedFamily}
                onSelectFamily={setSelectedFamily}
                visual={visual}
              />
            ) : (
              <span className="adara-showroom-plinth-hint">
                Toca una línea para abrir su colección dedicada
              </span>
            )}
          </footer>
        )}
      </div>
    </section>
  );
};
