/**
 * ADARA PARFUM — Base Arquitectónica de Persistencia en Base de Datos (Firestore + Respaldo Local)
 *
 * Implementa el patrón Repository definido en `src/types/firestore.ts` unificando la fuente de
 * verdad entre inventario, estado automático `active <-> sold-out`, bitácora inmutable de
 * movimientos y documentos de Cloud Firestore para una transición sin fricción cuando el backend esté listo.
 */

import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
  type Firestore
} from 'firebase/firestore';
import { Order, OrderStatus, PaymentStatus, Product } from '../types';
import {
  FirestoreProductDocument,
  IInventoryRepository,
  IOrderRepository,
  IProductRepository,
  InventoryMovement,
  validateProductData
} from '../types/firestore';
import { db, FIRESTORE_COLLECTIONS, isFirebaseConfigured } from '../lib/firebase';
import { readStorageJson, writeStorageJson } from '../lib/storage';
import {
  hydrateCatalogWithStandardVariants,
  reconcileProductAvailabilityStatus
} from './productCatalogService';
import { adjustManualStock, getColombiaNowString, transitionOrderStatus } from './orderInventoryService';

const PRODUCTS_STORAGE_KEY = 'adara_products_v2';
const ORDERS_STORAGE_KEY = 'adara_orders_v2';
const MOVEMENTS_STORAGE_KEY = 'adara_inventory_movements_v1';

