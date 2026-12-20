// WebMCP with the browser's own half: the card registers a tool, the browser lists it, calls it and waits for the answer.
// Run in the Chromium that comes with Playwright, and in Chrome where it is installed (its version is newer, and a few
// things differ). Both need switches: WebMCP is still a trial. The unit half: tests/unit/webmcp.test.ts.
import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { existsSync } from "node:fs";

const SWITCHES = ["--enable-features=WebMCPTesting,WebMCP", "--enable-blink-features=WebMCP,WebMCPTesting"];
const CHROME = process.platform === "darwin" ? "/Applications/Google Chrome.app" : "/opt/google/chrome/chrome";
const DEAL = {
  title: "New deal", subtitle: "From your call", submitLabel: "Create deal",
  fields: [
    { id: "name", label: "Name", required: true, value: "Acme: expansion" },
    { id: "amount", label: "Amount", type: "number", prefix: "$", value: 48000 },
    { id: "stage", label: "Stage", type: "select", options: [{ value: "proposal", label: "Proposal" }, { value: "won", label: "Closed won" }], value: "proposal" },
    { id: "close", label: "Close date", type: "date", required: true },
    { id: "source", label: "Source", type: "select", options: ["Web", "Event"] },
    { id: "key", label: "API key", sensitive: true, value: "sk-secret" },
  ],
};

test.skip(({ browserName }) => browserName !== "chromium", "only Chromium has WebMCP");

