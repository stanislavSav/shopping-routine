# 4. Catalogue Products alongside Receipt Products

Date: 2026-08-17

## Status

Accepted

## Context

The Product Base built from Receipts holds only what the household already
bought. Two gaps follow:

1. An item never bought cannot go on a Shopping List as a Product. The user must
   type a Free-text Item.
2. A Product has no picture, so the browse grid is a wall of German text.

lidl.ch publishes a product list through
`https://www.lidl.ch/q/api/search`, with a name, a brand, a price, a thumbnail,
and a taxonomy path per Product.

Two facts constrain how that list can be used:

- The list contains the **current offers**, not the permanent assortment. The
  Lidl disclaimer says so. Items rotate weekly.
- The website Article ID space differs from the Receipt Article ID space. A
  Receipt prints `0080000` for Bananen; the website uses `10057075`-style IDs.
  A Product cannot be matched across the two by identifier.

## Decision

Keep both kinds of Product in one Product Base, marked by a `source` field.

- A **Receipt Product** keeps `source: 'receipt'` and a Purchase Count above
  zero. Nothing about the Catalogue changes a Receipt Product's name, unit,
  price, or count.
- A **Catalogue Product** gets `source: 'catalogue'`, `purchaseCount: 0`, and an
  Article ID prefixed with `w` so the two ID spaces cannot collide.

The existing rank order needs no change: Purchase Count descending already puts
every bought Product above every Catalogue Product. The browse grid adds a
`Schon gekauft` chip that hides Catalogue Products.

Category comes from the Lidl taxonomy field `keyfacts.wonCategoryPrimary`, not
from a guess. `Blumen & Pflanzen` is excluded.

Thumbnails are downloaded, shrunk to 200 px JPEG, and committed, so the pictures
work offline in the store.

Linking a Catalogue thumbnail to a Receipt Product uses one strict rule: the
normalised Receipt name must be a unique prefix of the normalised Catalogue name,
with at least 10 characters. Anything else stays unlinked. An explicit assignment
in `data/thumbnails.json` overrides the rule and survives a Catalogue refresh.

## Consequences

Good:

- The user can add an item that has never been bought, and still gets a real
  Product with a Category and a price instead of a typed name.
- The grid gains pictures without a runtime dependency on Lidl. Nothing is
  fetched from lidl.ch while the app runs, so the app stays offline-capable and
  leaks no browsing to Lidl.
- Category assignment for 126 Products came from Lidl's own taxonomy, with no
  manual work and no guessing.

Bad:

- The Product Base grew from 32 to 158 Products, so the grid is longer. The
  ranking and the `Schon gekauft` chip absorb this, but the grid is no longer a
  short list.
- Catalogue Products expire. A refresh drops the items that left the offer list,
  and an item on a Shopping List may name a Product that is no longer in the
  Product Base. A Shared List carries item names, so the item still displays.
- The same real item can exist twice: once as a Receipt Product and once as a
  Catalogue Product with a different Article ID. The strict matching rule leaves
  most such pairs unlinked, by design.
- The Catalogue assumes a selling unit of pieces, because the website states no
  unit. A weight item is corrected only when the item reaches a Receipt.
- `scripts/fetch-lidl-catalogue.mjs` depends on an undocumented Lidl endpoint.
  The endpoint can change without notice. The failure is loud and affects only
  the Catalogue, never the Receipt data.
