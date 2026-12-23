// Checklist in a browser: 7 rows of which 2 fail and only those 2 are tried again, a search and then Select all, the values,
// the keyboard, a finger, every width, RTL, axe, and how high it gets in the chat.
import { expect, test, type Page } from "@playwright/test";
import { innerScroll, axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const ITEMS = [
  ["ridge-cap", "Ridge cap shingles", "42 ft", true], ["drip-edge", "Drip edge, white", "120 ft", true], ["water-shield", "Ice and water shield", "3 rolls", true],
  ["underlayment", "Synthetic underlayment", "4 rolls", true], ["pipe-boot", "Pipe boot, 3 in", "2 pcs", false], ["starter", "Starter strip", "110 ft", true],
  ["nails", "Coil nails", "2 boxes", true], ["flashing", "Step flashing", "30 pcs", false], ["vent", "Ridge vent", "40 ft", true],
].map(([id, label, meta, checked]) => ({ id, label, meta, checked }));
const ORDER = { title: "Add to the order", items: ITEMS, submitLabel: "Add {count} items", doneText: "{count} items added" };
const LONG = "A very long name of a product from the north warehouse, with its colour, its size and everythingelsewithoutaspace";
const STOCK = {
  title: "What should we reorder?", note: "I ticked what runs out this month.", max: 3, value: { type: "number", label: "Quantity", min: 1, max: 500 },
  items: [{ id: "a", label: LONG, meta: "1,200 left", checked: true, value: 200 }, { id: "b", label: "Lids", meta: "60 left", checked: true }, { id: "c", label: "Napkins", disabled: true, reason: "Ordered yesterday, it is on its way" }, { id: "d", label: "Filters" }, { id: "e", label: "Cups" }],
};

const start = (page: Page, data: object = ORDER, props: object = {}) => open(page, "Checklist", { size: "compact", data, ...props }, { on: ["onSubmit", "onCancel"] });
const count = (page: Page) => page.locator(".aui-checklist__count");
const submit = (page: Page) => page.locator(".aui-checklist__submit");
const height = (page: Page) => page.locator("#box .aui-card").evaluate((el) => el.getBoundingClientRect().height);

test("adds 7 rows and 2 fail: 5 of 7 with both reasons, and the second try sends only those 2", async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const w = window as any;
    w.sent = [];
    w.handle.update({
      labels: { partialTitle: "{done} of {total} added" },
      onSubmit: async (result: { selected: string[] }, { progress }: { progress(n: number, label?: string): void }) => {
        w.sent.push(result);
        if (w.sent.length > 1) return { message: "Order #1042 now has 21 items." };
        progress(3, "Ice and water shield");
        await new Promise<void>((go) => { w.go = go; });
        return { status: "partial", done: 5, total: 7, failed: [{ id: "starter", reason: "Not in the price list" }, { id: "nails", reason: "No answer from the server" }] };
      },
    });
  });
  await submit(page).click();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuetext", "3 of 7: Ice and water shield");
  await page.evaluate(() => (window as any).go());
  await expect(page.locator(".aui-receipt__title")).toHaveText("5 of 7 added");
  await expect(page.locator(".aui-outcome__row")).toHaveText([/Starter strip.*Not in the price list/, /Coil nails.*No answer from the server/]);
  await page.getByRole("button", { name: "Try these 2 again" }).click();
  await expect(page.locator(".aui-receipt")).toContainText("7 items added");
  await expect(page.locator(".aui-receipt")).toContainText("Order #1042 now has 21 items.");
  const sent = await page.evaluate(() => (window as any).sent);
  expect(sent.map((x: { selected: string[]; retry?: true }) => [x.selected.length, x.retry ?? false])).toEqual([[7, false], [2, true]]);
  expect(sent[1].selected).toEqual(["starter", "nails"]);
});

test("searches, then Select all: only the rows it shows are ticked, and the count is right", async ({ page }) => {
  await start(page, { ...ORDER, items: ITEMS.map((x) => ({ ...x, checked: x.id === "nails" })) });
  await expect(count(page)).toHaveText("1 selected");
  await page.getByRole("searchbox").fill("ridge");
  await expect(page.locator(".aui-checklist__label")).toHaveText(["Ridge cap shingles", "Ridge vent"]);
  await page.getByRole("checkbox", { name: "Select the 2 shown" }).check();
  await expect(count(page)).toHaveText("3 selected");
  await page.getByRole("button", { name: "Clear the search" }).click();
  // The three are on different pages: "3 selected" shows only them, to check before sending.
  await count(page).click();
  const on = () => page.locator(".aui-checklist__list input:checked").evaluateAll((els) => els.map((el) => (el as HTMLInputElement).value));
  expect(await on()).toEqual(["ridge-cap", "nails", "vent"]);
  await expect(page.locator(".aui-checklist__label")).toHaveCount(3);
  await count(page).click();
  expect(await page.getByRole("checkbox", { name: "Select all" }).evaluate((el) => (el as HTMLInputElement).indeterminate)).toBe(true);
  await submit(page).click();
  expect((await calls(page)).map(([k, d]) => [k, d.selected])).toEqual([["onSubmit", ["ridge-cap", "nails", "vent"]]]);
});

