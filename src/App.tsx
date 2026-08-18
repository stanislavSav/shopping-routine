import { useCallback, useEffect, useState } from 'react';

import { loadProductBase } from './productBase';
import { navigate, useRoute } from './router';
import { useApp } from './state';
import type { ProductBase } from './types';

import { BrowseView } from './views/BrowseView';
import { ImportView } from './views/ImportView';
import { ListView } from './views/ListView';
import { SettingsView } from './views/SettingsView';
import { ShopView } from './views/ShopView';
import { StoresView } from './views/StoresView';

export function App() {
  const { t, list, shop } = useApp();
  const route = useRoute();

  const [base, setBase] = useState<ProductBase | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    loadProductBase().then(setBase, () => setFailed(true));
  }, []);

  useEffect(load, [load]);

  const openItems = shop === null ? 0 : shop.list.items.length - shop.bought.length;

  return (
    <div className="app">
      {base === null ? (
        <main className="content">
          <div className="empty">
            {failed ? (
              <>
                <p>{t('loadFailed')}</p>
                <button className="btn" onClick={load}>
                  {t('retry')}
                </button>
              </>
            ) : (
              <p>{t('loading')}</p>
            )}
          </div>
        </main>
      ) : (
        <Screen base={base} path={route.path} params={route.params} />
      )}

      <nav className="tabbar">
        <Tab
          glyph="🏬"
          label={t('navStores')}
          active={route.path === '/' || route.path.startsWith('/store/')}
          onClick={() => navigate('/')}
        />
        <Tab
          glyph="📝"
          label={t('navList')}
          active={route.path === '/list'}
          count={list.length}
          onClick={() => navigate('/list')}
        />
        <Tab
          glyph="🛒"
          label={t('navShop')}
          active={route.path === '/shop' || route.path === '/import'}
          count={openItems}
          onClick={() => navigate(shop === null ? '/import' : '/shop')}
        />
        <Tab
          glyph="⚙️"
          label={t('navSettings')}
          active={route.path === '/settings'}
          onClick={() => navigate('/settings')}
        />
      </nav>
    </div>
  );
}

interface ScreenProps {
  base: ProductBase;
  path: string;
  params: URLSearchParams;
}

function Screen({ base, path, params }: ScreenProps) {
  if (path.startsWith('/store/')) {
    return <BrowseView base={base} storeId={decodeURIComponent(path.slice('/store/'.length))} />;
  }
  switch (path) {
    case '/list':
      return <ListView base={base} />;
    case '/import':
      return <ImportView base={base} payload={params.get('d')} />;
    case '/shop':
      return <ShopView base={base} />;
    case '/settings':
      return <SettingsView base={base} />;
    default:
      return <StoresView base={base} />;
  }
}

interface TabProps {
  glyph: string;
  label: string;
  active: boolean;
  count?: number;
  onClick: () => void;
}

function Tab({ glyph, label, active, count, onClick }: TabProps) {
  return (
    <button className="tab" aria-current={active ? 'page' : undefined} onClick={onClick}>
      <span className="glyph" aria-hidden="true">
        {glyph}
      </span>
      {count !== undefined && count > 0 && <span className="count">{count}</span>}
      <span>{label}</span>
    </button>
  );
}
