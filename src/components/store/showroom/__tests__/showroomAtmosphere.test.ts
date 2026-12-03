import { strict as assert } from 'assert';
import {
  classifyDeviceProfile,
  detectDeviceCapabilities,
  resolveEffectiveProfile
} from '../../../../engine/adaptive';
import {
  buildShowroomLightingVariables,
  resolveFragranceAtmosphere,
  resolveShowroomVisualProfile,
  SHOWROOM_SPECIALTY_VAULTS,
  splitEditorialAccentTitle
} from '../showroomAtmosphere';
import {
  buildStandardVariantsForProduct,
  buildUrlWithSpecialty,
  FRAGRANCE_SPECIALTIES,
  getProductCommercialSummary,
  getProductTotalStock,
  getVisibleProductVariants,
  hydrateCatalogWithStandardVariants,
  parseFragranceSpecialty,
  parseSpecialtyFromSearch,
  reconcileProductAvailabilityStatus,
  resolveDefaultSelectableVariant,
  resolveProductSpecialty,
  STANDARD_FRAGRANCE_SIZES,
  syncProductSummaryFromVariants
} from '../../../../services/productCatalogService';
import { adjustManualStock } from '../../../../services/orderInventoryService';
import {
  createCatalogDatabaseGateway,
  mapFirestoreDocToProduct,
  mapProductToFirestoreDoc
} from '../../../../services/databaseRepositoryService';
import { INITIAL_ORDERS, INITIAL_PRODUCTS } from '../../../../data/mockData';
import {
  buildRecentSaleFeed,
  computeNextSaleTickerDelayMs,
  formatPrivacySafeBuyer,
  formatShortCity,
  SALE_TICKER_FIRST_DELAY_MS,
  SALE_TICKER_INTERVAL_MS
} from '../../../../services/saleTickerService';

console.log('--- INICIO DE PRUEBAS: SHOWROOM ARQUITECTÓNICO (BLOQUE A) ---');

// =========================================================================
// 1. Resolución determinista de atmósfera por fragancia y familia
// =========================================================================
console.log('\n[Caso 1: Tokens de iluminación ambiental para catálogo oficial y familias dinámicas]');

const oud = resolveFragranceAtmosphere({ id: 'adara-oud-royal', family: 'Oriental & Ámbar', name: 'Oud Royal' });
const rose = resolveFragranceAtmosphere({ id: 'adara-rose-noire', family: 'Floral Oscuro', name: 'Rose Noire' });
const ambre = resolveFragranceAtmosphere({ id: 'adara-ambre-imperial', family: 'Oriental & Ámbar', name: 'Ambre Impérial' });
const cuir = resolveFragranceAtmosphere({ id: 'adara-cuir-sauvage', family: 'Cuero & Humo', name: 'Cuir Sauvage' });
const santal = resolveFragranceAtmosphere({ id: 'adara-santal-blanc', family: 'Amaderada', name: 'Santal Blanc' });

assert.equal(oud.toneId, 'obsidian-gold');
assert.equal(rose.toneId, 'crimson-velvet');
assert.equal(ambre.toneId, 'amber-champagne');
assert.equal(cuir.toneId, 'smoked-copper');
assert.equal(santal.toneId, 'mineral-cedar');

const customFloral = resolveFragranceAtmosphere({ id: 'custom-1', family: 'Floral Acuática', name: 'Bruma' });
assert.equal(customFloral.toneId, 'crimson-velvet', 'Mapea familias florales dinámicas correctamente');

const unknownFallback = resolveFragranceAtmosphere({ id: 'custom-2', family: null as unknown as string, name: '' });
assert.equal(unknownFallback.toneId, 'obsidian-gold', 'Resiste campos nulos usando respaldo oficial oro obsidiana');
assert.equal(resolveFragranceAtmosphere(null).toneId, 'obsidian-gold', 'Resiste producto null sin lanzar error');

