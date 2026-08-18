import { useCallback, useEffect, useState } from 'react';

import { Icon, type IconName } from './components/Icon';
import { deriveKey, loadKey, storeKey, type Envelope } from './crypto';
import { fetchEnvelope, openProductBase } from './productBase';
import { navigate, useRoute } from './router';
import { useApp } from './state';
import type { ProductBase } from './types';
import { UnlockView } from './views/UnlockView';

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
  const [envelope, setEnvelope] = useState<Envelope | null>(null);
  const [failed, setFailed] = useState(false);

  // Startup: download the envelope, then try the key this phone already has. A
  // stored key that no longer decrypts means the passphrase changed, so the
  // unlock screen appears again.
  const load = useCallback(() => {
    setFailed(false);
    fetchEnvelope().then(
      async (downloaded) => {
        setEnvelope(downloaded);
        const stored = await loadKey();
        if (stored === null) return;
        try {
          setBase(await openProductBase(downloaded, stored));
        } catch {
          // Key no longer matches. Fall through to the unlock screen.
        }
      },
      () => setFailed(true),
    );
  }, []);

  useEffect(load, [load]);

  const unlock = useCallback(
    async (passphrase: string) => {
      if (envelope === null) return false;
      try {
        const key = await deriveKey(passphrase, envelope);
        const opened = await openProductBase(envelope, key);
        // Store only after a successful decrypt, so a wrong passphrase is never
        // remembered.
        await storeKey(key);
        setBase(opened);
        return true;
      } catch {
        return false;
      }
    },
    [envelope],
  );

  const openItems = shop === null ? 0 : shop.list.items.length - shop.bought.length;

  return (
    <div className="app">
      {base !== null ? (
        <Screen base={base} path={route.path} params={route.params} />
      ) : envelope !== null ? (
        <UnlockView onUnlock={unlock} />
      ) : (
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
      )}

      {/* No navigation while locked: every view needs the Product Base. */}
      {base !== null && (
      <nav className="tabbar">
        <Tab
          icon="stores"
          label={t('navStores')}
          active={route.path === '/' || route.path.startsWith('/store/')}
          onClick={() => navigate('/')}
        />
        <Tab
          icon="list"
          label={t('navList')}
          active={route.path === '/list'}
          count={list.length}
          onClick={() => navigate('/list')}
        />
        <Tab
          icon="cart"
          label={t('navShop')}
          active={route.path === '/shop' || route.path === '/import'}
          count={openItems}
          onClick={() => navigate(shop === null ? '/import' : '/shop')}
        />
        <Tab
          icon="more"
          label={t('navSettings')}
          active={route.path === '/settings'}
          onClick={() => navigate('/settings')}
        />
      </nav>
      )}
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
  icon: IconName;
  label: string;
  active: boolean;
  count?: number;
  onClick: () => void;
}

function Tab({ icon, label, active, count, onClick }: TabProps) {
  return (
    <button className="tab" aria-current={active ? 'page' : undefined} onClick={onClick}>
      <span className="glyph">
        <Icon name={icon} />
      </span>
      {count !== undefined && count > 0 && <span className="count">{count}</span>}
      <span>{label}</span>
    </button>
  );
}
