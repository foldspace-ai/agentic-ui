<!-- The README's source. scripts/gen-docs.mjs fills in the {{…}} values (this version, its script-tag URLs and integrity
     hashes, KpiTiles' generated snippets) and writes README.md. Edit this file, then run npm run build. -->
# {{name}}

{{description}}

Made by [Foldspace](https://foldspace.ai), the Product Agent for SaaS products.

Works with [WebMCP](https://developer.chrome.com/docs/ai/webmcp): an agent in the user's browser, like ChatGPT, can fill in the cards that ask for something.

Agentic-UI is a set of UI components an AI agent shows to a user: chat cards (a few numbers, a change to approve) and
canvases beside the chat (a setup guide). Each component takes plain JSON `data` with a JSON Schema, so an agent can
fill it, and draws its own loading, empty and error states. One contract, four ways to use it: a script tag, a JS
call, an import map, or React. Cards work on desktop and mobile; canvases are for desktop. Light and dark, right-to-left,
and no inline styles (it runs under a strict Content-Security-Policy).

This README describes version {{version}}. Components in it:

{{components}}

## Install

{{soon}}

With npm:

```sh
npm install {{name}}
```

Without a bundler, serve the files of the package's `cdn/` folder from your own server. No other domain is involved, so your Content-Security-Policy stays as it is. Copy
`node_modules/{{name}}/cdn/` to `public/agentic-ui/{{version}}/`, or wherever your app keeps static files. The snippets
below load them from `/agentic-ui/{{version}}/`, with these integrity hashes (change the path if yours is another):

| File | URL | Integrity |
|---|---|---|
| Styles | `{{cdn:agentic-ui.css}}` | `{{integrity:agentic-ui.css}}` |
| Script (registers the `<aui-…>` tags) | `{{cdn:agentic-ui.js}}` | `{{integrity:agentic-ui.js}}` |
| ES module | `{{cdn:agentic-ui.mjs}}` | `{{integrity:agentic-ui.mjs}}` |
| ES module with the styles inside, [for places the styles can't load](#inside-your-agent) | `{{cdn:agentic-ui-inline.mjs}}` | `{{integrity:agentic-ui-inline.mjs}}` |

Keep the version and the `integrity` attribute: a page that loads a pinned file with its hash never changes under you. After an update, copy the files again and take the new hashes.
Load the script with `defer` (or the ES module with `type="module"`), never as a plain blocking `<script src>`: a slow or missing file then holds up nothing on your page. The tags upgrade when the script arrives, and properties you set before that are kept.

## Four ways to use a component

The same card, KpiTiles, four ways. Every component has these four snippets in its page, `docs/<tag>.md` in the package.

**1. Script tag**: no build step. The tag is a web component; set its `data` property, listen for its events.

{{snippet:scriptTag}}

**2. JS**: `mount(element, props)` returns a handle with `update(props)` and `destroy()`.

{{snippet:jsMount}}

**3. Import map**: the npm imports, without a bundler.

{{snippet:cdnImport}}

**4. React** (18 and 19). On the server (Next.js and others) it renders a skeleton of the same size; the live
component takes over after hydration.

{{snippet:react}}

**Next.js App Router**: the React components are client components, so a callback (`onSubmit`, `onStepClick`, …)
needs a client boundary: a file of yours that starts with `"use client"`. A server component can render them only with
plain data (no functions). For example, `app/approve-card.tsx`:

```tsx
"use client";
import { Confirm, type ConfirmProps } from "{{name}}/react";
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
import { Confirm } from "{{name}}";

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

Where a stylesheet can't load (a sandboxed iframe, a single-file app), import from `{{name}}/inline`, or, without a
bundler, from the one file `{{cdn:agentic-ui-inline.mjs}}`. They are the same components, and they bring their styles with them (pass
`mount` your `nonce` if your Content-Security-Policy needs one).

**Building a Foldspace agent?** These components have built-in support in the Foldspace SDK; you don't need this section.

## Theme

Set a theme with `applyTheme(element, theme)`, `<ThemeProvider theme={…}>` in React, or any component's `theme` prop.
The nearest one wins: set it once for the whole page, and again on one component that should look different.

```js
import { applyTheme } from "{{name}}";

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

The guide is for this exact version. In the package's folder (`node_modules/{{name}}/`):

- `AGENTS.md`: the guide an agent reads first (which component, import rules, common mistakes).
- `llms.txt`: a short index of all the pages. `llms-full.txt`: all of them in one file.
- `components.json`: the same as JSON, with each component's data and props as JSON Schema.
- `docs/<tag>.md`: one page per component, with its data, props, events, labels and snippets; `docs/themes/`: your app's theme; `custom-elements.json`: the web-components manifest.

Code for connecting a component to the Vercel AI SDK, CopilotKit, assistant-ui or MCP Apps: [docs/agents](https://github.com/foldspace-ai/agentic-ui/tree/main/docs/agents).

**An agent that tests your page** doesn't need selectors. Call `startTesting()` from `{{name}}/testing` on your test pages, and
`window.agenticUiTesting` lists every component with its state and controls (`snapshot()`), and presses and fills them in
(`act("new-deal", "field:amount", 5000)`). Submits are refused unless you start it with `allowSubmit: "always"`. More in the
package's `AGENTS.md`, under Testing.

For tests, `{{name}}/testing` has example props for every component (`default`, `empty`, `error`, `loading`, `bad`).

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

{{license}}. See [LICENSE](LICENSE).
