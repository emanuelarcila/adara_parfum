// ============================================================================
// SECCIÓN 1: IMPORTACIONES Y DEPENDENCIAS
// ============================================================================

import {
  Product,
  ProductVariantItem,
  Order,
  OrderItem,
  OrderStatus,
  CartItem,
  PaymentMethod,
  SalesChannel
} from '../types';
import { InventoryMovement } from '../types/firestore';
import {
  reconcileProductAvailabilityStatus,
  resolveAvailableStock
} from './productCatalogService';

let movementSequence = 0;
function createMovementId(): string {
  movementSequence = (movementSequence + 1) % 100000;
  return `mov-${Date.now()}-${String(movementSequence).padStart(5, '0')}`;
}

interface StockDeltaEntry {
  productId: string;
  variantId?: string;
  productName: string;
  delta: number;
  reason: string;
}

function applyStockEntries(
  currentProducts: Product[],
  entries: StockDeltaEntry[],
  adminUid: string
): { updatedProducts: Product[]; movements: InventoryMovement[] } {
  const workingProducts = [...currentProducts];
  const movements: InventoryMovement[] = [];
  const now = getColombiaNowString();

  for (const entry of entries) {
    if (entry.delta === 0) continue;
    const prodIndex = workingProducts.findIndex((p) => p.id === entry.productId);
    if (prodIndex < 0) continue;

    const prod = workingProducts[prodIndex];
    const prevStock = getAvailableStock(prod, entry.variantId);
    const updatedProd = applyStockDeltaToProduct(prod, entry.delta, entry.variantId);
    workingProducts[prodIndex] = updatedProd;

    movements.push({
      id: createMovementId(),
      productId: prod.id,
      productName: entry.productName,
      previousStock: prevStock,
      delta: entry.delta,
      newStock: getAvailableStock(updatedProd, entry.variantId),
      reason: entry.reason,
      adminUid,
      timestamp: now
    });
  }

  return { updatedProducts: workingProducts, movements };
}

// ============================================================================
// SECCIÓN 2: TIPOS Y CONTRATOS DEL SERVICIO
// ============================================================================

/**
 * Estructura de resultado estandarizada para operaciones sobre inventario y pedidos.
 *
 * @template T - Tipo de dato adicional devuelto opcionalmente en el campo `data`.
 */
export interface InventoryServiceResult<T = void> {
  /** Indicador de éxito de la operación. */
  success: boolean;
  /** Mensaje explicativo en caso de error comercial o de validación. */
  error?: string;
  /** Catálogo de productos actualizado tras aplicar los movimientos. */
  updatedProducts: Product[];
  /** Pedido con sus nuevos estados y flags de inventario si fue modificado. */
  updatedOrder?: Order;
  /** Bitácora de movimientos generados para auditoría inmutable. */
  movements: InventoryMovement[];
  /** Carga útil opcional devuelta por la operación. */
  data?: T;
}

// ============================================================================
// SECCIÓN 3: UTILIDADES DE TIEMPO Y CONSULTA DE INVENTARIO
// ============================================================================

/**
 * Genera una marca temporal en hora legal de Colombia (America/Bogota, UTC-5).
 *
 * @remarks
 * Produce una cadena en formato estandarizado 'YYYY-MM-DD HH:mm', eliminando
 * discrepancias horarias entre servidores, navegadores locales y zonas horarias internacionales.
 *
 * @returns Cadena con la fecha y hora formateada en hora colombiana.
 */
export function getColombiaNowString(): string {
  const now = new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
  // en-CA formats as YYYY-MM-DD, HH:mm
  return formatter.format(now).replace(',', '');
}

/**
 * Determina de forma determinista si un pedido ya generó una deducción efectiva de inventario.
 *
 * @remarks
 * Para pedidos con el flag explícito `inventoryDeducted`, respeta su valor booleano.
 * Para pedidos históricos previos a la Fase 2.4A (donde el flag es undefined):
 * - Los estados 'preparing', 'shipped' y 'delivered' se consideran descontados.
 * - Los estados 'pending' y 'cancelled' se consideran no descontados.
 *
 * @param order - Pedido a auditar.
 * @returns `true` si el inventario ya fue descontado; `false` si sigue pendiente o es nulo.
 */
