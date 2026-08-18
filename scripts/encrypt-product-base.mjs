#!/usr/bin/env node
//
// Encrypt the plaintext Product Base into the file the app downloads.
//
//   data/products.json         plaintext, git-ignored, never inside public/
//   public/data/products.enc   ciphertext, committed, served by GitHub Pages
//
// The plaintext deliberately lives outside `public/`, so no build can copy the
// shopping history into `dist/` by accident.
//
// The passphrase comes from the environment variable SHOPPING_PASSPHRASE, or
// from the git-ignored file `.passphrase`. The passphrase is never written into
// the output.
//
// The script decrypts its own output before finishing. A file that cannot be
// read back is never left behind.
//
// Usage:
//   node scripts/encrypt-product-base.mjs
//   SHOPPING_PASSPHRASE='...' node scripts/encrypt-product-base.mjs

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const PLAINTEXT = join(ROOT, 'data', 'products.json');
const CIPHERTEXT = join(ROOT, 'public', 'data', 'products.enc');
const PASSPHRASE_FILE = join(ROOT, '.passphrase');

// Keep these three values in step with src/crypto.ts.
export const FORMAT = 'shopping-routine.encrypted-product-base';
const ITERATIONS = 600000;
const IV_BYTES = 12;
const SALT_BYTES = 16;

main().catch((error) => {
  console.error(`\nEncryption failed: ${error.message}`);
  process.exit(1);
});

async function main() {
  if (!existsSync(PLAINTEXT)) {
    throw new Error(`${rel(PLAINTEXT)} is missing. Run \`npm run analyze\` first.`);
  }
  const passphrase = await readPassphrase();
  const plaintext = await readFile(PLAINTEXT, 'utf8');

  // The salt is reused across runs on purpose. The key is derived from
  // (passphrase, salt), and each phone stores that derived key. A fresh salt on
  // every run would change the key, so both phones would have to type the
  // passphrase again after every weekly update.
  //
  // Reusing the salt is safe here. A salt stops one precomputed table from
  // attacking many files; it does not need to change between versions of the
  // same file under the same passphrase.
  //
  // The IV is different: AES-GCM breaks badly if an IV repeats under one key, so
  // a fresh IV is generated on every run, without exception.
  const reused = await existingSalt();
  const reusedSalt = reused !== null;
  const salt = reused ?? crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const key = await deriveKey(passphrase, salt);

  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    key,
    new TextEncoder().encode(plaintext),
  );

  const envelope = {
    format: FORMAT,
    v: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITERATIONS, salt: b64(salt) },
    cipher: { name: 'AES-GCM', iv: b64(iv) },
    ciphertext: b64(new Uint8Array(ciphertext)),
  };

  await verifyRoundTrip(envelope, passphrase, plaintext);

  await mkdir(dirname(CIPHERTEXT), { recursive: true });
  await writeFile(CIPHERTEXT, `${JSON.stringify(envelope)}\n`, 'utf8');

  const base = JSON.parse(plaintext);
  console.log(`Encrypted ${base.products.length} Products with AES-GCM.`);
  console.log(`  salt ${reusedSalt ? 'reused, phones stay unlocked' : 'new, phones must unlock once'}`);
  console.log(`  ${rel(PLAINTEXT)}  ->  ${rel(CIPHERTEXT)}`);
  console.log('  round trip verified');
}

/** The salt of the current products.enc, so the derived key stays stable. */
async function existingSalt() {
  if (!existsSync(CIPHERTEXT)) return null;
  try {
    const envelope = JSON.parse(await readFile(CIPHERTEXT, 'utf8'));
    if (envelope?.kdf?.iterations !== ITERATIONS) return null;
    const salt = bytes(envelope.kdf.salt);
    return salt.length === SALT_BYTES ? salt : null;
  } catch {
    return null;
  }
}

async function readPassphrase() {
  const fromEnv = process.env.SHOPPING_PASSPHRASE;
  if (typeof fromEnv === 'string' && fromEnv.length > 0) return fromEnv;

  if (existsSync(PASSPHRASE_FILE)) {
    const fromFile = (await readFile(PASSPHRASE_FILE, 'utf8')).trim();
    if (fromFile.length > 0) return fromFile;
  }
  throw new Error(
    'No passphrase. Put the passphrase in the git-ignored file `.passphrase`, ' +
      'or set SHOPPING_PASSPHRASE.',
  );
}

async function deriveKey(passphrase, salt) {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Decrypt the envelope again and compare, so a broken file is never written. */
async function verifyRoundTrip(envelope, passphrase, expected) {
  const key = await deriveKey(passphrase, bytes(envelope.kdf.salt));
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: bytes(envelope.cipher.iv) },
    key,
    bytes(envelope.ciphertext),
  );
  if (new TextDecoder().decode(decrypted) !== expected) {
    throw new Error('Round trip mismatch. Output not written.');
  }
}

const b64 = (array) => Buffer.from(array).toString('base64');
const bytes = (text) => new Uint8Array(Buffer.from(text, 'base64'));
const rel = (path) => path.slice(ROOT.length + 1);
