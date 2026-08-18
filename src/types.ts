export type Unit = 'pc' | 'kg';

export interface Store {
  id: string;
  name: string;
  logo: string | null;
  color: string;
  /** ISO currency code of the Store's prices, for example `CHF` or `EUR`. */
  currency: string;
  receiptFormat: string;
}

export interface Category {
  id: string;
  /** Always German. A Category label belongs to the Store taxonomy. */
  label: string;
  /** Walk order through the Store. Lower comes first. */
  order: number;
}

/**
 * Where a Product comes from.
 *
 * - `receipt`   the Product appears on at least one Receipt. Purchase Count > 0.
 * - `catalogue` the Product comes from the lidl.ch offer list. Purchase Count 0.
 *               A Catalogue Product exists so an item can go on the Shopping
 *               List before the item ever appears on a Receipt.
 */
export type ProductSource = 'receipt' | 'catalogue';

export interface Product {
  store: string;
  artId: string;
  name: string;
  category: string | null;
  source: ProductSource;
  brand: string | null;
  /** Path under the app base, or null. */
  thumb: string | null;
  /** Number of Receipts containing the Product. The rank key. */
  purchaseCount: number;
  lastPurchasedAt: string | null;
  usualQuantity: number;
  unit: Unit;
  lastUnitPrice: number | null;
  receipts: string[];
}

export interface AnalyzedReceipt {
  id: string;
  store: string;
  date: string;
  branch: { name: string; number: string } | null;
  itemCount: number;
  total: number | null;
  currency: string;
}

export interface CatalogueInfo {
  store: string;
  fetchedAt: string | null;
  productCount: number;
  note: string | null;
}

export interface ProductBase {
  schemaVersion: number;
  generatedAt: string;
  analyzedReceipts: AnalyzedReceipt[];
  catalogues?: CatalogueInfo[];
  stores: Store[];
  categories: Category[];
  products: Product[];
}

/**
 * One entry of a Shopping List.
 *
 * `artId === null` marks a Free-text Item: a name the user typed, with no
 * Article ID and no Purchase Count.
 */
export interface ListItem {
  /** Stable key inside one list. Survives sharing, so bought state can use it. */
  key: string;
  store: string;
  artId: string | null;
  name: string;
  category: string | null;
  quantity: number;
  unit: Unit;
  unitPrice: number | null;
}

export const SHARED_LIST_TYPE = 'shopping-routine.shared-list';

/** A Shopping List encoded for transfer between the two phones. */
export interface SharedList {
  type: typeof SHARED_LIST_TYPE;
  schemaVersion: 1;
  id: string;
  createdAt: string;
  title: string;
  items: ListItem[];
}

/** The imported Shared List plus the bought state, held on the Shopping Phone. */
export interface ShopSession {
  list: SharedList;
  /** Keys of List Items already bought. */
  bought: string[];
  importedAt: string;
}