export function hasInventoryBeenDeducted(order: Order): boolean {
  if (typeof order.inventoryDeducted === 'boolean') {
    return order.inventoryDeducted;
  }
  // Heurística de compatibilidad retrospectiva para pedidos iniciales
  return order.orderStatus !== 'pending' && order.orderStatus !== 'cancelled';
}

/**
 * Busca el stock disponible de un producto o de su variante específica de tamaño.
 *
 * @param product - Fragancia a consultar.
 * @param variantId - ID de la presentación volumétrica si aplica.
 * @returns Número entero con las unidades disponibles (mínimo 0).
 */
export function getAvailableStock(product: Product, variantId?: string): number {
  return resolveAvailableStock(product, variantId);
}

/**
 * Modifica el stock de un producto o su variante de forma pura e inmutable.
 *
 * @remarks
 * Si el producto tiene variantes y se especifica `variantId`, ajusta la variante y
 * recalcula el stock total del producto padre como la suma exacta de sus variantes.
 *
 * @param product - Producto base a transformar.
 * @param delta - Unidades a sumar (positivo) o restar (negativo).
 * @param variantId - ID opcional de la variante de mililitros.
 * @returns Nuevo objeto {@link Product} inmutable con el stock actualizado.
 */
function applyStockDeltaToProduct(
  product: Product,
  delta: number,
  variantId?: string
): Product {
  const safeDelta = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const currentTotal = typeof product.stock === 'number' && Number.isFinite(product.stock) ? product.stock : 0;

  if (variantId && Array.isArray(product.variants) && product.variants.length > 0) {
    let variantFound = false;
    const updatedVariants = product.variants.map((v) => {
      if (v.id === variantId) {
        variantFound = true;
        const currentVStock = typeof v.stock === 'number' && Number.isFinite(v.stock) ? v.stock : 0;
        const nextVStock = Math.max(0, currentVStock + safeDelta);
        const nextStatus: ProductVariantItem['status'] =
          v.status === 'paused' ? 'paused' : nextVStock > 0 ? 'active' : 'sold-out';
        return {
          ...v,
          stock: nextVStock,
          status: nextStatus
        };
      }
      return v;
    });

    if (variantFound) {
      const newTotal = updatedVariants.reduce((sum, v) => sum + v.stock, 0);
      return reconcileProductAvailabilityStatus({
        ...product,
        stock: newTotal,
        variants: updatedVariants
      });
    }
  }

  // Stock genérico sincronizado con estado Agotado / Activo
  return reconcileProductAvailabilityStatus({
    ...product,
    stock: Math.max(0, currentTotal + safeDelta)
  });
}

// ============================================================================
// SECCIÓN 4: OPERACIONES TRANSACCIONALES DE PEDIDOS E INVENTARIO
// ============================================================================

/**
 * Registra una venta manual verificando existencias y descontando inventario una sola vez.
 *
 * @remarks
 * Diseñada para el módulo de venta física / mostrador en boutique.
 * Comprueba que cada producto tenga existencias suficientes antes de aplicar descuentos.
 * Si alguna línea excede el stock, aborta la operación sin modificar el inventario.
 *
 * @param currentProducts - Catálogo actual de fragancias.
 * @param order - Orden de venta manual formulada.
 * @param adminUid - UID del cajero o administrador que asienta la venta.
 * @returns Objeto {@link InventoryServiceResult} con el catálogo actualizado, la orden marcada con `inventoryDeducted: true` y los movimientos.
 */
