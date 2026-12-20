// docs/agents/mcp-apps.md: the example's MCP server, started the way the page says (API_URL=… node server.ts), its built views in a sandboxed iframe, and a host made of
// the official client and AppBridge (mcp-host.js). There is no model: the test is the model's side (it calls the tool
// and reads what the host would give it).
import { execFileSync, spawn, spawnSync, type ChildProcess } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type FrameLocator, type Page } from "@playwright/test";
import { validate } from "../../../src/index.ts";
import { bundle, expectAnswered, expectOver, listen, offline, page as html, problems, SeatsApi } from "./harness.ts";

test.describe.configure({ mode: "default" }); // one worker: the build writes examples/mcp-apps/dist
let files: Awaited<ReturnType<typeof bundle>>;
test.beforeAll(async () => {
  execFileSync(process.execPath, ["build.mjs"], { cwd: "examples/mcp-apps" }); // the build the page documents
  files = await bundle("mcp-apps", readFileSync("tests/e2e/examples/mcp-host.js", "utf8"));
});

const servers: ChildProcess[] = [];
test.afterEach(() => { for (const server of servers.splice(0)) server.kill(); });

/** node server.ts in examples/mcp-apps, on a free port, until it prints its address. */
async function serve(env: Record<string, string>): Promise<string> {
  const child = spawn(process.execPath, ["server.ts"], { cwd: "examples/mcp-apps", env: { ...process.env, PORT: "0", ...env }, stdio: ["ignore", "pipe", "pipe"] });
  servers.push(child);
  let out = "";
  return new Promise((done, fail) => {
    const read = (data: Buffer) => { out += data; const m = /http:\/\/127\.0\.0\.1:\d+\/mcp/.exec(out); if (m) done(m[0]); };
    child.stdout!.on("data", read); child.stderr!.on("data", read);
    child.on("exit", (code) => fail(new Error(`server.ts stopped (${code}): ${out}`)));
  });
}

async function open(page: Page, seats = new SeatsApi()) {
  const broken: { saved_answer?: "isError" | "throws" } = {}; // how reading the saved answer fails, while it is set
  const app = await listen({ ...html(files), "/api/seats": seats.handler, "/mcp": async (req) => {
    const body = await req.text(), message = body ? JSON.parse(body) : {};
    if (broken.saved_answer && message.params?.name === "saved_answer") {
      const text = "connection to db-7 refused";
      return Response.json({ jsonrpc: "2.0", id: message.id, ...(broken.saved_answer === "isError" ? { result: { isError: true, content: [{ type: "text", text }], structuredContent: { saving: false, isNew: false } } } : { error: { code: -32603, message: text } }) });
    }
    const res = await fetch(await url, { method: req.method, headers: req.headers, body: body || undefined, signal: req.signal });
    return new Response(res.body, { status: res.status, headers: res.headers });
  } });
  const url = serve({ API_URL: `${app.origin}/api` });
  await url;
  const outside = await offline(page, app.origin), issues = problems(page);
  await page.goto(app.origin);
  return {
    seats, broken, view: page.frameLocator("iframe"),
    call: (name: string, args: object, options = {}) => page.evaluate(([n, a, o]) => { (window as any).result = (window as any).callTool(n, a, o); }, [name, args, options] as const),
    result: () => page.evaluate(() => (window as any).result),
    forModel: () => page.evaluate(() => (window as any).forModel as unknown[]),
    done() { app.close(); expect(outside).toEqual([]); expect(issues).toEqual([]); },
  };
}
const said = (text: RegExp) => [{ message: { role: "user", content: [{ type: "text", text: expect.stringMatching(text) }] } }];

