// docs/agents/vercel-ai-sdk.md: useChat and a streamText route, with the AI SDK's default provider swapped for a script.
import { expect, test } from "@playwright/test";
import { POST } from "../../../examples/ai-sdk/app/api/chat/route.ts";
import { chatFlows } from "./flows.ts";
import { aiSdkModel, bundle, confirm, expectAnswered, listen, page as html, problems, reloadSaved, Script, SeatsApi } from "./harness.ts";

const entry = `import { createRoot } from "react-dom/client"; import { Chat } from "./app/chat";
createRoot(document.getElementById("app")!).render(<Chat saved={(window as any).saved} />);`;
let files: Awaited<ReturnType<typeof bundle>>;
test.beforeAll(async () => { files = await bundle("ai-sdk", entry); });

const start = (script: Script, seats: SeatsApi) => {
  // A model given as a string ("openai/…") comes from this provider; without it, from the AI Gateway.
  (globalThis as any).AI_SDK_DEFAULT_PROVIDER = { languageModel: () => aiSdkModel(script) };
  return listen({ ...html(files), "/api/chat": POST, "/api/seats": seats.handler });
};

chatFlows({
  name: "AI SDK",
  start,
  async say(page, text) { await page.getByRole("textbox").fill(text); await page.keyboard.press("Enter"); },
  reload: reloadSaved,
  json: (value) => ({ type: "json", value }),
  error: /"type":"error-text","value":"Error: No numbers for Q1/, errorOnCard: "No numbers for Q1 yet.",
});

test("AI SDK: an error you didn't write for the user never reaches the page", async ({ page }) => {
  const app = await start({ next() { throw new Error("connection to db-7 refused"); } } as unknown as Script, new SeatsApi());
  await page.goto(app.origin);
  await page.getByRole("textbox").fill("go");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toHaveText("Something went wrong. Try again.");
  await expect(page.locator("body")).not.toContainText("db-7");
  app.close();
});

test("AI SDK: a saved chat shows each card with its answer, not a live one; the box is on and the agent isn't called", async ({ page }) => {
  const script = new Script([{ text: "Each seat is $10." }]), seats = new SeatsApi();
  const app = await start(script, seats), issues = problems(page);
  await page.addInitScript(() => {
    const part = (toolCallId: string, confirmed: boolean) => ({ type: "tool-add_seats", toolCallId, state: "output-available", input: { current: 20, add: 5 }, output: { confirmed } });
    (window as any).saved = [{ id: "m1", role: "assistant", parts: [part("c1", true)] }, { id: "m2", role: "assistant", parts: [part("c2", false)] },
      { id: "m3", role: "assistant", parts: [{ type: "tool-add_seats", toolCallId: "c3", state: "output-error", input: { current: 20, add: 5 }, errorText: "Something went wrong. Try again." }] }];
  });
  await page.goto(app.origin);
  await expect(confirm(page)).toHaveCount(2);
  await expectAnswered(confirm(page).nth(0), true);
  await expectAnswered(confirm(page).nth(1), false);
  await expect(page.getByText("Something went wrong. Try again.", { exact: true })).toBeVisible(); // the third ended in an error: a line, no card
  await expect(page.getByRole("button", { name: /cancel|add/i })).toHaveCount(0);
  await expect(page.getByText("Confirm or cancel above first.")).toHaveCount(0);
  await page.waitForTimeout(300); // long enough for a wrong answer to reach the model
  expect([script.calls, seats.added]).toEqual([[], []]);
  await page.getByRole("textbox").fill("what does a seat cost?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Each seat is $10.")).toBeVisible();
  expect(issues).toEqual([]);
  app.close();
});
