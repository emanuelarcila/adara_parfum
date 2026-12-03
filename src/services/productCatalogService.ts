/**
 * ADARA PARFUM — Servicio Unificado de Consultas, Precios, Stock y Búsqueda del Catálogo
 *
 * Fuente única de verdad para resolver precios efectivos, existencias, variantes,
 * estados críticos de inventario, filtrado por búsqueda y ordenamiento del catálogo.
 * Elimina la lógica duplicada entre StoreCollection, ProductDetailModal, CartDrawer,
 * AdminInventory, AdminManualSale, AdminDashboard y los scripts de prueba.
 */

import {
  Product,
  FragranceSpecialty,
  ProductVariantItem,
  isPricedProduct,
  isPurchasableProduct,
  isPricedVariant,
  isPurchasableVariant
} from '../types';
import { formatCOP, formatProductPrice } from '../data/mockData';

export const FRAGRANCE_SPECIALTIES: readonly FragranceSpecialty[] = ['Diseñador', 'Árabes', 'Nicho'];

export const SPECIALTY_SLUG_MAP: Record<FragranceSpecialty, string> = {
  Diseñador: 'disenador',
  Árabes: 'arabes',
  Nicho: 'nicho'
};

/**
 * Extrae la especialidad desde una cadena query (`?linea=arabes`) si coincide con una línea oficial.
 */
export function parseSpecialtyFromSearch(search: string): FragranceSpecialty | null {
  if (typeof search !== 'string' || !search) return null;
  const normalizedSearch = search.startsWith('?') ? search.slice(1) : search;
  const params = new URLSearchParams(normalizedSearch);
  return parseFragranceSpecialty(params.get('linea'));
}

/**
 * Construye una URL relativa preservando el pathname y actualizando únicamente `?linea=...`.
 */
export function buildUrlWithSpecialty(
  currentHref: string,
  specialty: FragranceSpecialty | null
): string {
  try {
    const parsed = new URL(currentHref, 'http://localhost');
    if (specialty) {
      parsed.searchParams.set('linea', SPECIALTY_SLUG_MAP[specialty]);
    } else {
      parsed.searchParams.delete('linea');
    }
    parsed.hash = '';
    const qs = parsed.searchParams.toString();
    return `${parsed.pathname}${qs ? `?${qs}` : ''}`;
  } catch {
    return specialty ? `?linea=${SPECIALTY_SLUG_MAP[specialty]}` : './';
  }
}

const ARABIC_HOUSE_PATTERN =
  /\b(afnan|lattafa|armaf|al haramain|haramain|rasasi|swiss arabian|arabiyat|bharara|zimaya|dumont|maison alhambra|ajmal|khadlaj|paris corner|orientica|fragrance world|ahmed al maghribi|ard al zaafaran)\b/;
const ARABIC_SCENT_SIGNAL_PATTERN =
  /\b(oud royale?|oud|bakhoor|bakhour|khamrah|asad|fakhar|club de nuit|khashab|sultan|emir|sheikh)\b/;
const NICHE_HOUSE_PATTERN =
  /\b(creed|xerjoff|parfums de marly|marly|initio|nishane|maison francis kurkdjian|kurkdjian|byredo|le labo|diptyque|amouage|mancera|montale|tiziana terenzi|terenzi|roja|orto parisi|nasomatto|penhaligon|kilian|clive christian|bond no|memo paris|serge lutens|frederic malle|mind games|sospiro)\b/;
const DESIGNER_HOUSE_PATTERN =
  /\b(dior|christian dior|chanel|yves saint laurent|ysl|giorgio armani|armani|versace|paco rabanne|rabanne|carolina herrera|givenchy|jean paul gaultier|jpg|valentino|prada|burberry|calvin klein|hugo boss|bvlgari|bulgari|montblanc|dolce|azzaro|mugler|hermes|tom ford|gucci|polo|ralph lauren|lacoste|issey miyake)\b/;

