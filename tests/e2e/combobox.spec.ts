// Combobox in a real browser: its open list is above everything, inside the window, and looks right to a screen reader.
import { expect, test, type Page } from "@playwright/test";
import { issues } from "./forms-page.ts";
import { calls, openPart, PARTS } from "./parts-page.ts";

const code = PARTS.Combobox!.closed!.replace("P.Combobox({", "P.Combobox({ onChange: (v, how) => calls.push([v, how.other]),");
const field = (page: Page) => page.getByRole("combobox", { name: "Owner" });
/** The open list and its field, and what is on top at the list's corners. */
const where = (page: Page) => page.evaluate(() => {
  const pop = document.querySelector<HTMLElement>(".aui-combo__pop")!, input = document.querySelector<HTMLElement>(".aui-combo__input")!;
  const a = pop.getBoundingClientRect(), b = input.getBoundingClientRect();
  const onTop = [[a.left + 12, a.top + 12], [a.right - 12, a.bottom - 12]].every(([x, y]) => pop.contains(document.elementFromPoint(x!, y!)));
  return { onTop, gap: Math.round(a.top >= b.bottom ? a.top - b.bottom : b.top - a.bottom), side: a.top >= b.bottom ? "under" : "over",
    aligned: Math.abs(a.left - b.left) < 1.5 && Math.abs(a.width - b.width) < 1.5, inside: a.top >= 0 && a.bottom <= innerHeight + 0.5, height: a.height };
});

for (const mode of ["light", "dark"] as const) for (const dir of ["ltr", "rtl"] as const) {
  test(`open: no serious accessibility issue, ${mode} ${dir}`, async ({ page }) => {
    await openPart(page, code, { mode, dir });
    await field(page).click();
    await expect(page.getByRole("option")).toHaveCount(7);
    expect(await issues(page)).toEqual([]);
    expect(await where(page)).toMatchObject({ onTop: true, aligned: true, inside: true });
  });
}

test("by keyboard: typing finds, Enter picks, Escape puts it back, Tab goes on", async ({ page, browserName }) => {
  await openPart(page, code);
  await field(page).focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Marcus Reed" })).toHaveAttribute("data-active", "");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("gra");
  await page.keyboard.press("Enter");
  await expect(field(page)).toHaveValue("Grace Kim");
  await expect(page.getByRole("option")).toHaveCount(0);
  await page.keyboard.type("x");
  await expect(page.getByText("Nothing matches “Grace Kimx”.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(field(page)).toHaveValue("Grace Kim");
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(page.locator("#after")).toBeFocused();
  expect(await calls(page)).toEqual([["grace", false]]);
});

test("by mouse: a press in the list keeps the focus in the field; a click beside it closes", async ({ page }) => {
  await openPart(page, code);
  await field(page).click();
  await page.getByRole("option", { name: "Tom Alvarez" }).click();
  await expect(field(page)).toBeFocused();
  await expect(field(page)).toHaveValue("Tom Alvarez");
  await field(page).click();
  await expect(page.getByRole("option")).toHaveCount(7);
  await page.mouse.click(5, 500);
  await expect(page.getByRole("option")).toHaveCount(0);
  expect(await calls(page)).toEqual([["tom", false]]);
});

test("a card that cuts what hangs out of it doesn't cut the list, and the card keeps its height", async ({ page }) => {
  await openPart(page, code);
  const card = page.locator(".aui-card");
  await card.evaluate((el) => { el.style.overflow = "hidden"; });
  const before = (await card.boundingBox())!.height;
  await field(page).click();
  expect(await where(page)).toMatchObject({ onTop: true, side: "under", gap: 4, aligned: true });
  expect((await card.boundingBox())!.height).toBe(before);
});

test("at the bottom of the window it opens over its field, and follows it when the page scrolls", async ({ page }) => {
  await page.setViewportSize({ width: 500, height: 500 });
  await openPart(page, code);
  await page.evaluate(() => { const m = document.querySelector("main")!; m.style.paddingTop = "360px"; m.style.paddingBottom = "600px"; });
  await field(page).click();
  expect(await where(page)).toMatchObject({ onTop: true, side: "over", gap: 4, aligned: true, inside: true });
  await page.evaluate(() => scrollTo(0, 300));
  await expect.poll(async () => (await where(page)).side).toBe("under");
  expect(await where(page)).toMatchObject({ onTop: true, gap: 4, aligned: true, inside: true });
});

test("in a frame as low as the card there is no room for it: the list opens in the card, which grows", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 150 });
  await openPart(page, code);
  const before = (await page.locator(".aui-card").boundingBox())!.height;
  await field(page).click();
  expect(await where(page)).toMatchObject({ side: "under", aligned: true });
  expect((await page.locator(".aui-card").boundingBox())!.height).toBeGreaterThan(before + 100);
  await page.keyboard.press("Escape");
  expect((await page.locator(".aui-card").boundingBox())!.height).toBe(before);
});

test("the arrows scroll the list, not the page", async ({ page }) => {
  await page.setViewportSize({ width: 412, height: 420 });
  await openPart(page, `return P.Combobox({ label: "Owner", options: Array.from({ length: 40 }, (_, i) => ({ value: "v" + i, label: "Person " + i })) });`);
  await page.evaluate(() => { document.querySelector("main")!.style.paddingBottom = "900px"; });
  await field(page).focus();
  await page.keyboard.press("ArrowUp");
  const seen = () => page.evaluate(() => { const o = document.querySelector("[data-active]")!.getBoundingClientRect(), p = document.querySelector(".aui-combo__pop")!.getBoundingClientRect(); return { in: o.top >= p.top && o.bottom <= p.bottom, page: scrollY }; });
  await expect(page.getByRole("option", { name: "Person 39" })).toHaveAttribute("data-active", "");
  expect(await seen()).toEqual({ in: true, page: 0 });
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option", { name: "Person 0" })).toHaveAttribute("data-active", "");
  expect(await seen()).toEqual({ in: true, page: 0 });
});

test("a finger: the rows are 44px high and the field's text is 16px", async ({ browser, browserName, baseURL }) => {
  test.skip(browserName === "firefox", "Firefox has no phone to emulate");
  const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true }), page = await context.newPage();
  await openPart(page, code, { width: 375 });
  await field(page).tap();
  const low = await page.getByRole("option").evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().height < 44).length);
  expect([low, await field(page).evaluate((el) => getComputedStyle(el).fontSize)]).toEqual([0, "16px"]);
  await page.getByRole("option", { name: "Noah Fischer" }).tap();
  await expect(field(page)).toHaveValue("Noah Fischer");
  await context.close();
});

test("removed from the page while it is open, it leaves nothing behind", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openPart(page, code);
  await field(page).click();
  await page.evaluate(() => { document.getElementById("app")!.replaceChildren(); dispatchEvent(new Event("scroll")); dispatchEvent(new Event("resize")); });
  expect(errors).toEqual([]);
  expect(await page.locator(":popover-open").count()).toBe(0);
});
