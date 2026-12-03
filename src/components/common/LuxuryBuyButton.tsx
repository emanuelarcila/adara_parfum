import React from 'react';

interface SparkVector {
  sx: string;
  sy: string;
  sr: string;
  delay: string;
}

const BUY_SPARK_VECTORS: readonly SparkVector[] = [
  { sx: '-44px', sy: '-26px', sr: '-32deg', delay: '0ms' },
  { sx: '-16px', sy: '-36px', sr: '20deg', delay: '30ms' },
  { sx: '24px', sy: '-34px', sr: '-18deg', delay: '20ms' },
  { sx: '46px', sy: '-22px', sr: '36deg', delay: '45ms' },
  { sx: '-34px', sy: '24px', sr: '28deg', delay: '35ms' },
  { sx: '36px', sy: '26px', sr: '-26deg', delay: '15ms' }
];

interface LuxuryBuyButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Activa el brillo líquido continuo, foco magnético de puntero y pulso dorado. */
  ready?: boolean;
  /** Dispara la secuencia de detonación de partículas y onda expansiva. */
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
 * Combina foco luminoso reactivo al puntero, destello líquido continuo y estallido radial
 * de destellos dorados al confirmar compra usando únicamente `transform`, `opacity` y
 * variables CSS para preservar 60 FPS en PC y móvil.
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
      {enableKinetic && (
        <>
          <span className="adara-buy-cta-spotlight" aria-hidden="true" />
          <span className="adara-buy-cta-sheen" aria-hidden="true" />
        </>
      )}

      {enableKinetic && detonated && (
        <span className="adara-buy-cta-sparks" aria-hidden="true">
          {BUY_SPARK_VECTORS.map((spark, index) => (
            <span
              key={index}
              className="adara-buy-spark"
              style={
                {
                  '--sx': spark.sx,
                  '--sy': spark.sy,
                  '--sr': spark.sr,
                  animationDelay: spark.delay
                } as React.CSSProperties
              }
            />
          ))}
        </span>
      )}

      {children}
    </button>
  );
};
