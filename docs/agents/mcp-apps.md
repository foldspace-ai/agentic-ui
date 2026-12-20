# MCP Apps

KpiTiles and Confirm as views of your MCP server, for a chat that supports MCP Apps. All the code is in [examples/mcp-apps](../../examples/mcp-apps).

## What happens on a click

The user presses the button, the card calls a tool of your server that makes the change and keeps the answer (`callServerTool`), then posts the answer in the chat (`sendMessage`), which starts the agent's next turn.

- **Cancel** posts that the user cancelled.
- **A change that fails** keeps the card open with your message. The agent hears nothing until the user tries again or cancels.
- **A message instead of an answer** is a normal message: the agent's tool call was over when the card appeared, and its result says that nothing was added yet. The card stays open, and the user can still confirm it.
- **A chat opened again** shows the card with its answer, not with live buttons: the host loads the card anew, so your server keeps the answer and the card asks for it (`answer`). While the change is being made it shows "Saving…", then the result.
- **One card, one change**, also when it is open twice: the first answer counts, and the agent hears once what your server saved.
- **An input that doesn't fit** (the model wrote text for a number) never becomes a live card: the server refuses it, the view shows your words, and the model reads what was wrong.

Unlike the other stacks, the agent's tool call is over before the user answers: the answer is a new message, not the tool's result.

| From the host | Card |
|---|---|
| nothing yet | `state="loading"` |
| a tool result with `isError` | KpiTiles: `state={{ kind: "error", text }}`. Confirm: no card, one line. There is nothing to confirm or cancel. |
| a tool result | its `structuredContent` as `data`; for Confirm, the saved answer as `answer` |

## On the server

Four files in one folder, with `"type": "module"` in its `package.json`. Node 22.18 or newer runs the `.ts` file as it is.

```sh
npm install @foldspace_npm/agentic-ui @modelcontextprotocol/ext-apps @modelcontextprotocol/client @modelcontextprotocol/server @modelcontextprotocol/node esbuild zod
node build.mjs
API_URL=https://app.example.com/api node server.ts
```

`API_URL` is your app's API: confirming the card posts `{ id, add }` to `API_URL/seats`. The server prints its address (`http://127.0.0.1:3001/mcp`; `PORT` changes the port). It has no sign-in: add yours before you put it online.

Four tools: one shows KpiTiles and one shows Confirm. The other two are the card's own, hidden from the model: `answer_add_seats` saves the answer and makes the change, `saved_answer` reads it back.

`server.ts`:

