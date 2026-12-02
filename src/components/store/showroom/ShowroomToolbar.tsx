import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import { CatalogSortOption } from '../../../services/productCatalogService';
import { ShowroomVisualProfile } from './showroomAtmosphere';

export interface ShowroomFamilyOption {
  id: string;
  label: string;
}

interface ShowroomToolbarProps {
  families: ShowroomFamilyOption[];
  selectedFamily: string;
  onSelectFamily: (familyId: string) => void;
  sortBy: CatalogSortOption;
  onSortChange: (sortBy: CatalogSortOption) => void;
  searchQuery: string;
  resultCount: number;
  totalCount: number;
  visual: ShowroomVisualProfile;
}

/**
 * Riel curatorial de filtros por familia olfativa y ordenamiento para el Showroom.
 *
 * @remarks
 * Sustituye barras comerciales redondeadas con desenfoques pesados por una línea
 * arquitectónica horizontal de alto contraste, manteniendo blancos táctiles >= 44px
 * y el estado de filtrado comercial existente.
 */
export const ShowroomToolbar: React.FC<ShowroomToolbarProps> = ({
  families,
  selectedFamily,
  onSelectFamily,
  sortBy,
  onSortChange,
  searchQuery,
  resultCount,
  totalCount,
  visual
}) => {
  const selectBg = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC'
    ? '#171714'
    : visual.useBackdropBlur
    ? 'rgba(23, 23, 20, 0.9)'
    : 'rgba(23, 23, 20, 0.96)';

  const hasSearch = searchQuery.trim().length > 0;

  return (
    <div
      className={`adara-showroom-toolbar ${visual.toolbarModifierClassName}`}
      role="region"
      aria-label="Controles de curaduría de la colección"
    >
      {/* Filtros editoriales por familia olfativa */}
      <div className="adara-showroom-filter-list">
        {families.map((fam) => {
          const active = selectedFamily === fam.id;
          return (
            <button
              key={fam.id}
              type="button"
              onClick={() => onSelectFamily(fam.id)}
              aria-pressed={active}
              data-cursor="FILTRO"
              className="adara-showroom-filter-tab"
              style={{
                transition: visual.pillTransition
              }}
            >
              {fam.label}
            </button>
          );
        })}
      </div>

      {/* Estado de búsqueda + Selector de orden */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          flexWrap: 'wrap'
        }}
      >
        {hasSearch && (
          <span
            style={{
              fontSize: '11px',
              color: 'var(--color-text-secondary)',
              letterSpacing: '0.04em'
            }}
          >
            Mostrando {resultCount} de {totalCount}
          </span>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <SlidersHorizontal size={14} color="var(--color-gold)" aria-hidden="true" />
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
            onChange={(e) => onSortChange(e.target.value as CatalogSortOption)}
            style={{
              backgroundColor: selectBg,
              border: '1px solid var(--color-border)',
              color: 'var(--color-ivory)',
              minHeight: '40px',
              padding: '6px 12px',
              borderRadius: '2px',
              fontSize: '12px',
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
  );
};
