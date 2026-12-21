// ThemeProvider without a nonce, in a server component: nothing inline on the server (the strict policy would refuse
// it); the theme goes on at mount, so the server skeleton shows the default paper until then.
import { KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import { data } from "../data.js";
import { THEME } from "../theme.js";
import "../fixture.css";

export default function ThemePage() {
  return (
    <main className="page">
      <ThemeProvider theme={THEME}>
        <KpiTiles data={data} locale="en-US" theme={{ motion: "none" }} />
      </ThemeProvider>
    </main>
  );
}
