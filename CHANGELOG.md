# @foldspace_npm/agentic-ui

## 0.4.0

### Minor Changes

- [#13](https://github.com/foldspace-ai/agentic-ui/pull/13) [`fcad904`](https://github.com/foldspace-ai/agentic-ui/commit/fcad904b7be49ff196ddedac70064be8423c6cac) Thanks [@jonataneast](https://github.com/jonataneast)! - `TableCanvas` takes any number of rows. It stopped at 200 and said the rest wouldn't be sent; now it holds, checks and sends them all, and shows 50 on a page with arrows under the rows. The filters, the order, "select all", Review and Submit take the rows of every page, and the arrow keys go on to the next page. `screen()` names the rows of the page that shows, with `page` and `pages`. The `notShownRows` label is gone; `range`, `previous`, `next` and `pages` are new.
  
  `FormCanvas` takes any number of sections and fields. It stopped at 8 sections of 16 fields and wrote "and N more" for the rest, which were neither shown nor sent. The `notShown` label is gone.

## 0.3.0

### Minor Changes

- [#11](https://github.com/foldspace-ai/agentic-ui/pull/11) [`cd3b659`](https://github.com/foldspace-ai/agentic-ui/commit/cd3b659d8a621d8d2e960d6665248a7d83cbc1ff) Thanks [@jonataneast](https://github.com/jonataneast)! - New `AskUserQuestion`: the agent asks 1–4 short questions, one on a page. The user picks one or several options, writes an answer of their own, skips or goes back, all of it with the keyboard too, and `onSubmit` gets one answer per question.

- [#11](https://github.com/foldspace-ai/agentic-ui/pull/11) [`cd3b659`](https://github.com/foldspace-ai/agentic-ui/commit/cd3b659d8a621d8d2e960d6665248a7d83cbc1ff) Thanks [@jonataneast](https://github.com/jonataneast)! - The package says when and why to use each component. `docs/best-practices.md` has every use case on one page: what the user says, the component, why, and why not the closest other one, with a rule for one action or several. Each component's page has the same for that component, with dos, don'ts and what it gives other components. `docs/use-cases/` has what to pass for each case, and `components.json` has it all as `bestPractices`.

- [#11](https://github.com/foldspace-ai/agentic-ui/pull/11) [`cd3b659`](https://github.com/foldspace-ai/agentic-ui/commit/cd3b659d8a621d8d2e960d6665248a7d83cbc1ff) Thanks [@jonataneast](https://github.com/jonataneast)! - Chat cards no longer scroll inside the chat: a long list shows five rows on a page with arrows (up to 15 when the app asks), "Show all" and the scroll boxes are gone, and a card never gets shorter while the user works in it. `FileUpload` puts the template first as step 1 and takes the files out of a dropped folder. New `flow()` shows several components in one action and gives one answer with every step's result.
  
  Fixed: a number that counts up (ReportCanvas, KpiTiles, Chart) could start far below zero on a busy page and take seconds to settle. It now starts at zero and ends on time.
  
  The default `primary` is now the brand blue `#1842ef` (was `#3248f2`). An app that sets its own `primary` sees no change.
  
  In dark, the default `primary` stays the brand blue `#1842ef` with white text on it; where the primary is text, a line or a focus ring, the default dark uses the lighter `#7992f6` (new CSS variable `--aui-primary-text`). A theme with its own `primary` looks as before.
  
  Removed, with nothing kept for compatibility: the `ShowMore` part and its `ShowMoreProps`, and the `showAll` and `showLess` labels of the cards that turn pages now. `RecordsList` keeps `showAll` for its link to the app, and its default text is "Open all {total} {noun}".

## 0.2.0

### Minor Changes

- [#8](https://github.com/foldspace-ai/agentic-ui/pull/8) [`3504517`](https://github.com/foldspace-ai/agentic-ui/commit/3504517f31459e7fb26a83228e49e1866206dd0b) Thanks [@jonataneast](https://github.com/jonataneast)! - An AI agent can test the components on a page without selectors. `startTesting()` from `./testing` (and in the CDN's `agentic-ui.mjs` and `agentic-ui.js`) adds `window.agenticUiTesting`: `snapshot()` lists every component with its state and controls, and `act()` presses or fills one in like a person. Submits are refused unless you start it with `{ allowSubmit: "always" }`. Every control now has a stable name, `data-fs-control`, and `data-fs-kind` says what pressing it does; `testId` puts a `data-testid` on a component. Snapshots of the components' HTML in your tests change once.

## 0.1.0

### Minor Changes

- [#1](https://github.com/foldspace-ai/agentic-ui/pull/1) [`6d0157d`](https://github.com/foldspace-ai/agentic-ui/commit/6d0157da8be4098959b6a2566c5f280bd8208a72) Thanks [@jonataneast](https://github.com/jonataneast)! - First release. Cards that show: KpiTiles, Chart, EntityCard, RecordsList, DataTable, Timeline, JobProgress. Cards that ask: FormApproval, Confirm, Wizard, Comparison, Picker, Checklist, FileUpload. Canvases beside the chat, for desktop, each with an optional small box for the chat: OnboardingCanvas, ReportCanvas, FormCanvas, TableCanvas, CodeCanvas, ArticleCanvas, CustomCanvas. Each is usable four ways: a script tag, a JS mount, an import map, and React 18 and 19 (server rendering included). A Confirm the user answered before (a saved chat) takes `answer` and shows it, with no buttons. A field marked `sensitive: true` never shows in what a form leaves in the chat, and `onUpload` is told which `field` a file is for. The Wizard's buttons stay in one place, or each step has its own height (`stepHeight: "own"`). Charts show a missing value (`null`) as a gap. Plain JSON data with a JSON Schema and `validate()`, loading, empty and error states, theming with light, dark and auto modes (exact dark colors in `dark`, an app's CSS variables as colors, and pages for shadcn/ui, Tailwind CSS and MUI), cards for desktop and mobile, right-to-left, no inline styles (strict CSP), and AI files in the package: `AGENTS.md`, `llms.txt`, `components.json` and one page per component. FormApproval, Wizard, Picker, Checklist and Confirm are WebMCP tools: an agent in the user's browser can fill them in, and the user presses the button, or the agent where the app allows it (`webmcp: { submit: true }`); `screen()` says which of the two it was. Flow events: each component lists its own (Confirm: shown, confirmed, failed, cancelled; OnboardingCanvas: shown, step_opened, step_done, cta_clicked, finished, left), fired once per flow (confirmed and failed: per attempt) as `aui-track` and `onTrack(detail)` with timing, the step and field values (never a password field or one marked `sensitive: true`; `redact` changes or drops an event). The library sends nothing by itself: `createReporter({ endpoint, apiKey, headers })` (`@foldspace_npm/agentic-ui/reporter`) is opt-in. Made for any agent: each component's `def` says what its callbacks mean to the agent (`reports`), what a canvas is (`canvas`) and who may change its data (`owners`). Where a stylesheet can't load (a sandboxed frame, a single-file app), `@foldspace_npm/agentic-ui/inline` has the same exports and brings the styles with the component.
