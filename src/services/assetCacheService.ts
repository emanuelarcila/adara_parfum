/**
 * ADARA PARFUM — Servicio de Caché Proactiva y Pre-decodificación de Activos
 *
 * @remarks
 * Genera caché en dos niveles al abrir la tienda pública:
 * 1. **Caché Persistente (`CacheStorage` API)**: Almacena en disco los recursos estáticos
 *    de catálogo (`/images/*.jpg`) bajo `'adara-parfum-media-v1'` para eliminar descargas
 *    repetidas y micro-cortes de red al desplazarse o navegar entre fichas.
 * 2. **Caché de Mapas de Bits en GPU (`HTMLImageElement.decode()`)**: Pre-decodifica las imágenes
 *    en segundo plano (`requestIdleCallback`) y mantiene referencias vivas en memoria para que
 *    el scroll hacia `#coleccion` y la apertura del modal ocurran a 60 FPS sin tirones de decodificación.
 */

import { Product } from '../types';
import {
  OFFICIAL_PRODUCT_IMAGES,
  SHOWROOM_STONE_SHELL_IMAGE,
  SHOWROOM_VAULT_IMAGES,
  getProductImageUrl,
  resolveImageUrl
} from '../data/mockData';

export const ASSET_CACHE_NAME = 'adara-parfum-media-v2';
const LEGACY_CACHE_PREFIX = 'adara-parfum-media-';
let legacyCachesCleaned = false;

/** Referencias en memoria a imágenes ya decodificadas para evitar expulsión de textura GPU */
const decodedImageCache = new Map<string, HTMLImageElement>();

/** URLs procesadas en la sesión actual para evitar trabajo duplicado */
const warmedUrlSet = new Set<string>();

/** Promesas en curso por URL para deduplicar solicitudes concurrentes */
const inFlightPromises = new Map<string, Promise<boolean>>();

/**
 * Recopila y normaliza todas las URLs de imágenes relevantes del catálogo de la tienda.
 */
export function collectStorefrontAssetUrls(products?: Product[]): string[] {
  const urls = new Set<string>();

  // 1. Imágenes de productos activos recibidos en runtime
  if (Array.isArray(products)) {
    for (const product of products) {
      if (product && product.status !== 'paused') {
        const resolved = getProductImageUrl(product);
        if (resolved) urls.add(resolved);
      }
    }
  }

  // 2. Imágenes oficiales del catálogo, bóvedas curatoriales y portada de contingencia
  for (const rawUrl of Object.values(OFFICIAL_PRODUCT_IMAGES)) {
    const resolved = resolveImageUrl(rawUrl);
    if (resolved) urls.add(resolved);
  }

  for (const vaultUrl of Object.values(SHOWROOM_VAULT_IMAGES)) {
    const resolved = resolveImageUrl(vaultUrl);
    if (resolved) urls.add(resolved);
  }

  const stoneShellUrl = resolveImageUrl(SHOWROOM_STONE_SHELL_IMAGE);
  if (stoneShellUrl) urls.add(stoneShellUrl);

  const heroFallback = resolveImageUrl('/images/hero_adara.jpg');
  if (heroFallback) urls.add(heroFallback);

  return Array.from(urls);
}

function isCacheableSameOriginAsset(url: string): boolean {
  if (typeof window === 'undefined' || !url) return false;
  if (/^(data:|blob:)/i.test(url)) return false;
  try {
    const parsed = new URL(url, window.location.origin);
    return parsed.origin === window.location.origin;
  } catch {
    return false;
  }
}

async function cleanupLegacyMediaCaches(): Promise<void> {
  if (legacyCachesCleaned || typeof window === 'undefined' || !('caches' in window)) return;
  legacyCachesCleaned = true;
  try {
    const keys = await window.caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.startsWith(LEGACY_CACHE_PREFIX) && k !== ASSET_CACHE_NAME)
        .map((k) => window.caches.delete(k))
    );
  } catch {
    // Silencioso si CacheStorage no permite enumerar claves
  }
}

/**
 * Guarda una copia en `window.caches` (si está disponible en el navegador) cuando aún no existe.
 */
async function persistInCacheStorage(url: string): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;

  try {
    await cleanupLegacyMediaCaches();
    const cache = await window.caches.open(ASSET_CACHE_NAME);
    const existing = await cache.match(url);
    if (existing) return;

    const response = await fetch(url, { mode: 'same-origin', credentials: 'same-origin' });
    if (response.ok) {
      await cache.put(url, response.clone());
    }
  } catch {
    // Silencioso en orígenes no seguros o imágenes externas con restricciones CORS
  }
}

