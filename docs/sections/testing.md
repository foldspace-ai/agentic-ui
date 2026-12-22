Every control has a role and a name from `labels`, so Testing Library (and an agent's UI driver) finds it: the card is a `region` named by its title, each KPI tile a `group` named "{label}: {value}", each sparkline an `img` named "{label} trend", links and buttons by their text (`"Try again"` in the error state). Rename them through `labels`.

**An AI agent that tests the page (you, maybe).** Don't look for selectors: start the testing API. It lists every component on the page with its state and its controls by name, and presses and fills them in like a person: on the real element, and never one that is hidden, disabled or covered. It is off until the page, or you, calls `startTesting()`:

```js
import { startTesting } from "@foldspace_npm/agentic-ui/testing"; // on test pages only

startTesting(); // adds window.agenticUiTesting, for an agent that drives the browser
```

On a page that doesn't call it, run this in the page: `(await import("/agentic-ui/agentic-ui.mjs")).startTesting()`, with the address where the app serves the package's `cdn/agentic-ui.mjs`. With the script tag it is `AgenticUI.startTesting()`. It finds the components of the app's own bundle too.

```js
export async function testTheDeal() {
  const { snapshot, act } = window.agenticUiTesting;
  snapshot().text;
  // new-deal (FormApproval, ready): … Controls: field:amount, field:stage, cancel, submit.
  await act("new-deal", "field:amount", 5000);
  // { ok: true, text: 'Set "field:amount". …', card: { phase: "ready", controls: […], … } }
  await act("new-deal", "submit");
  // { ok: false, text: 'Refused: "submit" sends or changes something, and this page does not allow a test to do that. …' }
}
```

- **Submits are refused** until you allow them (everything of kind `commit`: Submit, Confirm, Save, an upload's Try again), so a test doesn't change real data by accident. Your other callbacks do run: `onCancel` on Cancel, `retry` on an error's Try again, `onRecordClick` on a row. To allow submits: `startTesting({ allowSubmit: "always" })`, where the page's `onSubmit` is a stub or a test account. Then `act("new-deal", "submit")` presses it, waits for the answer, and says what is missing or failed.
- **`snapshot()`** gives `{ text, cards }`. Each card has what `handle.screen()` says (`component`, `phase`, `text`, `shown`, `selected`, `edited`), its `ref`, and `controls`: `name`, `kind`, `label`, `value`, `options`, `blocked` ("hidden" or "disabled") and `problem`. A password or a field marked `sensitive: true` is `"(hidden)"`.
- **`act(ref, control, value?)`** presses a button, or sets a field (a text or a number), a select (one of its `options`), or a checkbox, an option or a switch (`true` or `false`). It never throws: `{ ok, text, card }` says what happened, or why not. `ok` is false when it was refused, and when the card or your app says that it failed: a field that is missing, a callback that threw, a submit that went through only in part.
- **`ref`** is the component's `testId`, else its title ("New deal" is `new-deal`), else its name. A second one with the same title is `new-deal-2`: give both a `testId` of their own, and each keeps its name.
- Not reached: a component in an iframe (call `startTesting()` in the frame), and choosing files (a page can't: set them with your browser driver on `[data-fs-control="files"]`).

**Names for your own tests.** The same names are in the HTML, the same in every language and theme: `data-fs-control` on every button, link and field (`submit`, `field:amount`, `row:42:open`, with your record's id in lower case), `data-fs-kind` for what pressing it does (`input`: it changes the screen, not your data; `commit`: it sends or changes something; `leave`: it goes to another page), and `testId` on a component, as `data-testid` on its root. In Playwright: `page.getByTestId("new-deal").locator('[data-fs-control="submit"]')`.

**Example data.** `@foldspace_npm/agentic-ui/testing` has example props for every component: `default`, `empty`, `error`, `loading` and `bad` (wrong types, missing fields, too many items, markup and a `javascript:` link; it renders without throwing). They are plain JSON, typed, with no side effects, and spread straight into a component:

```js
import { KpiTiles } from "@foldspace_npm/agentic-ui";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";

const el = document.body.appendChild(document.createElement("div"));
KpiTiles.mount(el, { ...fixtures.KpiTiles.error, locale: "en-US", theme: { motion: "none" } });
```

**Jest + jsdom.** The package is an ES module, so run Jest in ESM mode; jsdom needs no polyfills (no `ResizeObserver` means `size: "auto"` stays desktop; no `matchMedia` means motion follows the theme only):

```json
// package.json
{ "type": "module", "scripts": { "test": "node --experimental-vm-modules node_modules/jest/bin/jest.js" } }
```

```js
// jest.config.cjs
module.exports = { testEnvironment: "jsdom" };
```

In ESM mode Jest doesn't inject `jest`: `import { jest } from "@jest/globals"`. The package has no CommonJS build: a CommonJS Jest setup (Babel, `next/jest`, ts-jest) has to transform it (see Jest's "ECMAScript Modules" guide). ESM mode is the setup we test.

**Snapshots.** Pass `theme: { motion: "none" }` (or a `ThemeProvider` with it around the tree): nothing animates, the numbers are final at once, and the markup is the same on every run. Pass `locale` too, so numbers don't follow the machine's language. Generated ids (`aui-spark-1`, …) count up per page, so a snapshot depends on what mounted before it in the same test file: keep snapshot tests first in their file, or in a file of their own.

**React.** `@testing-library/react`'s `render` mounts the live component (the server skeleton is gone after the first commit). The tree must use one copy of React.

**Vitest** needs no ESM setting; the library's own tests run in Vitest with happy-dom.