function normalizeCatalogToken(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Normaliza un valor explícito de especialidad si coincide con `'Diseñador'`, `'Árabes'` o `'Nicho'`.
 */
export function parseFragranceSpecialty(raw: unknown): FragranceSpecialty | null {
  const norm = normalizeCatalogToken(raw);
  if (!norm) return null;
  if (norm === 'disenador' || norm === 'designer') return 'Diseñador';
  if (norm === 'arabes' || norm === 'arabe' || norm === 'arabic' || norm === 'oriental arabe') {
    return 'Árabes';
  }
  if (norm === 'nicho' || norm === 'niche') return 'Nicho';
  return null;
}

/**
 * Resuelve de forma pura y determinista la especialidad (`Diseñador`, `Árabes` o `Nicho`)
 * de cualquier fragancia, priorizando su campo explícito y utilizando inferencia fiable
 * por casa perfumista o perfil olfativo como respaldo.
 */
export function resolveProductSpecialty(
  product?: Pick<Product, 'category' | 'brand' | 'family' | 'name' | 'subtitle'> | null
): FragranceSpecialty {
  if (!product) return 'Diseñador';

  const explicit = parseFragranceSpecialty(product.category);
  if (explicit) return explicit;

  const brandNorm = normalizeCatalogToken(product.brand);
  const nameNorm = normalizeCatalogToken(product.name);
  const subtitleNorm = normalizeCatalogToken(product.subtitle);
  const familyNorm = normalizeCatalogToken(product.family);
  const combined = `${brandNorm} ${nameNorm} ${subtitleNorm}`;

  if (ARABIC_HOUSE_PATTERN.test(combined) || ARABIC_SCENT_SIGNAL_PATTERN.test(nameNorm)) {
    return 'Árabes';
  }
  if (NICHE_HOUSE_PATTERN.test(combined) || /\b(extrait|nicho|niche|atelier|edicion monolito|noche perpetua|fuego & carbon)\b/.test(combined)) {
    return 'Nicho';
  }
  if (DESIGNER_HOUSE_PATTERN.test(brandNorm)) {
    return 'Diseñador';
  }
  if (/(oriental|ambar)/.test(familyNorm) && /(resina|oud|miel)/.test(nameNorm + subtitleNorm)) {
    return 'Árabes';
  }
  if (/(floral oscuro|cuero)/.test(familyNorm)) {
    return 'Nicho';
  }
  return 'Diseñador';
}

export type CatalogSortOption = 'featured' | 'price-asc' | 'price-desc' | 'name';

function getSafeFiniteNonNegative(val: unknown): number {
  return typeof val === 'number' && Number.isFinite(val) ? Math.max(0, val) : 0;
}

function getSafeStringArray(val: unknown): string[] {
  return Array.isArray(val) ? val.filter((s): s is string => typeof s === 'string') : [];
}

/**
 * Localiza una variante específica dentro de un producto por su `variantId`.
 */
export function findProductVariant(
  product: Pick<Product, 'variants'> | null | undefined,
  variantId?: string
): ProductVariantItem | undefined {
  if (!product || !variantId || !Array.isArray(product.variants)) {
    return undefined;
  }
  return product.variants.find((v) => v && typeof v === 'object' && v.id === variantId);
}

/**
 * Indica si el producto gestiona presentaciones/variantes múltiples.
 */
export function hasProductVariants(product: Pick<Product, 'variants'> | null | undefined): boolean {
  return Boolean(product && Array.isArray(product.variants) && product.variants.length > 0);
}

/**
 * Resuelve el precio unitario efectivo en COP de un producto o de su variante.
 */
export function resolveUnitPriceCOP(
  product: Pick<Product, 'priceCOP' | 'variants'> | null | undefined,
  variantId?: string
): number | null {
  if (!product) return null;
  const variant = findProductVariant(product, variantId);
  if (variant) {
    return typeof variant.priceCOP === 'number' && Number.isFinite(variant.priceCOP) && variant.priceCOP > 0
      ? variant.priceCOP
      : null;
  }
  return typeof product.priceCOP === 'number' && Number.isFinite(product.priceCOP) && product.priceCOP > 0
    ? product.priceCOP
    : null;
}

/**
 * Resuelve las existencias disponibles para una variante específica o producto simple.
 */
export function resolveAvailableStock(
  product: Pick<Product, 'stock' | 'variants'> | null | undefined,
  variantId?: string
): number {
  if (!product) return 0;
  const variant = findProductVariant(product, variantId);
  if (variant) {
    return getSafeFiniteNonNegative(variant.stock);
  }
  return getSafeFiniteNonNegative(product.stock);
}

/**
 * Devuelve el stock total consolidado de un producto (suma de variantes o stock base).
 */
export function getProductTotalStock(product: Pick<Product, 'stock' | 'variants'>): number {
  if (hasProductVariants(product)) {
    return product.variants!.reduce(
      (sum, v) => sum + (v && typeof v === 'object' ? getSafeFiniteNonNegative(v.stock) : 0),
      0
    );
  }
  return getSafeFiniteNonNegative(product.stock);
}

/**
 * Calcula la valorización total en COP del inventario físico de un producto.
 */
export function getProductInventoryValueCOP(
  product: Pick<Product, 'stock' | 'priceCOP' | 'variants'>
): number {
  const rootPrice =
    typeof product.priceCOP === 'number' && Number.isFinite(product.priceCOP) && product.priceCOP > 0
      ? product.priceCOP
      : 0;
  if (hasProductVariants(product)) {
    return product.variants!.reduce((sum, v) => {
      if (!v || typeof v !== 'object') return sum;
      const price =
        typeof v.priceCOP === 'number' && Number.isFinite(v.priceCOP) && v.priceCOP > 0
          ? v.priceCOP
          : rootPrice;
      return sum + getSafeFiniteNonNegative(v.stock) * price;
    }, 0);
  }
  return getSafeFiniteNonNegative(product.stock) * rootPrice;
}

/**
 * Evalúa si el producto o alguna de sus variantes está en umbral crítico de stock.
 */
export function isProductCriticalStock(product: Pick<Product, 'stock' | 'threshold' | 'variants'>): boolean {
  const rootThreshold =
    typeof product.threshold === 'number' && Number.isFinite(product.threshold) ? product.threshold : 3;
  if (hasProductVariants(product)) {
    return product.variants!.some((v) => {
      if (!v || typeof v !== 'object') return false;
      const th = typeof v.threshold === 'number' && Number.isFinite(v.threshold) ? v.threshold : rootThreshold;
      return getSafeFiniteNonNegative(v.stock) <= th;
    });
  }
  return getSafeFiniteNonNegative(product.stock) <= rootThreshold;
}

/**
 * Evalúa si el producto o todas sus variantes tienen 0 existencias.
 */
export function isProductFullyOutOfStock(product: Pick<Product, 'stock' | 'variants'>): boolean {
  if (hasProductVariants(product)) {
    return product.variants!.every((v) => (v && typeof v === 'object' ? getSafeFiniteNonNegative(v.stock) : 0) === 0);
  }
  return getSafeFiniteNonNegative(product.stock) === 0;
}

/**
 * Resolves visible storefront variants excluding paused presentations.
 */
export function getVisibleProductVariants(
  product: Pick<Product, 'variants'> | null | undefined
): ProductVariantItem[] {
  if (!product || !Array.isArray(product.variants)) {
    return [];
  }
  return product.variants.filter(
    (v): v is ProductVariantItem => Boolean(v && typeof v === 'object' && v.id && v.status !== 'paused')
  );
}

/**
 * Resolves the default selected variant on a card or detail modal, honoring an explicit
 * `preferredVariantId` when present among visible variants.
 */
export function resolveDefaultSelectableVariant(
  product: Pick<Product, 'variants'> | null | undefined,
  preferredVariantId?: string | null
): ProductVariantItem | null {
  const visible = getVisibleProductVariants(product);
  if (visible.length === 0) return null;

  if (preferredVariantId) {
    const matched = visible.find((v) => v.id === preferredVariantId);
    if (matched) return matched;
  }

  return visible.find(isPurchasableVariant) || visible[0];
}

/**
 * Resume el estado comercial, precios y disponibilidad de un producto (simple o con variantes)
 * para la vitrina pública.
 */
export function getProductCommercialSummary(product: Product): {
  hasVariants: boolean;
  isPriced: boolean;
  isAvailable: boolean;
  canPurchase: boolean;
  minPriceCOP: number | null;
  maxPriceCOP: number | null;
  priceDisplay: string;
} {
  const withVariants = hasProductVariants(product);

  if (!withVariants) {
    const priced = isPricedProduct(product);
    const available = typeof product.stock === 'number' && product.stock > 0 && product.status === 'active';
    const purchasable = isPurchasableProduct(product);
    const price = priced ? product.priceCOP! : null;
    return {
      hasVariants: false,
      isPriced: priced,
      isAvailable: available,
      canPurchase: purchasable,
      minPriceCOP: price,
      maxPriceCOP: price,
      priceDisplay: formatProductPrice(product.priceCOP)
    };
  }

  const variants = getVisibleProductVariants(product);
  const pricedVariants = variants.filter(isPricedVariant);
  const purchasableVariants = variants.filter(isPurchasableVariant);
  const available = variants.some(
    (v) => typeof v.stock === 'number' && v.stock > 0 && v.status === 'active'
  );

  const minPriceCOP =
    pricedVariants.length > 0 ? Math.min(...pricedVariants.map((v) => v.priceCOP!)) : null;
  const maxPriceCOP =
    pricedVariants.length > 0 ? Math.max(...pricedVariants.map((v) => v.priceCOP!)) : null;

  const priceDisplay =
    minPriceCOP !== null
      ? minPriceCOP === maxPriceCOP
        ? formatCOP(minPriceCOP)
        : `Desde ${formatCOP(minPriceCOP)}`
      : 'Bajo consulta';

  return {
    hasVariants: true,
    isPriced: pricedVariants.length > 0,
    isAvailable: available,
    canPurchase: purchasableVariants.length > 0,
    minPriceCOP,
    maxPriceCOP,
    priceDisplay
  };
}

/**
 * Obtiene el precio mínimo efectivo de un producto (contemplando variantes) para ordenamiento.
 */
export function getEffectiveSortPrice(product: Product): number | null {
  if (hasProductVariants(product)) {
    const priced = getVisibleProductVariants(product)
      .filter(isPricedVariant)
      .map((v) => v.priceCOP!);
    if (priced.length > 0) return Math.min(...priced);
  }
  return isPricedProduct(product) ? product.priceCOP! : null;
}

/**
 * Evalúa de forma resiliente si una fragancia coincide con un texto de búsqueda
 * (tolera campos opcionales `null` o `undefined`).
 */
export function matchesProductSearch(product: Product, query: string): boolean {
  const q = typeof query === 'string' ? query.trim().toLowerCase() : '';
  if (q === '') return true;

  const nameMatch = (typeof product.name === 'string' ? product.name : '').toLowerCase().includes(q);
  const brandMatch = (typeof product.brand === 'string' ? product.brand : '').toLowerCase().includes(q);
  const descMatch = (typeof product.description === 'string' ? product.description : '').toLowerCase().includes(q);
  const familyMatch = (typeof product.family === 'string' ? product.family : '').toLowerCase().includes(q);

  if (nameMatch || brandMatch || descMatch || familyMatch) {
    return true;
  }

  const notes = [
    ...getSafeStringArray(product.notesTop),
    ...getSafeStringArray(product.notesHeart),
    ...getSafeStringArray(product.notesBase),
    ...getSafeStringArray(product.accords)
  ];
  return notes.some((note) => note.toLowerCase().includes(q));
}

/**
 * Ordena un arreglo de productos de forma pura y determinista, ubicando siempre
 * al final las referencias sin precio fijado ("Bajo consulta").
 */
export function sortCatalogProducts(products: Product[], sortBy: CatalogSortOption): Product[] {
  return [...products].sort((a, b) => {
    if (sortBy === 'price-asc' || sortBy === 'price-desc') {
      const priceA = getEffectiveSortPrice(a);
      const priceB = getEffectiveSortPrice(b);
      if (priceA !== null && priceB !== null) {
        return sortBy === 'price-asc' ? priceA - priceB : priceB - priceA;
      }
      if (priceA !== null && priceB === null) return -1;
      if (priceA === null && priceB !== null) return 1;
      return (a.name || '').localeCompare(b.name || '');
    }

    if (sortBy === 'name') {
      return (a.name || '').localeCompare(b.name || '');
    }

    return (b.featured ? 1 : 0) - (a.featured ? 1 : 0);
  });
}

/**
 * Extrae las familias olfativas únicas presentes en el catálogo ordenadas alfabéticamente.
 */
export function extractUniqueOlfactiveFamilies(products: Product[]): string[] {
  return Array.from(
    new Set(
      products
        .map((p) => p.family)
        .filter((fam): fam is string => Boolean(fam && typeof fam === 'string' && fam.trim().length > 0))
    )
  ).sort((a, b) => a.localeCompare(b, 'es'));
}

/**
 * Presentaciones volumétricas estándar de la boutique ADARA PARFUM.
 */
export const STANDARD_FRAGRANCE_SIZES = ['30 ml', '60 ml', '100 ml'] as const;

const SIZE_PRICE_FACTORS: Record<(typeof STANDARD_FRAGRANCE_SIZES)[number], number> = {
  '30 ml': 0.42,
  '60 ml': 0.72,
  '100 ml': 1
};

function roundCOPToStep(amount: number, step = 5000): number {
  if (!Number.isFinite(amount) || amount <= 0) return 0;
  return Math.max(step, Math.round(amount / step) * step);
}

function buildSkuCode(productId: string, volume: string): string {
  const cleanId = (productId || 'ADARA')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  const cleanVol = volume.toUpperCase().replace(/[^A-Z0-9]+/g, '');
  return `${cleanId}-${cleanVol}`;
}

function distributeStockAcrossStandardSizes(totalStock: number): [number, number, number] {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalStock) ? totalStock : 0));
  if (safe === 0) return [0, 0, 0];
  if (safe === 1) return [0, 0, 1];
  if (safe === 2) return [0, 1, 1];

  const stock100 = Math.max(1, Math.floor(safe * 0.4));
  const stock60 = Math.max(1, Math.floor((safe - stock100) * 0.55));
  const stock30 = Math.max(1, safe - stock100 - stock60);
  return [stock30, stock60, stock100];
}