test("MCP Apps: KpiTiles loads, then shows the tool's structuredContent, in the host's theme", async ({ page }) => {
  const t = await open(page);
  await t.call("show_pipeline", { quarter: "Q4" }, { hold: true, theme: "dark" });
  await expect(t.view.locator(".aui-kpi .aui-state--loading")).toBeVisible();
  await page.waitForFunction(() => (window as any).release);
  await page.evaluate(() => (window as any).release());
  await expect(t.view.locator(".aui-kpi__tile")).toHaveCount(2);
  await expect(t.view.locator(".aui-kpi")).toContainText("$1,284,000");
  await expect(t.view.locator("body")).toHaveAttribute("data-aui-mode", "dark");
  expect((await t.result()).structuredContent).toMatchObject({ title: "Pipeline, Q4" });
  expect(validate("KpiTiles", (await t.result()).structuredContent)).toEqual([]);
  t.done();
});

test("MCP Apps: KpiTiles shows its error state when the tool fails", async ({ page }) => {
  const t = await open(page);
  await t.call("show_pipeline", { quarter: "Q1" });
  await expect(t.view.locator(".aui-kpi .aui-state--error")).toContainText("These numbers didn't load.");
  // The reason is for the model. A raw error never shows on the card.
  await expect(t.view.locator("body")).not.toContainText("No numbers for Q1");
  await expect.poll(t.result).toMatchObject({ isError: true, content: [{ type: "text", text: expect.stringContaining("No numbers for Q1") }] });
  t.done();
});

test("MCP Apps: confirming makes the change through the app-only tool, then tells the chat", async ({ page }) => {
  const t = await open(page);
  await t.call("add_seats", { current: 20, add: 5 });
  await expect(t.view.locator("li.aui-confirm__row")).toContainText("25");
  expect(await t.forModel()).toEqual([]);
  expect(validate("Confirm", (await t.result()).structuredContent)).toEqual([]);
  await t.view.getByRole("button", { name: "Add 5 seats" }).click();
  await expect(t.view.locator(".aui-confirm__doneTitle")).toHaveText("5 seats added");
  await expect.poll(t.forModel).toEqual(said(/confirmed.*5 seats/i));
  expect(t.seats.added).toEqual([5]);
  // The model can't make the change or answer for the user: the tools that do it are for the view only.
  const tools = await page.evaluate(() => (window as any).tools());
  for (const name of ["answer_add_seats", "saved_answer"]) expect(tools.find((x: any) => x.name === name)._meta.ui.visibility, name).toEqual(["app"]);
  t.done();
});

test("MCP Apps: cancelling changes nothing and tells the chat", async ({ page }) => {
  const t = await open(page);
  await t.call("add_seats", { current: 20, add: 5 });
  await t.view.getByRole("button", { name: "Cancel" }).click();
  await expect(t.view.locator(".aui-confirm__cancelled")).toBeVisible();
  await expect.poll(t.forModel).toEqual(said(/cancelled/i));
  expect(t.seats.added).toEqual([]);
  t.done();
});

test("MCP Apps: a change that fails keeps the card open and tells the model nothing; trying again works", async ({ page }) => {
  const seats = new SeatsApi();
  seats.fail = true;
  const t = await open(page, seats);
  await t.call("add_seats", { current: 20, add: 5 });
  const add = t.view.getByRole("button", { name: "Add 5 seats" });
  await add.click();
  await expect(t.view.locator(".aui-confirm__error")).toContainText("The seats weren't added.");
  await expect(add).toBeEnabled();
  await page.waitForTimeout(300);
  expect(await t.forModel()).toEqual([]);
  seats.fail = false;
  await add.click();
  await expect.poll(t.forModel).toEqual(said(/confirmed.*5 seats/i));
  expect(seats.added).toEqual([5]);
  t.done();
});

test("MCP Apps: a host that refuses messages gets the answer as model context", async ({ page }) => {
  const t = await open(page);
  await page.evaluate(() => { (window as any).refuseMessages = true; });
  await t.call("add_seats", { current: 20, add: 5 });
  await t.view.getByRole("button", { name: "Add 5 seats" }).click();
  await expect.poll(t.forModel).toEqual([{ context: { content: [{ type: "text", text: expect.stringMatching(/confirmed.*5 seats/i) }] } }]);
  t.done();
});

