import React, { useState, useEffect, useLayoutEffect } from 'react';
import { FavoritesDrawer } from './components/store/FavoritesDrawer';
import { MobileSearchOverlay } from './components/store/MobileSearchOverlay';
import { MobileBottomDock } from './components/store/MobileBottomDock';
import {
  Product,
  CartItem,
  Order,
  OrderItem,
  DateRange,
  FragranceSpecialty,
  OrderStatus,
  PaymentStatus,
  SalesChannel,
  ProductVariantItem,
  ShowroomOriginRect,
  getCartItemKey,
  isPricedVariant,
  isPurchasableVariant
} from './types';
import type { InventoryMovement } from './types/firestore';
import { INITIAL_PRODUCTS, INITIAL_ORDERS, getProductImageUrl } from './data/mockData';

// Common Components
import { CustomCursor } from './components/common/CustomCursor';
import { Toast, ToastMessage } from './components/common/Toast';

// Store Components
import { StoreNavbar } from './components/store/StoreNavbar';
import { StoreHero } from './components/store/StoreHero';
import { StoreCollection } from './components/store/StoreCollection';
import { ProductDetailModal } from './components/store/ProductDetailModal';
import { CartDrawer } from './components/store/CartDrawer';
import { StoreFooter } from './components/store/StoreFooter';
import { RecentSaleAlert } from './components/store/RecentSaleAlert';

// Admin Components (Loaded on-demand with React.lazy for bundle optimization)
import type { AdminTab } from './components/admin/AdminLayout';

const AdminLoginModal = React.lazy(() =>
  import('./components/admin/AdminLoginModal').then((m) => ({ default: m.AdminLoginModal }))
);

