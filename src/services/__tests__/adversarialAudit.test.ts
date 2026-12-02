import { strict as assert } from 'assert';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { readStorageJson, writeStorageJson } from '../../lib/storage';
import { INITIAL_PRODUCTS, resolveImageUrl, formatCOP, formatProductPrice } from '../../data/mockData';
import { reconcileCartWithCatalog } from '../cartValidationService';
import { matchesProductSearch } from '../productCatalogService';
import {
  adjustManualStock,
  cancelOrderInventory,
  confirmOrderInventory,
  createBaseOrder,
  createWhatsAppOrder,
  registerManualSale,
  transitionOrderStatus
} from '../orderInventoryService';
import { calculateVerifiedOrderTotal } from '../../types/firestore';
import {
  calculateDashboardMetrics,
  parseOrderTimestamp
} from '../commercialAnalyticsService';
import {
  AdaptiveExperienceProvider,
  detectDeviceCapabilities,
  RuntimeHysteresisEvaluator
} from '../../engine/adaptive';
import { warmSingleAsset, collectStorefrontAssetUrls } from '../assetCacheService';
import { App } from '../../App';
import { StoreCollection } from '../../components/store/StoreCollection';
import { ProductDetailModal } from '../../components/store/ProductDetailModal';
import { CartDrawer, getItemMaxStock, getItemUnitPrice } from '../../components/store/CartDrawer';
import { AdminDashboard } from '../../components/admin/AdminDashboard';
import { AdminProducts } from '../../components/admin/AdminProducts';
import { AdminOrders } from '../../components/admin/AdminOrders';
import { AdminManualSale } from '../../components/admin/AdminManualSale';
import { AdminInventory } from '../../components/admin/AdminInventory';
import { AdminReports } from '../../components/admin/AdminReports';
import { CartItem, Order, Product } from '../../types';

console.log('--- INICIO DE PRUEBAS ADVERSARIALES Y STRESS AUDIT (ADARA PARFUM) ---');

// -----------------------------------------------------------------------------
// 1. Storage corrupto, QuotaExceededError, Prototype Pollution y tipos inválidos
// -----------------------------------------------------------------------------
const storageMap: Record<string, string> = {};
(globalThis as Record<string, unknown>).window = {
  localStorage: {
    getItem: (k: string) => (k in storageMap ? storageMap[k] : null),
    setItem: (k: string, v: string) => {
      if (k === 'quota_boom') throw new Error('QuotaExceededError');
      storageMap[k] = v;
    },
    removeItem: (k: string) => {
      delete storageMap[k];
    }
  }
};

storageMap['bad_json'] = '{not valid json!!!';
assert.deepEqual(readStorageJson('bad_json', ['fallback']), ['fallback'], 'JSON corrupto devuelve fallback');

storageMap['wrong_shape'] = JSON.stringify({ oops: true });
assert.deepEqual(
  readStorageJson('wrong_shape', [] as string[], (v): v is string[] => Array.isArray(v)),
  [],
  'Estructura inválida rechazada por validador'
);

storageMap['proto_bomb'] = '{"safe":"ok","__proto__":{"polluted":"yes"},"constructor":{"evil":1}}';
const parsedSafe = readStorageJson<Record<string, unknown>>('proto_bomb', {});
assert.equal(parsedSafe.safe, 'ok', 'Preserva propiedades legítimas');
assert.equal(Object.prototype.hasOwnProperty.call(parsedSafe, '__proto__'), false, 'Neutraliza clave __proto__');
assert.equal(Object.prototype.hasOwnProperty.call(parsedSafe, 'constructor'), false, 'Neutraliza clave constructor');

assert.doesNotThrow(
  () => writeStorageJson('quota_boom', { big: 'payload' }),
  'QuotaExceededError no rompe la aplicación'
);

// -----------------------------------------------------------------------------
// 2. Ataques numéricos y de lógica de inventario (NaN, Infinity, multi-línea)
// -----------------------------------------------------------------------------
const baseCatalog: Product[] = JSON.parse(JSON.stringify(INITIAL_PRODUCTS));

