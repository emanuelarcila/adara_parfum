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

  const variants = product.variants!;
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
    const priced = product.variants!.filter(isPricedVariant).map((v) => v.priceCOP!);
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
