// The same card with only what is required: no subtitle, no deltas, no trends, no footer.
import { KpiTiles } from "@foldspace_npm/agentic-ui/react";
import "../fixture.css";

const data = {
  title: "This month",
  metrics: [
    { label: "MRR", value: 48200, format: { style: "currency" } },
    { label: "Churn", value: 2.4, format: { style: "percent" } },
    { label: "Signups", value: 312 },
  ],
};

export default function Minimal() {
  return (
    <main className="page">
      <KpiTiles data={data} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
