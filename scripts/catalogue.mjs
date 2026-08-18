// Store and Category catalogues. The Analyzer writes both into the Product Base
// so the app needs no second source.
//
// Category `order` is the walk order through the Store, not an alphabetical
// order. Shopping Mode groups by Category and sorts by `order`. Change a number
// here if the layout of your Store differs, then run the Analyzer again.
//
// `sonstiges` has order 0, so Free-text Items and unclassified Products appear
// first in Shopping Mode. Those items need attention before you start walking.

export const STORES = [
  {
    id: 'lidl-ch',
    name: 'Lidl Schweiz',
    logo: 'stores/lidl-ch.png',
    color: '#0050AA',
    currency: 'CHF',
    receiptFormat: 'saved purchase-detail HTML page',
  },
  {
    id: 'kaufland',
    name: 'Kaufland',
    logo: null,
    color: '#E10915',
    // Kaufland Konstanz is in Germany, so its prices are in euro. A list can
    // hold items from both Stores, so a total is only meaningful per currency.
    currency: 'EUR',
    receiptFormat: 'Kaufland Card digital receipt (Format Profile not yet recorded)',
    // Store used by scripts/fetch-kaufland-catalogue.mjs.
    branch: { name: 'Konstanz-Petershausen', number: 'DE5220' },
  },
];

// Labels follow the Lidl Schweiz online taxonomy. `konserven-vorraete` is the
// one addition: the taxonomy has no group for canned and dry pantry goods, and
// filing tinned peas under "Fertiggerichte" would be wrong.
export const CATEGORIES = [
  { id: 'sonstiges', label: 'Sonstiges', order: 0 },
  { id: 'fruechte-gemuese', label: 'Früchte & Gemüse', order: 10 },
  { id: 'baeckerei', label: 'Bäckerei', order: 20 },
  { id: 'kaese-milchprodukte-eier', label: 'Käse, Milchprodukte & Eier', order: 30 },
  { id: 'fleisch-gefluegel', label: 'Fleisch & Geflügel', order: 40 },
  { id: 'fisch-meeresfruechte', label: 'Fisch & Meeresfrüchte', order: 50 },
  { id: 'fertiggerichte', label: 'Fertiggerichte', order: 60 },
  { id: 'konserven-vorraete', label: 'Konserven & Vorräte', order: 70 },
  { id: 'oele-gewuerze-saucen', label: 'Öle, Gewürze & Soßen', order: 80 },
  { id: 'kaffee-tee-kakao', label: 'Kaffee, Tee & Kakao', order: 90 },
  { id: 'suesswaren-snacks', label: 'Süßwaren & Snacks', order: 100 },
  { id: 'gesundheit-schoenheit', label: 'Gesundheit & Schönheit', order: 110 },
  { id: 'haushalt', label: 'Haushalt', order: 120 },
  { id: 'tierbedarf', label: 'Tierbedarf', order: 125 },
  { id: 'blumen-pflanzen', label: 'Blumen & Pflanzen', order: 130 },
  { id: 'getraenke', label: 'Getränke', order: 140 },
  { id: 'wein-bier-spirituosen', label: 'Wein, Bier & Spirituosen', order: 150 },
  { id: 'tiefgekuehlt', label: 'Tiefgekühlt', order: 160 },
];

export const CATEGORY_IDS = new Set(CATEGORIES.map((category) => category.id));