<!-- code: examples/mcp-apps/server.ts -->
```ts
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from "@modelcontextprotocol/ext-apps/server";
import { toNodeHandler } from "@modelcontextprotocol/node";
import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import type { ConfirmData, KpiTilesData } from "@foldspace_npm/agentic-ui";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { z } from "zod";

const { API_URL, PORT = "3001" } = process.env;
if (!API_URL) {
  console.error("Set API_URL to your app's API: confirming a card posts to API_URL/seats.");
  process.exit(1);
}

function pipeline(quarter: string): KpiTilesData {
  if (quarter !== "Q4") throw new Error(`No numbers for ${quarter} yet.`); // your query here
  return {
    title: `Pipeline, ${quarter}`,
    metrics: [
      { label: "Open pipeline", value: 1284000, format: { style: "currency", digits: 0 }, delta: { value: 12.4, vs: "vs Q3" } },
      { label: "Win rate", value: 31.5, format: { style: "percent" } },
    ],
  };
}

/** What the user answered, per card. In memory here: keep it in your database, with the user it belongs to. */
const answers = new Map<string, { confirmed: boolean; saving: boolean; told: boolean }>();

function mcpServer() {
  const server = new McpServer({ name: "demo", version: "1.0.0" });

  // Each card is an HTML file (build.mjs makes it), which the host shows in a sandboxed iframe.
  for (const view of ["pipeline", "seats"]) {
    const uri = `ui://demo/${view}.html`;
    registerAppResource(server, view, uri, {}, async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: await readFile(new URL(`dist/${view}.html`, import.meta.url), "utf8") }],
    }));
  }

  // content is for the model, structuredContent is the card's data. A throw, or an input that doesn't fit, becomes a
  // result with isError: the model reads why, the card shows its own words.
  registerAppTool(server, "show_pipeline", {
    description: "Show the sales pipeline's main numbers for a quarter on a card.",
    inputSchema: z.object({ quarter: z.enum(["Q1", "Q2", "Q3", "Q4"]) }),
    _meta: { ui: { resourceUri: "ui://demo/pipeline.html" } },
  }, async ({ quarter }) => {
    const data = pipeline(quarter);
    return { content: [{ type: "text", text: JSON.stringify(data) }], structuredContent: { ...data } };
  });

  // Changes nothing: it shows the card. The tool call is over before the user answers, so tell the model to wait.
  registerAppTool(server, "add_seats", {
    description: "Ask the user to confirm adding seats to the plan, on a card.",
    inputSchema: z.object({ current: z.number().int(), add: z.number().int().positive() }),
    _meta: { ui: { resourceUri: "ui://demo/seats.html" } },
  }, async ({ current, add }) => {
    const data: ConfirmData = {
      title: `Add ${add} seats`,
      summary: `Your plan goes from ${current} to ${current + add} seats today.`,
      changes: [{ field: "Seats", from: current, to: current + add }],
      confirmLabel: `Add ${add} seats`,
      done: { title: `${add} seats added` },
    };
    return {
      content: [{ type: "text", text: "The user sees the card. No seats were added yet: wait for their answer." }],
      structuredContent: { ...data },
      _meta: { cardId: randomUUID() }, // for the card, not the model: its answer is saved under it
    };
  });

  // Keeps the user's answer, and makes the change when it is a yes. A card has one answer: the first.
  // visibility "app": only the card can call it, never the model.
  registerAppTool(server, "answer_add_seats", {
    description: "Save the user's answer to a card, and add the seats they confirmed.",
    inputSchema: z.object({ cardId: z.string(), add: z.number().int().positive(), confirmed: z.boolean() }),
    _meta: { ui: { visibility: ["app"] } },
  }, async ({ cardId, add, confirmed }) => {
    if (!answers.has(cardId)) {
      const answer = { confirmed, saving: confirmed, told: false };
      answers.set(cardId, answer); // before the change: an answer that comes meanwhile (the card is open twice) does nothing
      try {
        // The id lets your API refuse a change it already made.
        const res = confirmed && await fetch(`${API_URL}/seats`, { method: "POST", body: JSON.stringify({ id: cardId, add }) });
        if (res && !res.ok) throw new Error("The seats weren't added.");
        answer.saving = false;
      } catch (error) {
        answers.delete(cardId); // the user can answer again
        throw error;
      }
    }
    return { content: [{ type: "text", text: "Read it with saved_answer." }] };
  });

  // After an answer, and for a chat the user opens again (the host loads the card anew). isNew is true once: that card tells the agent.
  registerAppTool(server, "saved_answer", {
    description: "Read the user's answer to a card, if there is one.",
    inputSchema: z.object({ cardId: z.string() }),
    _meta: { ui: { visibility: ["app"] } },
  }, async ({ cardId }) => {
    const answer = answers.get(cardId), saved = answer && !answer.saving;
    const isNew = !!saved && !answer.told;
    if (saved) answer.told = true;
    return { content: [{ type: "text", text: "Read." }], structuredContent: { saving: !!answer?.saving, isNew, ...(saved && { answer: { confirmed: answer.confirmed } }) } };
  });

  return server;
}

// Streamable HTTP at /mcp, on this machine only.
const http = createServer(toNodeHandler(createMcpHandler(mcpServer)));
http.listen(Number(PORT), "127.0.0.1", () => console.log(`http://127.0.0.1:${(http.address() as AddressInfo).port}/mcp`));
```

Keep the answers in your database: the `Map` here is gone when the server restarts, and then a card from before asks again. Make your API refuse an `id` it already has too: a server that restarts while a change is being made can't know whether it went through.

## On the client

A card is an HTML file in a sandboxed iframe, where a stylesheet can't load: import from `@foldspace_npm/agentic-ui/inline`, which has the styles inside. The host's light or dark theme comes with `getHostContext()`.

KpiTiles, `pipeline.ts`:

<!-- code: examples/mcp-apps/pipeline.ts -->
```ts
import { applyTheme, KpiTiles, type KpiTilesData } from "@foldspace_npm/agentic-ui/inline"; // the styles are inside
import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "pipeline", version: "1.0.0" });
const card = KpiTiles.mount(document.body, { state: "loading" });

// Set the handlers before connect(): the host sends the result as soon as the view is ready.
app.ontoolresult = ({ isError, structuredContent }) => {
  if (isError) card.update({ state: { kind: "error", text: "These numbers didn't load." } });
  else card.update({ state: "ready", data: structuredContent as unknown as KpiTilesData });
};
const theme = () => applyTheme(document.body, { mode: app.getHostContext()?.theme ?? "auto" });
app.onhostcontextchanged = theme;
app.connect().then(theme);
```

Confirm, `seats.ts`:

<!-- code: examples/mcp-apps/seats.ts -->
```ts
import { applyTheme, Confirm, type ConfirmData } from "@foldspace_npm/agentic-ui/inline"; // the styles are inside
import { App } from "@modelcontextprotocol/ext-apps";

