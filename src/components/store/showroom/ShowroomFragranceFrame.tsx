import React from 'react';
import { Product } from '../../../types';
import { ProductImage } from '../../common/ProductImage';
import { ShowroomVisualProfile } from './showroomAtmosphere';

interface ShowroomFragranceFrameProps {
  /** Fragancia exhibida con su fotografía oficial limpia sin marco de piedra. */
  product: Product;
  /** Perfil visual ya resuelto por el AAEE. */
  visual: ShowroomVisualProfile;
  /** Contexto visual: tarjeta limpia en la colección abierta o escenario expandido. */
  variant: 'gallery' | 'stage';
  /** Estado de realce emergente cuando se abre en detalle. */
  isEmerged?: boolean;
  /** Tamaño de imagen de respaldo al cargar. */
  fallbackSize?: 'card' | 'modal';
  /** Referencia al contenedor raíz del marco para la transición espacial FLIP. */
  frameRef?: React.Ref<HTMLDivElement>;
  /** Referencia al plano de la botella para animar su salida/acercamiento al abrir. */
  bottleRef?: React.Ref<HTMLDivElement>;
}

/**
 * Marco limpio y arquitectónico para exhibir únicamente la imagen oficial de cada fragancia.
 *
 * @remarks
 * Compartido entre las tarjetas de la sala abierta (`ShowroomNiche`) y el escenario de
 * explicación (`ProductDetailModal`) para mantener continuidad espacial exacta durante la
 * expansión FLIP con aumento, segundo plano y realce frontal sin añadir roca ni bordes artificiales.
 */
export const ShowroomFragranceFrame: React.FC<ShowroomFragranceFrameProps> = ({
  product,
  visual,
  variant,
  isEmerged = false,
  fallbackSize = 'card',
  frameRef,
  bottleRef
}) => {
  const isStage = variant === 'stage';

  return (
    <div
      ref={frameRef}
      className={isStage ? 'adara-showroom-detail-alcove' : 'adara-showroom-chamber'}
      style={!isStage ? { transition: visual.nicheTransition } : undefined}
    >
      {visual.useFragranceAmbientAura && (
        <div
          className={isStage ? 'adara-showroom-detail-wash' : 'adara-showroom-aura'}
          aria-hidden="true"
        />
      )}

      <div
        ref={bottleRef}
        className={`adara-showroom-bottle-vessel${isStage && isEmerged ? ' is-emerged' : ''}`}
        style={!isStage ? { transition: visual.imageTransition } : undefined}
      >
        <ProductImage
          product={product}
          loading="eager"
          decoding={isStage ? 'sync' : 'async'}
          imgClassName="adara-showroom-specimen-image"
          fallbackSize={fallbackSize}
        />
      </div>

      <div className="adara-showroom-vignette" aria-hidden="true" />
    </div>
  );
};
