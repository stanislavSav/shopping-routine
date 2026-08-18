#!/usr/bin/env node
//
// Fetch the current Lidl Schweiz online product list and write a Catalogue.
//
// A Catalogue Product has no purchase history. A Catalogue Product exists so the
// user can put an item on the Shopping List before the item ever appears on a
// Receipt, and so the browse grid can show a thumbnail.
//
// IMPORTANT: lidl.ch lists the current offers, not the permanent assortment. The
// product disclaimer states this. A Catalogue is therefore a snapshot with a
// date. Running this script again replaces the whole Catalogue. Receipt Products
// are never touched.
//
// Usage:
//   node scripts/fetch-lidl-catalogue.mjs                  fetch and write
//   node scripts/fetch-lidl-catalogue.mjs --no-images      skip the thumbnails
//   node scripts/fetch-lidl-catalogue.mjs --dry-run        report only

import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CATEGORY_IDS } from './catalogue.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = join(ROOT, 'data', 'catalogue-lidl-ch.json');
const THUMB_DIR = join(ROOT, 'public', 'thumbs', 'lidl-ch');

const API = 'https://www.lidl.ch/q/api/search';
const PARENT_CATEGORY = '10068374'; // Essen & Trinken
const PAGE_SIZE = 36; // the API caps a page at 36 items
const REQUEST_PAUSE_MS = 400;

// The API rejects `Accept: application/json` with 406. `*/*` works.
const HEADERS = {
  Accept: '*/*',
  'Accept-Language': 'de-CH,de;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36',
  Referer: `https://www.lidl.ch/c/de-CH/essen-trinken/s${PARENT_CATEGORY}`,
};

/**
 * Lidl publishes a taxonomy path per Product, for example
 * `Bedürfniswelten/Food und Near Food/Früchte & Gemüse/Früchte`.
 * The third segment is the group. This table maps a group to a Category id, so
 * the Category comes from Lidl instead of from a guess.
 */
const GROUP_TO_CATEGORY = {
  'Früchte & Gemüse': 'fruechte-gemuese',
  Bäkerei: 'baeckerei',
  Bäckerei: 'baeckerei',
  'Käse, Milchprodukte & Eier': 'kaese-milchprodukte-eier',
  'Fleisch & Geflügel': 'fleisch-gefluegel',
  'Fisch & Meeresfrüchte': 'fisch-meeresfruechte',
  Fertiggerichte: 'fertiggerichte',
  'Tiefkühlkost (Gefrorene Lebensmittel)': 'tiefgekuehlt',
  Tiefkühlkost: 'tiefgekuehlt',
  'Süßigkeiten & Snacks': 'suesswaren-snacks',
  'Süßwaren & Snacks': 'suesswaren-snacks',
  Getränke: 'getraenke',
  'Wein, Bier & Spirituosen': 'wein-bier-spirituosen',
  Wein: 'wein-bier-spirituosen',
  'Bier & Cider': 'wein-bier-spirituosen',
  Spirituosen: 'wein-bier-spirituosen',
  'Kaffee, Tee & Kakao': 'kaffee-tee-kakao',
  'Öle, Gewürze & Soßen': 'oele-gewuerze-saucen',
  Grundnahrungsmittel: 'konserven-vorraete',
  Konserven: 'konserven-vorraete',
  'Drogerie & Pflege': 'gesundheit-schoenheit',
  Haushalt: 'haushalt',
  'Haushalt & Reinigung': 'haushalt',
  Tierbedarf: 'tierbedarf',
  Haustierbedarf: 'tierbedarf',
};

/** Groups the user does not want in the Product Base. */
const EXCLUDED_GROUPS = new Set(['Blumen & Pflanzen']);

const noImages = process.argv.includes('--no-images');
const dryRun = process.argv.includes('--dry-run');

main().catch((error) => {
  console.error(`\nCatalogue fetch failed: ${error.message}`);
  process.exit(1);
});

