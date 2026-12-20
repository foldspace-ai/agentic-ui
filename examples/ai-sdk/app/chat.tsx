"use client";
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import { Confirm, KpiTiles, ThemeProvider } from "@foldspace_npm/agentic-ui/react";
import { useChat } from "@ai-sdk/react";
import { lastAssistantMessageIsCompleteWithToolCalls } from "ai";
import type { ChatMessage } from "./api/chat/route";

type Part<T> = Extract<ChatMessage["parts"][number], { type: T }>;
type Answer = { confirmed: boolean };

function PipelineCard({ part }: { part: Part<"tool-show_pipeline"> }) {
  if (part.state === "output-error") return <KpiTiles state={{ kind: "error", text: part.errorText }} />;
  return <KpiTiles data={part.output} state={part.state === "output-available" ? "ready" : "loading"} />;
}

function SeatsCard({ part, respond }: { part: Part<"tool-add_seats">; respond(answer: Answer): void }) {
  if (part.state === "output-error") return <p>{part.errorText}</p>; // the call is over: nothing to confirm or cancel
  if (part.state === "input-streaming") return <Confirm state="loading" />;
  const { current, add } = part.input!;
  return (
    <Confirm
      answer={part.output} // in a saved chat too: the card shows the answer, never live buttons
      data={{
        title: `Add ${add} seats`,
        summary: `Your plan goes from ${current} to ${current + add} seats today.`,
        changes: [{ field: "Seats", from: current, to: current + add }],
        confirmLabel: `Add ${add} seats`,
        done: { title: `${add} seats added` },
      }}
      onSubmit={async () => respond(await saveAnswer(part.toolCallId, add, true))}
      onCancel={async () => respond(await saveAnswer(part.toolCallId, add, false))}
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

export function Chat({ saved }: { saved?: ChatMessage[] }) {
  const { messages, sendMessage, addToolOutput, status, error } = useChat<ChatMessage>({
    messages: saved,
    sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls, // an answer starts the agent's next turn
  });
  // The agent can't read a message while a call has no answer: no writing until each card has one (its change is made, or cancelled).
  const cardOpen = messages.some(({ parts }) => parts.some((part) => part.type === "tool-add_seats" && part.state === "input-available"));
  const busy = cardOpen || status === "submitted" || status === "streaming"; // what is in the box waits there
  return (
    <ThemeProvider theme={{ mode: "auto", primary: "#7c3aed" }}>
      {messages.flatMap((message) => message.parts.map((part, i) => {
        const key = `${message.id}-${i}`;
        if (part.type === "text") return <p key={key}>{part.text}</p>;
        if (part.type === "tool-show_pipeline") return <PipelineCard key={key} part={part} />;
        if (part.type === "tool-add_seats") return (
          <SeatsCard key={key} part={part} respond={(output) =>
            void addToolOutput({ tool: "add_seats", toolCallId: part.toolCallId, output })} />
        );
        return null;
      }))}
      {error && <p role="alert">{error.message}</p>}
      <form onSubmit={(e) => {
        e.preventDefault();
        const text = String(new FormData(e.currentTarget).get("text")).trim();
        if (!text || busy) return;
        void sendMessage({ text });
        e.currentTarget.reset();
      }}>
        {cardOpen && <p role="status">Confirm or cancel above first.</p>}
        <input name="text" aria-label="Message" disabled={cardOpen} />
        <button disabled={busy}>Send</button>
      </form>
    </ThemeProvider>
  );
}