function sanitizeSlug(raw: string): string {
  return (raw || 'adara-fragrance')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/**
 * Convierte un producto de la aplicación en un documento validado para `/products` en Cloud Firestore,
 * sincronizando existencias reales con `status: 'active' | 'sold-out'` y eliminando campos `undefined`.
 */
export function mapProductToFirestoreDoc(
  product: Product,
  adminUid = 'system'
): FirestoreProductDocument {
  const reconciled = reconcileProductAvailabilityStatus(product);
  const nowIso = new Date().toISOString();

  return {
    id: reconciled.id,
    code: reconciled.id.replace(/[^a-z0-9]/gi, '').toUpperCase().slice(0, 12) || 'ADARA',
    sku: `ADARA-${reconciled.id.toUpperCase()}`,
    name: reconciled.name,
    catalogName: `${reconciled.name}${reconciled.brand ? ` · ${reconciled.brand}` : ''}`,
    brand: reconciled.brand || 'ADARA PARFUM',
    gender: 'Unisex',
    family: reconciled.family || 'Oriental & Ámbar',
    category: reconciled.category ?? null,
    accords: Array.isArray(reconciled.accords) ? reconciled.accords : [],
    notesTop: Array.isArray(reconciled.notesTop) ? reconciled.notesTop : [],
    notesHeart: Array.isArray(reconciled.notesHeart) ? reconciled.notesHeart : [],
    notesBase: Array.isArray(reconciled.notesBase) ? reconciled.notesBase : [],
    slug: sanitizeSlug(reconciled.name),
    status: reconciled.status,
    featured: Boolean(reconciled.featured),
    priceCOP: reconciled.priceCOP,
    stock: reconciled.stock,
    threshold: typeof reconciled.threshold === 'number' ? reconciled.threshold : 3,
    volume: reconciled.volume ?? null,
    ...(reconciled.variants && reconciled.variants.length > 0 ? { variants: reconciled.variants } : {}),
    description: reconciled.description ?? null,
    image: reconciled.image ?? null,
    intensity: reconciled.intensity ?? null,
    updatedAt: nowIso,
    updatedBy: adminUid
  };
}

/**
 * Convierte un documento almacenado en `/products` de Cloud Firestore al modelo `Product`
 * usado por el showroom y el panel administrativo, garantizando consistencia de agotados.
 */
export function mapFirestoreDocToProduct(docData: FirestoreProductDocument): Product {
  return reconcileProductAvailabilityStatus({
    id: docData.id,
    name: docData.name,
    subtitle: null,
    brand: docData.brand,
    volume: docData.volume ?? null,
    priceCOP: docData.priceCOP ?? null,
    stock: typeof docData.stock === 'number' ? docData.stock : 0,
    threshold: docData.threshold,
    family: docData.family,
    category: docData.category ?? null,
    status: docData.status,
    description: docData.description ?? null,
    notesTop: Array.isArray(docData.notesTop) ? docData.notesTop : [],
    notesHeart: Array.isArray(docData.notesHeart) ? docData.notesHeart : [],
    notesBase: Array.isArray(docData.notesBase) ? docData.notesBase : [],
    accords: Array.isArray(docData.accords) ? docData.accords : [],
    image: docData.image ?? null,
    featured: Boolean(docData.featured),
    intensity: docData.intensity ?? null,
    ...(Array.isArray(docData.variants) && docData.variants.length > 0
      ? { variants: docData.variants }
      : {})
  });
}

class FirestoreProductRepository implements IProductRepository {
  constructor(private readonly firestore: Firestore) {}

  async getPublishedProducts(): Promise<FirestoreProductDocument[]> {
    const ref = collection(this.firestore, FIRESTORE_COLLECTIONS.products);
    const snap = await getDocs(query(ref, where('status', 'in', ['active', 'sold-out'])));
    return snap.docs.map((d) => mapProductToFirestoreDoc(mapFirestoreDocToProduct({ ...(d.data() as FirestoreProductDocument), id: d.id })));
  }

  async getAllProducts(): Promise<FirestoreProductDocument[]> {
    const ref = collection(this.firestore, FIRESTORE_COLLECTIONS.products);
    const snap = await getDocs(ref);
    return snap.docs.map((d) => ({ ...(d.data() as FirestoreProductDocument), id: d.id }));
  }

  async getProductById(id: string): Promise<FirestoreProductDocument | null> {
    const snap = await getDoc(doc(this.firestore, FIRESTORE_COLLECTIONS.products, id));
    return snap.exists() ? { ...(snap.data() as FirestoreProductDocument), id: snap.id } : null;
  }

  async saveProduct(product: FirestoreProductDocument, adminUid: string): Promise<void> {
    const normalized = mapProductToFirestoreDoc(mapFirestoreDocToProduct(product), adminUid);
    const validation = validateProductData(normalized);
    if (!validation.isValid) {
      throw new Error(validation.errors.join(' '));
    }
    await setDoc(doc(this.firestore, FIRESTORE_COLLECTIONS.products, normalized.id), normalized, {
      merge: true
    });
  }

  async toggleProductStatus(id: string, adminUid: string): Promise<void> {
    const existing = await this.getProductById(id);
    if (!existing) return;
    const baseProduct = mapFirestoreDocToProduct(existing);
    const toggled: Product = {
      ...baseProduct,
      status: baseProduct.status === 'paused' ? 'active' : 'paused'
    };
    await this.saveProduct(mapProductToFirestoreDoc(toggled, adminUid), adminUid);
  }

  async deleteProduct(id: string): Promise<void> {
    await deleteDoc(doc(this.firestore, FIRESTORE_COLLECTIONS.products, id));
  }
}

class FirestoreOrderRepository implements IOrderRepository {
  constructor(private readonly firestore: Firestore) {}

  async getAllOrders(): Promise<Order[]> {
    const ref = collection(this.firestore, FIRESTORE_COLLECTIONS.orders);
    const snap = await getDocs(query(ref, orderBy('date', 'desc')));
    return snap.docs.map((d) => ({ ...(d.data() as Order), id: d.id }));
  }

  async createOrder(order: Omit<Order, 'id'>): Promise<string> {
    const ref = doc(collection(this.firestore, FIRESTORE_COLLECTIONS.orders));
    await setDoc(ref, { ...order, id: ref.id });
    return ref.id;
  }

  async updateOrderStatus(orderId: string, status: OrderStatus, adminUid: string): Promise<void> {
    await runTransaction(this.firestore, async (tx) => {
      const orderRef = doc(this.firestore, FIRESTORE_COLLECTIONS.orders, orderId);
      const orderSnap = await tx.get(orderRef);
      if (!orderSnap.exists()) {
        throw new Error(`Pedido '${orderId}' no encontrado en Firestore.`);
      }
      const currentOrder = { ...(orderSnap.data() as Order), id: orderSnap.id };
      const prodSnaps = await Promise.all(
        currentOrder.items.map((it) =>
          tx.get(doc(this.firestore, FIRESTORE_COLLECTIONS.products, it.productId))
        )
      );
      const catalogSlice = prodSnaps
        .filter((snap) => snap.exists())
        .map((snap) => mapFirestoreDocToProduct({ ...(snap.data() as FirestoreProductDocument), id: snap.id }));

      const res = transitionOrderStatus(catalogSlice, currentOrder, status, adminUid);
      if (!res.success) {
        throw new Error(res.error || 'No fue posible actualizar la orden.');
      }

      for (const updatedProd of res.updatedProducts) {
        tx.set(
          doc(this.firestore, FIRESTORE_COLLECTIONS.products, updatedProd.id),
          mapProductToFirestoreDoc(updatedProd, adminUid),
          { merge: true }
        );
      }
      tx.set(orderRef, res.updatedOrder || { ...currentOrder, orderStatus: status }, { merge: true });
      for (const mov of res.movements) {
        tx.set(doc(this.firestore, FIRESTORE_COLLECTIONS.inventoryMovements, mov.id), mov);
      }
    });
  }

  async updatePaymentStatus(orderId: string, status: PaymentStatus): Promise<void> {
    await setDoc(
      doc(this.firestore, FIRESTORE_COLLECTIONS.orders, orderId),
      { paymentStatus: status },
      { merge: true }
    );
  }
}

class FirestoreInventoryRepository implements IInventoryRepository {
  constructor(private readonly firestore: Firestore) {}

  async adjustStock(
    productId: string,
    delta: number,
    reason: string,
    adminUid: string,
    variantId?: string
  ): Promise<void> {
    await runTransaction(this.firestore, async (tx) => {
      const prodRef = doc(this.firestore, FIRESTORE_COLLECTIONS.products, productId);
      const prodSnap = await tx.get(prodRef);
      if (!prodSnap.exists()) {
        throw new Error(`Fragancia '${productId}' no encontrada en Firestore.`);
      }

      const product = mapFirestoreDocToProduct({
        ...(prodSnap.data() as FirestoreProductDocument),
        id: prodSnap.id
      });
      const res = adjustManualStock([product], productId, delta, reason, adminUid, variantId);
      if (!res.success) {
        throw new Error(res.error || 'No fue posible ajustar el inventario.');
      }

      const updated = res.updatedProducts[0];
      tx.set(prodRef, mapProductToFirestoreDoc(updated, adminUid), { merge: true });
      for (const mov of res.movements) {
        tx.set(doc(this.firestore, FIRESTORE_COLLECTIONS.inventoryMovements, mov.id), {
          ...mov,
          ...(variantId ? { variantId } : {}),
          timestamp: mov.timestamp || getColombiaNowString()
        });
      }
    });
  }

  async getInventoryLogs(productId?: string): Promise<InventoryMovement[]> {
    const ref = collection(this.firestore, FIRESTORE_COLLECTIONS.inventoryMovements);
    const snap = productId
      ? await getDocs(query(ref, where('productId', '==', productId)))
      : await getDocs(ref);
    return snap.docs.map((d) => ({ ...(d.data() as InventoryMovement), id: d.id }));
  }
}

export interface CatalogDatabaseGateway {
  mode: 'firestore' | 'local-storage';
  isRemoteReady: boolean;
  products: IProductRepository;
  orders: IOrderRepository;
  inventory: IInventoryRepository;
}

function readLocalProducts(): Product[] {
  const list = readStorageJson<Product[]>(
    PRODUCTS_STORAGE_KEY,
    [],
    (val): val is Product[] => Array.isArray(val)
  );
  return hydrateCatalogWithStandardVariants(list);
}

/**
 * Factoría de acceso a datos que selecciona Cloud Firestore cuando las credenciales están
 * configuradas o conserva compatibilidad completa mediante `localStorage` durante prototipado local.
 */
export function createCatalogDatabaseGateway(): CatalogDatabaseGateway {
  if (isFirebaseConfigured && db) {
    return {
      mode: 'firestore',
      isRemoteReady: true,
      products: new FirestoreProductRepository(db),
      orders: new FirestoreOrderRepository(db),
      inventory: new FirestoreInventoryRepository(db)
    };
  }

  const localProductsRepo: IProductRepository = {
    async getPublishedProducts() {
      return readLocalProducts()
        .filter((p) => p.status === 'active' || p.status === 'sold-out')
        .map((p) => mapProductToFirestoreDoc(p));
    },
    async getAllProducts() {
      return readLocalProducts().map((p) => mapProductToFirestoreDoc(p));
    },
    async getProductById(id) {
      const found = readLocalProducts().find((p) => p.id === id);
      return found ? mapProductToFirestoreDoc(found) : null;
    },
    async saveProduct(product, adminUid) {
      const current = readLocalProducts();
      const mapped = mapFirestoreDocToProduct(mapProductToFirestoreDoc(mapFirestoreDocToProduct(product), adminUid));
      const exists = current.some((p) => p.id === mapped.id);
      const next = exists ? current.map((p) => (p.id === mapped.id ? mapped : p)) : [mapped, ...current];
      writeStorageJson(PRODUCTS_STORAGE_KEY, next);
    },
    async toggleProductStatus(id) {
      const current = readLocalProducts();
      const next = current.map((p) => {
        if (p.id !== id) return p;
        return p.status === 'paused'
          ? reconcileProductAvailabilityStatus({ ...p, status: 'active' })
          : { ...p, status: 'paused' as const };
      });
      writeStorageJson(PRODUCTS_STORAGE_KEY, next);
    },
    async deleteProduct(id) {
      const next = readLocalProducts().filter((p) => p.id !== id);
      writeStorageJson(PRODUCTS_STORAGE_KEY, next);
    }
  };

  const localOrdersRepo: IOrderRepository = {
    async getAllOrders() {
      return readStorageJson<Order[]>(ORDERS_STORAGE_KEY, [], (v): v is Order[] => Array.isArray(v));
    },
    async createOrder(order) {
      const id = `ord-${Date.now()}`;
      const existing = await localOrdersRepo.getAllOrders();
      writeStorageJson(ORDERS_STORAGE_KEY, [{ ...order, id }, ...existing]);
      return id;
    },
    async updateOrderStatus(orderId, status, adminUid) {
      const existing = await localOrdersRepo.getAllOrders();
      const target = existing.find((o) => o.id === orderId);
      if (!target) return;
      const products = readLocalProducts();
      const res = transitionOrderStatus(products, target, status, adminUid);
      if (!res.success) throw new Error(res.error || 'Error actualizando orden');
      writeStorageJson(PRODUCTS_STORAGE_KEY, res.updatedProducts);
      writeStorageJson(
        ORDERS_STORAGE_KEY,
        existing.map((o) => (o.id === orderId ? res.updatedOrder || o : o))
      );
      if (res.movements.length > 0) {
        const logs = await localInventoryRepo.getInventoryLogs();
        writeStorageJson(MOVEMENTS_STORAGE_KEY, [...res.movements, ...logs]);
      }
    },
    async updatePaymentStatus(orderId, status) {
      const existing = await localOrdersRepo.getAllOrders();
      writeStorageJson(
        ORDERS_STORAGE_KEY,
        existing.map((o) => (o.id === orderId ? { ...o, paymentStatus: status } : o))
      );
    }
  };

  const localInventoryRepo: IInventoryRepository = {
    async adjustStock(productId, delta, reason, adminUid) {
      const products = readLocalProducts();
      const res = adjustManualStock(products, productId, delta, reason, adminUid);
      if (!res.success) throw new Error(res.error || 'Error ajustando inventario');
      writeStorageJson(PRODUCTS_STORAGE_KEY, res.updatedProducts);
      if (res.movements.length > 0) {
        const logs = await localInventoryRepo.getInventoryLogs();
        writeStorageJson(MOVEMENTS_STORAGE_KEY, [...res.movements, ...logs]);
      }
    },
    async getInventoryLogs(productId) {
      const logs = readStorageJson<InventoryMovement[]>(
        MOVEMENTS_STORAGE_KEY,
        [],
        (v): v is InventoryMovement[] => Array.isArray(v)
      );
      return productId ? logs.filter((l) => l.productId === productId) : logs;
    }
  };

  return {
    mode: 'local-storage',
    isRemoteReady: false,
    products: localProductsRepo,
    orders: localOrdersRepo,
    inventory: localInventoryRepo
  };
}
