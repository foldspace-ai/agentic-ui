// Timeline in a browser: earlier events by keyboard, its links, "today" without a move, a phone, RTL, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const example = async (page: Page) => {
  await open(page, "Timeline");
  return page.evaluate(() => (window as any).handle.props.data);
};

test("keyboard: Tab reaches each link and the arrows; Enter turns the page and the focus stays on the arrow", async ({ page, browserName }) => {
  const data = await example(page);
  await open(page, "Timeline", { size: "compact", data: { ...data, visible: 5 } }, { on: ["onEventClick", "onLinkClick"], returns: false });
  const next = page.locator(".aui-pager__next"), events = page.locator(".aui-timeline__event");
  for (const target of [page.locator(".aui-timeline__filter select"), page.locator(".aui-timeline__email--open"), page.locator(".aui-timeline__open"), page.locator(".aui-pager__turn").first(), next]) {
    await page.keyboard.press(tabKey(browserName));
    await expect(target).toBeFocused();
    expect(await ring(page)).toBe(true);
  }
  await expect(events).toHaveCount(5);
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-timeline__card .aui-pager [role=status]")).toHaveText("6–10 of 11");
  await expect(events).toHaveCount(5);
  await expect(next).toBeFocused();
  await expect(page.locator(".aui-more__btn")).toHaveCount(0);
  await page.locator(".aui-pager__turn").first().click();
  await page.locator(".aui-timeline__email--open").press("Enter");
  expect((await calls(page)).map(([name, d]) => [name, d.event.id])).toEqual([["onEventClick", "ev_310"]]);
});

test("the words for today take no other space than the dates: the same events are as high next week", async ({ page }) => {
  const heights: number[] = [];
  for (const now of ["2026-11-20T14:58:00Z", "2026-11-30T14:58:00Z"]) {
    await page.clock.setFixedTime(new Date(now));
    await open(page, "Timeline");
    await expect(page.locator("h4").first()).toHaveText(heights.length ? "Nov 20" : "Today");
    heights.push((await page.locator(".aui-timeline__card").boundingBox())!.height);
  }
  expect(heights[1]).toBe(heights[0]);
});

test("a long comment, note or email subject shows whole: a phone has no title to read the rest from", async ({ page }) => {
  await open(page, "Timeline");
  await page.evaluate(() => {
    const detail = "Walked through the rollout plan and the terms. ".repeat(12).trim();
    const events = ["comment", "call", "email", "status"].map((kind, i) => ({ id: kind, kind, actor: "Sam Patel", action: "wrote", at: `2026-11-1${i}T12:00:00Z`, detail }));
    (window as any).handle.update({ data: { title: "Activity", events } });
  });
  for (const width of [320, 600]) {
    await cutOff(page, width);
    const texts = await page.locator(".aui-timeline__quote, .aui-timeline__note, .aui-timeline__subject").evaluateAll((all) => all.map((el) => [el.scrollHeight - el.clientHeight, el.clientHeight > 60]));
    expect(texts, `${width}px`).toEqual(Array(4).fill([0, true]));
  }
});

test("a narrow card puts the time under the event, and nothing is cut without its whole text", async ({ page }) => {
  await open(page, "Timeline");
  const under = () => page.evaluate(() => document.querySelector(".aui-timeline__time")!.getBoundingClientRect().top >= document.querySelector(".aui-timeline__what")!.getBoundingClientRect().bottom - 1);
  for (const [width, below] of [[600, false], [375, false], [315, false], [314, true], [260, true]] as const) {
    expect(await cutOff(page, width), `${width}px`).toEqual([]);
    expect(await under(), `${width}px`).toBe(below);
  }
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("every target is 44px and nothing scrolls sideways, right to left too", async ({ page }) => {
    for (const props of [{}, { dir: "rtl", locale: "he-IL" }]) {
      await open(page, "Timeline", props);
      await expect(page.locator(".aui-timeline")).toHaveAttribute("data-size", "compact");
      expect(await tooSmall(page)).toEqual([]);
    }
  });
});

test("right to left: the rail is on the right, the times on the left", async ({ page }) => {
  await open(page, "Timeline", { dir: "rtl", locale: "he-IL" });
  const x = (s: string) => page.locator(s).first().evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-timeline__avatar")).toBeGreaterThan(await x(".aui-timeline__what"));
  expect(await x(".aui-timeline__time")).toBeLessThan(await x(".aui-timeline__what"));
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: ready, the next page, loading, empty and error`, async ({ page }) => {
    for (const example of ["loading", "empty", "error", "default"]) {
      await open(page, "Timeline", { theme: { mode, motion: "none" } }, { example });
      expect(await axe(page), example).toEqual([]);
    }
    await page.evaluate(() => (window as any).handle.update({ size: "compact" }));
    await page.locator(".aui-pager__next").click();
    expect(await axe(page), "the next page").toEqual([]);
  });
}
