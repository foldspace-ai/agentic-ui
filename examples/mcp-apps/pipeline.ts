import { applyTheme, KpiTiles, type KpiTilesData } from "@foldspace_npm/agentic-ui/inline"; // the styles are inside
import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "pipeline", version: "1.0.0" });
const card = KpiTiles.mount(document.body, { state: "loading" });

// Set the handlers before connect(): the host sends the result as soon as the view is ready.
app.ontoolresult = ({ isError, structuredContent }) => {
  if (isError) card.update({ state: { kind: "error", text: "These numbers didn't load." } });
  else card.update({ state: "ready", data: structuredContent as unknown as KpiTilesData });
};
const theme = () => applyTheme(document.body, { mode: app.getHostContext()?.theme ?? "auto" });
app.onhostcontextchanged = theme;
app.connect().then(theme);