// =========================================================================
// 2. Consumo directo de perfiles y límites AAEE sin reclasificación secundaria
// =========================================================================
console.log('\n[Caso 2: Consumo directo de perfil AAEE en DESKTOP, ADVANCED, BALANCED y BASIC]');

const desktopProfile = classifyDeviceProfile(
  detectDeviceCapabilities({
    screenWidth: 1440,
    screenHeight: 900,
    physicalScreenWidth: 1440,
    physicalScreenHeight: 900,
    pointerPrecision: 'fine',
    canHover: true,
    hasTouchInput: false,
    maxTouchPoints: 0,
    logicalCores: 8,
    estimatedMemoryGB: 8,
    prefersReducedMotion: false
  })
);
const desktopVisual = resolveShowroomVisualProfile({
  profile: desktopProfile.id,
  desktopPassthrough: desktopProfile.desktopPassthrough,
  limits: desktopProfile.limits
});
assert.equal(desktopVisual.desktopPassthrough, true);
assert.equal(desktopVisual.transitionComplexity, 'cinematic');
assert.equal(desktopVisual.useBasaltNoiseTexture, true);
assert.equal(desktopVisual.useCenitalSpotlight, true);
assert.equal(desktopVisual.useFragranceAmbientAura, true);
assert.equal(desktopVisual.usePedestalReflection, true);
assert.equal(desktopVisual.hoverZoomScale, 1.03);

const mobileAdvancedBase = classifyDeviceProfile(
  detectDeviceCapabilities({
    screenWidth: 412,
    screenHeight: 915,
    physicalScreenWidth: 412,
    physicalScreenHeight: 915,
    devicePixelRatio: 2,
    hasTouchInput: true,
    pointerPrecision: 'coarse',
    canHover: false,
    maxTouchPoints: 5,
    logicalCores: 8,
    estimatedMemoryGB: 8,
    prefersReducedMotion: false,
    saveDataEnabled: false,
    connectionType: '4g',
    webglProbe: { level: 'webgl2', rendererHint: 'Adreno 740' }
  })
);
assert.equal(mobileAdvancedBase.id, 'ADVANCED');

const advVisual = resolveShowroomVisualProfile({
  profile: mobileAdvancedBase.id,
  desktopPassthrough: mobileAdvancedBase.desktopPassthrough,
  limits: mobileAdvancedBase.limits
});
assert.equal(advVisual.sourceProfile, 'ADVANCED');
assert.equal(advVisual.useBasaltNoiseTexture, true);
assert.equal(advVisual.usePedestalReflection, true);
assert.equal(advVisual.useScrollReveal, true);
assert.equal(advVisual.hoverZoomScale, 1.025);

// Degradación Nivel 1 del AAEE -> BALANCED
const deg1 = resolveEffectiveProfile(mobileAdvancedBase, 1);
const balancedVisual = resolveShowroomVisualProfile({
  profile: deg1.activeProfile,
  desktopPassthrough: false,
  limits: deg1.limits
});
assert.equal(balancedVisual.sourceProfile, 'BALANCED');
assert.equal(balancedVisual.transitionComplexity, 'moderate');
assert.equal(balancedVisual.useBasaltNoiseTexture, false);
assert.equal(balancedVisual.useCenitalSpotlight, true);
assert.equal(balancedVisual.useFragranceAmbientAura, false);
assert.equal(balancedVisual.usePedestalReflection, false);
assert.equal(balancedVisual.useBackdropBlur, false);
assert.equal(balancedVisual.hoverZoomScale, 1.015);
assert.equal(balancedVisual.nicheModifierClassName, 'adara-showroom-niche-balanced');

// Degradación Nivel 2 del AAEE -> BASIC
const deg2 = resolveEffectiveProfile(mobileAdvancedBase, 2);
const basicVisual = resolveShowroomVisualProfile({
  profile: deg2.activeProfile,
  desktopPassthrough: false,
  limits: deg2.limits
});
assert.equal(basicVisual.sourceProfile, 'BASIC');
assert.equal(basicVisual.transitionComplexity, 'minimal');
assert.equal(basicVisual.useBasaltNoiseTexture, false);
assert.equal(basicVisual.useCenitalSpotlight, false);
assert.equal(basicVisual.useFragranceAmbientAura, false);
assert.equal(basicVisual.usePedestalReflection, false);
assert.equal(basicVisual.hoverZoomScale, 1);
assert.equal(basicVisual.nicheTransition, 'none');
assert.equal(basicVisual.stageClassName, 'adara-showroom-stage adara-showroom-stage-basic');

