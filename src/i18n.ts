// Interface language. German is the default. Ukrainian is the alternative.
//
// Product names and Category labels are never translated. Both belong to the
// Store taxonomy, and a translated Product name would no longer match the
// Product Base.

export type Lang = 'de' | 'uk';

export const LANGS: Lang[] = ['de', 'uk'];

export const LANG_NAMES: Record<Lang, string> = {
  de: 'Deutsch',
  uk: 'Українська',
};

const de = {
  appName: 'Einkaufsroutine',

  navStores: 'Läden',
  navList: 'Liste',
  navShop: 'Einkaufen',
  navSettings: 'Mehr',

  loading: 'Wird geladen …',
  loadFailed: 'Produktbasis nicht geladen',
  retry: 'Erneut versuchen',

  unlockHint: 'Die Produktdaten sind verschlüsselt. Gib das Passwort ein.',
  unlockPlaceholder: 'Passwort',
  unlock: 'Entsperren',
  unlocking: 'Wird entschlüsselt …',
  unlockFailed: 'Falsches Passwort.',
  unlockOncePerPhone: 'Einmal pro Handy. Danach öffnet die App direkt, auch offline.',
  insecureTitle: 'Diese Adresse kann die Daten nicht entschlüsseln.',
  insecureHint:
    'Der Browser stellt Web Crypto nur über HTTPS oder localhost bereit. Über ' +
    'http:// mit einer IP-Adresse fehlt die Funktion, deshalb schlägt jedes ' +
    'Passwort fehl. Öffne die App über die GitHub-Pages-Adresse.',

  storesTitle: 'Laden wählen',
  storeProducts: 'Produkte',
  storeEmpty: 'Noch keine Produkte. Kassenbon hinzufügen und den Analyzer starten.',

  searchPlaceholder: 'Produkt suchen',
  filterAll: 'Alle',
  filterBought: 'Schon gekauft',
  addOwn: 'Eigenes Produkt',
  ownNamePlaceholder: 'Name, zum Beispiel Batterien AA',
  add: 'Hinzufügen',
  cancel: 'Abbrechen',
  onList: 'auf der Liste',
  priceFrom: 'ca.',

  listTitle: 'Einkaufsliste',
  listEmpty: 'Die Liste ist leer. Wähle einen Laden und tippe auf Produkte.',
  listCount: 'Positionen',
  estimated: 'Geschätzt',
  priceNote: 'Preise vom letzten Kassenbon',
  ownItem: 'Eigenes Produkt',
  remove: 'Entfernen',
  clearList: 'Liste leeren',
  clearListConfirm: 'Die ganze Liste löschen?',

  shareTitle: 'Liste teilen',
  shareHint:
    'Code kopieren, in Telegram senden. Auf dem anderen Handy die App vom ' +
    'Homescreen öffnen und unter Einkaufen einfügen.',
  copyCode: 'Code kopieren',
  shareFile: 'JSON-Datei teilen',
  copied: 'Kopiert',
  shareFailed: 'Kopieren nicht möglich.',

  importTitle: 'Liste importieren',
  importHint: 'Die ganze Nachricht mit dem Code einfügen. Der Code wird erkannt.',
  importPastePlaceholder: 'Nachricht oder Code hier einfügen',
  importFromClipboard: 'Aus Zwischenablage einfügen',
  importRead: 'Einlesen',
  importInvalid: 'Kein gültiger Listen-Code.',
  importPreview: 'Gefundene Liste',
  importConfirm: 'Liste übernehmen',
  importReplaces: 'Eine Liste ist bereits im Einkauf offen. Der Import ersetzt sie.',
  clipboardFailed: 'Zwischenablage nicht lesbar. Text einfügen und Einlesen tippen.',

  shopTitle: 'Einkaufen',
  shopEmpty: 'Keine Liste importiert.',
  shopEmptyHint: 'Die geteilte Liste vom anderen Handy importieren.',
  goToImport: 'Zum Import',
  open: 'Offen',
  bought: 'Gekauft',
  undoHint: 'Falsch getippt? Gekauft öffnen und den Artikel antippen.',
  allBought: 'Alles erledigt.',
  finish: 'Einkauf beenden',
  finishConfirm: 'Einkauf beenden und importierte Liste verwerfen?',
  importedAt: 'Importiert',

  settingsTitle: 'Mehr',
  language: 'Sprache',
  dataTitle: 'Produktbasis',
  dataGeneratedAt: 'Stand',
  dataProducts: 'Produkte',
  dataReceipts: 'Kassenbons',
  dataFromReceipts: 'Davon gekauft',
  dataCatalogue: 'Aus dem Angebot',
  dataCatalogueNote: 'Angebote von lidl.ch, nicht das ganze Sortiment.',
  reloadData: 'Produktbasis neu laden',
  installTitle: 'Auf dem Homescreen',
  installHint: 'In Safari teilen antippen, dann Zum Home-Bildschirm.',
  resetTitle: 'Zurücksetzen',
  resetLocal: 'Liste und Einkauf löschen',
  resetConfirm: 'Einkaufsliste und importierten Einkauf löschen?',
} as const;