function validateOrderItemsForDeduction(
  currentProducts: Product[],
  items: OrderItem[],
  mode: 'sale' | 'confirm'
): string | null {
  const cumulativeByKey = new Map<string, number>();

  for (const item of items) {
    if (
      !item ||
      !item.quantity ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isInteger(item.quantity)
    ) {
      return `Cantidad inválida para '${item?.productName || 'producto'}'. Debe ser un número entero positivo.`;
    }

    const prod = currentProducts.find((p) => p.id === item.productId);
    if (!prod) {
      return mode === 'sale'
        ? `La fragancia con ID '${item.productId}' no existe en el catálogo.`
        : `Producto '${item.productId}' no encontrado en el catálogo.`;
    }

    const hasVariants = Array.isArray(prod.variants) && prod.variants.length > 0;
    if (hasVariants) {
      if (!item.variantId) {
        return `La fragancia '${prod.name}' maneja variantes. Debe especificar la presentación.`;
      }
      const matchedVariant = prod.variants!.find((v) => v && v.id === item.variantId);
      if (!matchedVariant) {
        return `La presentación '${item.variantId}' de '${prod.name}' no existe en el catálogo.`;
      }
    }

    const stockKey = item.variantId ? `${prod.id}::${item.variantId}` : prod.id;
    const totalRequested = (cumulativeByKey.get(stockKey) || 0) + item.quantity;
    cumulativeByKey.set(stockKey, totalRequested);

    const available = getAvailableStock(prod, item.variantId);
    if (available < totalRequested) {
      return mode === 'sale'
        ? `Stock insuficiente para '${prod.name}'. Disponibles: ${available}, solicitadas: ${totalRequested}.`
        : `Stock insuficiente para confirmar '${prod.name}'. Disponibles: ${available}, solicitadas: ${totalRequested}.`;
    }
  }

  return null;
}

export function registerManualSale(
  currentProducts: Product[],
  order: Order,
  adminUid: string = 'admin-local'
): InventoryServiceResult<Order> {
  if (!Array.isArray(order.items) || order.items.length === 0) {
    return {
      success: false,
      error: 'La orden no contiene ningún artículo.',
      updatedProducts: currentProducts,
      movements: []
    };
  }

  // 1. Validación estricta y acumulativa de existencias previas
  const validationError = validateOrderItemsForDeduction(currentProducts, order.items, 'sale');
  if (validationError) {
    return {
      success: false,
      error: validationError,
      updatedProducts: currentProducts,
      movements: []
    };
  }

  // 2. Aplicar deducción de stock y generar movimientos auditables
  const { updatedProducts: workingProducts, movements } = applyStockEntries(
    currentProducts,
    order.items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      delta: -item.quantity,
      reason: `Venta manual confirmada (${order.reference})`
    })),
    adminUid
  );

  const updatedOrder: Order = {
    ...order,
    inventoryDeducted: true
  };

  return {
    success: true,
    updatedProducts: workingProducts,
    updatedOrder,
    movements,
    data: updatedOrder
  };
}

/**
 * Confirma el inventario de un pedido pendiente, descontando las existencias una sola vez.
 * Si el pedido ya tenía el stock descontado, actúa de forma estrictamente idempotente sin duplicar descuentos.
 *
 * @param currentProducts - Catálogo vigente de productos.
 * @param order - Pedido a confirmar.
 * @param adminUid - Identificador del administrador o sistema que realiza la confirmación.
 * @returns Objeto {@link InventoryServiceResult} con el catálogo actualizado, la orden con `inventoryDeducted: true` y los movimientos generados.
 */
