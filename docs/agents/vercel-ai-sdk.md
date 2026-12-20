# Vercel AI SDK

KpiTiles and Confirm in a `useChat` app on Next.js. All the code is in [examples/ai-sdk](../../examples/ai-sdk).

## What happens on a click

The user presses the button, your app makes the change, `addToolOutput` gives the tool its result (`{ confirmed: true }`), and `useChat` sends it to the agent, which goes on.

- **Cancel** gives `{ confirmed: false }`.
- **A change that fails** keeps the card open with your message. The agent hears nothing until the user tries again or cancels.
- **A reload while the change is being made** shows the buttons again: the chat has no answer yet. Both buttons post the tool call's id, and your API keeps the first answer under it. So a second click changes nothing, and the agent hears the first answer.
- **A message has to wait** until every card has its answer ([why](README.md)): the box is off while a call is `input-available`. The AI SDK refuses a message sent before that (`AI_MissingToolResultsError`).
- **A saved chat** opens with each card's answer, not with live buttons: the tool's result goes to Confirm as `answer`.
- **An input that doesn't fit** (the model wrote text for a number) never becomes a live card: the route checks it, the chat shows your words, and the model reads what was wrong.

| Tool part | Card |
|---|---|
| `input-streaming` (and `input-available` while a server tool runs) | `state="loading"` |
| `output-error` | KpiTiles: `state={{ kind: "error", text }}`. Confirm: no card, one line. The call is over, so there is nothing to confirm or cancel. |
| `output-available` | KpiTiles: the tool's output as `data`. Confirm: the output as `answer`, the line it shows after the click and in a saved chat. |

## On the server

In a Next.js project (App Router), with every path from the project's root:

```sh
npm install @foldspace_npm/agentic-ui next react react-dom ai @ai-sdk/react zod
```

Set `AI_GATEWAY_API_KEY`: a model given as a string goes through the AI Gateway.

`show_pipeline` has an `execute`: the server runs it. `add_seats` has none: the user answers it.

`app/api/chat/route.ts`:

<!-- code: examples/ai-sdk/app/api/chat/route.ts -->
```ts
import { convertToModelMessages, createUIMessageStreamResponse, isStepCount, streamText, tool, toUIMessageStream } from "ai";
import type { InferUITools, UIDataTypes, UIMessage } from "ai";
import type { KpiTilesData } from "@foldspace_npm/agentic-ui";
import { z } from "zod";

/** An error in words you wrote for the user. */
class UserError extends Error {}

const tools = {
  // Runs here. What it returns is the card's data, and what the model reads.
  show_pipeline: tool({
    description: "Show the sales pipeline's main numbers for a quarter on a card.",
    inputSchema: z.object({ quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]) }),
    execute: async ({ quarter }): Promise<KpiTilesData> => {
      if (quarter !== "Q4") throw new UserError(`No numbers for ${quarter} yet.`); // your query here
      return {
        title: `Pipeline, ${quarter}`,
        metrics: [
          { label: "Open pipeline", value: 1284000, format: { style: "currency", digits: 0 }, delta: { value: 12.4, vs: "vs Q3" } },
          { label: "Win rate", value: 31.5, format: { style: "percent" } },
        ],
      };
    },
  }),
  // No execute: the user answers it on the card, in the browser. An input that doesn't fit never becomes a live card.
  add_seats: tool({
    description: "Add seats to the plan. The user confirms on a card, which also makes the change. Returns whether they did.",
    inputSchema: z.object({ current: z.number().int(), add: z.number().int().positive() }),
    outputSchema: z.object({ confirmed: z.boolean() }),
  }),
};

export type ChatMessage = UIMessage<unknown, UIDataTypes, InferUITools<typeof tools>>;

/** What the browser shows for an error. The model reads the real one; so does your log. */
function forUser(error: unknown) {
  if (error instanceof UserError) return error.message;
  console.error(error);
  return "Something went wrong. Try again.";
}

export async function POST(req: Request) {
  const { messages }: { messages: ChatMessage[] } = await req.json();
  const result = streamText({
    model: "openai/gpt-6-luna", // through the AI Gateway: set AI_GATEWAY_API_KEY
    messages: await convertToModelMessages(messages, { tools }),
    tools,
    stopWhen: isStepCount(5),
  });
  return createUIMessageStreamResponse({ stream: toUIMessageStream({ stream: result.stream, onError: forUser }) });
}
```

Where the change is made, when the user confirms:

`app/api/seats/route.ts`:

<!-- code: examples/ai-sdk/app/api/seats/route.ts -->
```ts
/** The first answer to each card, under its tool call's id. In memory here: keep it in your database, with the user it belongs to. */
const answers = new Map<string, Promise<{ confirmed: boolean }>>();

export async function POST(req: Request) {
  const { id, add, confirmed } = await req.json();
  if (typeof id !== "string" || typeof confirmed !== "boolean") return new Response("id and confirmed are missing", { status: 400 });
  if (!Number.isInteger(add) || add < 1) return new Response("add must be a whole number above 0", { status: 400 });
  // A second answer (the chat was opened again meanwhile) changes nothing: it waits for the first one and gets it back.
  if (!answers.has(id)) answers.set(id, save(add, confirmed));
  try {
    return Response.json(await answers.get(id));
  } catch {
    answers.delete(id); // not saved: the user can answer again
    return new Response("not saved", { status: 500 });
  }
}

async function save(add: number, confirmed: boolean) {
  if (confirmed) {
    // Your change here: check who is asking, then add the seats.
  }
  return { confirmed };
}
```

## On the client

`ThemeProvider` themes every card in the chat.

`app/chat.tsx`:

<!-- code: examples/ai-sdk/app/chat.tsx -->
```tsx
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
```

`app/page.tsx`:

<!-- code: examples/ai-sdk/app/page.tsx -->
```tsx
import { Chat } from "./chat";

export default function Page() {
  return <Chat />;
}
```

`app/layout.tsx`:

<!-- code: examples/ai-sdk/app/layout.tsx -->
```tsx
import type { ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
```

## Tested with

`@ai-sdk/react` 4.0.201, `ai` 7.1.5, `next` 16.5.1, `react` 19.3.1, `react-dom` 19.3.1, `zod` 4.6.7. Not `addToolResult`, the older name of `addToolOutput`.
