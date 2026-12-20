# Your own CSS variables

Your app has variables like these, and a switch that puts `data-theme="dark"` on `<html>`:

```css
:root { --brand: #0f766e; --on-brand: #ffffff; --surface: #ffffff; --ink: #111827; }
[data-theme="dark"] { --brand: #5eead4; --on-brand: #042f2e; --surface: #000000; --ink: #ffffff; }
```

Pick one of two ways.

## In JavaScript

Use the variables as colors. They change by themselves; `mode` is for the colors you don't give.

```js
import { applyTheme } from "@foldspace_npm/agentic-ui";

const html = document.documentElement;
let remove = () => {};

function followApp() {
  remove();
  remove = applyTheme(document.body, {
    mode: html.dataset.theme === "dark" ? "dark" : "light",
    primary: "var(--brand)", onPrimary: "var(--on-brand)", paper: "var(--surface)", text: "var(--ink)",
  });
}

followApp();
new MutationObserver(followApp).observe(html, { attributes: true, attributeFilter: ["data-theme"] });
```

- Give `onPrimary` with `primary`. The library can't read a variable's color, so it can't work out the text for you. Without it, the browser picks black or white, if it is from July 2024 or later.
- Set the theme on an element where your variables have their values: the one that has them, or one inside it.
- If your variables follow the system (`@media (prefers-color-scheme: dark)`), use `mode: "auto"` and leave the observer out.

## In CSS only

Set the library's variables from yours. One rule is enough for light and dark, because yours change.

```css
:root { --aui-primary: var(--brand); --aui-on-primary: var(--on-brand); --aui-paper: var(--surface); --aui-text: var(--ink); }
```

Your switch also says the mode, for the colors you don't set:

```js
function setDark(dark) {
  const html = document.documentElement;
  html.dataset.theme = html.dataset.auiMode = dark ? "dark" : "light";
}
setDark(matchMedia("(prefers-color-scheme: dark)").matches);
```

Keep the rule outside any `@layer`, and put `data-aui-mode` on the same element, or the library's own colors win.

| Theme key | Variable |
|---|---|
| `primary`, `onPrimary` | `--aui-primary`, `--aui-on-primary` |
| `text`, `textSecondary` | `--aui-text`, `--aui-text-2` |
| `background`, `paper` | `--aui-bg`, `--aui-paper` |
| `border`, `divider` | `--aui-border`, `--aui-divider` |
| `success`, `warning`, `error` | `--aui-success`, `--aui-warning`, `--aui-error` |
| `fontFamily`, `fontSize`, `radius` | `--aui-font`, `--aui-font-size`, `--aui-radius` |

## Another look for one component

Its own `theme` wins, with your variables or without:

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

const el = document.body.appendChild(document.createElement("div"));
Confirm.mount(el, {
  data: { title: "Delete 3 files", summary: "They are gone for everyone.", confirmLabel: "Delete" },
  theme: { primary: "var(--ink)", onPrimary: "var(--surface)" },
});
```

Or in CSS, on an element around it: `.delete { --aui-primary: var(--ink); --aui-on-primary: var(--surface); }`.
