// Long numbers: the server's skeleton has as many tiles in a row as the live card, at every width.
import { KpiTiles } from "@foldspace_npm/agentic-ui/react";
import "../fixture.css";

const usd = { style: "currency", currency: "USD", digits: 2 }, trend = [3, 5, 4, 7], delta = { value: 12.4, vs: "vs Q3" };
const metrics = [
  { label: "Net result", value: -12840000.5, format: usd, trend, delta },
  { label: "Pipeline", value: 1284000, format: { style: "currency", currency: "CHF" }, trend, delta },
  { label: "Win rate", value: 31.5, format: { style: "percent" }, trend, delta },
  { label: "Deals", value: 23, trend, delta },
];

export default function LongNumbersPage() {
  return (
    <main className="page">
      <KpiTiles data={{ title: "This quarter", metrics }} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
