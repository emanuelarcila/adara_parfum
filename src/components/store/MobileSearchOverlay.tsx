import React, { useEffect, useMemo } from 'react';
import { Heart, Search, X } from 'lucide-react';
import { Product } from '../../types';
import {
  getProductCommercialSummary,
  matchesProductSearch,
  resolveProductSpecialty
} from '../../services/productCatalogService';
import { ProductImage } from '../common/ProductImage';

const QUICK_SEARCH_TERMS = ['Oud', 'Rosa', 'Ámbar', 'Cuero', 'Sándalo', 'Vetiver'] as const;

interface MobileSearchOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  products: Product[];
  favoriteIds: string[];
  onToggleFavorite: (product: Product) => void;
  onInspectProduct: (product: Product) => void;
}

/**
 * Buscador rápido de pantalla completa para móviles con chips de notas y apertura instantánea.
 */
export const MobileSearchOverlay: React.FC<MobileSearchOverlayProps> = ({
  isOpen,
  onClose,
  searchQuery,
  onSearchChange,
  products,
  favoriteIds,
  onToggleFavorite,
  onInspectProduct
}) => {
  const favoriteSet = useMemo(() => new Set(favoriteIds), [favoriteIds]);

  const results = useMemo(() => {
    const active = products.filter((p) => p.status !== 'paused');
    const trimmed = searchQuery.trim();
    if (!trimmed) return active;
    return active.filter((p) => matchesProductSearch(p, trimmed));
  }, [products, searchQuery]);

  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || typeof document === 'undefined') return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('keydown', handleEsc);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      data-testid="mobile-search-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Buscador de fragancias"
      className="adara-mobile-search-overlay"
    >
      <div className="adara-mobile-search-header">
        <div className="adara-mobile-search-input-box">
          <Search size={16} color="var(--color-gold)" aria-hidden="true" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Busca oud, cuero, cítrico, marca..."
            aria-label="Buscar fragancias"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              aria-label="Limpiar búsqueda"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--color-text-secondary)',
                padding: '4px'
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar buscador"
          style={{
            background: 'none',
            border: '1px solid var(--color-border)',
            borderRadius: '4px',
            color: 'var(--color-ivory)',
            minWidth: '40px',
            minHeight: '40px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
        >
          <X size={18} />
        </button>
      </div>

      <div className="adara-mobile-search-chips">
        {QUICK_SEARCH_TERMS.map((term) => {
          const isSelected = searchQuery.toLowerCase() === term.toLowerCase();
          return (
            <button
              key={term}
              type="button"
              onClick={() => onSearchChange(isSelected ? '' : term)}
              className={`adara-mobile-search-chip${isSelected ? ' is-selected' : ''}`}
            >
              {term}
            </button>
          );
        })}
      </div>

      <div className="adara-mobile-search-results">
        {results.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'var(--color-text-secondary)', padding: '32px 12px', fontSize: '13px' }}>
            Sin resultados para "{searchQuery.trim()}". Prueba otro acorde o nota.
          </p>
        ) : (
          results.map((product) => {
            const summary = getProductCommercialSummary(product);
            const isFav = favoriteSet.has(product.id);
            return (
              <div key={product.id} className="adara-mobile-search-item">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onInspectProduct(product);
                  }}
                  className="adara-mobile-search-item-btn"
                >
                  <div className="adara-mobile-search-thumb">
                    <ProductImage
                      product={product}
                      fallbackSize="thumb"
                      imgStyle={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                  <div style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <span style={{ fontSize: '9.5px', letterSpacing: '0.14em', textTransform: 'uppercase', color: 'var(--color-gold-deep)' }}>
                      {resolveProductSpecialty(product)} · {product.family}
                    </span>
                    <div style={{ fontSize: '15px', fontWeight: 600, color: 'var(--color-ivory)' }}>
                      {product.name}
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--color-text-secondary)' }}>
                      {summary.priceDisplay}{!summary.isAvailable ? ' · Agotado' : ''}
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleFavorite(product)}
                  aria-pressed={isFav}
                  aria-label={isFav ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`}
                  className={`adara-card-fav-inline${isFav ? ' is-active' : ''}`}
                >
                  <Heart
                    size={16}
                    fill={isFav ? 'var(--color-gold)' : 'none'}
                    color={isFav ? 'var(--color-gold)' : 'var(--color-text-secondary)'}
                  />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
