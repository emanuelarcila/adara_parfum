// ============================================================================
// SECCIÓN 1: IMPORTACIONES Y DEPENDENCIAS
// ============================================================================

import { Product, CartItem, getCartItemKey } from '../types';
import { findProductVariant, hasProductVariants } from './productCatalogService';

// ============================================================================
// SECCIÓN 2: TIPOS Y NOTIFICACIONES DE VALIDACIÓN
// ============================================================================

/**
 * Notificación emitida cuando se detecta una discrepancia entre el estado local
 * del carrito y la verdad autoritativa del catálogo de productos.
 *
 * @remarks
 * Los avisos permiten retroalimentar al usuario de forma transparente cuando un precio
 * se corrige, un stock se acota al límite físico disponible o un ítem inactivo se remueve.
 */
export interface CartValidationNotice {
  /** ID del producto que presentó la discrepancia. */
  productId: string;
  /** ID de la presentación o variante si aplica. */
  variantId?: string;
  /** Nombre visible del producto para el mensaje al comprador. */
  productName: string;
  /** Categoría técnica de la inconsistencia detectada. */
  type: 'price_corrected' | 'quantity_clamped' | 'item_removed' | 'variant_missing';
  /** Mensaje explicativo legible para interfaz de usuario. */
  message: string;
  /** Valor numérico anterior en el carrito (precio o cantidad). */
  previousValue?: number;
  /** Valor numérico oficial corregido y autorizado. */
  newValue?: number;
}

/**
 * Resultado estructurado de la reconciliación del carrito contra el catálogo.
 */
export interface CartValidationResult {
  /** Lista depurada de ítems con precios y existencias autorizadas. */
  validItems: CartItem[];
  /** Avisos de ajustes o correcciones realizadas durante el cotejo. */
  notices: CartValidationNotice[];
  /** `true` si se aplicó al menos una corrección sobre los ítems del carrito. */
  hasChanges: boolean;
  /** Subtotal consolidado en COP de las líneas válidas. */
  totalCOP: number;
}

// ============================================================================
// SECCIÓN 3: RECONCILIACIÓN Y AUDITORÍA ANTI-MANIPULACIÓN
// ============================================================================

/**
 * NOTA DE SEGURIDAD ARQUITECTÓNICA (FASE PRE-FIRESTORE):
 *
 * Esta validación y reconciliación en el cliente garantiza que la interfaz de usuario,
 * el carrito persistido en localStorage y los resúmenes de checkout reflejen siempre
 * los precios, existencias y variantes autoritativas del catálogo actual, neutralizando
 * manipulaciones locales accidentales o intencionales (ej. tampering de localStorage).
 *
 * ADVERTENCIA CRÍTICA:
 * En una aplicación web comercial, ninguna validación ejecutada exclusivamente en el navegador
 * se considera prueba definitiva contra fraude. Cuando ADARA PARFUM active la persistencia en
 * Firebase Firestore y pasarelas de pago (Addi, Sistecrédito, Wompi, etc.), esta misma lógica
 * DEBE ejecutarse en el backend (Cloud Functions / Transacciones de Firestore) para verificar
 * los precios y existencias en la base de datos antes de autorizar cualquier transacción o pedido.
 */

/**
 * Valida y reconcilia un arreglo de ítems del carrito contra el catálogo autoritativo de productos.
 *
 * @remarks
 * Reglas de integridad aplicadas:
 * 1. Si el producto ya no existe en el catálogo o no está activo (`'active'`), se remueve de la bolsa.
 * 2. Si el ítem tiene variante (`variantId`):
 *    - Se verifica que la variante exista y no esté descontinuada.
 *    - Se toma el precio real de la variante como fuente de verdad (`variant.priceCOP`).
 *    - Si el precio local difería, se actualiza al precio autoritativo.
 *    - Se valida el stock disponible de la variante; si la cantidad supera el stock, se ajusta al máximo posible.
 * 3. Si el ítem no tiene variante:
 *    - Se toma el precio real del producto (`product.priceCOP`).
 *    - Si el precio local difería, se actualiza al precio autoritativo.
 *    - Se valida el stock del producto principal.
 * 4. La cantidad se normaliza como entero positivo (mínimo 1).
 *
 * @param cartItems - Ítems persistidos o en memoria del carrito del usuario.
 * @param catalog - Lista de productos autoritativos oficiales del catálogo.
 * @returns Objeto {@link CartValidationResult} con ítems válidos, avisos y total recalculado.
 */