const app = new App({ name: "seats", version: "1.0.0" });
let add = 0, cardId = "", data: ConfirmData;

const card = Confirm.mount(document.body, {
  state: "loading",
  onSubmit: () => answer(true),
  onCancel: () => answer(false),
});

/** Your server keeps the answer, and makes the change when it is a yes. */
async function answer(confirmed: boolean) {
  await callTool("answer_add_seats", { add, confirmed }).catch(() => {}); // it failed, or the connection did: load() shows which
  // No answer saved. Throw: the card stays open, and the agent hears nothing.
  if (!await load()) throw new Error(confirmed ? "The seats weren't added. Try again." : "That didn't go through. Try again.");
}

/** Shows what your server has for this card: an answer, a change being made, or neither (the buttons). True with an answer. */
async function load() {
  try {
    for (;;) {
      const { saving, answer, isNew } = await callTool("saved_answer") as { saving: boolean; answer?: { confirmed: boolean }; isNew: boolean };
      if (!saving) {
        card.update({ state: "ready", data, answer });
        if (isNew) void tellAgent(answer!.confirmed ? `I confirmed. The ${add} seats were added.` : "I cancelled. No seats were added.");
        return !!answer;
      }
      card.update({ state: "loading", data: { ...data, subtitle: "Saving…" } });
      await new Promise((done) => setTimeout(done, 1000));
    }
  } catch (error) {
    card.update({ state: { kind: "error", text: "This card didn't load.", retry: load } });
    throw error;
  }
}

/** A tool that fails answers with isError, it doesn't throw. This does. */
async function callTool(name: string, input = {}) {
  const { isError, structuredContent } = await app.callServerTool({ name, arguments: { cardId, ...input } });
  if (isError) throw new Error(`${name} failed`);
  return structuredContent;
}

/** A chat message starts the agent's next turn. A host may refuse it: then leave the answer in the model's context. */
async function tellAgent(text: string) {
  const content = [{ type: "text" as const, text }];
  const sent = await app.sendMessage({ role: "user", content }).catch(() => ({ isError: true }));
  if (sent.isError) await app.updateModelContext({ content }).catch(console.error);
}

/** In place of a card that can't be answered: nothing to confirm or cancel. */
function showLine(text: string) {
  card.destroy();
  document.body.append(Object.assign(document.createElement("p"), { textContent: text, style: "font: 14px system-ui; color: var(--aui-text)" }));
}

// Set the handlers before connect(): the host sends the input and the result as soon as the view is ready.
app.ontoolinput = ({ arguments: input }) => { add = Number(input?.add); };
app.ontoolresult = ({ isError, structuredContent, _meta }) => {
  if (isError) return showLine("Something went wrong. Try again.");
  if (!_meta?.cardId) return showLine("This card didn't load."); // the host lost the id, and with it any answer
  cardId = String(_meta.cardId);
  data = structuredContent as unknown as ConfirmData;
  load().catch(console.warn); // the host loads the card again when the user reopens the chat: it may have an answer by now
};
const theme = () => applyTheme(document.body, { mode: app.getHostContext()?.theme ?? "auto" });
app.onhostcontextchanged = theme;
app.connect().then(theme);
```

The build, one HTML file per card in `dist/`. `build.mjs`:

<!-- code: examples/mcp-apps/build.mjs -->
```js
// node build.mjs: one self-contained HTML file per card. The host's sandbox loads nothing from other origins by default.
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";

mkdirSync("dist", { recursive: true });
for (const view of ["pipeline", "seats"]) {
  const { outputFiles: [js] } = await build({ entryPoints: [`${view}.ts`], bundle: true, minify: true, format: "esm", write: false });
  writeFileSync(`dist/${view}.html`, `<!doctype html><meta charset="utf-8"><body></body><script type="module">${js.text}</script>`);
}
```

## Tested with

`@modelcontextprotocol/client` 2.5.0, `@modelcontextprotocol/ext-apps` 2.0.4, `@modelcontextprotocol/node` 2.1.2, `@modelcontextprotocol/server` 2.5.0, `esbuild` 0.28.2, `zod` 4.6.7, on Node 22, in a test host made of the official client and `AppBridge`.