for (const channel of [undefined, "chrome"]) {
  test.describe(channel ?? "chromium", () => {
    test.skip(channel === "chrome" && !existsSync(CHROME), "Chrome is not installed here");
    let browser: Browser;
    test.beforeAll(async () => { browser = await chromium.launch({ channel, args: SWITCHES }); });
    test.afterAll(() => browser?.close());

    async function open(baseURL: string | undefined, components: [name: string, props: object][], { width = 412, off = false } = {}): Promise<Page> {
      const page = await browser.newPage();
      await page.goto(`${baseURL}/tests/fixtures/frame-typing/index.html`);
      await page.setContent(`<!doctype html><html lang="en"><title>WebMCP</title><body${off ? ' data-aui-webmcp="off"' : ""}><main id="app" style="width: ${width}px"></main></body></html>`);
      await page.addStyleTag({ path: "dist/agentic-ui.css" });
      await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
      await page.evaluate((list) => {
        const w = window as any;
        w.calls = [];
        w.said = [];
        w.api = (document as any).modelContext ?? (navigator as any).modelContext;
        w.tools = async () => (await w.api.getTools()).map((t: any) => ({ name: t.name, description: t.description, schema: typeof t.inputSchema === "string" ? JSON.parse(t.inputSchema) : t.inputSchema }));
        // The first version takes the input as text, the later ones as an object; the answer comes back as text or as it is.
        w.call = async (name: string, input: object) => {
          const tool = (await w.api.getTools()).find((t: any) => t.name === name);
          const answer = w.api.executeTool(tool, typeof tool.inputSchema === "string" ? JSON.stringify(input) : input);
          answer.then((r: any) => { let x = r; while (typeof x === "string" && /^[{["]/.test(x)) x = JSON.parse(x); w.said.push(x); }, (e: Error) => w.said.push(`error: ${e.message}`));
        };
        w.handles = list.map(([name, props]) => w.AgenticUI[name].mount(document.getElementById("app")!.appendChild(document.createElement("div")), {
          locale: "en-US", theme: { motion: "none" }, onSubmit: (r: unknown) => { w.calls.push(r); }, ...props,
        }));
      }, components);
      expect(await page.evaluate(() => !!(window as any).api?.executeTool), "this browser has WebMCP").toBe(true);
      return page;
    }
    const tools = (page: Page) => page.evaluate(() => (window as any).tools()) as Promise<{ name: string; description: string; schema: any }[]>;
    const call = (page: Page, name: string, input: object) => page.evaluate(([n, i]) => (window as any).call(n, i), [name, input] as const);
    const said = (page: Page) => page.evaluate(() => (window as any).said) as Promise<any[]>;
    const calls = (page: Page) => page.evaluate(() => (window as any).calls) as Promise<any[]>;

    test("the browser lists the card as a tool, with what each field takes", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL }]]);
      const [tool] = await tools(page);
      expect(tool!.name).toBe("new_deal_form");
      expect(tool!.description).toContain('presses "Create deal"');
      const { properties, required } = tool!.schema;
      expect(Object.keys(properties)).toEqual(["name", "amount", "stage", "close", "source"]); // not the key
      expect(properties.amount.type).toBe("number");
      expect(properties.amount.description).toBe("Amount, in $");
      expect(properties.stage.enum).toEqual(["proposal", "won"]);
      expect(await page.evaluate(() => document.querySelectorAll("form").length)).toBe(0); // nothing is added to the page
      expect(required).toEqual(["close"]); // the only one that still needs a value
      expect(JSON.stringify(tool)).not.toContain("sk-secret");
      await page.close();
    });

    test("the agent fills it in, the user sees it and presses the button, the agent hears the result", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL }]]);
      await call(page, "new_deal_form", { amount: 52000.5, stage: "won", close: "2026-12-31" });
      const card = page.locator(".aui-form");
      await expect(card).toHaveAttribute("data-agent", "");
      await expect(card.locator('[data-field="amount"] input')).toHaveValue("52000.5");
      await expect(card.locator('[data-field="close"] input')).toHaveValue("2026-12-31");
      await expect(card.locator('[data-field="stage"] select')).toHaveValue("won");
      expect(await calls(page)).toEqual([]); // filled in is not sent
      expect(await said(page)).toEqual([]);

      await card.locator('[data-field="amount"] input').fill("50000"); // the user has the last word
      await card.locator(".aui-form__submit").click();
      await expect.poll(() => said(page)).toHaveLength(1);
      expect((await said(page))[0]).toMatchObject({ component: "FormApproval", phase: "done", selected: { amount: 50000, stage: "won", close: "2026-12-31", name: "Acme: expansion", source: "" } });
      expect(JSON.stringify(await said(page))).not.toContain("sk-secret");
      expect(await calls(page)).toMatchObject([{ approved: true, values: { amount: 50000, key: "sk-secret" } }]);
      await expect.poll(() => tools(page)).toEqual([]);
      await expect(card).not.toHaveAttribute("data-agent");
      await page.close();
    });

    test("the app takes its time: the agent waits for the end, and hears a failure and what comes after it", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL }]]);
      await page.evaluate(() => {
        let n = 0;
        (window as any).handles[0].update({ onSubmit: () => new Promise((ok, no) => { setTimeout(() => (n++ ? ok(undefined) : no(new Error("That stage is closed."))), 300); }) });
      });
      await call(page, "new_deal_form", { close: "2026-12-31" });
      await page.locator(".aui-form__submit").click();
      expect(await said(page)).toEqual([]);
      await expect.poll(() => said(page)).toHaveLength(1);
      expect((await said(page))[0]).toMatchObject({ phase: "failed", text: expect.stringContaining("That stage is closed.") });
      await call(page, "new_deal_form", { stage: "won" });
      await expect(page.locator('[data-field="stage"] select')).toHaveValue("won");
      await page.locator(".aui-form__submit").click();
      await expect.poll(() => said(page)).toHaveLength(2);
      expect((await said(page))[1]).toMatchObject({ phase: "done", selected: { stage: "won", close: "2026-12-31" } });
      await page.close();
    });

    test("the user cancels, and the card goes away: the agent isn't left waiting", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL }], ["Confirm", { data: { title: "Cancel the plan", confirmLabel: "Cancel plan" } }]]);
      await call(page, "new_deal_form", { close: "2026-12-31" });
      await page.locator(".aui-form__cancel").click();
      await expect.poll(() => said(page)).toHaveLength(1);
      expect((await said(page))[0]).toMatchObject({ phase: "cancelled" });
      await call(page, "cancel_the_plan_form", {});
      await expect(page.locator(".aui-confirm")).toHaveAttribute("data-agent", "");
      await page.evaluate(() => (window as any).handles[1].destroy());
      await expect.poll(() => said(page)).toHaveLength(2);
      expect((await said(page))[1]).toMatchObject({ text: expect.stringContaining("before the user answered") });
      expect(await calls(page)).toEqual([]);
      await page.close();
    });

    test("a field the browser couldn't read takes the agent's value", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: { ...DEAL, fields: DEAL.fields.filter((f) => f.id !== "close") } }]], { width: 800 });
      const amount = page.locator('[data-field="amount"] input');
      await amount.fill("");
      await amount.pressSequentially("-");
      await call(page, "new_deal_form", { amount: 7 });
      await expect(amount).toHaveValue("7");
      await page.locator(".aui-form__submit").click();
      await expect.poll(() => calls(page)).toMatchObject([{ values: { amount: 7 } }]);
      await page.close();
    });

    test("Wizard: every step in one call, then the review", async ({ baseURL }) => {
      const steps = [
        { id: "a", title: "Where", fields: [{ id: "url", label: "URL", type: "url", required: true }, { id: "kind", label: "Kind", type: "choice", options: ["Live", "Test"] }] },
        { id: "b", title: "What", fields: [{ id: "events", label: "Events", type: "checks", required: true, options: ["Created", "Deleted", "Paid"] }, { id: "retry", label: "Retry", type: "toggle" }] },
      ];
      const page = await open(baseURL, [["Wizard", { data: { title: "New webhook", steps } }]]);
      expect((await tools(page))[0]!.schema.required.sort()).toEqual(["events", "url"]);
      await call(page, "new_webhook_form", { url: "https://a.example/hook", kind: "Test", events: ["Created", "Paid"], retry: true });
      await expect(page.locator('[data-active="true"] h4')).toHaveText("Review");
      await expect(page.locator(".aui-wizard__review")).toContainText("Created, Paid");
      await page.locator(".aui-wizard__submit").click();
      await expect.poll(() => calls(page)).toEqual([{ approved: true, values: { url: "https://a.example/hook", kind: "Test", events: ["Created", "Paid"], retry: true } }]);
      await expect.poll(() => said(page)).toHaveLength(1);
      await page.close();
    });

    test("Picker, Checklist and Confirm, all on one page", async ({ baseURL }) => {
      const options = Array.from({ length: 12 }, (_, i) => ({ id: `o${i}`, label: `Option ${i}` }));
      const items = [{ id: "nails", label: "Coil nails", value: 1, checked: true }, { id: "vent", label: "Ridge vent" }];
      const page = await open(baseURL, [
        ["Picker", { data: { title: "Pick one", options } }],
        ["Checklist", { data: { title: "Order", items, value: { type: "number", label: "Quantity", min: 1 } } }],
        ["Confirm", { data: { title: "Delete 3 projects", tone: "destructive", confirmWord: "delete", confirmLabel: "Delete" } }],
      ]);
      expect((await tools(page)).map((t) => t.name).sort()).toEqual(["delete_3_projects_form", "order_form", "pick_one_form"]);

      await call(page, "pick_one_form", { choice: "o11" });
      await expect(page.locator('.aui-picker input[value="o11"]')).toBeChecked();
      await expect(page.locator('.aui-picker input[value="o11"]')).toBeVisible();
      await page.locator(".aui-picker__submit").click();
      await expect.poll(() => said(page)).toHaveLength(1);

      await call(page, "order_form", { items: ["vent"], value_vent: 4 });
      await expect(page.locator('.aui-checklist input[value="vent"]')).toBeChecked();
      await expect(page.locator('.aui-checklist input[value="nails"]')).not.toBeChecked();
      await page.locator(".aui-checklist__submit").click();
      await expect.poll(() => said(page)).toHaveLength(2);

      await call(page, "delete_3_projects_form", {});
      await expect(page.locator(".aui-confirm")).toHaveAttribute("data-agent", "");
      await expect(page.locator(".aui-confirm__confirm")).toBeDisabled(); // the word is the user's to type
      await page.locator(".aui-confirm__input").fill("delete");
      await page.locator(".aui-confirm__confirm").click();
      await expect.poll(() => said(page)).toHaveLength(3);

      expect(await calls(page)).toEqual([{ selected: ["o11"], labels: ["Option 11"] }, { selected: ["vent"], labels: ["Ridge vent"], values: { vent: 4 } }, { confirmed: true }]);
      expect((await said(page)).map((s) => s.phase)).toEqual(["done", "done", "done"]);
      await page.close();
    });

    test("in a closed shadow root", async ({ baseURL }) => {
      const page = await open(baseURL, []);
      await page.evaluate((data) => {
        const shadow = document.getElementById("app")!.attachShadow({ mode: "closed" });
        (window as any).AgenticUI.FormApproval.mount(shadow.appendChild(document.createElement("div")), { data, onSubmit: (r: unknown) => { (window as any).calls.push(r); } });
        (window as any).button = () => shadow.querySelector<HTMLElement>(".aui-form__submit")!.click();
      }, DEAL);
      await call(page, "new_deal_form", { close: "2026-12-31" });
      await page.waitForTimeout(50);
      await page.evaluate(() => (window as any).button());
      await expect.poll(() => said(page)).toHaveLength(1);
      expect(await calls(page)).toMatchObject([{ values: { close: "2026-12-31" } }]);
      await page.close();
    });

    test("the agent may send it too: for one card, and for the whole page; Confirm stays with the user", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL, webmcp: { submit: true } }]]);
      await call(page, "new_deal_form", { amount: 1 });
      await expect.poll(() => said(page)).toHaveLength(1);
      expect((await said(page))[0].text).toMatch(/^Not sent.*Close date/);
      expect(await calls(page)).toEqual([]);
      await call(page, "new_deal_form", { amount: 52000, close: "2026-12-31" });
      await expect.poll(() => said(page)).toHaveLength(2);
      expect((await said(page))[1]).toMatchObject({ phase: "done", selected: { amount: 52000 } });
      expect(await calls(page)).toMatchObject([{ approved: true, values: { amount: 52000, close: "2026-12-31" } }]);
      await expect.poll(() => tools(page)).toEqual([]);

      await page.evaluate((data) => {
        const w = window as any;
        document.body.setAttribute("data-aui-webmcp", "submit");
        for (const [name, d] of [["Picker", { title: "Pick", options: [{ id: "a", label: "A" }] }], ["Confirm", data]]) {
          w.AgenticUI[name as string].mount(document.getElementById("app")!.appendChild(document.createElement("div")), { data: d, onSubmit: (r: unknown) => { w.calls.push(r); } });
        }
      }, { title: "Delete it", confirmLabel: "Delete" });
      await call(page, "pick_form", { choice: "a" });
      await expect.poll(() => said(page)).toHaveLength(3);
      await call(page, "delete_it_form", {});
      await expect(page.locator(".aui-confirm")).toHaveAttribute("data-agent", "");
      expect(await calls(page)).toHaveLength(2);
      await page.locator(".aui-confirm__confirm").click();
      await expect.poll(() => said(page)).toHaveLength(4);
      await page.close();
    });

    test("the agent gives up: what it filled in stays, and the user can still send it", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL }]]);
      await page.evaluate(async () => {
        const w = window as any, stop = new AbortController(), tool = (await w.api.getTools())[0], input = { close: "2026-12-31" };
        w.api.executeTool(tool, typeof tool.inputSchema === "string" ? JSON.stringify(input) : input, { signal: stop.signal }).catch(() => { w.said.push("gave up"); });
        setTimeout(() => stop.abort(), 200);
      });
      await expect.poll(() => said(page)).toEqual(["gave up"]);
      await expect(page.locator('[data-field="close"] input')).toHaveValue("2026-12-31");
      await page.locator(".aui-form__submit").click();
      await expect.poll(() => calls(page)).toMatchObject([{ values: { close: "2026-12-31" } }]);
      await expect.poll(() => tools(page)).toEqual([]);
      await page.close();
    });

    test("cards taken off the page without destroy() are freed, and their tools go: the browser's callback doesn't hold them", async ({ baseURL }) => {
      const page = await open(baseURL, []);
      await page.evaluate(() => {
        const w = window as any;
        w.cards = Array.from({ length: 20 }, (_, i) => {
          const el = document.body.appendChild(document.createElement("div"));
          el.className = "gone";
          w.AgenticUI.FormApproval.mount(el, { data: { title: `Card ${i}`, fields: [{ id: "a", label: "A" }] } });
          return new WeakRef(el.querySelector(".aui")!);
        });
      });
      await expect.poll(async () => (await tools(page)).length).toBe(20);
      await page.evaluate(() => { document.querySelectorAll(".gone").forEach((x) => x.remove()); });
      // The last one drawn may still be held for a while, with or without WebMCP.
      await expect.poll(async () => {
        await page.requestGC();
        return page.evaluate(() => (window as any).cards.filter((r: WeakRef<Element>) => r.deref()).length);
      }, { timeout: 15_000 }).toBeLessThanOrEqual(1);
      await expect.poll(async () => (await tools(page)).length).toBeLessThanOrEqual(1);
      await page.close();
    });

    test("off for one card, and off for the page", async ({ baseURL }) => {
      const page = await open(baseURL, [["FormApproval", { data: DEAL, webmcp: false }], ["Picker", { data: { title: "Pick", options: [{ id: "a", label: "A" }] } }]]);
      expect((await tools(page)).map((t) => t.name)).toEqual(["pick_form"]);
      await page.close();
      const quiet = await open(baseURL, [["FormApproval", { data: DEAL }]], { off: true });
      expect(await tools(quiet)).toEqual([]);
      await quiet.close();
    });
  });
}
