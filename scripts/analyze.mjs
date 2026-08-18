#!/usr/bin/env node
//
// Merge every Receipt under receipts/ into the Product Base at
// data/products.json. `npm run analyze` then encrypts that file into
// public/data/products.enc, which is the file the app downloads.
//
// The script is idempotent. Each Product records the Receipt IDs that contain
// the Product, and Purchase Count is the size of that set. Running the script
// twice on the same Receipts produces the same Product Base.
//
// The script never guesses a Category. A new Product gets `category: null`, and
// the report lists every Product that needs a Category. ANALYZE.md tells the AI
// agent how to fill those in.
//
// Usage:
//   node scripts/analyze.mjs            merge and write
//   node scripts/analyze.mjs --dry-run  merge and report, write nothing

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, basename, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STORES, CATEGORIES, CATEGORY_IDS } from './catalogue.mjs';
import { parseLidlChReceipt } from './parsers/lidl-ch.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const RECEIPTS_DIR = join(ROOT, 'receipts');
const DATA_DIR = join(ROOT, 'data');
const CATEGORY_MAP = join(DATA_DIR, 'categories.json');
const THUMBNAIL_MAP = join(DATA_DIR, 'thumbnails.json');
const PRODUCT_BASE = join(ROOT, 'data', 'products.json');

const PARSERS = {
  'lidl-ch': { extensions: ['.html', '.htm'], parse: parseLidlChReceipt },
};

const dryRun = process.argv.includes('--dry-run');

main().catch((error) => {
  console.error(`\nAnalyzer failed: ${error.message}`);
  process.exit(1);
});