const nanAdjust = adjustManualStock(baseCatalog, 'adara-oud-royal', NaN, 'Fuzz NaN');
assert.equal(nanAdjust.success, false, 'Rechaza delta NaN');
assert.equal(nanAdjust.updatedProducts[0].stock, 14, 'Stock permanece intacto tras delta NaN');

const floatAdjust = adjustManualStock(baseCatalog, 'adara-oud-royal', 1.5, 'Fuzz Float');
assert.equal(floatAdjust.success, false, 'Rechaza delta decimal (1.5)');

const zeroAdjust = adjustManualStock(baseCatalog, 'adara-oud-royal', 0, 'Fuzz Zero');
assert.equal(zeroAdjust.success, false, 'Rechaza delta 0');

const infAdjust = adjustManualStock(baseCatalog, 'adara-oud-royal', Infinity, 'Fuzz Infinity');
assert.equal(infAdjust.success, false, 'Rechaza delta Infinity');

// Producto con variantes rechaza variantId inexistente en adjustManualStock
const variantCatalog: Product[] = [
  {
    ...baseCatalog[0],
    id: 'var-prod',
    stock: 5,
    variants: [{ id: 'v-30', volume: '30ml', priceCOP: 200000, stock: 5, status: 'active' }]
  }
];
const fakeVarAdjust = adjustManualStock(variantCatalog, 'var-prod', 10, 'Bypass variante', 'admin', 'v-inexistente');
assert.equal(fakeVarAdjust.success, false, 'Rechaza ajuste manual con variantId inexistente');
assert.equal(fakeVarAdjust.updatedProducts[0].stock, 5, 'Stock padre no se desincroniza');

// Sobreventa acumulativa con múltiples líneas idénticas (stock Ambre = 3)
const splitOversellOrder: Order = {
  id: 'ord-split',
  reference: 'AD-SPLIT-001',
  date: '2026-12-01 10:00',
  customerName: 'Multi-line Exploiter',
  customerPhone: '',
  customerCity: 'Bogotá',
  channel: 'Tienda Web',
  items: [
    { productId: 'adara-ambre-imperial', productName: 'Ambre Impérial', quantity: 2, unitPriceCOP: 475000 },
    { productId: 'adara-ambre-imperial', productName: 'Ambre Impérial', quantity: 2, unitPriceCOP: 475000 }
  ],
  totalCOP: 1900000,
  paymentStatus: 'paid',
  orderStatus: 'pending',
  inventoryDeducted: false
};
assert.equal(
  registerManualSale(baseCatalog, splitOversellOrder).success,
  false,
  'registerManualSale bloquea sobreventa dividida en 2 líneas (2+2 > 3)'
);
assert.equal(
  confirmOrderInventory(baseCatalog, splitOversellOrder).success,
  false,
  'confirmOrderInventory bloquea sobreventa dividida en 2 líneas (2+2 > 3)'
);
assert.equal(
  calculateVerifiedOrderTotal(
    [
      { productId: 'adara-ambre-imperial', quantity: 2, unitPriceCOP: 475000 },
      { productId: 'adara-ambre-imperial', quantity: 2, unitPriceCOP: 475000 }
    ],
    baseCatalog
  ).isValid,
  false,
  'calculateVerifiedOrderTotal bloquea sobreventa dividida en 2 líneas'
);

// Cancelación corrupta con quantity negativa y doble descuento legacy vía pending
const badCancelOrder: Order = {
  ...splitOversellOrder,
  inventoryDeducted: true,
  items: [{ productId: 'adara-oud-royal', productName: 'Oud Royal', quantity: -5, unitPriceCOP: 540000 }]
};
assert.equal(cancelOrderInventory(baseCatalog, badCancelOrder).success, false, 'Rechaza restitución con cantidad negativa');

const legacyActiveOrder: Order = {
  ...splitOversellOrder,
  inventoryDeducted: undefined,
  orderStatus: 'preparing',
  items: [{ productId: 'adara-oud-royal', productName: 'Oud Royal', quantity: 2, unitPriceCOP: 540000 }]
};
const backToPending = transitionOrderStatus(baseCatalog, legacyActiveOrder, 'pending');
assert.equal(backToPending.updatedOrder?.inventoryDeducted, true, 'Transición a pending preserva bandera real de descuento legacy');
const backToPreparing = transitionOrderStatus(baseCatalog, backToPending.updatedOrder!, 'preparing');
assert.equal(backToPreparing.movements.length, 0, 'Volver a preparing no descuenta stock por segunda vez');
assert.equal(backToPreparing.updatedProducts[0].stock, 14, 'Stock intacto sin doble deducción');

