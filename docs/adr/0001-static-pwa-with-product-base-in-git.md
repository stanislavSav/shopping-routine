# 1. Static PWA with the Product Base in git

Date: 2026-08-17

## Status

Accepted. Superseded in part by
[ADR-0005](./0005-encrypt-the-product-base-instead-of-authenticating.md), which
answers the public-site risk named at the end of this record.

## Context

The app must rank Products by how often the user buys them, must work on an
iPhone home screen, and must work inside a store where the mobile connection is
poor.

The ranking data comes from Lidl Plus Receipts, which the user saves as HTML
files. Somebody has to store that data and serve it to two phones.

A server with a database would be the usual answer. That answer costs an account,
a deployment, a backup story, and a login on both phones, for a data set of a few
hundred rows that changes once a week.

## Decision

Ship a static build. Keep the Product Base as a JSON file in git. Serve the build
from GitHub Pages. Install the app on the phone through Safari.

- The Analyzer runs on the user's Mac, writes `public/data/products.json`, and the
  user commits the file.
- The app fetches that file at runtime. A service worker caches the file, so the
  app opens offline with the last known Product Base.
- Phone-local state stays in `localStorage`. Nothing syncs.

## Consequences

Good:

- No server, no account, no database, no login, no cost.
- Every change of the ranking is a commit. The history of the Product Base is the
  git history, and a wrong Analyzer run is one `git revert` away.
- The app works offline in the store, which is where the app is used.

Bad:

- The ranking updates only when the user runs the Analyzer and pushes. There is
  no live update.
- Phone-local state is lost if the user clears Safari data. Only the Shopping List
  draft and the bought state are affected, never the Product Base.
- Publishing the Product Base to a public GitHub Pages site would publish the
  user's shopping habits. ADR-0005 closes this by encrypting the published file
  and keeping the plaintext and the receipts out of the repository.