async function main() {
  const raw = await fetchAllItems();
  console.log(`Fetched ${raw.length} items from lidl.ch`);

  const { products, excluded, unmapped } = convert(raw);

  console.log(`Excluded (plants and other blocked groups): ${excluded}`);
  if (unmapped.size > 0) {
    console.log('\nGroups with no Category mapping, filed as sonstiges:');
    for (const group of unmapped) console.log(`  ${group}`);
    console.log('Add each group to GROUP_TO_CATEGORY in this script.');
  }
  console.log(`\nCatalogue Products: ${products.length}`);

  const byCategory = new Map();
  for (const product of products) {
    byCategory.set(product.category, (byCategory.get(product.category) ?? 0) + 1);
  }
  for (const [category, count] of [...byCategory].sort((a, b) => b[1] - a[1])) {
    console.log(`  ${String(count).padStart(4)}  ${category}`);
  }

  if (dryRun) {
    console.log('\n--dry-run: nothing written.');
    return;
  }

  if (!noImages) await downloadThumbnails(products);

  await mkdir(dirname(OUT_FILE), { recursive: true });
  const document = {
    schemaVersion: 1,
    store: 'lidl-ch',
    source: `${API}?category.id=${PARENT_CATEGORY}`,
    // lidl.ch lists current offers, so the Catalogue is a dated snapshot.
    fetchedAt: new Date().toISOString().slice(0, 10),
    note: 'Current lidl.ch offers, not the permanent assortment. Re-run to refresh.',
    products,
  };
  await writeFile(OUT_FILE, `${JSON.stringify(document, null, 2)}\n`, 'utf8');
  console.log(`\nWrote data/catalogue-lidl-ch.json (${products.length} Products)`);
  console.log('Run `npm run analyze` to merge the Catalogue into the Product Base.');
}

// --- fetching ----------------------------------------------------------------

async function fetchPage(offset) {
  const url =
    `${API}?assortment=CH&locale=de_CH&version=v2.0.0` +
    `&category.id=${PARENT_CATEGORY}&offset=${offset}&max=${PAGE_SIZE}`;

  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) throw new Error(`${url} responded ${response.status}`);
  return response.json();
}

async function fetchAllItems() {
  const first = await fetchPage(0);
  const expected = first.numFound ?? 0;
  const items = [...(first.items ?? [])];

  while (items.length < expected) {
    await pause(REQUEST_PAUSE_MS);
    const page = await fetchPage(items.length);
    const batch = page.items ?? [];
    if (batch.length === 0) {
      console.warn(`Stopped early at ${items.length} of ${expected}: empty page.`);
      break;
    }
    items.push(...batch);
    process.stdout.write(`\r  ${items.length}/${expected}`);
  }
  process.stdout.write('\r');
  return items;
}

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// --- conversion --------------------------------------------------------------

function convert(rawItems) {
  const products = [];
  const unmapped = new Set();
  const seen = new Set();
  let excluded = 0;

  for (const item of rawItems) {
    const data = item?.gridbox?.data;
    if (!data) continue;

    const group = groupOf(data);
    if (EXCLUDED_GROUPS.has(group)) {
      excluded += 1;
      continue;
    }

    const erpNumber = String(data.erpNumber ?? data.itemId ?? '').trim();
    const name = (data.keyfacts?.fullTitle ?? data.fullTitle ?? '').trim();
    if (erpNumber === '' || name === '') continue;
    if (seen.has(erpNumber)) continue;
    seen.add(erpNumber);

    let category = GROUP_TO_CATEGORY[group];
    if (category === undefined || !CATEGORY_IDS.has(category)) {
      if (group !== null) unmapped.add(group);
      category = 'sonstiges';
    }

    const price = Number(data.price?.price);

    products.push({
      // `w` marks a web Article ID. A Receipt Article ID has 7 digits and comes
      // from a different identifier space, so the prefix prevents a collision.
      artId: `w${erpNumber}`,
      name,
      shortName: (data.keyfacts?.title ?? '').trim() || null,
      brand: data.brand?.showBrand ? (data.brand?.name ?? null) : null,
      category,
      price: Number.isFinite(price) && price > 0 ? price : null,
      currency: data.price?.currencyCode ?? 'CHF',
      imageUrl: data.image ?? data.imageList?.[0] ?? null,
      productUrl: data.canonicalPath ?? null,
      lidlGroup: group,
    });
  }

  products.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { products, excluded, unmapped };
}

