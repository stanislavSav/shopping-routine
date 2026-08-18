# Einkaufsroutine

An installable shopping list app for the iPhone home screen. The browse grid
ranks products by how often the household actually bought them, counted from the
Lidl Plus receipts.

- **Planning Phone** browses the ranked products, taps items onto a Shopping
  List, and copies a share code.
- **Shopping Phone** pastes the code, then runs Shopping Mode: tap an item to mark
  it bought, and the item disappears.

The handoff is a copied code, not a link, because **a link cannot open an
installed web app on iOS**: the system has no URL capture for web apps, and an
installed app's storage is isolated from Safari, so a list imported in Safari is
invisible to the home-screen app. See
[ADR-0008](./docs/adr/0008-share-a-code-instead-of-a-link.md).

```
Her phone:  Liste -> Code kopieren -> send in any messenger
Your phone: copy the message -> open the app from the home screen
            -> Einkaufen -> Aus Zwischenablage einfügen -> Liste übernehmen
```
- **Analyzer** reads new receipts, updates the ranking, and you commit the result.

Read [CONTEXT.md](./CONTEXT.md) for the vocabulary and
[docs/adr/](./docs/adr/) for the design decisions.

## Design

The interface follows the visual language of
[beautifului.dev](https://www.beautifului.dev/): near-monochrome palette, hairline
borders, a 10 px radius, Inter with tight tracking, and JetBrains Mono with
tabular numerals for every number. Both fonts are self-hosted in `public/fonts`
(80 kB, latin subset) so the app works offline and fetches nothing from a font CDN.

Two things were changed on purpose rather than copied:

- **Contrast.** The reference muted grey measures 2.72:1, which is too faint to
  read under shop lighting. It is lifted until it passes WCAG AA.
- **Touch sizes.** The reference is a desktop documentation site. Here every tap
  target is at least 44 px and every input is 16 px, because iOS zooms the
  viewport on smaller inputs.

[ADR-0007](./docs/adr/0007-design-system-adapted-from-beautifului-dev.md) records
which patterns were taken and which were not.

## Requirements

- Node 20 or newer
- Python 3 and `sips`, for the app icons and the thumbnail shrink (both ship with
  macOS)

## Install and run locally

```
npm install
npm run dev        # http://localhost:5173/shopping-routine/
npm run preview    # the built app, with the service worker active
```

Both servers listen on every interface and print a LAN address such as
`http://192.168.1.20:5173/shopping-routine/`.

### Testing on the phone

**A LAN address does not work for this app.** The page loads, but nothing can be
decrypted, and every passphrase is rejected. The reason is the browser, not the
network:

| Feature                  | `localhost` | `https://` | `http://<lan-ip>` |
| ------------------------ | ----------- | ---------- | ----------------- |
| `crypto.subtle`          | yes         | yes        | **no**            |
| Service worker, offline  | yes         | yes        | **no**            |
| Add to Home Screen       | no          | yes        | no                |

A browser exposes Web Crypto and service workers only in a *secure context*,
which means HTTPS or `localhost`. Over `http://<lan-ip>` the app therefore cannot
derive the key from the passphrase. The unlock screen detects this and says so
rather than blaming the passphrase.

Use one of these instead:

1. **Deploy and use the real address.** GitHub Pages serves HTTPS, so everything
   works, including Add to Home Screen and offline. This is the intended way.
2. **Tunnel a local server over HTTPS**, to try a change before pushing:

   ```
   brew install cloudflared
   npm run preview
   cloudflared tunnel --url http://localhost:4173
   ```

   Open the printed `https://….trycloudflare.com/shopping-routine/` on the phone.
   The tunnel is public while it runs, though the Product Base stays encrypted.
3. **Serve LAN HTTPS with a locally trusted certificate** (`mkcert`), and install
   the local CA on the phone. No public exposure, most setup.

If a LAN address does not load at all, check in this order: the Mac's IP changed,
the phone is on cellular or another SSID, the address was typed as `https://`, or
the network isolates clients from each other.

## Privacy

The repository and the Pages site are public, because GitHub Pages from a private
repository starts at GitHub Pro, and publishing a Pages site *privately* needs
GitHub Enterprise Cloud. Nothing that reveals purchases is committed:

| Stays local, git-ignored     | Committed, public              |
| ---------------------------- | ------------------------------ |
| `receipts/`                  | the app source                 |
| `data/products.json`         | `public/data/products.enc`     |
| `.passphrase`                | `public/thumbs/` (Lidl photos) |

`public/data/products.enc` is AES-GCM-256 ciphertext. The key comes from your
passphrase through PBKDF2-SHA256 with 600000 rounds, with a fresh salt and IV on
every encrypt. A visitor who finds the URL sees a passphrase field and nothing
else.

**Set your passphrase once:**

```
printf '%s\n' 'your-passphrase-here' > .passphrase
chmod 600 .passphrase
npm run analyze          # re-encrypts with the new passphrase
```

Store it in your password manager and give it to your wife. Each phone asks for
it once, then keeps the derived key in IndexedDB; the passphrase itself is never
stored on the phone.

Two consequences worth knowing:

- **Your receipts have no backup.** Git no longer holds them. Keep
  `receipts/` in iCloud, Time Machine, or another backup.
- **Changing the passphrase does not un-publish anything.** Every ciphertext
  version stays in the public git history, so anyone who ever had the passphrase
  can still read the versions published while it was valid. Change it only to cut
  off future updates; treat already-published data as already shared.

## Deploy to GitHub Pages

The repository must be named `shopping-routine`, because `base` in
`vite.config.ts` is `/shopping-routine/`. A different name needs a matching
`base`.

**Public or private:**

| Plan            | Repository        | Published site |
| --------------- | ----------------- | -------------- |
| Free            | must be public    | public         |
| Pro and above   | public or private | public         |
| Enterprise Cloud + org | private    | can be private |

A private repository hides the source, not the site. The site stays public unless
you are on Enterprise Cloud, which is why the Product Base is encrypted.

1. Create the repository on GitHub, empty: no README, no `.gitignore`, no licence.

2. Add the remote and push. Use an SSH host alias if you keep several GitHub
   identities:

   ```
   git remote add origin git@<ssh-alias>:<user>/shopping-routine.git
   git push -u origin main
   ```

3. Turn Pages on, once: **Settings → Pages → Build and deployment → Source:
   GitHub Actions**. Do this before the first push, or the `Deploy` workflow fails
   at `configure-pages` with `Get Pages site failed`.

   The workflow cannot do this for you. `actions/configure-pages` accepts
   `enablement: true`, and the API refuses it for a repository that has never had
   Pages configured.

4. Push, or re-run `Deploy` from the **Actions** tab.

5. The site appears at `https://<user>.github.io/shopping-routine/`. A private
   repository still serves the site publicly.

**Commit identity.** GitHub attributes a commit by its author email. Set the email
this repository should use before you push:

```
git config user.name  "Your Name"
git config user.email "you@example.com"
```

If earlier commits carry the wrong email, rewrite them before the first push:

```
git -c user.name="Your Name" -c user.email="you@example.com" \
  rebase --root --exec 'git commit --amend --no-edit --reset-author'
```

## Install on the iPhone

1. Open the site in **Safari**. Another browser cannot install a PWA on iOS.
2. Tap **Share**, then **Add to Home Screen**.
3. Open the app from the home screen. The app now runs without Safari chrome and
   works offline.

Do this on both phones.

## The weekly routine

```
# after a shopping trip, on the Mac
cp ~/Downloads/"Store Receipts.html" receipts/lidl-ch/2026-08-17-kreuzlingen.html
npm run analyze                 # recounts the ranking, then encrypts
npm run catalogue               # optional: refresh both retailers' offers
npm run analyze                 # merge the refreshed catalogue, encrypt again
git add -A && git commit -m "Analyze receipts up to 2026-08-17" && git push
```

`npm run analyze` writes the plaintext to `data/products.json` and then encrypts
it into `public/data/products.enc`. Only the encrypted file is committed.

[ANALYZE.md](./ANALYZE.md) is the full procedure, written for an AI agent to
follow. It covers category assignment, thumbnails, and how to add a store whose
receipt format is not yet known.

## Repository layout

```
receipts/<store>/           raw receipts, one file per shopping trip
data/categories.json        article id -> category, maintained by hand
data/thumbnails.json        article id -> thumbnail, maintained by hand
data/catalogue-*.json       generated snapshot of the lidl.ch offers
data/products.json          generated plaintext Product Base, GIT-IGNORED
public/data/products.enc    encrypted Product Base, the file the app downloads
public/thumbs/<store>/      generated thumbnails
scripts/analyze.mjs         receipts + catalogue -> Product Base
scripts/encrypt-product-base.mjs   products.json -> products.enc
scripts/check-build.mjs     fails the build on an unresolved asset or a leak
public/fonts/               self-hosted Inter and JetBrains Mono
scripts/parsers/            one receipt parser per store
src/                        the React app
docs/adr/                   architectural decision records
```

`data/products.json` and `public/data/products.enc` are generated. Never edit
either by hand.

## npm scripts

| Script                 | Purpose                                             |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | dev server, reachable from the phone over the LAN   |
| `npm run build`        | type-check, build into `dist/`, then check the build |
| `npm run preview`      | serve the built app, with the service worker active |
| `npm run analyze`      | merge receipts and catalogues into the Product Base |
| `npm run analyze:dry`  | the same report, writing nothing                    |
| `npm run catalogue`    | fetch both retailers' offers and thumbnails         |
| `npm run catalogue:lidl` | Lidl Schweiz offers only                          |
| `npm run catalogue:kaufland` | Kaufland Konstanz offers only                 |
| `npm run encrypt`      | re-encrypt the Product Base, after a passphrase change |
| `npm run icons`        | regenerate the app icons                            |

## Current state

- **Lidl Schweiz** (CHF): one receipt analyzed, 32 bought products, 126 catalogue
  products from lidl.ch.
- **Kaufland Konstanz-Petershausen** (EUR): 129 catalogue products, taken from the
  store's own weekly offers. No receipt format recorded yet, so nothing is ranked
  by purchase count here. Put one Kaufland Card export in `receipts/kaufland/` and
  follow the "Unknown Store format" section of [ANALYZE.md](./ANALYZE.md).

Both catalogues are weekly offer snapshots, not the permanent assortment. Re-run
`npm run catalogue` to refresh, then `npm run analyze`.
