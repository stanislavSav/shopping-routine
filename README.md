# Einkaufsroutine

An installable shopping list app for the iPhone home screen. The browse grid
ranks products by how often the household actually bought them, counted from the
Lidl Plus receipts.

- **Planning Phone** browses the ranked products, taps items onto a Shopping
  List, and shares the list.
- **Shopping Phone** imports the shared list and runs Shopping Mode: tap an item
  to mark it bought, and the item disappears.
- **Analyzer** reads new receipts, updates the ranking, and you commit the result.

Read [CONTEXT.md](./CONTEXT.md) for the vocabulary and
[docs/adr/](./docs/adr/) for the design decisions.

## Requirements

- Node 20 or newer
- Python 3 and `sips`, for the app icons and the thumbnail shrink (both ship with
  macOS)

## Install and run locally

```
npm install
npm run dev
```

The dev server prints a LAN address. Open that address on the phone to test on the
real device.

## Deploy to GitHub Pages

1. Create a repository named `shopping-routine`.

   A different name needs a matching `base` in `vite.config.ts`.

   The Product Base contains your shopping history. Use a **private**
   repository if that matters to you. GitHub Pages can serve a private
   repository on a paid plan; on the free plan a Pages site is public.

2. Push:

   ```
   git remote add origin git@github.com:<user>/shopping-routine.git
   git push -u origin main
   ```

3. In the repository, open **Settings → Pages** and set **Source** to
   **GitHub Actions**.

4. Push once more, or run the `Deploy` workflow by hand. The site appears at
   `https://<user>.github.io/shopping-routine/`.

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
npm run analyze                 # adds new products, recounts the ranking
npm run catalogue               # optional: refresh the lidl.ch offers and thumbnails
npm run analyze                 # merge the refreshed catalogue
git add -A && git commit -m "Analyze receipts up to 2026-08-17" && git push
```

[ANALYZE.md](./ANALYZE.md) is the full procedure, written for an AI agent to
follow. It covers category assignment, thumbnails, and how to add a store whose
receipt format is not yet known.

## Repository layout

```
receipts/<store>/           raw receipts, one file per shopping trip
data/categories.json        article id -> category, maintained by hand
data/thumbnails.json        article id -> thumbnail, maintained by hand
data/catalogue-*.json       generated snapshot of the lidl.ch offers
public/data/products.json   generated Product Base, read by the app at runtime
public/thumbs/<store>/      generated thumbnails
scripts/analyze.mjs         receipts + catalogue -> Product Base
scripts/parsers/            one receipt parser per store
src/                        the React app
docs/adr/                   architectural decision records
```

`public/data/products.json` is generated. Never edit it by hand.

## npm scripts

| Script                 | Purpose                                             |
| ---------------------- | --------------------------------------------------- |
| `npm run dev`          | dev server, reachable from the phone over the LAN   |
| `npm run build`        | type-check and build into `dist/`                   |
| `npm run preview`      | serve the built app, with the service worker active |
| `npm run analyze`      | merge receipts and catalogues into the Product Base |
| `npm run analyze:dry`  | the same report, writing nothing                    |
| `npm run catalogue`    | fetch the lidl.ch offers and the thumbnails         |
| `npm run icons`        | regenerate the app icons                            |

## Current state

- Lidl Schweiz: one receipt analyzed, 32 bought products, 126 catalogue products.
- Kaufland: no receipt format recorded yet. Put one Kaufland Card export in
  `receipts/kaufland/` and follow the "Unknown Store format" section of
  [ANALYZE.md](./ANALYZE.md).
