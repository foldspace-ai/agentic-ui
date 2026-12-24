// RecordsList in a browser: its rows by keyboard and pointer, long texts, a narrow card, a phone, RTL, light and dark.
import { expect, test } from "@playwright/test";
import { innerScroll, axe, calls, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

test("keyboard: Tab goes row by row to Open all, with a ring; Enter and Space open a row the app opens itself", async ({ page, browserName }) => {
  const data = { title: "Deals", total: 9, records: [{ id: "a", title: "First" }, { id: "b", title: "Second" }] };
  await open(page, "RecordsList", { data }, { on: ["onRecordClick", "onShowAll"] });
  const rows = page.locator(".aui-records__row");
  for (const target of [rows.nth(0), rows.nth(1), page.locator(".aui-records__showAll")]) {
    await page.keyboard.press(tabKey(browserName));
    await expect(target).toBeFocused();
    expect(await ring(page)).toBe(true);
  }
  await rows.nth(1).focus();
  await page.evaluate(() => { const h = (window as any).handle; h.update({ data: { ...h.props.data, records: [{ id: "new", title: "New" }, ...h.props.data.records] } }); });
  await expect(page.locator(".aui-records__row", { hasText: "Second" })).toBeFocused(); // the same record, one row down
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  expect((await calls(page)).map(([name, d]) => [name, d.record.id])).toEqual([["onRecordClick", "b"], ["onRecordClick", "b"]]);
});

test("pointer: a row nobody stops goes to its record; a row with nowhere to go does nothing", async ({ page }) => {
  await page.route("**/deals/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>The deal</h1>" }));
  await open(page, "RecordsList", { data: { title: "Deals", records: [{ id: "a", title: "First" }, { id: "b", title: "Second", href: "/deals/b" }] } });
  await page.getByText("First").click();
  expect(page.url()).toContain("/tests/fixtures/static/");
  await page.getByText("Second").click();
  await expect(page).toHaveURL(/\/deals\/b$/);
});

test("a long title is cut with its whole text in the title attribute, and the value stays whole", async ({ page }) => {
  const long = "Export to CSV times out on every large report since the last release, also for admins";
  await open(page, "RecordsList", { data: { title: "Tickets", records: [{ id: "a", title: long, meta: long, value: 1284000, format: { style: "currency" }, status: { label: "Waiting on customer" }, href: "/a" }] } });
  for (const width of [600, 375, 320, 260]) expect(await cutOff(page, width), `${width}px`).toEqual([]);
  const title = page.locator(".aui-records__recordTitle");
  expect(await title.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true); // past its second line
  await expect(title).toHaveAttribute("title", long);
});

test("a chat with 40 records: 450px at most on every page, nothing scrolls in the card, and the link under them stays in view", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 412, height: 700 });
  await open(page, "RecordsList", {
    size: "compact", data: { title: "Deals", subtitle: "Your pipeline", total: 120, noun: "deals", allHref: "/all", records: Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, title: `Deal ${i}`, meta: "Acme", value: 10, status: { label: "Open" }, href: `/deals/${i}` })) },
  });
  const card = page.locator(".aui-records__card"), next = page.locator(".aui-pager__next");
  expect((await card.boundingBox())!.height).toBeLessThanOrEqual(450);
  await expect(page.locator(".aui-more__btn")).toHaveCount(0);
  await next.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-records__card .aui-pager [role=status]")).toHaveText("6–10 of 40");
  await expect(page.locator(".aui-records__row")).toHaveCount(5);
  await expect(next).toBeFocused();
  expect((await card.boundingBox())!.height).toBeLessThanOrEqual(450);
  expect(await innerScroll(page)).toEqual([]);
  await expect(page.locator(".aui-records__showAll")).toBeInViewport();
  await page.locator(".aui-records__row").last().focus();
  await page.keyboard.press(tabKey(browserName));
  await expect(page.locator(".aui-pager__turn").first()).toBeFocused();
  expect(await axe(page)).toEqual([]);
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("every target is 44px and nothing scrolls sideways, right to left too", async ({ page }) => {
    for (const props of [{}, { dir: "rtl", locale: "he-IL" }]) {
      await open(page, "RecordsList", props);
      await expect(page.locator(".aui-records")).toHaveAttribute("data-size", "compact");
      expect(await tooSmall(page)).toEqual([]);
    }
  });
});

test("right to left: the picture is on the right, the arrow on the left and mirrored", async ({ page }) => {
  await open(page, "RecordsList", { dir: "rtl", locale: "he-IL" });
  const x = (s: string) => page.locator(s).first().evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(".aui-records__avatar")).toBeGreaterThan(await x(".aui-records__recordTitle"));
  expect(await x(".aui-records__chevron")).toBeLessThan(await x(".aui-records__value"));
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: ready, loading, empty and error`, async ({ page }) => {
    for (const example of ["default", "loading", "empty", "error"]) {
      await open(page, "RecordsList", { theme: { mode, motion: "none" } }, { example });
      expect(await axe(page), example).toEqual([]);
    }
  });
}
