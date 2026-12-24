# Contributing to Agentic-UI

Thanks for helping. This page is the process; [AGENTS.md](AGENTS.md) has the short rules for the code itself (people
and coding agents read the same file). Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).

## Before you start

- **A bug, a small fix, a docs change**: open a pull request, or an issue first if you aren't sure it's a bug.
- **A new component, a new prop or event, an API change**: start with an issue (the "New component" or "Feature"
  form). A maintainer agrees the shape there, then you open the PR. Big changes that skip the issue first usually
  get sent back to one.
- **A vulnerability**: never in a public issue. See [SECURITY.md](SECURITY.md).

## Setup

You need Node 22 and npm.

```sh
git clone https://github.com/foldspace-ai/agentic-ui.git
cd agentic-ui
npm ci
npx playwright install chromium webkit firefox   # once, for the browser tests
npm run check                                    # types, lint, unit tests, build, size budgets, hygiene scan
npm run test:e2e                                 # browser tests in Chromium, WebKit and Firefox (--project=chromium for one)
```

`npm run build` writes `dist/`, which is exactly the npm package: its own `package.json`, `README.md`, `LICENSE` and
the consumer `AGENTS.md` (how an app uses the package). The repo root is private and is never published.

`npm run site` builds the library's site into `site/dist/`: live examples and the docs of every component. Then
`npm run site:serve` shows it on http://127.0.0.1:4491. A component's examples are in `site/examples/<component>.ts`,
three to five real cases, each with the user's question (`ask`) and the agent's line before it (`say`), and up to two of an
answer that went wrong (`returns`); their code on the page is written from them.

Each example also says why it is this component and not the closest other one, in `docs/best-practices/<component>.json`
(or its id is in `states` there, when it only shows a state). The build stops when a reason is missing.

## Branches

There is one long-lived branch, `main`. Every change reaches it through a pull request, merged by squash, so each PR
is one line in the history. Merging publishes nothing: releases are their own step (below).

Name your branch `type/short-slug`, with the same types as titles: `fix/rtl-badge`, `feat/wizard`, `docs/theme-guide`.
Foldspace staff add the ticket key, so the tracker links it: `feat/PLG-<number>-wizard`.

## Pull request titles

The title becomes the commit on `main`, so CI checks it (`scripts/check-pr.mjs`):

```
type(scope): outcome
```

- **type**: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci` or `chore`.
- **scope**: a component folder (`kpi-tiles`, `confirm`, `onboarding-canvas`, ...) or one of `core`, `primitives`,
  `theme`, `elements`, `react`, `inline`, `testing`, `cdn`, `docs`, `deps`, `repo`.
- **outcome**: what changes for the user, not what you did. At most 72 characters for the whole title.
- **`!`** before the colon marks a breaking change: `feat(theme)!: rename paper to surface`.

Examples: `fix(kpi-tiles): long labels no longer overflow on mobile`, `feat(confirm): submit on Enter`.

Ticket keys go in the PR body, never in the title: on a `feat/PLG-<number>-...` or `fix/PLG-<number>-...` branch, CI
checks the body has a line `Ticket: PLG-<number>`.

## Changesets

Every change a user of the package can see adds a changeset: a small Markdown file in `.changeset/` that says how the
version moves and one line about what changed. The changelog is written from them.

```sh
npx changeset
```

Pick `patch` (a fix), `minor` (a new feature) or `major` (a breaking change, the one with `!` in the title), then
write the line for a user: "KpiTiles: long labels wrap instead of overflowing on mobile." Commit the file with your
change.

CI fails a PR that changes `src/` without a changeset (or the version and changelog already written from it, see
Releasing). A change that is docs, tests or comments only can skip it: a
maintainer adds the `no-changeset` label. Never edit the version in `package.json` or `CHANGELOG.md` by hand.

## Tests first

Write the test before the code: run it, see it fail (red), then write the code until it passes (green). A bug fix
comes with a test that fails without the fix. Never skip or weaken a test to get a PR through. Anything visual is
checked on desktop and mobile, light and dark, left-to-right and right-to-left.

## Pull requests

- Fill in the template: the problem, the change, the tests table (case, test, red, green), screenshots on desktop and
  mobile for anything visible, whether the public API changed, and how AI was used.
- Keep one concern per PR. An unrelated fix you noticed goes in its own PR or an issue.
- Coding agents open their PRs as **drafts**; a person reads the PR and marks it ready for review.
- No new dependency without a maintainer's approval in the issue or the PR.
- Every PR needs the checks green and one approval from a code owner. Claude also reviews each PR and comments; a
  person still approves.
- A maintainer can add the `release: snapshot` label to publish a test build of the PR (below).

## Releasing

Maintainers only. Releases come from changesets, through one pull request. The npm release works today (with
`NPM_TOKEN`, below). Our own CDN comes later: until then the docs say to serve the package's
`cdn/` files from the app's own server, so nobody has to allow another domain.

`package.json` holds the last released version (`0.0.0` before the first release). The build and the docs always name
the version the next release publishes: that version moved by the pending changesets (`scripts/version.mjs`), so the
first release, `0.1.0`, is what `README.md`, `llms.txt` and the script-tag paths and hashes already describe.

1. The version moves in the pull request that carries the change, so there is one PR and one test run per release.
   When the PR is ready, a maintainer runs `npm run version-packages` on its branch (with `GITHUB_TOKEN` set, for the
   changelog's PR links) and commits the result: it moves the version, writes the changelog from the PR's changesets,
   removes them and rebuilds the README for that version (the script-tag paths and integrity hashes follow it).
   Several PRs can also land with their changesets and share one release: then the last of them, or a PR titled
   `chore(repo): version <version>`, carries the version. The release workflow (`.github/workflows/release.yml`) only
   reports changesets that wait on `main`: GitHub Actions may not open pull requests in this repo.
2. Merging the PR that carries the version is the release: the workflow builds `dist/`, publishes it to npm on the
   `latest` tag, tags the commit and writes the GitHub release.
3. Later, once our own CDN exists, the same run uploads `dist/cdn/` for that exact version.

**Snapshots.** The `release: snapshot` label on a PR publishes a test build of it to npm on the `snapshot` tag
(version `<next>-snapshot-pr<number>-<commit>`), so it can be tried in an app before merging:
`npm install @foldspace_npm/agentic-ui@snapshot`.

**What the workflows need** (repository settings, set by a maintainer):

| Secret or variable | Used by | Without it |
|---|---|---|
| `NPM_TOKEN` (secret): an npm automation token that can publish `@foldspace_npm/agentic-ui` | release, snapshot | The release workflow publishes nothing; the snapshot workflow skips. |
| `CDN_UPLOAD_TOKEN` (secret): the credential for our own CDN, later | release | The CDN step is skipped. The upload itself is not written yet: `scripts/cdn-upload.mjs` stops with a clear message until that CDN exists. |
| `ANTHROPIC_API_KEY` (secret) | Claude review | The review is skipped. |

Releases never run from a laptop: `npm run release` refuses outside CI, and the repo root is private so a plain
`npm publish` fails.
