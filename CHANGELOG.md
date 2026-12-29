# @foldspace_npm/agentic-ui

## 0.5.0

### Minor Changes

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`b8f6bbb`](https://github.com/foldspace-ai/agentic-ui/commit/b8f6bbb0bb8d26fe46eecb9c79b44df70b125fc5) Thanks [@jonataneast](https://github.com/jonataneast)! - ArticleCanvas: a `/` on an empty line opens a menu with every kind of block, searched by typing. Two new blocks: an image (`url`, `alt`), by its address or sent through your `onUpload`, and a table (`rows`, `header`) whose rows and columns the user adds and removes.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`2510b0e`](https://github.com/foldspace-ai/agentic-ui/commit/2510b0e56487cb66e3194f247bb40af318eed8ad) Thanks [@jonataneast](https://github.com/jonataneast)! - `ArticleCanvas`: with the cursor in the title or the summary, the controls that format text are hidden, not shown greyed out. Selecting words in the text opens a small menu beside them with Bold, Italic and Link; Tab goes into it and Escape closes it. New parts `menu` and `menuTool`, new label `selectionMenu`.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`0246766`](https://github.com/foldspace-ai/agentic-ui/commit/024676664b25a061aff15d675b3e5554eda6fe43) Thanks [@jonataneast](https://github.com/jonataneast)! - `Chart` and the chart in `ReportCanvas`: the bar, the part of a stack or the line under the pointer stays full and the other series fade, and its row in the readout is bold. On the keyboard, up and down go through the series. A donut shows a readout with the name, share and value of the slice under the pointer, a finger or the focus; Escape puts it away.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`ff448ff`](https://github.com/foldspace-ai/agentic-ui/commit/ff448ff1b977b564077f06ed84cdbcaf268e4743) Thanks [@jonataneast](https://github.com/jonataneast)! - `Comparison`: in a chat with more rows than one page, the switch that leaves only the differences shows there too.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`f6d564e`](https://github.com/foldspace-ai/agentic-ui/commit/f6d564e29fcb309abc97000007df99ddf7f73297) Thanks [@jonataneast](https://github.com/jonataneast)! - `CodeCanvas` has a button that copies the code, and `EntityCard` a copy button beside each field with `copyable: true` (it copies the value itself, without its format). New icon `copy`.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`7350248`](https://github.com/foldspace-ai/agentic-ui/commit/7350248c323efc3ccc48d838efccd9af0921c8f2) Thanks [@jonataneast](https://github.com/jonataneast)! - CustomCanvas: a `table` block (`rows`, `header`), whose cells the user can change when it is `editable`.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`6d7c142`](https://github.com/foldspace-ai/agentic-ui/commit/6d7c142db0af3f969b0538cff4dafb9a7726a325) Thanks [@jonataneast](https://github.com/jonataneast)! - `DataTable`: no limit of 200 rows. Every row is there, a page at a time, and in the CSV file. The label `notShown` is gone.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`bb5d220`](https://github.com/foldspace-ai/agentic-ui/commit/bb5d220a8d5728349cb892478472f203f94ff578) Thanks [@jonataneast](https://github.com/jonataneast)! - `DataTable`: a search box above the rows when there are more than one page has. It looks in every column, at the text as it shows, says "3 of 23", and has a button to clear it when nothing matches. The CSV file has the rows the search leaves; without a search it has every row, as before.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`689d51e`](https://github.com/foldspace-ai/agentic-ui/commit/689d51e2daa79bdf5621eb490fd97ab098f2c5a6) Thanks [@jonataneast](https://github.com/jonataneast)! - `FileUpload` and file fields in forms: an image file shows a small picture of itself, made in the browser. With several files on their way, one line in `FileUpload` says how much of them all is uploaded, with a bar. New parts `total` and `progress`, new labels `total` and `totalName`, and `FileRow` has `image`.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`aa75dd6`](https://github.com/foldspace-ai/agentic-ui/commit/aa75dd60e589abc6dc8ab9944b9bd700709e31d8) Thanks [@jonataneast](https://github.com/jonataneast)! - `FormCanvas` with more than 8 fields: a search box finds a field by its label in every section, and the switch "Only what is missing" leaves the fields that are required and empty, or wrong. Enter in the search goes to the first field it found.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`aa75dd6`](https://github.com/foldspace-ai/agentic-ui/commit/aa75dd60e589abc6dc8ab9944b9bd700709e31d8) Thanks [@jonataneast](https://github.com/jonataneast)! - `FormApproval`, `Wizard` and `FormCanvas`: a select with more than 8 options is a field the user types in to search.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`54b6585`](https://github.com/foldspace-ai/agentic-ui/commit/54b6585074d562b5c3fd02a6b8358dd88209d758) Thanks [@jonataneast](https://github.com/jonataneast)! - `ReportCanvas`: every column of the table can be sorted, over all its rows. `table.csv` adds a button for a CSV file. `periods` with `periodId` adds buttons for other periods: a press calls `onPeriodChange({ id })`, and the button is busy until the new data is there. New track events `period_changed` and `downloaded`.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`c15397d`](https://github.com/foldspace-ai/agentic-ui/commit/c15397d6856f43e8e0035faeab981a28cabb2168) Thanks [@jonataneast](https://github.com/jonataneast)! - `TableCanvas`: a search box beside the title looks in every column of every row. Rows keep their numbers, an edited row stays in sight until the search changes, and clearing it goes back to the page with the row the user is in.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`c15397d`](https://github.com/foldspace-ai/agentic-ui/commit/c15397d6856f43e8e0035faeab981a28cabb2168) Thanks [@jonataneast](https://github.com/jonataneast)! - `TableCanvas`: Undo and Redo, with Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z and Ctrl+Y or the two buttons beside the title. Each goes to the cell it changes. Reverting an edit of the agent can be undone too, and a cell the agent changed since is left alone.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`dae7fd7`](https://github.com/foldspace-ai/agentic-ui/commit/dae7fd7b0f6f20fc0d23cc0bc48dad0e9d6c6d33) Thanks [@jonataneast](https://github.com/jonataneast)! - `Timeline`: with more events than one page of a chat and more than one kind, a select shows one kind only.

- [#14](https://github.com/foldspace-ai/agentic-ui/pull/14) [`cc17a14`](https://github.com/foldspace-ai/agentic-ui/commit/cc17a14507167e44352b73801aca99b61ca30410) Thanks [@jonataneast](https://github.com/jonataneast)! - `Wizard`: a step with `optional: true` has a Skip button. Its answers aren't checked and aren't in what `onSubmit` gets, and the review says it was skipped. New track event `step_skipped`.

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