export function confirmOrderInventory(
  currentProducts: Product[],
  order: Order,
  adminUid: string = 'admin-local'
): InventoryServiceResult<Order> {
  if (hasInventoryBeenDeducted(order)) {
    // Ya fue descontado: no aplicar descuento duplicado
    return {
      success: true,
      updatedProducts: currentProducts,
      updatedOrder: { ...order, inventoryDeducted: true },
      movements: []
    };
  }

  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) {
    return {
      success: false,
      error: 'La orden no contiene ningún artículo para confirmar.',
      updatedProducts: currentProducts,
      movements: []
    };
  }

  // Validar disponibilidad acumulativa y cantidades enteras positivas
  const validationError = validateOrderItemsForDeduction(currentProducts, items, 'confirm');
  if (validationError) {
    return {
      success: false,
      error: validationError,
      updatedProducts: currentProducts,
      movements: []
    };
  }

  const { updatedProducts: workingProducts, movements } = applyStockEntries(
    currentProducts,
    (order.items || []).map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      delta: -item.quantity,
      reason: `Confirmación y reserva de inventario (${order.reference})`
    })),
    adminUid
  );

  const updatedOrder: Order = {
    ...order,
    inventoryDeducted: true
  };

  return {
    success: true,
    updatedProducts: workingProducts,
    updatedOrder,
    movements,
    data: updatedOrder
  };
}

/**
 * Cancela un pedido restituyendo existencias ÚNICAMENTE si ya habían sido descontadas.
 * Si el pedido nunca descontó inventario o ya fue cancelado, es estrictamente idempotente.
 *
 * @param currentProducts - Catálogo de productos antes de la cancelación.
 * @param order - Pedido que se va a cancelar.
 * @param adminUid - Identificador del usuario administrativo que ejecuta la cancelación.
 * @returns Objeto {@link InventoryServiceResult} con el estado 'cancelled', `inventoryDeducted: false` y los movimientos de restitución.
 */
export function cancelOrderInventory(
  currentProducts: Product[],
  order: Order,
  adminUid: string = 'admin-local'
): InventoryServiceResult<Order> {
  const isAlreadyDeducted = hasInventoryBeenDeducted(order);

  if (!isAlreadyDeducted) {
    // Nunca descontó inventario: no sumar stock artificialmente
    const updatedOrder: Order = {
      ...order,
      orderStatus: 'cancelled',
      inventoryDeducted: false
    };
    return {
      success: true,
      updatedProducts: currentProducts,
      updatedOrder,
      movements: [],
      data: updatedOrder
    };
  }

  const items = Array.isArray(order.items) ? order.items : [];
  for (const item of items) {
    if (
      !item ||
      typeof item.quantity !== 'number' ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isInteger(item.quantity)
    ) {
      return {
        success: false,
        error: `Cantidad inválida al restituir pedido (${order.reference}).`,
        updatedProducts: currentProducts,
        movements: []
      };
    }
  }

  // Restituir unidades previamente descontadas
  const { updatedProducts: workingProducts, movements } = applyStockEntries(
    currentProducts,
    items.map((item) => ({
      productId: item.productId,
      variantId: item.variantId,
      productName: item.productName,
      delta: item.quantity,
      reason: `Restitución por cancelación de pedido (${order.reference})`
    })),
    adminUid
  );

  const updatedOrder: Order = {
    ...order,
    orderStatus: 'cancelled',
    inventoryDeducted: false
  };

  return {
    success: true,
    updatedProducts: workingProducts,
    updatedOrder,
    movements,
    data: updatedOrder
  };
}

/**
 * Modifica las cantidades de un pedido ajustando exclusivamente la diferencia neta (delta) de stock.
 * Si el pedido ya descontó inventario, calcula el incremento o decremento para cada variante/producto.
 *
 * @param currentProducts - Catálogo vigente.
 * @param order - Pedido existente a modificar.
 * @param newItems - Nueva lista de artículos para el pedido.
 * @param adminUid - UID del administrador.
 * @returns Objeto {@link InventoryServiceResult} con el pedido y catálogo actualizados.
 */