test("by keyboard: search, tick with Space, fill a value and send with Enter; the focus ends on the receipt", async ({ page, browserName }) => {
  const key = tabKey(browserName);
  await start(page, { ...STOCK, items: STOCK.items.slice(1) });
  await page.getByRole("checkbox", { name: /Lids/ }).focus();
  await page.keyboard.press(key);
  await expect(page.getByRole("spinbutton", { name: "Quantity, Lids" })).toBeFocused();
  expect(await ring(page)).toBe(true);
  // Nothing in it yet: it stays, and says so at the field.
  await page.keyboard.press("Enter");
  await expect(page.getByText("Enter a number, or untick it.")).toBeVisible();
  await expect(page.getByRole("spinbutton", { name: "Quantity, Lids" })).toBeFocused();
  await page.keyboard.type("25");
  await page.keyboard.press(key);
  await expect(page.getByRole("checkbox", { name: /Filters/ })).toBeFocused();
  await page.keyboard.press("Space");
  await expect(count(page)).toHaveText("2 selected");
  await page.keyboard.press("Space");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-receipt")).toBeFocused();
  expect((await calls(page)).map(([k, d]) => [k, d.selected, d.values])).toEqual([["onSubmit", ["b"], { b: 25 }]]);
});

test("in the chat (412 px) it stays under 450 px on every page, nothing scrolls in the card, and the buttons stay where they are", async ({ page }) => {
  await start(page);
  expect(await cutOff(page, 412)).toEqual([]);
  expect(await height(page)).toBeLessThanOrEqual(450);
  await expect(page.getByRole("button", { name: /Show all/ })).toHaveCount(0);
  const at = (await submit(page).boundingBox())!.y;
  await page.locator(".aui-pager__next").click();
  await expect(page.locator(".aui-checklist__rows .aui-pager [role=status]")).toHaveText("6–9 of 9");
  expect(await height(page)).toBeLessThanOrEqual(450);
  expect(Math.abs((await submit(page).boundingBox())!.y - at), "a short last page").toBeLessThan(1);
  expect(await innerScroll(page)).toEqual([]);
  await expect(submit(page)).toBeInViewport();
  await submit(page).click();
  expect(await page.locator(".aui-receipt").evaluate((el) => el.getBoundingClientRect().height)).toBeLessThanOrEqual(80);
});

for (const dir of ["ltr", "rtl"] as const) {
  test(`every width, ${dir}: nothing is cut off or sticks out, also with a problem at a field`, async ({ page }) => {
    for (const data of [ORDER, STOCK]) {
      await start(page, data, { dir, size: "auto" });
      if (data === STOCK) await submit(page).click();
      for (const width of [280, 320, 375, 412, 552, 720]) expect(await cutOff(page, width), `${data.title} ${width}px`).toEqual([]);
    }
  });
}

test.describe("with a finger", () => {
  test.use(PHONE);
  test("everything to press is 44 px", async ({ page }) => {
    for (const data of [ORDER, STOCK]) {
      await start(page, data);
      // A box is ticked by its whole row.
      expect((await tooSmall(page)).filter((x) => !x.startsWith("aui-check__box")), data.title).toEqual([]);
      const rows = await page.locator(".aui-checklist__check").evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
      expect(Math.min(...rows), data.title).toBeGreaterThanOrEqual(44);
    }
  });
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: the rows, a problem at a field, partly done, and the receipt`, async ({ page }) => {
    const theme = { motion: "none", mode };
    const dark = () => page.evaluate((m) => { document.body.style.background = m === "dark" ? "#111" : ""; }, mode);
    await start(page, ORDER, { theme });
    await dark();
    expect(await axe(page)).toEqual([]);
    await page.evaluate(() => (window as any).handle.update({ onSubmit: () => ({ status: "partial", done: 6, total: 7, failed: [{ id: "nails", reason: "No answer" }] }) }));
    await submit(page).click();
    await expect(page.locator(".aui-outcome__row")).toHaveCount(1);
    expect(await axe(page)).toEqual([]);
    await start(page, STOCK, { theme });
    await dark();
    await submit(page).click();
    await expect(page.locator(".aui-field__error")).toHaveCount(1);
    expect(await axe(page)).toEqual([]);
    await page.evaluate(() => (window as any).handle.update({ answer: { selected: ["a"] } }));
    await expect(page.locator(".aui-receipt")).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });
}