const maliciousConfirmOrder: Order = {
  ...splitOversellOrder,
  items: [{ productId: 'adara-oud-royal', productName: 'Oud Royal', quantity: -5, unitPriceCOP: 540000 }]
};
const badConfirmRes = confirmOrderInventory(baseCatalog, maliciousConfirmOrder);
assert.equal(badConfirmRes.success, false, 'confirmOrderInventory rechaza cantidad negativa');
assert.equal(badConfirmRes.updatedProducts[0].stock, 14, 'Stock no aumenta por cantidad negativa');

const nanConfirmOrder: Order = {
  ...maliciousConfirmOrder,
  items: [{ productId: 'adara-oud-royal', productName: 'Oud Royal', quantity: NaN, unitPriceCOP: 540000 }]
};
assert.equal(confirmOrderInventory(baseCatalog, nanConfirmOrder).success, false, 'Rechaza cantidad NaN al confirmar');

const floatOrderRes = createBaseOrder({
  cartItems: [{ product: baseCatalog[0], quantity: 1.75, unitPriceCOP: 540000 }]
});
assert.equal(floatOrderRes.success, false, 'createBaseOrder rechaza cantidad decimal');

const infOrderRes = createBaseOrder({
  cartItems: [{ product: baseCatalog[0], quantity: Infinity, unitPriceCOP: 540000 }]
});
assert.equal(infOrderRes.success, false, 'createBaseOrder rechaza cantidad Infinity');

const wa1 = createWhatsAppOrder([{ product: baseCatalog[0], quantity: 1, unitPriceCOP: 540000 }]);
const wa2 = createWhatsAppOrder([{ product: baseCatalog[0], quantity: 1, unitPriceCOP: 540000 }]);
assert.ok(wa1.order && wa2.order && wa1.order.id !== wa2.order.id, 'Órdenes WhatsApp consecutivas generan IDs únicos');

const manualSaleZero = registerManualSale(baseCatalog, {
  ...maliciousConfirmOrder,
  items: []
});
assert.equal(manualSaleZero.success, false, 'Venta manual vacía rechazada');

// -----------------------------------------------------------------------------
// 3. Reconciliación del carrito frente a Infinity, stock 0, duplicados y búsqueda corrupta
// -----------------------------------------------------------------------------
const stockZeroProduct: Product = { ...baseCatalog[0], id: 'zero-prod', stock: 0 };
const dupCart: CartItem[] = [
  { product: baseCatalog[2], unitPriceCOP: 475000, quantity: 2 },
  { product: baseCatalog[2], unitPriceCOP: 475000, quantity: 3 },
  { product: baseCatalog[1], unitPriceCOP: 1, quantity: Infinity },
  { product: stockZeroProduct, unitPriceCOP: 540000, quantity: 3 }
];
const rec = reconcileCartWithCatalog(dupCart, [...baseCatalog, stockZeroProduct]);
assert.equal(rec.hasChanges, true, 'Detecta duplicados, Infinity y stock 0');
assert.equal(rec.validItems.length, 2, 'Fusiona duplicados y elimina stock 0');
assert.equal(rec.validItems[0].quantity, 3, 'Líneas fusionadas se acotan al stock real (3)');
assert.equal(rec.validItems[1].quantity, 1, 'Normaliza Infinity a 1');
assert.equal(rec.validItems[1].unitPriceCOP, 490000, 'Corrige precio manipulado');
assert.equal(Number.isFinite(rec.totalCOP), true, 'Total es finito');

const corruptNotesProd = {
  ...baseCatalog[0],
  notesTop: 'not-an-array' as unknown as string[],
  accords: 123 as unknown as string[]
};
assert.doesNotThrow(
  () => matchesProductSearch(corruptNotesProd, 'oud'),
  'matchesProductSearch resiste notas/acordes corruptos no iterables'
);

