import React from 'react';
import { Product } from '../../../types';
import { SHOWROOM_STONE_SHELL_IMAGE, resolveImageUrl } from '../../../data/mockData';
import { ProductImage } from '../../common/ProductImage';
import { ShowroomVisualProfile } from './showroomAtmosphere';

interface ShowroomBasaltCavityProps {
  /** Fragancia exhibida dentro de la cavidad de basalto tallada. */
  product: Product;
  /** Perfil visual ya resuelto por el AAEE. */
  visual: ShowroomVisualProfile;
  /** Contexto visual: tarjeta empotrada de galería o cámara monumental expandida. */
  variant: 'gallery' | 'stage';
  /** Estado de emergencia en escenario expandido (`ProductDetailModal`). */
  isEmerged?: boolean;
  /** Tamaño de imagen de respaldo al cargar. */
  fallbackSize?: 'card' | 'modal';
  /** Referencia al contenedor raíz del bloque de piedra (para FLIP). */
  cavityRef?: React.Ref<HTMLDivElement>;
  /** Referencia al recipiente del frasco para animar su salida desde el empotrado. */
  bottleRef?: React.Ref<HTMLDivElement>;
}

/**
 * Arquitectura compartida de nicho empotrado en piedra volcánica de basalto negro.
 *
 * @remarks
 * Garantiza continuidad física entre los nichos de la galería abierta (`gallery`) y la
 * vista expandida de explicación (`stage`): el mismo muro tallado de basalto real con
 * luz cenital orgánica aloja en su cavidad interior la fotografía real del frasco sobre
 * la repisa bruñida, evitando reproducciones duplicadas o haces triangulares sintéticos.
 */
export const ShowroomBasaltCavity: React.FC<ShowroomBasaltCavityProps> = ({
  product,
  visual,
  variant,
  isEmerged = false,
  fallbackSize = 'card',
  cavityRef,
  bottleRef
}) => {
  const stoneShellUrl = resolveImageUrl(SHOWROOM_STONE_SHELL_IMAGE);
  const isStage = variant === 'stage';

  return (
    <div
      ref={cavityRef}
      className={
        isStage
          ? 'adara-showroom-detail-alcove adara-showroom-basalt-cavity'
          : 'adara-showroom-chamber adara-showroom-basalt-cavity'
      }
      style={!isStage ? { transition: visual.nicheTransition } : undefined}
    >
      {/* Capa base: Nicho real tallado en piedra volcánica con repisa y luz orgánica superior */}
      <img
        src={stoneShellUrl}
        alt=""
        aria-hidden="true"
        loading="eager"
        decoding="async"
        className="adara-showroom-stone-shell"
      />

      {/* Fundido perimetral hacia el muro oscuro #060605 */}
      <div className="adara-showroom-vault-feather" aria-hidden="true" />

      {/* Halos minerales suaves detrás de la cavidad (solo perfiles con profundidad/luz) */}
      {visual.useFragranceAmbientAura && (
        <div
          className={isStage ? 'adara-showroom-detail-wash' : 'adara-showroom-aura'}
          aria-hidden="true"
        />
      )}

      {/* Cavidad interior real sobre la repisa bruñida donde reposa y emerge el frasco */}
      <div className="adara-showroom-specimen-socket">
        <div className="adara-showroom-shelf-shadow" aria-hidden="true" />

        <div
          ref={bottleRef}
          className={`adara-showroom-bottle-vessel${
            isStage && isEmerged ? ' is-emerged' : ''
          }`}
          style={!isStage ? { transition: visual.imageTransition } : undefined}
        >
          <ProductImage
            product={product}
            loading="eager"
            imgClassName="adara-showroom-specimen-image"
            fallbackSize={fallbackSize}
          />
          <div className="adara-showroom-bottle-feather" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
};
