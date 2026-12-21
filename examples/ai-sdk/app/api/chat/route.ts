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