// Variables CSS generadas por nicho
const varsBasic = buildShowroomLightingVariables(rose, basicVisual);
assert.equal(varsBasic['--niche-spotlight-alpha'], '0');
assert.equal(varsBasic['--niche-hover-scale'], '1');

const varsAdv = buildShowroomLightingVariables(rose, advVisual);
assert.equal(varsAdv['--niche-ambient-rgb'], '164, 96, 114');
assert.equal(varsAdv['--niche-spotlight-alpha'], '0.22');

const splitMulti = splitEditorialAccentTitle('Rose Noire');
assert.equal(splitMulti.leading, 'Rose');
assert.equal(splitMulti.accent, 'Noire');
assert.deepEqual(splitEditorialAccentTitle('ADARA'), { leading: 'ADARA', accent: '' });

// =========================================================================
// 3. Bóvedas curatoriales (Diseñador, Árabes, Nicho) y taxonomía del catálogo
// =========================================================================
console.log('\n[Caso 3: Bóvedas curatoriales únicas y resolución de especialidad]');

assert.equal(SHOWROOM_SPECIALTY_VAULTS.length, 3, 'El showroom principal exhibe exactamente 3 bóvedas');
assert.deepEqual(
  SHOWROOM_SPECIALTY_VAULTS.map((v) => v.id),
  ['Diseñador', 'Árabes', 'Nicho']
);
assert.deepEqual(FRAGRANCE_SPECIALTIES, ['Diseñador', 'Árabes', 'Nicho']);

// Los 6 perfumes oficiales se distribuyen de forma equilibrada entre las 3 casas
assert.equal(resolveProductSpecialty(INITIAL_PRODUCTS.find((p) => p.id === 'adara-oud-royal')), 'Árabes');
assert.equal(resolveProductSpecialty(INITIAL_PRODUCTS.find((p) => p.id === 'adara-ambre-imperial')), 'Árabes');
assert.equal(resolveProductSpecialty(INITIAL_PRODUCTS.find((p) => p.id === 'adara-rose-noire')), 'Nicho');
assert.equal(resolveProductSpecialty(INITIAL_PRODUCTS.find((p) => p.id === 'adara-cuir-sauvage')), 'Nicho');
assert.equal(resolveProductSpecialty(INITIAL_PRODUCTS.find((p) => p.id === 'adara-santal-blanc')), 'Diseñador');
assert.equal(resolveProductSpecialty(INITIAL_PRODUCTS.find((p) => p.id === 'adara-vetiver-nocturne')), 'Diseñador');

// Inferencia determinista para productos sin campo category explícito
assert.equal(
  resolveProductSpecialty({ name: '9 PM Pour Femme', brand: 'Afnan', family: 'Oriental Floral', category: null }),
  'Árabes'
);
assert.equal(
  resolveProductSpecialty({ name: 'Aventus', brand: 'Creed', family: 'Chipre Frutal', category: null }),
  'Nicho'
);
assert.equal(
  resolveProductSpecialty({ name: 'Sauvage', brand: 'Christian Dior', family: 'Aromática Fougère', category: null }),
  'Diseñador'
);
assert.equal(parseFragranceSpecialty('árabes'), 'Árabes');
assert.equal(parseFragranceSpecialty('Nicho'), 'Nicho');
assert.equal(parseFragranceSpecialty('disenador'), 'Diseñador');
assert.equal(parseFragranceSpecialty('invalida'), null);

