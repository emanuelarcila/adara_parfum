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
import {
  getVisibleProductVariants,
  resolveDefaultSelectableVariant,
  resolveProductSpecialty
} from '../../services/productCatalogService';
import { useAdaptiveExperience } from '../../engine/adaptive';
import {
  buildShowroomLightingVariables,
  resolveFragranceAtmosphere,
  resolveShowroomVisualProfile,
  splitEditorialAccentTitle
} from './showroom/showroomAtmosphere';
import { ShowroomFragranceFrame } from './showroom/ShowroomFragranceFrame';
import { LuxuryBuyButton } from '../common/LuxuryBuyButton';
import { ArrowLeft, Plus, Minus, ShoppingBag, Check, Heart } from 'lucide-react';

/**
 * Propiedades del modal de cámara inmersiva y ficha olfativa de la fragancia.
 */
interface ProductDetailModalProps {
  /** Fragancia seleccionada para desplegar o null si está cerrada. */
  product: Product | null;
  /** Coordenadas del nicho origen para ejecutar la transición espacial con aumento. */
  originRect?: ShowroomOriginRect | null;
  /** Identificador de la presentación preseleccionada desde la tarjeta del showroom. */
  initialVariantId?: string | null;
  /** Indica si la fragancia actual está marcada como favorita. */
  isFavorite?: boolean;
  /** Callback para alternar el estado favorito de la fragancia. */
  onToggleFavorite?: (product: Product) => void;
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
  initialVariantId = null,
  isFavorite = false,
  onToggleFavorite,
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
  const closingRef = useRef<boolean>(false);
  const closeTimerRef = useRef<number | null>(null);
  const addedFeedbackTimerRef = useRef<number | null>(null);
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

  // Orquestación FLIP compositor-only (zero filter repaint / zero reflow en primer frame)
  useLayoutEffect(() => {
    if (!isOpen || !product) return;
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    // Fija el bloqueo de scroll antes de medir rects para evitar salto de layout en el fotograma 1
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.body.style.overflow = 'hidden';
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const isReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isBasicMode = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC';

    const running: Animation[] = [];
    if (!isBasicMode && !isReducedMotion) {
      const alcoveEl = alcoveRef.current;
      const ledgerEl = ledgerInnerRef.current;
      const scrimEl = scrimRef.current;
      const isCompactViewport = window.innerWidth < 900;
      const useGentleMobileCurve = !visual.desktopPassthrough || isCompactViewport;

      if (scrimEl && typeof scrimEl.animate === 'function') {
        running.push(
          scrimEl.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: useGentleMobileCurve ? 280 : 220,
            easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
            fill: 'backwards'
          })
        );
      }

      if (alcoveEl && typeof alcoveEl.animate === 'function') {
        const targetRect = alcoveEl.getBoundingClientRect();
        const src = originRectRef.current;
        if (src && src.width > 24 && targetRect.width > 24 && targetRect.height > 24) {
          const dx = src.left + src.width / 2 - (targetRect.left + targetRect.width / 2);
          const dy = src.top + src.height / 2 - (targetRect.top + targetRect.height / 2);
          const ratioX = src.width / targetRect.width;
          const ratioY = src.height / targetRect.height;
          const startScale = Math.min(1.25, Math.max(0.28, (ratioX + ratioY) / 2));
          running.push(
            alcoveEl.animate(
              [
                {
                  transform: `translate3d(${dx}px, ${dy}px, 0) scale(${startScale})`,
                  opacity: 1
                },
                {
                  transform: 'translate3d(0, 0, 0) scale(1)',
                  opacity: 1
                }
              ],
              {
                duration: useGentleMobileCurve
                  ? visual.useScrollReveal
                    ? 390
                    : 330
                  : 360,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'backwards'
              }
            )
          );
        } else {
          running.push(
            alcoveEl.animate(
              [
                { opacity: 0.72, transform: 'scale(0.94)' },
                { opacity: 1, transform: 'scale(1)' }
              ],
              {
                duration: useGentleMobileCurve ? 300 : 280,
                easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
                fill: 'backwards'
              }
            )
          );
        }
      }

      if (ledgerEl && typeof ledgerEl.animate === 'function') {
        running.push(
          ledgerEl.animate(
            [
              {
                opacity: 0,
                transform: useGentleMobileCurve || visual.useScrollReveal ? 'translate3d(0, 12px, 0)' : 'none'
              },
              { opacity: 1, transform: 'translate3d(0, 0, 0)' }
            ],
            {
              duration: useGentleMobileCurve ? 320 : 280,
              delay: useGentleMobileCurve ? 85 : visual.useScrollReveal ? 85 : 0,
              easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
              fill: 'backwards'
            }
          )
        );
      }
    }

