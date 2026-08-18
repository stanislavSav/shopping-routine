// Phone-local state. Three independent keys, each versioned by name.
//
// The Planning Phone writes `sr.list.v1`. The Shopping Phone writes
// `sr.shop.v1`. In the normal flow the two keys live on different phones, and
// nothing merges them: a Shared List is the only channel between the phones.

import type { ListItem, ShopSession } from './types';
import type { Lang } from './i18n';

const LIST_KEY = 'sr.list.v1';
const SHOP_KEY = 'sr.shop.v1';
const LANG_KEY = 'sr.lang.v1';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    // Private browsing, a full quota, or damaged JSON. Start from the fallback
    // instead of breaking the whole view.
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Nothing useful to do on a write failure. The view keeps working from
    // memory for the current session.
  }
}

export const listStorage = {
  load: (): ListItem[] => read<ListItem[]>(LIST_KEY, []),
  save: (items: ListItem[]) => write(LIST_KEY, items),
  clear: () => localStorage.removeItem(LIST_KEY),
};

export const shopStorage = {
  load: (): ShopSession | null => read<ShopSession | null>(SHOP_KEY, null),
  save: (session: ShopSession) => write(SHOP_KEY, session),
  clear: () => localStorage.removeItem(SHOP_KEY),
};

export const langStorage = {
  load: (): Lang => {
    const stored = read<string>(LANG_KEY, 'de');
    return stored === 'uk' ? 'uk' : 'de';
  },
  save: (lang: Lang) => write(LANG_KEY, lang),
};
