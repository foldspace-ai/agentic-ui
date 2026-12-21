// A server component page: KpiTiles from @foldspace_npm/agentic-ui/react ("use client" inside) with plain JSON props.
import { KpiTiles } from "@foldspace_npm/agentic-ui/react";
import { data } from "./data.js";
import "./fixture.css";

export default function Page() {
  return (
    <main className="page">
      <KpiTiles data={data} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