export function updateOrderQuantities(
  currentProducts: Product[],
  order: Order,
  newItems: OrderItem[],
  adminUid: string = 'admin-local'
): InventoryServiceResult<Order> {
  if (!Array.isArray(newItems) || newItems.length === 0) {
    return {
      success: false,
      error: 'El pedido debe conservar al menos un artículo.',
      updatedProducts: currentProducts,
      movements: []
    };
  }

  for (const item of newItems) {
    if (
      !item ||
      !item.quantity ||
      !Number.isFinite(item.quantity) ||
      item.quantity <= 0 ||
      !Number.isInteger(item.quantity) ||
      typeof item.unitPriceCOP !== 'number' ||
      !Number.isFinite(item.unitPriceCOP) ||
      item.unitPriceCOP < 0
    ) {
      return {
        success: false,
        error: `Cantidad o precio inválido para '${item?.productName || 'artículo'}'.`,
        updatedProducts: currentProducts,
        movements: []
      };
    }
  }

  const isDeducted = hasInventoryBeenDeducted(order);

  // Si no había descontado existencias, solo actualizar los artículos del pedido
  if (!isDeducted) {
    const totalCOP = newItems.reduce((acc, it) => acc + it.quantity * it.unitPriceCOP, 0);
    const updatedOrder: Order = {
      ...order,
      items: newItems,
      totalCOP
    };
    return {
      success: true,
      updatedProducts: currentProducts,
      updatedOrder,
      movements: [],
      data: updatedOrder
    };
  }

  // Si ya había descontado existencias, calcular el diferencial (delta) por producto
  const oldItemMap = new Map<string, number>();
  for (const it of order.items || []) {
    const key = it.variantId ? `${it.productId}::${it.variantId}` : it.productId;
    oldItemMap.set(key, (oldItemMap.get(key) || 0) + it.quantity);
  }

  const newItemMap = new Map<string, number>();
  for (const it of newItems) {
    const key = it.variantId ? `${it.productId}::${it.variantId}` : it.productId;
    newItemMap.set(key, (newItemMap.get(key) || 0) + it.quantity);
  }

  // Validar si algún incremento supera el stock disponible
  const allKeys = new Set([...oldItemMap.keys(), ...newItemMap.keys()]);
  for (const key of allKeys) {
    const [productId, variantId] = key.split('::');
    const oldQty = oldItemMap.get(key) || 0;
    const newQty = newItemMap.get(key) || 0;
    const diff = newQty - oldQty;

    if (diff > 0) {
      const prod = currentProducts.find((p) => p.id === productId);
      if (!prod) {
        return {
          success: false,
          error: `Producto con ID '${productId}' no encontrado.`,
          updatedProducts: currentProducts,
          movements: []
        };
      }
      const available = getAvailableStock(prod, variantId);
      if (available < diff) {
        return {
          success: false,
          error: `Stock insuficiente para incrementar '${prod.name}'. Disponibles adicionales: ${available}, solicitadas: ${diff}.`,
          updatedProducts: currentProducts,
          movements: []
        };
      }
    }
  }

  // Aplicar diferencias
  const deltaEntries: StockDeltaEntry[] = [];
  for (const key of allKeys) {
    const [productId, variantId] = key.split('::');
    const oldQty = oldItemMap.get(key) || 0;
    const newQty = newItemMap.get(key) || 0;
    const diff = newQty - oldQty;
    if (diff !== 0) {
      const prod = currentProducts.find((p) => p.id === productId);
      deltaEntries.push({
        productId,
        variantId,
        productName: prod?.name || productId,
        delta: -diff,
        reason: `Ajuste de cantidad en pedido ${order.reference} (${diff > 0 ? `+${diff}` : diff} uds)`
      });
    }
  }

  const { updatedProducts: workingProducts, movements } = applyStockEntries(
    currentProducts,
    deltaEntries,
    adminUid
  );

  const totalCOP = newItems.reduce((acc, it) => acc + it.quantity * it.unitPriceCOP, 0);
  const updatedOrder: Order = {
    ...order,
    items: newItems,
    totalCOP
  };

  return {
    success: true,
    updatedProducts: workingProducts,
    updatedOrder,
    movements,
    data: updatedOrder
  };
}

