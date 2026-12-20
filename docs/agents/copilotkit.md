# CopilotKit

KpiTiles and Confirm in a CopilotKit chat (the v2 API, `@copilotkit/react-core/v2`) on Next.js, and OnboardingCanvas beside it. All the code is in [examples/copilotkit](../../examples/copilotkit).

## What happens on a click

The user presses the button, your app makes the change, `respond({ confirmed: true })` gives the tool its result, and the agent, which was waiting, goes on.

- **Cancel** responds `{ confirmed: false }`.
- **A change that fails** keeps the card open with your message. The agent hears nothing until the user tries again or cancels.
- **A reload while the change is being made** shows the buttons again: the chat has no answer yet. Both buttons post the tool call's id, and your API keeps the first answer under it. So a second click changes nothing, and the agent hears the first answer.
- **A message has to wait** until every card has its answer ([why](README.md)): the chat's `input` is off while `executingToolCallIds` has a call. CopilotKit opens two cards of one turn one after the other. A message sent while the agent was still writing is in CopilotKit's queue: it goes after the answer.
- **A saved chat** opens with each card's answer, not with live buttons: the tool's result goes to Confirm as `answer`.
- **An input that doesn't fit** (the model wrote text for a number) never becomes a live card. CopilotKit's agent refuses it and reads what was wrong, but the chat still renders the card, so the code checks it too and shows your words.

| Tool call | Card |
|---|---|
| no `result` yet (KpiTiles), `ToolCallStatus.InProgress` (Confirm) | `state="loading"` |
| `result` is text that starts with `Error` (the tool threw, or CopilotKit ended the call) | KpiTiles: `state={{ kind: "error", text }}`. Confirm: no card, one line. The call is over, so there is nothing to confirm or cancel. |
| `result` is JSON | KpiTiles: the parsed result as `data`. Confirm: the parsed result as `answer`, the line it shows after the click and in a saved chat. |

## On the server

In a Next.js project (App Router), with every path from the project's root:

```sh
npm install @foldspace_npm/agentic-ui next react react-dom @copilotkit/react-core @copilotkit/runtime zod
```

Set `OPENAI_API_KEY`. Only `show_pipeline` is here, with CopilotKit's built-in agent.

`app/api/copilotkit/[[...slug]]/route.ts`:

<!-- code: examples/copilotkit/app/api/copilotkit/[[...slug]]/route.ts -->
```ts
import { BuiltInAgent, CopilotRuntime, createCopilotRuntimeHandler, defineTool } from "@copilotkit/runtime/v2";
import type { KpiTilesData } from "@foldspace_npm/agentic-ui";
import { z } from "zod";

// Runs here. What it returns is the card's data, and what the model reads. A throw reaches both as "Error: …": keep secrets out of it.
const showPipeline = defineTool({
  name: "show_pipeline",
  description: "Show the sales pipeline's main numbers for a quarter on a card.",
  parameters: z.object({ quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]) }),
  execute: async ({ quarter }): Promise<KpiTilesData> => {
    if (quarter !== "Q4") throw new Error(`No numbers for ${quarter} yet.`); // your query here
    return {
      title: `Pipeline, ${quarter}`,
      metrics: [
        { label: "Open pipeline", value: 1284000, format: { style: "currency", digits: 0 }, delta: { value: 12.4, vs: "vs Q3" } },
        { label: "Win rate", value: 31.5, format: { style: "percent" } },
      ],
    };
  },
});

// add_seats isn't here: the browser defines it (useHumanInTheLoop) and sends it with each request.
const agent = new BuiltInAgent({ model: "openai/gpt-6-luna", /* set OPENAI_API_KEY */ tools: [showPipeline], maxSteps: 5 });

const handler = createCopilotRuntimeHandler({
  runtime: new CopilotRuntime({ agents: { default: agent } }),
  basePath: "/api/copilotkit",
});
export { handler as GET, handler as POST, handler as PATCH, handler as DELETE };
```

