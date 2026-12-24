// AskUserQuestion in a browser: the keyboard, what a real radio group and a real click do, the height while the question
// types in, every width, a phone, RTL, high contrast, axe.
import { expect, test, type Page } from "@playwright/test";
import { axe, calls, cutOff, innerScroll, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const row = (page: Page, name: string) => page.locator(".aui-ask__option").filter({ hasText: name });
const question = (page: Page) => page.locator(".aui-ask__question");
const next = (page: Page) => page.locator(".aui-ask__next");

test("by keyboard: arrows move and choose nothing, Space chooses and goes on, Enter sends once", async ({ page, browserName }) => {
  await open(page, "AskUserQuestion", {}, { on: ["onSubmit"] });
  await page.keyboard.press(tabKey(browserName)); // the cross
  await page.keyboard.press(tabKey(browserName));
  const input = (name: string) => row(page, name).locator("input");
  await expect(input("Last 7 days")).toBeFocused();
  expect(await ring(page)).toBe(true);
  await page.keyboard.press("ArrowDown");
  await expect(input("This month")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(250);
  await expect(question(page)).toHaveText("Which period should the report cover?");
  await expect(page.locator("[data-on]")).toHaveCount(0);
  await page.keyboard.press("Space");
  await expect(question(page)).toHaveText("How should I split the revenue?");
  await page.keyboard.press("1");
  await page.keyboard.press("3");
  await expect(page.locator("[data-on]")).toHaveCount(2);
  await page.keyboard.press("Enter");
  await page.keyboard.press("4");
  await page.keyboard.type("A map, 2 pages");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-ask__done")).toBeFocused();
  expect(await calls(page)).toEqual([["onSubmit", { answers: [
    { header: "Period", selected: ["This month"] }, { header: "Split", selected: ["By plan", "By account owner"] }, { header: "Format", selected: [], otherText: "A map, 2 pages" },
  ] }]]);
});

test("by mouse: a click anywhere on a row chooses it, and after Back the same row goes on again", async ({ page }) => {
  await open(page, "AskUserQuestion");
  await row(page, "This month").click({ position: { x: 8, y: 8 } });
  await expect(question(page)).toHaveText("How should I split the revenue?");
  await page.locator(".aui-ask__back").click();
  await expect(row(page, "This month").locator("input")).toBeChecked();
  await row(page, "This month").click();
  await expect(question(page)).toHaveText("How should I split the revenue?");
  await row(page, "By plan").click();
  await row(page, "By plan").click();
  await expect(next(page)).toBeDisabled();
});

test("a click on the Other row, also on its number, goes to its field", async ({ page }) => {
  await open(page, "AskUserQuestion");
  await row(page, "Other").locator(".aui-ask__number").click();
  await expect(page.getByRole("textbox", { name: "Other" })).toBeFocused();
});

test("the question types in without moving anything, and then the options can be used", async ({ page }) => {
  await open(page, "AskUserQuestion", { theme: { motion: "auto" } });
  const height = () => page.locator(".aui-ask__card").evaluate((el) => el.getBoundingClientRect().height);
  await expect(page.locator(".aui-ask__list[data-waiting]")).toHaveCount(1);
  const before = await height();
  await expect(page.locator(".aui-ask__list[data-waiting]")).toHaveCount(0);
  expect(await height()).toBe(before);
  await expect(question(page)).toHaveText("Which period should the report cover?");
});

test("every width: nothing cut off, nothing scrolls in the card", async ({ page }) => {
  await open(page, "AskUserQuestion");
  for (const width of [280, 320, 412, 552, 720]) {
    expect(await cutOff(page, width), `${width}px`).toEqual([]);
    expect(await innerScroll(page), `${width}px`).toEqual([]);
  }
});

test.describe("on a phone", () => {
  test.use(PHONE);
  test("everything is big enough for a finger, and a tap goes through the questions", async ({ page }) => {
    await open(page, "AskUserQuestion", {}, { on: ["onSubmit"] });
    expect(await tooSmall(page)).toEqual([]);
    expect(await page.getByRole("textbox").evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
    await row(page, "Last 7 days").tap();
    await expect(question(page)).toHaveText("How should I split the revenue?");
    expect(await tooSmall(page)).toEqual([]);
    await page.locator(".aui-ask__skip").tap();
    await row(page, "A chart").tap();
    await next(page).tap();
    expect(await calls(page)).toEqual([["onSubmit", { answers: [{ header: "Period", selected: ["Last 7 days"] }, { header: "Split", skipped: true }, { header: "Format", selected: ["A chart"] }] }]]);
  });
});

test("a question in Hebrew reads from the right, on a page that doesn't say so", async ({ page }) => {
  await open(page, "AskUserQuestion", { data: { questions: [{ question: "איזו תקופה?", header: "תקופה", options: [{ label: "שבוע" }, { label: "חודש" }] }] } });
  const x = (sel: string) => row(page, "שבוע").locator(sel).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-ask__name")).toBeGreaterThan(await x(".aui-ask__number"));
});

test("high contrast: a chosen row doesn't look like the others", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "AskUserQuestion", { data: { questions: [{ question: "Which?", multiSelect: true, options: [{ label: "First" }, { label: "Second" }] }] } });
  await row(page, "First").click();
  const width = (name: string) => row(page, name).evaluate((el) => parseFloat(getComputedStyle(el).borderBottomWidth));
  test.skip(!(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)), "this browser doesn't emulate it");
  expect(await width("First")).toBeGreaterThan((await width("Second")) + 1);
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: every page, chosen, failed, answered, skipped, loading, empty and error`, async ({ page }) => {
    const props = { theme: { mode, motion: "none" } };
    for (const example of ["default", "loading", "empty", "error"]) {
      await open(page, "AskUserQuestion", props, { example });
      expect(await axe(page), example).toEqual([]);
    }
    for (const answer of [{ answers: [{ header: "Period", selected: ["This month"] }, { header: "Split", skipped: true }] }, { cancelled: true }]) {
      await open(page, "AskUserQuestion", { ...props, answer });
      expect(await axe(page), JSON.stringify(answer)).toEqual([]);
    }
    await open(page, "AskUserQuestion", props);
    await page.evaluate(() => (window as any).handle.update({ onSubmit: () => Promise.reject(new Error("Nobody is listening")) }));
    await row(page, "This month").click();
    await row(page, "By plan").click();
    expect(await axe(page), "several, chosen").toEqual([]);
    await next(page).click();
    await row(page, "Both").click();
    await next(page).press("Enter"); // a click doesn't focus a button in Safari
    await expect(page.getByText("Nobody is listening")).toBeVisible();
    await expect(page.locator(".aui-ask__error")).toBeFocused();
    expect(await axe(page), "failed").toEqual([]);
  });
}