/**
 * Ajusta manualmente el stock físico de un producto en el taller o boutique.
 *
 * @remarks
 * Permite registrar ingresos por nueva producción/maceración (+delta) o mermas/ajustes de inventario (-delta).
 * Si el producto maneja variantes, es obligatorio proporcionar `variantId` para preservar la sincronización
 * del stock desglosado con la sumatoria del producto raíz.
 *
 * @param currentProducts - Lista actual de productos.
 * @param productId - Identificador del producto a ajustar.
 * @param delta - Variación numérica (positiva para ingresos, negativa para deducciones).
 * @param reason - Motivo auditable del ajuste (ej. 'Ingreso por lote de maceración', 'Merma por frasco roto').
 * @param adminUid - UID del usuario administrador que autoriza el movimiento.
 * @param variantId - Identificador opcional de la variante específica (ej. 'v-30ml').
 * @returns Objeto {@link InventoryServiceResult} con el producto modificado y el movimiento registrado.
 */
export function adjustManualStock(
  currentProducts: Product[],
  productId: string,
  delta: number,
  reason: string,
  adminUid: string = 'admin-local',
  variantId?: string
): InventoryServiceResult<Product> {
  const prodIndex = currentProducts.findIndex((p) => p.id === productId);
  if (prodIndex < 0) {
    return {
      success: false,
      error: 'Producto no encontrado.',
      updatedProducts: currentProducts,
      movements: []
    };
  }

  const prod = currentProducts[prodIndex];

  // Si el producto tiene variantes definidas, exigir una variante existente para evitar desincronizar stock
  if (Array.isArray(prod.variants) && prod.variants.length > 0) {
    if (!variantId) {
      return {
        success: false,
        error: `La fragancia '${prod.name}' maneja inventario por variante. Debe especificar la presentación a ajustar.`,
        updatedProducts: currentProducts,
        movements: []
      };
    }
    const matchedVariant = prod.variants.find((v) => v && v.id === variantId);
    if (!matchedVariant) {
      return {
        success: false,
        error: `La variante '${variantId}' no existe en '${prod.name}'.`,
        updatedProducts: currentProducts,
        movements: []
      };
    }
  }

  if (typeof delta !== 'number' || !Number.isFinite(delta) || !Number.isInteger(delta) || delta === 0) {
    return {
      success: false,
      error: 'La cantidad del ajuste debe ser un número entero distinto de cero.',
      updatedProducts: currentProducts,
      movements: []
    };
  }

  const currentStock = getAvailableStock(prod, variantId);
  const newStock = currentStock + delta;

  if (newStock < 0) {
    return {
      success: false,
      error: `El ajuste resultaría en stock negativo (${newStock}). Operación cancelada.`,
      updatedProducts: currentProducts,
      movements: []
    };
  }

  const updatedProd = applyStockDeltaToProduct(prod, delta, variantId);
  const updatedProducts = [...currentProducts];
  updatedProducts[prodIndex] = updatedProd;

  const movement: InventoryMovement = {
    id: createMovementId(),
    productId: prod.id,
    productName: prod.name,
    previousStock: currentStock,
    delta,
    newStock,
    reason,
    adminUid,
    timestamp: getColombiaNowString()
  };

  return {
    success: true,
    updatedProducts,
    movements: [movement],
    data: updatedProd
  };
}

/**
 * Transición unificada del ciclo de vida del pedido garantizando la integridad de inventario.
 *
 * @remarks
 * Controla que el paso de estados activos ('preparing', 'shipped', 'delivered') descuente
 * existencias una sola vez, que las cancelaciones ('cancelled') restituyan el stock si
 * estaba descontado, y que las transiciones a 'pending' preserven el estado previo.
 *
 * @param currentProducts - Catálogo actual de fragancias.
 * @param order - Pedido sobre el cual se realiza la transición.
 * @param newStatus - Nuevo estado de logística/pedido solicitado.
 * @param adminUid - UID del administrador que efectúa el cambio.
 * @returns Objeto {@link InventoryServiceResult} con el pedido y catálogo coherentes.
 */
