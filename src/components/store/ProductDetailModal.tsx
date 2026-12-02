import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Product,
  ProductVariantItem,
  ShowroomOriginRect,
  isPurchasableProduct,
  isPricedProduct,
  isPurchasableVariant,
  isPricedVariant
} from '../../types';
import { formatCOP } from '../../data/mockData';
import { resolveProductSpecialty } from '../../services/productCatalogService';
import { useAdaptiveExperience } from '../../engine/adaptive';
import {
  buildShowroomLightingVariables,
  resolveFragranceAtmosphere,
  resolveShowroomVisualProfile,
  splitEditorialAccentTitle
} from './showroom/showroomAtmosphere';
import { ShowroomBasaltCavity } from './showroom/ShowroomBasaltCavity';
import { ArrowLeft, Plus, Minus, ShoppingBag } from 'lucide-react';

/**
 * Propiedades del modal de cámara inmersiva y ficha olfativa de la fragancia.
 */
interface ProductDetailModalProps {
  /** Fragancia seleccionada para desplegar o null si está cerrada. */
  product: Product | null;
  /** Coordenadas del nicho origen para ejecutar la transición espacial con aumento. */
  originRect?: ShowroomOriginRect | null;
  /** Disparador para cerrar el detalle (clic, Escape o retorno a galería). */
  onClose: () => void;
  /** Disparador para agregar la cantidad y variante seleccionada al carrito de compras. */
  onAddToCart: (product: Product, quantity: number, selectedVariant?: ProductVariantItem) => void;
}

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'select:not([disabled])',
  'input:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])'
].join(', ');

function getFocusableElements(container: HTMLElement | null): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
    (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-hidden') !== 'true'
  );
}

/**
 * Cámara de Exhibición Inmersiva estilo Basalte para ADARA PARFUM.
 *
 * @remarks
 * Despliega el perfume seleccionado a pantalla completa con un nicho arquitectónico
 * retroiluminado acorde a su tono cromático a la derecha (superior en móviles) y la
 * ficha editorial tipográfica a la izquierda. Mantiene intacta la lógica comercial
 * (variantes 30/50/100 ml, stock real y carrito), consumo directo de AAEE y gestión
 * estricta de foco, teclado, `Escape`, scrollbar y retorno exacto al nicho de origen.
 */
