#!/usr/bin/env node
//
// Fetch the current Kaufland store offers and write a Catalogue.
//
// Kaufland splits the data across two documents, and both are needed:
//
//   1. `/.kloffers.storeName=DE<store>.json`
//      Which article numbers are on offer at one Store, and the valid dates.
//      Carries no name, no price, and no picture.
//   2. `/angebote/uebersicht.html`
//      Every offer of the week for the whole country, server-rendered, with the
//      name, the brand, the price, the unit, and the picture.
//
// The Catalogue is the intersection: an offer from document 2 is kept only when
// document 1 says the Store sells it. That intersection is what makes the
// result specific to one Store.
//
// The join key is the article number. Document 1 calls the key `klNr`. Document
// 2 puts the key in the image path, sometimes with a variant suffix:
// `/is/image/schwarz/00370254FR-1` belongs to article `00370254`.
//
// Usage:
//   node scripts/fetch-kaufland-catalogue.mjs
//   node scripts/fetch-kaufland-catalogue.mjs --dry-run
//   node scripts/fetch-kaufland-catalogue.mjs --store DE2090

import { mkdir, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { CATEGORY_IDS } from './catalogue.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT_FILE = join(ROOT, 'data', 'catalogue-kaufland.json');
const THUMB_DIR = join(ROOT, 'public', 'thumbs', 'kaufland');

const HOST = 'https://filiale.kaufland.de';
const OFFERS_PAGE = `${HOST}/angebote/uebersicht.html`;
const IMAGE_HOST = 'https://kaufland.media.schwarz/is/image/schwarz';

// The image host takes a size preset in the query string. The token is base64 of
// `$k-legacy-onsite-1$`, which delivers 150 px WebP of roughly 4 kB. No local
// shrink step is needed.
const THUMB_PRESET = 'JGstbGVnYWN5LW9uc2l0ZS0xJA==';

// Kaufland Konstanz-Petershausen. Find another store number in the page path of
// `filiale.kaufland.de/service/filiale/<name>-<number>.html`.
const DEFAULT_STORE = 'DE5220';
const STORE_LABEL = 'Konstanz-Petershausen';

const HEADERS = {
  Accept: '*/*',
  'Accept-Language': 'de-DE,de;q=0.9',
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/151.0.0.0 Safari/537.36',
  Referer: OFFERS_PAGE,
};

/**
 * Kaufland's own offer sections, mapped to a Category id.
 *
 * Two Kaufland sections merge categories this app keeps apart, so one side wins:
 * `Kaffee, Tee, Süßwaren, Knabberartikel` becomes `suesswaren-snacks`, and
 * `Getränke, Spirituosen` becomes `getraenke`. `Drogerie, Tiernahrung` becomes
 * `gesundheit-schoenheit`. Correct a single Product by hand if the section put it
 * in the wrong aisle.
 */
const SECTION_TO_CATEGORY = {
  'Obst, Gemüse, Pflanzen': 'fruechte-gemuese',
  Bäckerei: 'baeckerei',
  'Molkereiprodukte, Fette': 'kaese-milchprodukte-eier',
  'Fleisch, Geflügel, Wurst': 'fleisch-gefluegel',
  Fisch: 'fisch-meeresfruechte',
  Tiefkühlkost: 'tiefgekuehlt',
  'Feinkost, Konserven': 'konserven-vorraete',
  Grundnahrungsmittel: 'konserven-vorraete',
  'Kaffee, Tee, Süßwaren, Knabberartikel': 'suesswaren-snacks',
  'Getränke, Spirituosen': 'getraenke',
  'Drogerie, Tiernahrung': 'gesundheit-schoenheit',
  // Cleaning supplies are consumables and belong on a shopping list.
  'Sauberkeit im Handumdrehen': 'haushalt',
};

/** Sections that hold no groceries. */
/**
 * Sections that hold no groceries.
 *
 * The line is consumables against durables. Kaufland sells window blinds, bath
 * textiles, and kitchen gadgets on offer; none of those belong on a weekly
 * shopping list, and they would bury the food in the browse grid.
 */
const EXCLUDED_SECTIONS = new Set([
  'Elektro, Büro, Medien',
  'Bekleidung, Auto, Freizeit, Spiel',
  'Mode für dein Workout.',
  'Heim, Haus',
  'Deine Küchenhelfer',
  'Upgrade für dein Bad',
]);

/**
 * Sections that cut across the aisles, such as `Topartikel` or `Rabatt-Monat`.
 * They name no aisle, so they are useless for a Category. An article listed only
 * under such a section is skipped rather than guessed at, and the count is
 * reported.
 */
const PROMOTION_SECTIONS = new Set([
  'Topartikel',
  'Kaufland Card XTRA',
  'Jetzt sparen mit Kaufland Card XTRA',
  'Angebote zum Wochenstart',
  'Rabatt-Monat',
  'Unsere Knüller',
  'Sparen an jeder Ecke!',
  'Mehr kaufen. Mehr sparen.',
  'Extra-Angebote',
  'Kulinarische Reise durch Europa',
  'Markenartikel in Bio-Qualität',
  'Zeit für einen Aperitif',
  'Alles für deine Pflege',
]);

/**
 * The user does not want plants. Kaufland merges plants into
 * `Obst, Gemüse, Pflanzen`, so plants are removed by name instead of by section.
 */
const PLANT_WORDS =
  /pflanze|blume|orchidee|staude|strauch|blumenerde|blumenzwiebel|bonsai|palme|gruenpflanze|grünpflanze/i;

const dryRun = process.argv.includes('--dry-run');
const storeIndex = process.argv.indexOf('--store');
const STORE = storeIndex === -1 ? DEFAULT_STORE : process.argv[storeIndex + 1];

main().catch((error) => {
  console.error(`\nKaufland catalogue fetch failed: ${error.message}`);
  process.exit(1);
});

async function main() {
  console.log(`Store ${STORE} (${STORE === DEFAULT_STORE ? STORE_LABEL : 'custom'})`);

  const storeOffers = await fetchStoreOffers();
  console.log(`Offers valid at this Store : ${storeOffers.size}`);

  const html = await fetchText(OFFERS_PAGE);
  const tiles = parseTiles(html);
  console.log(`Offer tiles on the page   : ${tiles.length}`);

  const { products, stats } = convert(tiles, storeOffers);

  console.log(`Distinct articles on page : ${stats.distinctArticles}`);
  console.log(`  not sold at this Store  : ${stats.notInStore}`);
  console.log(`  non-grocery sections    : ${stats.excludedSection}`);
  console.log(`  only in a themed section: ${stats.noCanonicalSection}`);
  console.log(`  plants removed          : ${stats.plants}`);
  console.log(`\nCatalogue Products: ${products.length}`);

  if (stats.unmapped.size > 0) {
    console.log('\nSections with no Category mapping:');
    for (const section of stats.unmapped) console.log(`  ${section}`);
    console.log('Add each section to SECTION_TO_CATEGORY, or to EXCLUDED_SECTIONS.');
  }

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

  await downloadThumbnails(products);

  const validity = [...storeOffers.values()];
  await mkdir(dirname(OUT_FILE), { recursive: true });
  await writeFile(
    OUT_FILE,
    `${JSON.stringify(
      {
        schemaVersion: 1,
        store: 'kaufland',
        source: `${OFFERS_PAGE} intersected with the offer list of ${STORE}`,
        branch: { name: STORE_LABEL, number: STORE },
        fetchedAt: new Date().toISOString().slice(0, 10),
        validFrom: validity.map((v) => v.dateFrom).sort()[0] ?? null,
        validTo: validity.map((v) => v.dateTo).sort().at(-1) ?? null,
        note:
          'Weekly Kaufland offers for one Store, not the permanent assortment. ' +
          'Re-run to refresh.',
        products,
      },
      null,
      2,
    )}\n`,
    'utf8',
  );
  console.log(`\nWrote data/catalogue-kaufland.json (${products.length} Products)`);
  console.log('Run `npm run analyze` to merge the Catalogue into the Product Base.');
}

// --- fetching ----------------------------------------------------------------

async function fetchText(url) {
  const response = await fetch(url, { headers: HEADERS });
  if (!response.ok) throw new Error(`${url} responded ${response.status}`);
  return response.text();
}

/** Article numbers on offer at one Store, with the validity dates. */
async function fetchStoreOffers() {
  const url = `${HOST}/.kloffers.storeName=${STORE}.json`;
  const entries = JSON.parse(await fetchText(url));
  if (!Array.isArray(entries)) throw new Error(`${url} did not return a list`);

  const byArticle = new Map();
  for (const entry of entries) {
    if (typeof entry?.klNr !== 'string') continue;
    byArticle.set(entry.klNr, { dateFrom: entry.dateFrom ?? null, dateTo: entry.dateTo ?? null });
  }
  if (byArticle.size === 0) throw new Error(`${url} listed no offers. Check the store number.`);
  return byArticle;
}

// --- parsing -----------------------------------------------------------------

const decode = (text) =>
  text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');

const HEADING = /<h[123][^>]*>([\s\S]*?)<\/h[123]>/gi;
const TILE = /<a class="k-product-tile"[^>]*>/gi;

function field(fragment, className) {
  const match = new RegExp(`class="[^"]*${className}[^"]*"[^>]*>([\\s\\S]*?)<\\/`).exec(fragment);
  if (!match) return null;
  const value = decode(match[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
  return value.length === 0 ? null : value;
}

/**
 * Read every offer tile with the section heading it sits under.
 *
 * Headings and tiles are collected with their positions in the document, then
 * merged in document order, so each tile takes the heading that precedes it.
 */
function parseTiles(html) {
  const marks = [];
  for (const match of html.matchAll(HEADING)) {
    const label = decode(match[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (label.length > 0) marks.push({ at: match.index, kind: 'heading', label });
  }
  for (const match of html.matchAll(TILE)) {
    marks.push({ at: match.index, kind: 'tile' });
  }
  marks.sort((a, b) => a.at - b.at);

  const tiles = [];
  let section = null;

  for (let index = 0; index < marks.length; index += 1) {
    const mark = marks[index];
    if (mark.kind === 'heading') {
      section = mark.label;
      continue;
    }
    // A tile ends where the next mark starts. That is enough to read the fields
    // and avoids matching a nested closing tag.
    const fragment = html.slice(mark.at, marks[index + 1]?.at ?? mark.at + 4000);
    const image = /\/is\/image\/schwarz\/([\w-]+)/.exec(fragment)?.[1] ?? null;
    if (image === null) continue;

    const brand = field(fragment, 'k-product-tile__title');
    const subtitle = field(fragment, 'k-product-tile__subtitle');

    tiles.push({
      section,
      image,
      // The numeric prefix is the article number. `00370254FR-1` -> `00370254`.
      artNr: /^\d+/.exec(image)?.[0] ?? null,
      brand,
      subtitle,
      unitText: field(fragment, 'k-product-tile__unit-price'),
      basePrice: field(fragment, 'k-product-tile__base-price'),
      price: field(fragment, 'k-price-tag__price'),
      oldPrice: field(fragment, 'k-price-tag__old-price-line-through'),
      discount: field(fragment, 'k-price-tag__discount'),
    });
  }
  return tiles;
}

// --- conversion --------------------------------------------------------------

function convert(tiles, storeOffers) {
  const stats = {
    distinctArticles: 0,
    notInStore: 0,
    excludedSection: 0,
    noCanonicalSection: 0,
    plants: 0,
    unmapped: new Set(),
  };

  // One article appears in several sections: its own aisle plus themed sections
  // such as `Unsere Knüller`. Group every tile by article first, then pick the
  // one section that names a real aisle.
  const byArticle = new Map();
  for (const tile of tiles) {
    if (tile.artNr === null) continue;
    const existing = byArticle.get(tile.artNr);
    if (existing) existing.push(tile);
    else byArticle.set(tile.artNr, [tile]);
  }
  stats.distinctArticles = byArticle.size;

  const products = [];

  for (const [artNr, group] of byArticle) {
    const offer = storeOffers.get(artNr);
    if (offer === undefined) {
      stats.notInStore += 1;
      continue;
    }
    if (group.every((tile) => EXCLUDED_SECTIONS.has(tile.section ?? ''))) {
      stats.excludedSection += 1;
      continue;
    }

    const named = group.find((tile) => SECTION_TO_CATEGORY[tile.section ?? '']);
    if (named === undefined) {
      // Only themed sections. Guessing an aisle would be worse than skipping.
      stats.noCanonicalSection += 1;
      for (const tile of group) {
        const section = tile.section ?? '';
        if (section && !EXCLUDED_SECTIONS.has(section) && !PROMOTION_SECTIONS.has(section)) {
          stats.unmapped.add(section);
        }
      }
      continue;
    }

    const category = SECTION_TO_CATEGORY[named.section];
    if (!CATEGORY_IDS.has(category)) {
      throw new Error(`SECTION_TO_CATEGORY maps "${named.section}" to unknown "${category}"`);
    }

    // For unbranded produce Kaufland puts the whole description in the title and
    // leaves the subtitle empty.
    const name = [named.brand, named.subtitle].filter(Boolean).join(' ').trim();
    if (name.length === 0) continue;

    if (PLANT_WORDS.test(name)) {
      stats.plants += 1;
      continue;
    }

    products.push({
      artId: `w${artNr}`,
      name,
      shortName: named.subtitle,
      brand: named.subtitle === null ? null : named.brand,
      category,
      price: toNumber(named.price),
      currency: 'EUR',
      oldPrice: toNumber(named.oldPrice),
      // `je kg` means the Product sells by weight. A pack size such as
      // `je 300-g-Schale` is one piece.
      unit: /^je\s*kg\b/i.test(named.unitText ?? '') ? 'kg' : 'pc',
      unitText: named.unitText,
      basePrice: named.basePrice,
      imageName: named.image,
      validFrom: offer.dateFrom,
      validTo: offer.dateTo,
      kaufl: named.section,
    });
  }

  products.sort((a, b) => a.name.localeCompare(b.name, 'de'));
  return { products, stats };
}

function toNumber(text) {
  if (text === null) return null;
  const value = Number(text.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(value) && value > 0 ? value : null;
}

// --- thumbnails --------------------------------------------------------------

async function downloadThumbnails(products) {
  await mkdir(THUMB_DIR, { recursive: true });

  const wanted = new Set();
  let downloaded = 0;
  let failed = 0;
  let unusableShape = 0;

  for (const product of products) {
    product.thumb = null;
    const fileName = `${product.artId}.webp`;

    try {
      const response = await fetch(`${IMAGE_HOST}/${product.imageName}?${THUMB_PRESET}`, {
        headers: HEADERS,
      });
      if (!response.ok) throw new Error(`status ${response.status}`);
      const path = join(THUMB_DIR, fileName);
      await writeFile(path, Buffer.from(await response.arrayBuffer()));

      // The image host scales to width 150 and keeps the source aspect ratio.
      // Some source images are extremely tall, for example 261x1440 for a strip
      // of pet snacks, which becomes an invisible sliver inside a card. No
      // thumbnail reads better than a sliver, so drop the unusable shapes.
      const shape = await aspectRatio(path);
      if (shape !== null && (shape < MIN_ASPECT || shape > MAX_ASPECT)) {
        await unlink(path);
        unusableShape += 1;
        continue;
      }

      wanted.add(fileName);
      product.thumb = `thumbs/kaufland/${fileName}`;
      downloaded += 1;
      process.stdout.write(`\r  thumbnails ${downloaded}/${products.length}`);
    } catch (error) {
      failed += 1;
      console.warn(`\n  no thumbnail for ${product.name}: ${error.message}`);
    }
  }
  process.stdout.write('\r');
  console.log(
    `Thumbnails: ${downloaded} written, ${unusableShape} dropped for shape, ` +
      `${failed} failed`,
  );

  // A file named in data/thumbnails.json belongs to a Receipt Product and must
  // survive, even after the Product leaves the offer list.
  for (const assigned of await assignedThumbnails()) wanted.add(assigned);

  const existing = await readdir(THUMB_DIR).catch(() => []);
  const stale = existing.filter((name) => !wanted.has(name) && /\.(jpg|webp)$/.test(name));
  await Promise.all(stale.map((name) => unlink(join(THUMB_DIR, name))));
  if (stale.length > 0) console.log(`Removed ${stale.length} stale thumbnails`);
}

// A card shows the thumbnail in a wide, short box. Anything far from that shape
// cannot be read at card size.
const MIN_ASPECT = 0.35;
const MAX_ASPECT = 3;

/** Width divided by height, read with sips. Returns null if sips is missing. */
function aspectRatio(path) {
  return new Promise((resolve) => {
    const sips = spawn('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', path]);
    let output = '';
    sips.stdout.on('data', (chunk) => {
      output += chunk;
    });
    sips.on('error', () => resolve(null));
    sips.on('close', () => {
      const width = Number(/pixelWidth:\s*(\d+)/.exec(output)?.[1]);
      const height = Number(/pixelHeight:\s*(\d+)/.exec(output)?.[1]);
      if (!Number.isFinite(width) || !Number.isFinite(height) || height === 0) {
        return resolve(null);
      }
      resolve(width / height);
    });
  });
}

async function assignedThumbnails() {
  const path = join(ROOT, 'data', 'thumbnails.json');
  if (!existsSync(path)) return [];
  const raw = JSON.parse(await readFile(path, 'utf8'));
  const prefix = 'thumbs/kaufland/';
  return Object.values(raw.assignments ?? {})
    .filter((value) => typeof value === 'string' && value.startsWith(prefix))
    .map((value) => value.slice(prefix.length));
}
