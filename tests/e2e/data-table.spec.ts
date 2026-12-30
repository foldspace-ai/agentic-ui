// DataTable in a browser: sorting and paging by keyboard, all rows in a chat, columns that don't fit, the CSV file, a phone,
// RTL, light and dark.
import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import { innerScroll, axe, cutOff, open, PHONE, ring, tabKey, tooSmall } from "./records.ts";

const LINK = { label: "All invoices", href: "/invoices" };
const TYPES = ["text", "date", "currency", "status", "number", "text", "text", "number", "date", "currency", "status", "text"];
/** A table with n columns of every type, the first one with a long name in it. */
const wide = (page: Page, n: number, rows = 8, more: object = {}) => page.evaluate(({ TYPES, n, rows, more }) => {
  const columns = TYPES.slice(0, n).map((type, i) => ({ id: `c${i}`, label: `Column ${i + 1}`, type }));
  const row = { c0: "A customer with a really long name, Inc.", c1: "2026-11-02", c2: 38250, c3: "Overdue", c4: 1200, c5: "EMEA", c6: "Paid in two parts, the second after delivery", c7: 3, c8: "2026-12-01", c9: 99.5, c10: "Sent", c11: "Last" };
  (window as any).handle.update({ data: { title: "Invoices", columns, rows: Array.from({ length: rows }, (_, i) => ({ ...row, c4: 1200 - i })), ...more } });
}, { TYPES, n, rows, more });

test("keyboard: Tab goes search, headers, pager, link; Enter sorts, and Next keeps the focus up to the last page", async ({ page, browserName }) => {
  await open(page, "DataTable", { size: "full" });
  await page.evaluate((link) => { const h = (window as any).handle; h.update({ data: { ...h.props.data, link } }); }, LINK);
  const sorts = page.locator("thead button"), next = page.getByRole("button", { name: "Next page" });
  for (const target of [page.getByRole("searchbox"), sorts.nth(0), sorts.nth(1), sorts.nth(2), sorts.nth(3), page.getByRole("button", { name: "Previous page" }), next, page.locator(".aui-table__link")]) {
    await page.keyboard.press(tabKey(browserName));
    await expect(target).toBeFocused();
    expect(await ring(page)).toBe(true);
  }
  await next.focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Enter");
  await expect(page.locator(".aui-table__pager")).toHaveText("21–23 of 23");
  await expect(next).toBeFocused();
  await sorts.nth(2).focus();
  await page.keyboard.press("Enter");
  await expect(sorts.nth(2)).toBeFocused();
  await expect(page.locator("tbody tr").first()).toContainText("$38,250");
  await expect(page.locator("th").nth(2)).toHaveAttribute("aria-sort", "descending");
});

test("the pager stays in its place on a short last page", async ({ page }) => {
  await open(page, "DataTable", { size: "full" });
  const next = page.getByRole("button", { name: "Next page" });
  const before = await next.boundingBox();
  for (let i = 0; i < 4; i++) await next.click();
  await expect(page.locator(".aui-table__pager")).toHaveText("21–23 of 23");
  expect(await next.boundingBox()).toEqual(before);
});