    closingRef.current = false;
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
      closingRef.current = false;
      running.forEach((anim) => {
        try {
          anim.cancel();
        } catch {
          // noop
        }
      });
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
    };
  }, [isOpen, product?.id, visual.desktopPassthrough, visual.sourceProfile, visual.useScrollReveal]);

  // Inicializar presentación y anuncio accesible al cambiar de fragancia o tamaño preseleccionado
  useEffect(() => {
    setProductQuantity(1);
    setIsAddedFeedbackActive(false);

    const defaultVariant = resolveDefaultSelectableVariant(product, initialVariantId);
    setSelectedVariantId(defaultVariant ? defaultVariant.id : null);
    setLiveAnnouncement(
      product
        ? defaultVariant
          ? `Ficha abierta: ${product.name}, presentación ${defaultVariant.volume}`
          : `Ficha abierta: ${product.name}`
        : ''
    );
  }, [product, initialVariantId]);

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

  const handleRequestClose = useCallback(() => {
    if (closingRef.current) return;

    const isReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isBasicMode = !visual.desktopPassthrough && visual.sourceProfile === 'BASIC';

    if (
      typeof window === 'undefined' ||
      visual.desktopPassthrough ||
      isBasicMode ||
      isReducedMotion
    ) {
      onCloseRef.current();
      return;
    }

    closingRef.current = true;
    const scrimEl = scrimRef.current;
    const dialogEl = dialogRef.current;
    const exitDuration = 190;

    if (scrimEl && typeof scrimEl.animate === 'function') {
      scrimEl.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: exitDuration,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards'
      });
    }
    if (dialogEl && typeof dialogEl.animate === 'function') {
      dialogEl.animate(
        [
          { opacity: 1, transform: 'translate3d(0, 0, 0) scale(1)' },
          { opacity: 0, transform: 'translate3d(0, 8px, 0) scale(0.97)' }
        ],
        {
          duration: exitDuration,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards'
        }
      );
    }

    closeTimerRef.current = window.setTimeout(() => {
      closeTimerRef.current = null;
      closingRef.current = false;
      onCloseRef.current();
    }, exitDuration + 5);
  }, [visual.desktopPassthrough, visual.sourceProfile]);

  const requestCloseRef = useRef(handleRequestClose);
  requestCloseRef.current = handleRequestClose;

  // Escape + Focus Trap estricto (el bloqueo de scroll ya se aplica sin salto en useLayoutEffect)
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        requestCloseRef.current();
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
    };
  }, [isOpen]);

  const variantsList = useMemo(() => getVisibleProductVariants(product), [product]);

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

  useEffect(() => {
    return () => {
      if (addedFeedbackTimerRef.current !== null && typeof window !== 'undefined') {
        window.clearTimeout(addedFeedbackTimerRef.current);
      }
    };
  }, []);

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
    if (addedFeedbackTimerRef.current !== null && typeof window !== 'undefined') {
      window.clearTimeout(addedFeedbackTimerRef.current);
      addedFeedbackTimerRef.current = null;
    }
    setIsAddedFeedbackActive(true);
    setLiveAnnouncement(
      `${product.name}${activeSelectedVariant ? ` ${activeSelectedVariant.volume}` : ''} agregado a la bolsa`
    );
    if (typeof window !== 'undefined') {
      addedFeedbackTimerRef.current = window.setTimeout(() => {
        setIsAddedFeedbackActive(false);
        addedFeedbackTimerRef.current = null;
      }, 1400);
    }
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
        onClick={handleRequestClose}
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
          onClick={handleRequestClose}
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
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  marginBottom: '12px'
                }}
              >
                <div className="eyebrow" style={{ marginBottom: 0 }}>
                  {specialty}
                  {product.family ? ` · ${product.family}` : ''}
                </div>

                {onToggleFavorite && (
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(product)}
                    className={`adara-modal-fav-btn${isFavorite ? ' is-active' : ''}`}
                    aria-pressed={isFavorite}
                    aria-label={isFavorite ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`}
                  >
                    <Heart
                      size={16}
                      fill={isFavorite ? 'var(--color-gold)' : 'none'}
                      color={isFavorite ? 'var(--color-gold)' : 'currentColor'}
                      aria-hidden="true"
                    />
                    <span>{isFavorite ? 'Guardado' : 'Favorito'}</span>
                  </button>
                )}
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

              {/* Selector accesible de presentación / volumen (30 ml, 60 ml, 100 ml) */}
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
                <div className="adara-showroom-detail-price-stepper-row">
                  <div className="adara-showroom-detail-price-col">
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
                      {activeSelectedVariant ? `Precio ${activeSelectedVariant.volume} COP` : 'Precio COP'}
                    </span>
                    <div className="adara-showroom-detail-price-stack">
                      <p
                        key={`unit-${activeSelectedVariant?.id || 'base'}`}
                        className={`modal-action-bar-price${isBasic ? '' : ' adara-price-tick'}`}
                        style={{
                          fontSize: isProductOrVariantPriced ? '22px' : '17px',
                          fontWeight: 600,
                          color: isProductOrVariantPriced ? 'var(--color-ivory)' : 'var(--color-gold-light)',
                          lineHeight: 1.15,
                          margin: 0
                        }}
                      >
                        {isProductOrVariantPriced && typeof activeUnitPriceCOP === 'number'
                          ? formatCOP(activeUnitPriceCOP)
                          : 'Bajo consulta'}
                      </p>
                      {isProductOrVariantPriced && typeof activeUnitPriceCOP === 'number' && productQuantity > 1 && (
                        <span
                          key={`sub-${productQuantity}-${activeSelectedVariant?.id || 'base'}`}
                          data-testid="modal-quantity-subtotal"
                          className={isBasic ? undefined : 'adara-price-tick'}
                          style={{
                            display: 'block',
                            fontSize: '15px',
                            fontWeight: 600,
                            color: 'var(--color-gold-light)',
                            whiteSpace: 'nowrap',
                            lineHeight: 1.2
                          }}
                        >
                          ({formatCOP(activeUnitPriceCOP * productQuantity)})
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    className="adara-showroom-detail-qty-stepper"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      flexShrink: 0,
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
                      className="adara-qty-btn"
                      style={{
                        minWidth: '38px',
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
                      className="adara-qty-btn"
                      style={{
                        minWidth: '38px',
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
                </div>

                <div className="adara-showroom-detail-cta-wrap">
                  <LuxuryBuyButton
                    type="button"
                    disabled={!isEligibleForPurchase}
                    onClick={handleAddToCartAction}
                    ready={isEligibleForPurchase}
                    detonated={isAddedFeedbackActive}
                    basicMode={isBasic}
                    cursorLabel="AÑADIR"
                    className="modal-action-btn"
                    style={{
                      minHeight: '44px',
                      padding: '12px 20px',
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
                    {isEligibleForPurchase &&
                      (isAddedFeedbackActive ? (
                        <Check size={16} className="adara-buy-cta-check" aria-hidden="true" />
                      ) : (
                        <ShoppingBag size={15} className="adara-buy-cta-icon" aria-hidden="true" />
                      ))}
                    <span className="adara-buy-cta-label">
                      {isEligibleForPurchase
                        ? isAddedFeedbackActive
                          ? '¡Agregado!'
                          : 'Añadir a la bolsa'
                        : !isProductOrVariantPriced
                        ? 'Bajo Consulta'
                        : 'Agotado'}
                    </span>
                  </LuxuryBuyButton>
                </div>
              </div>
            </div>
          </div>

          {/* Derecha (Escritorio) / Superior (Móvil): Escenario limpio expandido con loción emergente */}
          <div className="adara-showroom-detail-stage">
            <ShowroomFragranceFrame
              product={product}
              visual={visual}
              variant="stage"
              isEmerged={false}
              fallbackSize="modal"
              frameRef={alcoveRef}
              bottleRef={bottleRef}
            />
          </div>
        </div>
      </div>
    </div>
    </>
  );
};