/**
 * Genera el conjunto estándar de 3 tamaños (`30 ml`, `60 ml`, `100 ml`) a partir de una
 * ficha base de producto preservando stock total y manteniendo coherencia comercial de precios.
 */
export function buildStandardVariantsForProduct(
  product: Pick<Product, 'id' | 'priceCOP' | 'stock' | 'threshold'>
): ProductVariantItem[] {
  const basePrice100 =
    typeof product.priceCOP === 'number' && Number.isFinite(product.priceCOP) && product.priceCOP > 0
      ? Math.round(product.priceCOP)
      : null;

  const [stock30, stock60, stock100] = distributeStockAcrossStandardSizes(product.stock ?? 0);
  const stocks = [stock30, stock60, stock100];
  const baseThreshold =
    typeof product.threshold === 'number' && Number.isFinite(product.threshold) && product.threshold >= 1
      ? Math.floor(product.threshold)
      : 3;
  const variantThreshold = Math.max(1, Math.min(baseThreshold, 3));

  return STANDARD_FRAGRANCE_SIZES.map((volume, idx) => {
    const factor = SIZE_PRICE_FACTORS[volume];
    const priceCOP =
      basePrice100 === null
        ? null
        : idx === STANDARD_FRAGRANCE_SIZES.length - 1
        ? basePrice100
        : roundCOPToStep(basePrice100 * factor);
    const stock = stocks[idx];
    const slug = volume.replace(/\s+/g, '').toLowerCase();

    return {
      id: `${product.id}-${slug}`,
      volume,
      sku: buildSkuCode(product.id, volume),
      priceCOP,
      stock,
      threshold: variantThreshold,
      status: stock > 0 ? 'active' : 'sold-out'
    };
  });
}

