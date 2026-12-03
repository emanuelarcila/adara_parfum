import React, { useEffect } from 'react';
import { Heart, ShoppingBag, Sparkles, Trash2, X } from 'lucide-react';
import { Product, ProductVariantItem } from '../../types';
import { formatCOP } from '../../data/mockData';
import {
  getProductCommercialSummary,
  resolveDefaultSelectableVariant,
  resolveProductSpecialty
} from '../../services/productCatalogService';
import { useAdaptiveExperience } from '../../engine/adaptive';
import { ProductImage } from '../common/ProductImage';

interface FavoritesDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  favorites: Product[];
  onRemoveFavorite: (product: Product) => void;
  onInspectProduct: (product: Product, variantId?: string | null) => void;
  onAddToCart: (product: Product, quantity: number, variant?: ProductVariantItem) => void;
}

/**
 * Cajón interactivo de Favoritos sincronizado con el contador del dock móvil.
 */
export const FavoritesDrawer: React.FC<FavoritesDrawerProps> = ({
  isOpen,
  onClose,
  favorites,
  onRemoveFavorite,
  onInspectProduct,
  onAddToCart
}) => {
  const { desktopPassthrough, profile } = useAdaptiveExperience();
  const isBasicMobile = !desktopPassthrough && profile === 'BASIC';

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || typeof document === 'undefined') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="favorites-drawer"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 200,
        display: 'flex',
        justifyContent: 'flex-end'
      }}
    >
      <div
        onClick={onClose}
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: isBasicMobile ? 'rgba(6, 6, 5, 0.9)' : 'rgba(6, 6, 5, 0.72)',
          backdropFilter: !isBasicMobile && desktopPassthrough ? 'blur(8px)' : 'none',
          WebkitBackdropFilter: !isBasicMobile && desktopPassthrough ? 'blur(8px)' : 'none'
        }}
        aria-hidden="true"
      />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Fragancias Favoritas"
        style={{
          position: 'relative',
          width: '100%',
          maxWidth: '430px',
          height: '100%',
          backgroundColor: isBasicMobile ? '#0e0e0c' : 'rgba(13, 12, 11, 0.98)',
          borderLeft: '1px solid var(--color-border-gold)',
          display: 'flex',
          flexDirection: 'column',
          zIndex: 10
        }}
      >
        <div
          style={{
            padding: '20px 22px',
            borderBottom: '1px solid var(--color-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Heart size={18} color="var(--color-gold)" fill="var(--color-gold)" aria-hidden="true" />
            <div>
              <h2 style={{ fontSize: '18px', margin: 0, color: 'var(--color-ivory)' }}>
                Tus Favoritos
              </h2>
              <span style={{ fontSize: '11px', color: 'var(--color-text-tertiary)' }}>
                {favorites.length} {favorites.length === 1 ? 'fragancia guardada' : 'fragancias guardadas'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar favoritos"
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--color-text-secondary)',
              minWidth: '40px',
              minHeight: '40px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer'
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '16px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px'
          }}
        >
          {favorites.length === 0 ? (
            <div style={{ margin: 'auto', textAlign: 'center', padding: '32px 12px' }}>
              <Sparkles size={26} color="var(--color-gold)" style={{ margin: '0 auto 12px' }} />
              <h3 style={{ fontSize: '18px', color: 'var(--color-ivory)', marginBottom: '6px' }}>
                Aún sin favoritos
              </h3>
              <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', lineHeight: 1.6 }}>
                Toca el corazón en cualquier frasco para guardarlo aquí y añadirlo al carrito en un toque.
              </p>
            </div>
          ) : (
            favorites.map((product) => {
              const summary = getProductCommercialSummary(product);
              const defaultVariant = resolveDefaultSelectableVariant(product);
              const canBuy = defaultVariant
                ? defaultVariant.status === 'active' && defaultVariant.stock > 0 && (defaultVariant.priceCOP ?? 0) > 0
                : summary.canPurchase;
              const priceLabel = defaultVariant && defaultVariant.priceCOP
                ? `${defaultVariant.volume} · ${formatCOP(defaultVariant.priceCOP)}`
                : summary.priceDisplay;

              return (
                <div
                  key={product.id}
                  style={{
                    display: 'flex',
                    gap: '12px',
                    padding: '12px',
                    borderRadius: '4px',
                    border: '1px solid rgba(198, 161, 91, 0.24)',
                    backgroundColor: 'rgba(255, 255, 255, 0.02)',
                    alignItems: 'center'
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onInspectProduct(product, defaultVariant?.id ?? null);
                    }}
                    style={{
                      width: '56px',
                      height: '68px',
                      flexShrink: 0,
                      padding: 0,
                      border: 'none',
                      borderRadius: '3px',
                      overflow: 'hidden',
                      backgroundColor: '#111',
                      cursor: 'pointer'
                    }}
                    aria-label={`Ver ${product.name}`}
                  >
                    <ProductImage
                      product={product}
                      fallbackSize="thumb"
                      imgStyle={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </button>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ fontSize: '9.5px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-gold-deep)' }}>
                      {resolveProductSpecialty(product)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onInspectProduct(product, defaultVariant?.id ?? null);
                      }}
                      style={{
                        display: 'block',
                        background: 'none',
                        border: 'none',
                        padding: 0,
                        textAlign: 'left',
                        fontSize: '15px',
                        fontWeight: 600,
                        color: 'var(--color-ivory)',
                        cursor: 'pointer'
                      }}
                    >
                      {product.name}
                    </button>
                    <p style={{ margin: '2px 0 8px', fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                      {priceLabel}
                    </p>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => onAddToCart(product, 1, defaultVariant || undefined)}
                        style={{
                          minHeight: '34px',
                          padding: '0 12px',
                          borderRadius: '2px',
                          border: 'none',
                          backgroundColor: canBuy ? 'var(--color-gold)' : 'rgba(255, 255, 255, 0.06)',
                          color: canBuy ? 'var(--color-obsidian)' : 'var(--color-text-tertiary)',
                          fontSize: '10px',
                          fontWeight: 700,
                          letterSpacing: '0.12em',
                          textTransform: 'uppercase',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: canBuy ? 'pointer' : 'not-allowed'
                        }}
                      >
                        <ShoppingBag size={12} aria-hidden="true" />
                        <span>{canBuy ? 'Añadir' : 'Agotado'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onRemoveFavorite(product)}
                        aria-label={`Quitar ${product.name} de favoritos`}
                        style={{
                          minWidth: '34px',
                          minHeight: '34px',
                          borderRadius: '2px',
                          border: '1px solid rgba(255, 255, 255, 0.1)',
                          background: 'transparent',
                          color: 'var(--color-text-tertiary)',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
