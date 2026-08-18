# 5. Encrypt the Product Base instead of authenticating

Date: 2026-08-18

## Status

Accepted. Amends [ADR-0001](./0001-static-pwa-with-product-base-in-git.md), which
accepted a public site and named this exact risk.

## Context

ADR-0001 closed with a warning: publishing the Product Base to a public GitHub
Pages site publishes the household's shopping habits. That warning came due.

Three facts constrain the fix:

1. Publishing a Pages site **privately** requires GitHub Enterprise Cloud and an
   organisation. It is not available on a personal or Pro account.
2. On GitHub Free, a repository that publishes Pages **must be public**. Pages
   from a private repository starts at GitHub Pro.
3. The repository held more than the Product Base. The raw receipt carries the
   card's last four digits, the transaction reference, the authorisation code,
   and every item with its price.

A real email whitelist was the first choice considered. Cloudflare Access offers
one for free, with a built-in one-time-PIN identity provider, but it requires
moving the hosting and it introduces a login redirect. The service worker cached
any document that returned 200, so an expired session would have cached the login
page **as the app shell**, and the failure would surface in the store.

## Decision

Keep the hosting on GitHub Pages, keep the repository public, and make the data
unreadable instead of the site unreachable.

- The Analyzer writes the plaintext Product Base to `data/products.json`, which
  is git-ignored and sits **outside `public/`**, so no build can copy the shopping
  history into `dist/`.
- An encrypt step writes `public/data/products.enc`: AES-GCM-256, key derived by
  PBKDF2-SHA256 with 600000 iterations, a fresh random salt and IV per run. The
  step decrypts its own output before writing, so a file that cannot be read back
  is never committed.
- The raw receipts are git-ignored. They stay on the Mac.
- The app asks for one shared passphrase, once per phone, and keeps the derived
  key in IndexedDB as a non-extractable `CryptoKey`. The passphrase itself is
  never stored. Nothing renders and no tab bar appears until the key decrypts the
  envelope.
- Sharing is unchanged. The share link and the JSON exports stay readable, and
  the link payload still travels in the URL fragment, so it never reaches a
  server.

One shared passphrase was chosen over one per person. Per-person keyslots were
designed and rejected as more machinery than two people in one household need.

## Consequences

Good:

- No hosting change, no third-party account, no monthly cost, and no login
  redirect to break the offline path. Verified: with the server stopped, all 158
  products and 127 thumbnails still load.
- AES-GCM authenticates, so a wrong passphrase fails to decrypt and needs no
  separate check.
- The threat the ADR-0001 warning described is gone. A visitor who finds the URL
  sees a passphrase field and nothing else.

Bad:

- The passphrase cannot be revoked for one person only. Changing it means
  re-encrypting and re-entering the passphrase on both phones.
- The raw receipts now live in exactly one place. Git is no longer their backup,
  so they need one elsewhere.
- The Product Base history in git is ciphertext. An old version can be restored
  but a diff cannot be read.
- An unlocked phone stays unlocked. There is no lock control, by choice, so a
  found and unlocked phone shows the list. Clearing website data for the site is
  the way to remove the key.
- Anyone who has the passphrase can read every future version of the file, since
  the ciphertext is public and permanent in git history. Changing the passphrase
  does not protect versions already published.
