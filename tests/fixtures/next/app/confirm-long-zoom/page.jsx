// The same card on a page at 200% zoom.
import { Confirm } from "@foldspace_npm/agentic-ui/react";
import { long } from "../confirm-long/data.js";
import "../fixture.css";

export default function ConfirmLongZoomPage() {
  return (
    <main className="page zoomed">
      <Confirm data={long} locale="en-US" theme={{ motion: "none" }} />
    </main>
  );
}
