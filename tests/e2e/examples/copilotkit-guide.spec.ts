// docs/agents/copilotkit.md, "A canvas beside the chat": the setup guide and the agent keep each other up to date.
import { expect, test } from "@playwright/test";
import { bundle, listen, offline, openAiServer, page as html, problems, Script, type Handler } from "./harness.ts";

process.env.COPILOTKIT_TELEMETRY_DISABLED = "true";
process.env.DO_NOT_TRACK = "1";
process.env.OPENAI_API_KEY = "not-a-key";

const entry = `import { createRoot } from "react-dom/client"; import Page from "./app/guide/page";
createRoot(document.getElementById("app")!).render(<Page />);`;
let files: Awaited<ReturnType<typeof bundle>>;
let handler: Handler;
test.beforeAll(async () => {
  files = await bundle("copilotkit", entry);
  const route = (await import("../../../examples/copilotkit/app/api/copilotkit/[[...slug]]/route.ts")) as unknown as Record<string, Handler>;
  handler = (req) => route[req.method]!(req);
});

test("CopilotKit guide: the agent reads what the user did, moves the guide, and can't tick a step or open one that isn't there", async ({ page }) => {
  const script = new Script([
    { text: "One down." },
    { tool: "show_step", input: { id: "project", done: true } }, { text: "Here it is." },
    { tool: "show_step", input: { id: "billing" } }, { text: "There is no such step." },
  ]);
  const model = await listen({ "/v1/chat/completions": openAiServer(script) });
  process.env.OPENAI_BASE_URL = `${model.origin}/v1`;
  const app = await listen({ ...html(files), "/api/copilotkit": handler });
  await offline(page, app.origin);
  const issues = problems(page);
  await page.goto(app.origin);
  const say = async (text: string) => { await page.getByRole("textbox").fill(text); await page.keyboard.press("Enter"); };
  const guide = page.locator(".aui-onboarding");
  const open = guide.locator(".aui-onboarding__step[data-open]");

  // The user ticks a step: the agent knows with the next message.
  await expect(guide.locator(".aui-onboarding__step")).toHaveCount(3);
  await guide.getByRole("button", { name: "I've done this" }).click();
  await expect(guide).toContainText("1 of 3 done");
  await say("I did the first one");
  await expect(page.getByText("One down.")).toBeVisible();
  expect(script.prompts[0]).toMatch(/invite\W+(title\W+Invite your team\W+)?done\W+true/);
  expect(script.prompts[0]).toMatch(/project\W+(title\W+Create a project\W+)?done\W+false/);

  // The agent opens a step. done isn't its to set: the guide still counts one.
  await say("show me projects");
  await expect(page.getByText("Here it is.")).toBeVisible();
  await expect(open).toHaveAttribute("data-step", "project");
  await expect(guide).toContainText("1 of 3 done");

  // A step that doesn't exist: the agent hears it, the guide stays.
  await say("show me billing");
  await expect(page.getByText("There is no such step.")).toBeVisible();
  expect(JSON.stringify(script.calls.at(-1)!.at(-1))).toMatch(/no step/i);
  await expect(open).toHaveAttribute("data-step", "project");
  expect(issues).toEqual([]);
  app.close(); model.close();
});