for (const [what, input] of [["text for a number", { current: "twenty" }], ["a negative number", { current: 20, add: -5 }]] as const) {
  test(`MCP Apps: wrong model input (${what}) shows one line in plain words, nothing to press, and the model hears it`, async ({ page }) => {
    const t = await open(page);
    await t.call("add_seats", input, { theme: "dark" });
    await expectOver(t.view, "Something went wrong. Try again.");
    const [r] = (await t.view.locator("p").evaluate((p) => getComputedStyle(p).color)).match(/[\d.]+/g)!.map(Number);
    expect(r, "light text in the host's dark theme").toBeGreaterThan(200);
    await expect(t.view.locator("body")).not.toContainText(/undefined|NaN|invalid|expected|\{/i);
    await expect.poll(t.result).toMatchObject({ isError: true });
    expect(t.seats.added).toEqual([]);
    t.done();
  });
}

test("MCP Apps: while the card is open the agent has its result, so a message gets its reply; the card still works", async ({ page }) => {
  const t = await open(page);
  await t.call("add_seats", { current: 20, add: 5 });
  await expect(t.view.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
  // The call is over, and says that nothing happened yet: a host can send the user's next message at once.
  const result = await t.result();
  expect(result.isError ?? false).toBe(false);
  expect(result.content[0].text).toMatch(/no seats were added yet/i);
  await t.view.getByRole("button", { name: "Add 5 seats" }).click();
  await expect.poll(t.forModel).toEqual(said(/confirmed.*5 seats/i));
  t.done();
});

const reopen = (page: Page, options = {}) => page.evaluate((o) => (window as any).reopen(o), options);

for (const confirmed of [true, false]) {
  test(`MCP Apps: a chat opened again shows the card with its answer (${confirmed ? "confirmed" : "cancelled"}), not a live one, and tells the model nothing new`, async ({ page }) => {
    const t = await open(page);
    await t.call("add_seats", { current: 20, add: 5 });
    await t.view.getByRole("button", { name: confirmed ? "Add 5 seats" : "Cancel" }).click();
    const heard = said(confirmed ? /confirmed.*5 seats/i : /cancelled/i);
    await expect.poll(t.forModel).toEqual(heard);
    await reopen(page);
    await expectAnswered(t.view.locator(".aui-confirm"), confirmed);
    await page.waitForTimeout(300);
    expect(await t.forModel()).toEqual(heard);
    expect(t.seats.added).toEqual(confirmed ? [5] : []);
    t.done();
  });
}

test("MCP Apps: a chat opened again before the answer, or after a change that failed: the card is live and works", async ({ page }) => {
  const t = await open(page);
  await t.call("add_seats", { current: 20, add: 5 });
  const add = t.view.getByRole("button", { name: "Add 5 seats" });
  t.seats.fail = true;
  await add.click();
  await expect(t.view.locator(".aui-confirm__error")).toContainText("The seats weren't added.");
  await reopen(page);
  await expect(add).toBeEnabled();
  t.seats.fail = false;
  await add.click();
  await expect.poll(t.forModel).toEqual(said(/confirmed.*5 seats/i));
  expect(t.seats.added).toEqual([5]);
  t.done();
});

for (const before of ["nothing", "the seats were added"]) {
  test(`MCP Apps: a result that lost its card id, after ${before}: one line, no buttons, and the agent hears nothing new`, async ({ page }) => {
    const t = await open(page);
    await t.call("add_seats", { current: 20, add: 5 });
    const add = t.view.getByRole("button", { name: "Add 5 seats" });
    await expect(add).toBeVisible();
    const heard = before === "nothing" ? [] : said(/confirmed.*5 seats/i);
    if (heard.length) await add.click();
    await expect.poll(t.forModel).toEqual(heard);
    await reopen(page, { dropMeta: true });
    await expectOver(t.view, "This card didn't load."); // it can't know what happened before
    expect(await t.forModel()).toEqual(heard);
    t.done();
  });
}

test("MCP Apps: the same card open twice: the change is made once, and the second one shows the answer it already has", async ({ page }) => {
  const t = await open(page);
  await t.call("add_seats", { current: 20, add: 5 });
  await expect(t.view.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
  await reopen(page, { keepOpen: true });
  const [first, second] = [0, 1].map((i) => page.frameLocator("iframe >> nth=" + i));
  await expect(second!.getByRole("button", { name: "Cancel" })).toBeVisible();
  await first!.getByRole("button", { name: "Add 5 seats" }).click();
  await expectAnswered(first!.locator(".aui-confirm"), true);
  await second!.getByRole("button", { name: "Cancel" }).click();
  await expectAnswered(second!.locator(".aui-confirm"), true); // not "cancelled": the seats were added
  await page.waitForTimeout(300);
  expect(JSON.stringify(await t.forModel())).not.toMatch(/cancelled/i);
  expect(t.seats.added).toEqual([5]);
  t.done();
});

// An answer on its way. One card is one change, and the agent hears once what really happened.
const frames = (page: Page) => [0, 1].map((i) => page.frameLocator("iframe >> nth=" + i)) as [FrameLocator, FrameLocator];
const expectSaving = async (card: FrameLocator) => {
  await expect(card.locator(".aui-state--loading")).toContainText("Saving…");
  await expect(card.locator("button")).toHaveCount(0);
};
const added = /confirmed.*5 seats/i;

test("MCP Apps: a chat opened again while the change is being made: the card shows that, then the result, and the agent hears it once", async ({ page }) => {
  const t = await open(page);
  t.seats.hold();
  await t.call("add_seats", { current: 20, add: 5 });
  await t.view.getByRole("button", { name: "Add 5 seats" }).click();
  await expect.poll(() => t.seats.posts.length).toBe(1);
  await reopen(page);
  await expectSaving(t.view);
  expect(await t.forModel()).toEqual([]);
  t.seats.release();
  await expectAnswered(t.view.locator(".aui-confirm"), true);
  await expect.poll(t.forModel).toEqual(said(added));
  await reopen(page);
  await expectAnswered(t.view.locator(".aui-confirm"), true);
  await page.waitForTimeout(300);
  expect(await t.forModel()).toEqual(said(added));
  expect(t.seats.posts).toEqual([{ id: expect.stringMatching(/.{8}/), add: 5 }]); // the card's id, so your API can refuse a repeat
  t.done();
});

test("MCP Apps: a chat opened again while a change is being made that then fails: the card can be answered, under the same id", async ({ page }) => {
  const t = await open(page);
  t.seats.hold();
  t.seats.fail = true;
  await t.call("add_seats", { current: 20, add: 5 });
  const add = t.view.getByRole("button", { name: "Add 5 seats" });
  await add.click();
  await expect.poll(() => t.seats.posts.length).toBe(1);
  await reopen(page);
  await expectSaving(t.view);
  t.seats.release();
  await expect(add).toBeEnabled();
  expect(await t.forModel()).toEqual([]);
  t.seats.fail = false;
  await add.click();
  await expectAnswered(t.view.locator(".aui-confirm"), true);
  await expect.poll(t.forModel).toEqual(said(added));
  expect(t.seats.posts).toHaveLength(2);
  expect(t.seats.posts[1]!.id).toBe(t.seats.posts[0]!.id);
  t.done();
});

for (const second of ["Add 5 seats", "Cancel"]) {
  test(`MCP Apps: the same card open twice, "${second}" in the second while the first one's change is being made: one change, heard once`, async ({ page }) => {
    const t = await open(page);
    t.seats.hold();
    await t.call("add_seats", { current: 20, add: 5 });
    await expect(t.view.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
    await reopen(page, { keepOpen: true });
    const [one, two] = frames(page);
    await expect(two.getByRole("button", { name: second })).toBeVisible();
    await one.getByRole("button", { name: "Add 5 seats" }).click();
    await expect.poll(() => t.seats.posts.length).toBe(1);
    await two.getByRole("button", { name: second }).click();
    await expectSaving(two);
    t.seats.release();
    for (const card of [one, two]) await expectAnswered(card.locator(".aui-confirm"), true);
    await page.waitForTimeout(300);
    expect(await t.forModel()).toEqual(said(added));
    expect(t.seats.posts).toHaveLength(1);
    t.done();
  });
}

test("MCP Apps: the same card open twice, and the change the first one makes fails: both stay open, and the agent hears nothing", async ({ page }) => {
  const t = await open(page);
  t.seats.hold();
  t.seats.fail = true;
  await t.call("add_seats", { current: 20, add: 5 });
  await expect(t.view.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
  await reopen(page, { keepOpen: true });
  const [one, two] = frames(page);
  await expect(two.getByRole("button", { name: "Cancel" })).toBeVisible();
  await one.getByRole("button", { name: "Add 5 seats" }).click();
  await expect.poll(() => t.seats.posts.length).toBe(1);
  await two.getByRole("button", { name: "Cancel" }).click();
  await expectSaving(two);
  t.seats.release();
  await expect(one.locator(".aui-confirm__error")).toContainText("The seats weren't added.");
  await expect(two.locator(".aui-confirm__error")).toContainText("That didn't go through.");
  for (const card of [one, two]) await expect(card.getByRole("button", { name: "Add 5 seats" })).toBeEnabled();
  expect(await t.forModel()).toEqual([]);
  t.done();
});

for (const how of ["isError", "throws"] as const) {
  test(`MCP Apps: the saved answer can't be read (${how}): the card says so, never shows live buttons, and Try again loads it`, async ({ page }) => {
    const t = await open(page);
    t.broken.saved_answer = how;
    await t.call("add_seats", { current: 20, add: 5 });
    await expect(t.view.locator(".aui-state--error")).toContainText("This card didn't load.");
    await expect(t.view.locator("body")).not.toContainText("db-7");
    await expect(t.view.locator(".aui-confirm__confirm")).toHaveCount(0);
    t.broken.saved_answer = undefined;
    await t.view.getByRole("button", { name: "Try again" }).click();
    await t.view.getByRole("button", { name: "Add 5 seats" }).click();
    await expect.poll(t.forModel).toEqual(said(added));
    expect(t.seats.added).toEqual([5]);
    t.done();
  });

  test(`MCP Apps: the change is made, but the answer can't be read back (${how}): Try again shows it, and the agent hears it once`, async ({ page }) => {
    const t = await open(page);
    await t.call("add_seats", { current: 20, add: 5 });
    await expect(t.view.getByRole("button", { name: "Add 5 seats" })).toBeVisible();
    t.broken.saved_answer = how;
    await t.view.getByRole("button", { name: "Add 5 seats" }).click();
    await expect(t.view.locator(".aui-state--error")).toContainText("This card didn't load.");
    await expect(t.view.locator("body")).not.toContainText("weren't added");
    t.broken.saved_answer = undefined;
    await t.view.getByRole("button", { name: "Try again" }).click();
    await expectAnswered(t.view.locator(".aui-confirm"), true);
    await expect.poll(t.forModel).toEqual(said(added));
    expect(t.seats.posts).toHaveLength(1);
    t.done();
  });
}

test("MCP Apps: the server doesn't start without API_URL, and says what to set", () => {
  const { API_URL: _, ...env } = process.env;
  const run = spawnSync(process.execPath, ["server.ts"], { cwd: "examples/mcp-apps", env: { ...env, PORT: "0" }, encoding: "utf8", timeout: 5000 });
  expect(run.status).toBe(1);
  expect(run.stderr).toMatch(/API_URL/);
});
