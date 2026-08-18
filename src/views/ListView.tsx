import { useMemo, useState } from 'react';

import { AppBar } from '../components/AppBar';
import { SectionLabel } from '../components/SectionLabel';
import { estimatedTotals, formatPrice, groupByStoreAndCategory } from '../productBase';
import {
  buildSharedList,
  encodeSharedList,
  shareMessage,
  sharedListJson,
} from '../sharedList';
import { stepFor, useApp } from '../state';
import type { ListItem, ProductBase } from '../types';

/**
 * The Shopping List, on the Planning Phone.
 *
 * The list is grouped by Store and by Category, the same order Shopping Mode
 * uses, so the planner sees the list the shopper will see.
 */
export function ListView({ base }: { base: ProductBase }) {
  const { t, list, setQuantity, removeItem, clearList } = useApp();

  const groups = useMemo(() => groupByStoreAndCategory(base, list), [base, list]);
  const totals = estimatedTotals(base, list);

  if (list.length === 0) {
    return (
      <>
        <AppBar title={t('listTitle')} />
        <main className="content">
          <div className="empty">
            <p>{t('listEmpty')}</p>
          </div>
        </main>
      </>
    );
  }

  return (
    <>
      <AppBar title={t('listTitle')} subtitle={`${list.length} ${t('listCount')}`} />
      <main className="content">
        {groups.map((group) => (
          <section key={group.store.id}>
            <h2 className="store-head">
              <span className="store-dot" style={{ background: group.store.color }} />
              {group.store.name}
              <span className="count">{group.itemCount}</span>
            </h2>
            <div className="card">
              {group.groups.map((categoryGroup) => (
                <div key={categoryGroup.category.id}>
                  <div className="cat-head">{categoryGroup.category.label}</div>
                  {categoryGroup.items.map((item) => (
                    <ItemRow
                      key={item.key}
                      item={item}
                      onQuantity={(quantity) => setQuantity(item.key, quantity)}
                      onRemove={() => removeItem(item.key)}
                      removeLabel={t('remove')}
                      ownLabel={t('ownItem')}
                    />
                  ))}
                </div>
              ))}
            </div>
          </section>
        ))}

        <div className="card" style={{ marginTop: 18 }}>
          {totals.map((entry) => (
            <div className="totals" key={entry.currency}>
              <span className="label">{t('estimated')}</span>
              <span className="sum">
                {formatPrice(entry.total)} {entry.currency}
              </span>
            </div>
          ))}
          <p className="hint" style={{ padding: '0 12px 12px', margin: 0 }}>
            {t('priceNote')}
          </p>
        </div>

        <ShareBlock items={list} />

        <div className="btn-row">
          <button
            className="btn btn-danger"
            onClick={() => {
              if (confirm(t('clearListConfirm'))) clearList();
            }}
          >
            {t('clearList')}
          </button>
        </div>
      </main>
    </>
  );
}

interface ItemRowProps {
  item: ListItem;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
  removeLabel: string;
  ownLabel: string;
}

function ItemRow({ item, onQuantity, onRemove, removeLabel, ownLabel }: ItemRowProps) {
  const step = stepFor(item.unit);
  const shown = item.unit === 'kg' ? `${item.quantity.toFixed(1)} kg` : `${item.quantity}`;

  return (
    <div className="row">
      <span className="rname">
        {item.name}
        {item.artId === null && (
          <>
            <br />
            <span className="rsub">{ownLabel}</span>
          </>
        )}
      </span>
      <span className="stepper">
        <button onClick={() => onQuantity(item.quantity - step)} aria-label="−">
          −
        </button>
        <span className="value">{shown}</span>
        <button onClick={() => onQuantity(item.quantity + step)} aria-label="+">
          ＋
        </button>
      </span>
      <button className="icon-btn" onClick={onRemove} aria-label={removeLabel}>
        ✕
      </button>
    </div>
  );
}

/**
 * The two share outputs.
 *
 * A link is deliberately absent. On iOS a link cannot open an installed web app,
 * and the app's storage is isolated from Safari, so a list imported through a link
 * never reaches the home-screen app. Copying a code and pasting it into the Import
 * view is the only handoff that does.
 */
function ShareBlock({ items }: { items: ListItem[] }) {
  const { t } = useApp();
  const [notice, setNotice] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  const flash = (message: string, isError = false) => {
    setFailed(isError);
    setNotice(message);
    setTimeout(() => setNotice(null), 2500);
  };

  const build = () => buildSharedList(items, new Date().toISOString().slice(0, 10));

  const onCopyCode = async () => {
    const list = build();
    const message = shareMessage(list, await encodeSharedList(list), t('listCount'));
    try {
      await navigator.clipboard.writeText(message);
      flash(t('copied'));
    } catch {
      flash(t('shareFailed'), true);
    }
  };

  const onShareFile = async () => {
    const list = build();
    const file = new File([sharedListJson(list)], `${list.title}-einkaufsliste.json`, {
      type: 'application/json',
    });

    if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({ files: [file], title: t('listTitle') });
        return;
      } catch (error) {
        // A cancelled share sheet throws AbortError. Stay silent for that.
        if (error instanceof Error && error.name === 'AbortError') return;
      }
    }
    flash(t('shareFailed'), true);
  };

  return (
    <>
      <SectionLabel title={t('shareTitle')} />
      {notice !== null && (
        <div className={failed ? 'notice notice-error' : 'notice'}>{notice}</div>
      )}
      <div className="btn-row" style={{ marginTop: 0 }}>
        <button className="btn btn-primary" onClick={onCopyCode}>
          {t('copyCode')}
        </button>
        <button className="btn" onClick={onShareFile}>
          {t('shareFile')}
        </button>
      </div>
      <p className="hint">{t('shareHint')}</p>
    </>
  );
}
