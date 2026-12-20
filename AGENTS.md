# Agentic-UI: working on this repo

`@foldspace_npm/agentic-ui` is a set of UI components an AI agent shows to a user (chat cards and canvases), in four forms: script tag, JS mount, CDN import and React. It is neutral: no code for one agent platform, only metadata any host can read (`Component.def`). This file is for people and agents changing the repo. The package ships its own `AGENTS.md` (generated, for apps using it); never confuse the two. `CONTRIBUTING.md` has the full process.

## Commands

- Use Node 22 and npm; install with `npm ci`, never `npm install` unless you are changing dependencies.
- Run `npm run check` before every push: generated-schema check, build, types, lint, unit tests, dist types, size budgets, hygiene scan.
- Run `npm run test:e2e` for anything that renders (Playwright: browsers, screenshots, axe, fixtures); set `AUI_E2E_PORT` when two worktrees run it at once.
- Run `npm test` for unit tests only, `npx vitest run <file>` for one file.
- Run `npm run gen` after changing a component's `types.ts`; the schemas are generated, never hand-edited.
- Run `npm run build` to see what npm gets: `dist/` is the package, with its own `package.json`, `README.md`, `LICENSE` and consumer `AGENTS.md`.
- Run `npm run hygiene` before pushing docs or examples.
- Run `npx changeset` to add a changeset.

## Where things live

- `src/core/`: theme, `defineComponent`, validation, formatting, `h()` for DOM nodes.
- `src/primitives/`: one file per primitive (Button, Card, Icon, ...), public and tree-shakable.
- `src/components/`: one folder per component: `index.ts` (definition), `types.ts`, `labels.ts`, `styles.css`, `fixtures.ts`, generated `schema.json` and `schema.gen.ts`.
- `src/elements/`: the `<aui-...>` web components and their JSX and Vue typings.
- `src/react/`: the React components and `ThemeProvider`.
- `src/inline/`: the same exports as `.`, where a component adds the stylesheet itself (sandboxed frames, single-file apps).
- `src/reporter/`: `createReporter`, the opt-in sender of flow events.
- `src/cdn/`: entry points of the CDN bundles.
- `scripts/`: build, schema and docs generators, packaging, hygiene, PR and changeset checks, release.
- `docs/`: hand-written sections and the README source (`docs/readme.md`); `README.md` is generated from it.
- `tests/unit/`: Vitest. `tests/e2e/`: Playwright. `tests/fixtures/`: the apps the e2e tests run (React 18 and 19, Next.js, Tailwind, CSP, shadow root, Jest).

## Adding a component

- Open an issue with the "New component" form first and wait for a maintainer's yes.
- Copy the shape of `src/components/kpi-tiles/`: the definition, `types.ts` (Data, Props, Result), `labels.ts` (every visible and screen-reader word), `styles.css`, `fixtures.ts`.
- Run `npm run gen` for its schema; never write `schema.json` by hand.
- Export it from `src/index.ts`, `src/elements/index.ts`, `src/react/index.ts`, `src/testing/index.ts`, `src/inline/index.ts` (wrapped) and the JSX and Vue typings, and add its row to `docs/which-one.json`.
- Say what its callbacks mean to an agent's host in `reports`, in neutral words (and `canvas`, `owners` on a canvas).
- Cover all four forms in tests; the docs, snippets and AI files come from the generator, never hand-written per component.
- Add a size budget in `.size-limit.js`.

## Public API

- Never rename or remove a shipped export, prop, event, CSS class, CSS variable or tag, because apps and agents we can't see break.
- Deprecate first (JSDoc `@deprecated` and a dev warning), remove only in a later major.
- Mark a breaking change with `!` in the PR title and a `major` changeset.
- Keep `import "@foldspace_npm/agentic-ui"` free of side effects: no DOM access, nothing on `window`.
- Build DOM with `h()`; never use `innerHTML` or HTML strings.
- Never put a `style` attribute in server output, because strict CSP pages refuse it; set styles through the CSSOM after mount.
- Keep `src/` free of any agent platform's names, variables and events (`tests/unit/neutral.test.ts` checks).
- Never depend on form submission: sandboxed frames run without `allow-forms`, so main actions are button clicks and Enter calls the same handler.
- Keep bad data from throwing: skip it, cut lists to the documented maximum, show text as text, drop unsafe URLs.

## Tests

- Write the test first, run it and see it fail (red), then write the code until it passes (green).
- Give a bug fix a test that fails without the fix.
- Never skip, weaken or delete a test to make a PR pass.
- Cover desktop and mobile, light and dark, LTR and RTL for anything visual.

## Pull requests

- Branch `type/short-slug` (`fix/rtl-badge`); Foldspace staff add the ticket: `feat/PLG-<number>-slug`.
- Title `type(scope): outcome`, at most 72 characters, checked by CI (`scripts/check-pr.mjs`); types `feat fix docs test refactor perf build ci chore`, scope a component folder or `core primitives theme elements react inline testing cdn docs deps repo`.
- Put the ticket key in the PR body as `Ticket: PLG-<number>`, never in the title.
- Add a changeset for any change a user of the package can see; CI fails a PR that changes `src/` without one.
- Fill in the PR template, including the tests table and "How AI was used".
- Open agent-written PRs as drafts; a person marks them ready.
- Keep one concern per PR.

## Don't

- Don't add a dependency without a maintainer's approval in the issue or PR.
- Don't change files unrelated to the PR's concern.
- Don't edit versions or `CHANGELOG.md` by hand; changesets write them, and the docs name the next release's version (`scripts/version.mjs`).
- Don't write customer names, internal URLs, private paths or ticket keys in files (`npm run hygiene` fails on them); describe the case generically.
- Don't commit generated output: `dist/`, `tests/fixtures/.build/`, screenshots.
- Don't publish from a laptop: releases run only in the release workflow.

## Editing this file

- Write one imperative rule per bullet, with at most one reason.
- Add a rule only when a mistake repeats or a review catches it; a one-off lesson goes in the PR.
- Point to a check instead of restating what it enforces.
- Keep it under 8 KB, with no dates, status or issue numbers.
- Personal notes go in `CLAUDE.local.md` (ignored by git), never here.
