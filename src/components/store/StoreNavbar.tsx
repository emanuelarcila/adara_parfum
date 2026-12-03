import React, { useState, useEffect } from 'react';
import { ShoppingBag, Search, Menu, X } from 'lucide-react';
import { FragranceSpecialty } from '../../types';
import { FRAGRANCE_SPECIALTIES } from '../../services/productCatalogService';
import { getSpecialtyHref, scrollToPageTop, scrollToSectionById } from '../../lib/navigation';
import { useAdaptiveExperience } from '../../engine/adaptive';

/**
 * Propiedades recibidas por la barra de navegación superior de la tienda.
 */
interface StoreNavbarProps {
  /** Cantidad acumulada de artículos en el carrito de compras. */
  cartCount: number;
  /** Callback disparador para abrir el cajón lateral del carrito (drawer). */
  onOpenCart: () => void;
  /** Función para actualizar en tiempo real el término de búsqueda de fragancias. */
  onSearchChange: (query: string) => void;
  /** Valor actual de la consulta de búsqueda introducida por el usuario. */
  searchQuery: string;
  /** Línea activa cuando el usuario está dentro de una página dedicada de especialidad. */
  activeSpecialty?: FragranceSpecialty | null;
  /** Navega directamente hacia una línea curatorial sin regresar al inicio. */
  onSelectSpecialty?: (specialty: FragranceSpecialty) => void;
  /** Navega de regreso a la página principal de inicio. */
  onNavigateHome?: () => void;
}

/**
 * Barra de navegación principal de la boutique web ADARA PARFUM.
 *
 * @remarks
 * Implementa una barra flotante fija con efecto de vidrio líquido (liquid glass)
 * que se activa dinámicamente mediante scroll listener (offset > 40px).
 * En escritorio (`desktopPassthrough === true`) conserva intacto el comportamiento original.
 * En móviles y tabletas adapta desenfoque (`backdrop-filter`), sombras y animaciones
 * de transición del encabezado y del menú desplegable según el perfil adaptativo vigente.
 *
 * @param props - Propiedades del componente {@link StoreNavbarProps}.
 * @returns Elemento JSX que contiene la cabecera interactiva de la tienda.
 */