type Dictionary = Record<keyof typeof de, string>;

const uk: Dictionary = {
  appName: 'Список покупок',

  navStores: 'Магазини',
  navList: 'Список',
  navShop: 'Покупки',
  navSettings: 'Ще',

  loading: 'Завантаження …',
  loadFailed: 'База товарів не завантажилась',
  retry: 'Спробувати ще раз',

  unlockHint: 'Дані про товари зашифровані. Введіть пароль.',
  unlockPlaceholder: 'Пароль',
  unlock: 'Розблокувати',
  unlocking: 'Розшифрування …',
  unlockFailed: 'Неправильний пароль.',
  unlockOncePerPhone: 'Один раз на телефон. Далі застосунок відкривається одразу, навіть офлайн.',
  insecureTitle: 'За цією адресою неможливо розшифрувати дані.',
  insecureHint:
    'Браузер надає Web Crypto лише через HTTPS або localhost. Через http:// з ' +
    'IP-адресою ця функція відсутня, тому будь-який пароль не працює. ' +
    'Відкрийте застосунок за адресою GitHub Pages.',

  storesTitle: 'Виберіть магазин',
  storeProducts: 'товарів',
  storeEmpty: 'Товарів ще немає. Додайте чек і запустіть аналізатор.',

  searchPlaceholder: 'Пошук товару',
  filterAll: 'Усі',
  filterBought: 'Вже купували',
  addOwn: 'Свій товар',
  ownNamePlaceholder: 'Назва, наприклад Batterien AA',
  add: 'Додати',
  cancel: 'Скасувати',
  onList: 'у списку',
  priceFrom: 'бл.',

  listTitle: 'Список покупок',
  listEmpty: 'Список порожній. Виберіть магазин і торкайтесь товарів.',
  listCount: 'позицій',
  estimated: 'Приблизно',
  priceNote: 'Ціни з останнього чека',
  ownItem: 'Свій товар',
  remove: 'Прибрати',
  clearList: 'Очистити список',
  clearListConfirm: 'Видалити весь список?',

  shareTitle: 'Поділитися списком',
  shareHint:
    'Скопіюйте код і надішліть у Telegram. На іншому телефоні відкрийте ' +
    'застосунок з головного екрана і вставте його в розділі Покупки.',
  copyCode: 'Копіювати код',
  shareFile: 'Надіслати файл JSON',
  copied: 'Скопійовано',
  shareFailed: 'Не вдалося скопіювати.',

  importTitle: 'Імпорт списку',
  importHint: 'Вставте все повідомлення з кодом. Код буде розпізнано.',
  importPastePlaceholder: 'Вставте повідомлення або код',
  importFromClipboard: 'Вставити з буфера',
  importRead: 'Прочитати',
  importInvalid: 'Недійсний код списку.',
  importPreview: 'Знайдений список',
  importConfirm: 'Прийняти список',
  importReplaces: 'Один список уже відкритий у покупках. Імпорт замінить його.',
  clipboardFailed: 'Буфер недоступний. Вставте текст і торкніться Прочитати.',

  shopTitle: 'Покупки',
  shopEmpty: 'Список не імпортовано.',
  shopEmptyHint: 'Імпортуйте список, надісланий з іншого телефона.',
  goToImport: 'До імпорту',
  open: 'Залишилось',
  bought: 'Куплено',
  undoHint: 'Торкнулись помилково? Відкрийте Куплено і торкніться товару.',
  allBought: 'Усе куплено.',
  finish: 'Завершити покупки',
  finishConfirm: 'Завершити покупки і видалити імпортований список?',
  importedAt: 'Імпортовано',

  settingsTitle: 'Ще',
  language: 'Мова',
  dataTitle: 'База товарів',
  dataGeneratedAt: 'Станом на',
  dataProducts: 'товарів',
  dataReceipts: 'чеків',
  dataFromReceipts: 'З них купували',
  dataCatalogue: 'З акцій',
  dataCatalogueNote: 'Акції з lidl.ch, не весь асортимент.',
  reloadData: 'Оновити базу товарів',
  installTitle: 'На головний екран',
  installHint: 'У Safari торкніться Поділитись, потім На екран «Домів».',
  resetTitle: 'Скинути',
  resetLocal: 'Видалити список і покупки',
  resetConfirm: 'Видалити список покупок і імпортовані покупки?',
};

export const DICTIONARIES: Record<Lang, Dictionary> = { de, uk };

export type TranslationKey = keyof Dictionary;
