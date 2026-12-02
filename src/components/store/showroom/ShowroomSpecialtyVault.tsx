import React from 'react';
import { ArrowRight } from 'lucide-react';
import { FragranceSpecialty } from '../../../types';
import {
  buildShowroomLightingVariables,
  ShowroomSpecialtyDescriptor,
  ShowroomVisualProfile
} from './showroomAtmosphere';

interface ShowroomSpecialtyVaultProps {
  vault: ShowroomSpecialtyDescriptor;
  productCount: number;
  visual: ShowroomVisualProfile;
  revealDelayMs: number;
  shouldAnimateReveal: boolean;
  onEnterSpecialty: (specialty: FragranceSpecialty) => void;
  buttonRef?: (el: HTMLButtonElement | null) => void;
}

/**
 * Portal arquitectónico monumental empotrado en basalto negro para una de las
 * tres especialidades curatoriales del showroom: Diseñador, Árabes o Nicho.
 *
 * @remarks
 * Renderiza fotografía arquitectónica fotorrealista con cavidad tallada real,
 * viñeta perimetral que funde los bordes de piedra con el fondo oscuro `#060605`
 * y placa editorial limpia debajo de la repisa sin elementos que obstruyan el frasco.
 */
export const ShowroomSpecialtyVault: React.FC<ShowroomSpecialtyVaultProps> = ({
  vault,
  productCount,
  visual,
  revealDelayMs,
  shouldAnimateReveal,
  onEnterSpecialty,
  buttonRef
}) => {
  const lightingVars = buildShowroomLightingVariables(vault.atmosphere, visual);
  const countLabel =
    productCount === 0
      ? 'Curaduría en preparación'
      : productCount === 1
      ? '1 creación en vitrina'
      : `${productCount} creaciones en vitrina`;

  return (
    <article
      className={`adara-showroom-vault ${visual.nicheModifierClassName}${
        shouldAnimateReveal ? ' adara-showroom-reveal' : ''
      }`}
      data-specialty={vault.id}
      style={{
        ...(lightingVars as React.CSSProperties),
        ...(shouldAnimateReveal && revealDelayMs > 0
          ? { animationDelay: `${revealDelayMs}ms` }
          : undefined)
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        onClick={() => onEnterSpecialty(vault.id)}
        className="adara-showroom-vault-trigger"
        data-cursor="ENTRAR"
        aria-label={`Abrir especialidad ${vault.title}, ${vault.eyebrow}, ${countLabel}`}
      >
        {/* Escena fotorrealista de nicho empotrado en roca volcánica negra */}
        <div
          className="adara-showroom-vault-recess"
          style={{ transition: visual.nicheTransition }}
        >
          <img
            src={vault.vaultImageUrl}
            alt={`Vitrina empotrada en piedra basalto — ${vault.title}`}
            loading="eager"
            decoding="async"
            className="adara-showroom-vault-photo"
            style={{
              transition: visual.imageTransition,
              willChange: visual.useScrollReveal ? 'transform' : 'auto'
            }}
          />
          {/* Fundido orgánico de bordes hacia #060605 para continuidad del muro */}
          <div className="adara-showroom-vault-feather" aria-hidden="true" />
        </div>

        {/* Placa arquitectónica silenciosa bajo la repisa de piedra */}
        <div className="adara-showroom-vault-caption">
          <span className="adara-showroom-vault-eyebrow">
            {vault.numeral} · {vault.eyebrow}
          </span>
          <h3 className="adara-showroom-vault-title">{vault.title}</h3>
          <p className="adara-showroom-vault-tagline">{vault.tagline}</p>
          <div className="adara-showroom-vault-meta">
            <span>{countLabel}</span>
            <span className="adara-showroom-vault-cta" style={{ transition: visual.pillTransition }}>
              <span>Ver colección</span>
              <ArrowRight size={13} aria-hidden="true" />
            </span>
          </div>
        </div>
      </button>
    </article>
  );
};
