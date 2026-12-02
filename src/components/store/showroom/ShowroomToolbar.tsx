import React from 'react';
import { ShowroomVisualProfile } from './showroomAtmosphere';

export interface ShowroomFamilyOption {
  id: string;
  label: string;
}

interface ShowroomToolbarProps {
  families: ShowroomFamilyOption[];
  selectedFamily: string;
  onSelectFamily: (familyId: string) => void;
  visual: ShowroomVisualProfile;
}

/**
 * Riel curatorial minimalista integrado sobre el zócalo inferior de la galería.
 *
 * @remarks
 * Mantiene el muro de nichos despejado y permite filtrar por familias olfativas
 * dinámicas conservando objetivos táctiles >= 44 px y acentos tipográficos sobrios.
 */
export const ShowroomToolbar: React.FC<ShowroomToolbarProps> = ({
  families,
  selectedFamily,
  onSelectFamily,
  visual
}) => {
  return (
    <div
      className="adara-showroom-filter-list"
      role="region"
      aria-label="Filtros por familia olfativa"
    >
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
  );
};
