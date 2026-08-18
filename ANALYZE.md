# Analyzer

The Analyzer reads new Receipts, adds new Products to the Product Base, and
recomputes Purchase Count. Run the Analyzer after a shopping trip, or after
several trips.

This document is the procedure for an AI agent. A deterministic script does the
parsing and the merging. The agent does the two jobs a script cannot do: assign a
Category to a new Product, and record a Format Profile for a Store the script
cannot parse yet.

Read [CONTEXT.md](./CONTEXT.md) first. This document uses the terms defined
there.

## Files

| Path                           | Writer     | Purpose                                  |
| ------------------------------ | ---------- | ---------------------------------------- |
| `receipts/<store>/`            | the user   | raw Receipts, one file per shopping trip |
| `data/categories.json`         | the agent  | Article ID to Category assignment        |
| `data/thumbnails.json`         | the agent  | Article ID to Thumbnail assignment       |
| `data/catalogue-<store>.json`  | the script | Catalogue snapshot, generated            |
| `scripts/fetch-*-catalogue.mjs` | the agent | one Catalogue fetcher per retailer       |
| `public/thumbs/<store>/`       | the script | Thumbnail files, generated               |
| `data/products.json`           | the script | plaintext Product Base, **git-ignored**  |
| `public/data/products.enc`     | the script | encrypted Product Base, committed        |
| `.passphrase`                  | the user   | the passphrase, **git-ignored**          |
| `scripts/catalogue.mjs`        | the agent  | Store list, Category list, walk order    |
| `scripts/parsers/*.mjs`        | the agent  | one parser per Store                     |

`data/products.json` is generated. Never edit the file by hand. Every value in the
file comes from a Receipt, from a Catalogue, from `data/categories.json`, or from
`scripts/catalogue.mjs`.

The repository is public, so purchase data must never be committed. Two rules
follow, and both are enforced by `.gitignore`:

- The plaintext Product Base lives at `data/products.json`, outside `public/`, so
  no build can copy the shopping history into `dist/`.
- The Receipts stay on the Mac. A Receipt carries the card's last four digits, the
  authorisation code, and every item with its price.

## Procedure

1. **Collect the new Receipts.**

   Lidl Schweiz: open the purchase in Lidl Plus on the web, then save the page
   as HTML. Put the file in `receipts/lidl-ch/` and name the file
   `YYYY-MM-DD-<branch>.html`. A browser also saves a `<name>_files` folder next
   to the page; keep the folder, because the page needs the folder to open in a
   browser. The parser reads the HTML file only.

   Kaufland: export the receipt from the Kaufland Card app and put the file in
   `receipts/kaufland/`. Name the file `YYYY-MM-DD.<extension>`.

2. **Run the merge.**

   ```
   npm run analyze
   ```

   The script prints how many Receipts it read, how many Products it added, and
   which Products have no Category. The script writes `data/products.json`, and
   then `npm run analyze` encrypts that file into `public/data/products.enc`.

   The encrypt step reads the passphrase from `.passphrase`, or from the
   environment variable `SHOPPING_PASSPHRASE`. The step decrypts its own output
   before writing, so a file the app cannot read is never produced.

   To see the report without writing the Product Base, run `npm run analyze:dry`.

