import React from 'react';

interface PowderTrajectory {
  originX: string;
  originY: string;
  bx: string;
  by: string;
  fx: string;
  fy: string;
  ex: string;
  ey: string;
  brot: string;
  erot: string;
  len: string;
  delay: string;
}

const CARD_POWDER_TRAILS: readonly PowderTrajectory[] = [
  { originX: '18%', originY: '26%', bx: '-34px', by: '-34px', fx: '-52px', fy: '18px', ex: '-64px', ey: '86px', brot: '-46deg', erot: '-168deg', len: '34px', delay: '0ms' },
  { originX: '42%', originY: '18%', bx: '-12px', by: '-42px', fx: '-24px', fy: '14px', ex: '-32px', ey: '92px', brot: '-18deg', erot: '-176deg', len: '38px', delay: '35ms' },
  { originX: '68%', originY: '20%', bx: '8px', by: '-38px', fx: '-4px', fy: '20px', ex: '-14px', ey: '88px', brot: '14deg', erot: '176deg', len: '34px', delay: '20ms' },
  { originX: '88%', originY: '28%', bx: '14px', by: '-28px', fx: '12px', fy: '26px', ex: '8px', ey: '96px', brot: '28deg', erot: '172deg', len: '30px', delay: '50ms' },
  { originX: '10%', originY: '52%', bx: '-52px', by: '-18px', fx: '-70px', fy: '30px', ex: '-78px', ey: '98px', brot: '-68deg', erot: '-162deg', len: '36px', delay: '15ms' },
  { originX: '14%', originY: '78%', bx: '-42px', by: '6px', fx: '-58px', fy: '48px', ex: '-66px', ey: '112px', brot: '-102deg', erot: '-166deg', len: '30px', delay: '55ms' },
  { originX: '34%', originY: '84%', bx: '-18px', by: '14px', fx: '-28px', fy: '56px', ex: '-34px', ey: '118px', brot: '-142deg', erot: '-174deg', len: '32px', delay: '40ms' },
  { originX: '62%', originY: '84%', bx: '6px', by: '12px', fx: '-2px', fy: '54px', ex: '-8px', ey: '114px', brot: '148deg', erot: '176deg', len: '32px', delay: '25ms' },
  { originX: '84%', originY: '76%', bx: '12px', by: '8px', fx: '10px', fy: '50px', ex: '6px', ey: '108px', brot: '122deg', erot: '172deg', len: '28px', delay: '65ms' },
  { originX: '52%', originY: '48%', bx: '-62px', by: '-30px', fx: '-82px', fy: '24px', ex: '-90px', ey: '104px', brot: '-56deg', erot: '-165deg', len: '40px', delay: '10ms' }
];

const BUTTON_POWDER_TRAILS: readonly PowderTrajectory[] = [
  { originX: '22%', originY: '35%', bx: '-38px', by: '-34px', fx: '-54px', fy: '12px', ex: '-62px', ey: '76px', brot: '-48deg', erot: '-166deg', len: '32px', delay: '0ms' },
  { originX: '38%', originY: '24%', bx: '-14px', by: '-44px', fx: '-24px', fy: '10px', ex: '-30px', ey: '82px', brot: '-20deg', erot: '-174deg', len: '36px', delay: '25ms' },
  { originX: '56%', originY: '22%', bx: '12px', by: '-42px', fx: '20px', fy: '12px', ex: '26px', ey: '80px', brot: '22deg', erot: '172deg', len: '36px', delay: '15ms' },
  { originX: '78%', originY: '35%', bx: '38px', by: '-32px', fx: '52px', fy: '14px', ex: '60px', ey: '78px', brot: '48deg', erot: '166deg', len: '32px', delay: '35ms' },
  { originX: '14%', originY: '66%', bx: '-46px', by: '-12px', fx: '-62px', fy: '34px', ex: '-68px', ey: '90px', brot: '-76deg', erot: '-162deg', len: '30px', delay: '20ms' },
  { originX: '86%', originY: '66%', bx: '44px', by: '-10px', fx: '58px', fy: '34px', ex: '64px', ey: '88px', brot: '76deg', erot: '162deg', len: '30px', delay: '45ms' },
  { originX: '44%', originY: '78%', bx: '-18px', by: '14px', fx: '-26px', fy: '52px', ex: '-30px', ey: '98px', brot: '-138deg', erot: '-174deg', len: '28px', delay: '30ms' },
  { originX: '64%', originY: '78%', bx: '18px', by: '14px', fx: '26px', fy: '52px', ex: '30px', ey: '96px', brot: '138deg', erot: '174deg', len: '28px', delay: '10ms' }
];

interface PowderBurstTrailsProps {
  /** Ajusta geometría de trayectorias para tarjetas flotantes vs botones CTA. */
  variant: 'card' | 'button';
  /** Renderiza las estelas únicamente cuando corresponde al perfil y estado activo. */
  active?: boolean;
}

/**
 * Estelas balísticas de pólvora dorada posicionadas detrás de tarjetas o botones CTA.
 *
 * @remarks
 * Al dispararse, las chispas emergen radialmente hacia arriba/afuera detrás del elemento,
 * describen una parábola descendente por gravedad y se desvanecen progresivamente usando
 * exclusivamente `transform` y `opacity`.
 */
export const PowderBurstTrails: React.FC<PowderBurstTrailsProps> = ({
  variant,
  active = true
}) => {
  if (!active) return null;

  const trails = variant === 'card' ? CARD_POWDER_TRAILS : BUTTON_POWDER_TRAILS;

  return (
    <span className={`adara-powder-burst is-${variant}`} aria-hidden="true">
      {trails.map((trail, index) => (
        <span
          key={index}
          className={`adara-powder-trail${variant === 'button' ? ' adara-buy-spark' : ''}`}
          style={
            {
              left: trail.originX,
              top: trail.originY,
              height: trail.len,
              '--bx': trail.bx,
              '--by': trail.by,
              '--fx': trail.fx,
              '--fy': trail.fy,
              '--ex': trail.ex,
              '--ey': trail.ey,
              '--brot': trail.brot,
              '--erot': trail.erot,
              animationDelay: trail.delay
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
};
