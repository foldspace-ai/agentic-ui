// A saved chat on the server: Confirm with the answer the user gave then (cancelled). The server HTML is the line itself.
import { Confirm } from "@foldspace_npm/agentic-ui/react";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";
import "../fixture.css";

export default function AnsweredPage() {
  return (
    <main className="page">
      <Confirm data={fixtures.Confirm.default.data} answer={{ confirmed: false }} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
