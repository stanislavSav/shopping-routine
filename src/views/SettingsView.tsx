import { AppBar } from '../components/AppBar';
import { SectionLabel } from '../components/SectionLabel';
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
        <SectionLabel index={1} title={t('language')} />
        <div className="seg">
          {LANGS.map((code) => (
            <button key={code} aria-pressed={lang === code} onClick={() => setLang(code)}>
              {LANG_NAMES[code]}
            </button>
          ))}
        </div>

        <SectionLabel index={2} title={t('dataTitle')} />
        <div className="card">
          <div className="kv">
            <span>{t('dataGeneratedAt')}</span>
            <span className="v">{base.generatedAt}</span>
          </div>
          <div className="kv">
            <span>{t('dataProducts')}</span>
            <span className="v">{base.products.length}</span>
          </div>
          <div className="kv">
            <span>{t('dataFromReceipts')}</span>
            <span className="v">{base.products.filter((product) => product.purchaseCount > 0).length}</span>
          </div>
          <div className="kv">
            <span>{t('dataCatalogue')}</span>
            <span className="v">{base.products.filter((product) => product.source === 'catalogue').length}</span>
          </div>
          <div className="kv">
            <span>{t('dataReceipts')}</span>
            <span className="v">{base.analyzedReceipts.length}</span>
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

        <SectionLabel index={3} title={t('installTitle')} />
        <p className="hint" style={{ marginTop: 0 }}>
          {t('installHint')}
        </p>

        <SectionLabel index={4} title={t('resetTitle')} />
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