test("a chat: 12 columns and 200 rows are all there to reach, a page at a time, with the names in view", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 460, height: 740 });
  await open(page, "DataTable", { size: "compact" });
  await wide(page, 12, 200);
  await cutOff(page, 412);
  expect((await page.locator(".aui-table__card").boundingBox())!.height).toBeLessThanOrEqual(450);
  await expect(page.locator("tbody tr")).toHaveCount(5);
  // Five on a page, with arrows to the other 195: no "Show all", and nothing that scrolls up and down in the card.
  await expect(page.getByRole("button", { name: /Show all/ })).toHaveCount(0);
  await expect(page.locator(".aui-table__footer [role=status]")).toHaveText("1–5 of 200");
  await page.locator(".aui-pager__next").click();
  await expect(page.locator(".aui-table__footer [role=status]")).toHaveText("6–10 of 200");
  await expect(page.locator("tbody tr")).toHaveCount(5);
  expect((await page.locator(".aui-table__card").boundingBox())!.height).toBeLessThanOrEqual(450);
  expect(await innerScroll(page)).toEqual([]);
  const list = page.locator(".aui-table__scroll");
  const last = page.locator("tbody tr").last().locator("td").last();
  await last.scrollIntoViewIfNeeded();
  await expect(last).toBeInViewport();
  const box = (await list.boundingBox())!, head = (await page.locator("thead th").last().boundingBox())!, name = (await page.locator("tbody tr").last().locator("td").first().boundingBox())!;
  expect(Math.abs(head.y - box.y), "the headers stay").toBeLessThanOrEqual(1);
  expect(Math.abs(name.x - box.x), "the row's name stays").toBeLessThanOrEqual(1);
  expect((await last.boundingBox())!.x, "and isn't over the last column").toBeGreaterThanOrEqual(name.x + name.width - 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
  // By keyboard too: a header that is off to the side comes into view, beside the names.
  await page.locator("thead button").first().focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press(tabKey(browserName));
  await expect(page.locator("thead button").nth(6)).toBeFocused();
  const seventh = (await page.locator("thead th").nth(6).boundingBox())!;
  expect(seventh.x).toBeGreaterThanOrEqual(name.x + name.width - 1);
  expect(seventh.x + seventh.width).toBeLessThanOrEqual(box.x + box.width + 1);
});

test("search in a chat: the card keeps its height with many rows, few and none; Escape and the button empty it", async ({ page }) => {
  await page.setViewportSize({ width: 460, height: 740 });
  await open(page, "DataTable", { size: "compact" });
  await cutOff(page, 412);
  const card = page.locator(".aui-table__card"), box = page.getByRole("searchbox"), height = async () => Math.round((await card.boundingBox())!.height);
  const before = await height();
  expect(before).toBeLessThanOrEqual(450);
  await box.click();
  for (const words of ["overdue", "northwind", "zzz"]) {
    await box.fill(words);
    await expect(box).toBeFocused();
    expect(Math.abs(await height() - before), words).toBeLessThanOrEqual(words === "zzz" ? 60 : 30);
    expect(await height(), words).toBeLessThanOrEqual(450);
    expect(await innerScroll(page)).toEqual([]);
    expect(await axe(page), words).toEqual([]);
  }
  await page.getByRole("button", { name: "Clear the search" }).last().click();
  await expect(box).toBeFocused();
  await expect(page.locator(".aui-table__footer [role=status]")).toHaveText("1–5 of 23");
  await box.fill("northwind");
  await expect(page.locator("tbody tr:not([aria-hidden])")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(box).toHaveValue("");
  await expect(page.locator("tbody tr:not([aria-hidden])")).toHaveCount(5);
});

test("a chat: a long text stops after two lines with its whole text on hover, so a wider font doesn't make the card too high", async ({ page }) => {
  await page.setViewportSize({ width: 460, height: 740 });
  await open(page, "DataTable", { size: "compact" });
  for (const spacing of ["0", ".06em"]) { // about as wide as the fonts of Linux
    await page.addStyleTag({ content: `.aui { letter-spacing: ${spacing} !important; }` });
    await wide(page, 12, 200);
    await cutOff(page, 412);
    expect((await page.locator(".aui-table__card").boundingBox())!.height, spacing).toBeLessThanOrEqual(450);
    const name = page.locator("tbody .aui-table__text").first();
    expect(await name.evaluate((el) => Math.round(el.clientHeight / parseFloat(getComputedStyle(el).lineHeight))), spacing).toBe(2);
    await expect(name).toHaveText("A customer with a really long name, Inc."); // a screen reader has all of it
    await expect(name).toHaveAttribute("title", "A customer with a really long name, Inc.");
  }
  await page.evaluate(() => (window as any).handle.update({ size: "full" }));
  const name = page.locator("tbody .aui-table__text").first();
  expect(await name.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
  await expect(name).not.toHaveAttribute("title");
});

test("columns that fit fill the card, the others scroll in it; no text is cut", async ({ page }) => {
  await open(page, "DataTable", { size: "full" });
  const scrolls = () => page.locator(".aui-table__scroll").evaluate((el) => el.scrollWidth > el.clientWidth + 1);
  for (const [n, width, over] of [[3, 320, false], [4, 412, false], [5, 412, true], [6, 720, false], [12, 720, true]] as const) {
    await wide(page, n);
    const out = await cutOff(page, width);
    expect(await scrolls(), `${n} columns, ${width}px`).toBe(over);
    if (!over) expect(out, `${n} columns, ${width}px`).toEqual([]);
    expect(await page.locator("td, th").evaluateAll((all) => all.filter((el) => [el, ...el.querySelectorAll("*")].some((x) => !x.closest(".aui-sr, svg") && x.scrollWidth > x.clientWidth + 1 && x.clientWidth > 0 && getComputedStyle(x).overflowX !== "visible")).map((el) => el.textContent)), `${n} columns, ${width}px`).toEqual([]);
  }
});

test("columns that scroll with nothing to press in them: the table takes the focus, and the arrows scroll it", async ({ page, browserName }) => {
  await page.setViewportSize({ width: 412, height: 740 });
  await open(page, "DataTable");
  await page.evaluate(() => {
    const columns = Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, label: `Column ${i + 1}`, sortable: false }));
    (window as any).handle.update({ data: { title: "T", columns, rows: [{ c0: "A" }, { c0: "B" }] } });
  });
  await page.keyboard.press(tabKey(browserName));
  if (browserName === "firefox") await page.keyboard.press("Tab"); // it stops on every scroller first
  await expect(page.getByRole("table")).toBeFocused();
  expect(await ring(page)).toBe(true);
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    expect(await page.locator(".aui-table__scroll").evaluate((el) => el.scrollLeft)).toBeGreaterThan(40);
  }).toPass({ intervals: [300], timeout: 10_000 });
});

