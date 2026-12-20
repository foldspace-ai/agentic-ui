// Confirm with long names and values, and a word to type.
import { Confirm } from "@foldspace_npm/agentic-ui/react";
import { long } from "../confirm-long/data.js";
import "../fixture.css";

export default function ConfirmLongPage() {
  return (
    <main className="page">
      <Confirm data={long} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
