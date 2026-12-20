// OnboardingCanvas on the server, in a canvas panel (a fixed-size box beside the chat).
import { OnboardingCanvas } from "@foldspace/agentic-ui/react";
import { fixtures } from "@foldspace/agentic-ui/testing";
import "../fixture.css";

export default function OnboardingPage() {
  return (
    <main className="panel">
      <OnboardingCanvas data={fixtures.OnboardingCanvas.default.data} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