async function main() {
  const receipts = await readAllReceipts();
  if (receipts.length === 0) {
    console.error('No Receipts found under receipts/. Nothing to do.');
    process.exit(1);
  }

  const previous = await readProductBase();
  const categoryMap = await readCategoryMap();
  const catalogues = await readCatalogues();
  const merged = mergeReceipts(receipts, categoryMap);
  const links = addCatalogueProducts(merged, catalogues);
  // An explicit assignment wins over an automatic Catalogue match, and survives
  // a Catalogue refresh.
  applyThumbnailOverrides(merged, await readAssignments(THUMBNAIL_MAP));

  report(receipts, previous, merged, catalogues, links);

  if (dryRun) {
    console.log('\n--dry-run: Product Base not written.');
    return;
  }
  await writeFile(PRODUCT_BASE, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  console.log(`\nWrote ${relative(PRODUCT_BASE)}`);
}

// --- reading -----------------------------------------------------------------

async function readAllReceipts() {
  const receipts = [];

  for (const store of STORES) {
    const storeDir = join(RECEIPTS_DIR, store.id);
    if (!existsSync(storeDir)) continue;

    const parser = PARSERS[store.id];
    const entries = (await readdir(storeDir, { withFileTypes: true }))
      .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
      .map((entry) => entry.name)
      .sort();

    for (const fileName of entries) {
      if (!parser) {
        console.warn(
          `Skipped receipts/${store.id}/${fileName}: no Format Profile for ` +
            `${store.name}. See ANALYZE.md, section "Unknown Store format".`,
        );
        continue;
      }
      if (!parser.extensions.includes(extname(fileName).toLowerCase())) {
        console.warn(`Skipped receipts/${store.id}/${fileName}: unexpected file type.`);
        continue;
      }

      const stem = basename(fileName, extname(fileName));
      const html = await readFile(join(storeDir, fileName), 'utf8');
      const parsed = parser.parse(html, stem);

      if (parsed.items.length === 0) {
        throw new Error(
          `receipts/${store.id}/${fileName} produced 0 items. The Format ` +
            `Profile no longer matches the file.`,
        );
      }

      receipts.push({ id: `${store.id}/${stem}`, store: store.id, ...parsed });
    }
  }

  return receipts.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}

async function readProductBase() {
  if (!existsSync(PRODUCT_BASE)) return null;
  return JSON.parse(await readFile(PRODUCT_BASE, 'utf8'));
}

// data/categories.json maps "<store>:<artId>" to a Category id. The file is the
// only hand-maintained input of the Analyzer. products.json stays fully
// generated, so the Analyzer remains the only writer of the Product Base.
async function readCategoryMap() {
  if (!existsSync(CATEGORY_MAP)) return new Map();
  const raw = JSON.parse(await readFile(CATEGORY_MAP, 'utf8'));
  const map = new Map();

  for (const [productKey, categoryId] of Object.entries(raw.assignments ?? {})) {
    if (!CATEGORY_IDS.has(categoryId)) {
      throw new Error(
        `data/categories.json assigns unknown Category "${categoryId}" to ` +
          `${productKey}. Valid ids: ${[...CATEGORY_IDS].join(', ')}`,
      );
    }
    map.set(productKey, categoryId);
  }
  return map;
}

/** Read the `assignments` object of a mapping file. Missing file means empty. */
async function readAssignments(path) {
  if (!existsSync(path)) return new Map();
  const raw = JSON.parse(await readFile(path, 'utf8'));
  return new Map(Object.entries(raw.assignments ?? {}));
}

function applyThumbnailOverrides(base, assignments) {
  if (assignments.size === 0) return;
  const byKey = new Map(base.products.map((product) => [key(product), product]));

  for (const [productKey, thumb] of assignments) {
    const product = byKey.get(productKey);
    if (product === undefined) {
      console.warn(
        `data/thumbnails.json assigns a thumbnail to ${productKey}, which is ` +
          `not in the Product Base. Remove the line or add the Receipt.`,
      );
      continue;
    }
    if (!existsSync(join(ROOT, 'public', thumb))) {
      console.warn(`data/thumbnails.json points at a missing file: public/${thumb}`);
      continue;
    }
    product.thumb = thumb;
  }
}

/**
 * Read every `data/catalogue-<store>.json`, produced by
 * `scripts/fetch-lidl-catalogue.mjs`.
 */
async function readCatalogues() {
  if (!existsSync(DATA_DIR)) return [];
  const files = (await readdir(DATA_DIR)).filter(
    (name) => name.startsWith('catalogue-') && name.endsWith('.json'),
  );

  const catalogues = [];
  for (const fileName of files.sort()) {
    const raw = JSON.parse(await readFile(join(DATA_DIR, fileName), 'utf8'));
    if (typeof raw.store !== 'string' || !Array.isArray(raw.products)) {
      throw new Error(`data/${fileName} is not a Catalogue document`);
    }
    catalogues.push(raw);
  }
  return catalogues;
}

// --- merging -----------------------------------------------------------------

function mergeReceipts(receipts, categoryMap) {
  /** @type {Map<string, any>} */
  const products = new Map();

  for (const receipt of receipts) {
    for (const item of receipt.items) {
      const id = `${receipt.store}:${item.artId}`;
      let product = products.get(id);

      if (!product) {
        product = {
          store: receipt.store,
          artId: item.artId,
          name: item.name,
          category: categoryMap.get(id) ?? null,
          purchaseCount: 0,
          lastPurchasedAt: null,
          usualQuantity: 1,
          unit: 'pc',
          lastUnitPrice: null,
          receipts: [],
          quantities: [], // dropped before writing
        };
        products.set(id, product);
      }

      // Receipts arrive in date order, so the last write wins for every
      // "most recent" field.
      product.name = item.name;
      product.unit = item.unit === 'kg' ? 'kg' : product.unit;
      product.lastUnitPrice = item.unitPrice;
      product.lastPurchasedAt = receipt.date;
      product.quantities.push(item.quantity);
      if (!product.receipts.includes(receipt.id)) product.receipts.push(receipt.id);
    }
  }

  const finished = [...products.values()].map((product) => {
    const { quantities, ...rest } = product;
    return {
      ...rest,
      // A Receipt Product is evidence of a purchase. A Catalogue Product is not.
      source: 'receipt',
      brand: null,
      thumb: null,
      purchaseCount: product.receipts.length,
      usualQuantity: usualQuantity(quantities, product.unit),
    };
  });

  finished.sort(
    (a, b) =>
      a.store.localeCompare(b.store) ||
      b.purchaseCount - a.purchaseCount ||
      (b.lastPurchasedAt ?? '').localeCompare(a.lastPurchasedAt ?? '') ||
      a.name.localeCompare(b.name, 'de'),
  );

  return {
    schemaVersion: 1,
    generatedAt: receipts.at(-1).date,
    analyzedReceipts: receipts.map((receipt) => ({
      id: receipt.id,
      store: receipt.store,
      date: receipt.date,
      branch: receipt.branch,
      itemCount: receipt.items.length,
      total: receipt.total,
      currency: receipt.currency,
    })),
    stores: STORES,
    categories: CATEGORIES,
    products: finished,
  };
}

// --- catalogue ---------------------------------------------------------------

/**
 * Add Catalogue Products to the Product Base, and lend a thumbnail to a Receipt
 * Product when the names clearly describe the same item.
 *
 * A Receipt prints a name truncated to about 24 characters, and the website
 * prints the full name with a brand prefix. Exact equality therefore matches
 * almost nothing, so a Receipt name that is a prefix of a Catalogue name counts
 * as a match. A match must be unique: two candidates mean no match, because a
 * wrong thumbnail is worse than no thumbnail.
 *
 * @returns the list of links made, for the report
 */
function addCatalogueProducts(base, catalogues) {
  const links = [];
  const byKey = new Map(base.products.map((product) => [key(product), product]));

  for (const catalogue of catalogues) {
    const receiptProducts = base.products.filter(
      (product) => product.store === catalogue.store && product.source === 'receipt',
    );

    for (const entry of catalogue.products) {
      const matches = receiptProducts.filter((product) => namesMatch(product.name, entry));

      if (matches.length === 1) {
        const product = matches[0];
        // The Receipt stays the source of the name, the price, and the count.
        // The Catalogue only fills gaps.
        product.thumb ??= entry.thumb ?? null;
        product.brand ??= entry.brand ?? null;
        product.category ??= entry.category ?? null;
        product.catalogueArtId = entry.artId;
        links.push({ receipt: product.name, catalogue: entry.name });
        continue;
      }
      if (matches.length > 1) {
        links.push({
          receipt: matches.map((product) => product.name).join(' | '),
          catalogue: entry.name,
          ambiguous: true,
        });
      }

      const id = `${catalogue.store}:${entry.artId}`;
      if (byKey.has(id)) continue;

      const product = {
        store: catalogue.store,
        artId: entry.artId,
        name: entry.name,
        category: entry.category ?? null,
        source: 'catalogue',
        brand: entry.brand ?? null,
        thumb: entry.thumb ?? null,
        // No Receipt contains the Product, so there is no purchase evidence.
        purchaseCount: 0,
        lastPurchasedAt: null,
        // The website states no selling unit, so the Catalogue assumes pieces.
        // A later Receipt creates a Receipt Product with the true unit.
        usualQuantity: 1,
        unit: 'pc',
        lastUnitPrice: entry.price ?? null,
        receipts: [],
      };
      base.products.push(product);
      byKey.set(id, product);
    }

    base.catalogues ??= [];
    base.catalogues.push({
      store: catalogue.store,
      fetchedAt: catalogue.fetchedAt ?? null,
      productCount: catalogue.products.length,
      note: catalogue.note ?? null,
    });
  }

  base.products.sort(
    (a, b) =>
      a.store.localeCompare(b.store) ||
      b.purchaseCount - a.purchaseCount ||
      (b.lastPurchasedAt ?? '').localeCompare(a.lastPurchasedAt ?? '') ||
      a.name.localeCompare(b.name, 'de'),
  );
  return links;
}

/** Lower case, strip accents, drop everything that is not a letter or digit. */
function normalise(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const MIN_PREFIX_LENGTH = 10;

function namesMatch(receiptName, entry) {
  const receipt = normalise(receiptName);
  if (receipt.length === 0) return false;

  const candidates = [normalise(entry.name)];
  if (entry.shortName) candidates.push(normalise(entry.shortName));
  if (entry.brand) {
    const brand = normalise(entry.brand);
    for (const candidate of [...candidates]) {
      if (candidate.startsWith(`${brand} `)) {
        candidates.push(candidate.slice(brand.length + 1));
      }
    }
  }

  return candidates.some(
    (candidate) =>
      candidate === receipt ||
      (receipt.length >= MIN_PREFIX_LENGTH && candidate.startsWith(receipt)),
  );
}

// The median resists a single stock-up trip. Rounding keeps the tap-to-add
// quantity readable: whole pieces, or 0.1 kg steps for a weight Product.
function usualQuantity(quantities, unit) {
  const sorted = [...quantities].sort((a, b) => a - b);
  const median = sorted[Math.floor((sorted.length - 1) / 2)];
  if (unit === 'kg') return Math.max(0.1, Math.round(median * 10) / 10);
  return Math.max(1, Math.round(median));
}

const key = (product) => `${product.store}:${product.artId}`;

// --- reporting ---------------------------------------------------------------

function report(receipts, previous, merged, catalogues, links) {
  const before = new Set((previous?.products ?? []).map(key));
  const added = merged.products.filter((product) => !before.has(key(product)));
  const fromReceipts = merged.products.filter((product) => product.source === 'receipt');
  const missing = fromReceipts.filter(
    (product) => product.category === null || !CATEGORY_IDS.has(product.category),
  );

  console.log(`Receipts analyzed : ${receipts.length}`);
  for (const receipt of receipts) {
    const branch = receipt.branch ? ` ${receipt.branch.name}` : '';
    console.log(`  ${receipt.date}  ${receipt.id}${branch}  ${receipt.items.length} items`);
  }
  console.log(`Receipt Products  : ${fromReceipts.length}`);
  for (const catalogue of catalogues) {
    console.log(
      `Catalogue ${catalogue.store.padEnd(9)}: ${catalogue.products.length} Products ` +
        `(fetched ${catalogue.fetchedAt})`,
    );
  }
  console.log(`Products in base  : ${merged.products.length}`);
  console.log(`Products added    : ${added.length}`);

  const matched = links.filter((link) => !link.ambiguous);
  const ambiguous = links.filter((link) => link.ambiguous);
  if (matched.length > 0) {
    console.log(`\nCatalogue linked to a Receipt Product: ${matched.length}`);
    console.log('Check each line. A wrong link shows a wrong thumbnail.');
    for (const link of matched) console.log(`  ${link.receipt}  <-  ${link.catalogue}`);
  }
  if (ambiguous.length > 0) {
    console.log(`\nAmbiguous, left unlinked: ${ambiguous.length}`);
    for (const link of ambiguous) console.log(`  ${link.catalogue}  ->  ${link.receipt}`);
  }

  if (missing.length > 0) {
    console.log(`\nReceipt Products without a Category: ${missing.length}`);
    console.log('Add these keys to "assignments" in data/categories.json, then');
    console.log('run the Analyzer again. Valid ids are in scripts/catalogue.mjs.\n');
    for (const product of missing) {
      console.log(`  "${key(product)}": "",${' '.repeat(4)}// ${product.name}`);
    }
  } else {
    console.log('Every Product has a Category.');
  }
}

const relative = (path) => path.slice(ROOT.length + 1);