export const StoreNavbar: React.FC<StoreNavbarProps> = ({
  cartCount,
  onOpenCart,
  onSearchChange,
  searchQuery,
  activeSpecialty = null,
  onSelectSpecialty,
  onNavigateHome
}) => {
  const homeHref = activeSpecialty ? getSpecialtyHref(null) : '#coleccion';
  const [isScrolled, setIsScrolled] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const safeCartCount = typeof cartCount === 'number' && Number.isFinite(cartCount) && cartCount >= 0 ? Math.floor(cartCount) : 0;

  useEffect(() => {
    if (!isSearchOpen && !mobileMenuOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isSearchOpen, mobileMenuOpen]);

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

  useEffect(() => {
    let lastScrolled = window.scrollY > 40;
    setIsScrolled(lastScrolled);

    const handleScroll = () => {
      const nextScrolled = window.scrollY > 40;
      if (nextScrolled !== lastScrolled) {
        lastScrolled = nextScrolled;
        setIsScrolled(nextScrolled);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const headerClassName =
    isScrolled && desktopPassthrough && allowBlur ? 'liquid-glass-nav' : undefined;

  const headerTransition = desktopPassthrough
    ? 'padding 0.35s var(--ease-cinematic), background-color 0.35s ease, border-color 0.35s ease'
    : allowModerate
    ? 'background-color 0.18s ease, border-color 0.18s ease'
    : 'none';

  const headerBackground = isScrolled
    ? desktopPassthrough && allowBlur
      ? 'rgba(11, 11, 10, 0.88)'
      : isBasicMobile
      ? '#0b0b0a'
      : 'rgba(11, 11, 10, 0.96)'
    : 'linear-gradient(to bottom, rgba(11, 11, 10, 0.9) 0%, rgba(11, 11, 10, 0) 100%)';

  const headerBackdropFilter = isScrolled && desktopPassthrough && allowBlur ? 'blur(12px)' : 'none';

  const headerBoxShadow = isScrolled && !desktopPassthrough
    ? isBasicMobile
      ? 'none'
      : '0 6px 20px rgba(0, 0, 0, 0.5)'
    : undefined;

  const dropdownClassName = desktopPassthrough || (allowBlur && allowCinematic)
    ? 'liquid-glass mobile-nav-dropdown adara-fade-fast'
    : isBasicMobile
    ? 'mobile-nav-dropdown adara-nav-dropdown-basic'
    : 'mobile-nav-dropdown adara-nav-dropdown-balanced adara-fade-fast';

  const dropdownBackdropFilter = desktopPassthrough && allowBlur ? 'blur(20px)' : 'none';
  const dropdownBackground = desktopPassthrough || allowBlur
    ? 'rgba(11, 11, 10, 0.98)'
    : isBasicMobile
    ? '#0b0b0a'
    : 'rgba(11, 11, 10, 0.96)';

  const dropdownShadow = desktopPassthrough || allowDepth
    ? '0 20px 40px rgba(0, 0, 0, 0.85)'
    : isBasicMobile
    ? 'none'
    : '0 10px 24px rgba(0, 0, 0, 0.72)';

  return (
    <header
      className={headerClassName}
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        width: '100%',
        zIndex: 50,
        transform: 'translateZ(0)',
        padding: desktopPassthrough
          ? isScrolled
            ? '16px var(--page-gutter)'
            : '24px var(--page-gutter)'
          : '14px var(--page-gutter)',
        transition: headerTransition,
        background: headerBackground,
        backdropFilter: headerBackdropFilter,
        WebkitBackdropFilter: headerBackdropFilter,
        boxShadow: headerBoxShadow,
        borderBottom: isScrolled ? '1px solid rgba(198, 161, 91, 0.15)' : '1px solid transparent'
      }}
    >
      <div
        style={{
          maxWidth: '1440px',
          margin: '0 auto',
          display: 'grid',
          gridTemplateColumns: '1fr auto 1fr',
          alignItems: 'center'
        }}
        className="navbar-grid"
      >
        {/* Left: Navigation links (Desktop) & Menu Toggle (Mobile) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '28px' }}>
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((prev) => {
                if (!prev) setIsSearchOpen(false);
                return !prev;
              });
            }}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-ivory)',
              padding: '6px'
            }}
            className="mobile-menu-btn"
            aria-label={mobileMenuOpen ? 'Cerrar navegación' : 'Abrir navegación'}
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>

          <nav
            style={{ display: 'flex', alignItems: 'center', gap: 'clamp(14px, 1.5vw, 24px)' }}
            className="desktop-nav"
            aria-label="Navegación principal"
          >
            <a
              href={homeHref}
              onClick={(e) => {
                e.preventDefault();
                if (activeSpecialty && onNavigateHome) {
                  onNavigateHome();
                } else {
                  scrollToSectionById('coleccion', desktopPassthrough || (!isBasicMobile && allowModerate));
                }
              }}
              data-cursor={activeSpecialty ? 'INICIO' : 'VER'}
              style={{
                fontSize: '10.5px',
                letterSpacing: '0.15em',
                textTransform: 'uppercase',
                textDecoration: 'none',
                whiteSpace: 'nowrap',
                color: 'var(--color-text-secondary)',
                fontWeight: 500,
                transition: desktopPassthrough || allowModerate ? 'color 0.25s ease' : 'none'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-gold)')}
              onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--color-text-secondary)')}
            >
              {activeSpecialty ? 'Inicio' : 'Colección'}
            </a>

            {FRAGRANCE_SPECIALTIES.map((specialty) => {
              const isCurrent = activeSpecialty === specialty;
              return (
                <a
                  key={specialty}
                  href={getSpecialtyHref(specialty)}
                  aria-current={isCurrent ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    setMobileMenuOpen(false);
                    setIsSearchOpen(false);
                    if (!isCurrent && onSelectSpecialty) {
                      onSelectSpecialty(specialty);
                    }
                  }}
                  data-cursor="ENTRAR"
                  style={{
                    fontSize: '10.5px',
                    letterSpacing: '0.15em',
                    textTransform: 'uppercase',
                    textDecoration: 'none',
                    whiteSpace: 'nowrap',
                    color: isCurrent ? 'var(--color-gold)' : 'var(--color-text-secondary)',
                    fontWeight: isCurrent ? 600 : 500,
                    paddingBottom: '2px',
                    borderBottom: isCurrent ? '1px solid var(--color-gold)' : '1px solid transparent',
                    transition: desktopPassthrough || allowModerate ? 'color 0.25s ease, border-color 0.25s ease' : 'none'
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-gold)')}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.color = isCurrent ? 'var(--color-gold)' : 'var(--color-text-secondary)';
                  }}
                >
                  {specialty}
                </a>
              );
            })}
          </nav>
        </div>

        {/* Center: Brand Wordmark */}
        <div style={{ textAlign: 'center' }}>
          <a
            href={activeSpecialty ? './' : '#'}
            className="navbar-brand-link"
            aria-label="ADARA PARFUM — Ir al inicio"
            onClick={(e) => {
              e.preventDefault();
              setMobileMenuOpen(false);
              setIsSearchOpen(false);
              if (activeSpecialty && onNavigateHome) {
                onNavigateHome();
              } else {
                scrollToPageTop(desktopPassthrough || (!isBasicMobile && allowModerate));
              }
            }}
            style={{
              textDecoration: 'none',
              display: 'inline-flex',
              flexDirection: 'column',
              alignItems: 'center',
              padding: '4px 10px'
            }}
            data-cursor="INICIO"
          >
            <span
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '24px',
                letterSpacing: '0.28em',
                fontWeight: 600,
                color: 'var(--color-ivory)',
                lineHeight: 1
              }}
            >
              ADARA
            </span>
            <span
              style={{
                fontSize: '8px',
                letterSpacing: '0.42em',
                fontWeight: 600,
                color: 'var(--color-gold)',
                marginTop: '4px',
                textTransform: 'uppercase'
              }}
            >
              PARFUM
            </span>
          </a>
        </div>

        {/* Right: Actions (Search, Cart) */}
        <div
          className="navbar-actions"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: '20px'
          }}
        >
          {/* Search Toggle / Input */}
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            {isSearchOpen && (
              <div
                className="navbar-search-desktop"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  background: isBasicMobile ? '#121210' : 'rgba(23, 23, 20, 0.9)',
                  border: '1px solid var(--color-border-gold)',
                  borderRadius: '20px',
                  padding: '4px 12px',
                  gap: '6px'
                }}
              >
                <Search size={14} color="var(--color-gold)" />
                <input
                  type="text"
                  placeholder="Buscar notas, maderas..."
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  autoFocus
                  aria-label="Buscar fragancias"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--color-ivory)',
                    fontSize: '12px',
                    width: '140px',
                    outline: 'none'
                  }}
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    onSearchChange('');
                  }}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: 'var(--color-text-secondary)',
                    padding: '2px'
                  }}
                  aria-label="Cerrar buscador"
                >
                  <X size={14} />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setIsSearchOpen((prev) => !prev);
              }}
              data-cursor="BUSCAR"
              className={isSearchOpen ? 'navbar-search-toggle-mobile' : undefined}
              style={{
                background: 'none',
                border: 'none',
                color: isSearchOpen ? 'var(--color-gold)' : 'var(--color-text-secondary)',
                padding: '8px',
                display: 'flex',
                alignItems: 'center',
                transition: desktopPassthrough || allowModerate ? 'color 0.2s ease' : 'none'
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--color-gold)')}
              onMouseLeave={(e) => {
                if (!isSearchOpen) e.currentTarget.style.color = 'var(--color-text-secondary)';
              }}
              aria-label={isSearchOpen ? 'Cerrar buscador' : 'Abrir buscador'}
              aria-expanded={isSearchOpen}
            >
              {isSearchOpen ? <X size={17} /> : <Search size={17} />}
            </button>
          </div>

          {/* Cart Trigger */}
          <button
            type="button"
            onClick={onOpenCart}
            data-cursor="BOLSA"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-ivory)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '6px 12px',
              borderRadius: '20px',
              transition: desktopPassthrough
                ? 'all 0.25s ease'
                : allowModerate
                ? 'background-color 0.2s ease, opacity 0.2s ease'
                : 'none'
            }}
            className="cart-btn"
            aria-label={`Abrir bolsa con ${safeCartCount} productos`}
          >
            <ShoppingBag size={18} color="var(--color-gold)" />
            <span
              className="cart-btn-label"
              style={{
                fontSize: '11px',
                letterSpacing: '0.12em',
                fontWeight: 600,
                textTransform: 'uppercase'
              }}
            >
              Bolsa
            </span>
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                minWidth: '20px',
                height: '20px',
                padding: '0 6px',
                borderRadius: '10px',
                backgroundColor: 'rgba(198, 161, 91, 0.18)',
                color: 'var(--color-gold)',
                fontSize: '11px',
                fontWeight: 700,
                border: '1px solid rgba(198, 161, 91, 0.35)'
              }}
            >
              {safeCartCount < 10 ? `0${safeCartCount}` : safeCartCount}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile Search Dropdown Bar (prevents horizontal overflow on narrow screens <= 768px) */}
      {isSearchOpen && (
        <div
          className={isBasicMobile ? 'navbar-search-mobile-bar' : 'navbar-search-mobile-bar adara-fade-fast'}
          style={{
            display: 'none',
            position: 'absolute',
            top: '100%',
            left: 0,
            width: '100%',
            padding: '12px var(--page-gutter)',
            backgroundColor: dropdownBackground,
            backdropFilter: dropdownBackdropFilter,
            WebkitBackdropFilter: dropdownBackdropFilter,
            borderBottom: '1px solid var(--color-border-gold)',
            boxShadow: dropdownShadow,
            zIndex: 100
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              background: isBasicMobile ? '#121210' : 'rgba(23, 23, 20, 0.95)',
              border: '1px solid var(--color-border-gold)',
              borderRadius: '20px',
              padding: '8px 14px',
              gap: '8px'
            }}
          >
            <Search size={15} color="var(--color-gold)" />
            <input
              type="text"
              placeholder="Buscar notas, maderas, familias..."
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              autoFocus
              aria-label="Buscar fragancias"
              style={{
                flex: 1,
                minWidth: 0,
                background: 'transparent',
                border: 'none',
                color: 'var(--color-ivory)',
                fontSize: '13px',
                outline: 'none'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                style={{
                  background: 'none',
                  border: 'none',
                  color: 'var(--color-text-secondary)',
                  padding: '2px'
                }}
                aria-label="Limpiar búsqueda"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      )}

      {/* Mobile Menu Dropdown */}
      {mobileMenuOpen && (
        <div
          className={dropdownClassName}
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            width: '100%',
            padding: '24px var(--page-gutter)',
            borderBottom: '1px solid var(--color-border)',
            backgroundColor: dropdownBackground,
            backdropFilter: dropdownBackdropFilter,
            WebkitBackdropFilter: dropdownBackdropFilter,
            boxShadow: dropdownShadow,
            zIndex: 100
          }}
        >
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }} aria-label="Menú móvil">
            <a
              href={homeHref}
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                if (activeSpecialty && onNavigateHome) {
                  onNavigateHome();
                } else {
                  window.requestAnimationFrame(() => {
                    scrollToSectionById('coleccion', !isBasicMobile && allowModerate);
                  });
                }
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                minHeight: '44px',
                fontSize: '14px',
                letterSpacing: '0.14em',
                textTransform: 'uppercase',
                textDecoration: 'none',
                color: 'var(--color-ivory)'
              }}
            >
              {activeSpecialty ? 'Volver al inicio' : 'Colección de Perfumes'}
            </a>

            <div
              style={{
                marginTop: '6px',
                paddingTop: '10px',
                borderTop: '1px solid rgba(56, 48, 36, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px'
              }}
            >
              <span
                style={{
                  fontSize: '10px',
                  letterSpacing: '0.18em',
                  textTransform: 'uppercase',
                  color: 'var(--color-gold-deep)',
                  marginBottom: '2px'
                }}
              >
                Líneas de Perfumería
              </span>
              {FRAGRANCE_SPECIALTIES.map((specialty) => {
                const isCurrent = activeSpecialty === specialty;
                return (
                  <a
                    key={specialty}
                    href={getSpecialtyHref(specialty)}
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={(e) => {
                      e.preventDefault();
                      setMobileMenuOpen(false);
                      setIsSearchOpen(false);
                      if (!isCurrent && onSelectSpecialty) {
                        onSelectSpecialty(specialty);
                      }
                    }}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      minHeight: '44px',
                      fontSize: '13.5px',
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      textDecoration: 'none',
                      color: isCurrent ? 'var(--color-gold)' : 'var(--color-text-secondary)',
                      fontWeight: isCurrent ? 600 : 500
                    }}
                  >
                    <span>Casa {specialty}</span>
                    {isCurrent && (
                      <span style={{ fontSize: '9.5px', letterSpacing: '0.16em', color: 'var(--color-gold)' }}>
                        Actual
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
};
