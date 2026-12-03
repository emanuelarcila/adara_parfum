import React from 'react';
import { ArrowDownRight, Sparkles } from 'lucide-react';
import { resolveImageUrl } from '../../data/mockData';
import { scrollToSectionById } from '../../lib/navigation';
import { useAdaptiveExperience } from '../../engine/adaptive';

/**
 * Sección Hero principal de la experiencia de compra de ADARA PARFUM.
 *
 * @remarks
 * Proporciona el impacto visual inicial de la marca empleando gradientes oscuros obsidianos,
 * iluminación volumétrica radial dorada, tipografía de alto contraste editorial y la fotografía
 * oficial del frasco ADARA PARFUM.
 * Incluye llamada a la acción (CTA) con ancla suave hacia la galería `#coleccion`.
 *
 * En entorno de escritorio (`desktopPassthrough === true`), preserva intactos todos los estilos,
 * dimensiones, sombras y animaciones originales. En dispositivos móviles/tabletas adapta su
 * complejidad visual según los límites del ADARA Adaptive Experience Engine (BASIC/BALANCED/ADVANCED).
 *
 * @returns Elemento JSX que renderiza la portada inmersiva de la boutique.
 */
export const StoreHero: React.FC = () => {
  const {
    desktopPassthrough,
    profile,
    isAnimationAllowed,
    canUseDepthEffects,
    canUseTransparencies
  } = useAdaptiveExperience();

  const isAdaptiveMobile = !desktopPassthrough;
  const allowCinematic = desktopPassthrough || (profile === 'ADVANCED' && isAnimationAllowed('cinematic'));
  const allowDepth = desktopPassthrough || canUseDepthEffects();
  const allowBlur = desktopPassthrough || canUseTransparencies();
  const allowModerate = desktopPassthrough || isAnimationAllowed('moderate');
  const isBasicMobile = isAdaptiveMobile && profile === 'BASIC';
  const isBalancedMobile = isAdaptiveMobile && !isBasicMobile && !allowDepth;

  // Fondo del Hero: idéntico en escritorio/ADVANCED, optimizado en BALANCED y ligero en BASIC
  const heroBackground = isBasicMobile
    ? '#0b0b0a'
    : 'radial-gradient(ellipse at 70% 45%, #1f1d18 0%, #11110f 45%, #0b0b0a 85%)';

  // Clases del marco visual del frasco: en escritorio conserva animaciones; en móvil prioriza scroll fluido a 60+ FPS
  const frameClassName = desktopPassthrough
    ? 'liquid-glass-card animate-float hero-visual-frame'
    : [
        'liquid-glass-card hero-visual-frame',
        isBasicMobile ? 'adara-hero-frame-basic' : 'adara-hero-frame-balanced'
      ]
        .filter(Boolean)
        .join(' ');

  const frameBoxShadow = desktopPassthrough
    ? '0 30px 80px -20px rgba(0, 0, 0, 0.9)'
    : isBasicMobile
    ? 'none'
    : '0 14px 32px -12px rgba(0, 0, 0, 0.8)';

  const ctaBoxShadow = desktopPassthrough
    ? '0 10px 30px rgba(198, 161, 91, 0.25)'
    : isBasicMobile
    ? 'none'
    : '0 6px 18px rgba(198, 161, 91, 0.18)';

  const ctaTransition = desktopPassthrough
    ? 'all 0.35s var(--ease-cinematic)'
    : isBasicMobile
    ? 'background-color 0.12s ease'
    : 'background-color 0.18s ease, transform 0.18s ease';

  const badgeBackdropFilter = desktopPassthrough ? 'blur(8px)' : 'none';
  const badgeBackgroundColor = desktopPassthrough
    ? 'rgba(11, 11, 10, 0.7)'
    : isBasicMobile
    ? '#0b0b0a'
    : 'rgba(11, 11, 10, 0.92)';

  return (
    <section
      id="inicio"
      className="adara-hero-section"
      style={{
        position: 'relative',
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        padding: '120px var(--page-gutter) 80px',
        overflow: 'hidden',
        background: heroBackground
      }}
    >
      {/* Background Cinematic Texture & Ambient Glow (Desktop & ADVANCED / atenuado sin blur en BALANCED / omitido en BASIC) */}
      {(desktopPassthrough || !isBasicMobile) && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: '-15%',
            right: '5%',
            width: isAdaptiveMobile ? 'min(85vw, 520px)' : '650px',
            height: isAdaptiveMobile ? 'min(85vw, 520px)' : '650px',
            background: desktopPassthrough && allowDepth
              ? 'radial-gradient(circle, rgba(198, 161, 91, 0.08) 0%, rgba(11, 11, 10, 0) 70%)'
              : 'radial-gradient(circle, rgba(198, 161, 91, 0.08) 0%, rgba(198, 161, 91, 0.035) 38%, rgba(11, 11, 10, 0) 72%)',
            borderRadius: '50%',
            filter: desktopPassthrough && allowDepth ? 'blur(70px)' : 'none',
            transition: allowModerate ? 'opacity 0.25s ease' : 'none',
            pointerEvents: 'none'
          }}
        />
      )}

      <div
        style={{
          maxWidth: '1440px',
          margin: '0 auto',
          width: '100%',
          display: 'grid',
          gridTemplateColumns: 'minmax(320px, 1.15fr) minmax(320px, 0.85fr)',
          gap: 'clamp(2rem, 5vw, 5rem)',
          alignItems: 'center'
        }}
        className="hero-grid"
      >
        {/* Left Column: Typography & Narrative */}
        <div className={desktopPassthrough ? 'hero-narrative animate-rise' : 'hero-narrative adara-fade-fast'} style={{ position: 'relative', zIndex: 10 }}>
          <div className="eyebrow adara-hero-eyebrow" style={{ marginBottom: '24px' }}>
            Alta Perfumería Contemporánea
          </div>

          <h1
            className="adara-hero-title"
            style={{
              fontSize: 'clamp(3.8rem, 7.5vw, 7.2rem)',
              lineHeight: 0.92,
              letterSpacing: '-0.035em',
              marginBottom: '32px'
            }}
          >
            Hay presencias <br />
            que saben <em style={{ color: 'var(--color-gold)', fontStyle: 'italic', fontWeight: 400 }}>permanecer.</em>
          </h1>

          <p
            className="adara-hero-copy"
            style={{
              fontSize: '15px',
              color: 'var(--color-text-secondary)',
              maxWidth: '460px',
              lineHeight: 1.8,
              letterSpacing: '0.015em',
              marginBottom: '44px'
            }}
          >
            ADARA concibe la fragancia no como un accesorio, sino como una firma invisible:
            densidades minerales de obsidiana, resinas sagradas y maderas silvestres que cobran vida en el calor de la piel.
          </p>

          <div
            className="hero-cta-group"
            style={{ display: 'flex', alignItems: 'center', gap: '28px', flexWrap: 'wrap' }}
          >
            <a
              href="#coleccion"
              onClick={(e) => {
                e.preventDefault();
                scrollToSectionById('coleccion', desktopPassthrough || (!isBasicMobile && allowModerate));
              }}
              data-cursor="EXPLORAR"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '14px',
                padding: '16px 36px',
                backgroundColor: 'var(--color-gold)',
                color: 'var(--color-obsidian)',
                fontSize: '11px',
                letterSpacing: '0.18em',
                fontWeight: 700,
                textTransform: 'uppercase',
                textDecoration: 'none',
                borderRadius: '2px',
                transition: ctaTransition,
                boxShadow: ctaBoxShadow
              }}
              onMouseEnter={(e) => {
                if (isBasicMobile) return;
                e.currentTarget.style.backgroundColor = 'var(--color-gold-light)';
                if (allowDepth) {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 14px 40px rgba(198, 161, 91, 0.4)';
                }
              }}
              onMouseLeave={(e) => {
                if (isBasicMobile) return;
                e.currentTarget.style.backgroundColor = 'var(--color-gold)';
                if (allowDepth) {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 10px 30px rgba(198, 161, 91, 0.25)';
                }
              }}
            >
              <span>Descubrir Colección</span>
              <ArrowDownRight size={16} />
            </a>

            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--color-text-tertiary)' }}>
                COLECCIÓN 2026
              </span>
              <span style={{ fontSize: '12px', color: 'var(--color-ivory)', fontWeight: 500 }}>
                6 Creaciones Exclusivas
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: High Fashion Visual Presentation */}
        <div
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center'
          }}
        >
          {/* Glass frame & spotlight */}
          <div
            className={frameClassName}
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '480px',
              borderRadius: '8px',
              overflow: 'hidden',
              boxShadow: frameBoxShadow,
              border: '1px solid rgba(198, 161, 91, 0.25)'
            }}
          >
            <div className="adara-hero-visual-aspect" style={{ position: 'relative', width: '100%', paddingTop: '115%', overflow: 'hidden' }}>
              <img
                src={resolveImageUrl('/images/hero_adara.jpg')}
                alt="Frasco de alta perfumería ADARA PARFUM en obsidiana y oro"
                loading="eager"
                decoding="async"
                {...({ fetchpriority: 'high' } as React.ImgHTMLAttributes<HTMLImageElement>)}
                className="hero-monolith-image"
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transition: desktopPassthrough || allowCinematic
                    ? 'transform 1.2s var(--ease-cinematic)'
                    : allowModerate
                    ? 'transform 0.35s ease'
                    : 'none'
                }}
              />

              {/* Gradient rim shadow */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: isBasicMobile
                    ? 'linear-gradient(to top, rgba(11, 11, 10, 0.92) 0%, transparent 40%)'
                    : 'linear-gradient(to top, rgba(11, 11, 10, 0.95) 0%, rgba(11, 11, 10, 0.2) 40%, transparent 100%)',
                  pointerEvents: 'none'
                }}
              />

              {/* Badge Overlay */}
              <div
                style={{
                  position: 'absolute',
                  bottom: '24px',
                  left: '24px',
                  right: '24px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  color: 'var(--color-ivory)'
                }}
              >
                <div>
                  <span style={{ fontSize: '9px', letterSpacing: '0.24em', textTransform: 'uppercase', color: 'var(--color-gold)' }}>
                    ESTUDIO 01 / OBSIDIANA
                  </span>
                  <h3 style={{ fontSize: '22px', fontWeight: 500, margin: '2px 0 0' }}>
                    ADARA PARFUM
                  </h3>
                  <p style={{ fontSize: '11px', color: 'var(--color-text-secondary)', margin: 0 }}>
                    Extracto puro · 100 ml
                  </p>
                </div>

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '20px',
                    backgroundColor: badgeBackgroundColor,
                    border: '1px solid rgba(198, 161, 91, 0.3)',
                    backdropFilter: badgeBackdropFilter,
                    WebkitBackdropFilter: badgeBackdropFilter
                  }}
                >
                  <Sparkles size={12} color="var(--color-gold)" />
                  <span style={{ fontSize: '10px', letterSpacing: '0.1em', fontWeight: 600 }}>
                    DISPONIBLE
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
