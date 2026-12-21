// ThemeProvider with the page's nonce, in a server component: the theme is in the server HTML as a <style nonce>, so
// the skeleton is themed before hydration, under a policy without 'unsafe-inline'.
import { KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import { NONCE } from "../../csp.mjs";
import { data } from "../data.js";
import { THEME } from "../theme.js";
import "../fixture.css";

export default function ThemeNoncePage() {
  return (
    <main className="page">
      <ThemeProvider theme={THEME} nonce={NONCE}>
        <KpiTiles data={data} locale="en-US" theme={{ motion: "none" }} />
      </ThemeProvider>
    </main>
  );
}
