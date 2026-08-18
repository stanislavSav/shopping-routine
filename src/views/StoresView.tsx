import { AppBar } from '../components/AppBar';
import { StoreMark } from '../components/StoreMark';
import { productsOfStore } from '../productBase';
import { navigate } from '../router';
import { useApp } from '../state';
import type { ProductBase } from '../types';

/** Store selection. The Store is the top-level grouping of the Product Base. */
export function StoresView({ base }: { base: ProductBase }) {
  const { t } = useApp();

  return (
    <>
      <AppBar title={t('storesTitle')} />
      <main className="content">
        <div className="store-grid">
          {base.stores.map((store) => {
            const count = productsOfStore(base, store.id).length;
            return (
              <button
                key={store.id}
                className="store-card"
                onClick={() => navigate(`/store/${store.id}`)}
              >
                <StoreMark store={store} />
                <span>
                  <span className="name">{store.name}</span>
                  <br />
                  <span className="meta">
                    {count} {t('storeProducts')}
                  </span>
                </span>
                <span className="chev" aria-hidden="true">
                  ›
                </span>
              </button>
            );
          })}
        </div>
      </main>
    </>
  );
}
