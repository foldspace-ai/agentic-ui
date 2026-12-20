# Your app's theme

Set it once, on the element around everything. Every component below it follows, also the ones you show later.

| Your app has | Page |
|---|---|
| Colors you can write down | This one |
| shadcn/ui, or Tailwind CSS v4 | [shadcn-tailwind.md](shadcn-tailwind.md) |
| MUI | [mui.md](mui.md) |
| Its own CSS variables | [css-variables.md](css-variables.md) |

## Set it once

The colors at the top are for light. The ones in `dark` are for dark, used exactly as you give them. `mode: "auto"` follows the user's system.

```js
import { applyTheme } from "@foldspace_npm/agentic-ui";

applyTheme(document.body, {
  mode: "auto",
  primary: "#0f766e", onPrimary: "#ffffff", paper: "#ffffff", text: "#111827",
  dark: { primary: "#5eead4", onPrimary: "#042f2e", paper: "#000000", text: "#ffffff" },
  radius: 8,
});
```

**With the script tag**, `applyTheme` is in `AgenticUI`:

```html
<script type="module">
  AgenticUI.applyTheme(document.body, {
    mode: "auto",
    primary: "#0f766e", onPrimary: "#ffffff",
    dark: { primary: "#5eead4", onPrimary: "#042f2e" },
  });
</script>
```

**In React**, put `ThemeProvider` around your app:

```tsx
import { ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import type { Theme } from "@foldspace_npm/agentic-ui";
import type { ReactNode } from "react";

const theme: Theme = {
  mode: "auto",
  primary: "#0f766e", onPrimary: "#ffffff", paper: "#ffffff", text: "#111827",
  dark: { primary: "#5eead4", onPrimary: "#042f2e", paper: "#000000", text: "#ffffff" },
};

export function App({ children }: { children: ReactNode }) {
  return <ThemeProvider theme={theme}>{children}</ThemeProvider>;
}
```

## Which colors to give

- **Only the light ones**: the dark ones are worked out from them.
- **Some dark ones**: those are used as they are, and the rest is worked out.
- **`paper` and `text` together**, and **`primary` and `onPrimary` together** (the text on a button). Then you know they read well.
- **No `onPrimary`**: in dark it is the color that reads best on your dark `primary`. In light it is white, or dark where white is too hard to read (on yellow, for example).
- **A color the library can't read** (`var(--brand)`, `oklch(…)`, `teal`) is used as it is, in dark too. Without an `onPrimary`, the browser picks black or white for it, in light and dark. That needs a browser from July 2024 or later, so give `onPrimary` too.

## Your app has its own dark switch

Then don't use `"auto"`: it follows the system, not your switch. Give the mode your app is in, and set the theme again when it changes. Here the switch puts the class `dark` on `<html>`:

```js
import { applyTheme } from "@foldspace_npm/agentic-ui";

const html = document.documentElement;
let remove = () => {};

function followApp() {
  remove();
  remove = applyTheme(document.body, {
    mode: html.classList.contains("dark") ? "dark" : "light",
    primary: "#0f766e", onPrimary: "#ffffff",
    dark: { primary: "#5eead4", onPrimary: "#042f2e" },
  });
}

followApp();
new MutationObserver(followApp).observe(html, { attributes: true, attributeFilter: ["class"] });
```

In React, pass `ThemeProvider` the `mode` from where your app keeps it.

## Another look for one component

Its own `theme` wins, and changes only what you give:

```js
import { Confirm } from "@foldspace_npm/agentic-ui";

const el = document.body.appendChild(document.createElement("div"));
Confirm.mount(el, {
  data: { title: "Delete 3 files", summary: "They are gone for everyone.", confirmLabel: "Delete" },
  theme: { primary: "#b91c1c", onPrimary: "#ffffff", dark: { primary: "#fca5a5", onPrimary: "#450a0a" } },
});
```

In React it is the same prop: `<Confirm theme={…} />`. On a tag it is the `theme` property, or the attribute as JSON.
