// OnboardingCanvasCard on the server: the small box for the chat. A server component:
// it imports OnboardingCanvasCard, because a server component can't read a property (.Card) of a client component.
import { OnboardingCanvasCard } from "@foldspace_npm/agentic-ui/react";
import { fixtures } from "@foldspace_npm/agentic-ui/testing";
import "../fixture.css";

export default function OnboardingCardPage() {
  return (
    <main className="page">
      <OnboardingCanvasCard data={fixtures.OnboardingCanvas.default.data} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
