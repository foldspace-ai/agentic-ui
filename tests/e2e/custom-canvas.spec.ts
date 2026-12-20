// CustomCanvas in a browser: writing in it while the agent does, ticking by keyboard and pointer, its scroll, narrow
// columns, a phone, RTL, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { axe, calls, cutOff, open, PHONE, tabThrough, tooSmall } from "./editors.ts";

const WINDOW = '.aui-custom__input[data-item="window"]';
const NOTES = ".aui-custom__field";
/** The agent's next version of the canvas: `edit` gets the data as the app has it. */
const agent = (page: Page, edit: (d: any) => void) => page.evaluate((source) => {
  const w = window as any, data = structuredClone(w.handle.props.data ?? w.data);
  (new Function("d", `(${source})(d)`))(data);
  w.handle.update({ data });
}, String(edit));
const selection = (page: Page, s: string) => page.locator(s).evaluate((el: HTMLTextAreaElement) => [el.value.slice(el.selectionStart, el.selectionEnd), el.selectionStart]);

test("the user types while the agent changes the canvas: the field keeps the focus, the text and the caret; the rest is the agent's", async ({ page }) => {
  await open(page, "CustomCanvas", {}, { controlled: true });
  await page.locator(WINDOW).click();
  await page.keyboard.type("Sunday 02:00");
  await page.keyboard.press("ArrowLeft");
  await agent(page, (d) => { d.blocks[0].items[3].value = "Monday"; d.blocks[2].items.push({ id: "hooks", label: "Point the webhooks at Frankfurt" }); d.blocks.unshift({ id: "new", type: "callout", tone: "info", text: "A quiet week." }); });
  await expect(page.locator(".aui-custom__item")).toHaveCount(5);
  await expect(page.locator(WINDOW)).toBeFocused();
  await expect(page.locator(WINDOW)).toHaveValue("Sunday 02:00");
  expect(await selection(page, WINDOW)).toEqual(["", 11]);
  await expect(page.locator(".aui-custom__mark")).toHaveCount(3);
  await page.keyboard.type("3");
  await expect(page.locator(WINDOW)).toHaveValue("Sunday 02:030");
  // The user wrote in it last: that block isn't the agent's any more.
  await expect(page.locator(".aui-custom__mark")).toHaveCount(2);
});

test("a selection in the notes stays on the same words when the agent writes in another block", async ({ page }) => {
  await open(page, "CustomCanvas", {}, { controlled: true });
  await page.locator(NOTES).evaluate((el: HTMLTextAreaElement) => { el.focus(); const at = el.value.indexOf("readable"); el.setSelectionRange(at, at + 8); });
  await agent(page, (d) => { d.blocks[3].text = "Nothing pauses."; });
  await expect(page.locator(".aui-custom__callout")).toContainText("Nothing pauses.");
  expect((await selection(page, NOTES))[0]).toBe("readable");
});

test("what the user writes is shared after a pause, and at once when they leave the field", async ({ page }) => {
  await open(page, "CustomCanvas", {}, { on: ["onDataChange"] });
  await page.locator(WINDOW).click();
  await page.keyboard.type("Sunday");
  await expect(page.locator(".aui-custom__share")).toHaveAttribute("data-state", "sharing");
  await expect.poll(() => calls(page)).toHaveLength(1);
  await expect(page.locator(".aui-custom__share")).toHaveAttribute("data-state", "shared");
  await page.keyboard.type(" 02:00");
  await page.locator(NOTES).click();
  const all = await calls(page);
  expect(all.map(([, d]) => [d.reason, d.data.blocks[0].items[3].value])).toEqual([["edit", "Sunday"], ["edit", "Sunday 02:00"]]);
});

