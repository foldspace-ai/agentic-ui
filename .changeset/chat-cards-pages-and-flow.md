---
"@foldspace_npm/agentic-ui": minor
---

Chat cards no longer scroll inside the chat: a long list shows five rows on a page with arrows (up to 15 when the app asks), "Show all" and the scroll boxes are gone, and a card never gets shorter while the user works in it. `FileUpload` puts the template first as step 1 and takes the files out of a dropped folder. New `flow()` shows several components in one action and gives one answer with every step's result.

Fixed: a number that counts up (ReportCanvas, KpiTiles, Chart) could start far below zero on a busy page and take seconds to settle. It now starts at zero and ends on time.