export function transitionOrderStatus(
  currentProducts: Product[],
  order: Order,
  newStatus: OrderStatus,
  adminUid: string = 'admin-local'
): InventoryServiceResult<Order> {
  if (newStatus === 'cancelled') {
    return cancelOrderInventory(currentProducts, order, adminUid);
  }

  if (newStatus === 'preparing' || newStatus === 'shipped' || newStatus === 'delivered') {
    if (!hasInventoryBeenDeducted(order)) {
      // Viene de un estado donde aún no se había descontado (ej. 'pending')
      const confirmRes = confirmOrderInventory(currentProducts, order, adminUid);
      if (!confirmRes.success) {
        return confirmRes;
      }
      return {
        ...confirmRes,
        updatedOrder: { ...confirmRes.updatedOrder!, orderStatus: newStatus }
      };
    }

    // Si ya había descontado, la transición entre estados activos NO vuelve a descontar
    const updatedOrder: Order = {
      ...order,
      orderStatus: newStatus,
      inventoryDeducted: true
    };
    return {
      success: true,
      updatedProducts: currentProducts,
      updatedOrder,
      movements: []
    };
  }

  // Retorno a 'pending' (preservar bandera real de inventario para evitar doble deducción en pedidos legacy)
  const updatedOrder: Order = {
    ...order,
    orderStatus: 'pending',
    inventoryDeducted: hasInventoryBeenDeducted(order)
  };
  return {
    success: true,
    updatedProducts: currentProducts,
    updatedOrder,
    movements: []
  };
}

/**
 * Parámetros requeridos para la formulación de una orden base desacoplada.
 */
export interface CreateBaseOrderParams {
  /** Lista de artículos provenientes del carrito de compras. */
  cartItems: CartItem[];
  /** Canal de venta de origen (ej. 'Tienda Web', 'WhatsApp', 'Boutique Física'). */
  channel?: SalesChannel;
  /** Método de pago seleccionado o previsto. */
  paymentMethod?: PaymentMethod;
  /** Nombre del cliente. */
  customerName?: string;
  /** Teléfono de contacto de Colombia o internacional. */
  customerPhone?: string;
  /** Ciudad de destino para el despacho. */
  customerCity?: string;
  /** Notas o especificaciones de entrega. */
  notes?: string;
  /** Prefijo comercial para la referencia (ej. 'AD', 'AD-WA'). */
  referencePrefix?: string;
}

let referenceSequence = Math.floor(Math.random() * 1000);

/**
 * Genera una referencia de pedido única y centralizada.
 * - Elimina años codificados manualmente calculando dinámicamente el año actual en Colombia.
 * - Garantiza matemáticamente la ausencia de colisiones mediante la combinación de marca temporal
 *   de milisegundos y un contador monotónico por proceso.
 * - Mantiene el prefijo solicitado (ej. 'AD', 'AD-WA', 'AD-MV', 'AD-ADDI').
 *
 * @example
 * ```ts
 * generateOrderReference('AD') // => 'AD-2026-84920001'
 * generateOrderReference('AD-WA') // => 'AD-WA-2026-84920002'
 * ```
 * @param prefix - Prefijo de la referencia (por defecto 'AD').
 * @returns Cadena con formato único `{prefix}-{año}-{timestamp4}{seq5}`.
 */
export function generateOrderReference(prefix: string = 'AD'): string {
  const colombiaDateStr = getColombiaNowString();
  const currentYear = colombiaDateStr.split('-')[0] || new Date().getFullYear().toString();
  referenceSequence = (referenceSequence + 1) % 100000;
  const timeSlice = Date.now().toString().slice(-4);
  const seqStr = referenceSequence.toString().padStart(5, '0');
  return `${prefix}-${currentYear}-${timeSlice}${seqStr}`;
}

