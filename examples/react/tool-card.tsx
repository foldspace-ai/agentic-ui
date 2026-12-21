import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import type { KpiTilesData } from "@foldspace_npm/agentic-ui";
import { Confirm, KpiTiles } from "@foldspace_npm/agentic-ui/react";
import { useEffect, useRef } from "react";

/** A tool call, as your agent's API describes it. The input of add_seats is what the model wrote: check it. */
export type ToolCall =
  | { id: string; name: "show_pipeline"; status: "running" | "done" | "failed"; result?: KpiTilesData; error?: string }
  | { id: string; name: "add_seats"; status: "waiting" | "answered"; input: { current: number; add: number }; result?: Answer };

export type Answer = { confirmed: boolean } | { error: string };

/** answer sends the tool's result back to your agent, however you talk to it. Render one ToolCard per call, key={call.id}. */
export function ToolCard({ call, answer }: { call: ToolCall; answer(id: string, result: Answer): void }) {
  const wrong = call.name === "add_seats" && !(Number.isInteger(call.input.current) && Number.isInteger(call.input.add) && call.input.add > 0);
  const tell = wrong && call.status === "waiting", told = useRef(false);
  useEffect(() => {
    if (!tell || told.current) return;
    told.current = true;
    answer(call.id, { error: "add_seats needs two whole numbers: current, and add (above 0)." });
  }, [tell, call.id, answer]);

  if (call.name === "show_pipeline") {
    if (call.status === "failed") return <KpiTiles state={{ kind: "error", text: call.error }} />;
    return <KpiTiles data={call.result} state={call.status === "done" ? "ready" : "loading"} />;
  }
  const saved = call.result && "confirmed" in call.result ? call.result : undefined;
  if (call.status === "answered" && !saved) return <p>Something went wrong with this card.</p>; // the call is over: nothing to confirm or cancel
  if (wrong) return <Confirm state={{ kind: "error", text: "Something went wrong. Try again." }} />;
  const { current, add } = call.input;
  /** Your API makes the change, and keeps the first answer under the call's id: a second one, after a reload, gets that one back. */
  async function save(confirmed: boolean) {
    const res = await fetch("/api/seats", { method: "POST", body: JSON.stringify({ id: call.id, add, confirmed }) });
    // A throw keeps the card open with the message, and the agent hears nothing.
    if (!res.ok) throw new Error(confirmed ? "The seats weren't added. Try again." : "That didn't go through. Try again.");
    answer(call.id, await res.json());
  }
  return (
    <Confirm
      answer={saved} // the card shows the answer, never live buttons
      theme={{ mode: "auto", primary: "#7c3aed" }}
      data={{
        title: `Add ${add} seats`,
        summary: `Your plan goes from ${current} to ${current + add} seats today.`,
        changes: [{ field: "Seats", from: current, to: current + add }],
        confirmLabel: `Add ${add} seats`,
        done: { title: `${add} seats added` },
      }}
      onSubmit={() => save(true)}
      onCancel={() => save(false)}
    />
  );
}
