import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { Order, Product } from '../../types';
import { formatCOP } from '../../data/mockData';
import { readStorageJson, writeStorageJson } from '../../lib/storage';
import {
  buildRecentSaleFeed,
  computeNextSaleTickerDelayMs,
  PersistedSaleTickerState,
  RecentSaleNotification,
  SALE_TICKER_DISPLAY_MS
} from '../../services/saleTickerService';
import { useAdaptiveExperience } from '../../engine/adaptive';
import { ProductImage } from '../common/ProductImage';
import { PowderBurstTrails } from '../common/PowderBurstTrails';

const SALE_TICKER_STORAGE_KEY = 'adara_sale_ticker_v1';

function readPersistedTickerState(): PersistedSaleTickerState | null {
  return readStorageJson<PersistedSaleTickerState | null>(
    SALE_TICKER_STORAGE_KEY,
    null,
    (val): val is PersistedSaleTickerState =>
      Boolean(
        val &&
          typeof val === 'object' &&
          typeof (val as PersistedSaleTickerState).lastShownAt === 'number' &&
          typeof (val as PersistedSaleTickerState).cursorIndex === 'number'
      )
  );
}

interface RecentSaleAlertProps {
  /** Pedidos históricos y recientes del catálogo. */
  orders: Order[];
  /** Catálogo vivo para resolver imagen, precio y apertura directa del frasco. */
  products: Product[];
  /** Indica si la vista actual corresponde a una página dedicada de línea (`?linea=...`). */
  isSpecialtyPage?: boolean;
  /** Pausa la ventana flotante mientras haya un modal o cajón de compra abierto. */
  isSuspended?: boolean;
  /** Abre la fragancia recomendada al pulsar la ventana de venta. */
  onInspectProduct?: (product: Product, variantId?: string | null) => void;
}

/**
 * Ventana flotante discreta en la esquina superior derecha que notifica compras
 * recientes cada 4 minutos por usuario con estelas descendentes de pólvora dorada al aparecer.
 */
export const RecentSaleAlert: React.FC<RecentSaleAlertProps> = ({
  orders,
  products,
  isSpecialtyPage = false,
  isSuspended = false,
  onInspectProduct
}) => {
  const { desktopPassthrough, profile } = useAdaptiveExperience();
  const isBasicMobile = !desktopPassthrough && profile === 'BASIC';

  const feed = useMemo(() => buildRecentSaleFeed(orders, products), [orders, products]);
  const feedRef = useRef<RecentSaleNotification[]>(feed);
  feedRef.current = feed;

  const [activeNotification, setActiveNotification] = useState<RecentSaleNotification | null>(null);
  const showTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  const clearAllTimers = useCallback(() => {
    if (typeof window === 'undefined') return;
    if (showTimerRef.current !== null) {
      window.clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  const scheduleNext = useCallback(() => {
    if (typeof window === 'undefined' || feedRef.current.length === 0) return;

    clearAllTimers();
    const persisted = readPersistedTickerState();
    const delayMs = computeNextSaleTickerDelayMs(persisted?.lastShownAt ?? null, Date.now());

    showTimerRef.current = window.setTimeout(() => {
      const list = feedRef.current;
      if (list.length === 0) return;

      const latest = readPersistedTickerState();
      const currentIndex = Math.max(0, latest?.cursorIndex ?? 0) % list.length;
      const chosen = list[currentIndex];
      writeStorageJson(SALE_TICKER_STORAGE_KEY, {
        lastShownAt: Date.now(),
        cursorIndex: (currentIndex + 1) % list.length
      });

      setActiveNotification(chosen);
      hideTimerRef.current = window.setTimeout(() => {
        setActiveNotification(null);
        scheduleNext();
      }, SALE_TICKER_DISPLAY_MS);
    }, delayMs);
  }, [clearAllTimers]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    if (isSuspended) {
      setActiveNotification(null);
      clearAllTimers();
      return;
    }

    scheduleNext();
    return clearAllTimers;
  }, [isSuspended, feed.length, scheduleNext, clearAllTimers]);

  if (isSuspended || !activeNotification) return null;

  const matchedProduct = products.find((p) => p.id === activeNotification.productId);
  if (!matchedProduct) return null;

  const handleDismiss = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    setActiveNotification(null);
    scheduleNext();
  };

  const handleInspect = () => {
    setActiveNotification(null);
    if (onInspectProduct) {
      onInspectProduct(matchedProduct, activeNotification.variantId);
    }
  };

  return (
    <aside
      key={activeNotification.id}
      data-testid="recent-sale-alert"
      role="status"
      aria-live="polite"
      aria-label={`Compra reciente: ${activeNotification.productName}`}
      className={`adara-sale-alert${isSpecialtyPage ? ' is-specialty' : ''}${
        isBasicMobile ? ' is-basic' : ''
      }`}
    >
      <PowderBurstTrails variant="card" active={!isBasicMobile} />

      <div
        className="adara-sale-alert-panel"
        style={{
          backgroundColor: isBasicMobile ? '#12110e' : 'rgba(15, 14, 12, 0.95)',
          backdropFilter: !isBasicMobile && desktopPassthrough ? 'blur(16px)' : 'none',
          WebkitBackdropFilter: !isBasicMobile && desktopPassthrough ? 'blur(16px)' : 'none'
        }}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={handleInspect}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              handleInspect();
            }
          }}
          data-cursor="VER"
          className="adara-sale-alert-body"
        >
          <div className="adara-sale-alert-thumb">
            <ProductImage
              product={matchedProduct}
              fallbackSize="thumb"
              imgStyle={{ width: '100%', height: '100%', objectFit: 'cover' }}
            />
          </div>

          <div className="adara-sale-alert-content">
            <div className="adara-sale-alert-eyebrow">
              <span className="adara-sale-alert-dot" aria-hidden="true" />
              <Sparkles size={10} aria-hidden="true" />
              <span>Venta Confirmada</span>
            </div>

            <p className="adara-sale-alert-title">
              {activeNotification.buyerLabel} ·{' '}
              <span style={{ color: 'var(--color-gold-light)' }}>{activeNotification.city}</span>
            </p>

            <p className="adara-sale-alert-meta">
              Adquirió <strong>{activeNotification.productName}</strong>
              {activeNotification.volume ? ` · ${activeNotification.volume}` : ''}
              {typeof activeNotification.priceCOP === 'number' && activeNotification.priceCOP > 0
                ? ` (${formatCOP(activeNotification.priceCOP)})`
                : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Cerrar notificación de venta"
          className="adara-sale-alert-close"
        >
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
};
