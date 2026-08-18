# 6. Kaufland Catalogue from two documents

Date: 2026-08-18

## Status

Accepted

## Context

The Kaufland Store card opened an empty grid. Kaufland has no analyzed Receipt
and had no Catalogue, so the Store existed in name only.

Kaufland publishes offer data differently from Lidl:

- `www.kaufland.de` is the online marketplace, mostly non-food, and a plain
  request is refused by its bot protection.
- `filiale.kaufland.de` carries the Store offers and answers a plain request.
- That host splits the data across two documents, and **neither is sufficient
  alone**:
  1. `/.kloffers.storeName=DE<store>.json` lists which article numbers are on
     offer at one Store, with validity dates. It carries no name, no price, and
     no picture.
  2. `/angebote/uebersicht.html` carries every offer of the week for the whole
     country, server-rendered, with names, brands, prices, units, and pictures.
     It is not specific to any Store.

The user asked for the Konstanz Store. Document 2 alone would list offers that
Konstanz does not sell.

## Decision

Build the Catalogue as the **intersection** of the two documents. An offer from
the national page is kept only when the Store's own offer list contains its
article number. The join key is the article number: document 1 calls it `klNr`,
and document 2 hides it in the image path, sometimes with a variant suffix, so
`/is/image/schwarz/00370254FR-1` belongs to article `00370254`.

The Store is Kaufland Konstanz-Petershausen, `DE5220`, taken from the path of
`filiale.kaufland.de/service/filiale/konstanz-petershausen-5220.html`. A
`--store` flag changes it.

Categories come from Kaufland's own offer sections. Sections that cut across the
aisles, such as `Topartikel` or `Rabatt-Monat`, name no aisle; an article that
appears only under such a section is skipped rather than filed by guesswork.

Scope is consumables. Kaufland puts window blinds, bath textiles, kitchen
gadgets, clothing, and electronics on offer, and none of those belong on a weekly
shopping list. Plants are removed by name, because Kaufland merges them into
`Obst, Gemüse, Pflanzen`.

A Store now declares its currency. Kaufland Konstanz prices in EUR and Lidl
Schweiz in CHF, so the Shopping List shows one estimate per currency and never
one mixed number.

## Consequences

Good:

- The Kaufland grid holds 129 Products that the Konstanz Store actually sells
  this week, with categories from Kaufland's own sections.
- No bot protection is worked around. `filiale.kaufland.de` answers an ordinary
  request, and the marketplace host is never touched.
- The intersection is what makes the result trustworthy: an article the Store
  does not sell cannot reach the Product Base through the national page.

Bad:

- Coverage is partial by construction. Of 942 offers valid in Konstanz, 543
  articles appear on the national overview page, and after the Store filter, the
  non-grocery exclusions, and the promotion-only skips, 129 remain. Offers whose
  tiles live on other pages are not collected.
- Two Kaufland sections merge categories this app keeps apart:
  `Kaffee, Tee, Süßwaren, Knabberartikel` becomes `suesswaren-snacks`, and
  `Getränke, Spirituosen` becomes `getraenke`. Individual Products land in the
  wrong aisle, for example croissants filed under `Grundnahrungsmittel`.
- The offers are weekly and the Catalogue is a dated snapshot, as with Lidl. A
  refresh drops what left the offer list.
- 35 of 129 Products get no thumbnail. The image host only accepts whitelisted
  size presets, and the preset keeps the source aspect ratio, so a 261x1440
  source becomes an unreadable sliver in a card. Those are dropped on purpose.
- Two catalogue fetchers now exist, one per retailer, because the two sites share
  nothing but their owner.