assert.equal(getItemMaxStock({ product: { ...baseCatalog[0], stock: -5 }, quantity: 1 }), 0, 'getItemMaxStock acota negativos');
assert.equal(getItemUnitPrice({ product: baseCatalog[0], unitPriceCOP: Infinity, quantity: 1 }), 540000, 'getItemUnitPrice ignora Infinity');

// -----------------------------------------------------------------------------
// 4. Seguridad de URLs de imágenes y formateadores
// -----------------------------------------------------------------------------
assert.equal(resolveImageUrl('javascript:alert(1)'), '', 'Bloquea esquema javascript:');
assert.equal(resolveImageUrl('vbscript:msgbox(1)'), '', 'Bloquea esquema vbscript:');
assert.equal(resolveImageUrl('//evil.com/tracker.png'), '', 'Bloquea URLs protocol-relative //');
assert.equal(resolveImageUrl('data:text/html,<script>alert(1)</script>'), '', 'Bloquea data:text/html');
assert.equal(resolveImageUrl('data:image/svg+xml,<svg onload=alert(1)>'), '', 'Bloquea data:image/svg+xml');
assert.ok(resolveImageUrl('data:image/png;base64,AAAA').startsWith('data:image/png'), 'Permite data:image raster válido');
assert.equal(formatCOP(NaN), '$ 0', 'formatCOP maneja NaN');
assert.equal(formatCOP(Infinity), '$ 0', 'formatCOP maneja Infinity');
assert.equal(formatProductPrice(Infinity), 'Bajo consulta', 'formatProductPrice rechaza Infinity');
assert.equal(formatProductPrice(-100), 'Bajo consulta', 'formatProductPrice rechaza negativos');

// -----------------------------------------------------------------------------
// 5. Verificación estricta de pedidos y analítica con fechas/datos corruptos e Infinity
// -----------------------------------------------------------------------------
const tamperedVerify = calculateVerifiedOrderTotal(
  [{ productId: 'adara-oud-royal', quantity: 2, unitPriceCOP: 100 }],
  baseCatalog
);
assert.equal(tamperedVerify.isValid, false, 'Detecta tampering de precios en calculateVerifiedOrderTotal');
assert.equal(tamperedVerify.totalCOP, 0, 'Total 0 ante intento de tampering');

assert.ok(Number.isNaN(parseOrderTimestamp('not-a-date')), 'Fecha inválida retorna NaN sin lanzar');
const metricsCorrupt = calculateDashboardMetrics(
  [
    {
      ...maliciousConfirmOrder,
      date: '2026-12-01 10:00',
      totalCOP: Infinity,
      orderStatus: 'delivered',
      paymentStatus: 'paid',
      items: [{ productId: 'adara-oud-royal', productName: 'Oud Royal', quantity: Infinity, unitPriceCOP: -500 }]
    }
  ],
  'month',
  new Date('2026-12-01T15:00:00Z')
);
assert.equal(metricsCorrupt.confirmedSales.totalCOP, 0, 'Analítica ignora Infinity en totalCOP');
assert.equal(metricsCorrupt.units.sold, 0, 'Analítica ignora Infinity en quantity');

// -----------------------------------------------------------------------------
// 6. Adaptive Engine bajo entradas extremas (0, NaN, negativos)
// -----------------------------------------------------------------------------
const fuzzedCaps = detectDeviceCapabilities({
  screenWidth: 0,
  screenHeight: -100,
  devicePixelRatio: NaN,
  hasWindow: false,
  hasDocument: false
});
assert.equal(fuzzedCaps.screenWidth, 1280, 'Ancho 0 sanea a fallback seguro 1280');
assert.equal(fuzzedCaps.screenHeight, 800, 'Alto negativo sanea a fallback seguro 800');
assert.equal(fuzzedCaps.devicePixelRatio, 1, 'DPR NaN sanea a 1');

const evalMonitor = new RuntimeHysteresisEvaluator({}, 0, true);
evalMonitor.markActivity(NaN);
assert.equal(evalMonitor.recordFrame(NaN, 1000), null, 'Ignora frame NaN');
assert.equal(evalMonitor.recordFrame(99999, 1000), null, 'Ignora salto de frame por suspensión');