/**
 * Normaliza un arreglo de variantes editado desde el panel administrativo y calcula los campos
 * consolidados (`volume`, `priceCOP`, `stock`) del producto padre para mantener una única fuente de verdad.
 */
export function syncProductSummaryFromVariants(
  variants: ProductVariantItem[],
  productId = 'adara'
): {
  volume: string | null;
  priceCOP: number | null;
  stock: number;
  variants: ProductVariantItem[];
} {
  const cleanedVariants: ProductVariantItem[] = variants
    .map((v, idx): ProductVariantItem | null => {
      const cleanVolume = typeof v.volume === 'string' ? v.volume.trim() : '';
      if (!cleanVolume) return null;

      const safeStock =
        typeof v.stock === 'number' && Number.isFinite(v.stock) ? Math.max(0, Math.floor(v.stock)) : 0;
      const safePrice =
        typeof v.priceCOP === 'number' && Number.isFinite(v.priceCOP) && v.priceCOP > 0
          ? Math.round(v.priceCOP)
          : null;
      const safeThreshold =
        typeof v.threshold === 'number' && Number.isFinite(v.threshold) && v.threshold >= 1
          ? Math.floor(v.threshold)
          : 3;

      const resolvedStatus: ProductVariantItem['status'] =
        v.status === 'paused'
          ? 'paused'
          : safeStock > 0
          ? 'active'
          : 'sold-out';

      const slug = cleanVolume.replace(/\s+/g, '').toLowerCase() || `v${idx + 1}`;
      const id = v.id && v.id.trim() ? v.id.trim() : `${productId}-${slug}-${idx + 1}`;

      return {
        id,
        volume: cleanVolume,
        sku: v.sku && v.sku.trim() ? v.sku.trim() : buildSkuCode(productId, cleanVolume),
        priceCOP: safePrice,
        stock: safeStock,
        threshold: safeThreshold,
        status: resolvedStatus
      };
    })
    .filter((v): v is ProductVariantItem => v !== null);

  const consolidatedStock = cleanedVariants.reduce((sum, v) => sum + v.stock, 0);
  const visible = cleanedVariants.filter((v) => v.status !== 'paused');
  const pricedVisible = visible
    .filter((v) => v.priceCOP !== null && v.priceCOP > 0)
    .map((v) => v.priceCOP!);
  const pricedAny = cleanedVariants
    .filter((v) => v.priceCOP !== null && v.priceCOP > 0)
    .map((v) => v.priceCOP!);

  const representativePrice =
    pricedVisible.length > 0
      ? Math.min(...pricedVisible)
      : pricedAny.length > 0
      ? Math.min(...pricedAny)
      : null;

  const volumeSummary = (visible.length > 0 ? visible : cleanedVariants)
    .map((v) => v.volume)
    .join(' · ');

  return {
    volume: volumeSummary || null,
    priceCOP: representativePrice,
    stock: consolidatedStock,
    variants: cleanedVariants
  };
}

