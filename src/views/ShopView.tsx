import { useMemo, useState } from 'react';

import { AppBar } from '../components/AppBar';
import { formatQuantity, groupByStoreAndCategory } from '../productBase';
import { navigate } from '../router';
import { useApp } from '../state';
import type { ListItem, ProductBase } from '../types';

/**
 * Shopping Mode, on the Shopping Phone.
 *
 * The view shows the imported Shared List only. Tapping an item marks the item
 * as bought and hides the item from the open groups. The bought items stay
 * reachable in a collapsed group at the bottom, so a wrong tap is one tap to
 * undo.
 *
 * Marking an item as bought never changes Purchase Count. Only the Analyzer
 * changes Purchase Count, from the Receipts.
 */
export function ShopView({ base }: { base: ProductBase }) {
  const { t, shop, toggleBought, finishShopping } = useApp();
  const [showBought, setShowBought] = useState(false);

  const bought = useMemo(() => new Set(shop?.bought ?? []), [shop]);

  const groups = useMemo(
    () => groupByStoreAndCategory(base, shop?.list.items ?? []),
    [base, shop],
  );

  if (shop === null) {
    return (
      <>
        <AppBar title={t('shopTitle')} />
        <main className="content">
          <div className="empty">
            <p>
              {t('shopEmpty')}
              <br />
              {t('shopEmptyHint')}
            </p>
            <button className="btn btn-primary" onClick={() => navigate('/import')}>
              {t('goToImport')}
            </button>
          </div>
        </main>
      </>
    );
  }

  const total = shop.list.items.length;
  const done = bought.size;
  const boughtItems = shop.list.items.filter((item) => bought.has(item.key));

  return (
    <>
      <AppBar title={t('shopTitle')} subtitle={shop.list.title}>
        <div className="progress">
          <span>
            {t('open')} <span className="n">{total - done}</span>
          </span>
          <span className="bar">
            <span style={{ width: `${total === 0 ? 0 : (done / total) * 100}%` }} />
          </span>
          <span className="n">
            {done}/{total}
          </span>
        </div>
      </AppBar>

      <main className="content">
        {done === total ? (
          <div className="notice">{t('allBought')}</div>
        ) : (
          groups.map((group) => {
            const openGroups = group.groups
              .map((categoryGroup) => ({
                ...categoryGroup,
                items: categoryGroup.items.filter((item) => !bought.has(item.key)),
              }))
              .filter((categoryGroup) => categoryGroup.items.length > 0);

            if (openGroups.length === 0) return null;

            return (
              <section key={group.store.id}>
                <h2 className="store-head">
                  <span className="store-dot" style={{ background: group.store.color }} />
                  {group.store.name}
                  <span className="count">
                    {openGroups.reduce((sum, entry) => sum + entry.items.length, 0)}
                  </span>
                </h2>
                <div className="card">
                  {openGroups.map((categoryGroup) => (
                    <div key={categoryGroup.category.id}>
                      <div className="cat-head">{categoryGroup.category.label}</div>
                      {categoryGroup.items.map((item) => (
                        <ShopRow
                          key={item.key}
                          item={item}
                          bought={false}
                          onToggle={() => toggleBought(item.key)}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              </section>
            );
          })
        )}

        {boughtItems.length > 0 && (
          <>
            <div className="card" style={{ marginTop: 18 }}>
              <button className="collapse-head" onClick={() => setShowBought(!showBought)}>
                {t('bought')} ({boughtItems.length})
                <span className="chev" aria-hidden="true">
                  {showBought ? '⌃' : '⌄'}
                </span>
              </button>
              {showBought &&
                boughtItems.map((item) => (
                  <ShopRow
                    key={item.key}
                    item={item}
                    bought
                    onToggle={() => toggleBought(item.key)}
                  />
                ))}
            </div>
            <p className="hint">{t('undoHint')}</p>
          </>
        )}

        <div className="btn-row">
          <button
            className="btn btn-danger"
            onClick={() => {
              if (confirm(t('finishConfirm'))) {
                finishShopping();
                navigate('/import');
              }
            }}
          >
            {t('finish')}
          </button>
        </div>
      </main>
    </>
  );
}

interface ShopRowProps {
  item: ListItem;
  bought: boolean;
  onToggle: () => void;
}

function ShopRow({ item, bought, onToggle }: ShopRowProps) {
  return (
    <button className="shop-item" data-bought={bought} onClick={onToggle}>
      {/* A filled green circle with a check marks a bought item. */}
      <span className="box" aria-hidden="true">
        ✓
      </span>
      <span className="sname">{item.name}</span>
      <span className="sqty">{formatQuantity(item.quantity, item.unit)}</span>
    </button>
  );
}