// -----------------------------------------------------------------------------
// 7. Cache de activos con URLs no cacheables
// -----------------------------------------------------------------------------
const urls = collectStorefrontAssetUrls(baseCatalog);
assert.ok(urls.length >= 6, 'Recopila imágenes oficiales');
void warmSingleAsset('data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7').then((res) => {
  assert.equal(res, false, 'En Node sin Image retorna false sin lanzar errores');
});

// -----------------------------------------------------------------------------
// 8. Fuzzing SSR de componentes React y App bajo localStorage venenoso
// -----------------------------------------------------------------------------
storageMap['adara_products_v2'] = JSON.stringify([
  null,
  'garbage',
  { id: '', name: 'Blank ID' },
  {
    ...corruptNotesProd,
    id: 'fuzz-p1',
    name: 'Oud Fuzz',
    stock: Infinity,
    priceCOP: -100,
    variants: [null, { id: 'bad-no-vol' }, { id: 'v1', volume: '30ml', stock: NaN, priceCOP: 100000 }]
  }
]);
storageMap['adara_orders_v2'] = JSON.stringify([
  null,
  { id: 'ord-bad-1', reference: 'AD-FUZZ', items: [null, { productId: 'x', quantity: NaN, unitPriceCOP: Infinity }] }
]);
storageMap['adara_cart_v2'] = JSON.stringify([
  null,
  { product: { id: 'fuzz-p1', name: 'Oud Fuzz' }, quantity: Infinity, unitPriceCOP: -50 }
]);

const appHtml = renderToString(
  React.createElement(AdaptiveExperienceProvider, null, React.createElement(App))
);
assert.ok(appHtml.includes('ADARA'), 'App sobrevive SSR con localStorage envenenado');

const toxicOrders: Order[] = [
  {
    id: 'tox-1',
    reference: 'AD-TOX-1',
    date: 'fecha-rota',
    customerName: '=CMD("calc")',
    customerPhone: '',
    customerCity: 'Bogotá',
    channel: 'Tienda Web',
    items: [{ productId: 'x', productName: 'Toxic Perfume', quantity: 1, unitPriceCOP: 100000 }],
    totalCOP: NaN,
    paymentStatus: 'paid',
    orderStatus: 'delivered'
  }
];
assert.doesNotThrow(() => {
  renderToString(
    React.createElement(
      AdaptiveExperienceProvider,
      null,
      React.createElement(
        React.Fragment,
        null,
        React.createElement(StoreCollection, {
          products: [corruptNotesProd],
          searchQuery: '',
          onSelectProduct: () => {},
          onAddToCart: () => {}
        }),
        React.createElement(ProductDetailModal, {
          product: corruptNotesProd,
          onClose: () => {},
          onAddToCart: () => {}
        }),
        React.createElement(CartDrawer, {
          isOpen: true,
          onClose: () => {},
          items: [{ product: corruptNotesProd, quantity: NaN, unitPriceCOP: Infinity }],
          onUpdateQuantity: () => {},
          onRemoveItem: () => {},
          onClearCart: () => {}
        }),
        React.createElement(AdminDashboard, {
          orders: toxicOrders,
          products: [corruptNotesProd],
          selectedPeriod: 'month',
          onNavigateTab: () => {}
        }),
        React.createElement(AdminProducts, {
          products: [corruptNotesProd],
          onSaveProduct: () => {},
          onToggleStatus: () => {},
          onDeleteProduct: () => {}
        }),
        React.createElement(AdminOrders, {
          orders: toxicOrders,
          onUpdateOrderStatus: () => null,
          onUpdatePaymentStatus: () => {}
        }),
        React.createElement(AdminManualSale, {
          products: [corruptNotesProd],
          onCompleteSale: () => true
        }),
        React.createElement(AdminInventory, {
          products: [corruptNotesProd],
          onAdjustStock: () => {}
        }),
        React.createElement(AdminReports, {
          selectedPeriod: 'month',
          orders: toxicOrders,
          products: [corruptNotesProd]
        })
      )
    )
  );
}, 'Todos los componentes Store y Admin resisten props corruptos sin lanzar excepciones');

console.log('✅ TODAS LAS PRUEBAS ADVERSARIALES Y DE ESTRÉS PASARON SIN ROTURAS.');