test("the CSV file: every row and column, in the order on the screen", async ({ page }) => {
  await open(page, "DataTable");
  await page.evaluate(() => { const h = (window as any).handle; h.update({ data: { ...h.props.data, csv: { filename: "invoices" } } }); });
  await page.getByRole("button", { name: "Amount" }).click();
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download CSV" }).click()]);
  expect(file.suggestedFilename()).toBe("invoices.csv");
  const lines = (await readFile(await file.path(), "utf8")).replace("﻿", "").trim().split("\r\n");
  expect([lines.length, lines[0], lines[1]]).toEqual([24, "Customer,Due,Amount,Status", "Northwind Health,2026-11-02,38250,Overdue"]);
});

test.describe("a phone", () => {
  test.use(PHONE);
  test("44px targets, sorting by a tap, no sideways page scroll; right to left too", async ({ page }) => {
    for (const props of [{}, { dir: "rtl", locale: "he-IL" }]) {
      await open(page, "DataTable", props);
      expect(await tooSmall(page)).toEqual([]);
      await page.locator("thead button").nth(2).tap();
      await expect(page.locator("tbody td").first()).toHaveText("Northwind Health");
      await page.locator(".aui-pager__next").tap();
      await expect(page.locator(".aui-table__footer [role=status]")).toContainText("23");
      await expect(page.locator("tbody tr")).toHaveCount(5);
      expect(await tooSmall(page), "the next page").toEqual([]);
    }
  });
});

test("right to left: the first column is on the right, and the sort arrows still point up and down", async ({ page }) => {
  const arrow = () => page.locator("th[aria-sort] .aui-icon").evaluate((el) => [getComputedStyle(el).scale, getComputedStyle(el.parentElement!).rotate]);
  await open(page, "DataTable");
  const ltr = await arrow();
  await open(page, "DataTable", { dir: "rtl", locale: "he-IL" });
  const x = (n: number) => page.locator("th").nth(n).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(0)).toBeGreaterThan(await x(1));
  expect(await arrow()).toEqual(ltr);
});

for (const mode of ["light", "dark"]) {
  test(`axe, ${mode}: ready, the next page of a wide table, loading, empty and error`, async ({ page }) => {
    for (const example of ["default", "loading", "empty", "error"]) {
      await open(page, "DataTable", { theme: { mode, motion: "none" } }, { example });
      expect(await axe(page), example).toEqual([]);
    }
    await open(page, "DataTable", { theme: { mode, motion: "none" }, size: "compact" });
    await wide(page, 12, 30, { csv: {}, link: LINK });
    await cutOff(page, 412);
    await page.locator(".aui-pager__next").click();
    expect(await axe(page), "wide, the next page").toEqual([]);
  });
}