test("keyboard: Tab reaches every field, row and button with a visible focus and gets out again; Space ticks a row and the focus stays", async ({ page, browserName }) => {
  await open(page, "CustomCanvas", {}, { on: ["onDataChange"] });
  const { stops, unseen, out } = await tabThrough(page, browserName);
  // Firefox lets the user scroll a part by keyboard: what scrolls is a stop of its own there, before what is in it.
  expect(stops).toEqual([...(browserName === "firefox" ? ["div aui-custom__main"] : []), ...Array(4).fill("input aui-custom__input"), ...Array(4).fill("input aui-custom__check"), "textarea aui-custom__field", ...Array(2).fill("button aui-custom__button")]);
  expect([unseen, out]).toEqual([[], true]);
  const row = page.locator(".aui-custom__check").nth(1);
  await row.focus();
  await page.keyboard.press("Space");
  await expect(row).toBeChecked();
  await expect(row).toBeFocused();
  await expect(page.locator(".aui-custom__progress")).toHaveText("2 of 4 done");
  await expect.poll(async () => (await calls(page)).map(([, d]) => d.reason)).toEqual(["check"]);
});

test("pointer: a click anywhere on a row ticks it; a footer button gets what was just written", async ({ page }) => {
  await open(page, "CustomCanvas", {}, { on: ["onDataChange", "onAction"] });
  await page.locator(".aui-custom__item").nth(2).click({ position: { x: 300, y: 12 } });
  await expect(page.locator(".aui-custom__check").nth(2)).toBeChecked();
  await page.locator(WINDOW).fill("Sunday");
  await page.locator(".aui-custom__buttons .aui-btn--primary").click();
  const action = (await calls(page)).find(([k]) => k === "onAction")![1];
  expect([action.id, action.data.blocks[0].items[3].value, action.data.blocks[2].items[2].done]).toEqual(["ready", "Sunday", true]);
});

test("in a short panel the body scrolls and the footer stays; the agent's change doesn't move it", async ({ page }) => {
  await open(page, "CustomCanvas", {}, { height: 480 });
  const main = page.locator(".aui-custom__main");
  await main.evaluate((el) => { el.scrollTop = 200; });
  const footer = await page.locator(".aui-custom__footer").boundingBox();
  expect(Math.round(footer!.y + footer!.height)).toBeLessThanOrEqual(481);
  await agent(page, (d) => { d.blocks[5].text += " Ask in #moves."; });
  await expect(page.locator(NOTES)).toHaveValue(/#moves\.$/);
  expect(await main.evaluate((el) => el.scrollTop)).toBe(200);
});

test("narrow columns: nothing is cut or sticks out, as the page and as its card", async ({ page }) => {
  for (const props of [{ size: "full" }, {}]) {
    await open(page, "CustomCanvas", props);
    for (const width of [720, 520, 375, 320]) expect(await cutOff(page, width), `${JSON.stringify(props)} ${width}px`).toEqual([]);
  }
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("\"Open on a computer\"; the page, where it is asked for, has 44px targets and 16px fields; right to left too", async ({ page }) => {
    await open(page, "CustomCanvas");
    await expect(page.getByText("Open on a computer")).toBeVisible();
    await expect(page.locator(".aui-custom__page")).toHaveCount(0);
    expect(await tooSmall(page)).toEqual([]);
    for (const props of [{ size: "full" }, { size: "full", dir: "rtl", locale: "he-IL" }]) {
      await open(page, "CustomCanvas", props);
      await expect(page.locator(".aui-custom__page")).toBeVisible();
      expect(await tooSmall(page)).toEqual([]);
    }
  });
});

test("right to left: labels on the right, the buttons on the left, the agent's mark on the right edge", async ({ page }) => {
  await open(page, "CustomCanvas", { dir: "rtl", locale: "he-IL" });
  await page.setViewportSize({ width: 900, height: 900 });
  const x = (s: string) => page.locator(s).first().evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-custom__row dt")).toBeGreaterThan(await x(".aui-custom__row dd"));
  expect(await x(".aui-custom__check")).toBeGreaterThan(await x(".aui-custom__words"));
  expect(await x(".aui-custom__buttons")).toBeLessThan(await x(".aui-custom__notes"));
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: ready, loading, empty and error, the page and the card`, async ({ page }) => {
    for (const name of ["CustomCanvas", "CustomCanvas.Card"]) {
      for (const example of ["default", "loading", "empty", "error"]) {
        await open(page, name, { theme: { mode, motion: "none" } }, { example });
        expect(await axe(page), `${name} ${example}`).toEqual([]);
      }
    }
  });
}
