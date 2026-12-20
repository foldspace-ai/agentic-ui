# assistant-ui

KpiTiles and Confirm as assistant-ui tool UIs, on its AI SDK runtime and Next.js. All the code is in [examples/assistant-ui](../../examples/assistant-ui).

## What happens on a click

The user presses the button, your app makes the change, `addResult({ confirmed: true })` gives the tool its result, and the runtime sends it to the agent, which goes on.

- **Cancel** gives `{ confirmed: false }`.
- **A change that fails** keeps the card open with your message. The agent hears nothing until the user tries again or cancels.
- **A reload while the change is being made** shows the buttons again: the chat has no answer yet. Both buttons post the tool call's id, and your API keeps the first answer under it. So a second click changes nothing, and the agent hears the first answer.
- **A message has to wait** until every card has its answer ([why](README.md)): `isDisabled` turns off the box, and every other way to send, while the agent waits for an answer. Without it, assistant-ui ends all open calls as cancelled when a message goes out.
- **A saved chat** opens with each card's answer, not with live buttons: the tool's result goes to Confirm as `answer`.
- **An input that doesn't fit** (the model wrote text for a number) never becomes a live card: the route checks it, the chat shows your words, and the model reads what was wrong.

| Tool call | Card |
|---|---|
| `status.type` is `running` | `state="loading"` |
| `isError` (the result is `{ error }`), or `status.type` is `incomplete` | KpiTiles: `state={{ kind: "error", text }}`. Confirm: no card, one line. The call is over, so there is nothing to confirm or cancel. |
| `result` is there | KpiTiles: the result as `data`. Confirm: the result as `answer`, the line it shows after the click and in a saved chat. |

## On the server

In a Next.js project (App Router), with every path from the project's root:

```sh
npm install @foldspace_npm/agentic-ui next react react-dom @assistant-ui/react @assistant-ui/ai-sdk ai zod
```

Set `AI_GATEWAY_API_KEY`: a model given as a string goes through the AI Gateway.

Both tools are defined here, so the route checks every input the model writes. `show_pipeline` has an `execute`: the server runs it. `add_seats` has none: the user answers it.

`app/api/chat/route.ts`:

<!-- code: examples/assistant-ui/app/api/chat/route.ts -->
```ts
import { convertToModelMessages, createUIMessageStreamResponse, isStepCount, streamText, tool, toUIMessageStream } from "ai";
import type { UIMessage } from "ai";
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

/** What the browser shows for an error. The model reads the real one; so does your log. */
function forUser(error: unknown) {
  if (error instanceof UserError) return error.message;
  console.error(error);
  return "Something went wrong. Try again.";
}

export async function POST(req: Request) {
  const { messages }: { messages: UIMessage[] } = await req.json();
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

<!-- code: examples/assistant-ui/app/api/seats/route.ts -->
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

`ThemeProvider` themes every card in the chat; give it the `mode` your chat uses.

`app/chat.tsx`:

<!-- code: examples/assistant-ui/app/chat.tsx -->
```tsx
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
```

`app/page.tsx`:

<!-- code: examples/assistant-ui/app/page.tsx -->
```tsx
import { Chat } from "./chat";

export default function Page() {
  return <Chat />;
}
```

`app/layout.tsx`:

<!-- code: examples/assistant-ui/app/layout.tsx -->
```tsx
import type { ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
```

## Tested with

`@assistant-ui/ai-sdk` 0.0.21, `@assistant-ui/react` 0.15.40, `ai` 7.1.5, `next` 16.5.1, `react` 19.3.1, `react-dom` 19.3.1, `zod` 4.6.7.
