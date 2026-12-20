// docs/agents/copilotkit.md: CopilotChat and a CopilotRuntime with its built-in agent. The agent builds its own OpenAI
// client, so the scripted model is an OpenAI-compatible server on this machine (OPENAI_BASE_URL), and the key is a dummy.
import { expect, test } from "@playwright/test";
import { chatFlows } from "./flows.ts";
import { bundle, confirm, expectAnswered, expectOver, expectLoading, listen, openAiServer, page as html, Script, SeatsApi, type Handler } from "./harness.ts";

process.env.COPILOTKIT_TELEMETRY_DISABLED = "true";
process.env.DO_NOT_TRACK = "1";
process.env.OPENAI_API_KEY = "not-a-key";

// A thread per test, the same one after a reload: the example's runtime keeps threads in memory.
const entry = `import { createRoot } from "react-dom/client"; import { Chat } from "./app/chat";
createRoot(document.getElementById("app")!).render(<div style={{ height: "90vh" }}><Chat threadId={sessionStorage.thread ??= crypto.randomUUID()} /></div>);`;
let files: Awaited<ReturnType<typeof bundle>>;
let handler: Handler;
test.beforeAll(async () => {
  files = await bundle("copilotkit", entry);
  const route = (await import("../../../examples/copilotkit/app/api/copilotkit/[[...slug]]/route.ts")) as unknown as Record<string, Handler>;
  handler = (req) => route[req.method]!(req); // what Next does with a route file
});

const start = async (script: Script, seats: SeatsApi, route: Handler = (req) => handler(req)) => {
  const model = await listen({ "/v1/chat/completions": openAiServer(script) });
  process.env.OPENAI_BASE_URL = `${model.origin}/v1`;
  const app = await listen({ ...html(files), "/api/copilotkit": route, "/api/seats": seats.handler });
  return { origin: app.origin, close() { app.close(); model.close(); } };
};
const say = async (page: import("@playwright/test").Page, text: string) => {
  await page.getByRole("textbox").fill(text);
  await page.keyboard.press("Enter");
};

/** CopilotKit gives the model the result as JSON text: compares the parsed value. */
class JsonText {
  constructor(private value: unknown) {}
  asymmetricMatch(other: unknown) {
    try { expect(JSON.parse(String(other))).toEqual(this.value); return true; } catch { return false; }
  }
  toString() { return "JsonText"; }
}

chatFlows({ name: "CopilotKit", start, say, json: (value) => new JsonText(value), error: /No numbers for Q1/, errorOnCard: "These numbers didn't load.",
  oneCardAtATime: true,
  async reload(page) { await page.reload(); }, // the runtime replays the thread
  // CopilotKit's own developer tools on localhost ask for their news and fonts. Refused here like any other host.
  refused: /^https:\/\/(cdn\.copilotkit\.ai|fonts\.googleapis\.com)\// });

for (const confirmed of [true, false]) {
  test(`CopilotKit: a saved chat shows the card with its answer (${confirmed ? "confirmed" : "cancelled"}), not a live one; the box is on and the agent isn't called`, async ({ page }) => {
    const script = new Script([{ tool: "add_seats", input: { current: 20, add: 5 } }, { text: "Noted." }]), seats = new SeatsApi();
    const app = await start(script, seats);
    await page.goto(app.origin);
    await say(page, "go");
    await page.getByRole("button", { name: confirmed ? "Add 5 seats" : "Cancel" }).click();
    await expect(page.getByText("Noted.")).toBeVisible();
    await page.reload(); // the runtime replays the thread
    await expect(page.getByText("Noted.")).toBeVisible();
    await expect(confirm(page)).toHaveCount(1);
    await expectAnswered(confirm(page), confirmed);
    await expect(page.getByRole("textbox")).toBeEnabled();
    await expect(page.getByText("Confirm or cancel above first.")).toHaveCount(0);
    await page.waitForTimeout(300); // long enough for a wrong answer to reach the model
    expect(script.calls).toHaveLength(2);
    expect(seats.added).toEqual(confirmed ? [5] : []);
    app.close();
  });
}

test("CopilotKit: text left in the box when the card opens stays there, and the Send button is off until the answer", async ({ page }) => {
  const script = new Script([{ tool: "add_seats", input: { current: 20, add: 5 } }, { text: "You have 25 seats now." }, { text: "Each seat is $10." }]);
  script.hold();
  const app = await start(script, new SeatsApi());
  await page.goto(app.origin);
  await say(page, "go");
  await expectLoading(confirm(page));
  const box = page.getByRole("textbox"), send = page.getByTestId("copilot-send-button");
  await box.fill("what does a seat cost?");
  script.release();
  const add = page.getByRole("button", { name: "Add 5 seats" });
  await expect(add).toBeVisible();
  await expect(box).toHaveValue("what does a seat cost?");
  await expect(send).toBeDisabled();
  await add.click();
  await expect(page.getByText("You have 25 seats now.")).toBeVisible();
  expect(script.calls[1]).toEqual([{ tool: "add_seats", output: new JsonText({ confirmed: true }) }]);
  await send.click();
  await expect(page.getByText("Each seat is $10.")).toBeVisible();
  app.close();
});

test("CopilotKit: a saved call that ended with an error shows one line: no buttons, and not \"cancelled\"", async ({ page }) => {
  const script = new Script([{ tool: "add_seats", input: { current: 20, add: 5 } }, { text: "Noted." }]), seats = new SeatsApi();
  let ended = false;
  // The runtime replays the thread with the result CopilotKit gives a call it ended (the chat was closed while the card waited).
  const app = await start(script, seats, async (req) => {
    const res = await handler(req);
    if (!ended || !res.body) return res;
    const text = (await res.text()).replaceAll(JSON.stringify('{"confirmed":true}'), JSON.stringify("Error: Human-in-the-loop interaction aborted"));
    return new Response(text, { status: res.status, headers: res.headers });
  });
  await page.goto(app.origin);
  await say(page, "go");
  await page.getByRole("button", { name: "Add 5 seats" }).click();
  await expect(page.getByText("Noted.")).toBeVisible();
  ended = true;
  await page.reload();
  await expect(page.getByText("Noted.")).toBeVisible();
  await expectOver(page, "This card was closed before the chat had its answer.");
  await expect(page.locator("body")).not.toContainText(/Nothing changed|seats added|interaction aborted/);
  app.close();
});