export function reconcileCartWithCatalog(
  cartItems: CartItem[],
  catalog: Product[]
): CartValidationResult {
  const validItems: CartItem[] = [];
  const notices: CartValidationNotice[] = [];
  let hasChanges = false;

  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return { validItems: [], notices: [], hasChanges: false, totalCOP: 0 };
  }

  const mergedByKey = new Map<string, CartItem>();

  for (const rawItem of cartItems) {
    if (!rawItem || !rawItem.product || typeof rawItem.product.id !== 'string' || !rawItem.product.id.trim()) {
      hasChanges = true;
      continue;
    }

    const rawQty =
      typeof rawItem.quantity === 'number' && Number.isFinite(rawItem.quantity)
        ? Math.floor(rawItem.quantity)
        : 1;
    const normalizedQty = Math.max(1, rawQty);
    if (normalizedQty !== rawItem.quantity) {
      hasChanges = true;
    }

    const key = getCartItemKey(rawItem.product.id.trim(), rawItem.variantId || undefined);
    const existing = mergedByKey.get(key);
    if (existing) {
      hasChanges = true;
      existing.quantity += normalizedQty;
    } else {
      mergedByKey.set(key, {
        ...rawItem,
        quantity: normalizedQty
      });
    }
  }

  for (const item of mergedByKey.values()) {
    // 1. Buscar producto en catálogo autoritativo
    const authoritativeProduct = catalog.find((p) => p.id === item.product.id);
    if (!authoritativeProduct || authoritativeProduct.status !== 'active') {
      hasChanges = true;
      notices.push({
        productId: item.product.id,
        variantId: item.variantId,
        productName: item.product.name || 'Fragancia',
        type: 'item_removed',
        message: `'${item.product.name}' ya no está disponible en el catálogo activo y se removió de la bolsa.`
      });
      continue;
    }

    let effectiveQty = item.quantity;

    // 2. Resolver fuente autoritativa (variante o producto plano) de manera unificada
    const productHasVariants = hasProductVariants(authoritativeProduct);
    if (productHasVariants && !item.variantId) {
      hasChanges = true;
      notices.push({
        productId: authoritativeProduct.id,
        productName: authoritativeProduct.name,
        type: 'variant_missing',
        message: `'${authoritativeProduct.name}' requiere seleccionar una presentación válida y se removió de la bolsa.`
      });
      continue;
    }

    const withVariants = Boolean(item.variantId && productHasVariants);
    const authoritativeVariant = withVariants
      ? findProductVariant(authoritativeProduct, item.variantId)
      : undefined;

    if (withVariants && (!authoritativeVariant || authoritativeVariant.status === 'paused')) {
      hasChanges = true;
      notices.push({
        productId: authoritativeProduct.id,
        variantId: item.variantId,
        productName: authoritativeProduct.name,
        type: 'variant_missing',
        message: `La presentación seleccionada de '${authoritativeProduct.name}' ya no está disponible.`
      });
      continue;
    }

    const sourceEntity = authoritativeVariant || authoritativeProduct;
    const displayLabel = authoritativeVariant
      ? `${authoritativeProduct.name} (${authoritativeVariant.volume})`
      : authoritativeProduct.name;

    const expectedPrice =
      typeof sourceEntity.priceCOP === 'number' && Number.isFinite(sourceEntity.priceCOP) && sourceEntity.priceCOP > 0
        ? sourceEntity.priceCOP
        : null;

    if (expectedPrice !== null && item.unitPriceCOP !== expectedPrice) {
      hasChanges = true;
      notices.push({
        productId: authoritativeProduct.id,
        variantId: authoritativeVariant?.id,
        productName: displayLabel,
        type: 'price_corrected',
        message: `El precio de '${displayLabel}' se actualizó al valor oficial del catálogo.`,
        previousValue: item.unitPriceCOP ?? undefined,
        newValue: expectedPrice
      });
    }

    const maxStock =
      typeof sourceEntity.stock === 'number' && Number.isFinite(sourceEntity.stock)
        ? Math.max(0, Math.floor(sourceEntity.stock))
        : 0;
    if (maxStock <= 0 || authoritativeVariant?.status === 'sold-out') {
      hasChanges = true;
      notices.push({
        productId: authoritativeProduct.id,
        variantId: authoritativeVariant?.id,
        productName: displayLabel,
        type: authoritativeVariant ? 'variant_missing' : 'item_removed',
        message: `'${displayLabel}' se quedó sin existencias disponibles y se removió de la bolsa.`
      });
      continue;
    }

    if (effectiveQty > maxStock) {
      hasChanges = true;
      notices.push({
        productId: authoritativeProduct.id,
        variantId: authoritativeVariant?.id,
        productName: displayLabel,
        type: 'quantity_clamped',
        message: `La cantidad solicitada de '${displayLabel}' superaba las ${maxStock} uds disponibles y fue ajustada.`,
        previousValue: effectiveQty,
        newValue: maxStock
      });
      effectiveQty = maxStock;
    }

    validItems.push({
      product: authoritativeProduct,
      variantId: authoritativeVariant?.id,
      volume: authoritativeVariant
        ? authoritativeVariant.volume || item.volume
        : authoritativeProduct.volume || item.volume || undefined,
      unitPriceCOP: expectedPrice,
      quantity: effectiveQty
    });
  }

  // Recalcular subtotal consolidado sobre precios verificados
  const totalCOP = validItems.reduce((acc, it) => {
    const p = it.unitPriceCOP && it.unitPriceCOP > 0 ? it.unitPriceCOP : 0;
    return acc + p * it.quantity;
  }, 0);

  return {
    validItems,
    notices,
    hasChanges,
    totalCOP
  };
}