const AdminLayout = React.lazy(() =>
  import('./components/admin/AdminLayout').then((m) => ({ default: m.AdminLayout }))
);
const AdminDashboard = React.lazy(() =>
  import('./components/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);
const AdminProducts = React.lazy(() =>
  import('./components/admin/AdminProducts').then((m) => ({ default: m.AdminProducts }))
);
const AdminOrders = React.lazy(() =>
  import('./components/admin/AdminOrders').then((m) => ({ default: m.AdminOrders }))
);
const AdminManualSale = React.lazy(() =>
  import('./components/admin/AdminManualSale').then((m) => ({ default: m.AdminManualSale }))
);
const AdminInventory = React.lazy(() =>
  import('./components/admin/AdminInventory').then((m) => ({ default: m.AdminInventory }))
);
const AdminReports = React.lazy(() =>
  import('./components/admin/AdminReports').then((m) => ({ default: m.AdminReports }))
);

// Firebase Auth Service & Authorization
import { subscribeToAuth, logoutUser, isUserAdmin, type User } from './lib/firebase';
import {
  registerManualSale,
  transitionOrderStatus,
  adjustManualStock
} from './services/orderInventoryService';
import { reconcileCartWithCatalog } from './services/cartValidationService';
import { scheduleStorefrontCacheWarmup } from './services/assetCacheService';
import { readStorageJson, writeStorageJson } from './lib/storage';
import {
  buildUrlWithSpecialty,
  hasProductVariants,
  hydrateCatalogWithStandardVariants,
  parseFragranceSpecialty,
  parseSpecialtyFromSearch,
  reconcileProductAvailabilityStatus,
  resolveAvailableStock
} from './services/productCatalogService';

const HOME_PAGE_TITLE = 'ADARA PARFUM — The Art of Scent';
const CATALOG_SIZES_MIGRATION_KEY = 'adara_catalog_sizes_v1';

const VALID_ORDER_STATUSES = new Set<OrderStatus>(['pending', 'preparing', 'shipped', 'delivered', 'cancelled']);
const VALID_PAYMENT_STATUSES = new Set<PaymentStatus>(['paid', 'pending', 'on_delivery']);
const VALID_CHANNELS = new Set<SalesChannel>(['Tienda Web', 'WhatsApp', 'Boutique Bogotá', 'Distribuidor']);

function sanitizeStringArray(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
}

function sanitizeVariantsFromStorage(raw: unknown): ProductVariantItem[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const cleaned: ProductVariantItem[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const v = entry as Partial<ProductVariantItem>;
    if (typeof v.id !== 'string' || !v.id.trim() || typeof v.volume !== 'string' || !v.volume.trim()) continue;
    const vStock = typeof v.stock === 'number' && Number.isFinite(v.stock) && v.stock >= 0 ? Math.floor(v.stock) : 0;
    const vPrice = typeof v.priceCOP === 'number' && Number.isFinite(v.priceCOP) && v.priceCOP > 0 ? v.priceCOP : null;
    const vThreshold = typeof v.threshold === 'number' && Number.isFinite(v.threshold) && v.threshold >= 0 ? Math.floor(v.threshold) : undefined;
    cleaned.push({
      id: v.id.trim(),
      volume: v.volume.trim(),
      sku: typeof v.sku === 'string' && v.sku.trim() ? v.sku.trim() : undefined,
      priceCOP: vPrice,
      stock: vStock,
      ...(vThreshold !== undefined ? { threshold: vThreshold } : {}),
      status: v.status === 'paused' || v.status === 'sold-out' ? v.status : 'active'
    });
  }
  return cleaned.length > 0 ? cleaned : undefined;
}

function sanitizeProductFromStorage(raw: unknown): Product | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<Product>;
  if (typeof p.id !== 'string' || !p.id.trim() || typeof p.name !== 'string' || !p.name.trim()) {
    return null;
  }
  const safeVariants = sanitizeVariantsFromStorage(p.variants);
  const safeStock = safeVariants
    ? safeVariants.reduce((sum, v) => sum + v.stock, 0)
    : typeof p.stock === 'number' && Number.isFinite(p.stock) && p.stock >= 0
    ? Math.floor(p.stock)
    : 0;
  const safePrice =
    typeof p.priceCOP === 'number' && Number.isFinite(p.priceCOP) && p.priceCOP > 0 ? p.priceCOP : null;
  const safeThreshold =
    typeof p.threshold === 'number' && Number.isFinite(p.threshold) && p.threshold >= 0
      ? Math.floor(p.threshold)
      : undefined;
  const safeIntensity =
    typeof p.intensity === 'number' && Number.isFinite(p.intensity) && p.intensity >= 1
      ? Math.min(5, Math.round(p.intensity))
      : null;

  const parsedCategory = parseFragranceSpecialty(p.category);

  return reconcileProductAvailabilityStatus({
    id: p.id.trim(),
    name: p.name.trim(),
    subtitle: typeof p.subtitle === 'string' && p.subtitle.trim() ? p.subtitle.trim() : null,
    brand: typeof p.brand === 'string' && p.brand.trim() ? p.brand.trim() : 'ADARA PARFUM',
    volume: typeof p.volume === 'string' && p.volume.trim() ? p.volume.trim() : null,
    priceCOP: safePrice,
    stock: safeStock,
    ...(safeThreshold !== undefined ? { threshold: safeThreshold } : {}),
    family: typeof p.family === 'string' && p.family.trim() ? p.family : 'Otras Familias',
    ...(parsedCategory ? { category: parsedCategory } : {}),
    status:
      p.status === 'active' || p.status === 'paused' || p.status === 'sold-out' || p.status === 'draft'
        ? p.status
        : 'active',
    description: typeof p.description === 'string' ? p.description : null,
    ...(p.notesTop !== undefined ? { notesTop: sanitizeStringArray(p.notesTop) || [] } : {}),
    ...(p.notesHeart !== undefined ? { notesHeart: sanitizeStringArray(p.notesHeart) || [] } : {}),
    ...(p.notesBase !== undefined ? { notesBase: sanitizeStringArray(p.notesBase) || [] } : {}),
    ...(p.accords !== undefined ? { accords: sanitizeStringArray(p.accords) || [] } : {}),
    image: getProductImageUrl(p),
    featured: Boolean(p.featured),
    intensity: safeIntensity,
    ...(safeVariants ? { variants: safeVariants } : {})
  });
}

function sanitizeOrderFromStorage(raw: unknown): Order | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Partial<Order>;
  if (
    typeof o.id !== 'string' ||
    !o.id.trim() ||
    typeof o.reference !== 'string' ||
    !o.reference.trim() ||
    !Array.isArray(o.items)
  ) {
    return null;
  }

  const safeItems: OrderItem[] = o.items
    .map((rawItem): OrderItem | null => {
      if (!rawItem || typeof rawItem !== 'object') return null;
      const it = rawItem as Partial<OrderItem>;
      if (typeof it.productId !== 'string' || !it.productId.trim()) return null;
      const qty =
        typeof it.quantity === 'number' && Number.isFinite(it.quantity) && it.quantity >= 1
          ? Math.floor(it.quantity)
          : 1;
      const unitPrice =
        typeof it.unitPriceCOP === 'number' && Number.isFinite(it.unitPriceCOP) && it.unitPriceCOP >= 0
          ? it.unitPriceCOP
          : 0;
      return {
        productId: it.productId.trim(),
        ...(typeof it.variantId === 'string' && it.variantId.trim() ? { variantId: it.variantId.trim() } : {}),
        ...(typeof it.volume === 'string' && it.volume.trim() ? { volume: it.volume.trim() } : {}),
        productName: typeof it.productName === 'string' && it.productName.trim() ? it.productName.trim() : it.productId.trim(),
        quantity: qty,
        unitPriceCOP: unitPrice
      };
    })
    .filter((it): it is OrderItem => it !== null);

  if (safeItems.length === 0) return null;

  return {
    id: o.id.trim(),
    reference: o.reference.trim(),
    date: typeof o.date === 'string' && o.date.trim() ? o.date.trim() : 'Reciente',
    customerName: typeof o.customerName === 'string' && o.customerName.trim() ? o.customerName : 'Cliente',
    customerPhone: typeof o.customerPhone === 'string' ? o.customerPhone : '',
    customerCity: typeof o.customerCity === 'string' ? o.customerCity : '',
    channel: VALID_CHANNELS.has(o.channel as SalesChannel) ? (o.channel as SalesChannel) : 'Tienda Web',
    items: safeItems,
    totalCOP: typeof o.totalCOP === 'number' && Number.isFinite(o.totalCOP) && o.totalCOP >= 0 ? o.totalCOP : 0,
    paymentStatus: VALID_PAYMENT_STATUSES.has(o.paymentStatus as PaymentStatus)
      ? (o.paymentStatus as PaymentStatus)
      : 'pending',
    orderStatus: VALID_ORDER_STATUSES.has(o.orderStatus as OrderStatus)
      ? (o.orderStatus as OrderStatus)
      : 'pending',
    ...(typeof o.notes === 'string' ? { notes: o.notes } : {}),
    ...(typeof o.inventoryDeducted === 'boolean' ? { inventoryDeducted: o.inventoryDeducted } : {}),
    ...(typeof o.paymentMethod === 'string' ? { paymentMethod: o.paymentMethod } : {}),
    currency: 'COP'
  };
}

