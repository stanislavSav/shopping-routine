import { useMemo, useState } from 'react';

import { AppBar } from '../components/AppBar';
import {
  categoriesOfStore,
  formatPrice,
  formatQuantity,
  productsOfStore,
  sortByPopularity,
  storeOf,
} from '../productBase';
import { navigate } from '../router';
import { productItemKey } from '../sharedList';
import { useApp } from '../state';
import type { ProductBase } from '../types';

/** Fold umlauts and case, so "gurken" finds "Schweizer Gurken". */
const fold = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss');

export function BrowseView({ base, storeId }: { base: ProductBase; storeId: string }) {
  const { t, list, addProduct, addFreeText } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [boughtOnly, setBoughtOnly] = useState(false);
  const [ownName, setOwnName] = useState<string | null>(null);

  const store = storeOf(base, storeId);
  const categories = useMemo(() => categoriesOfStore(base, storeId), [base, storeId]);

  // Purchase Count decides the order. The search and the filters only filter;
  // none of them reorders the grid.
  const products = useMemo(() => {
    const folded = fold(query.trim());
    return sortByPopularity(productsOfStore(base, storeId)).filter((product) => {
      if (boughtOnly && product.purchaseCount === 0) return false;
      if (category !== null && (product.category ?? 'sonstiges') !== category) return false;
      if (folded.length === 0) return true;
      return fold(product.name).includes(folded) || fold(product.brand ?? '').includes(folded);
    });
  }, [base, storeId, query, category, boughtOnly]);

  const quantities = useMemo(
    () => new Map(list.map((item) => [item.key, item])),
    [list],
  );

  if (store === undefined) {
    return (
      <>
        <AppBar title={storeId} onBack={() => navigate('/')} />
        <main className="content">
          <div className="empty">
            <p>{t('storeEmpty')}</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <AppBar
        title={store.name}
        subtitle={`${productsOfStore(base, storeId).length} ${t('storeProducts')}`}
        onBack={() => navigate('/')}
      >
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('searchPlaceholder')}
          enterKeyHint="search"
        />
        {categories.length > 1 && (
          <div className="chips">
            <button
              className="chip"
              aria-pressed={category === null && !boughtOnly}
              onClick={() => {
                setCategory(null);
                setBoughtOnly(false);
              }}
            >
              {t('filterAll')}
            </button>
            {/* The Product Base mixes bought Products with offer Products. This
                chip narrows the grid to what the household actually buys. */}
            <button
              className="chip"
              aria-pressed={boughtOnly}
              onClick={() => setBoughtOnly(!boughtOnly)}
            >
              ★ {t('filterBought')}
            </button>
            {categories.map((entry) => (
              <button
                key={entry.id}
                className="chip"
                aria-pressed={category === entry.id}
                onClick={() => setCategory(category === entry.id ? null : entry.id)}
              >
                {entry.label}
              </button>
            ))}
          </div>
        )}
      </AppBar>

      <main className="content">
        {products.length === 0 ? (
          <div className="empty">
            <p>{t('storeEmpty')}</p>
          </div>
        ) : (
          <div className="product-grid">
            {products.map((product) => {
              const onList = quantities.get(productItemKey(product.store, product.artId));
              return (
                <button
                  key={product.artId}
                  className="product-card"
                  data-on-list={onList !== undefined}
                  onClick={() => addProduct(product)}
                >
                  {onList && (
                    <span className="qty-badge">
                      {formatQuantity(onList.quantity, onList.unit)}
                    </span>
                  )}
                  {product.thumb !== null && (
                    <span className="pthumb">
                      <img
                        src={`${import.meta.env.BASE_URL}${product.thumb}`}
                        alt=""
                        loading="lazy"
                        decoding="async"
                      />
                    </span>
                  )}
                  <span className="pname">{product.name}</span>
                  <span className="pmeta">
                    {/* A Catalogue Product has no purchase history, so a count of
                        zero would be noise. Show the count only when it exists. */}
                    {product.purchaseCount > 0 ? (
                      <span className="rank">{product.purchaseCount}×</span>
                    ) : (
                      <span />
                    )}
                    {product.lastUnitPrice !== null && (
                      <span>
                        {t('priceFrom')} {formatPrice(product.lastUnitPrice)}
                        {product.unit === 'kg' ? '/kg' : ''}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <div className="btn-row">
          {ownName === null ? (
            <button className="btn" onClick={() => setOwnName('')}>
              ＋ {t('addOwn')}
            </button>
          ) : (
            <div className="card" style={{ padding: 12 }}>
              <input
                type="text"
                autoFocus
                value={ownName}
                onChange={(event) => setOwnName(event.target.value)}
                placeholder={t('ownNamePlaceholder')}
                enterKeyHint="done"
                onKeyDown={(event) => {
                  if (event.key !== 'Enter') return;
                  addFreeText(storeId, ownName);
                  setOwnName(null);
                }}
              />
              <div className="btn-row">
                <button
                  className="btn btn-primary"
                  disabled={ownName.trim().length === 0}
                  onClick={() => {
                    addFreeText(storeId, ownName);
                    setOwnName(null);
                  }}
                >
                  {t('add')}
                </button>
                <button className="btn" onClick={() => setOwnName(null)}>
                  {t('cancel')}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </>
  );
}
