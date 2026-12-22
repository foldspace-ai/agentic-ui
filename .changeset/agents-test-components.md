---
"@foldspace_npm/agentic-ui": minor
---

An AI agent can test the components on a page without selectors. `startTesting()` from `./testing` (and in the CDN's `agentic-ui.mjs` and `agentic-ui.js`) adds `window.agenticUiTesting`: `snapshot()` lists every component with its state and controls, and `act()` presses or fills one in like a person. Submits are refused unless you start it with `{ allowSubmit: "always" }`. Every control now has a stable name, `data-fs-control`, and `data-fs-kind` says what pressing it does; `testId` puts a `data-testid` on a component. Snapshots of the components' HTML in your tests change once.
