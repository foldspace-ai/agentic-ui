// Keys and Confirm: after a save fails, the focus is on the message, not on a button, so a key meant for something else
// (or Enter still held down) never confirms. And "Try again" never turns into another button.
import { expect, test, type Page } from "@playwright/test";

const open = async (page: Page, mount: string) => {
  await page.goto("/tests/fixtures/frame-typing/index.html");
  await page.setContent('<div id="app"></div>');
  await page.addStyleTag({ path: "dist/agentic-ui.css" });
  await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
  await page.evaluate(mount);
};
const CARD = (data: string) => `window.submits = 0; AgenticUI.Confirm.mount(app, { data: ${data}, onCancel: () => { window.cancelled = true; },
  onSubmit: async () => { submits++; await new Promise((r) => setTimeout(r, 60)); throw new Error("Not added"); } });`;

for (const [name, data, press] of [
  ["the button", '{ title: "Add 5 seats", summary: "S" }', async (p: Page) => p.locator(".aui-confirm__confirm").focus()],
  ["the typed word", '{ title: "Delete", summary: "S", tone: "destructive", confirmWord: "delete" }', async (p: Page) => p.locator("input").fill("delete")],
] as const) {
  test(`after a failed save (${name}), Space and Enter do nothing; Tab goes on to the buttons`, async ({ page, browserName }) => {
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    await open(page, CARD(data));
    await press(page);
    await page.keyboard.down("Enter");
    await page.keyboard.down("Enter"); // still held: the key repeats
    await expect(page.locator(".aui-confirm__error")).toHaveText("Not added");
    await expect(page.locator(".aui-confirm__error")).toBeFocused();
    await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    await page.keyboard.type(" mind ");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(150);
    expect(await page.evaluate("[window.submits, window.cancelled]")).toEqual([1, undefined]);
    await page.keyboard.press(tab);
    await expect(page.locator(".aui-confirm__cancel")).toBeFocused();
    await page.keyboard.press(tab);
    await page.keyboard.press("Enter"); // the user's own press
    expect(await page.evaluate("window.submits")).toBe(2);
  });
}

// Safari doesn't focus a button the user clicks: nothing has the focus then.
test("after a click: a failed save moves the focus to the message, a finished one to the receipt", async ({ page }) => {
  await open(page, CARD('{ title: "Add 5 seats", summary: "S" }'));
  await page.locator(".aui-confirm__confirm").click();
  await expect(page.locator(".aui-confirm__error")).toHaveText("Not added");
  await expect(page.locator(".aui-confirm__error")).toBeFocused();
  await open(page, 'AgenticUI.Confirm.mount(app, { data: { title: "Add 5 seats", summary: "S" }, onSubmit: () => new Promise((r) => setTimeout(r, 60)) });');
  await page.locator(".aui-confirm__confirm").click();
  await expect(page.locator(".aui-confirm__done")).toBeVisible();
  await expect.poll(() => page.evaluate("!!document.activeElement.closest('.aui-confirm')")).toBe(true);
});

test("after a click, the user goes on typing elsewhere: a failed save doesn't take the focus", async ({ page }) => {
  await open(page, `app.before(Object.assign(document.createElement("input"), { id: "chat" })); ${CARD('{ title: "Add 5 seats", summary: "S" }')}`);
  await page.locator(".aui-confirm__confirm").click();
  await page.locator("#chat").focus();
  await expect(page.locator(".aui-confirm__error")).toHaveText("Not added");
  await expect(page.locator("#chat")).toBeFocused();
});

for (const component of ["Confirm", "KpiTiles", "OnboardingCanvas"]) {
  test(`${component}: a retry that brings the card back leaves no "Try again", and no button with another one's job`, async ({ page }) => {
    const data = { Confirm: { title: "Add 5 seats", summary: "S" }, KpiTiles: { title: "K", metrics: [{ label: "A", value: 5 }], link: { label: "Open", href: "#x" } }, OnboardingCanvas: { title: "O", steps: [{ id: "a", title: "A", detail: "d", done: false }] } }[component];
    for (const ms of [0, 60]) {
      await open(page, `window.calls = []; const h = AgenticUI.${component}.mount(app, {
        onCancel: () => { calls.push("cancel"); }, onSubmit: () => { calls.push("submit"); },
        state: { kind: "error", text: "No connection", retry: async () => { if (${ms}) await new Promise((r) => setTimeout(r, ${ms})); h.update({ state: "ready", data: ${JSON.stringify(data)} }); } },
      });`);
      await page.getByRole("button", { name: "Try again" }).focus();
      await page.keyboard.down("Enter");
      await expect(page.locator(".aui[data-state=ready]")).toHaveCount(1);
      await page.keyboard.down("Enter"); // still held
      await page.keyboard.up("Enter");
      await page.waitForTimeout(120);
      expect(await page.getByText("Try again").count(), `${ms} ms`).toBe(0);
      expect(await page.evaluate("calls"), `${ms} ms`).toEqual([]);
    }
  });
}

test("OnboardingCanvas: Enter held down on \"I've done this\" does one step, and never presses the next step's button or Finish", async ({ page }) => {
  for (const [steps, open_] of [[3, 1], [1, 0]] as const) {
    await open(page, `window.calls = []; AgenticUI.OnboardingCanvas.mount(app, { size: "full",
      defaultData: { title: "O", current: "s0", steps: Array.from({ length: ${steps} }, (_, i) => ({ id: "s" + i, title: "S" + i, detail: "d", done: false, cta: { label: "Go" } })) },
      onStepClick: () => { calls.push("step"); }, onFinish: () => { calls.push("finish"); }, onDataChange: () => { calls.push("done"); } });`);
    await page.getByRole("button", { name: "I've done this" }).focus();
    for (let i = 0; i < 4; i++) await page.keyboard.down("Enter");
    await page.keyboard.up("Enter");
    expect(await page.evaluate("calls")).toEqual(["done"]);
    await page.keyboard.press("Enter"); // a new press is the user's
    expect(await page.evaluate("calls")).toEqual(["done", open_ ? "step" : "finish"]);
  }
});