/**
 * Pre-carga y decodifica de forma asíncrona una imagen en memoria para evitar bloqueos al hacer scroll.
 */
function preloadAndDecodeImage(url: string): Promise<boolean> {
  if (typeof Image === 'undefined') {
    return Promise.resolve(false);
  }

  if (decodedImageCache.has(url)) {
    return Promise.resolve(true);
  }

  const existingPromise = inFlightPromises.get(url);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = new Promise<boolean>((resolve) => {
    const img = new Image();
    img.decoding = 'async';

    const finalize = async (loaded: boolean) => {
      if (loaded) {
        try {
          if (typeof img.decode === 'function') {
            await img.decode();
          }
        } catch {
          // Algunos navegadores lanzan error en decode() si el formato no es decodificable aún; ignoramos sin romper flujo
        }
        decodedImageCache.set(url, img);
        warmedUrlSet.add(url);
      }
      inFlightPromises.delete(url);
      resolve(loaded);
    };

    img.onload = () => {
      void finalize(true);
    };
    img.onerror = () => {
      void finalize(false);
    };
    img.src = url;
  });

  inFlightPromises.set(url, promise);
  return promise;
}

/**
 * Calienta una única URL en caché persistente y en caché de bitmap decodificado.
 */
export async function warmSingleAsset(url: string): Promise<boolean> {
  if (!url) return false;

  // En paralelo: persistir en CacheStorage (solo URLs locales / mismo origen) y decodificar bitmap
  const isSameOrigin = isCacheableSameOriginAsset(url);
  const storagePromise = isSameOrigin ? persistInCacheStorage(url) : Promise.resolve();
  const decodePromise = preloadAndDecodeImage(url);

  const [, decoded] = await Promise.all([storagePromise, decodePromise]);
  return decoded;
}

/**
 * Ejecuta el calentamiento completo de activos en lotes pequeños para no competir con el hilo principal ni WebGL.
 */
export async function warmStorefrontCache(products?: Product[]): Promise<number> {
  if (typeof window === 'undefined') return 0;

  const urls = collectStorefrontAssetUrls(products).filter((u) => !warmedUrlSet.has(u));
  if (urls.length === 0) return decodedImageCache.size;

  const BATCH_SIZE = 3;
  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE);
    await Promise.all(batch.map((url) => warmSingleAsset(url)));
  }

  return decodedImageCache.size;
}

/**
 * Programa el calentamiento de caché al abrir la página durante momentos de inactividad
 * sin retrasar el montaje inicial ni el primer frame del Hero 3D.
 *
 * @returns Función de cancelación para limpieza en unmount de React.
 */
export function scheduleStorefrontCacheWarmup(products?: Product[]): () => void {
  if (typeof window === 'undefined') return () => {};

  let cancelled = false;
  let idleHandle: number | null = null;
  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;

  const runWarmup = () => {
    if (cancelled) return;
    void warmStorefrontCache(products);
  };

  // Pequeña espera inicial (120ms) para ceder prioridad total al primer pintado y shaders del Hero
  timeoutHandle = setTimeout(() => {
    if (cancelled) return;
    const winWithIdle = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };

    if (typeof winWithIdle.requestIdleCallback === 'function') {
      idleHandle = winWithIdle.requestIdleCallback(runWarmup, { timeout: 900 });
    } else {
      runWarmup();
    }
  }, 120);

  return () => {
    cancelled = true;
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
    }
    const winWithIdle = window as Window & {
      cancelIdleCallback?: (id: number) => void;
    };
    if (idleHandle !== null && typeof winWithIdle.cancelIdleCallback === 'function') {
      winWithIdle.cancelIdleCallback(idleHandle);
    }
  };
}

/**
 * Devuelve cuántas imágenes están actualmente retenidas y decodificadas en caché de memoria.
 */
export function getCachedImageCount(): number {
  return decodedImageCache.size;
}

/**
 * Verifica si una URL ya fue pre-calentada en la sesión actual.
 */
export function isAssetWarmed(url: string): boolean {
  return warmedUrlSet.has(resolveImageUrl(url));
}

/**
 * Reinicia el estado interno de caché (uso exclusivo en pruebas unitarias).
 */
export function resetAssetCacheForTest(): void {
  decodedImageCache.clear();
  warmedUrlSet.clear();
  inFlightPromises.clear();
}
