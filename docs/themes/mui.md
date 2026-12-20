# MUI

Read the colors from the MUI theme your app has. This works for a theme with one palette, for `colorSchemes` (light and dark), and with `cssVariables: true`.

`agentic-theme.tsx`:

```tsx
"use client";
import { ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import type { Theme } from "@foldspace_npm/agentic-ui";
import { useColorScheme, useTheme } from "@mui/material/styles";
import type { ReactNode } from "react";

function useMuiTheme(): Theme {
  const mui = useTheme();
  const { mode, systemMode } = useColorScheme();
  const p = (mui.vars ?? mui).palette; // with cssVariables: true, the colors are var(--mui-palette-…)
  const colors = {
    primary: p.primary.main,
    onPrimary: p.primary.contrastText,
    text: p.text.primary,
    textSecondary: p.text.secondary,
    background: p.background.default,
    paper: p.background.paper,
    border: p.divider,
    divider: p.divider,
    success: p.success.main,
    warning: p.warning.main,
    error: p.error.main,
  };
  return {
    mode: (mode === "system" ? systemMode : mode) ?? mui.palette.mode,
    ...colors,
    dark: colors, // they are the colors of the mode MUI is in, so dark uses them as they are
    radius: mui.shape.borderRadius,
    fontFamily: mui.typography.fontFamily,
  };
}

/** Put it inside MUI's ThemeProvider, around your app or around the chat. */
export function AgenticTheme({ children }: { children: ReactNode }) {
  return <ThemeProvider theme={useMuiTheme()}>{children}</ThemeProvider>;
}
```

```tsx
import { createTheme, ThemeProvider } from "@mui/material/styles";
import { AgenticTheme } from "./agentic-theme";
import type { ReactNode } from "react";

const theme = createTheme({
  colorSchemes: {
    light: { palette: { primary: { main: "#0f766e" } } },
    dark: { palette: { primary: { main: "#5eead4" }, background: { paper: "#000000" } } },
  },
});

export const App = ({ children }: { children: ReactNode }) => (
  <ThemeProvider theme={theme}>
    <AgenticTheme>{children}</AgenticTheme>
  </ThemeProvider>
);
```

When your app calls MUI's `setMode`, or the user's system changes, the components change with it.

**Another look for one component**: give it its own `theme`, for example with another color of your palette.

```tsx
import { Confirm } from "@foldspace_npm/agentic-ui/react";
import { useTheme } from "@mui/material/styles";

export function DeleteCard() {
  const mui = useTheme();
  const { main, contrastText } = (mui.vars ?? mui).palette.error;
  const red = { primary: main, onPrimary: contrastText };
  return <Confirm data={{ title: "Delete 3 files", summary: "They are gone for everyone.", confirmLabel: "Delete" }} theme={{ ...red, dark: red }} />;
}
```

## Tested with

`@mui/material` 9.6.0, `react` 19.3.1.
