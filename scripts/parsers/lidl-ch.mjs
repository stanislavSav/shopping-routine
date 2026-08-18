// Format Profile: Lidl Schweiz saved purchase-detail page.
//
// The page renders the receipt inside <pre>. Every article line is a
// <span class="article"> that carries the data the Analyzer needs:
//
//   <span id="purchase_list_line_6" class="article"
//         data-art-id="0080000" data-art-quantity="2.366"
//         data-unit-price="1.19" data-tax-type="A"
//         data-art-description="Bananen">Bananen        2.82 A</span>
//
// A multipack line and a weight line repeat the same span with the same
// attributes. The repeated span holds the breakdown text instead of the
// description:
//
//   <span ... data-art-description="Bananen">  2.366 kg x 1.19   CHF/kg</span>
//   <span ... data-art-description="Bio Gemüsemais">    2 x 1.49      </span>
//
// The parser detects a breakdown line by the inner text and never counts the
// breakdown line as a second article. The breakdown line states the unit:
// `CHF/kg` means the Product sells by weight.

const ARTICLE_SPAN =
  /<span\s+id="purchase_list_line_\d+"\s+class="article"([^>]*)>([\s\S]*?)<\/span>/g;

const BREAKDOWN_TEXT = /^\s*[\d.]+\s*(?:kg|g|l|ml)?\s*x\s*[\d.]+/i;

function attributes(raw) {
  const found = {};
  for (const match of raw.matchAll(/data-([a-z-]+)="([^"]*)"/g)) {
    found[match[1]] = match[2];
  }
  return found;
}

function decodeEntities(text) {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function plainText(html) {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '');
  return decodeEntities(withoutScripts.replace(/<[^>]+>/g, '\n'));
}

/**
 * Parse one saved Lidl Schweiz purchase-detail page.
 *
 * @param {string} html      file content
 * @param {string} fileName  file name without extension, used as date fallback
 * @returns {{date: string, branch: {name: string, number: string}|null,
 *            currency: string, total: number|null,
 *            items: Array<{artId: string, name: string, quantity: number,
 *                          unit: 'pc'|'kg', unitPrice: number}>}}
 */
export function parseLidlChReceipt(html, fileName) {
  // The receipt body lives in <pre>. The branch address sits outside <pre>,
  // in the "Einkauf getätigt in" section, so both texts are needed.
  const receiptText = plainText(/<pre>([\s\S]*?)<\/pre>/.exec(html)?.[1] ?? '');
  const pageText = plainText(html);

  const byArtId = new Map();
  let previous = null;

  for (const match of html.matchAll(ARTICLE_SPAN)) {
    const data = attributes(match[1]);
    const inner = decodeEntities(match[2]);
    const artId = data['art-id'];
    if (!artId) continue;

    // The breakdown line repeats the previous article. Read the unit and skip.
    if (BREAKDOWN_TEXT.test(inner)) {
      if (previous && /CHF\s*\/\s*kg/i.test(inner)) previous.unit = 'kg';
      continue;
    }

    const quantity = Number(data['art-quantity'] ?? '1');
    const unitPrice = Number(data['unit-price'] ?? '0');
    const name = (data['art-description'] ?? '').trim();

    const existing = byArtId.get(artId);
    if (existing) {
      // The same Product on two separate lines of one Receipt.
      existing.quantity += quantity;
      existing.unitPrice = unitPrice;
      previous = existing;
      continue;
    }

    const item = { artId, name, quantity, unit: 'pc', unitPrice };
    byArtId.set(artId, item);
    previous = item;
  }

  return {
    date: receiptDate(receiptText, fileName),
    branch: branchOf(pageText),
    currency: /data-currency="([A-Z]{3})"/.exec(html)?.[1] ?? 'CHF',
    total: totalOf(receiptText),
    items: [...byArtId.values()],
  };
}

function receiptDate(text, fileName) {
  const printed = /\b(\d{2})\.(\d{2})\.(\d{4})\b/.exec(text);
  if (printed) return `${printed[3]}-${printed[2]}-${printed[1]}`;

  const fromFileName = /^(\d{4}-\d{2}-\d{2})/.exec(fileName);
  if (fromFileName) return fromFileName[1];

  throw new Error(`No date found in receipt ${fileName}`);
}

function branchOf(text) {
  const match = /([^\n(]+?)\s*\(Fil\.Nr\.\s*(\d+)\)/.exec(text);
  if (!match) return null;
  return { name: match[1].trim(), number: match[2] };
}

function totalOf(text) {
  const match = /Dein Lidl Preis\s*\n?\s*([\d.]+)/.exec(text.replace(/\s{2,}/g, ' '));
  return match ? Number(match[1]) : null;
}
