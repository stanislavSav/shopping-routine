# 2. Receipts are the only source of Purchase Count

Date: 2026-08-17

## Status

Accepted

## Context

The browse grid ranks Products by Purchase Count. Two sources of that count are
available:

1. The Receipts, read by the Analyzer.
2. The taps in Shopping Mode, where the user marks an item as bought.

Using both sources double counts. A user marks Bananen as bought on Saturday, and
on Sunday the Analyzer reads the Receipt of that same trip. One purchase raises
the count twice, and the ranking drifts away from what the Receipts support.

A first design avoided the double count with a disposable phone-local Hint: a
tie-breaker that the Analyzer deleted once a Receipt covered the same date.

Then the real flow turned out to be two phones. One person plans the list on their
phone. Another person shops with the list on their phone. The ranking is browsed
on the planning phone, and the buying happens on the shopping phone. A Hint
created while shopping lands on the phone that never shows the ranking.

## Decision

Purchase Count comes only from Receipts. Marking an item as bought changes no
ranking data, on any phone.

Products with an equal Purchase Count rank by the date of the most recent Receipt
that contains the Product.

The Hint concept is removed.

## Consequences

Good:

- One source of truth. The ranking is reproducible from the Receipts alone, and a
  fresh install shows the same order as an old install.
- No phone-local ranking state, so no reconciliation, no expiry rule, and no
  double counting.
- The person who holds the Receipts closes the loop for both phones with one
  Analyzer run and one push.

Bad:

- The ranking does not move between Analyzer runs. A newly discovered Product
  stays at the bottom of the grid until the next Receipt is analyzed.
- A purchase made without a Receipt never reaches the ranking.
