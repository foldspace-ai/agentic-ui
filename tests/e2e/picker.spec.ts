// Picker in a browser: one choice and several by keyboard, the search, where the focus goes, every width, a phone, RTL, axe.
import { expect, test, type Page } from "@playwright/test";
import { innerScroll, axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const REVIEWERS = {
  title: "Add reviewers", multiple: true, max: 2, selected: ["p1"], submitLabel: "Request review",
  other: { label: "Someone else", question: "Name or email" },
  options: ["Priya Shah", "Lee Kim", "Sam Patel", "Ana Ruiz", "Tom Becker", "Mei Lin", "Nia Okafor", "Joe Hart"].map((label, i) => ({ id: `p${i + 1}`, label, avatar: label.split(" ").map((w) => w[0]).join(""), description: "Product marketing", meta: "2 open", metaSub: "reviews" })),
};
const option = (page: Page, name: string) => page.locator(".aui-picker__option").filter({ hasText: name });

test("one choice by keyboard: arrows choose, Enter continues once, and the focus goes to the line that says so", async ({ page, browserName }) => {
  await open(page, "Picker", {}, { on: ["onSubmit"] });
  await page.keyboard.press(tabKey(browserName));
  await expect(option(page, "Team").locator("input")).toBeFocused();
  expect(await ring(page)).toBe(true);
  expect(await option(page, "Team").evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
  await page.keyboard.press("Space");
  await expect(option(page, "Team").locator("input")).toBeChecked();
  await page.keyboard.press("ArrowDown");
  await expect(option(page, "Business").locator("input")).toBeChecked();
  await expect(option(page, "Business").locator("input")).toBeFocused();
  await expect(option(page, "Team").locator("input")).not.toBeChecked();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-picker__done")).toBeFocused();
  expect(await calls(page)).toEqual([["onSubmit", { selected: ["business"], labels: ["Business"] }]]);
});

test("a click anywhere on an option chooses it, and one that is off stays off", async ({ page }) => {
  await open(page, "Picker");
  await option(page, "Starter").click({ position: { x: 20, y: 20 }, force: true });
  await expect(page.locator(".aui-picker__submit")).toBeDisabled();
  await option(page, "Enterprise").click({ position: { x: 20, y: 20 } });
  await expect(page.locator(".aui-picker__status")).toHaveText("Enterprise · Custom");
  await expect(page.locator("[data-on]")).toHaveCount(1);
});

test("several: search, arrow down, Space; the limit turns the others off and the focus stays", async ({ page, browserName }) => {
  await open(page, "Picker", { data: REVIEWERS }, { on: ["onSubmit"] });
  await page.keyboard.press(tabKey(browserName));
  await expect(page.getByRole("searchbox")).toBeFocused();
  expect(await ring(page)).toBe(true);
  await page.keyboard.type("mei");
  await expect(page.locator(".aui-picker__option:visible")).toHaveCount(1);
  await page.keyboard.press("Enter");
  expect(await calls(page)).toEqual([]);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Space");
  const mei = option(page, "Mei Lin").locator("input");
  await expect(mei).toBeChecked();
  await expect(mei).toBeFocused();
  await expect(page.locator(".aui-picker__status")).toHaveText("2 of 2 chosen");
  await page.getByRole("searchbox").fill("");
  await expect(option(page, "Lee Kim").locator("input")).toBeDisabled();
  await page.getByRole("button", { name: "Request review" }).click();
  expect(await calls(page)).toEqual([["onSubmit", { selected: ["p1", "p6"], labels: ["Priya Shah", "Mei Lin"] }]]);
});

test("100 options in a chat: four on a page with arrows, nothing scrolls in the card, the buttons stay put, and a choice is kept from page to page", async ({ page }) => {
  await page.setViewportSize({ width: 460, height: 740 });
  const data = { title: "Owner", options: Array.from({ length: 100 }, (_, i) => ({ id: `p${i}`, label: `Person ${i}`, description: "Product marketing" })) };
  await open(page, "Picker", { data, size: "compact" }, { on: ["onSubmit"] });
  await cutOff(page, 412);
  const card = page.locator(".aui-picker__card"), go = page.getByRole("button", { name: "Continue" }), range = page.locator(".aui-picker__card .aui-pager [role=status]");
  expect((await card.boundingBox())!.height).toBeLessThanOrEqual(450);
  await expect(page.locator(".aui-picker__option")).toHaveCount(4); // with a description under each name, four
  await expect(page.getByRole("button", { name: /Show all/ })).toHaveCount(0);
  await expect(range).toHaveText("1–4 of 100");
  const at = (await go.boundingBox())!.y;
  await page.locator(".aui-pager__next").click();
  await expect(range).toHaveText("5–8 of 100");
  await page.getByRole("radio", { name: "Person 6" }).focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("radio", { name: "Person 7" })).toBeChecked();
  await page.locator(".aui-pager__next").click();
  await expect(page.getByRole("radio", { name: "Person 7" })).toHaveCount(0);
  // The last page has the search's one match: the card is as tall, and the button is where it was.
  await page.getByRole("searchbox").fill("Person 99");
  await expect(page.locator(".aui-picker__option")).toHaveCount(1);
  expect(Math.abs((await go.boundingBox())!.y - at)).toBeLessThan(1);
  expect((await card.boundingBox())!.height).toBeLessThanOrEqual(450);
  expect(await innerScroll(page)).toEqual([]);
  await expect(go).toBeInViewport();
  await go.click();
  expect(await calls(page)).toEqual([["onSubmit", { selected: ["p7"], labels: ["Person 7"] }]]);
});

test("none of these, by keyboard: the field has the focus, Enter sends it once, and the focus goes to the line that says so", async ({ page }) => {
  await open(page, "Picker", { data: REVIEWERS }, { on: ["onSubmit"] });
  await page.getByRole("button", { name: "Someone else" }).focus();
  await page.keyboard.press("Enter");
  const field = page.getByRole("textbox", { name: "Name or email" });
  await expect(field).toBeFocused();
  await page.getByRole("button", { name: "Back" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Someone else" })).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter"); // empty: nothing
  await page.keyboard.type("Max Muster");
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-picker__done")).toBeFocused();
  await expect(page.locator(".aui-picker__done")).toContainText("Max Muster");
  expect(await calls(page)).toEqual([["onSubmit", { selected: [], labels: [], other: "Max Muster" }]]);
});

test("nothing is cut or sticks out from 320 to 720px: a list, tiles, long words", async ({ page }) => {
  const long = { title: "Pick", options: [{ id: "a", label: "A really long name for an option that has to wrap", badge: "Recommended", description: "Donaudampfschifffahrtsgesellschaftskapitaen and more", icon: "user", meta: "$12,400.00", metaSub: "per seat / month" }, { id: "b", label: "B", meta: "$5" }] };
  for (const data of [undefined, REVIEWERS, long, { ...long, layout: "grid" }]) {
    await open(page, "Picker", { size: "full", ...(data && { data }) });
    for (const width of [320, 374, 375, 480, 720]) expect(await cutOff(page, width), `${data?.title ?? "plans"}, ${width}px`).toEqual([]);
  }
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("44px targets, 16px in the search and the field, the buttons under the options, no sideways scroll; right to left too", async ({ page }) => {
    for (const props of [{}, { dir: "rtl", locale: "he-IL" }]) {
      await open(page, "Picker", { ...props, data: REVIEWERS });
      expect(await tooSmall(page)).toEqual([]);
      expect(await page.getByRole("searchbox").evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
      const last = (await page.locator(".aui-picker__option").last().boundingBox())!;
      expect((await page.locator(".aui-picker__submit").boundingBox())!.y).toBeGreaterThanOrEqual(last.y + last.height);
      await option(page, "Sam Patel").tap();
      await expect(page.locator(".aui-picker__status")).toHaveText("2 of 2 chosen");
      await page.locator(".aui-picker__other").tap();
      expect(await tooSmall(page), "their own answer").toEqual([]);
      expect(await page.getByRole("textbox").evaluate((el) => getComputedStyle(el).fontSize)).toBe("16px");
    }
  });
});

test("right to left: the picture is on the right, the mark on the left", async ({ page }) => {
  await open(page, "Picker", { dir: "rtl", locale: "he-IL" });
  const x = (sel: string) => option(page, "Team").locator(sel).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-picker__lead")).toBeGreaterThan(await x(".aui-picker__mark"));
});

test("high contrast: a chosen radio doesn't look like the others", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await open(page, "Picker");
  await option(page, "Team").click();
  const width = (name: string) => option(page, name).locator(".aui-picker__mark").evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth));
  test.skip(!(await page.evaluate(() => matchMedia("(forced-colors: active)").matches)), "this browser doesn't emulate it");
  expect(await width("Team")).toBeGreaterThan((await width("Business")) + 2);
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: one, several, chosen, cancelled, failed, loading, empty and error`, async ({ page }) => {
    const props = { theme: { mode, motion: "none" } };
    for (const example of ["default", "loading", "empty", "error"]) {
      await open(page, "Picker", props, { example });
      expect(await axe(page), example).toEqual([]);
    }
    for (const answer of [{ selected: ["team"] }, { cancelled: true }]) {
      await open(page, "Picker", { ...props, answer });
      expect(await axe(page), JSON.stringify(answer)).toEqual([]);
    }
    await open(page, "Picker", { ...props, data: REVIEWERS });
    await page.evaluate(() => (window as any).handle.update({ onSubmit: () => Promise.reject(new Error("Nobody is free")) }));
    await page.getByRole("button", { name: "Request review" }).press("Enter"); // a click doesn't focus a button in Safari
    await expect(page.getByText("Nobody is free")).toBeVisible();
    await expect(page.locator(".aui-picker__error")).toBeFocused();
    expect(await axe(page), "several, failed").toEqual([]);
    await page.evaluate(() => (window as any).handle.update({ size: "compact" }));
    await page.locator(".aui-pager__next").click();
    expect(await axe(page), "the next page").toEqual([]);
    await page.locator(".aui-picker__other").click();
    expect(await axe(page), "their own answer").toEqual([]);
  });
}