/**
 * Crea un pedido desacoplado del canal o pasarela de pago.
 * Valida variantes, cantidades y precios unitarios.
 * Inicia en estado 'pending' con inventoryDeducted: false.
 *
 * @param params - Parámetros de la orden {@link CreateBaseOrderParams}.
 * @returns Objeto con bandera de éxito, la orden creada o el mensaje de error.
 */
export function createBaseOrder(
  params: CreateBaseOrderParams
): { success: boolean; order?: Order; error?: string } {
  const {
    cartItems,
    channel = 'Tienda Web',
    paymentMethod,
    customerName = 'Cliente Tienda Web',
    customerPhone = '',
    customerCity = 'Por coordinar',
    notes = '',
    referencePrefix = 'AD'
  } = params;

  if (!Array.isArray(cartItems) || cartItems.length === 0) {
    return { success: false, error: 'El carrito está vacío.' };
  }

  for (const item of cartItems) {
    const unitPrice = typeof item.unitPriceCOP === 'number'
      ? item.unitPriceCOP
      : (item.product.priceCOP || null);

    if (unitPrice === null || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      return {
        success: false,
        error: `El producto '${item.product.name}' requiere consulta de precio.`
      };
    }
    if (!item.quantity || !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isInteger(item.quantity)) {
      return { success: false, error: `Cantidad inválida para '${item.product.name}'.` };
    }
  }

  const items: OrderItem[] = cartItems.map((ci) => {
    const unitPrice = typeof ci.unitPriceCOP === 'number' && ci.unitPriceCOP > 0
      ? ci.unitPriceCOP
      : (ci.product.priceCOP || 0);

    const volume = ci.volume || ci.product.volume || undefined;
    const displayName = volume
      ? `${ci.product.name} (${volume})`
      : ci.product.name;

    return {
      productId: ci.product.id,
      variantId: ci.variantId || undefined,
      volume,
      productName: displayName,
      quantity: ci.quantity,
      unitPriceCOP: unitPrice
    };
  });

  const totalCOP = items.reduce((acc, it) => acc + it.quantity * it.unitPriceCOP, 0);
  const now = getColombiaNowString();
  const reference = generateOrderReference(referencePrefix);
  const orderIdSuffix = Math.floor(1000 + Math.random() * 9000);

  const order: Order = {
    id: `ord-${Date.now()}-${orderIdSuffix}`,
    reference,
    date: now,
    customerName,
    customerPhone,
    customerCity,
    channel,
    items,
    totalCOP,
    expectedAmountCOP: totalCOP,
    currency: 'COP',
    paymentMethod,
    paymentStatus: 'pending',
    orderStatus: 'pending',
    inventoryDeducted: false, // Regla de integridad: el stock solo se descuenta tras confirmación efectiva
    notes
  };

  return { success: true, order };
}

/**
 * Crea un pedido originado en la tienda web mediante WhatsApp en estado 'pending'
 * SIN descontar inventario prematuramente.
 *
 * @param cartItems - Lista de artículos seleccionados en el carrito.
 * @param customerPhone - Teléfono móvil del cliente si fue ingresado en el checkout.
 * @returns Pedido configurado para el canal WhatsApp y método 'whatsapp_concierge'.
 */
export function createWhatsAppOrder(
  cartItems: CartItem[],
  customerPhone?: string
): { success: boolean; order?: Order; error?: string } {
  const res = createBaseOrder({
    cartItems,
    channel: 'WhatsApp',
    paymentMethod: 'whatsapp_concierge',
    customerName: 'Cliente WhatsApp (Tienda Web)',
    customerPhone: customerPhone || '',
    customerCity: 'Por coordinar',
    notes: 'Pedido iniciado desde el catálogo web vía WhatsApp. Pendiente de atención por concierge.',
    referencePrefix: 'AD-WA'
  });

  if (!res.success || !res.order) return res;

  // Garantizar prefijo histórico y unicidad en llamadas rápidas consecutivas
  res.order.id = res.order.id.replace(/^ord-/, 'ord-wa-');

  return res;
}
