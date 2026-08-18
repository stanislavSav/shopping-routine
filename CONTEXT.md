# Context

Glossary for the shopping-routine app. One term for one concept. No implementation
details.

## Store

A retail chain the user buys from. A Store is the top-level selection in the app.
Current Stores: `Lidl Schweiz`, `Kaufland`.

A Store issues its own Article IDs. Two Stores never share an Article ID space.

A Store has one currency. Lidl Schweiz prices in CHF; Kaufland Konstanz is in
Germany and prices in EUR. A Shopping List can hold items from both, so an
estimated total exists per currency and never as one mixed number.

## Article ID

The identifier a Store prints for a Product on its Receipts. Example: `0080000`
for `Bananen` at Lidl Schweiz. An Article ID is stable across Receipts, so the
Article ID is the identity of a Product.

An Article ID is unique inside one Store only.

## Product

One buyable item at one Store, identified by Article ID. A Product belongs to
exactly one Store.

A Product has one of two sources:

- **Receipt Product** — the Product appears on at least one Receipt. Purchase
  Count is greater than zero. The Receipt is the source of the name, the unit,
  the Usual Quantity, and the Last Price.
- **Catalogue Product** — the Product comes from a Catalogue. Purchase Count is
  zero. A Catalogue Product exists so the user can put an item on a Shopping
  List before the item ever appears on a Receipt.

When a Catalogue Product appears on a Receipt, the Analyzer creates a Receipt
Product for the Receipt Article ID. The two Products describe the same item but
carry different Article IDs, because a Store issues one Article ID space for
Receipts and another for the website.

## Catalogue

The list of Products a Store publishes online, with a name, a price, a Category,
and a thumbnail per Product.

A Catalogue is a dated snapshot. The lidl.ch Catalogue lists the current offers,
not the permanent assortment, so a Catalogue Product can leave the Catalogue.
Refreshing a Catalogue replaces the whole Catalogue. Refreshing never changes a
Receipt Product.

## Product Base

The authoritative set of Products, both Receipt Products and Catalogue Products.
The Analyzer is the only writer of the Product Base.

The Product Base exists in two forms:

- **plaintext**, in `data/products.json`. Never committed, and never inside
  `public/`, so no build can publish it.
- **encrypted**, in `public/data/products.enc`. Committed, published, and the only
  form the app downloads.

## Passphrase

The shared secret that decrypts the Product Base. Both phones use the same
Passphrase. The user types the Passphrase once per phone.

A phone stores the key derived from the Passphrase, not the Passphrase.

## Receipt

The record of one completed shopping trip at one Store on one date. A Receipt
lists the Products bought and the quantities.

## Purchase Count

The number of distinct Receipts that contain a Product. Purchase Count is the
rank key of a Product. Purchase Count comes only from Receipts. Marking an item
as bought in Shopping Mode does not change Purchase Count.

Products with an equal Purchase Count rank by the date of the most recent
Receipt that contains the Product.

## Planning Phone

The phone that browses the Product Base and builds the Shopping List. In the
normal flow the Planning Phone belongs to the person who plans, not to the
person who shops.

## Shopping Phone

The phone that imports a Shared List and runs Shopping Mode. The Shopping Phone
keeps no ranking state.

A Shared List is the only channel between the Planning Phone and the Shopping
Phone.

## Analyzer

The procedure that reads new Receipts, adds new Products to the Product Base,
and recomputes Purchase Count. The user runs the Analyzer from time to time. The
Analyzer is written as instructions for an AI agent, not as application code.

## Format Profile

The description of how one Store writes a Receipt: which markup or text carries
the Article ID, the description, the quantity, and the price. The Analyzer holds
one Format Profile per Store. If a Store has no Format Profile, the Analyzer
inspects the first Receipt of that Store and writes the Format Profile.

## Category

The section of the Store a Product belongs to, taken from the Store taxonomy.
Example: `Früchte & Gemüse`. The Analyzer assigns the Category. The Category
orders items in Shopping Mode, because Category order matches the walk order
through the Store.

A Category label is always German, in every interface language. A Category label
belongs to the Store taxonomy, like a Product name.

## Last Price

The unit price of a Product on the most recent Receipt that contains the Product.
For a Catalogue Product, Last Price is the price the Catalogue states. Last Price
is an estimate. Last Price ignores current promotions.

## Thumbnail

A small picture of a Product, stored in the repository so the picture works
offline. A Thumbnail comes from a Catalogue.

A Receipt Product has no Thumbnail of its own. A Thumbnail reaches a Receipt
Product through an assignment, which survives a Catalogue refresh.

## Usual Quantity

The quantity of a Product the user normally buys, computed by the Analyzer from
the Receipts. A Product with no Receipt history has a Usual Quantity of 1 piece.

## Step

The amount one extra tap adds to a List Item. Step is 1 piece for a piece
Product and 0.5 kg for a weight Product.

## Shopping List

The set of items the user plans to buy on the next trip. One Shopping List holds
items from more than one Store. The Shopping List lives on the phone.

## List Item

One entry of a Shopping List, with a quantity. A List Item is one of two kinds:

- **Product Item** — references a Product by Store and Article ID.
- **Free-text Item** — carries a name only, typed by the user. A Free-text Item
  has no Article ID and no Purchase Count. A Free-text Item takes the Store that
  was selected when the user typed the name. A Free-text Item never enters the
  Product Base directly. When a Free-text Item appears on a later Receipt, the
  Analyzer adds the matching Product to the Product Base.

  A Shared List carries every Free-text Item, so the Shopping Phone shows the
  items the Planning Phone typed.

## Shared List

A Shopping List encoded as a JSON document for transfer. A Shared List carries
item names, so a receiver with an older Product Base still reads every item.

## Share Code

A Shared List compressed into one line of text. The Share Code is the only
channel that reaches the installed app on the Shopping Phone.

A link cannot serve as that channel. iOS has no URL capture for an installed web
app, so a link opens a browser instead of the app, and an installed app's storage
is isolated from the browser, so a list imported in the browser stays invisible to
the app.

The user copies the Share Code on the Planning Phone, sends the text through any
messenger, and pastes it into the Import view on the Shopping Phone. The Import
view finds the Share Code inside surrounding text, so a header line or a
forwarding note does no harm.

## Shopping Mode

The view the user opens in the Store. Shopping Mode shows an imported Shared
List, groups items by Store and Category, and hides an item when the user marks
the item as bought. Shopping Mode never shows the Shopping List directly; a
Shared List must be imported first.

Inside one Store group, Shopping Mode places the `Sonstiges` group first. The
`Sonstiges` group holds the Free-text Items of that Store.
