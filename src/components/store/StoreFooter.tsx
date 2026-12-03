import React from 'react';
import { ArrowUp } from 'lucide-react';
import { FragranceSpecialty } from '../../types';
import { scrollToPageTop, scrollToSectionById } from '../../lib/navigation';
import { useAdaptiveExperience } from '../../engine/adaptive';

/**
 * Propiedades del pie de página de la boutique pública.
 */
interface StoreFooterProps {
  /** Especialidad activa si el usuario está dentro de una página dedicada de línea. */
  activeSpecialty?: FragranceSpecialty | null;
  /** Callback para regresar a la página principal de inicio. */
  onNavigateHome?: () => void;
  /** Callback para abrir el modal o cambiar la vista hacia el panel de administración. */
  onOpenAdmin: () => void;
}

/**
 * Pie de página institucional de ADARA PARFUM.
 *
 * @remarks
 * Incluye el monograma de la marca, enlaces de navegación interna a las secciones del catálogo,
 * canales de concierge y atención personalizada, información de la boutique en Bogotá,
 * botón interactivo para volver al inicio ('scroll to top') y gatillo discreto de acceso al panel privado.
 * En escritorio (`desktopPassthrough === true`) conserva comportamiento y transiciones intactas;
 * en móviles adapta desplazamientos suaves y transiciones según el perfil del motor adaptativo.
 *
 * @param props - Propiedades del componente {@link StoreFooterProps}.
 * @returns Elemento JSX representativo del pie de página.
 */
export const StoreFooter: React.FC<StoreFooterProps> = ({
  activeSpecialty = null,
  onNavigateHome,
  onOpenAdmin
}) => {
  const { desktopPassthrough, profile, isAnimationAllowed } = useAdaptiveExperience();
  const allowModerate = desktopPassthrough || isAnimationAllowed('moderate');
  const isBasicMobile = !desktopPassthrough && profile === 'BASIC';
  const colorTransition = desktopPassthrough || allowModerate ? 'color 0.2s ease' : 'none';

  const scrollToTop = () => {
    scrollToPageTop(desktopPassthrough || (!isBasicMobile && allowModerate));
  };

  return (
    <footer
      className="adara-store-footer"
      style={{
        backgroundColor: '#070706',
        borderTop: '1px solid var(--color-border)',
        padding: '80px var(--page-gutter) 40px',
        position: 'relative'
      }}
    >
      <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
        <div
          className="adara-footer-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '48px',
            marginBottom: '60px'
          }}
        >
          {/* Col 1: Wordmark & Manifesto */}
          <div>
            <div style={{ marginBottom: '16px' }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: '28px', letterSpacing: '0.22em', fontWeight: 600, color: 'var(--color-ivory)' }}>
                ADARA
              </span>
              <span style={{ display: 'block', fontSize: '8px', letterSpacing: '0.44em', color: 'var(--color-gold)', marginTop: '4px' }}>
                PARFUM
              </span>
            </div>
            <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', lineHeight: 1.8, maxWidth: '320px' }}>
              Perfumería contemporánea concebida como un gesto personal: sereno, profundo y propio. Obsidiana y oro champagne.
            </p>
          </div>

          {/* Col 2: Navigation */}
          <div>
            <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--color-gold)', marginBottom: '18px', fontWeight: 600 }}>
              Exploración
            </div>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <li>
                <a
                  href={activeSpecialty ? './' : '#coleccion'}
                  onClick={(e) => {
                    e.preventDefault();
                    if (activeSpecialty && onNavigateHome) {
                      onNavigateHome();
                    } else {
                      scrollToSectionById('coleccion', desktopPassthrough || (!isBasicMobile && allowModerate));
                    }
                  }}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    minHeight: '44px',
                    color: 'var(--color-text-secondary)',
                    fontSize: '13px',
                    textDecoration: 'none',
                    transition: colorTransition
                  }}
                >
                  {activeSpecialty ? 'Volver al inicio' : 'Colección de Extractos'}
                </a>
              </li>
            </ul>
          </div>

          {/* Col 3: Atención y Región */}
          <div>
            <div style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.2em', color: 'var(--color-gold)', marginBottom: '18px', fontWeight: 600 }}>
              Atención & Despachos
            </div>
            <p style={{ fontSize: '13px', color: 'var(--color-text-secondary)', lineHeight: 1.8 }}>
              Operación nacional en Colombia · Envíos asegurados en Bogotá, Medellín, Cali, Barranquilla y todo el territorio nacional en pesos colombianos (COP).
            </p>
            <span style={{ display: 'inline-block', marginTop: '12px', fontSize: '11px', color: 'var(--color-gold)', borderBottom: '1px solid var(--color-border-gold)', paddingBottom: '2px' }}>
              Canal de Concierge: Bogotá, D.C.
            </span>
          </div>
        </div>

        {/* Bottom Bar */}
        <div
          style={{
            paddingTop: '32px',
            borderTop: '1px solid rgba(56, 48, 36, 0.4)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
            fontSize: '11px',
            color: 'var(--color-text-tertiary)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
            <span>
              © {new Date().getFullYear()} ADARA PARFUM. Todos los derechos reservados.
            </span>
            <button
              type="button"
              onClick={onOpenAdmin}
              data-cursor="ADMIN"
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--color-text-tertiary)',
                fontSize: '11px',
                cursor: 'pointer',
                padding: '4px 0',
                transition: colorTransition,
                letterSpacing: '0.04em'
              }}
              onMouseEnter={(event) => (event.currentTarget.style.color = 'var(--color-gold)')}
              onMouseLeave={(event) => (event.currentTarget.style.color = 'var(--color-text-tertiary)')}
              aria-label="Acceso al panel administrativo"
            >
              Acceso administrativo
            </button>
          </div>

          <button
            type="button"
            onClick={scrollToTop}
            data-cursor="SUBIR"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'none',
              border: 'none',
              color: 'var(--color-text-secondary)',
              fontSize: '11px',
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              transition: colorTransition
            }}
          >
            <span>Volver arriba</span>
            <ArrowUp size={14} />
          </button>
        </div>
      </div>
    </footer>
  );
};
