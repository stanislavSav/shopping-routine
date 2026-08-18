# 7. Design system adapted from beautifului.dev

Date: 2026-08-18

## Status

Accepted

## Context

The user asked to rework the interface according to
[beautifului.dev](https://www.beautifului.dev/).

That site is a component library of **AI-native interface primitives**: chat
composers, streaming text, thinking traces, tool chips, approval cards, diff
tables. It states no design rules, so there is nothing to follow literally, and
most of its twenty components have no counterpart in a shopping list. This app has
no agent, no chat, and no streaming.

What the site does have is a coherent visual language, and a handful of its
patterns map cleanly onto this app:

| Reference pattern | Used for                                    |
| ----------------- | ------------------------------------------- |
| Task Rows         | Shopping Mode rows, Shopping List rows      |
| Tool Chips        | Category filter chips                       |
| Segmented control | the language switch                         |
| Numbered sections | the section headings in the settings view   |
| Sidebar Nav       | the active state of the tab bar             |

## Decision

Adopt the reference's visual language and the patterns above. The tokens were read
from the running site rather than guessed:

- palette, both themes, in oklch
- hairline 1 px borders, 10 px radius, `0 1px 2px oklch(0 0 0 / 6%)` shadow
- Inter with `-0.01em` tracking, headings at `-0.02em`
- JetBrains Mono with tabular numerals for **every** number in the app
- near-monochrome, with one green reserved for a completed state
- a narrow centred content column

Both fonts are self-hosted from `public/fonts`, 80 kB together, latin subset,
variable weights. A font CDN would have broken offline use and leaked a request
to a third party on every launch.

**Two deliberate deviations from the reference:**

1. **Contrast.** The reference muted grey measures 2.72:1 against its surface in
   the light theme and 3.08:1 in the dark theme. That is acceptable for decorative
   captions on a marketing site and not acceptable for a list read under shop
   lighting. The lightness was lifted until both pass WCAG AA, at 4.6:1 and 5.0:1,
   keeping the hue.
2. **Touch sizes.** The reference is a documentation site read on a desktop, with
   14 px body text and 11.5 px controls. Every tap target here stays at least
   44 px and every text input stays at 16 px, because iOS zooms the viewport on a
   smaller input. The reference's small sizes are used only on text nobody taps.

Emoji tab icons were replaced with stroke icons that inherit `currentColor`, since
emoji are neither monochrome nor consistent between platforms.

## Consequences

Good:

- One token set drives every view, so the app reads as one design rather than a
  set of screens.
- Tabular numerals mean quantities and prices line up between rows and a changing
  quantity no longer shifts the layout.
- The app is legible in a shop, which the reference palette alone would not have
  achieved.

Bad:

- 80 kB of fonts are downloaded on first visit and committed to the repository.
- The design no longer matches iOS conventions. A home-screen app in Inter with a
  custom tab bar looks like a web app, not like a native one. That is the
  reference's look, and it was the request.
- The reference is a moving target with no versioned tokens. If the site
  restyles, this ADR is the only record of what its values were.

## Follow-up found while implementing

Two service worker faults surfaced, both invisible without measurement:

- Cached responses carried `Vary: Origin`, and `cache.match` honours `Vary` by
  default, so a font request never matched its own cache entry. Every lookup now
  passes `ignoreVary: true`.
- A worker does not intercept the requests of the page that registered it, so the
  first visit cached nothing and the app was offline-ready only from the second
  visit. The worker now warms the cache at install time, using the document as the
  asset manifest and the stylesheets as the font manifest.

`scripts/check-build.mjs` was added because the font bug failed silently: a wrong
`url()` in the CSS 404s, and the app simply renders in a system font. The check
fails the build when a CSS `url()` does not resolve, when the encrypted Product
Base is missing, or when the plaintext would be published.