function sanitizeCartFromStorage(rawList: unknown[]): CartItem[] {
  const byKey = new Map<string, CartItem>();
  for (const raw of rawList) {
    if (!raw || typeof raw !== 'object') continue;
    const item = raw as Partial<CartItem>;
    const safeProduct = sanitizeProductFromStorage(item.product);
    if (!safeProduct) continue;

    const safeQty =
      typeof item.quantity === 'number' && Number.isFinite(item.quantity) && item.quantity >= 1
        ? Math.floor(item.quantity)
        : 1;
    const safeUnitPrice =
      typeof item.unitPriceCOP === 'number' && Number.isFinite(item.unitPriceCOP) && item.unitPriceCOP > 0
        ? item.unitPriceCOP
        : safeProduct.priceCOP;
    const variantId = typeof item.variantId === 'string' && item.variantId.trim() ? item.variantId.trim() : undefined;
    const key = getCartItemKey(safeProduct.id, variantId);
    const existing = byKey.get(key);
    if (existing) {
      existing.quantity += safeQty;
    } else {
      byKey.set(key, {
        product: safeProduct,
        variantId,
        volume: typeof item.volume === 'string' && item.volume.trim() ? item.volume.trim() : safeProduct.volume || undefined,
        unitPriceCOP: safeUnitPrice,
        quantity: safeQty
      });
    }
  }
  return Array.from(byKey.values());
}

/**
 * Componente raíz y orquestador del estado global de ADARA PARFUM.
 *
 * @remarks
 * Administra el ciclo de vida de la aplicación dividida en dos universos:
 * 1. **Boutique Pública (`currentView === 'store'`)**: Navegación cinematográfica, catálogo, ficha técnica de fragancias,
 *    selección de presentaciones (30ml, 50ml, 100ml) y carrito con checkout vía WhatsApp.
 * 2. **Panel Administrativo (`currentView === 'admin'`)**: Carga bajo demanda (`React.lazy`) para optimizar el bundle inicial,
 *    protegido por sesión autenticada de Firebase Auth con verificación estricta de UIDs administradores autorizados.
 *
 * Persiste los catálogos y órdenes en `localStorage` ('adara_products_v2', 'adara_orders_v2', 'adara_cart_v2')
 * manteniendo resiliencia y tolerancia a fallos en caso de que las reglas remotas de Firestore no estén conectadas.
 *
 * @returns Elemento raíz JSX de la aplicación.
 */
