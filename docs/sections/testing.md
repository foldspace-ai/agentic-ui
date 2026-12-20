Every control has a role and a name from `labels`, so Testing Library (and an agent's UI driver) finds it: the card is a `region` named by its title, each KPI tile a `group` named "{label}: {value}", each sparkline an `img` named "{label} trend", links and buttons by their text (`"Try again"` in the error state). Rename them through `labels`.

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
