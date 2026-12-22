| Import | What it gives | Side effects |
|---|---|---|
| `@foldspace_npm/agentic-ui` | Every component (`KpiTiles.mount(el, props)`), `applyTheme`, `validate`, the primitives, and the types (`KpiTilesData`, `KpiTilesProps`, …). | None: nothing touches the DOM or `window` on import. |
| `@foldspace_npm/agentic-ui/react` | One React component per component, plus `ThemeProvider`. `"use client"` is inside, so Next.js server components can render them. A server component can't read `OnboardingCanvas.Card`: import `OnboardingCanvasCard` (the same component). | None. |
| `@foldspace_npm/agentic-ui/elements` | Registers the `<aui-…>` tags, for plain HTML, Vue, Angular, Svelte. Import it once. | Defines the custom elements. |
| `@foldspace_npm/agentic-ui/elements/jsx`, `@foldspace_npm/agentic-ui/elements/vue` | Typings only: `<aui-…>` in React 19 JSX and Vue templates. | None. |
| `@foldspace_npm/agentic-ui/inline` | The same exports as `@foldspace_npm/agentic-ui`, for places a stylesheet can't load (a sandboxed iframe, a single-file app). `mount` also takes a `nonce`. | None on import; the first component that mounts adds the stylesheet to its document or shadow root. |
| `@foldspace_npm/agentic-ui/reporter` | `createReporter`, an opt-in helper that sends the flow events to your endpoint. | None until you call it. |
| `@foldspace_npm/agentic-ui/testing` | `startTesting()`, for an AI agent that tests the page, and example props for every component. | None. |
| `@foldspace_npm/agentic-ui/agentic-ui.css` | The one stylesheet (all inside `@layer agentic-ui`). Import it once, in the app's entry or root layout. | A stylesheet. |

Without a bundler, use the same build as four files. They are in the package's `cdn/` folder: serve them from your own server, at the paths below (or change the paths in the snippets).

| File | What it is | URL | `integrity` |
|---|---|---|---|
| `agentic-ui.js` | A classic script: adds `window.AgenticUI` and registers the `<aui-…>` tags. | `{{cdn:agentic-ui.js}}` | `{{integrity:agentic-ui.js}}` |
| `agentic-ui.mjs` | An ES module with the same imports as npm, for an import map. | `{{cdn:agentic-ui.mjs}}` | `{{integrity:agentic-ui.mjs}}` |
| `agentic-ui.css` | The stylesheet. | `{{cdn:agentic-ui.css}}` | `{{integrity:agentic-ui.css}}` |
| `agentic-ui-inline.mjs` | `/inline` as one ES module, the stylesheet inside. | `{{cdn:agentic-ui-inline.mjs}}` | `{{integrity:agentic-ui-inline.mjs}}` |

To use `agentic-ui-inline.mjs`, take a component's import map snippet, put this URL and hash in its import map in place of `agentic-ui.mjs`'s, and leave out the `<link>`. The rest stays the same.
