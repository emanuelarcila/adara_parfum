import { strict as assert } from 'assert';
import { INITIAL_PRODUCTS } from '../../data/mockData';
import {
  ASSET_CACHE_NAME,
  collectStorefrontAssetUrls,
  getCachedImageCount,
  isAssetWarmed,
  resetAssetCacheForTest,
  scheduleStorefrontCacheWarmup,
  warmStorefrontCache
} from '../assetCacheService';

console.log('--- INICIO DE PRUEBAS: CACHÉ PROACTIVA DE ACTIVOS (ADARA PARFUM) ---');

async function runTests() {
  resetAssetCacheForTest();

  // 1. Nombre de caché persistente definido
  assert.equal(ASSET_CACHE_NAME, 'adara-parfum-media-v2');

  // 2. Recopilación y deduplicación de URLs de catálogo sin duplicados
  const urls = collectStorefrontAssetUrls(INITIAL_PRODUCTS);
  assert.ok(urls.length >= 6, 'Debe recopilar al menos las 6 imágenes oficiales del catálogo');
  assert.equal(new Set(urls).size, urls.length, 'No debe contener URLs duplicadas');
  assert.ok(urls.includes('/images/hero_adara.jpg'), 'Debe incluir imagen de respaldo /images/hero_adara.jpg');
  console.log(`✅ Recopilación deduplicada de ${urls.length} activos verificada.`);

  // 3. Exclusión de productos pausados en el calentamiento
  const customActive = {
    ...INITIAL_PRODUCTS[0],
    id: 'custom-active',
    status: 'active' as const,
    image: '/images/custom_active.jpg'
  };
  const customPaused = {
    ...INITIAL_PRODUCTS[0],
    id: 'custom-paused',
    status: 'paused' as const,
    image: '/images/custom_paused.jpg'
  };

  const filteredUrls = collectStorefrontAssetUrls([customActive, customPaused]);
  assert.ok(filteredUrls.includes('/images/custom_active.jpg'), 'Incluye imagen de producto activo');
  assert.ok(!filteredUrls.includes('/images/custom_paused.jpg'), 'Excluye imagen de producto pausado');
  console.log('✅ Filtrado de productos pausados en la cola de caché verificado.');

  // 4. Resiliencia en entorno sin DOM / Node.js (SSR safe)
  const warmedCount = await warmStorefrontCache(INITIAL_PRODUCTS);
  assert.equal(warmedCount, 0, 'En Node sin window/Image retorna 0 sin arrojar errores');
  assert.equal(getCachedImageCount(), 0);
  assert.equal(isAssetWarmed('/images/oud_royal.jpg'), false);

  const cancel = scheduleStorefrontCacheWarmup(INITIAL_PRODUCTS);
  assert.equal(typeof cancel, 'function', 'scheduleStorefrontCacheWarmup devuelve función de cancelación');
  cancel();
  console.log('✅ Seguridad en entorno sin ventana (Node/SSR) y cancelación verificada.');

  console.log('\n============================================================');
  console.log('🎉 TODAS LAS PRUEBAS DEL SERVICIO DE CACHÉ PASARON.');
  console.log('============================================================\n');
}

void runTests();