/**
 * Reconcilia de forma pura la disponibilidad comercial (`'active'` <-> `'sold-out'`) con el
 * inventario físico real tanto en variantes como en el producto padre, respetando `'paused'` y `'draft'`.
 */
export function reconcileProductAvailabilityStatus(product: Product): Product {
  if (Array.isArray(product.variants) && product.variants.length > 0) {
    const reconciledVariants: ProductVariantItem[] = product.variants.map((variant) => {
      const safeStock =
        typeof variant.stock === 'number' && Number.isFinite(variant.stock)
          ? Math.max(0, Math.floor(variant.stock))
          : 0;
      const nextStatus: ProductVariantItem['status'] =
        variant.status === 'paused' ? 'paused' : safeStock > 0 ? 'active' : 'sold-out';

      return {
        ...variant,
        stock: safeStock,
        status: nextStatus
      };
    });

    const totalStock = reconciledVariants.reduce((sum, variant) => sum + variant.stock, 0);
    const hasPurchasableStock = reconciledVariants.some(
      (variant) => variant.status !== 'paused' && variant.stock > 0
    );

    const nextProductStatus: Product['status'] =
      product.status === 'paused' || product.status === 'draft'
        ? product.status
        : hasPurchasableStock
        ? 'active'
        : 'sold-out';

    return {
      ...product,
      stock: totalStock,
      status: nextProductStatus,
      variants: reconciledVariants
    };
  }

  const safeStock =
    typeof product.stock === 'number' && Number.isFinite(product.stock)
      ? Math.max(0, Math.floor(product.stock))
      : 0;

  const nextStatus: Product['status'] =
    product.status === 'paused' || product.status === 'draft'
      ? product.status
      : safeStock > 0
      ? 'active'
      : 'sold-out';

  return {
    ...product,
    stock: safeStock,
    status: nextStatus
  };
}

/**
 * Hidrata productos del catálogo que aún no posean variantes declaradas con las tres presentaciones
 * oficiales (`30 ml`, `60 ml`, `100 ml`), conservando intactas las variantes ya configuradas por Admin.
 */
export function hydrateCatalogWithStandardVariants(products: Product[]): Product[] {
  return products.map((product) => {
    if (hasProductVariants(product)) {
      return reconcileProductAvailabilityStatus(product);
    }

    const generated = buildStandardVariantsForProduct(product);
    const synced = syncProductSummaryFromVariants(generated, product.id);
    return reconcileProductAvailabilityStatus({
      ...product,
      volume: synced.volume,
      stock: synced.stock,
      variants: synced.variants
    });
  });
}
