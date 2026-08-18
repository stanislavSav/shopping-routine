// Load the Product Base and derive the orders the views need.
//
// The served file is encrypted, so loading takes two steps: download the
// envelope, then decrypt the envelope with the key derived from the passphrase.
// The two steps are separate because the envelope is needed to derive the key:
// the envelope carries the salt and the iteration count.

import { decryptEnvelope, isEnvelope, type Envelope } from './crypto';
import type { Category, ListItem, Product, ProductBase, Store } from './types';

const FALLBACK_CATEGORY = 'sonstiges';

/** Download the encrypted Product Base. Does not decrypt. */
export async function fetchEnvelope(): Promise<Envelope> {
  // `no-cache` forces a revalidation against the server. The service worker
  // still answers from its cache when the phone is offline.
  const response = await fetch(`${import.meta.env.BASE_URL}data/products.enc`, {
    cache: 'no-cache',
  });
  if (!response.ok) throw new Error(`products.enc responded ${response.status}`);

  const envelope = await response.json();
  if (!isEnvelope(envelope)) throw new Error('products.enc is not a known envelope');
  return envelope;
}

/** Decrypt an envelope into the Product Base. Throws on a wrong key. */
export async function openProductBase(
  envelope: Envelope,
  key: CryptoKey,
): Promise<ProductBase> {
  return (await decryptEnvelope(envelope, key)) as ProductBase;
}

/**
 * Rank order of the browse grid: Purchase Count first, then the most recent
 * Receipt, then the name. Nothing on the phone influences the order.
 */
export function sortByPopularity(products: Product[]): Product[] {
  return [...products].sort(
    (a, b) =>
      b.purchaseCount - a.purchaseCount ||
      (b.lastPurchasedAt ?? '').localeCompare(a.lastPurchasedAt ?? '') ||
      a.name.localeCompare(b.name, 'de'),
  );
}

export function storeOf(base: ProductBase, storeId: string): Store | undefined {
  return base.stores.find((store) => store.id === storeId);
}

export function productsOfStore(base: ProductBase, storeId: string): Product[] {
  return base.products.filter((product) => product.store === storeId);
}

export function categoryOf(base: ProductBase, categoryId: string | null): Category {
  const id = categoryId ?? FALLBACK_CATEGORY;
  return (
    base.categories.find((category) => category.id === id) ?? {
      id,
      label: id,
      order: 0,
    }
  );
}

/** Categories that hold at least one Product of the Store, in walk order. */
export function categoriesOfStore(base: ProductBase, storeId: string): Category[] {
  const used = new Set(
    productsOfStore(base, storeId).map((product) => product.category ?? FALLBACK_CATEGORY),
  );
  return base.categories
    .filter((category) => used.has(category.id))
    .sort((a, b) => a.order - b.order);
}

export interface CategoryGroup {
  category: Category;
  items: ListItem[];
}

export interface StoreGroup {
  store: Store;
  groups: CategoryGroup[];
  itemCount: number;
}

/**
 * Group List Items by Store, then by Category in walk order.
 *
 * The `sonstiges` Category carries order 0, so Free-text Items and Products
 * without a Category appear first inside their Store.
 */
export function groupByStoreAndCategory(base: ProductBase, items: ListItem[]): StoreGroup[] {
  const byStore = new Map<string, ListItem[]>();
  for (const item of items) {
    const existing = byStore.get(item.store);
    if (existing) existing.push(item);
    else byStore.set(item.store, [item]);
  }

  const storeOrder = base.stores.map((store) => store.id);

  return [...byStore.entries()]
    .sort(([a], [b]) => storeOrder.indexOf(a) - storeOrder.indexOf(b))
    .map(([storeId, storeItems]) => {
      const byCategory = new Map<string, ListItem[]>();
      for (const item of storeItems) {
        const id = item.category ?? FALLBACK_CATEGORY;
        const existing = byCategory.get(id);
        if (existing) existing.push(item);
        else byCategory.set(id, [item]);
      }

      const groups = [...byCategory.entries()]
        .map(([categoryId, categoryItems]) => ({
          category: categoryOf(base, categoryId),
          items: [...categoryItems].sort((a, b) => a.name.localeCompare(b.name, 'de')),
        }))
        .sort((a, b) => a.category.order - b.category.order);

      return {
        store:
          storeOf(base, storeId) ??
          ({ id: storeId, name: storeId, logo: null, color: '#64748b', receiptFormat: '' } as Store),
        groups,
        itemCount: storeItems.length,
      };
    });
}

/** Sum of quantity times Last Price. Items without a price contribute nothing. */
export function estimatedTotal(items: ListItem[]): number {
  return items.reduce(
    (sum, item) => sum + (item.unitPrice === null ? 0 : item.unitPrice * item.quantity),
    0,
  );
}

export function formatQuantity(quantity: number, unit: string): string {
  if (unit === 'kg') return `${quantity.toFixed(1).replace(/\.0$/, '')} kg`;
  return `${quantity}×`;
}

export const formatPrice = (value: number) => value.toFixed(2);
