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
