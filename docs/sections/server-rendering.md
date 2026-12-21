`@foldspace_npm/agentic-ui/react` is `"use client"`, and nothing touches `document` or `window` on import. On the server each component draws what you pass it, at the size the live one will have: its data as a skeleton (one tile per metric, the title), or its `state` (loading, empty or error) as the live component draws it. The live component mounts after hydration, in place. No data yet? Pass `state="loading"`. A Confirm with a saved `answer` renders its answered line itself. `mode: "auto"` and `size: "auto"` resolve in the browser, so there is no hydration mismatch. Until then the stylesheet lays the skeleton out by its width; a canvas sends both its page and the small box it is where it has no room, and shows the one that fits. Set `size` to send only one.

To keep dark mode from flashing when the user's choice is saved by your app (or to follow the OS before any script loads), set `data-aui-mode` on `<html>` before the first paint. Next.js App Router:

```jsx
// app/layout.jsx
import "@foldspace_npm/agentic-ui/agentic-ui.css";

// Before the first paint: the user's saved mode ("light" or "dark"), else "auto" (the OS setting).
// Read it from wherever your app keeps the choice; "aui-mode" in localStorage is only an example.
const prePaint = `try{document.documentElement.setAttribute("data-aui-mode",localStorage.getItem("aui-mode")||"auto")}catch(e){}`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: prePaint }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

- `suppressHydrationWarning` on `<html>` is needed: the script changes an attribute React didn't render. It covers `<html>`'s own attributes only.
- With this snippet, don't pass `mode` to `ThemeProvider` or a component's `theme`: the nearest `data-aui-mode` wins, and theirs is nearer.
- Under a strict CSP the inline script needs your nonce (`<script nonce={nonce} …>`).
- The same line works in any server-rendered page: put the script first in `<head>`.

**Under a strict Content-Security-Policy** (`style-src` without `'unsafe-inline'`), the server HTML has no `style` attribute: skeletons are sized with classes. `ThemeProvider` puts its theme variables in one of two places:

- **With your nonce** (recommended): `<ThemeProvider theme={…} nonce={nonce}>` renders a `<style nonce>` rule scoped to its own element, so the first paint is already themed. Use the same per-request nonce as your policy's `'nonce-…'` (in Next.js, made in middleware and read in the page).
- **Without a nonce**: nothing inline. The theme goes on through the CSSOM at hydration, so a server-rendered page shows the default theme until then: a brief flash of the default colors. Pass the nonce to avoid it.

```jsx
// app/page.jsx
import { headers } from "next/headers";
import { KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";

const data = { title: "Pipeline this quarter", metrics: [{ label: "Open pipeline", value: 1284000 }, { label: "Win rate", value: 31.5 }] };

export default async function Page() {
  const nonce = (await headers()).get("x-nonce") ?? undefined; // set by your middleware with the CSP header
  return (
    <ThemeProvider theme={{ primary: "#7c3aed" }} nonce={nonce}>
      <KpiTiles data={data} />
    </ThemeProvider>
  );
}
```

**Known limits:**

- The page moves when the data arrives after `state="loading"`: a loading card has its own height, not the data's (the server can't know it).
- Pass `locale` when the page isn't in English. Without it the server sizes numbers as English ones, and a long number can need more room in the user's language.
- In Safari, inside an element with CSS `zoom`, the skeleton picks its size from the zoomed width, so a card can change size when it loads. The loaded card is right. Set `size` to avoid it. (The browser's own zoom isn't CSS `zoom`.)
