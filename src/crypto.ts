// Decrypt the Product Base in the browser.
//
// The site is public, but `data/products.enc` carries only ciphertext. The user
// types a shared passphrase once per phone. The derived key is then kept in
// IndexedDB as a non-extractable CryptoKey, so the passphrase itself is never
// stored anywhere on the device.
//
// The three KDF constants live in the envelope, not here, so a future change of
// the iteration count cannot lock out an existing file.

const DB_NAME = 'sr-keys';
const STORE_NAME = 'keys';
const KEY_ID = 'product-base';

export const ENVELOPE_FORMAT = 'shopping-routine.encrypted-product-base';

/**
 * Whether this origin can decrypt at all.
 *
 * A browser exposes SubtleCrypto only in a secure context, which means HTTPS or
 * localhost. Opening the app over `http://<lan-ip>:<port>` leaves
 * `crypto.subtle` undefined, so key derivation throws and every passphrase looks
 * wrong. The unlock screen checks this first and says so, instead of blaming the
 * passphrase.
 */
export const canDecrypt = (): boolean =>
  typeof crypto !== 'undefined' && typeof crypto.subtle !== 'undefined';

export interface Envelope {
  format: string;
  v: number;
  kdf: { name: string; hash: string; iterations: number; salt: string };
  cipher: { name: string; iv: string };
  ciphertext: string;
}

export function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.format === ENVELOPE_FORMAT &&
    typeof candidate.ciphertext === 'string' &&
    typeof candidate.kdf === 'object' &&
    candidate.kdf !== null
  );
}

const bytes = (base64: string) =>
  Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));

/** Derive the AES-GCM key. `extractable` is false, so the key cannot be read out. */
export async function deriveKey(passphrase: string, envelope: Envelope): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: bytes(envelope.kdf.salt) as BufferSource,
      iterations: envelope.kdf.iterations,
      hash: envelope.kdf.hash,
    },
    material,
    { name: 'AES-GCM', length: 256 },
    // Not extractable, so the key survives in IndexedDB without exposing bytes.
    false,
    ['decrypt'],
  );
}

/**
 * Decrypt an envelope.
 *
 * AES-GCM authenticates the ciphertext, so a wrong passphrase throws instead of
 * returning wrong data. No separate passphrase check is needed.
 */
export async function decryptEnvelope(envelope: Envelope, key: CryptoKey): Promise<unknown> {
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(envelope.cipher.iv) as BufferSource },
    key,
    bytes(envelope.ciphertext) as BufferSource,
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}

// --- key storage -------------------------------------------------------------

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('indexedDB.open failed'));
  });
}

function transact<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T | null>((resolve) => {
    openDatabase().then(
      (database) => {
        const request = run(database.transaction(STORE_NAME, mode).objectStore(STORE_NAME));
        request.onsuccess = () => resolve((request.result as T) ?? null);
        // A failure here only costs the user one passphrase entry.
        request.onerror = () => resolve(null);
      },
      () => resolve(null),
    );
  });
}

export const storeKey = (key: CryptoKey) =>
  transact('readwrite', (store) => store.put(key, KEY_ID) as unknown as IDBRequest<unknown>);

export const loadKey = () =>
  transact<CryptoKey>('readonly', (store) => store.get(KEY_ID) as IDBRequest<CryptoKey>);