assert.equal(parseSpecialtyFromSearch('?linea=arabes'), 'Árabes');
assert.equal(parseSpecialtyFromSearch('?linea=nicho&orden=asc'), 'Nicho');
assert.equal(parseSpecialtyFromSearch('?linea=disenador'), 'Diseñador');
assert.equal(parseSpecialtyFromSearch(''), null);
assert.equal(parseSpecialtyFromSearch('?linea=desconocida'), null);

assert.equal(buildUrlWithSpecialty('https://adara.test/#coleccion', 'Árabes'), '/?linea=arabes');
assert.equal(buildUrlWithSpecialty('https://adara.test/adara_parfum/?foo=1', 'Nicho'), '/adara_parfum/?foo=1&linea=nicho');
assert.equal(buildUrlWithSpecialty('https://adara.test/adara_parfum/?foo=1&linea=nicho', null), '/adara_parfum/?foo=1');

// =========================================================================
// 4. Presentaciones estándar (30 ml, 60 ml, 100 ml) y sincronización Admin
// =========================================================================
console.log('\n[Caso 4: Tamaños seleccionables 30ml/60ml/100ml y sincronización administrativa]');

assert.deepEqual(STANDARD_FRAGRANCE_SIZES, ['30 ml', '60 ml', '100 ml']);

// INITIAL_PRODUCTS mantiene compatibilidad plana para auditoría de legado
const rawOud = INITIAL_PRODUCTS.find((p) => p.id === 'adara-oud-royal')!;
assert.equal(rawOud.variants, undefined);

const hydratedCatalog = hydrateCatalogWithStandardVariants(INITIAL_PRODUCTS);
const hydratedOud = hydratedCatalog.find((p) => p.id === 'adara-oud-royal')!;
assert.equal(hydratedOud.variants?.length, 3);
assert.deepEqual(
  hydratedOud.variants?.map((v) => v.volume),
  ['30 ml', '60 ml', '100 ml']
);
assert.equal(getProductTotalStock(hydratedOud), rawOud.stock, 'La hidratación conserva exactamente el stock total original');
assert.equal(hydratedOud.variants?.find((v) => v.volume === '100 ml')?.priceCOP, rawOud.priceCOP);

// Admin pausando 30 ml excluye esa presentación de vitrina sin perder stock consolidado ni inventario
const adminEditedVariants = buildStandardVariantsForProduct({
  id: 'adara-admin-test',
  priceCOP: 500000,
  stock: 9,
  threshold: 3
}).map((v) => (v.volume === '30 ml' ? { ...v, status: 'paused' as const } : v));

const syncedAdmin = syncProductSummaryFromVariants(adminEditedVariants, 'adara-admin-test');
const adminProduct = {
  ...rawOud,
  id: 'adara-admin-test',
  volume: syncedAdmin.volume,
  priceCOP: syncedAdmin.priceCOP,
  stock: syncedAdmin.stock,
  variants: syncedAdmin.variants
};

assert.equal(getProductTotalStock(adminProduct), 9);
assert.deepEqual(
  getVisibleProductVariants(adminProduct).map((v) => v.volume),
  ['60 ml', '100 ml']
);
assert.equal(resolveDefaultSelectableVariant(adminProduct)?.volume, '60 ml');
assert.equal(
  resolveDefaultSelectableVariant(adminProduct, adminProduct.variants?.[2].id)?.volume,
  '100 ml'
);
assert.equal(getProductCommercialSummary(adminProduct).minPriceCOP, syncedAdmin.priceCOP);

// Hidratar nuevamente no sobreescribe variantes ya configuradas desde el panel admin
const rehydrated = hydrateCatalogWithStandardVariants([adminProduct]);
assert.equal(rehydrated[0].variants?.length, 3);
assert.equal(rehydrated[0].variants?.[0].status, 'paused');

// =========================================================================
// 5. Ventana superior derecha de compras recientes (cada 4 minutos por usuario)
// =========================================================================
console.log('\n[Caso 5: Cadencia de 4 minutos por usuario y privacidad en compras recientes]');

