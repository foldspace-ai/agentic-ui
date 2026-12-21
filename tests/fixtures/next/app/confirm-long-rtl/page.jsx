// Confirm in Hebrew, right to left.
import { Confirm } from "@foldspace_npm/agentic-ui/react";
import { hebrew } from "../confirm-long/data.js";
import "../fixture.css";

export default function ConfirmLongRtlPage() {
  return (
    <main className="page">
      <Confirm data={hebrew} locale="he-IL" dir="rtl" theme={{ motion: "none" }} />
    </main>
  );
}
