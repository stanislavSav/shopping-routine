import { AppBar } from '../components/AppBar';
import { LANGS, LANG_NAMES } from '../i18n';
import { listStorage, shopStorage } from '../storage';
import { useApp } from '../state';
import type { ProductBase } from '../types';

export function SettingsView({ base }: { base: ProductBase }) {
  const { t, lang, setLang } = useApp();

  return (
    <>
      <AppBar title={t('settingsTitle')} />
      <main className="content">
        <h2 className="section-title">{t('language')}</h2>
        <div className="seg">
          {LANGS.map((code) => (
            <button key={code} aria-pressed={lang === code} onClick={() => setLang(code)}>
              {LANG_NAMES[code]}
            </button>
          ))}
        </div>

        <h2 className="section-title">{t('dataTitle')}</h2>
        <div className="card">
          <div className="kv">
            <span>{t('dataGeneratedAt')}</span>
            <span>{base.generatedAt}</span>
          </div>
          <div className="kv">
            <span>{t('dataProducts')}</span>
            <span>{base.products.length}</span>
          </div>
          <div className="kv">
            <span>{t('dataFromReceipts')}</span>
            <span>{base.products.filter((product) => product.purchaseCount > 0).length}</span>
          </div>
          <div className="kv">
            <span>{t('dataCatalogue')}</span>
            <span>{base.products.filter((product) => product.source === 'catalogue').length}</span>
          </div>
          <div className="kv">
            <span>{t('dataReceipts')}</span>
            <span>{base.analyzedReceipts.length}</span>
          </div>
        </div>
        {(base.catalogues ?? []).length > 0 && (
          <p className="hint">
            {t('dataCatalogueNote')} {base.catalogues?.[0]?.fetchedAt}
          </p>
        )}
        <div className="btn-row">
          <button className="btn" onClick={() => location.reload()}>
            {t('reloadData')}
          </button>
        </div>

        <h2 className="section-title">{t('installTitle')}</h2>
        <p className="hint" style={{ marginTop: 0 }}>
          {t('installHint')}
        </p>

        <h2 className="section-title">{t('resetTitle')}</h2>
        <div className="btn-row" style={{ marginTop: 0 }}>
          <button
            className="btn btn-danger"
            onClick={() => {
              if (!confirm(t('resetConfirm'))) return;
              listStorage.clear();
              shopStorage.clear();
              location.reload();
            }}
          >
            {t('resetLocal')}
          </button>
        </div>
      </main>
    </>
  );
}
