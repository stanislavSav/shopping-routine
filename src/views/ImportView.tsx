import { useEffect, useState } from 'react';

import { AppBar } from '../components/AppBar';
import { SectionLabel } from '../components/SectionLabel';
import { groupByStoreAndCategory } from '../productBase';
import { navigate, replaceRoute } from '../router';
import { readSharedListInput, readSharedListPayload } from '../sharedList';
import { useApp } from '../state';
import type { ProductBase, SharedList } from '../types';

/**
 * Import view, on the Shopping Phone.
 *
 * The view reads a Shared List from three inputs: the `d` payload of a share
 * link, the clipboard, or pasted text. The import replaces the open Shopping
 * Mode session, so the view warns first when a session exists.
 */
export function ImportView({ base, payload }: { base: ProductBase; payload: string | null }) {
  const { t, shop, importList } = useApp();

  const [text, setText] = useState('');
  const [candidate, setCandidate] = useState<SharedList | null>(null);
  const [error, setError] = useState<string | null>(null);

  // A share link carries the list in the fragment. Read the payload, then drop
  // the payload out of the address bar: the fragment is long, and it would stay
  // in the browser history.
  useEffect(() => {
    if (payload === null) return;
    let cancelled = false;

    readSharedListPayload(payload).then((list) => {
      if (cancelled) return;
      if (list === null) setError(t('importInvalid'));
      else setCandidate(list);
      replaceRoute('/import');
    });

    return () => {
      cancelled = true;
    };
  }, [payload, t]);

  const read = async (input: string) => {
    setError(null);
    const list = await readSharedListInput(input);
    if (list === null) {
      setError(t('importInvalid'));
      return;
    }
    setCandidate(list);
  };

  const fromClipboard = async () => {
    try {
      const clipboardText = await navigator.clipboard.readText();
      setText(clipboardText);
      await read(clipboardText);
    } catch {
      setError(t('clipboardFailed'));
    }
  };

  return (
    <>
      <AppBar title={t('importTitle')} />
      <main className="content">
        {error !== null && <div className="notice notice-error">{error}</div>}

        {candidate === null ? (
          <>
            <p className="hint" style={{ marginTop: 0 }}>
              {t('importHint')}
            </p>
            <div className="btn-row">
              <button className="btn btn-primary" onClick={fromClipboard}>
                {t('importFromClipboard')}
              </button>
            </div>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              placeholder={t('importPastePlaceholder')}
              spellCheck={false}
              style={{ marginTop: 12 }}
            />
            <div className="btn-row">
              <button
                className="btn"
                disabled={text.trim().length === 0}
                onClick={() => read(text)}
              >
                {t('importRead')}
              </button>
            </div>
          </>
        ) : (
          <Preview
            base={base}
            list={candidate}
            replaces={shop !== null}
            onConfirm={() => {
              importList(candidate);
              navigate('/shop');
            }}
            onCancel={() => {
              setCandidate(null);
              setText('');
            }}
          />
        )}
      </main>
    </>
  );
}

interface PreviewProps {
  base: ProductBase;
  list: SharedList;
  replaces: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

function Preview({ base, list, replaces, onConfirm, onCancel }: PreviewProps) {
  const { t } = useApp();
  const groups = groupByStoreAndCategory(base, list.items);

  return (
    <>
      {replaces && <div className="notice">{t('importReplaces')}</div>}
      <SectionLabel title={t('importPreview')} />
      <div className="card">
        <div className="kv">
          <span>{list.title || list.id}</span>
          <span className="v">
            {list.items.length} {t('listCount')}
          </span>
        </div>
        {groups.map((group) => (
          <div className="kv" key={group.store.id}>
            <span>{group.store.name}</span>
            <span className="v">{group.itemCount}</span>
          </div>
        ))}
      </div>
      <div className="btn-row">
        <button className="btn btn-primary" onClick={onConfirm}>
          {t('importConfirm')}
        </button>
        <button className="btn" onClick={onCancel}>
          {t('cancel')}
        </button>
      </div>
    </>
  );
}
