# Using the components with an agent framework

The components know nothing about agents: they take JSON `data` and call you back. Each page below connects two of them to one framework: **KpiTiles** shows a tool's result, and **Confirm** sends the user's answer back. The CopilotKit page also keeps a canvas, **OnboardingCanvas**, and the agent up to date with each other.

| Stack | How the answer goes back to the agent | Code |
|---|---|---|
| Vercel AI SDK | `addToolOutput`: the tool's result | [vercel-ai-sdk.md](vercel-ai-sdk.md) |
| CopilotKit | `respond`: the tool's result | [copilotkit.md](copilotkit.md) |
| assistant-ui | `addResult`: the tool's result | [assistant-ui.md](assistant-ui.md) |
| MCP Apps | `sendMessage`: a new chat message | [mcp-apps.md](mcp-apps.md) |
| No agent framework | You send it, from `onSubmit` and `onCancel` | [below](#no-agent-framework) |

The same rules hold in all of them:

- **Make the change inside `onSubmit`, then tell the agent.** If the change throws, the card stays open with your message and the agent hears nothing.
- **One card, one change.** Send the card's id (the tool call's id) with the answer, yes or no. Your API keeps the first answer under that id and returns it to a second one, which can come when the user reloads while the change is being made. The agent hears what your API returns, not what was clicked.
- **Every call gets a result.** Tell the agent about a cancel too. An agent that waits for a tool's result waits forever without one.
- **While a card waits for its answer, the message box is off**, with a line that says why ("Confirm or cancel above first."). It comes back when every card has its answer: the change is made, or the user cancelled. The agent can't read a message before that, and a message that cancels the open cards goes wrong as soon as there are two, or a change is on its way: the agent hears "cancelled" about a change that goes through. Text that is already in the box stays there. (MCP Apps is the exception: its tool has a result as soon as the card shows, so the host's box stays on.)
- **A saved chat shows the answer, not live buttons.** Give Confirm the answer you saved (the tool's result) as `answer`: it shows the line it showed then, and calls nothing.
- **Check the model's input before you show it.** A wrong one gets an error, never a live button, and the agent hears what was wrong.
- **A call that ended in an error gets one line, not a card.** Confirm's error card has a Cancel button, so use it only while the agent still waits for an answer. When you can't know whether the change was made, don't say either way.
- **Show your own words for an error**, not the raw one.

Every change to this repo type-checks the code on these pages against the real packages, builds the three Next.js apps, and runs each example in a browser. The three chat apps run with a scripted model, MCP Apps with a test host, and the plain React one by itself. None of the routes checks who is calling: add your app's sign-in.

## No agent framework

One React component: it shows a tool call and hands back the answer. Turn your message box off while a call is `waiting`, and render the call with `status: "answered"` when a saved chat opens. The code is in [examples/react](../../examples/react).

`tool-card.tsx`:

<!-- code: examples/react/tool-card.tsx -->
```tsx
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
```

It posts the answer and the call's id to `/api/seats`, a route of your app that keeps the first answer under that id ([one that does](../../examples/ai-sdk/app/api/seats/route.ts)). So a second click, after a reload while the change is being made, changes nothing.
