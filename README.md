# @foldspace_npm/agentic-ui

UI components for conversation and canvas, built for AI agents. Cards for desktop and mobile, canvases for desktop.

Made by [Foldspace](https://foldspace.ai), the Product Agent for SaaS products.

Works with [WebMCP](https://developer.chrome.com/docs/ai/webmcp): an agent in the user's browser, like ChatGPT, can fill in the cards that ask for something.

Agentic-UI is a set of UI components an AI agent shows to a user: chat cards (a few numbers, a change to approve) and
canvases beside the chat (a setup guide). Each component takes plain JSON `data` with a JSON Schema, so an agent can
fill it, and draws its own loading, empty and error states. One contract, four ways to use it: a script tag, a JS
call, an import map, or React. Cards work on desktop and mobile; canvases are for desktop. Light and dark, right-to-left,
and no inline styles (it runs under a strict Content-Security-Policy).

This README describes version 0.5.0. Components in it:

| Component | Tag | Kind | Use it when |
|---|---|---|---|
| **ArticleCanvas** | `<aui-article-canvas>` | canvas, desktop only | The user and the agent write one article together over several turns: a help article, a blog post, release notes. The user writes and formats; the agent drafts, shortens or rewrites parts. |
| **AskUserQuestion** | `<aui-ask-user-question>` | input card | The agent can't go on without 1–4 short answers, and for each it can offer 2–4 likely ones: a period, a format, a scope. The user can also write their own answer or skip. |
| **Chart** | `<aui-chart>` | read-only card | The answer is a shape, not one number: a trend over time (line), amounts per period or channel (bars), or how a whole splits up (donut). One to three series, plus a previous period to compare against. |
| **Checklist** | `<aui-checklist>` | input card | The agent found a list of items and the user decides which ones to go on with, 2 to 200: invoice lines to add, contacts to invite, orders to close. The agent ticks its suggestion; each row can have a number, a text or a choice of its own. |
| **CodeCanvas** | `<aui-code-canvas>` | canvas, desktop only | A query, a formula, a script or a config the user and the agent write together. The agent keeps it valid, and the user runs a preview before your app saves it. |
| **Comparison** | `<aui-comparison>` | read-only card | The user weighs 2–4 concrete options on the same attributes: plans, vendor quotes, versions, offers. The answer is in how they differ, row by row. Selectable when the next step is choosing one (the card then waits). |
| **Confirm** | `<aui-confirm>` | input card | The agent is about to make a change the user should approve first: billing, permissions, bulk updates, deletes, anything sent to other people. The values are settled; the user only says yes or no. |
| **CustomCanvas** | `<aui-custom-canvas>` | canvas, desktop only | None of the typed canvases fits: a plan, a brief, a runbook or a review shaped together from headings, text, key values, checklists, callouts and tables. Your action's prompt must say what the agent may change. |
| **DataTable** | `<aui-data-table>` | read-only card | 6 rows or more, also hundreds, that the user compares across 3–12 columns (amounts, dates, statuses): unpaid invoices, usage by team, orders this week. The user sorts and searches them in the card, and can download them as a CSV file; the agent doesn't wait. |
| **EntityCard** | `<aui-entity-card>` | read-only card | The user asks about one record (an account, a contact, an order, a project): what it is, its status and 4–12 key fields, with a way to open it in your app. |
| **FileUpload** | `<aui-file-upload>` | input card | The agent needs one or more files from the user to go on: photos, a PDF, a spreadsheet to import. Each file goes to your server with real progress, and the agent gets references, names and sizes. |
| **FormApproval** | `<aui-form-approval>` | input card | The agent is about to create or change a record and has drafted most values. The user checks, edits and approves; only then is anything written. |
| **FormCanvas** | `<aui-form-canvas>` | canvas, desktop only | A long form (a few sections, from ten fields to hundreds) the user fills in over a few turns, with the agent filling what it can find. The user sends it from the canvas. |
| **JobProgress** | `<aui-job-progress>` | read-only card | The agent started a job that takes more than a few seconds and runs on its own: an import, an export, a sync, a bulk update. The user watches it move, stops it, and acts on what failed. |
| **KpiTiles** | `<aui-kpi-tiles>` | read-only card | The user asks how something is doing and the answer is 2–6 headline numbers (totals, rates, counts), each with a change vs a period. |
| **OnboardingCanvas** | `<aui-onboarding-canvas>` | canvas, desktop only | A new user needs to finish 3–7 setup steps in your app, in order. The guide stays open beside the chat while the user works and the agent explains the current step. |
| **Picker** | `<aui-picker>` | input card | The next step depends on a choice between 2–100 concrete options the agent already has (a plan, a time slot, an owner), and each option needs more than a word: a description, a price, a badge. |
| **RecordsList** | `<aui-records-list>` | read-only card | A list of records of one type (open tickets, deals closing soon, recent orders): 3–50 rows, the ones that matter first, each with a title, one line of detail and a value or status. Rows open the record in your app. |
| **ReportCanvas** | `<aui-report-canvas>` | canvas, desktop only | The user asks how something did over a period and the answer needs room: a few headline numbers, a trend, a breakdown and what stands out. The agent explains it beside the chat. |
| **TableCanvas** | `<aui-table-canvas>` | canvas, desktop only | Rows the user reviews and fixes in bulk before your app saves them: imported contacts, invoice lines, a price list (any number of rows, 50 on a page; 3–7 columns). The agent fixes the cells the user asks about. |
| **Timeline** | `<aui-timeline>` | read-only card | The user asks what happened to one record (a deal, a ticket, an order): who did what and when, in order. Comments, emails, status moves and field changes, grouped by day. |
| **Wizard** | `<aui-wizard>` | input card | A setup needs 5–12 answers in 2–8 small groups, and later answers make more sense once earlier ones are in: connect an integration, create a webhook. The user reviews everything before anything is created. |

## Install

With npm:

```sh
npm install @foldspace_npm/agentic-ui
```

Without a bundler, serve the files of the package's `cdn/` folder from your own server. No other domain is involved, so your Content-Security-Policy stays as it is. Copy
`node_modules/@foldspace_npm/agentic-ui/cdn/` to `public/agentic-ui/0.5.0/`, or wherever your app keeps static files. The snippets
below load them from `/agentic-ui/0.5.0/`, with these integrity hashes (change the path if yours is another):

| File | URL | Integrity |
|---|---|---|
| Styles | `/agentic-ui/0.5.0/agentic-ui.css` | `sha384-UFMsh4Mpu3OsEhswFWd/kzqNUqiAiBd19ga502Ckqlb4WwBGSdBp1peZUo8vPwtZ` |
| Script (registers the `<aui-…>` tags) | `/agentic-ui/0.5.0/agentic-ui.js` | `sha384-mGM8dyB1wN5RKmjs6pHa3ju2MmQK0bxqSTO6MoKX6kuBbC+9ag7JS6k+5n7rORKo` |
| ES module | `/agentic-ui/0.5.0/agentic-ui.mjs` | `sha384-pfUSaXDjyel0i2u6YW6adwb7lZOpTYbyIgEjdP+7Xva9TT1W3meZrpCZQvKrvvO3` |
| ES module with the styles inside, [for places the styles can't load](#inside-your-agent) | `/agentic-ui/0.5.0/agentic-ui-inline.mjs` | `sha384-mUJnAjb1FD7xMKblqksUYvtkT2fT/igen5dm7tGXWLk0+zEGgVv6pbKl5RgwpnkE` |

Keep the version and the `integrity` attribute: a page that loads a pinned file with its hash never changes under you. After an update, copy the files again and take the new hashes.
Load the script with `defer` (or the ES module with `type="module"`), never as a plain blocking `<script src>`: a slow or missing file then holds up nothing on your page. The tags upgrade when the script arrives, and properties you set before that are kept.

## Four ways to use a component

The same card, KpiTiles, four ways. Every component has these four snippets in its page, `docs/<tag>.md` in the package.

**1. Script tag**: no build step. The tag is a web component; set its `data` property, listen for its events.

```html
<link rel="stylesheet" href="/agentic-ui/0.5.0/agentic-ui.css" integrity="sha384-UFMsh4Mpu3OsEhswFWd/kzqNUqiAiBd19ga502Ckqlb4WwBGSdBp1peZUo8vPwtZ" crossorigin="anonymous">
<script defer src="/agentic-ui/0.5.0/agentic-ui.js" integrity="sha384-mGM8dyB1wN5RKmjs6pHa3ju2MmQK0bxqSTO6MoKX6kuBbC+9ag7JS6k+5n7rORKo" crossorigin="anonymous"></script>

<aui-kpi-tiles id="kpi-tiles"></aui-kpi-tiles>
<script>
  const kpiTiles = document.getElementById("kpi-tiles");
  kpiTiles.data = {
    title: "Pipeline this quarter",
    subtitle: "Q4 · updated 2 min ago",
    metrics: [
      {
        label: "Open pipeline",
        value: 1284000,
        format: { style: "currency" },
        delta: { value: 12.4, vs: "vs Q3" },
        trend: [40, 42, 41, 47, 52, 50, 58, 61, 66],
      },
      {
        label: "Win rate",
        value: 31.5,
        format: { style: "percent" },
        delta: { value: -2.1, vs: "vs Q3" },
        trend: [36, 35, 35, 34, 33, 34, 32, 31, 31.5],
      },
      {
        label: "Deals closing",
        value: 23,
        delta: { value: 0, vs: "same as Q3" },
        trend: [20, 22, 21, 23, 22, 23, 24, 23, 23],
      },
      {
        label: "Avg. cycle (days)",
        value: 38,
        delta: { value: -8.2, good: true, vs: "faster" },
        trend: [46, 45, 44, 43, 41, 40, 40, 39, 38],
      },
    ],
    footnote: "Owner: you · 4 teams",
    link: { label: "Open report", href: "/reports/pipeline" },
  };
  kpiTiles.addEventListener("aui-link-click", (event) => console.log("linkClick", event.detail)); // detail: { href: string }
</script>
```

**2. JS**: `mount(element, props)` returns a handle with `update(props)` and `destroy()`.

```js
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import { KpiTiles } from "@foldspace_npm/agentic-ui";

// <div id="kpi-tiles"></div> is on the page.
const kpiTiles = KpiTiles.mount(document.getElementById("kpi-tiles"), {
  data: {
    title: "Pipeline this quarter",
    subtitle: "Q4 · updated 2 min ago",
    metrics: [
      {
        label: "Open pipeline",
        value: 1284000,
        format: { style: "currency" },
        delta: { value: 12.4, vs: "vs Q3" },
        trend: [40, 42, 41, 47, 52, 50, 58, 61, 66],
      },
      {
        label: "Win rate",
        value: 31.5,
        format: { style: "percent" },
        delta: { value: -2.1, vs: "vs Q3" },
        trend: [36, 35, 35, 34, 33, 34, 32, 31, 31.5],
      },
      {
        label: "Deals closing",
        value: 23,
        delta: { value: 0, vs: "same as Q3" },
        trend: [20, 22, 21, 23, 22, 23, 24, 23, 23],
      },
      {
        label: "Avg. cycle (days)",
        value: 38,
        delta: { value: -8.2, good: true, vs: "faster" },
        trend: [46, 45, 44, 43, 41, 40, 40, 39, 38],
      },
    ],
    footnote: "Owner: you · 4 teams",
    link: { label: "Open report", href: "/reports/pipeline" },
  },
  onLinkClick: (detail) => console.log("linkClick", detail), // { href: string }
});
// kpiTiles.update({ data }) replaces the data (other props are kept); kpiTiles.destroy() removes it.
```

**3. Import map**: the npm imports, without a bundler.

```html
<link rel="stylesheet" href="/agentic-ui/0.5.0/agentic-ui.css" integrity="sha384-UFMsh4Mpu3OsEhswFWd/kzqNUqiAiBd19ga502Ckqlb4WwBGSdBp1peZUo8vPwtZ" crossorigin="anonymous">
<script type="importmap">
  {
    "imports": { "@foldspace_npm/agentic-ui": "/agentic-ui/0.5.0/agentic-ui.mjs" },
    "integrity": { "/agentic-ui/0.5.0/agentic-ui.mjs": "sha384-pfUSaXDjyel0i2u6YW6adwb7lZOpTYbyIgEjdP+7Xva9TT1W3meZrpCZQvKrvvO3" }
  }
</script>

<div id="kpi-tiles"></div>
<script type="module">
  import { KpiTiles } from "@foldspace_npm/agentic-ui"; // the same imports as with npm

  KpiTiles.mount(document.getElementById("kpi-tiles"), {
    data: {
      title: "Pipeline this quarter",
      subtitle: "Q4 · updated 2 min ago",
      metrics: [
        {
          label: "Open pipeline",
          value: 1284000,
          format: { style: "currency" },
          delta: { value: 12.4, vs: "vs Q3" },
          trend: [40, 42, 41, 47, 52, 50, 58, 61, 66],
        },
        {
          label: "Win rate",
          value: 31.5,
          format: { style: "percent" },
          delta: { value: -2.1, vs: "vs Q3" },
          trend: [36, 35, 35, 34, 33, 34, 32, 31, 31.5],
        },
        {
          label: "Deals closing",
          value: 23,
          delta: { value: 0, vs: "same as Q3" },
          trend: [20, 22, 21, 23, 22, 23, 24, 23, 23],
        },
        {
          label: "Avg. cycle (days)",
          value: 38,
          delta: { value: -8.2, good: true, vs: "faster" },
          trend: [46, 45, 44, 43, 41, 40, 40, 39, 38],
        },
      ],
      footnote: "Owner: you · 4 teams",
      link: { label: "Open report", href: "/reports/pipeline" },
    },
    onLinkClick: (detail) => console.log("linkClick", detail), // { href: string }
  });
</script>
```

**4. React** (18 and 19). On the server (Next.js and others) it renders a skeleton of the same size; the live
component takes over after hydration.

```tsx
// In Next.js, a file that passes callbacks needs "use client" at the top.
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your root layout or entry
import { KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import type { KpiTilesData } from "@foldspace_npm/agentic-ui";

const data: KpiTilesData = {
  title: "Pipeline this quarter",
  subtitle: "Q4 · updated 2 min ago",
  metrics: [
    {
      label: "Open pipeline",
      value: 1284000,
      format: { style: "currency" },
      delta: { value: 12.4, vs: "vs Q3" },
      trend: [40, 42, 41, 47, 52, 50, 58, 61, 66],
    },
    {
      label: "Win rate",
      value: 31.5,
      format: { style: "percent" },
      delta: { value: -2.1, vs: "vs Q3" },
      trend: [36, 35, 35, 34, 33, 34, 32, 31, 31.5],
    },
    {
      label: "Deals closing",
      value: 23,
      delta: { value: 0, vs: "same as Q3" },
      trend: [20, 22, 21, 23, 22, 23, 24, 23, 23],
    },
    {
      label: "Avg. cycle (days)",
      value: 38,
      delta: { value: -8.2, good: true, vs: "faster" },
      trend: [46, 45, 44, 43, 41, 40, 40, 39, 38],
    },
  ],
  footnote: "Owner: you · 4 teams",
  link: { label: "Open report", href: "/reports/pipeline" },
};

export function KpiTilesExample() {
  return (
    <ThemeProvider theme={{ mode: "auto" }}>
      <KpiTiles
        data={data}
        onLinkClick={(detail) => console.log("linkClick", detail)}
      />
    </ThemeProvider>
  );
}
```

**Next.js App Router**: the React components are client components, so a callback (`onSubmit`, `onStepClick`, …)
needs a client boundary: a file of yours that starts with `"use client"`. A server component can render them only with
plain data (no functions). For example, `app/approve-card.tsx`:

```tsx
"use client";
import { Confirm, type ConfirmProps } from "@foldspace_npm/agentic-ui/react";
export const ApproveCard = (props: ConfirmProps) => <Confirm {...props} onSubmit={(result) => console.log(result)} />;
```

**Sizes**: a component picks compact or full from the width it gets: a card is full from 640 px, a canvas from 520 px. `size`
(`"compact"` or `"full"`) forces one. Canvases are for desktop: with less room, one shows only its title and "Open on a computer". [Sizes](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/sections/sizes.md).

## WebMCP

The cards that ask the user for something (FormApproval, Wizard, AskUserQuestion, Picker, Checklist, Confirm) are
[WebMCP](https://developer.chrome.com/docs/ai/webmcp) tools, with nothing to set up: in a browser that has it, the user's
own agent can fill the card in, then the user checks it and presses the button. With `webmcp: { submit: true }` the agent sends
it too; Confirm always waits for the user. Files and fields marked `sensitive` are never offered. `webmcp: false` turns it off:
[WebMCP](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/sections/webmcp.md).

## Inside your agent

Your agent calls a tool; your app shows a component with the tool call's `data`, and returns what `onSubmit` (or
`onCancel`) gives it as the tool's result. Any agent framework works.

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

/** Shows the card for one tool call. Resolves with the tool's result, for your agent. */
function askUser(el, input) {
  return new Promise((resolve) => {
    Confirm.mount(el, {
      data: input, // the tool call's input
      onSubmit: (result) => resolve(result), // { confirmed: true }
      onCancel: () => resolve({ confirmed: false }),
    });
  });
}

const el = document.body.appendChild(document.createElement("div"));
askUser(el, { title: "Add 5 seats", summary: "Your plan goes from 20 to 25 seats today." })
  .then((result) => console.log("tool result:", result));
```

What `onSubmit` returns is what the card says: done, `partial`, `unknown` or `failed`. With `onCheck` the user can look up
an answer that never came: [Say what really happened](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/sections/inside-your-agent.md).

A read-only card (KpiTiles) has no answer: let the agent go on. Each component's page says what its callbacks mean and
what to pass on.

Where a stylesheet can't load (a sandboxed iframe, a single-file app), import from `@foldspace_npm/agentic-ui/inline`, or, without a
bundler, from the one file `/agentic-ui/0.5.0/agentic-ui-inline.mjs`. They are the same components, and they bring their styles with them (pass
`mount` your `nonce` if your Content-Security-Policy needs one).

**Building a Foldspace agent?** These components have built-in support in the Foldspace SDK; you don't need this section.

## Theme

Set a theme with `applyTheme(element, theme)`, `<ThemeProvider theme={…}>` in React, or any component's `theme` prop.
The nearest one wins: set it once for the whole page, and again on one component that should look different.

```js
import { applyTheme } from "@foldspace_npm/agentic-ui";

applyTheme(document.body, {
  mode: "auto", primary: "#7c3aed", radius: 8, fontFamily: "Inter, sans-serif",
  dark: { primary: "#c4b5fd", paper: "#000000" },
});
```

- `mode`: `"light" | "dark" | "auto"`. `auto` follows the user's system setting.
- Colors: `primary`, `onPrimary`, `text`, `textSecondary`, `background`, `paper`, `border`, `divider`, `success`,
  `warning`, `error`. `dark` takes the same ones and holds the exact colors for dark; a dark color you leave out is
  worked out from the light one.
- Type and shape: `fontFamily`, `fontSize`, `radius`, `density`, `motion` (`"none"` turns animation off).

They become `--aui-*` CSS variables on that element, so the page's own CSS can set them too. Under a strict
Content-Security-Policy, give `ThemeProvider` your `nonce` so a server-rendered page is themed from its first paint
(without one the theme goes on at hydration).

**Your app has a theme already?** [Use it](https://github.com/foldspace-ai/agentic-ui/tree/main/docs/themes), with your own
dark switch: [shadcn/ui and Tailwind CSS](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/themes/shadcn-tailwind.md),
[MUI](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/themes/mui.md),
[your own CSS variables](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/themes/css-variables.md).

## Customizing

- **`labels`**: every word a component shows or reads to a screen reader, for your wording or language.
- **`classNames`**: your class on a named part (`{ title: "font-bold" }`); `className` and `style` go on the root.
- **CSS**: class names start with `aui-` and never change (`.aui-<block>__<part>`, listed per component). All library
  styles sit in `@layer agentic-ui`, so any plain CSS of yours wins without `!important`.

With cascade layers (Tailwind v4 and others), put this line first in your CSS, before the library's stylesheet:

```css
@layer theme, base, agentic-ui, components, utilities;
@import "tailwindcss";
```

It keeps Tailwind's reset from undoing the components' look, and lets your utilities win.

## For coding agents

Claude Code, Cursor, Codex and others don't look for a guide inside a package by themselves. Put this in your project's
`AGENTS.md` or `CLAUDE.md`:

```md
For chat UI (cards, forms, approvals, canvases) use @foldspace_npm/agentic-ui.
Read node_modules/@foldspace_npm/agentic-ui/AGENTS.md first,
then the page of each component you use in node_modules/@foldspace_npm/agentic-ui/docs/.
To test them in a browser, use startTesting() (AGENTS.md, "Testing"), not selectors.
```

The guide is for this exact version. In the package's folder (`node_modules/@foldspace_npm/agentic-ui/`):

- `AGENTS.md`: the guide an agent reads first (which component, import rules, common mistakes).
- `llms.txt`: a short index of all the pages. `llms-full.txt`: all of them in one file.
- `components.json`: the same as JSON, with each component's data and props as JSON Schema.
- `docs/<tag>.md`: one page per component, with its data, props, events, labels and snippets; `docs/themes/`: your app's theme; `custom-elements.json`: the web-components manifest.

Code for connecting a component to the Vercel AI SDK, CopilotKit, assistant-ui or MCP Apps: [docs/agents](https://github.com/foldspace-ai/agentic-ui/tree/main/docs/agents).

**An agent that tests your page** doesn't need selectors. Call `startTesting()` from `@foldspace_npm/agentic-ui/testing` on your test pages, and
`window.agenticUiTesting` lists every component with its state and controls (`snapshot()`), and presses and fills them in
(`act("new-deal", "field:amount", 5000)`). Submits are refused unless you start it with `allowSubmit: "always"`. More in the
package's `AGENTS.md`, under Testing.

For tests, `@foldspace_npm/agentic-ui/testing` has example props for every component (`default`, `empty`, `error`, `loading`, `bad`).

## Versions

- **0.x** (now): only the latest release gets fixes. Any 0.x release may change how a component looks.
- **1.x** (from 1.0): the latest 1.x by default, or pin an exact version. Patch and minor releases never change how
  anything looks; 2.x only when you choose it.
- On your own pages, pin: npm pins through your lockfile, and the script-tag snippets above use an exact version with its
  integrity hash.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING.md](https://github.com/foldspace-ai/agentic-ui/blob/main/CONTRIBUTING.md)
first: setup, branch and title rules, changesets, tests first, and how releases work. Report a vulnerability privately,
as [SECURITY.md](https://github.com/foldspace-ai/agentic-ui/blob/main/SECURITY.md) says, never in a public issue.

## License

MIT. See [LICENSE](LICENSE).
