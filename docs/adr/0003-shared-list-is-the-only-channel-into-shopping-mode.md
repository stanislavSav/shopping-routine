# 3. A Shared List is the only channel into Shopping Mode

Date: 2026-08-17

## Status

Accepted. The transport is revised by
[ADR-0008](./0008-share-a-code-instead-of-a-link.md): a link cannot reach an
installed web app on iOS, so the payload is copied as text instead.

## Context

Shopping Mode could read the local Shopping List directly. On one phone that
saves an export step and an import step every week.

The normal flow uses two phones. One person plans the list on their phone. The
other person shops with the list on their phone. The two phones share no storage.

A design that lets Shopping Mode read the local Shopping List would create two
code paths: the local path, used rarely, and the import path, used every week.
The rare path is the one that stays untested, and the weekly path is the one that
must not fail in a store.

## Decision

Shopping Mode renders an imported Shared List only. Shopping Mode never reads the
Shopping List.

The Shopping List view offers three share outputs, all carrying the same Shared
List document:

- a link with the payload in the URL fragment, which opens the Import view
  directly,
- the raw JSON on the clipboard,
- a `.json` file for the iOS share sheet.

A Shared List carries the item name for every item, including every Free-text
Item. A receiver with an older Product Base still reads every item.

## Consequences

Good:

- One code path into Shopping Mode, and that path is the one used every week.
- Planning and shopping cannot interfere. The shopper's taps never touch the
  planner's draft list.
- The link carries the payload in the fragment, so the list never reaches a
  server. GitHub Pages sees a request for the app, not for the list.

Bad:

- Planning and shopping on one phone still costs a share and an import. The link
  reduces that to one tap each, but the steps remain.
- A long list makes a long link. A 15-item list compresses to roughly 600
  characters, which messengers handle, but there is no hard upper bound.
- The shopper cannot add an item to the planner's list. The shopper can only mark
  items as bought.
