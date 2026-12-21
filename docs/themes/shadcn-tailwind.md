# shadcn/ui and Tailwind CSS v4

## shadcn/ui

shadcn/ui keeps its colors in CSS variables, and the class `dark` on `<html>` changes them. Point the theme at those variables. It then follows your colors, in light and dark, also when you change them later.

`agentic-theme.tsx`:

```tsx
"use client";
import { ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import type { Theme } from "@foldspace_npm/agentic-ui";
import { useSyncExternalStore, type ReactNode } from "react";

const colors: Theme = {
  primary: "var(--primary)",
  onPrimary: "var(--primary-foreground)",
  text: "var(--foreground)",
  textSecondary: "var(--muted-foreground)",
  background: "var(--background)",
  paper: "var(--card)",
  border: "var(--border)",
  divider: "var(--border)",
  error: "var(--destructive)",
  radius: "calc(var(--radius) * 0.8)", // the same as rounded-md
  fontFamily: "var(--font-sans)",
};

const isDark = () => document.documentElement.classList.contains("dark");
function onSwitch(changed: () => void) {
  const observer = new MutationObserver(changed);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

/** Put it around your app, or around the chat. */
export function AgenticTheme({ children }: { children: ReactNode }) {
  const dark = useSyncExternalStore(onSwitch, isDark, () => false);
  return <ThemeProvider theme={{ ...colors, mode: dark ? "dark" : "light" }}>{children}</ThemeProvider>;
}
```

It looks at the class, so it works with `next-themes` and with the Vite `ThemeProvider` from the shadcn/ui docs. `mode` is for what shadcn/ui has no variable for: `success`, `warning`, and the browser's own parts, like scrollbars. If your app has a variable for one of them, add it (`warning: "var(--warning)"`).

**Another look for one component**: give it its own `theme`. Your variables work there too.

```tsx
import { Confirm } from "@foldspace_npm/agentic-ui/react";

export const DeleteCard = () => (
  <Confirm
    data={{ title: "Delete 3 files", summary: "They are gone for everyone.", confirmLabel: "Delete" }}
    theme={{ primary: "var(--destructive)", onPrimary: "var(--background)" }}
  />
);
```

## Tailwind CSS v4 without shadcn/ui

Set the library's variables in your CSS, from Tailwind's. `@variant dark` follows the dark mode your Tailwind uses: the system, or your own class.

```css
@layer theme, base, agentic-ui, components, utilities;
@import "tailwindcss";
@import "@foldspace_npm/agentic-ui/agentic-ui.css";

:root {
  --aui-primary: var(--color-teal-700);
  --aui-on-primary: var(--color-white);
  --aui-paper: var(--color-white);
  --aui-text: var(--color-gray-900);
  --aui-radius: var(--radius-md);
  --aui-font: var(--font-sans);

  @variant dark {
    --aui-primary: var(--color-teal-300);
    --aui-on-primary: var(--color-teal-950);
    --aui-paper: var(--color-gray-900);
    --aui-text: var(--color-gray-100);
  }
}
```

Then say the mode on `<html>`, for the colors you don't set: `<html data-aui-mode="auto">`. If your app has its own dark switch, set it to `"dark"` or `"light"` there instead, where you change the class.

Tailwind leaves out the color variables nothing uses. These rules use them, so they are there. For a `theme` in JavaScript with Tailwind's variables, import them all: `@import "tailwindcss" theme(static);`.

## The layer line

Keep the `@layer` line first in your CSS with shadcn/ui too. It stops Tailwind's reset from undoing the components' look: [Styling](https://github.com/foldspace-ai/agentic-ui/blob/main/docs/sections/styling.md).

## Tested with

`tailwindcss` 4.3.5, and the default (neutral) variables of shadcn/ui.
