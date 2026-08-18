# 8. Share a code instead of a link

Date: 2026-08-18

## Status

Accepted. Revises the transport chosen in
[ADR-0003](./0003-shared-list-is-the-only-channel-into-shopping-mode.md), which
keeps its decision that a Shared List is the only channel into Shopping Mode.

## Context

ADR-0003 made a link the primary share output, on the reasoning that a link opens
the Import view in one tap.

In use the link never reaches the installed app. Opening it from Telegram loads
Telegram's in-app browser. Choosing "Open in Safari" loads Safari. Neither is the
app on the home screen.

Two platform facts explain it, and neither has a workaround:

1. **iOS has no URL capture for an installed web app.** The Web Share Target API,
   which would let the app register as a share destination, is unimplemented in
   WebKit ([bug 194593](https://bugs.webkit.org/show_bug.cgi?id=194593)), and URL
   capture into an installed iOS web app is not possible at all
   ([web.dev](https://web.dev/learn/pwa/os-integration)).
2. **An installed web app's storage is isolated from the browser.** Every
   home-screen icon gets its own container, and nothing is shared with Safari
   ([WebKit bug 181849](https://bugs.webkit.org/show_bug.cgi?id=181849),
   [MDN](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Installing)).

Fact 2 is the worse half. Even when the link does open in Safari and the list
imports, it imports into a different container: Safari asks for the passphrase
again, and the home-screen app never sees the list.

## Decision

Stop sharing a link. Share a Share Code: the same compressed payload as one line
of text, put on the clipboard.

- The Shopping List view offers two actions, `Code kopieren` and
  `JSON-Datei teilen`. The link and the redundant `JSON kopieren` are removed.
- The clipboard carries a header line and then the code, so a block of characters
  in a chat is recognisable:

  ```
  Einkaufsliste 2026-08-18 · 4 Positionen
  2hZJNi9swEIb_ipmzZSTnYxPd0t1L6aWwS…
  ```

- The Import view searches pasted text for a code rather than requiring the code
  alone. A header line, a forwarding note, surrounding whitespace, and a whole
  share link from an older version all import.
- The `#/import?d=` route stays, so links already sent still work.

## Consequences

Good:

- The handoff reaches the installed app, which no link could.
- Nothing depends on which browser a messenger prefers.
- The payload still never touches a server, as with the fragment before it.
- Two share actions instead of four, and the primary one is the one that works.

Bad:

- More taps than a link promised: copy the message, open the app, tap paste,
  confirm. iOS also asks for permission the first time the app reads the
  clipboard.
- The message is an opaque block of characters. The header line explains it, but
  it is not pretty in a chat.
- Nothing prevents the pair from sending a stale code twice; the header line's
  date is the only clue.
- A messenger that mangles long unbroken strings would break the code. Telegram
  does not. `JSON-Datei teilen` is the fallback if another one does.

## What was rejected

- **QR code.** Works, and needs an encoder plus a scanner in the bundle, and both
  people in the same room.
- **A JSON file through Files.** Works, and costs more taps than the clipboard.
- **Keeping the link.** Only ever usable in a browser copy of the app, with a
  second passphrase entry and a list the installed app cannot see.
