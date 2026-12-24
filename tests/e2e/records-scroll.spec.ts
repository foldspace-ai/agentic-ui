// The cards that show records, where nothing in them can be pressed: what scrolls in a narrow card is still there by keyboard.
import { expect, test, type Page } from "@playwright/test";
import { axe, cutOff, open } from "./records.ts";

const rows = <T>(n: number, row: (i: number) => T) => Array.from({ length: n }, (_, i) => row(i));
const table = (columns: number, count: number) => ({
  title: "Orders", columns: rows(columns, (i) => ({ id: `c${i}`, label: `Column ${i}`, sortable: false })), rows: rows(count, (i) => ({ c0: `Order ${i}`, c1: "Some text" })),
});
const options = (n: number, count: number, more: object = {}) => ({
  title: "Laptops", items: rows(n, (i) => ({ id: `i${i}`, name: `Pro ${i}`, price: "$1,890" })), rows: rows(count, (i) => ({ label: `Row ${i}`, values: Object.fromEntries(rows(n, (k) => [`i${k}`, i < 2 ? k : 7])) })), ...more,
});
const CARDS: Record<string, object[]> = {
  Comparison: [options(2, 12), options(3, 4), options(3, 12), options(4, 4), options(3, 4, { selectable: true, items: rows(3, (i) => ({ id: `i${i}`, name: `Pro ${i}`, disabledReason: "Sold out" })) })],
  Picker: [{ title: "Owner", options: rows(40, (i) => ({ id: `${i}`, label: `Person ${i}`, description: "Product marketing" })) }],
  Timeline: [{ title: "Deal", events: rows(20, (i) => ({ id: `${i}`, kind: "comment", actor: "Dana Ortiz", action: "left a comment", at: "2026-11-20T10:00:00Z", detail: "Legal signed off." })) }],
  DataTable: [table(3, 4), table(8, 4), table(8, 40)],
  RecordsList: [{ title: "Deals", records: rows(40, (i) => ({ id: `${i}`, title: `Deal ${i}`, meta: "Acme" })) }],
  EntityCard: [{ name: "Acme", fields: rows(12, (i) => ({ label: `Field ${i}`, value: i })) }],
};

/** What scrolls in the card and has nothing in it, nor itself, that Tab can reach; and a scroller that takes the focus without a name. */
const unreachable = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>("#box .aui *")].flatMap((el) => {
  const s = getComputedStyle(el);
  const scrolls = (/auto|scroll/.test(s.overflowX) && el.scrollWidth > el.clientWidth + 1) || (/auto|scroll/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1);
  if (!scrolls) return [];
  const stops = [el, ...el.querySelectorAll<HTMLElement>("a[href], button, input, [tabindex]")].filter((x) => x.tabIndex >= 0 && !x.matches(":disabled"));
  if (!stops.length) return [`${el.className}: no way in`];
  return stops.filter((x) => x.hasAttribute("tabindex") && !x.getAttribute("aria-label") && !x.querySelector("caption")).map((x) => `${x.className}: no name`);
}));

for (const [name, all] of Object.entries(CARDS)) {
  test(`${name}: at every narrow width, on the first page and the next, the keyboard reaches what scrolls`, async ({ page }) => {
    for (const [i, data] of all.entries()) {
      await open(page, name, { data, size: "compact" });
      for (const state of ["first", "next page"]) {
        const more = page.locator(".aui-pager__next");
        if (state === "next page") {
          if (!(await more.count())) continue;
          await more.click();
        }
        for (const width of [260, 290, 320, 343, 375, 412]) {
          await cutOff(page, width);
          expect(await unreachable(page), `data ${i}, ${state}, ${width}px`).toEqual([]);
        }
        await cutOff(page, 290);
        expect(await axe(page), `data ${i}, ${state}`).toEqual([]);
      }
    }
  });
}

test("a list that had pages and has few rows now: the keyboard still reaches what scrolls sideways", async ({ page }) => {
  await open(page, "Comparison", { data: options(4, 12), size: "compact" });
  await cutOff(page, 290);
  await page.locator(".aui-pager__next").click();
  await page.evaluate((data) => (window as any).handle.update({ data }), options(4, 2));
  await expect(page.locator(".aui-pager")).toHaveCount(0);
  expect(await unreachable(page), "Comparison").toEqual([]);

  await open(page, "DataTable", { data: table(8, 40), size: "compact" });
  await cutOff(page, 290);
  await page.locator(".aui-pager__next").click();
  await page.evaluate((data) => (window as any).handle.update({ data }), table(8, 3));
  await expect(page.locator(".aui-pager")).toHaveCount(0);
  expect(await unreachable(page), "DataTable").toEqual([]);
});
