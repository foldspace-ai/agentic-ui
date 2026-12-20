"use client";
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import type { KpiTilesData } from "@foldspace_npm/agentic-ui";
import { Confirm, KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import { useChatRuntime } from "@assistant-ui/ai-sdk";
import { AssistantRuntimeProvider, AuiConfig, ComposerPrimitive, defineToolkit, MessagePrimitive, ThreadPrimitive, Tools, useAuiState } from "@assistant-ui/react";
import type { ToolCallMessagePartProps } from "@assistant-ui/react";
import { lastAssistantMessageIsCompleteWithToolCalls, type UIMessage } from "ai";
import { useEffect, useState } from "react";

/** A tool that failed: its result is { error: the route's words }. */
const errorText = (result: unknown) => (result as { error?: string }).error;

function PipelineCard({ status, result, isError }: ToolCallMessagePartProps<{ quarter: string }, KpiTilesData>) {
  if (isError) return <KpiTiles state={{ kind: "error", text: errorText(result) }} />;
  if (status.type === "incomplete") return <KpiTiles state={{ kind: "error", text: "The answer was interrupted." }} />;
  return <KpiTiles data={result} state={result ? "ready" : "loading"} />;
}

type Seats = { current: number; add: number };
type Answer = { confirmed: boolean };

/** The user stopped the agent while it wrote the input: assistant-ui keeps the JSON as far as it got. */
function isCutOff(argsText: string) {
  try { JSON.parse(argsText); return false; } catch { return true; }
}

function SeatsCard({ toolCallId, args, argsText, status, result, isError, addResult }: ToolCallMessagePartProps<Seats, Answer>) {
  if (!result && status.type === "running") return <Confirm state="loading" />;
  // The call is over without an answer: one line, nothing to confirm or cancel. "User cancelled": it was cut off, and then
  // the user wrote a message.
  if (isCutOff(argsText) || (!result && status.type === "incomplete") || (isError && errorText(result)?.startsWith("User cancelled"))) return <p>This was stopped.</p>;
  if (isError) return <p>{errorText(result)}</p>;
  const { current, add } = args;
  return (
    <Confirm
      answer={result} // in a saved chat too: the card shows the answer, never live buttons
      data={{
        title: `Add ${add} seats`,
        summary: `Your plan goes from ${current} to ${current + add} seats today.`,
        changes: [{ field: "Seats", from: current, to: current + add }],
        confirmLabel: `Add ${add} seats`,
        done: { title: `${add} seats added` },
      }}
      onSubmit={async () => addResult(await saveAnswer(toolCallId, add, true))}
      onCancel={async () => addResult(await saveAnswer(toolCallId, add, false))}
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

// "backend": the route defines both tools, so it checks what the model sends. Only their cards are here.
const toolkit = defineToolkit({
  show_pipeline: { type: "backend", display: "standalone", render: PipelineCard },
  add_seats: { type: "backend", display: "standalone", render: SeatsCard },
});

const Message = () => <MessagePrimitive.Root><MessagePrimitive.Parts /></MessagePrimitive.Root>;

/** Tells the chat whether a card is open: the agent waits for an answer (the change may be on its way). */
function WatchCards({ onChange }: { onChange(open: boolean): void }) {
  const open = useAuiState(({ thread }) => {
    const last = thread.messages.at(-1);
    return last?.role === "assistant" && last.status.type === "requires-action"
      && last.content.some((part) => part.type === "tool-call" && part.result === undefined && !isCutOff(part.argsText));
  });
  useEffect(() => onChange(open), [open, onChange]);
  return null;
}

export function Chat({ saved }: { saved?: UIMessage[] }) {
  const [cardOpen, setCardOpen] = useState(false);
  const runtime = useChatRuntime({
    messages: saved,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls, // an answer starts the agent's next turn
    isDisabled: cardOpen, // a message now would cancel every open call, even one whose change is being made: no writing until each has its answer
  });
  return (
    <AssistantRuntimeProvider runtime={runtime} config={AuiConfig({ tools: Tools({ toolkit }) })}>
      <ThemeProvider theme={{ mode: "auto", primary: "#7c3aed" }}>
        <WatchCards onChange={setCardOpen} />
        <ThreadPrimitive.Root>{/* or your <Thread /> from the assistant-ui registry */}
          <ThreadPrimitive.Messages>{() => <Message />}</ThreadPrimitive.Messages>
          {cardOpen && <p role="status">Confirm or cancel above first.</p>}
          <ComposerPrimitive.Root><ComposerPrimitive.Input aria-label="Message" /></ComposerPrimitive.Root>
        </ThreadPrimitive.Root>
      </ThemeProvider>
    </AssistantRuntimeProvider>
  );
}
