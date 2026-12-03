import React from 'react';
import { Heart, Home, Search, ShoppingBag } from 'lucide-react';

interface MobileBottomDockProps {
  /** Ruta o pestaña activa actualmente resaltada en el dock. */
  activeAction: 'home' | 'search' | 'favorites' | 'cart';
  /** Cantidad de fragancias guardadas en favoritos. */
  favoriteCount: number;
  /** Cantidad total de unidades en el carrito. */
  cartCount: number;
  /** Oculta temporalmente el dock cuando un modal de detalle ocupa toda la pantalla. */
  isHidden?: boolean;
  /** Navega de regreso al inicio y cierra cajones abiertos. */
  onGoHome: () => void;
  /** Abre o alterna el buscador instantáneo móvil. */
  onOpenSearch: () => void;
  /** Abre el panel de favoritos con acceso directo al carrito. */
  onOpenFavorites: () => void;
  /** Abre el carrito / bolsa lateral. */
  onOpenCart: () => void;
}

/**
 * Barra de acción inferior fija para teléfonos (`<= 768px`): Inicio, Buscar, Favoritos y Carrito.
 *
 * @remarks
 * Diseñada para alcance inmediato con el pulgar (`min-height: 48px`), contadores numéricos
 * dinámicos que reaccionan en vivo al añadir/quitar favoritos o frascos, y cero destello azul táctil.
 */
export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  activeAction,
  favoriteCount,
  cartCount,
  isHidden = false,
  onGoHome,
  onOpenSearch,
  onOpenFavorites,
  onOpenCart
}) => {
  if (isHidden) return null;

  const safeFavCount =
    typeof favoriteCount === 'number' && Number.isFinite(favoriteCount) && favoriteCount >= 0
      ? Math.floor(favoriteCount)
      : 0;
  const safeCartCount =
    typeof cartCount === 'number' && Number.isFinite(cartCount) && cartCount >= 0
      ? Math.floor(cartCount)
      : 0;

  return (
    <nav
      data-testid="mobile-bottom-dock"
      className="adara-mobile-dock"
      aria-label="Acciones rápidas móviles"
    >
      <button
        type="button"
        onClick={onGoHome}
        className={`adara-mobile-dock-btn${activeAction === 'home' ? ' is-active' : ''}`}
        aria-current={activeAction === 'home' ? 'page' : undefined}
      >
        <span className="adara-mobile-dock-icon-wrap">
          <Home size={19} aria-hidden="true" />
        </span>
        <span className="adara-mobile-dock-label">Inicio</span>
      </button>

      <button
        type="button"
        onClick={onOpenSearch}
        className={`adara-mobile-dock-btn${activeAction === 'search' ? ' is-active' : ''}`}
        aria-expanded={activeAction === 'search'}
      >
        <span className="adara-mobile-dock-icon-wrap">
          <Search size={19} aria-hidden="true" />
        </span>
        <span className="adara-mobile-dock-label">Buscar</span>
      </button>

      <button
        type="button"
        onClick={onOpenFavorites}
        className={`adara-mobile-dock-btn${activeAction === 'favorites' ? ' is-active' : ''}`}
        aria-expanded={activeAction === 'favorites'}
        aria-label={`Favoritos (${safeFavCount})`}
      >
        <span className="adara-mobile-dock-icon-wrap">
          <Heart
            size={19}
            fill={safeFavCount > 0 ? 'var(--color-gold)' : 'none'}
            color={safeFavCount > 0 || activeAction === 'favorites' ? 'var(--color-gold)' : 'currentColor'}
            aria-hidden="true"
          />
          <span
            key={`fav-${safeFavCount}`}
            data-testid="mobile-dock-fav-badge"
            className={`adara-mobile-dock-badge${safeFavCount > 0 ? ' is-populated' : ''}`}
          >
            {safeFavCount}
          </span>
        </span>
        <span className="adara-mobile-dock-label">Favoritos</span>
      </button>

      <button
        type="button"
        onClick={onOpenCart}
        className={`adara-mobile-dock-btn${activeAction === 'cart' ? ' is-active' : ''}`}
        aria-expanded={activeAction === 'cart'}
        aria-label={`Carrito (${safeCartCount})`}
      >
        <span className="adara-mobile-dock-icon-wrap">
          <ShoppingBag size={19} aria-hidden="true" />
          <span
            key={`cart-${safeCartCount}`}
            data-testid="mobile-dock-cart-badge"
            className={`adara-mobile-dock-badge${safeCartCount > 0 ? ' is-populated' : ''}`}
          >
            {safeCartCount}
          </span>
        </span>
        <span className="adara-mobile-dock-label">Carrito</span>
      </button>
    </nav>
  );
};
