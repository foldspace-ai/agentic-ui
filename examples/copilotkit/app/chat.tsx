"use client";
import "@copilotkit/react-core/v2/styles.css";
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import type { KpiTilesData } from "@foldspace_npm/agentic-ui";
import { Confirm, KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import { CopilotChat, CopilotChatInput, CopilotKitProvider, ToolCallStatus, useCopilotKit, useHumanInTheLoop, useRenderTool } from "@copilotkit/react-core/v2";
import type { CopilotChatInputProps, ReactHumanInTheLoop } from "@copilotkit/react-core/v2";
import type { ComponentProps } from "react";
import { z } from "zod";

/** A tool's result is text: JSON, or "Error: …" when the tool threw. */
function PipelineCard({ result }: { result?: string }) {
  if (result === undefined) return <KpiTiles state="loading" />;
  if (result.startsWith("Error")) return <KpiTiles state={{ kind: "error", text: "These numbers didn't load." }} />;
  return <KpiTiles data={JSON.parse(result) as KpiTilesData} />;
}

const seats = z.object({ current: z.number().int(), add: z.number().int().positive() });
type SeatsProps = ComponentProps<ReactHumanInTheLoop<z.infer<typeof seats>>["render"]>;
type Answer = { confirmed: boolean };

function SeatsCard({ toolCallId, args, status, result, respond }: SeatsProps) {
  if (status === ToolCallStatus.InProgress) return <Confirm state="loading" />;
  // CopilotKit refuses an input that doesn't fit and tells the agent, but it still renders the card with it: check it here too.
  const input = seats.safeParse(args);
  if (!input.success) return <p>Something went wrong. Try again.</p>;
  const { current, add } = input.data;
  // "Error: …": CopilotKit ended the call. The change may have been on its way, so the line doesn't say whether it was made.
  if (status === ToolCallStatus.Complete && !result.startsWith("{")) return <p>This card was closed before the chat had its answer.</p>;
  return (
    <Confirm
      answer={result ? JSON.parse(result) as Answer : undefined} // in a saved chat too: the card shows the answer, never live buttons
      data={{
        title: `Add ${add} seats`,
        summary: `Your plan goes from ${current} to ${current + add} seats today.`,
        changes: [{ field: "Seats", from: current, to: current + add }],
        confirmLabel: `Add ${add} seats`,
        done: { title: `${add} seats added` },
      }}
      onSubmit={async () => void respond?.(await saveAnswer(toolCallId, add, true))}
      onCancel={async () => void respond?.(await saveAnswer(toolCallId, add, false))}
    />
  );
}

/** Makes the change when it is a yes. Returns the first answer under this id: a second one, after a reload, changes nothing. */
async function saveAnswer(id: string, add: number, confirmed: boolean): Promise<Answer> {
  const res = await fetch("/api/seats", { method: "POST", body: JSON.stringify({ id, add, confirmed }) });
  // A throw keeps the card open with the message, and the agent hears nothing.
  if (!res.ok) throw new Error(confirmed ? "The seats weren't added. Try again." : "That didn't go through. Try again.");
  return res.json();
}

/** The agent can't read a message while a call has no answer: no writing until the card has one (its change is made, or cancelled). */
function ChatInput(props: CopilotChatInputProps) {
  const cardOpen = useCopilotKit().executingToolCallIds.size > 0; // the tools that run in the browser: here, only add_seats
  return (
    <>
      {cardOpen && <p role="status" style={{ textAlign: "center" }}>Confirm or cancel above first.</p>}
      <CopilotChatInput {...props} {...(cardOpen && { textArea: { disabled: true }, onSubmitMessage: undefined })} />
    </>
  );
}

function Cards() {
  // The route runs this tool: only its card is here.
  useRenderTool({ name: "show_pipeline", parameters: z.object({ quarter: z.string() }), render: PipelineCard });
  // The user answers this one: the agent waits until respond() is called.
  useHumanInTheLoop({
    name: "add_seats",
    description: "Add seats to the plan. The user confirms on a card, which also makes the change. Returns whether they did.",
    parameters: seats,
    render: SeatsCard,
  });
  return null;
}

export function Chat({ threadId }: { threadId?: string }) {
  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit">
      <ThemeProvider theme={{ mode: "auto", primary: "#7c3aed" }}>
        <Cards />
        <CopilotChat threadId={threadId} input={ChatInput} />
      </ThemeProvider>
    </CopilotKitProvider>
  );
}
