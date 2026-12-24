---
"@foldspace_npm/agentic-ui": minor
---

Chat cards no longer scroll inside the chat: a long list shows five rows on a page with arrows (up to 15 when the app asks), "Show all" and the scroll boxes are gone, and a card never gets shorter while the user works in it. `FileUpload` puts the template first as step 1 and takes the files out of a dropped folder. New `flow()` shows several components in one action and gives one answer with every step's result.

Fixed: a number that counts up (ReportCanvas, KpiTiles, Chart) could start far below zero on a busy page and take seconds to settle. It now starts at zero and ends on time.

The default `primary` is now the brand blue `#1842ef` (was `#3248f2`). An app that sets its own `primary` sees no change.

In dark, the default `primary` stays the brand blue `#1842ef` with white text on it; where the primary is text, a line or a focus ring, the default dark uses the lighter `#7992f6` (new CSS variable `--aui-primary-text`). A theme with its own `primary` looks as before.

Removed, with nothing kept for compatibility: the `ShowMore` part and its `ShowMoreProps`, and the `showAll` and `showLess` labels of the cards that turn pages now. `RecordsList` keeps `showAll` for its link to the app, and its default text is "Open all {total} {noun}".