3. **Handle a skipped Store.**

   If the script prints `no Format Profile for <store>`, follow
   [Unknown Store format](#unknown-store-format) below, then return to step 2.

4. **Assign a Category to every new Product.**

   The script lists each Product that has no Category, in the exact shape
   `data/categories.json` needs:

   ```
   "lidl-ch:0080215": "",    // Apfel Pink Lady
   ```

   Add each key to the `assignments` object in `data/categories.json` and fill in
   a Category id. Valid ids are in `scripts/catalogue.mjs`. Use the rules in
   [Category rules](#category-rules).

   Then run `npm run analyze` again. The script fails if an id is unknown.

5. **Check the result.**

   ```
   npm run analyze:dry
   ```

   The report must end with `Every Product has a Category.`

6. **Check the Product Base against the Receipt.**

   Open the newest Receipt and compare three values with the report:
   the item count, the date, and the total. If a value does not match, the Format
   Profile is out of date. Fix the parser before you commit.

7. **Commit.**

   ```
   git add -A
   git commit -m "Analyze receipts up to YYYY-MM-DD"
   git push
   ```

   Before you push, confirm that nothing sensitive is staged:

   ```
   git status --short | grep -E "receipts/|products\.json|passphrase"
   ```

   That command must print nothing.

   The deploy runs on push. Both phones fetch the new Product Base the next time
   the app opens online.

## Refreshing the Catalogues

A Catalogue gives the browse grid Products the user has never bought, plus a
Thumbnail per Product. Refresh when the offers change, which is weekly.

```
npm run catalogue           both retailers
npm run catalogue:lidl      Lidl Schweiz only
npm run catalogue:kaufland  Kaufland Konstanz only
npm run analyze             merge the new Catalogues into the Product Base
```

Each fetcher also takes `--dry-run`, through `npm run catalogue:lidl:dry` and
`npm run catalogue:kaufland:dry`.

### Lidl Schweiz

What the fetch does:

1. Calls `https://www.lidl.ch/q/api/search` for category `10068374`
   (`Essen & Trinken`), 36 Products per page.
2. Takes the Category from the Lidl taxonomy field `keyfacts.wonCategoryPrimary`,
   through `GROUP_TO_CATEGORY` in `scripts/fetch-lidl-catalogue.mjs`.
3. Skips every group in `EXCLUDED_GROUPS`. `Blumen & Pflanzen` is excluded,
   because the user does not want plants.
4. Downloads one Thumbnail per Product and shrinks the file to a 200 px JPEG.
5. Writes `data/catalogue-lidl-ch.json`.

Two facts to keep in mind:

- **lidl.ch lists the current offers, not the permanent assortment.** The Lidl
  product disclaimer states this. A refresh therefore removes the Products that
  left the offer list.
- **The API rejects `Accept: application/json` with status 406.** Use `*/*`.

If the fetch reports a group with no Category mapping, add the group to
`GROUP_TO_CATEGORY` and run the fetch again.

### Kaufland Konstanz

Kaufland splits the data across two documents, and the Catalogue is the
**intersection** of them. See
[ADR-0006](./docs/adr/0006-kaufland-catalogue-from-two-documents.md).

1. `filiale.kaufland.de/.kloffers.storeName=DE5220.json` lists which article
   numbers are on offer at Konstanz-Petershausen, with validity dates. It carries
   no name, no price, and no picture.
2. `filiale.kaufland.de/angebote/uebersicht.html` carries every offer of the week
   for the whole country, server-rendered, with names, prices, and pictures. It is
   not specific to any Store.

An offer is kept only when document 1 confirms the Store sells it. The join key is
the article number: document 1 calls it `klNr`, document 2 puts it in the image
path, sometimes with a variant suffix. `/is/image/schwarz/00370254FR-1` belongs to
article `00370254`.

Four facts to keep in mind:

- **Use `filiale.kaufland.de`, never `www.kaufland.de`.** The marketplace host
  refuses a plain request; the Store host answers one.
- **The Category comes from Kaufland's offer sections.** A section that cuts
  across the aisles, such as `Topartikel`, names no aisle, so an article found
  only under such a section is skipped instead of guessed at. `PROMOTION_SECTIONS`
  lists them.
- **The scope is consumables.** `EXCLUDED_SECTIONS` drops blinds, bath textiles,
  kitchen gadgets, clothing, and electronics. Plants are dropped by name, because
  Kaufland merges them into `Obst, Gemüse, Pflanzen`.
- **Some thumbnails are unusable.** The image host only accepts whitelisted size
  presets, and a preset keeps the source aspect ratio, so a 261x1440 source
  becomes a sliver. The fetch measures each file and drops a shape outside 0.35
  to 3.0, leaving the Product with no thumbnail.

To use a different Store, find its number in the path of
`filiale.kaufland.de/service/filiale/<name>-<number>.html` and run
`node scripts/fetch-kaufland-catalogue.mjs --store DE<number>`.

## Thumbnails for bought Products

A Receipt prints a name truncated to about 24 characters, and the website prints
the full name with a brand prefix. The Analyzer therefore links a Catalogue
Product to a Receipt Product only when the Receipt name is a unique prefix of the
Catalogue name. The rule is deliberately strict, because a wrong thumbnail is
worse than no thumbnail.

Read the `Catalogue linked to a Receipt Product` list in the report after each
run and check every line.

To assign a Thumbnail by hand, add a line to `data/thumbnails.json`:

```json
"lidl-ch:0082345": "thumbs/lidl-ch/w10057075.jpg"
```

An assignment here:

- wins over an automatic link,
- survives a Catalogue refresh, because `fetch-lidl-catalogue.mjs` never deletes
  a file that `data/thumbnails.json` references.

Do not assign a Thumbnail when the two names describe different products. For
example `Apfel Pink Lady` is not `QUALITÉ SUISSE Apfelschorle`, and
`Schweizer Gurken` is not `Schweizer Äpfel grün`.

## Category rules

Use the Store taxonomy in `scripts/catalogue.mjs`. Decide from the Product name.

- Fresh fruit and fresh vegetables go to `fruechte-gemuese`. This includes salad,
  cucumbers, tomatoes, and courgettes.
- Bread, cake, and pastry go to `baeckerei`.
- Cheese, milk, yoghurt, quark, butter, cream, and eggs go to
  `kaese-milchprodukte-eier`. Sliced cheese for toast belongs here too.
- Meat, poultry, ham, and sausage go to `fleisch-gefluegel`.
- Tinned and dry pantry goods go to `konserven-vorraete`. This includes tinned
  vegetables, pulses, rice, pasta, flour, sugar, nuts, and seeds.
- Frozen goods go to `tiefgekuehlt`. This includes ice cream and frozen
  vegetable mixes.
- Water, juice, and soft drinks go to `getraenke`. Beer, wine, and spirits go to
  `wein-bier-spirituosen`.
- Cleaning products, paper goods, and batteries go to `haushalt`.
- If two Categories both fit, choose the Category that matches where the Product
  sits in the Store, because Category order is the walk order.
- If no Category fits, use `sonstiges`. A Product in `sonstiges` appears first in
  Shopping Mode, so the shopper sees the uncertain item early.

A Receipt name is often abbreviated. `Mürbeteigk. Reiscreme` is a pastry, and
`Toastauflage Duo-Pack` is sliced cheese. Search the web for the name if the
abbreviation is unclear. Do not guess when the name is ambiguous; ask the user.

## Adding a Category

Add a Category only when no existing Category fits a group of Products.

1. Add an entry to `CATEGORIES` in `scripts/catalogue.mjs`. Use a German label
   from the Store taxonomy. Category labels are never translated.
2. Give the entry an `order` value that places the Category at the right point of
   the walk through the Store. Leave gaps of 10 between values.
3. Run `npm run analyze`.

`konserven-vorraete` is such an addition. The Lidl Schweiz taxonomy has no group
for tinned and dry pantry goods.

## Unknown Store format

Follow these steps when a Store has Receipts but no parser.

1. **Inspect one Receipt.** Look for machine-readable data before you parse
   text. The Lidl Schweiz page, for example, carries every value in `data-`
   attributes, which is far more reliable than reading the printed columns.

   Report what you find:
   - Does an element carry a stable article identifier?
   - Where is the article description?
   - Where is the quantity, and how does the file mark a weight article?
   - Where is the unit price?
   - Where is the Receipt date?
   - Does one article occupy more than one line?

2. **Write the Format Profile.** Add a section to this document under
   [Format Profiles](#format-profiles). State the exact selectors or patterns.

3. **Write the parser.** Add `scripts/parsers/<store>.mjs`. Export one function
   that takes the file content and the file name, and returns:

   ```js
   {
     date: '2026-08-03',                    // ISO date
     branch: { name: 'Kreuzlingen', number: '0102' } | null,
     currency: 'CHF',
     total: 121.61 | null,
     items: [
       {
         artId: '0080000',   // stable id, or a normalised name if the Store prints none
         name: 'Bananen',
         quantity: 2.366,
         unit: 'kg',         // 'kg' or 'pc'
         unitPrice: 1.19,    // price per unit, not the line total
       },
     ],
   }
   ```

   Rules the parser must follow:
   - Return the unit price, not the line total. The line total is
     `quantity * unitPrice`.
   - Merge repeated lines of one article into one item, and sum the quantity.
   - Never return an empty `items` array for a valid Receipt. Throw instead, so
     a broken Format Profile fails loudly.

4. **Register the parser.** Add the Store to `PARSERS` in
   `scripts/analyze.mjs`, with the file extensions the parser accepts.

5. **Verify.** Run `npm run analyze:dry` and compare the item count, the date,
   and the total against the Receipt.

### If the Store prints no article identifier

Derive the Article ID from the Product name: lower case, strip accents, replace
every run of non-letters with a hyphen. `KAUFL. BUTTER 250G` becomes
`kaufl-butter-250g`.

Name-derived identifiers split when a Store changes the printed name. After each
run, read the list of added Products and check for a near-duplicate of an
existing Product. Report every suspected pair to the user instead of merging
silently.

## Format Profiles

### Lidl Schweiz (`lidl-ch`)

Input: the saved HTML of `https://www.lidl.ch/mre/purchase-detail`.

The receipt body is inside `<pre>`. Each article line is a `<span>` with
`class="article"` and these attributes:

| Attribute              | Meaning                        |
| ---------------------- | ------------------------------ |
| `data-art-id`          | Article ID, stable             |
| `data-art-description` | Product name                   |
| `data-art-quantity`    | quantity, absent means 1       |
| `data-unit-price`      | price per unit                 |
| `data-tax-type`        | tax band, not used             |

A multipack line and a weight line repeat the same `<span>` with the same
attributes. The repeated `<span>` holds the breakdown text instead of the
description:

```
  2.366 kg x 1.19   CHF/kg      weight article
    2 x 1.49                    multipack article
```

The parser detects a breakdown line by the inner text and skips the line. The
text `CHF/kg` means the Product sells by weight, so the unit is `kg`.

A discount line is a `<span>` with `class="discount"`. Discounts are ignored: the
Product Base stores the undiscounted unit price, because a promotion does not
repeat.

The Receipt date is the first `dd.mm.yyyy` inside `<pre>`. The branch name and
number come from the text `<name> (Fil.Nr. <number>)`, which sits outside `<pre>`.

Parser: `scripts/parsers/lidl-ch.mjs`.

### Kaufland (`kaufland`)

No Format Profile yet. No Kaufland Receipt has been analyzed.

Put one Kaufland Card export in `receipts/kaufland/`, then follow
[Unknown Store format](#unknown-store-format) and replace this section with the
Format Profile you record.

## What the Analyzer must never do

- Never change Purchase Count by any means other than counting Receipts. Marking
  an item as bought in the app is not evidence of a purchase and never reaches
  this repository.
- Never give a Catalogue Product a Purchase Count above zero. Appearing in the
  online offer list is not evidence of a purchase.
- Never edit `public/data/products.json` by hand.
- Never delete a Receipt to correct a count. Fix the parser instead.
- Never translate a Product name or a Category label.
- Never link a Thumbnail to a Product when the names describe different items.
- Never commit a Receipt, `data/products.json`, or `.passphrase`. The repository
  is public.
- Never write the passphrase into any tracked file, including this one.
