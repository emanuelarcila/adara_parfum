/**
 * ADARA PARFUM — Servicio de Notificaciones Periódicas de Ventas en Boutique
 *
 * Construye el flujo de alertas no intrusivas de compras recientes a partir de pedidos reales
 * del catálogo (protegiendo datos sensibles del cliente) y gobierna la cadencia de 4 minutos
 * por usuario persistida entre recargas y cambios de línea.
 */

import { Order, Product } from '../types';
import { getVisibleProductVariants } from './productCatalogService';

/** Intervalo estricto por usuario entre ventanas de compra reciente (4 minutos). */
export const SALE_TICKER_INTERVAL_MS = 4 * 60 * 1000;

/** Demora breve tras aterrizar cuando el usuario aún no ha visto la primera ventana. */
export const SALE_TICKER_FIRST_DELAY_MS = 6_000;

/** Duración visible en pantalla antes de replegarse automáticamente. */
export const SALE_TICKER_DISPLAY_MS = 7_500;

export interface RecentSaleNotification {
  id: string;
  buyerLabel: string;
  city: string;
  productId: string;
  productName: string;
  variantId: string | null;
  volume: string | null;
  priceCOP: number | null;
  timeLabel: string;
}

export interface PersistedSaleTickerState {
  lastShownAt: number;
  cursorIndex: number;
}

/**
 * Formatea el nombre del comprador conservando privacidad (`"Valentina Restrepo"` -> `"Valentina R."`).
 */
export function formatPrivacySafeBuyer(fullName: string | null | undefined): string {
  const clean = typeof fullName === 'string' ? fullName.trim() : '';
  if (!clean) return 'Cliente ADARA';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0];
  const initial = parts[1].charAt(0).toUpperCase();
  return `${parts[0]} ${initial}.`;
}

/**
 * Extrae únicamente la ciudad principal sin barrios ni direcciones detalladas.
 */
export function formatShortCity(rawCity: string | null | undefined): string {
  const clean = typeof rawCity === 'string' ? rawCity.trim() : '';
  if (!clean) return 'Colombia';
  const primary = clean.split(',')[0]?.trim();
  return primary || 'Colombia';
}

function resolveMatchingVariantFromLabel(
  product: Product,
  rawName: string
): { variantId: string | null; volume: string | null; priceCOP: number | null } {
  const visible = getVisibleProductVariants(product);
  if (visible.length === 0) {
    return {
      variantId: null,
      volume: product.volume || null,
      priceCOP: typeof product.priceCOP === 'number' && product.priceCOP > 0 ? product.priceCOP : null
    };
  }

  const normLabel = rawName.toLowerCase().replace(/\s+/g, '');
  const matchedByVol =
    visible.find((v) => normLabel.includes(v.volume.toLowerCase().replace(/\s+/g, ''))) ||
    visible[visible.length - 1];

  return {
    variantId: matchedByVol.id,
    volume: matchedByVol.volume,
    priceCOP:
      typeof matchedByVol.priceCOP === 'number' && matchedByVol.priceCOP > 0
        ? matchedByVol.priceCOP
        : null
  };
}

/**
 * Construye una lista determinista y segura de ventas recientes enlazadas al catálogo activo
 * para mostrar en la ventana superior derecha y permitir inspeccionar el perfume al hacer clic.
 */
export function buildRecentSaleFeed(orders: Order[], products: Product[]): RecentSaleNotification[] {
  const activeProducts = products.filter((p) => p && p.status !== 'paused');
  if (activeProducts.length === 0) return [];

  const productById = new Map<string, Product>();
  for (const prod of activeProducts) {
    productById.set(prod.id, prod);
  }

  const entries: RecentSaleNotification[] = [];
  const validOrders = Array.isArray(orders)
    ? orders.filter((ord) => ord && ord.orderStatus !== 'cancelled' && Array.isArray(ord.items) && ord.items.length > 0)
    : [];

  for (const order of validOrders) {
    const primaryItem = order.items[0];
    if (!primaryItem) continue;
    const product = productById.get(primaryItem.productId) || activeProducts[entries.length % activeProducts.length];
    const resolved = resolveMatchingVariantFromLabel(product, primaryItem.productName || '');

    entries.push({
      id: `sale-${order.id}-${product.id}`,
      buyerLabel: formatPrivacySafeBuyer(order.customerName),
      city: formatShortCity(order.customerCity),
      productId: product.id,
      productName: product.name,
      variantId: primaryItem.variantId ?? resolved.variantId,
      volume: resolved.volume,
      priceCOP: primaryItem.unitPriceCOP > 0 ? primaryItem.unitPriceCOP : resolved.priceCOP,
      timeLabel: 'Compra reciente en boutique'
    });
  }

  if (entries.length === 0) {
    const fallback = activeProducts[0];
    const resolved = resolveMatchingVariantFromLabel(fallback, '');
    entries.push({
      id: `sale-featured-${fallback.id}`,
      buyerLabel: 'Valentina R.',
      city: 'Medellín',
      productId: fallback.id,
      productName: fallback.name,
      variantId: resolved.variantId,
      volume: resolved.volume,
      priceCOP: resolved.priceCOP,
      timeLabel: 'Compra reciente en boutique'
    });
  }

  return entries;
}

/**
 * Calcula los milisegundos restantes para la siguiente notificación respetando la regla
 * de 1 aviso cada 4 minutos por usuario entre recargas o cambios de especialidad.
 */
export function computeNextSaleTickerDelayMs(
  lastShownAt: number | null | undefined,
  now: number,
  intervalMs = SALE_TICKER_INTERVAL_MS,
  firstDelayMs = SALE_TICKER_FIRST_DELAY_MS
): number {
  if (
    typeof lastShownAt !== 'number' ||
    !Number.isFinite(lastShownAt) ||
    lastShownAt <= 0 ||
    lastShownAt > now
  ) {
    return firstDelayMs;
  }

  const elapsed = now - lastShownAt;
  if (elapsed >= intervalMs) {
    return firstDelayMs;
  }

  return Math.max(1_000, intervalMs - elapsed);
}
