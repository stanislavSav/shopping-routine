import { useState } from "react";

import { AppBar } from "../components/AppBar";
import { canDecrypt } from "../crypto";
import { useApp } from "../state";

/**
 * The passphrase screen.
 *
 * The site is public, so this screen is the only thing an uninvited visitor
 * sees. AES-GCM authenticates the ciphertext, so a wrong passphrase fails to
 * decrypt and needs no separate check.
 */
export function UnlockView({
  onUnlock,
}: {
  onUnlock: (passphrase: string) => Promise<boolean>;
}) {
  const { t } = useApp();
  const [passphrase, setPassphrase] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  // No point offering the field if the platform cannot decrypt.
  const usable = canDecrypt();

  const submit = async () => {
    if (passphrase.length === 0 || busy) return;
    setBusy(true);
    setFailed(false);
    // Deriving the key runs 600000 PBKDF2 rounds, which takes a moment on a
    // phone. The button reports that instead of appearing dead.
    const opened = await onUnlock(passphrase);
    if (!opened) {
      setFailed(true);
      setPassphrase("");
    }
    setBusy(false);
  };

  return (
    <>
      <AppBar title={t('appName')} />
      <main className="content">
        <div className="unlock">
          <p className="lead">{t('appName')}</p>

          {!usable ? (
            <>
              <div className="notice notice-error">{t('insecureTitle')}</div>
              <p className="hint" style={{ marginTop: 0 }}>
                {t('insecureHint')}
              </p>
              <p className="hint num">{location.origin}</p>
            </>
          ) : (
            <>
              <p className="hint" style={{ marginTop: 0 }}>
                {t('unlockHint')}
              </p>
              {failed && (
                <div className="notice notice-error">{t('unlockFailed')}</div>
              )}
              <input
                type="password"
                autoFocus
                value={passphrase}
                onChange={(event) => setPassphrase(event.target.value)}
                placeholder={t('unlockPlaceholder')}
                autoComplete="current-password"
                enterKeyHint="go"
                onKeyDown={(event) => {
                  if (event.key === 'Enter') submit();
                }}
              />
              <div className="btn-row">
                <button
                  className="btn btn-primary"
                  disabled={passphrase.length === 0 || busy}
                  onClick={submit}
                >
                  {busy ? t('unlocking') : t('unlock')}
                </button>
              </div>
              <p className="hint">{t('unlockOncePerPhone')}</p>
            </>
          )}
        </div>
      </main>
    </>
  );
}
