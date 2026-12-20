// Confirm on the server: the example data from @foldspace_npm/agentic-ui/testing (plain JSON a server component can pass).
import { Confirm } from "@foldspace_npm/agentic-ui/react";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";
import "../fixture.css";

export default function ConfirmPage() {
  return (
    <main className="page">
      <Confirm data={fixtures.Confirm.default.data} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