export const ProductDetailModal: React.FC<ProductDetailModalProps> = ({
  product,
  originRect = null,
  onClose,
  onAddToCart
}) => {
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [productQuantity, setProductQuantity] = useState<number>(1);
  const [isAddedFeedbackActive, setIsAddedFeedbackActive] = useState<boolean>(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState<string>('');

  const scrimRef = useRef<HTMLDivElement | null>(null);
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const alcoveRef = useRef<HTMLDivElement | null>(null);
  const bottleRef = useRef<HTMLDivElement | null>(null);
  const ledgerInnerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const wasOpenRef = useRef<boolean>(false);
  const variantRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const { profile, desktopPassthrough, limits } = useAdaptiveExperience();
  const visual = useMemo(
    () =>
      resolveShowroomVisualProfile({
        profile,
        desktopPassthrough,
        limits
      }),
    [profile, desktopPassthrough, limits]
  );

  const atmosphere = useMemo(() => resolveFragranceAtmosphere(product), [product]);
  const lightingVars = useMemo(
    () => buildShowroomLightingVariables(atmosphere, visual),
    [atmosphere, visual]
  );

  const isOpen = Boolean(product);
  const originRectRef = useRef<ShowroomOriginRect | null>(originRect);
  originRectRef.current = originRect;

  // Orquestación transicional FLIP: el empotrado se expande con aumento y la loción emerge hacia el frente
  useLayoutEffect(() => {
    if (!isOpen || !product) return;
    if (typeof window === 'undefined') return;

    const isReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isBasicMode = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC';
    if (isBasicMode || isReducedMotion) return;

    const alcoveEl = alcoveRef.current;
    const bottleEl = bottleRef.current;
    const ledgerEl = ledgerInnerRef.current;
    const scrimEl = scrimRef.current;
    const running: Animation[] = [];

    if (scrimEl && typeof scrimEl.animate === 'function') {
      running.push(
        scrimEl.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: visual.useScrollReveal ? 360 : 180,
          easing: 'ease-out',
          fill: 'backwards'
        })
      );
    }

    if (alcoveEl && typeof alcoveEl.animate === 'function') {
      const targetRect = alcoveEl.getBoundingClientRect();
      const src = originRectRef.current;
      if (visual.useScrollReveal && src && src.width > 24 && targetRect.width > 24) {
        const dx = src.left + src.width / 2 - (targetRect.left + targetRect.width / 2);
        const dy = src.top + src.height / 2 - (targetRect.top + targetRect.height / 2);
        const startScale = Math.min(0.92, Math.max(0.32, src.width / targetRect.width));
        running.push(
          alcoveEl.animate(
            [
              {
                transform: `translate3d(${dx}px, ${dy}px, 0) scale(${startScale})`,
                opacity: 0.92
              },
              {
                transform: 'translate3d(0, 0, 0) scale(1)',
                opacity: 1
              }
            ],
            {
              duration: 540,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards'
            }
          )
        );
      } else {
        running.push(
          alcoveEl.animate(
            [
              { opacity: 0.72, transform: 'scale(0.93)' },
              { opacity: 1, transform: 'scale(1)' }
            ],
            {
              duration: visual.useScrollReveal ? 420 : 220,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards'
            }
          )
        );
      }
    }

    if (bottleEl && typeof bottleEl.animate === 'function' && visual.useScrollReveal) {
      running.push(
        bottleEl.animate(
          [
            {
              transform: 'translate3d(0, 14px, 0) scale(0.84)',
              filter: 'brightness(0.76) drop-shadow(0 6px 12px rgba(0, 0, 0, 0.72))',
              offset: 0
            },
            {
              transform: 'translate3d(0, 8px, 0) scale(0.9)',
              filter: 'brightness(0.86) drop-shadow(0 12px 18px rgba(0, 0, 0, 0.78))',
              offset: 0.35
            },
            {
              transform: 'translate3d(0, -6px, 0) scale(1.07)',
              filter: 'brightness(1.05) drop-shadow(0 28px 42px rgba(0, 0, 0, 0.96))',
              offset: 1
            }
          ],
          {
            duration: 720,
            easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
            fill: 'backwards'
          }
        )
      );
    }

    if (ledgerEl && typeof ledgerEl.animate === 'function') {
      running.push(
        ledgerEl.animate(
          [
            { opacity: 0, transform: visual.useScrollReveal ? 'translate3d(0, 14px, 0)' : 'none' },
            { opacity: 1, transform: 'translate3d(0, 0, 0)' }
          ],
          {
            duration: visual.useScrollReveal ? 420 : 200,
            delay: visual.useScrollReveal ? 190 : 0,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards'
          }
        )
      );
    }

    return () => {
      running.forEach((anim) => {
        try {
          anim.cancel();
        } catch {
          // noop
        }
      });
    };
  }, [isOpen, product?.id, visual.desktopPassthrough, visual.sourceProfile, visual.useScrollReveal]);

  // Inicializar presentación y anuncio accesible al cambiar de fragancia
  useEffect(() => {
    setProductQuantity(1);
    setIsAddedFeedbackActive(false);

    if (product && Array.isArray(product.variants) && product.variants.length > 0) {
      const firstPurchasable = product.variants.find(isPurchasableVariant);
      setSelectedVariantId(firstPurchasable ? firstPurchasable.id : product.variants[0].id);
    } else {
      setSelectedVariantId(null);
    }
    setLiveAnnouncement(product ? `Ficha abierta: ${product.name}` : '');
  }, [product]);

  // Captura de foco de origen y restauración exacta al regresar sin alterar scrollY
  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      if (typeof document !== 'undefined') {
        const active = document.activeElement;
        if (active instanceof HTMLElement && !dialogRef.current?.contains(active)) {
          previousFocusRef.current = active;
        }
      }

      const rafId = window.requestAnimationFrame(() => {
        if (closeButtonRef.current) {
          closeButtonRef.current.focus({ preventScroll: true });
        } else {
          dialogRef.current?.focus({ preventScroll: true });
        }
      });

      return () => window.cancelAnimationFrame(rafId);
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      const originElement = previousFocusRef.current;
      previousFocusRef.current = null;
      if (originElement && originElement.isConnected) {
        window.requestAnimationFrame(() => {
          originElement.focus({ preventScroll: true });
        });
      }
    }
  }, [isOpen]);

  // Bloqueo de scroll sin salto horizontal + Escape + Focus Trap estricto
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);

    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key === 'Tab') {
        const container = dialogRef.current;
        const focusable = getFocusableElements(container);
        if (focusable.length === 0) {
          event.preventDefault();
          container?.focus();
          return;
        }

        const firstEl = focusable[0];
        const lastEl = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (!container?.contains(active)) {
          event.preventDefault();
          (event.shiftKey ? lastEl : firstEl).focus();
          return;
        }

        if (event.shiftKey && (active === firstEl || active === container)) {
          event.preventDefault();
          lastEl.focus();
        } else if (!event.shiftKey && active === lastEl) {
          event.preventDefault();
          firstEl.focus();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [isOpen]);

  const variantsList = useMemo(
    () =>
      product && Array.isArray(product.variants)
        ? product.variants.filter((v): v is ProductVariantItem => Boolean(v && typeof v === 'object' && v.id))
        : [],
    [product]
  );

  const handleVariantKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
      if (variantsList.length <= 1) return;
      let nextIndex = -1;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
        nextIndex = (currentIndex + 1) % variantsList.length;
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        nextIndex = (currentIndex - 1 + variantsList.length) % variantsList.length;
      }
      if (nextIndex >= 0) {
        event.preventDefault();
        const nextVariant = variantsList[nextIndex];
        setSelectedVariantId(nextVariant.id);
        setProductQuantity(1);
        setLiveAnnouncement(`Presentación ${nextVariant.volume} seleccionada`);
        variantRefs.current[nextIndex]?.focus();
      }
    },
    [variantsList]
  );

  if (!product) return null;

  const isBasic = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC';
  const hasVariants = variantsList.length > 0;
  const activeSelectedVariant = hasVariants
    ? variantsList.find((variant) => variant.id === selectedVariantId) || null
    : null;
  const safeNotesTop = Array.isArray(product.notesTop) ? product.notesTop : [];
  const safeNotesHeart = Array.isArray(product.notesHeart) ? product.notesHeart : [];
  const safeNotesBase = Array.isArray(product.notesBase) ? product.notesBase : [];
  const safeAccords = Array.isArray(product.accords) ? product.accords : [];

  const isProductOrVariantPriced = hasVariants
    ? isPricedVariant(activeSelectedVariant)
    : isPricedProduct(product);

  const isEligibleForPurchase = hasVariants
    ? isPurchasableVariant(activeSelectedVariant)
    : isPurchasableProduct(product);

  const maximumAvailableStock = hasVariants
    ? activeSelectedVariant &&
      typeof activeSelectedVariant.stock === 'number' &&
      Number.isFinite(activeSelectedVariant.stock) &&
      activeSelectedVariant.stock > 0
      ? Math.floor(activeSelectedVariant.stock)
      : 1
    : typeof product.stock === 'number' && Number.isFinite(product.stock) && product.stock > 0
    ? Math.floor(product.stock)
    : 1;

  const activeUnitPriceCOP = hasVariants
    ? (activeSelectedVariant ? activeSelectedVariant.priceCOP : null)
    : product.priceCOP;

  const handleAddToCartAction = () => {
    if (!isEligibleForPurchase) return;
    const qtyToAdd = Math.min(productQuantity, maximumAvailableStock);
    onAddToCart(product, qtyToAdd, activeSelectedVariant || undefined);
    setIsAddedFeedbackActive(true);
    setLiveAnnouncement(
      `${product.name}${activeSelectedVariant ? ` ${activeSelectedVariant.volume}` : ''} agregado a la bolsa`
    );
    setTimeout(() => setIsAddedFeedbackActive(false), 1400);
  };

  const backdropModeClass = isBasic
    ? 'is-basic'
    : visual.useBackdropBlur
    ? 'is-blur'
    : 'is-balanced';

  const { leading, accent } = splitEditorialAccentTitle(product.name);
  const specialty = resolveProductSpecialty(product);
  const intensityLevel =
    typeof product.intensity === 'number' && Number.isFinite(product.intensity)
      ? Math.max(1, Math.min(5, Math.round(product.intensity)))
      : null;
  const volumeDisplay =
    activeSelectedVariant && typeof activeSelectedVariant.volume === 'string'
      ? activeSelectedVariant.volume
      : typeof product.volume === 'string' && product.volume
      ? product.volume
      : '';

  return (
    <>
      {/* Velo de segundo plano aislado del contenedor con scroll para no afectar barras fixed/sticky */}
      <div
        ref={scrimRef}
        className={`adara-showroom-detail-scrim ${backdropModeClass}`}
        aria-hidden="true"
      />

      <div
        className={`adara-showroom-detail-overlay ${backdropModeClass}`}
        onClick={onClose}
      >
        <div
          ref={dialogRef}
          tabIndex={-1}
          className={`adara-showroom-detail-dialog ${visual.modalModifierClassName}`}
          style={lightingVars as React.CSSProperties}
          onClick={(e) => e.stopPropagation()}
          role="dialog"
          aria-modal="true"
          aria-labelledby="adara-detail-title"
          aria-describedby="adara-detail-subtitle"
        >
        {/* Región viva accesible */}
        <span
          role="status"
          aria-live="polite"
          style={{
            position: 'absolute',
            width: '1px',
            height: '1px',
            padding: 0,
            margin: '-1px',
            overflow: 'hidden',
            clip: 'rect(0, 0, 0, 0)',
            whiteSpace: 'nowrap',
            border: 0
          }}
        >
          {liveAnnouncement}
        </span>

        {/* Botón de retorno a la galería (foco inicial al abrir) */}
        <button
          ref={closeButtonRef}
          type="button"
          onClick={onClose}
          data-cursor="VOLVER"
          className="adara-showroom-detail-close"
          style={{ transition: visual.buttonTransition }}
          aria-label={`Cerrar ficha de ${product.name} y volver a la galería`}
        >
          <ArrowLeft size={15} aria-hidden="true" />
          <span>Volver a la galería</span>
        </button>

        <div className="adara-showroom-detail-grid">
          {/* Izquierda (Escritorio) / Inferior (Móvil): Ficha curatorial y explicación completa */}
          <div className="adara-showroom-detail-ledger">
            <div ref={ledgerInnerRef} className="adara-showroom-detail-ledger-inner">
              <div className="eyebrow" style={{ marginBottom: '12px' }}>
                {specialty}
                {product.family ? ` · ${product.family}` : ''}
              </div>

              <h2
                id="adara-detail-title"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontSize: 'clamp(2.5rem, 4.6vw, 4.2rem)',
                  fontWeight: 400,
                  lineHeight: 0.98,
                  letterSpacing: '-0.02em',
                  margin: '0 0 10px',
                  color: 'var(--color-ivory)'
                }}
              >
                {leading}
                {accent && (
                  <>
                    {' '}
                    <em style={{ fontStyle: 'italic', color: 'var(--color-gold-light)' }}>{accent}</em>
                  </>
                )}
              </h2>

              <p
                id="adara-detail-subtitle"
                style={{
                  fontSize: '12px',
                  color: 'var(--color-gold)',
                  letterSpacing: '0.06em',
                  marginBottom: '18px'
                }}
              >
                {product.subtitle || (product.brand ? `Creación por la casa ${product.brand}` : 'Extracto de Alta Perfumería')}
                {!hasVariants && volumeDisplay ? ` · ${volumeDisplay}` : ''}
              </p>

              {product.description && (
                <p
                  style={{
                    fontSize: '13.5px',
                    color: 'var(--color-text-secondary)',
                    lineHeight: 1.8,
                    marginBottom: '6px'
                  }}
                >
                  {product.description}
                </p>
              )}

              {/* Tabla arquitectónica de notas olfativas / acordes */}
              <div className="adara-showroom-detail-specs">
                {(safeNotesTop.length || safeNotesHeart.length || safeNotesBase.length) ? (
                  <>
                    {safeNotesTop.length > 0 && (
                      <div className="adara-showroom-detail-spec-row">
                        <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#9a9389' }}>
                          Salida
                        </span>
                        <span style={{ color: 'var(--color-ivory)' }}>
                          {safeNotesTop.join(' · ')}
                        </span>
                      </div>
                    )}
                    {safeNotesHeart.length > 0 && (
                      <div className="adara-showroom-detail-spec-row">
                        <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#9a9389' }}>
                          Corazón
                        </span>
                        <span style={{ color: 'var(--color-ivory)' }}>
                          {safeNotesHeart.join(' · ')}
                        </span>
                      </div>
                    )}
                    {safeNotesBase.length > 0 && (
                      <div className="adara-showroom-detail-spec-row">
                        <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#9a9389' }}>
                          Fondo
                        </span>
                        <span style={{ color: 'var(--color-gold-light)' }}>
                          {safeNotesBase.join(' · ')}
                        </span>
                      </div>
                    )}
                  </>
                ) : safeAccords.length > 0 ? (
                  <div className="adara-showroom-detail-spec-row">
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#9a9389' }}>
                      Acordes
                    </span>
                    <span style={{ color: 'var(--color-ivory)' }}>
                      {safeAccords.join(' · ')}
                    </span>
                  </div>
                ) : (
                  <div className="adara-showroom-detail-spec-row">
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#9a9389' }}>
                      Archivo
                    </span>
                    <span style={{ color: '#9a9389', fontStyle: 'italic' }}>
                      Pirámide olfativa en catalogación oficial
                    </span>
                  </div>
                )}

                {intensityLevel !== null && (
                  <div className="adara-showroom-detail-spec-row">
                    <span style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.16em', color: '#9a9389' }}>
                      Estela
                    </span>
                    <span
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      aria-label={`Intensidad y estela ${intensityLevel} de 5`}
                    >
                      {[1, 2, 3, 4, 5].map((step) => (
                        <span
                          key={step}
                          aria-hidden="true"
                          style={{
                            width: '18px',
                            height: '2px',
                            backgroundColor:
                              step <= intensityLevel ? 'var(--color-gold)' : 'rgba(154, 147, 137, 0.25)'
                          }}
                        />
                      ))}
                      <span style={{ fontSize: '11px', color: '#9a9389', marginLeft: '6px' }}>
                        {intensityLevel}/5
                      </span>
                    </span>
                  </div>
                )}
              </div>

              {/* Selector accesible de presentación / volumen (30 ml, 50 ml, 100 ml) */}
              {hasVariants && (
                <div style={{ marginBottom: '20px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', gap: '8px' }}>
                    <span
                      id="adara-variants-label"
                      style={{ fontSize: '10px', textTransform: 'uppercase', letterSpacing: '0.18em', color: 'var(--color-gold)', fontWeight: 600 }}
                    >
                      Presentación
                    </span>
                    {activeSelectedVariant && (
                      <span style={{ fontSize: '11px', color: 'var(--color-text-secondary)' }}>
                        {typeof activeSelectedVariant.stock === 'number' && Number.isFinite(activeSelectedVariant.stock) && activeSelectedVariant.stock > 0
                          ? `${activeSelectedVariant.stock} ${activeSelectedVariant.stock === 1 ? 'disponible' : 'disponibles'}`
                          : 'Agotado'}
                      </span>
                    )}
                  </div>

                  <div
                    role="radiogroup"
                    aria-labelledby="adara-variants-label"
                    style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(88px, 1fr))', gap: '10px' }}
                  >
                    {variantsList.map((variant, idx) => {
                      const isSelected = variant.id === selectedVariantId;
                      const variantPriced = isPricedVariant(variant);
                      const variantPurchasable = isPurchasableVariant(variant);

                      return (
                        <button
                          key={variant.id}
                          ref={(el) => {
                            variantRefs.current[idx] = el;
                          }}
                          type="button"
                          role="radio"
                          aria-checked={isSelected}
                          onClick={() => {
                            setSelectedVariantId(variant.id);
                            setProductQuantity(1);
                            setLiveAnnouncement(`Presentación ${variant.volume} seleccionada`);
                          }}
                          onKeyDown={(e) => handleVariantKeyDown(e, idx)}
                          className="adara-showroom-variant-btn"
                          style={{
                            border: isSelected
                              ? '1px solid var(--color-gold)'
                              : '1px solid var(--color-border)',
                            backgroundColor: isSelected
                              ? isBasic
                                ? '#1a1813'
                                : 'rgba(198, 161, 91, 0.1)'
                              : isBasic
                              ? '#0f0f0d'
                              : 'rgba(255, 255, 255, 0.02)',
                            color: isSelected ? 'var(--color-ivory)' : 'var(--color-text-secondary)',
                            transition: visual.buttonTransition,
                            opacity: variantPurchasable ? 1 : 0.55
                          }}
                        >
                          <span
                            style={{
                              fontSize: '13px',
                              fontWeight: 700,
                              letterSpacing: '0.06em',
                              color: isSelected ? 'var(--color-gold-light)' : 'inherit'
                            }}
                          >
                            {variant.volume}
                          </span>
                          <span
                            style={{
                              fontSize: '11px',
                              marginTop: '3px',
                              color: isSelected ? 'var(--color-ivory)' : '#9a9389'
                            }}
                          >
                            {variantPriced && typeof variant.priceCOP === 'number'
                              ? formatCOP(variant.priceCOP)
                              : 'Bajo consulta'}
                          </span>
                          {!variantPurchasable && (
                            <span
                              style={{
                                fontSize: '9px',
                                textTransform: 'uppercase',
                                letterSpacing: '0.1em',
                                color: '#fca5a5',
                                marginTop: '2px'
                              }}
                            >
                              Agotado
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Barra inferior de precio, cantidad y adquisición */}
              <div className="adara-showroom-detail-action-bar">
                <div>
                  <span
                    className="modal-action-bar-label"
                    style={{
                      display: 'block',
                      fontSize: '9.5px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.14em',
                      color: '#9a9389'
                    }}
                  >
                    {activeSelectedVariant ? `Total ${activeSelectedVariant.volume} COP` : 'Total COP'}
                  </span>
                  <p
                    className="modal-action-bar-price"
                    style={{
                      fontSize: isProductOrVariantPriced ? '22px' : '17px',
                      fontWeight: 600,
                      color: isProductOrVariantPriced ? 'var(--color-ivory)' : 'var(--color-gold-light)',
                      margin: 0
                    }}
                  >
                    {isProductOrVariantPriced && typeof activeUnitPriceCOP === 'number'
                      ? formatCOP(activeUnitPriceCOP * productQuantity)
                      : 'Bajo consulta'}
                  </p>
                </div>

                <div className="adara-showroom-detail-action-controls">
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      backgroundColor: isEligibleForPurchase
                        ? isBasic
                          ? '#11110f'
                          : 'rgba(11, 11, 10, 0.85)'
                        : 'rgba(255, 255, 255, 0.02)',
                      border: '1px solid var(--color-border)',
                      borderRadius: '1px',
                      opacity: isEligibleForPurchase ? 1 : 0.45
                    }}
                  >
                    <button
                      type="button"
                      disabled={!isEligibleForPurchase || productQuantity <= 1}
                      onClick={() => setProductQuantity(Math.max(1, productQuantity - 1))}
                      style={{
                        minWidth: '40px',
                        minHeight: '42px',
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-ivory)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: isEligibleForPurchase && productQuantity > 1 ? 'pointer' : 'not-allowed',
                        transition: visual.buttonTransition
                      }}
                      aria-label="Disminuir cantidad"
                    >
                      <Minus size={14} aria-hidden="true" />
                    </button>
                    <span
                      style={{
                        minWidth: '24px',
                        textAlign: 'center',
                        fontSize: '13px',
                        fontWeight: 600
                      }}
                    >
                      {productQuantity}
                    </span>
                    <button
                      type="button"
                      disabled={!isEligibleForPurchase || productQuantity >= maximumAvailableStock}
                      onClick={() => setProductQuantity(Math.min(maximumAvailableStock, productQuantity + 1))}
                      style={{
                        minWidth: '40px',
                        minHeight: '42px',
                        background: 'none',
                        border: 'none',
                        color: 'var(--color-ivory)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor:
                          isEligibleForPurchase && productQuantity < maximumAvailableStock
                            ? 'pointer'
                            : 'not-allowed',
                        transition: visual.buttonTransition
                      }}
                      aria-label="Aumentar cantidad"
                    >
                      <Plus size={14} aria-hidden="true" />
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={!isEligibleForPurchase}
                    onClick={handleAddToCartAction}
                    data-cursor={isEligibleForPurchase ? 'AÑADIR' : undefined}
                    className="modal-action-btn"
                    style={{
                      minHeight: '44px',
                      padding: '12px 22px',
                      backgroundColor: isEligibleForPurchase
                        ? isAddedFeedbackActive
                          ? 'var(--color-success)'
                          : 'var(--color-gold)'
                        : 'rgba(255, 255, 255, 0.04)',
                      color: isEligibleForPurchase ? 'var(--color-obsidian)' : '#9a9389',
                      border: isEligibleForPurchase ? 'none' : '1px solid var(--color-border)',
                      borderRadius: '1px',
                      fontSize: '10.5px',
                      fontWeight: 700,
                      letterSpacing: '0.14em',
                      textTransform: 'uppercase',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      cursor: isEligibleForPurchase ? 'pointer' : 'not-allowed',
                      transition: visual.buttonTransition
                    }}
                  >
                    {isEligibleForPurchase && <ShoppingBag size={15} aria-hidden="true" />}
                    <span>
                      {isEligibleForPurchase
                        ? isAddedFeedbackActive
                          ? '¡Agregado!'
                          : 'Añadir a la bolsa'
                        : !isProductOrVariantPriced
                        ? 'Bajo Consulta'
                        : 'Agotado'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Derecha (Escritorio) / Superior (Móvil): Mismo nicho empotrado expandido con loción emergente */}
          <div className="adara-showroom-detail-stage">
            <ShowroomBasaltCavity
              product={product}
              visual={visual}
              variant="stage"
              isEmerged={true}
              fallbackSize="modal"
              cavityRef={alcoveRef}
              bottleRef={bottleRef}
            />
          </div>
        </div>
      </div>
    </div>
    </>
  );
};