Where the change is made, when the user confirms:

`app/api/seats/route.ts`:

<!-- code: examples/copilotkit/app/api/seats/route.ts -->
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

`useRenderTool` draws a tool the server runs. `useHumanInTheLoop` defines a tool the user answers. `ThemeProvider` themes every card in the chat; give it the `mode` your chat uses.

`app/chat.tsx`:

<!-- code: examples/copilotkit/app/chat.tsx -->
```tsx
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
```

`app/page.tsx`:

<!-- code: examples/copilotkit/app/page.tsx -->
```tsx
import { Chat } from "./chat";

export default function Page() {
  return <Chat />;
}
```

`app/layout.tsx`:

<!-- code: examples/copilotkit/app/layout.tsx -->
```tsx
import type { ReactNode } from "react";

export default function Layout({ children }: { children: ReactNode }) {
  return <html lang="en"><body>{children}</body></html>;
}
```

## A canvas beside the chat

A setup guide the user and the agent both work on, at `/guide`. It is on this page because CopilotKit has a hook for each direction: `useAgentContext` sends the guide with every message, and `useFrontendTool` lets the agent change it.

- **The user presses "I've done this"**: your app keeps the new data, and the agent reads it with the next message.
- **The agent opens a step**: the guide moves to it. A step that doesn't exist changes nothing, and the agent hears that.
- **`done` is the user's**: the agent's tool has no way to set it.

`app/guide/page.tsx`:

<!-- code: examples/copilotkit/app/guide/page.tsx -->
```tsx
"use client";
import "@copilotkit/react-core/v2/styles.css";
import "@foldspace_npm/agentic-ui/agentic-ui.css"; // once, in your app's entry
import type { OnboardingCanvasData } from "@foldspace_npm/agentic-ui";
import { OnboardingCanvas } from "@foldspace_npm/agentic-ui/react";
import { CopilotChat, CopilotKitProvider, useAgentContext, useFrontendTool } from "@copilotkit/react-core/v2";
import { useState } from "react";
import { z } from "zod";

const setup: OnboardingCanvasData = {
  title: "Set up your workspace",
  steps: [
    { id: "invite", title: "Invite your team", detail: "Add teammates by email.", done: false },
    { id: "project", title: "Create a project", detail: "Pick a template or start blank.", done: false },
    { id: "notify", title: "Choose your notifications", detail: "Decide what you hear about.", done: false },
  ],
  current: null,
};

function Guide() {
  const [guide, setGuide] = useState(setup);

  // To the agent: where the user is, with every message.
  useAgentContext({
    description: "The setup guide beside the chat. done: the user did the step.",
    value: { current: guide.current, steps: guide.steps.map(({ id, title, done }) => ({ id, title, done })) },
  });

  // From the agent: it opens a step. It can't set done: that is the user's (OnboardingCanvas.def.owners).
  useFrontendTool({
    name: "show_step",
    description: "Open a step of the setup guide, when the user asks for it.",
    parameters: z.object({ id: z.string() }),
    handler: async ({ id }) => {
      if (!setup.steps.some((step) => step.id === id)) return `There is no step "${id}".`;
      setGuide((now) => ({ ...now, current: id }));
      return `The guide shows "${id}".`;
    },
  });

  // From the user: "I've done this" changes the data. Keep it, and the context above follows.
  return <OnboardingCanvas data={guide} onDataChange={({ data }) => setGuide(data)} />;
}

export default function Page() {
  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit">
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", height: "100vh" }}>
        <CopilotChat />
        <Guide />
      </div>
    </CopilotKitProvider>
  );
}
```

## Tested with

`@copilotkit/react-core` 1.92.1, `@copilotkit/runtime` 1.92.1, `next` 16.5.1, `react` 19.3.1, `react-dom` 19.3.1, `zod` 4.6.7. Not `renderAndWaitForResponse`, from the v1 API.