export const App: React.FC = () => {
  // Navigation & View state
  const [currentView, setCurrentView] = useState<'store' | 'admin'>('store');
  const [adminTab, setAdminTab] = useState<AdminTab>('dashboard');
  const [selectedPeriod, setSelectedPeriod] = useState<DateRange>('month');

  // Firebase Authentication state for Admin
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState(false);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);

  // Data state
  const [products, setProducts] = useState<Product[]>(() => {
    const parsed = readStorageJson<unknown[] | null>(
      'adara_products_v2',
      null,
      (val): val is unknown[] => Array.isArray(val) && val.length > 0
    );
    const sanitized = parsed
      ? parsed.map(sanitizeProductFromStorage).filter((p): p is Product => p !== null)
      : [];

    if (sanitized.length === 0) {
      return hydrateCatalogWithStandardVariants(INITIAL_PRODUCTS);
    }

    const isSizesMigrated = readStorageJson<boolean>(
      CATALOG_SIZES_MIGRATION_KEY,
      false,
      (val): val is boolean => typeof val === 'boolean'
    );

    return isSizesMigrated ? sanitized : hydrateCatalogWithStandardVariants(sanitized);
  });

  const [orders, setOrders] = useState<Order[]>(() => {
    const parsed = readStorageJson<unknown[]>(
      'adara_orders_v2',
      INITIAL_ORDERS,
      (val): val is unknown[] => Array.isArray(val)
    );
    return parsed
      .map(sanitizeOrderFromStorage)
      .filter((o): o is Order => o !== null);
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    const parsed = readStorageJson<unknown[]>(
      'adara_cart_v2',
      [],
      (val): val is unknown[] => Array.isArray(val)
    );
    return sanitizeCartFromStorage(parsed);
  });

  const [inventoryMovements, setInventoryMovements] = useState<InventoryMovement[]>(() =>
    readStorageJson<InventoryMovement[]>(
      'adara_inventory_movements_v1',
      [],
      (val): val is InventoryMovement[] => Array.isArray(val)
    )
  );

  // UI state
  const [activeSpecialty, setActiveSpecialty] = useState<FragranceSpecialty | null>(() => {
    if (typeof window === 'undefined' || !window.location) return null;
    return parseSpecialtyFromSearch(window.location.search ?? '');
  });
  const [hasSwitchedRoute, setHasSwitchedRoute] = useState(false);
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() =>
    readStorageJson<string[]>(
      'adara_favorites_v1',
      [],
      (val): val is string[] => Array.isArray(val) && val.every((item) => typeof item === 'string')
    )
  );
  const [isFavoritesOpen, setIsFavoritesOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedOriginRect, setSelectedOriginRect] = useState<ShowroomOriginRect | null>(null);
  const [selectedInitialVariantId, setSelectedInitialVariantId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.addEventListener) return;

    const prevScrollRestoration =
      window.history && 'scrollRestoration' in window.history
        ? window.history.scrollRestoration
        : undefined;
    if (window.history && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }

    const syncPageTitle = (specialty: FragranceSpecialty | null) => {
      if (typeof document !== 'undefined') {
        document.title = specialty ? `Casa ${specialty} · ADARA PARFUM` : HOME_PAGE_TITLE;
      }
    };
    syncPageTitle(parseSpecialtyFromSearch(window.location?.search ?? ''));

    const handlePopState = () => {
      const nextSpecialty = parseSpecialtyFromSearch(window.location?.search ?? '');
      setIsFavoritesOpen(false);
      setIsMobileSearchOpen(false);
      setSelectedProduct(null);
      setSelectedOriginRect(null);
      setSelectedInitialVariantId(null);
      setSearchQuery('');
      setHasSwitchedRoute(true);
      setActiveSpecialty(nextSpecialty);
      syncPageTitle(nextSpecialty);
      window.scrollTo?.({ top: 0, behavior: 'auto' });
      window.requestAnimationFrame?.(() => window.scrollTo?.({ top: 0, behavior: 'auto' }));
    };

    window.addEventListener('popstate', handlePopState);
    return () => {
      window.removeEventListener?.('popstate', handlePopState);
      if (prevScrollRestoration !== undefined && window.history && 'scrollRestoration' in window.history) {
        window.history.scrollRestoration = prevScrollRestoration;
      }
    };
  }, []);

  // Garantiza scroll en y=0 tras el montaje efectivo de cada página en móviles y escritorio
  useLayoutEffect(() => {
    if (!hasSwitchedRoute || typeof window === 'undefined') return;
    window.scrollTo?.({ top: 0, behavior: 'auto' });
  }, [activeSpecialty, hasSwitchedRoute]);

  const handleOpenSpecialty = (specialty: FragranceSpecialty) => {
    setIsFavoritesOpen(false);
    setIsMobileSearchOpen(false);
    if (activeSpecialty === specialty) return;
    const cameDirectlyFromHome = activeSpecialty === null;
    setSelectedProduct(null);
    setSelectedOriginRect(null);
    setSelectedInitialVariantId(null);
    setSearchQuery('');
    setHasSwitchedRoute(true);
    setActiveSpecialty(specialty);
    if (typeof window !== 'undefined' && window.location && window.history?.pushState) {
      const nextUrl = buildUrlWithSpecialty(window.location.href ?? '', specialty);
      window.history.pushState(
        { adaraSpecialty: specialty, adaraOriginWasHome: cameDirectlyFromHome },
        '',
        nextUrl
      );
      if (typeof document !== 'undefined') {
        document.title = `Casa ${specialty} · ADARA PARFUM`;
      }
      window.scrollTo?.({ top: 0, behavior: 'auto' });
    }
  };

  const handleNavigateHome = () => {
    setSelectedProduct(null);
    setSelectedOriginRect(null);
    setSelectedInitialVariantId(null);
    setSearchQuery('');

    if (typeof window === 'undefined' || !window.location || !window.history) {
      setActiveSpecialty(null);
      return;
    }

    if (
      activeSpecialty !== null &&
      window.history.state?.adaraSpecialty === activeSpecialty &&
      window.history.state?.adaraOriginWasHome === true &&
      typeof window.history.back === 'function'
    ) {
      window.history.back();
      return;
    }

    setHasSwitchedRoute(true);
    setActiveSpecialty(null);
    const homeUrl = buildUrlWithSpecialty(window.location.href ?? '', null);
    if ((window.location.search || window.location.hash) && window.history.pushState) {
      window.history.pushState({ adaraSpecialty: null }, '', homeUrl);
    }
    if (typeof document !== 'undefined') {
      document.title = HOME_PAGE_TITLE;
    }
    window.scrollTo?.({ top: 0, behavior: 'auto' });
  };

  const handleOpenProductDetail = (
    product: Product,
    originRect?: ShowroomOriginRect | null,
    initialVariantId?: string | null
  ) => {
    setSelectedProduct(product);
    setSelectedOriginRect(originRect ?? null);
    setSelectedInitialVariantId(initialVariantId ?? null);
  };

  const handleCloseProductDetail = () => {
    setSelectedProduct(null);
    setSelectedOriginRect(null);
    setSelectedInitialVariantId(null);
  };

  const handleToggleFavorite = (product: Product) => {
    const isCurrentlyFavorite = favoriteIds.includes(product.id);
    setFavoriteIds((prev) =>
      prev.includes(product.id)
        ? prev.filter((id) => id !== product.id)
        : [product.id, ...prev]
    );
    showToast(
      isCurrentlyFavorite ? 'info' : 'success',
      isCurrentlyFavorite ? 'Quitado de favoritos' : 'Guardado en favoritos',
      isCurrentlyFavorite
        ? `${product.name} se retiró de tu selección.`
        : `${product.name} listo para acceso rápido.`
    );
  };

  const handleDockGoHome = () => {
    setIsFavoritesOpen(false);
    setIsMobileSearchOpen(false);
    setIsCartOpen(false);
    handleNavigateHome();
  };

  // Persist Data Changes safely
  useEffect(() => {
    writeStorageJson('adara_products_v2', products);
    writeStorageJson(CATALOG_SIZES_MIGRATION_KEY, true);
  }, [products]);

  useEffect(() => {
    writeStorageJson('adara_orders_v2', orders);
  }, [orders]);

  useEffect(() => {
    writeStorageJson('adara_inventory_movements_v1', inventoryMovements);
  }, [inventoryMovements]);

  const recordInventoryMovements = (movements: InventoryMovement[]) => {
    if (!movements || movements.length === 0) return;
    setInventoryMovements((prev) => [...movements, ...prev].slice(0, 500));
  };

  useEffect(() => {
    writeStorageJson('adara_cart_v2', cart);
  }, [cart]);

  useEffect(() => {
    writeStorageJson('adara_favorites_v1', favoriteIds);
  }, [favoriteIds]);

  useEffect(() => {
    const validIds = new Set(products.filter((p) => p.status !== 'paused').map((p) => p.id));
    setFavoriteIds((prev) => {
      const filtered = prev.filter((id) => validIds.has(id));
      return filtered.length === prev.length ? prev : filtered;
    });
  }, [products]);

  // Reconciliación de integridad del carrito contra el catálogo autoritativo
  useEffect(() => {
    setCart((prevCart) => {
      const { validItems, hasChanges } = reconcileCartWithCatalog(prevCart, products);
      return hasChanges ? validItems : prevCart;
    });
  }, [products]);

  // Generación proactiva de caché y pre-decodificación GPU de imágenes al abrir la tienda
  useEffect(() => {
    if (currentView !== 'store') return;
    return scheduleStorefrontCacheWarmup(products);
  }, [products, currentView]);

  // Observe Firebase Authentication session changes with strict UID authorization
  useEffect(() => {
    const unsubscribe = subscribeToAuth((user) => {
      if (user) {
        if (isUserAdmin(user)) {
          setCurrentUser(user);
          setIsAdminLoggedIn(true);
        } else {
          // Usuario autenticado pero NO autorizado en la lista de UIDs permitidos
          setCurrentUser(null);
          setIsAdminLoggedIn(false);
          logoutUser().catch(() => {});
          showToast('warning', 'Acceso Denegado', 'Esta cuenta no posee autorización administrativa.');
          if (currentView === 'admin') {
            setCurrentView('store');
          }
        }
      } else {
        setCurrentUser(null);
        setIsAdminLoggedIn(false);
        if (currentView === 'admin') {
          setCurrentView('store');
        }
      }
      setIsAuthLoading(false);
    });

    return () => unsubscribe();
  }, [currentView]);

  // Toast Helper
  const showToast = (type: 'success' | 'warning' | 'info', title: string, message?: string) => {
    const id = `toast-${Date.now()}-${Math.random()}`;
    const isFavToast = title === 'Guardado en favoritos' || title === 'Quitado de favoritos';
    setToasts((prev) => {
      const cleaned = isFavToast
        ? prev.filter((t) => t.title !== 'Guardado en favoritos' && t.title !== 'Quitado de favoritos')
        : prev;
      return [...cleaned.slice(-1), { id, type, title, message }];
    });
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  };

  const handleDismissToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Cart Handlers (Soporte unificado para productos simples y variantes 30ml, 50ml, 100ml)
  const handleAddToCart = (product: Product, quantity = 1, selectedVariant?: ProductVariantItem) => {
    if (typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0) {
      return;
    }
    const safeQuantity = Math.max(1, Math.floor(quantity));
    const authoritativeProduct = products.find((p) => p.id === product.id) || product;
    const withVariants = hasProductVariants(authoritativeProduct);
    const resolvedVariant =
      withVariants && selectedVariant
        ? authoritativeProduct.variants?.find((v) => v.id === selectedVariant.id) || selectedVariant
        : undefined;

    if (withVariants) {
      if (!resolvedVariant) {
        showToast('warning', 'Selecciona una presentación', 'Debes elegir el tamaño (30ml, 60ml, 100ml) antes de añadir.');
        return;
      }
      if (!isPricedVariant(resolvedVariant)) {
        showToast('warning', 'Precio bajo consulta', `${authoritativeProduct.name} (${resolvedVariant.volume}) no tiene precio fijado.`);
        return;
      }
      if (!isPurchasableVariant(resolvedVariant)) {
        showToast('warning', 'Presentación agotada', `${authoritativeProduct.name} (${resolvedVariant.volume}) no cuenta con existencias.`);
        return;
      }
    } else {
      if (!authoritativeProduct.priceCOP || !Number.isFinite(authoritativeProduct.priceCOP) || authoritativeProduct.priceCOP <= 0) {
        showToast('warning', 'Producto bajo consulta', `${authoritativeProduct.name} se encuentra en cotización y no admite compra directa.`);
        return;
      }
      if (typeof authoritativeProduct.stock !== 'number' || !Number.isFinite(authoritativeProduct.stock) || authoritativeProduct.stock <= 0) {
        showToast('warning', 'Sin existencias', `${authoritativeProduct.name} no cuenta con inventario disponible en este momento.`);
        return;
      }
    }

    const variantId = withVariants ? resolvedVariant!.id : undefined;
    const volume = withVariants ? resolvedVariant!.volume : authoritativeProduct.volume || undefined;
    const unitPrice = withVariants ? resolvedVariant!.priceCOP! : authoritativeProduct.priceCOP!;
    const rawStock = withVariants ? resolvedVariant!.stock : authoritativeProduct.stock;
    const availableStock = typeof rawStock === 'number' && Number.isFinite(rawStock) && rawStock > 0
      ? Math.floor(rawStock)
      : 0;
    if (availableStock <= 0) {
      showToast('warning', 'Sin existencias', `${authoritativeProduct.name} no cuenta con inventario disponible.`);
      return;
    }

    const existingItem = cart.find(
      (item) => item.product.id === authoritativeProduct.id && (item.variantId || '') === (variantId || '')
    );
    const targetNextQty = existingItem
      ? Math.min(existingItem.quantity + safeQuantity, availableStock)
      : Math.min(safeQuantity, availableStock);
    const actualAdded = existingItem ? targetNextQty - existingItem.quantity : targetNextQty;

    if (actualAdded <= 0) {
      showToast('warning', 'Límite de existencias', `Ya tienes el máximo disponible (${availableStock} uds) en tu bolsa.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find(
        (item) => item.product.id === authoritativeProduct.id && (item.variantId || '') === (variantId || '')
      );
      if (existing) {
        const nextQty = Math.min(existing.quantity + safeQuantity, availableStock);
        return prev.map((item) =>
          item.product.id === authoritativeProduct.id && (item.variantId || '') === (variantId || '')
            ? { ...item, product: authoritativeProduct, quantity: nextQty, unitPriceCOP: unitPrice, volume }
            : item
        );
      }
      return [
        ...prev,
        {
          product: authoritativeProduct,
          variantId,
          volume,
          unitPriceCOP: unitPrice,
          quantity: Math.min(safeQuantity, availableStock)
        }
      ];
    });

    const label = withVariants && volume ? `${authoritativeProduct.name} [${volume}]` : authoritativeProduct.name;
    showToast('success', 'Añadido a tu bolsa', `${label} (x${actualAdded}) agregado a la selección.`);
  };

  const handleUpdateCartQuantity = (productId: string, delta: number, variantId?: string) => {
    if (typeof delta !== 'number' || !Number.isFinite(delta) || !Number.isInteger(delta) || delta === 0) {
      return;
    }
    setCart((prev) =>
      prev
        .map((item) => {
          const matches = item.product.id === productId && (item.variantId || '') === (variantId || '');
          if (!matches) return item;
          const authoritativeProduct = products.find((p) => p.id === productId) || item.product;
          const stock = resolveAvailableStock(authoritativeProduct, item.variantId);
          const maxQty = Number.isFinite(stock) && stock > 0 ? Math.floor(stock) : 0;
          const newQty = Math.min(item.quantity + delta, maxQty);
          return newQty > 0 ? { ...item, product: authoritativeProduct, quantity: newQty } : null;
        })
        .filter((it): it is CartItem => it !== null)
    );
  };

  const handleRemoveFromCart = (productId: string, variantId?: string) => {
    setCart((prev) =>
      prev.filter((item) => !(item.product.id === productId && (item.variantId || '') === (variantId || '')))
    );
    showToast('info', 'Fragancia eliminada de la bolsa');
  };

  const handleClearCart = () => {
    setCart([]);
  };

  // Admin Switcher Handler (Protected against unauthenticated and unauthorized access)
  const handleSwitchView = (view: 'store' | 'admin') => {
    if (view === 'admin') {
      if (!currentUser || !isUserAdmin(currentUser)) {
        setIsLoginModalOpen(true);
        return;
      }
    }
    setCurrentView(view);
  };

  const handleLoginSuccess = () => {
    setIsLoginModalOpen(false);
    setCurrentView('admin');
    showToast('success', 'Sesión autenticada', 'Acceso concedido al panel de control ADARA.');
  };

  const handleLogout = async () => {
    try {
      await logoutUser();
      setCurrentUser(null);
      setIsAdminLoggedIn(false);
      setCurrentView('store');
      showToast('info', 'Sesión finalizada', 'Has cerrado la sesión administrativa de forma segura.');
    } catch {
      showToast('warning', 'Error al cerrar sesión', 'No fue posible completar el cierre de sesión.');
    }
  };

  // Product CRUD Handlers
  const handleSaveProduct = (updatedProduct: Product) => {
    const syncedProduct = reconcileProductAvailabilityStatus(updatedProduct);
    setProducts((prev) => {
      const exists = prev.some((p) => p.id === syncedProduct.id);
      if (exists) {
        return prev.map((p) => (p.id === syncedProduct.id ? syncedProduct : p));
      }
      return [syncedProduct, ...prev];
    });
    showToast('success', 'Catálogo actualizado', `${syncedProduct.name} guardado correctamente.`);
  };

  const handleToggleProductStatus = (id: string) => {
    setProducts((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          if (p.status === 'paused' || p.status === 'draft') {
            return reconcileProductAvailabilityStatus({ ...p, status: 'active' });
          }
          return { ...p, status: 'paused' };
        }
        return p;
      })
    );
    showToast('info', 'Estado modificado');
  };

  const handleDeleteProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
    showToast('warning', 'Fragancia eliminada del catálogo');
  };

  // Stock Adjustment Handler (Centralizado vía orderInventoryService con soporte de variantes)
  const handleAdjustStock = (
    productId: string,
    delta: number,
    reason: string,
    variantId?: string
  ) => {
    const res = adjustManualStock(products, productId, delta, reason, currentUser?.uid || 'admin-local', variantId);
    if (!res.success) {
      showToast('warning', 'Error en inventario', res.error || 'No fue posible aplicar el ajuste.');
      return;
    }
    setProducts(res.updatedProducts);
    recordInventoryMovements(res.movements);
    showToast('success', 'Inventario actualizado', `Movimiento registrado: ${reason}`);
  };

  // Order Handlers con Integridad de Inventario (Fase 2.4A)
  // Devuelve el Order actualizado en éxito o null en fallo,
  // para que los componentes hijos puedan sincronizar su estado local
  // solo cuando la operación real tuvo éxito.
  const handleUpdateOrderStatus = (orderId: string, status: OrderStatus): Order | null => {
    const orderToUpdate = orders.find((ord) => ord.id === orderId);
    if (!orderToUpdate) return null;

    const res = transitionOrderStatus(products, orderToUpdate, status, currentUser?.uid || 'admin-local');
    if (!res.success) {
      showToast('warning', 'Error en pedido', res.error || 'No fue posible actualizar el estado.');
      return null;
    }

    setProducts(res.updatedProducts);
    recordInventoryMovements(res.movements);
    const finalOrder = res.updatedOrder || { ...orderToUpdate, orderStatus: status };
    setOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? finalOrder : ord))
    );

    if (status === 'cancelled') {
      if (res.movements.length > 0) {
        showToast('warning', 'Pedido cancelado', 'Se restituyó el inventario al catálogo.');
      } else {
        showToast('info', 'Pedido cancelado', 'Orden cancelada (sin movimiento de stock previo).');
      }
    } else if (res.movements.length > 0) {
      showToast('success', 'Pedido confirmado', 'Inventario descontado y reservado.');
    } else {
      showToast('success', 'Estado de orden actualizado');
    }

    return finalOrder;
  };

  const handleUpdatePaymentStatus = (orderId: string, status: PaymentStatus) => {
    setOrders((prev) =>
      prev.map((ord) => (ord.id === orderId ? { ...ord, paymentStatus: status } : ord))
    );
    showToast('success', 'Estado de pago actualizado');
  };

  // Manual Sale Completion Handler (Centralizado con validación y descuento único)
  // Devuelve true en éxito o false si fue rechazada por falta de stock
  const handleCompleteManualSale = (newOrder: Order): boolean => {
    const res = registerManualSale(products, newOrder, currentUser?.uid || 'admin-local');
    if (!res.success) {
      showToast('warning', 'Venta rechazada', res.error || 'Stock insuficiente para completar la venta.');
      return false;
    }

    setOrders((prev) => [res.updatedOrder || newOrder, ...prev]);
    setProducts(res.updatedProducts);
    recordInventoryMovements(res.movements);

    showToast(
      'success',
      'Venta Manual Confirmada',
      `Orden ${newOrder.reference} registrada para ${newOrder.customerName}.`
    );
    return true;
  };

  // Handler para pedidos iniciados desde WhatsApp en la tienda web
  const handleInitiateWhatsAppOrder = (newOrder: Order) => {
    setOrders((prev) => [newOrder, ...prev]);
    showToast(
      'info',
      'Pedido WhatsApp Registrado',
      `Referencia ${newOrder.reference} registrada en cola de atención.`
    );
  };

  return (
    <div className="adara-app-container" style={{ minHeight: '100vh', backgroundColor: 'var(--color-obsidian)' }}>
      {/* Custom Luxury Interactive Cursor */}
      <CustomCursor />

      {/* Toast Feedback */}
      <Toast toasts={toasts} onDismiss={handleDismissToast} />

      {/* Admin Login Gate Modal (Lazy-loaded on demand) */}
      {isLoginModalOpen && (
        <React.Suspense fallback={null}>
          <AdminLoginModal
            isOpen={isLoginModalOpen}
            onClose={() => setIsLoginModalOpen(false)}
            onLoginSuccess={handleLoginSuccess}
          />
        </React.Suspense>
      )}

      {/* Render Public Store or Admin Dashboard (Secured: requires authorized admin) */}
      {currentView === 'store' || !currentUser || !isUserAdmin(currentUser) ? (
        <main
          aria-hidden={isLoginModalOpen}
          style={{
            pointerEvents: isLoginModalOpen ? 'none' : 'auto',
            userSelect: isLoginModalOpen ? 'none' : 'auto'
          }}
        >
          {/* Public Store Navbar */}
          <StoreNavbar
            cartCount={cart.reduce((acc, it) => acc + it.quantity, 0)}
            onOpenCart={() => setIsCartOpen(true)}
            onSearchChange={setSearchQuery}
            searchQuery={searchQuery}
            activeSpecialty={activeSpecialty}
            onSelectSpecialty={handleOpenSpecialty}
            onNavigateHome={handleNavigateHome}
          />

          {/* Page transition wrapper entre Inicio y líneas dedicadas */}
          <div
            key={hasSwitchedRoute ? activeSpecialty ?? 'home' : 'initial-home'}
            className={hasSwitchedRoute ? 'adara-page-enter' : undefined}
          >
            {/* Hero Section (únicamente en página de inicio) */}
            {activeSpecialty === null && <StoreHero />}

            {/* Collection Section / Página dedicada por especialidad */}
            <StoreCollection
              products={products.filter((p) => p.status !== 'paused')}
              searchQuery={searchQuery}
              activeProductId={selectedProduct?.id ?? null}
              selectedSpecialty={activeSpecialty}
              onSelectSpecialty={handleOpenSpecialty}
              onBackToHome={handleNavigateHome}
              favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onSelectProduct={handleOpenProductDetail}
              onAddToCart={(product) => handleAddToCart(product, 1)}
            />
          </div>

          {/* Footer */}
          <StoreFooter
            activeSpecialty={activeSpecialty}
            onNavigateHome={handleNavigateHome}
            onOpenAdmin={() => handleSwitchView('admin')}
          />

          {/* Ventana periódica de compra reciente (superior derecha, cada 4 min por usuario) */}
          <RecentSaleAlert
            orders={orders}
            products={products.filter((p) => p.status !== 'paused')}
            isSpecialtyPage={activeSpecialty !== null}
            isSuspended={
              Boolean(selectedProduct) ||
              isCartOpen ||
              isFavoritesOpen ||
              isMobileSearchOpen ||
              isLoginModalOpen
            }
            onInspectProduct={(prod, variantId) => handleOpenProductDetail(prod, null, variantId)}
          />

          {/* Product Detail Modal */}
          <ProductDetailModal
            product={selectedProduct}
            originRect={selectedOriginRect}
            initialVariantId={selectedInitialVariantId}
            isFavorite={selectedProduct ? favoriteIds.includes(selectedProduct.id) : false}
            onToggleFavorite={handleToggleFavorite}
            onClose={handleCloseProductDetail}
            onAddToCart={handleAddToCart}
          />

          {/* Cart Drawer */}
          <CartDrawer
            isOpen={isCartOpen}
            onClose={() => setIsCartOpen(false)}
            items={cart}
            onUpdateQuantity={handleUpdateCartQuantity}
            onRemoveItem={handleRemoveFromCart}
            onClearCart={handleClearCart}
            onInitiateWhatsAppOrder={handleInitiateWhatsAppOrder}
          />

          {/* Favorites Drawer */}
          <FavoritesDrawer
            isOpen={isFavoritesOpen}
            onClose={() => setIsFavoritesOpen(false)}
            favorites={products.filter((p) => p.status !== 'paused' && favoriteIds.includes(p.id))}
            onRemoveFavorite={handleToggleFavorite}
            onInspectProduct={(prod, variantId) => handleOpenProductDetail(prod, null, variantId)}
            onAddToCart={handleAddToCart}
          />

          {/* Mobile Quick Search Overlay */}
          <MobileSearchOverlay
            isOpen={isMobileSearchOpen}
            onClose={() => setIsMobileSearchOpen(false)}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            products={products}
            favoriteIds={favoriteIds}
            onToggleFavorite={handleToggleFavorite}
            onInspectProduct={(prod) => handleOpenProductDetail(prod, null, null)}
          />

          {/* Mobile Fixed Bottom Action Dock (Inicio · Buscar · Favoritos · Carrito) */}
          <MobileBottomDock
            activeAction={
              isCartOpen
                ? 'cart'
                : isFavoritesOpen
                  ? 'favorites'
                  : isMobileSearchOpen
                    ? 'search'
                    : 'home'
            }
            favoriteCount={favoriteIds.length}
            cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
            isHidden={Boolean(selectedProduct)}
            onGoHome={handleDockGoHome}
            onOpenSearch={() => {
              setIsFavoritesOpen(false);
              setIsCartOpen(false);
              setIsMobileSearchOpen((prev) => !prev);
            }}
            onOpenFavorites={() => {
              setIsMobileSearchOpen(false);
              setIsCartOpen(false);
              setIsFavoritesOpen((prev) => !prev);
            }}
            onOpenCart={() => {
              setIsMobileSearchOpen(false);
              setIsFavoritesOpen(false);
              setIsCartOpen((prev) => !prev);
            }}
          />
        </main>
      ) : (
        /* Admin Control Room (Secured: requires authenticated & authorized currentUser) */
        <React.Suspense
          fallback={
            <div
              style={{
                minHeight: '100vh',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: '#090908',
                color: 'var(--color-ivory)',
                gap: '16px'
              }}
            >
              <div
                style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  border: '2px solid rgba(198, 161, 91, 0.2)',
                  borderTopColor: 'var(--color-gold)',
                  animation: 'spin 0.8s linear infinite'
                }}
              />
              <span
                style={{
                  fontSize: '11px',
                  letterSpacing: '0.2em',
                  textTransform: 'uppercase',
                  color: 'var(--color-gold)'
                }}
              >
                Cargando ADARA Control...
              </span>
            </div>
          }
        >
          <AdminLayout
            currentTab={adminTab}
            onTabChange={setAdminTab}
            selectedPeriod={selectedPeriod}
            onPeriodChange={setSelectedPeriod}
            onSwitchToStore={() => setCurrentView('store')}
            onLogout={handleLogout}
            adminEmail={currentUser?.email}
            products={products}
            orders={orders}
          >
            {adminTab === 'dashboard' && (
              <AdminDashboard
                orders={orders}
                products={products}
                selectedPeriod={selectedPeriod}
                onNavigateTab={setAdminTab}
              />
            )}

            {adminTab === 'products' && (
              <AdminProducts
                products={products}
                onSaveProduct={handleSaveProduct}
                onToggleStatus={handleToggleProductStatus}
                onDeleteProduct={handleDeleteProduct}
              />
            )}

            {adminTab === 'orders' && (
              <AdminOrders
                orders={orders}
                onUpdateOrderStatus={handleUpdateOrderStatus}
                onUpdatePaymentStatus={handleUpdatePaymentStatus}
              />
            )}

            {adminTab === 'manual-sale' && (
              <AdminManualSale
                products={products.filter((p) => p.status === 'active')}
                onCompleteSale={handleCompleteManualSale}
              />
            )}

            {adminTab === 'inventory' && (
              <AdminInventory
                products={products}
                onAdjustStock={handleAdjustStock}
              />
            )}

            {adminTab === 'reports' && (
              <AdminReports
                selectedPeriod={selectedPeriod}
                orders={orders}
                products={products}
                onNotify={showToast}
              />
            )}
          </AdminLayout>
        </React.Suspense>
      )}
    </div>
  );
};