/** Third segment of the Lidl taxonomy path, or null. */
function groupOf(data) {
  const path = data.keyfacts?.wonCategoryPrimary;
  if (typeof path !== 'string') return null;
  const segments = path.split('/');
  return segments[2]?.trim() ?? null;
}

// --- thumbnails --------------------------------------------------------------

/**
 * Download one thumbnail per Product into public/thumbs/lidl-ch/.
 *
 * The image host signs the size in the URL path, so a smaller size cannot be
 * requested. The delivered file is WebP of roughly 17 kB at 427x320, which is
 * far larger than the browse grid needs.
 *
 * `sips` shrinks each file to 200 px JPEG of roughly 5 kB. `sips` ships with
 * macOS. If `sips` is missing, the original WebP is kept, so the script still
 * works on another platform.
 */
async function downloadThumbnails(products) {
  await mkdir(THUMB_DIR, { recursive: true });

  const wanted = new Set();
  let downloaded = 0;
  let failed = 0;

  for (const product of products) {
    product.thumb = null;
    if (product.imageUrl === null) continue;

    try {
      const response = await fetch(product.imageUrl, { headers: HEADERS });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const bytes = Buffer.from(await response.arrayBuffer());

      const original = join(THUMB_DIR, `${product.artId}.webp`);
      await writeFile(original, bytes);

      const shrunk = await shrink(original, join(THUMB_DIR, `${product.artId}.jpg`));
      const fileName = shrunk ? `${product.artId}.jpg` : `${product.artId}.webp`;
      if (shrunk) await unlink(original);

      wanted.add(fileName);
      product.thumb = `thumbs/lidl-ch/${fileName}`;
      downloaded += 1;
      process.stdout.write(`\r  thumbnails ${downloaded}/${products.length}`);
    } catch (error) {
      failed += 1;
      console.warn(`\n  no thumbnail for ${product.name}: ${error.message}`);
    }
    await pause(REQUEST_PAUSE_MS);
  }
  process.stdout.write('\r');
  console.log(`Thumbnails: ${downloaded} written, ${failed} failed`);

  // A file named in data/thumbnails.json belongs to a Receipt Product and must
  // survive, even after the Product leaves the offer list.
  for (const assigned of await assignedThumbnails()) wanted.add(assigned);

  // Delete thumbnails of Products that left the offer list.
  const existing = await readdir(THUMB_DIR).catch(() => []);
  const stale = existing.filter((name) => !wanted.has(name) && /\.(jpg|webp)$/.test(name));
  await Promise.all(stale.map((name) => unlink(join(THUMB_DIR, name))));
  if (stale.length > 0) console.log(`Removed ${stale.length} stale thumbnails`);
}

/** File names referenced by data/thumbnails.json, which must not be deleted. */
async function assignedThumbnails() {
  const path = join(ROOT, 'data', 'thumbnails.json');
  if (!existsSync(path)) return [];
  const raw = JSON.parse(await readFile(path, 'utf8'));
  return Object.values(raw.assignments ?? {})
    .filter((value) => typeof value === 'string' && value.startsWith('thumbs/lidl-ch/'))
    .map((value) => value.slice('thumbs/lidl-ch/'.length));
}

/** Convert to a 200 px JPEG with sips. Returns false if sips is unavailable. */
function shrink(source, target) {
  return new Promise((resolve) => {
    const sips = spawn('sips', ['-s', 'format', 'jpeg', '-Z', '200', source, '--out', target], {
      stdio: 'ignore',
    });
    sips.on('error', () => resolve(false));
    sips.on('close', (code) => resolve(code === 0));
  });
}
