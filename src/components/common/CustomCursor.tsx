/**
 * ADARA PARFUM — Cursor Personalizado de Lujo
 *
 * Implementa una experiencia de puntero fluido con efecto de seguimiento elástico (Lerp)
 * y detección de elementos interactivos (`button`, `a`, `[data-cursor]`).
 * Manipula directamente nodos DOM mediante `useRef` (cero re-renders en React durante scroll o movimiento)
 * y detiene el ciclo `requestAnimationFrame` en reposo para mantener el hilo principal libre a 60/120 FPS.
 * Se desactiva automáticamente en pantallas táctiles (`pointer: coarse`).
 */

import React, { useEffect, useRef } from 'react';

/**
 * Componente de cursor interactivo optimizado sin re-renders de frame.
 */
export const CustomCursor: React.FC = () => {
  const dotRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    // Solo activar si el dispositivo dispone de puntero de precisión (mouse / touchpad)
    if (typeof window === 'undefined' || !window.matchMedia('(pointer: fine)').matches) {
      return;
    }

    let targetX = -100;
    let targetY = -100;
    let currentX = -100;
    let currentY = -100;
    let isVisible = false;
    let isHovering = false;
    let lastLabel = '';
    let animId: number | null = null;

    const applyVisibility = (visible: boolean) => {
      if (isVisible === visible) return;
      isVisible = visible;
      const opacity = visible ? '1' : '0';
      if (dotRef.current) dotRef.current.style.opacity = opacity;
      if (ringRef.current) ringRef.current.style.opacity = opacity;
    };

    const renderFrame = () => {
      const dx = targetX - currentX;
      const dy = targetY - currentY;

      currentX += dx * 0.22;
      currentY += dy * 0.22;

      if (ringRef.current) {
        const halfSize = isHovering ? 29 : 17;
        ringRef.current.style.transform = `translate3d(${currentX - halfSize}px, ${currentY - halfSize}px, 0)`;
      }

      // Si el anillo ya alcanzó al puntero, suspender RAF hasta el próximo movimiento
      if (Math.abs(dx) < 0.15 && Math.abs(dy) < 0.15) {
        currentX = targetX;
        currentY = targetY;
        if (ringRef.current) {
          const halfSize = isHovering ? 29 : 17;
          ringRef.current.style.transform = `translate3d(${currentX - halfSize}px, ${currentY - halfSize}px, 0)`;
        }
        animId = null;
        return;
      }

      animId = requestAnimationFrame(renderFrame);
    };

    const scheduleFrame = () => {
      if (animId === null) {
        animId = requestAnimationFrame(renderFrame);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;

      if (!isVisible) {
        currentX = targetX;
        currentY = targetY;
        applyVisibility(true);
      }

      if (dotRef.current) {
        dotRef.current.style.transform = `translate3d(${targetX - 3}px, ${targetY - 3}px, 0)`;
      }

      const target = e.target as HTMLElement | null;
      if (target) {
        const interactive = target.closest('button, a, input, select, [data-cursor], .interactive');
        const nextHovering = Boolean(interactive);
        const nextLabel = interactive ? (interactive.getAttribute('data-cursor') || '') : '';

        if (nextHovering !== isHovering) {
          isHovering = nextHovering;
          if (ringRef.current) {
            ringRef.current.classList.toggle('is-hovering', isHovering);
          }
        }

        if (nextLabel !== lastLabel) {
          lastLabel = nextLabel;
          if (labelRef.current) {
            labelRef.current.textContent = nextLabel;
            labelRef.current.style.display = nextLabel ? 'inline' : 'none';
          }
        }
      }

      scheduleFrame();
    };

    const handleMouseLeave = () => {
      applyVisibility(false);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.addEventListener('mouseleave', handleMouseLeave, { passive: true });

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseleave', handleMouseLeave);
      if (animId !== null) cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <>
      <div
        ref={dotRef}
        className="custom-cursor-dot"
        style={{
          opacity: 0,
          transform: 'translate3d(-100px, -100px, 0)'
        }}
      />
      <div
        ref={ringRef}
        className="custom-cursor-ring"
        style={{
          opacity: 0,
          transform: 'translate3d(-100px, -100px, 0)'
        }}
      >
        <span
          ref={labelRef}
          className="custom-cursor-label"
          style={{ display: 'none' }}
        />
      </div>
    </>
  );
};
