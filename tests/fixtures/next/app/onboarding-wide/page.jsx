// OnboardingCanvas on the server, as wide as the window: the guide on a desktop, "Open on a computer" on a phone.
import { OnboardingCanvas } from "@foldspace_npm/agentic-ui/react";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";

export default function OnboardingWidePage() {
  return (
    <main>
      <OnboardingCanvas data={fixtures.OnboardingCanvas.default.data} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
