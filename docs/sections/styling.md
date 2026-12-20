Go down this list only as far as you need:

1. **Theme**: `applyTheme(el, theme)`, `<ThemeProvider theme={…}>` or a component's `theme` prop. Keys: `mode` (`"light" | "dark" | "auto"`), `primary`, `onPrimary`, `text`, `textSecondary`, `background`, `paper`, `border`, `divider`, `success`, `warning`, `error`, `fontFamily`, `fontSize`, `radius`, `density`, `motion`. They become `--aui-*` CSS variables on that scope; the nearest scope wins. Set it once, on `document.body` or around your app, and every component follows. `dark` takes the same color keys and holds the exact colors for dark: `{ mode: "auto", primary: "#0f766e", dark: { primary: "#5eead4", paper: "#000000" } }`. A dark color you leave out is worked out from the light one. Without `onPrimary`, the text on a button is white, or dark where white is too hard to read on your `primary`. A value it can't use (the wrong type, a word it doesn't know, or text with `{ } ; < >` or `\`) is dropped, with a development warning naming the key.
2. **Props**: `labels` (every word, screen-reader text included), `classNames` (your class on a named part), `className` and `style` (on the root), plus each component's own options.
3. **CSS**: class names start with `aui-` and never change (`.aui-<block>__<part>`, listed per component). State is in attributes: `[data-state="ready"]`, `[data-tone="bad"]`, `[data-size="compact"]`. The library's styles sit in `@layer agentic-ui`, so any plain (unlayered) CSS of yours wins without `!important`. One small rule outside the layer resets your page's element-wide rules (`button { all: unset }`, `* { line-height: 3 }`) inside a component, and stays weaker than any class of yours.

**A color the library can't read** (`var(--brand)`, `oklch(…)`, a name) is used as you give it, in light and dark. Give `onPrimary` with such a `primary`: without it the browser picks black or white, which needs a browser from July 2024 or later.

**Your app already has a theme?** These pages have the code, in light and dark, with your app's own dark switch (in this package, and on GitHub: https://github.com/foldspace-ai/agentic-ui/tree/main/docs/themes):

{{themes}}

**With cascade layers (Tailwind v4 and others)**, put this line first in your CSS, before `@import "tailwindcss"`:

```css
@layer theme, base, agentic-ui, components, utilities;
@import "tailwindcss";
```

It puts the library's layer after Tailwind's `theme` and `base` (so the preflight reset doesn't undo the library's look) and before `components` and `utilities` (so your utilities win: `font-bold` through `classNames`).

The first `@layer` the browser sees fixes the order, so the line must load before the library's stylesheet. Either import your CSS before `@foldspace_npm/agentic-ui/agentic-ui.css`, or import the library's CSS in the same file, after the line:

```css
@layer theme, base, agentic-ui, components, utilities;
@import "tailwindcss";
@import "@foldspace_npm/agentic-ui/agentic-ui.css";
```

**What still reaches inside a component.** Two kinds of page CSS get past that reset:

- `!important` on an element rule (`ul { list-style: disc !important; }`, `* { box-sizing: content-box !important; }`): an important rule always beats the library's.
- A class or id rule aimed at elements (`.content h3 { … }`, `#main p { … }`): it is as specific as your own classes, which are meant to win.

The fix is on the page's side: scope those rules to your own markup (`.content > h3`, or `.content h3:not(.aui *)`), or drop the `!important`. To change how a component looks, use the theme or `classNames` above, not element rules.
