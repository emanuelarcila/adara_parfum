import React from 'react';
import { PowderBurstTrails } from './PowderBurstTrails';

interface LuxuryBuyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Activa el brillo líquido continuo, foco magnético de puntero y pulso dorado. */
  ready?: boolean;
  /** Dispara la secuencia de detonación de partículas de pólvora y onda expansiva. */
  detonated?: boolean;
  /** Respeta perfil BASIC sin animaciones costosas en hardware limitado. */
  basicMode?: boolean;
  /** Etiqueta para el cursor interactivo de escritorio. */
  cursorLabel?: string;
  children: React.ReactNode;
}

/**
 * Botón de compra cinético compartido por la ficha de producto y el checkout de bolsa.
 *
 * @remarks
 * Combina foco luminoso reactivo al puntero, destello líquido continuo y estelas
 * descendentes de pólvora dorada al confirmar compra mediante `transform` y `opacity`.
 */
export const LuxuryBuyButton: React.FC<LuxuryBuyButtonProps> = ({
  ready = false,
  detonated = false,
  basicMode = false,
  cursorLabel,
  className = '',
  onPointerMove,
  onPointerLeave,
  children,
  ...rest
}) => {
  const enableKinetic = ready && !basicMode;

  const handlePointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    onPointerMove?.(event);
    if (!enableKinetic || event.pointerType === 'touch') return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const nx = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
    const tiltY = ((nx - 0.5) * 4.5).toFixed(2);
    const tiltX = ((0.5 - ny) * 3.5).toFixed(2);

    event.currentTarget.style.setProperty('--cta-mx', `${(nx * 100).toFixed(1)}%`);
    event.currentTarget.style.setProperty('--cta-my', `${(ny * 100).toFixed(1)}%`);
    event.currentTarget.style.setProperty('--cta-rx', `${tiltX}deg`);
    event.currentTarget.style.setProperty('--cta-ry', `${tiltY}deg`);
  };

  const handlePointerLeave = (event: React.PointerEvent<HTMLButtonElement>) => {
    onPointerLeave?.(event);
    if (!enableKinetic) return;
    event.currentTarget.style.setProperty('--cta-mx', '50%');
    event.currentTarget.style.setProperty('--cta-my', '50%');
    event.currentTarget.style.setProperty('--cta-rx', '0deg');
    event.currentTarget.style.setProperty('--cta-ry', '0deg');
  };

  return (
    <button
      {...rest}
      data-cursor={ready ? cursorLabel : undefined}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`adara-buy-cta${ready ? ' is-ready' : ''}${
        detonated ? ' is-detonated' : ''
      }${basicMode ? ' is-basic' : ''}${className ? ` ${className}` : ''}`}
    >
      <PowderBurstTrails variant="button" active={enableKinetic && detonated} />

      {enableKinetic && (
        <>
          <span className="adara-buy-cta-spotlight" aria-hidden="true" />
          <span className="adara-buy-cta-sheen" aria-hidden="true" />
        </>
      )}

      {children}
    </button>
  );
};
