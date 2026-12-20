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