assert.equal(SALE_TICKER_INTERVAL_MS, 240_000, 'El intervalo oficial es exactamente 4 minutos (240000 ms)');
assert.equal(formatPrivacySafeBuyer('Valentina Restrepo'), 'Valentina R.');
assert.equal(formatPrivacySafeBuyer('Santiago'), 'Santiago');
assert.equal(formatShortCity('Medellín, El Poblado'), 'Medellín');

const tickerNow = 1_700_000_000_000;
assert.equal(
  computeNextSaleTickerDelayMs(null, tickerNow),
  SALE_TICKER_FIRST_DELAY_MS,
  'Primera visita programa apertura inicial tras settle'
);
assert.equal(
  computeNextSaleTickerDelayMs(tickerNow - 60_000, tickerNow),
  180_000,
  'Recarga tras 1 minuto espera exactamente los 3 minutos restantes'
);
assert.equal(
  computeNextSaleTickerDelayMs(tickerNow - 245_000, tickerNow),
  SALE_TICKER_FIRST_DELAY_MS,
  'Cuando ya pasaron >4 minutos programa el siguiente aviso'
);

const saleFeed = buildRecentSaleFeed(INITIAL_ORDERS, hydratedCatalog);
assert.ok(saleFeed.length >= 4, 'Construye flujo desde pedidos válidos del catálogo');
assert.equal(saleFeed[0].buyerLabel, 'Valentina R.');
assert.equal(saleFeed[0].city, 'Medellín');
assert.equal(saleFeed[0].productId, 'adara-oud-royal');
assert.equal(saleFeed[0].volume, '100 ml');

// =========================================================================
// 6. Sincronización automática de Agotado con inventario + base Firestore
// =========================================================================
console.log('\n[Caso 6: Relación inventario -> sold-out y bases de repositorio Firestore]');

const singleStockProd = reconcileProductAvailabilityStatus({
  ...rawOud,
  id: 'adara-sync-test',
  stock: 1,
  variants: [
    { id: 'v-30', volume: '30 ml', priceCOP: 200000, stock: 1, status: 'active' },
    { id: 'v-60', volume: '60 ml', priceCOP: 350000, stock: 0, status: 'sold-out' }
  ]
});
assert.equal(singleStockProd.status, 'active');

const depletedRes = adjustManualStock([singleStockProd], 'adara-sync-test', -1, 'Última unidad vendida', 'admin-1', 'v-30');
assert.equal(depletedRes.success, true);
assert.equal(depletedRes.updatedProducts[0].variants?.[0].status, 'sold-out', 'Al llegar a 0 la variante pasa automáticamente a sold-out');
assert.equal(depletedRes.updatedProducts[0].status, 'sold-out', 'Sin variantes con stock, el producto padre pasa automáticamente a sold-out');
assert.equal(depletedRes.movements.length, 1);

const restockedRes = adjustManualStock(depletedRes.updatedProducts, 'adara-sync-test', 4, 'Reposición taller', 'admin-1', 'v-30');
assert.equal(restockedRes.updatedProducts[0].variants?.[0].status, 'active');
assert.equal(restockedRes.updatedProducts[0].status, 'active');

const firestoreDoc = mapProductToFirestoreDoc(restockedRes.updatedProducts[0], 'admin-1');
assert.equal(firestoreDoc.status, 'active');
assert.equal(firestoreDoc.stock, 4);
const roundTripProduct = mapFirestoreDocToProduct(firestoreDoc);
assert.equal(roundTripProduct.id, 'adara-sync-test');
assert.equal(roundTripProduct.variants?.length, 2);

const gateway = createCatalogDatabaseGateway();
assert.ok(gateway.mode === 'local-storage' || gateway.mode === 'firestore');
assert.equal(typeof gateway.products.getPublishedProducts, 'function');
assert.equal(typeof gateway.inventory.adjustStock, 'function');
assert.equal(typeof gateway.orders.createOrder, 'function');

console.log('✅ TODAS LAS PRUEBAS DEL SHOWROOM, PÓLVORA, VENTA 4 MIN Y BASES INVENTARIO/DB PASARON CON ÉXITO.');
