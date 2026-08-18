// Application state and the single React context the views read.
//
// Two independent pieces of state live here:
//
//   `list`  the Shopping List, written on the Planning Phone
//   `shop`  the imported Shared List with its bought state, on the Shopping Phone
//
// Nothing copies one into the other. Shopping Mode reads `shop` only, so a
// Shared List stays the only channel between the two phones.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import { DICTIONARIES, type Lang, type TranslationKey } from './i18n';
import { langStorage, listStorage, shopStorage } from './storage';
import { freeTextItemKey, productItemKey } from './sharedList';
import type { ListItem, Product, SharedList, ShopSession, Unit } from './types';

/** One extra tap adds this much. */
export const stepFor = (unit: Unit) => (unit === 'kg' ? 0.5 : 1);

const roundQuantity = (quantity: number, unit: Unit) =>
  unit === 'kg' ? Math.round(quantity * 10) / 10 : Math.round(quantity);

interface AppState {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: TranslationKey) => string;

  list: ListItem[];
  /**
   * First tap sets the Usual Quantity of the Product. Every further tap adds
   * one Step.
   */
  addProduct: (product: Product) => void;
  addFreeText: (storeId: string, name: string) => void;
  setQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearList: () => void;

  shop: ShopSession | null;
  importList: (list: SharedList) => void;
  toggleBought: (key: string) => void;
  finishShopping: () => void;
}

const AppContext = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(langStorage.load);
  const [list, setList] = useState<ListItem[]>(listStorage.load);
  const [shop, setShop] = useState<ShopSession | null>(shopStorage.load);

  useEffect(() => listStorage.save(list), [list]);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    langStorage.save(next);
    setLangState(next);
  }, []);

  const t = useCallback((key: TranslationKey) => DICTIONARIES[lang][key], [lang]);

  const addProduct = useCallback((product: Product) => {
    const key = productItemKey(product.store, product.artId);
    setList((current) => {
      const existing = current.find((item) => item.key === key);
      if (existing) {
        return current.map((item) =>
          item.key === key
            ? {
                ...item,
                quantity: roundQuantity(item.quantity + stepFor(item.unit), item.unit),
              }
            : item,
        );
      }
      return [
        ...current,
        {
          key,
          store: product.store,
          artId: product.artId,
          name: product.name,
          category: product.category,
          quantity: product.usualQuantity,
          unit: product.unit,
          unitPrice: product.lastUnitPrice,
        },
      ];
    });
  }, []);

  const addFreeText = useCallback((storeId: string, name: string) => {
    const trimmed = name.trim();
    if (trimmed.length === 0) return;
    setList((current) => [
      ...current,
      {
        key: freeTextItemKey(),
        store: storeId,
        artId: null,
        name: trimmed,
        // A Free-text Item has no Category, so the item lands in `sonstiges`.
        category: null,
        quantity: 1,
        unit: 'pc',
        unitPrice: null,
      },
    ]);
  }, []);

  const setQuantity = useCallback((key: string, quantity: number) => {
    setList((current) =>
      current.flatMap((item) => {
        if (item.key !== key) return [item];
        const next = roundQuantity(quantity, item.unit);
        return next <= 0 ? [] : [{ ...item, quantity: next }];
      }),
    );
  }, []);

  const removeItem = useCallback((key: string) => {
    setList((current) => current.filter((item) => item.key !== key));
  }, []);

  const clearList = useCallback(() => {
    setList([]);
    listStorage.clear();
  }, []);

  const importList = useCallback((imported: SharedList) => {
    const session: ShopSession = {
      list: imported,
      bought: [],
      importedAt: new Date().toISOString(),
    };
    shopStorage.save(session);
    setShop(session);
  }, []);

  const toggleBought = useCallback((key: string) => {
    setShop((current) => {
      if (current === null) return current;
      const bought = current.bought.includes(key)
        ? current.bought.filter((entry) => entry !== key)
        : [...current.bought, key];
      const next = { ...current, bought };
      shopStorage.save(next);
      return next;
    });
  }, []);

  const finishShopping = useCallback(() => {
    shopStorage.clear();
    setShop(null);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      lang,
      setLang,
      t,
      list,
      addProduct,
      addFreeText,
      setQuantity,
      removeItem,
      clearList,
      shop,
      importList,
      toggleBought,
      finishShopping,
    }),
    [
      lang,
      setLang,
      t,
      list,
      addProduct,
      addFreeText,
      setQuantity,
      removeItem,
      clearList,
      shop,
      importList,
      toggleBought,
      finishShopping,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppState {
  const state = useContext(AppContext);
  if (state === null) throw new Error('useApp must be used inside AppStateProvider');
  return state;
}
