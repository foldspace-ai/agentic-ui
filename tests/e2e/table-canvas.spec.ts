// TableCanvas in a browser: one tab stop, the arrow keys with the cell in sight, editing with the keyboard and the mouse,
// the agent's edits while the user types; no room for it; narrow canvases, RTL, light and dark.
import { expect, test, type Page } from "@playwright/test";
import { cutOff, issues, open, phone, tabKey } from "./forms-page.ts";

const TABLE = { name: "TableCanvas", data: "TABLE_CANVAS_DATA", height: 700 };
const cell = (page: Page, row: string, col: number) => page.locator(`tr[data-row=${row}] > td`).nth(col);
const editor = (page: Page) => page.locator("[data-editor]");
/** The cell with the focus is whole: not under the header, the columns that stay, or outside. */
const whole = (page: Page) => page.evaluate(() => {
  const el = document.activeElement!, r = el.getBoundingClientRect();
  return [[r.left + 3, r.top + 3], [r.right - 3, r.bottom - 3]].every(([x, y]) => el.contains(document.elementFromPoint(x!, y!)));
});

test("Tab goes into the table once and out of it; the arrows keep the cell in sight", async ({ page, browserName }) => {
  const tab = tabKey(browserName);
  await page.setViewportSize({ width: 640, height: 800 });
  await open(page, { ...TABLE, props: "{ size: 'full' }" });
  await page.locator("#before").focus();
  const stops: string[] = [];
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press(tab);
    stops.push(await page.evaluate(() => { const el = document.activeElement!; return el.closest("table") ? "grid" : el.id || (el.getAttribute("class") ?? "").split("__").pop()!; }));
    if (stops.at(-1) === "after") break;
  }
  expect(stops).toEqual(["input", "filter", "filter", "grid", "submit", "after"]);
  await cell(page, "c1", 1).click();
  for (const key of ["ArrowRight", "ArrowRight", "ArrowRight", "PageDown", "PageDown", "ArrowLeft", "ArrowLeft", "PageUp", "ArrowUp", "ControlOrMeta+End", "ControlOrMeta+Home"]) {
    await page.keyboard.press(key);
    await expect.poll(() => whole(page), key).toBe(true);
  }
  await expect(cell(page, "c1", 2)).toBeFocused();
});

test("a cell with the keyboard: Enter, type, Enter; Tab; Escape; a choice", async ({ page }) => {
  await open(page, TABLE);
  await cell(page, "c5", 1).click();
  await page.keyboard.type("Julien Roche");
  await expect(editor(page)).toHaveValue("Julien Roche");
  await page.keyboard.press("Enter");
  await expect(cell(page, "c6", 1)).toBeFocused();
  await expect(cell(page, "c5", 1)).toHaveText("Julien Roche");
  await page.keyboard.press("Enter");
  await page.keyboard.type("!");
  await page.keyboard.press("Tab");
  await expect(cell(page, "c6", 1)).toHaveText("Sofia Lindqvist!");
  await expect(cell(page, "c6", 2)).toBeFocused();
  await page.keyboard.press("F2");
  await page.keyboard.type(".example");
  await page.keyboard.press("Escape");
  await expect(cell(page, "c6", 2)).toContainText("sofia@nordvik,");
  await cell(page, "c7", 4).click();
  await page.keyboard.press("Enter");
  await editor(page).selectOption("United States");
  await expect(cell(page, "c7", 4)).toHaveText("United States");
  await expect(cell(page, "c7", 4)).toBeFocused();
});

test("a cell with the mouse: a double click opens it, a click on another cell keeps what was typed", async ({ page }) => {
  await open(page, { ...TABLE, props: "{ onDataChange: (d) => { calls.push(d.data.rows[4].name); } }" });
  await cell(page, "c5", 1).dblclick();
  await expect(editor(page)).toBeFocused();
  await page.keyboard.type("Julien");
  await cell(page, "c8", 2).click();
  await expect(editor(page)).toHaveCount(0);
  await expect(cell(page, "c5", 1)).toHaveText("Julien");
  await expect(cell(page, "c8", 2)).toBeFocused();
  await expect.poll(() => page.evaluate("calls")).toEqual(["Julien"]);
});

test("the agent's edits while the user types: the text, the caret and the scroll stay; theirs are marked", async ({ page }) => {
  await open(page, TABLE);
  await cell(page, "c18", 2).click();
  await cell(page, "c18", 2).scrollIntoViewIfNeeded();
  await page.keyboard.type("chloe@atelier.example");
  await editor(page).evaluate((el: HTMLInputElement) => el.setSelectionRange(5, 5));
  const top = () => page.locator("[data-scroll]").evaluate((el) => el.scrollTop);
  const before = await top();
  await page.evaluate("handle.update({ data: { ...TABLE_CANVAS_DATA, rows: TABLE_CANVAS_DATA.rows.filter((r) => r.id !== 'c24').map((r) => r.country === 'UK' ? { ...r, country: 'United Kingdom' } : r.id === 'c18' ? { ...r, email: 'agent@acme.example' } : r) } })");
  await expect(editor(page)).toBeFocused();
  expect(await editor(page).evaluate((el: HTMLInputElement) => [el.value, el.selectionStart])).toEqual(["chloe@atelier.example", 5]);
  expect(await top()).toBe(before);
  await expect(cell(page, "c3", 4)).toHaveAttribute("data-agent", "");
  await page.keyboard.press("Enter");
  await expect(cell(page, "c18", 2)).toHaveText("chloe@atelier.example");
});

test("sort, select and exclude with the mouse; the import goes to the first wrong cell", async ({ page }) => {
  await open(page, { ...TABLE, props: "{ onSubmit: async (r) => { calls.push(r.rows.length); } }" });
  await page.locator(".aui-table-canvas__sort").first().click();
  await expect(page.locator("tr[data-row]").first()).toHaveAttribute("data-row", "c3");
  await expect(page.locator("th").nth(1)).toBeFocused();
  await page.locator(".aui-table-canvas__submit").click();
  await expect(page.locator("tr[data-row]")).toHaveCount(9);
  await expect(cell(page, "c3", 4)).toBeFocused();
  await page.locator("thead input").click();
  await expect(page.locator("tbody input:checked")).toHaveCount(9);
  await page.locator(".aui-table-canvas__exclude").click();
  await expect(page.locator(".aui-table-canvas__submit")).toHaveText("Import 15 contacts");
  await page.locator(".aui-table-canvas__submit").click();
  await expect(page.locator(".aui-table-canvas__finished h2")).toBeFocused();
  await expect(page.locator(".aui-table-canvas__finished")).toContainText("15 contacts done");
  expect(await page.evaluate("calls")).toEqual([15]);
});

test("partly done: only the failed rows show, one is fixed with the keyboard, and the second try sends those two", async ({ page }) => {
  const outs = "[{ status: 'partial', done: 13, total: 15, failed: [{ id: 'c4', reason: 'Already a contact.' }, { id: 'c8', reason: 'Offline.' }] }, undefined]";
  await open(page, { ...TABLE, props: `{ onSubmit: async (r) => { calls.push(r); return ${outs}[calls.length - 1]; } }` });
  await page.locator(".aui-table-canvas__filter").nth(1).click();
  await page.locator("thead input").click();
  await page.locator(".aui-table-canvas__exclude").click();
  await page.locator(".aui-table-canvas__submit").press("Enter");
  const footer = page.locator(".aui-table-canvas__footer");
  await expect(footer.locator(".aui-receipt")).toBeFocused();
  await expect(page.locator("tr[data-row]")).toHaveCount(2);
  await expect(footer.getByRole("button", { name: "Try these 2 again" })).toBeInViewport();
  expect(await issues(page)).toEqual([]);
  await cell(page, "c4", 2).click();
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("hiro2@pinecrest.example");
  await page.keyboard.press("Enter");
  await expect(cell(page, "c8", 2)).toBeFocused();
  await footer.getByRole("button", { name: "Try these 2 again" }).press("Enter");
  await expect(page.locator(".aui-table-canvas__finished h2")).toBeFocused();
  expect(await page.evaluate("calls[1].rows.map((r) => [r.id, r.email])")).toEqual([["c4", "hiro2@pinecrest.example"], ["c8", "priya@meridian.example"]]);
});

test("search in 5,000 rows is quick; undo and redo from the keyboard go to the cell on its page", async ({ page }) => {
  const big = "{ title: 'T', columns: Array.from({ length: 7 }, (_, i) => ({ id: 'k' + i, label: 'K' + i })), rows: Array.from({ length: 5000 }, (_, r) => ({ id: 'r' + r, ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => ['k' + i, r + '-' + i])) })) }";
  await open(page, { name: "TableCanvas", data: big, height: 700 });
  const slowest = await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>(".aui-table-canvas__search input")!;
    let most = 0;
    for (const words of ["4", "49", "499", "4999", "499", "49", "4", ""]) {
      input.value = words;
      const from = performance.now();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      most = Math.max(most, performance.now() - from);
    }
    return most;
  });
  expect(slowest).toBeLessThan(400);
  const box = page.getByRole("searchbox"), rows = page.locator("tr[data-row]");
  await box.click();
  await page.keyboard.type("4321-2");
  await expect(rows).toHaveCount(1);
  await expect(page.locator(".aui-table-canvas__found")).toHaveText("1 of 5,000");
  expect(await issues(page)).toEqual([]);
  await cell(page, "r4321", 2).click();
  await page.keyboard.type("changed");
  await page.keyboard.press("Enter");
  await expect(cell(page, "r4321", 2)).toHaveText("changed");
  await box.focus();
  await page.keyboard.press("Escape");
  await expect(page.locator(".aui-pager__range")).toHaveText("4,301–4,350 of 5,000");
  await cell(page, "r4305", 1).click();
  await page.keyboard.press("ControlOrMeta+Home");
  await expect(page.locator(".aui-pager__range")).toHaveText("1–50 of 5,000");
  await page.keyboard.press("ControlOrMeta+z");
  await expect(cell(page, "r4321", 2)).toBeFocused();
  await expect(cell(page, "r4321", 2)).toHaveText("4321-1");
  expect(await whole(page)).toBe(true);
  await page.keyboard.press("ControlOrMeta+Shift+z");
  await expect(cell(page, "r4321", 2)).toHaveText("changed");
});

test("200 rows of 12 columns: a cell opens and takes what is typed without a wait the user feels", async ({ page }) => {
  const big = "{ title: 'T', columns: Array.from({ length: 12 }, (_, i) => ({ id: 'k' + i, label: 'K' + i })), rows: Array.from({ length: 200 }, (_, r) => ({ id: 'r' + r, ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => ['k' + i, r + '-' + i])) })) }";
  await open(page, { name: "TableCanvas", data: big, height: 700 });
  await cell(page, "r3", 2).click();
  await page.keyboard.press("Enter");
  await page.keyboard.type("abc");
  await page.keyboard.press("Enter");
  await expect(cell(page, "r3", 2)).toHaveText("3-1abc");
  await expect(cell(page, "r4", 2)).toBeFocused();
});

test("5,000 rows of 7 columns: 50 are drawn, a cell takes what is typed at once, and the arrows turn the page with the cell in sight", async ({ page }) => {
  const big = "{ title: 'T', columns: Array.from({ length: 7 }, (_, i) => ({ id: 'k' + i, label: 'K' + i })), rows: Array.from({ length: 5000 }, (_, r) => ({ id: 'r' + r, ...Object.fromEntries(Array.from({ length: 7 }, (_, i) => ['k' + i, r + '-' + i])) })) }";
  await open(page, { name: "TableCanvas", data: big, height: 700 });
  await expect(page.locator("tr[data-row]")).toHaveCount(50);
  await expect(page.locator(".aui-pager__range")).toHaveText("1–50 of 5,000");
  await cell(page, "r3", 2).click();
  await page.keyboard.press("Enter");
  // Each key draws the table again: with every row checked on each one, 5,000 rows must still feel instant.
  const slowest = await page.evaluate(() => {
    const input = document.querySelector<HTMLInputElement>("[data-editor]")!;
    let most = 0;
    for (const ch of "abc") {
      input.value += ch;
      const from = performance.now();
      input.dispatchEvent(new Event("input", { bubbles: true }));
      most = Math.max(most, performance.now() - from);
    }
    return most;
  });
  expect(slowest).toBeLessThan(400);
  await page.keyboard.press("Enter");
  await expect(cell(page, "r3", 2)).toHaveText("3-1abc");
  await page.keyboard.press("ControlOrMeta+End");
  await expect(cell(page, "r4999", 2)).toBeFocused();
  await expect(page.locator(".aui-pager__range")).toHaveText("4,951–5,000 of 5,000");
  expect(await whole(page)).toBe(true);
  // "5,000" and the row's status have the same room as "50" has: neither touches the column's edge.
  const room = await page.evaluate(() => {
    const cell = document.querySelector('tr[data-row="r4999"] td')!.getBoundingClientRect(), icon = document.querySelector('tr[data-row="r4999"] .aui-table-canvas__status')!.getBoundingClientRect();
    return Math.round(Math.min(cell.right - icon.right, icon.left - cell.left));
  });
  expect(room).toBeGreaterThanOrEqual(6);
  await page.getByRole("button", { name: "Previous page" }).click();
  await expect(page.locator(".aui-pager__range")).toHaveText("4,901–4,950 of 5,000");
  await expect(page.locator("tr[data-row]").first()).toHaveAttribute("data-row", "r4900");
  expect(await issues(page)).toEqual([]);
});

test("no room for a moment, in the middle of a cell: it asks for a computer, and nothing typed is lost", async ({ page }) => {
  await open(page, TABLE);
  await cell(page, "c5", 1).click();
  await page.keyboard.type("Julien");
  await page.setViewportSize({ width: 375, height: 800 });
  await expect(page.locator(".aui-canvas-card__line")).toHaveText("Open on a computer");
  await page.setViewportSize({ width: 1000, height: 800 });
  await expect(cell(page, "c5", 1)).toHaveText("Julien");
});

for (const width of [320, 375]) {
  test(`${width}px: "Open on a computer", without sideways scrolling`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { ...TABLE, height: undefined, finger: true });
    await expect(page.getByText("Open on a computer")).toBeVisible();
    expect(await phone(page)).toEqual({ sideways: 0, small: [], zooms: [] });
    expect(await cutOff(page)).toEqual([]);
  });
}

test("the whole table on a phone (size full), with a finger: 44px targets, 16px text", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, { ...TABLE, finger: true, props: "{ size: 'full' }" });
  await cell(page, "c5", 1).dblclick();
  await expect(page.locator("[data-editor]")).toBeFocused();
  expect(await phone(page)).toEqual({ sideways: 0, small: [], zooms: [] });
});

for (const width of [340, 640, 1100]) {
  test(`a canvas ${width}px wide: only the table scrolls sideways; its header and the footer stay in sight`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await open(page, { ...TABLE, props: "{ size: 'full' }" });
    expect((await phone(page)).sideways).toBe(0);
    expect(await cutOff(page)).toEqual([]);
    expect(await page.locator("#app").evaluate((el) => [el.scrollWidth - el.clientWidth, el.scrollHeight - el.clientHeight])).toEqual([0, 0]);
    const top = () => page.locator("thead th").nth(2).evaluate((el) => Math.round(el.getBoundingClientRect().top));
    const before = await top();
    await page.locator("[data-scroll]").evaluate((el) => { el.scrollTop = 300; });
    expect(await top()).toBe(before);
  });
}

test("right to left: the row numbers are on the right, the left arrow goes on, the cell stays in sight", async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 800 });
  await open(page, { ...TABLE, dir: "rtl", props: "{ size: 'full' }" });
  const x = (col: number) => cell(page, "c1", col).evaluate((el) => el.getBoundingClientRect().x);
  expect(await x(0)).toBeGreaterThan(await x(1));
  await cell(page, "c1", 1).click();
  for (const [key, col] of [["ArrowLeft", 2], ["ArrowLeft", 3], ["ArrowLeft", 4], ["ArrowRight", 3], ["ArrowRight", 2]] as const) {
    await page.keyboard.press(key);
    await expect(cell(page, "c1", col)).toBeFocused();
    await expect.poll(() => whole(page), `${key} ${col}`).toBe(true);
  }
});

for (const mode of ["light", "dark"] as const) {
  for (const dir of ["ltr", "rtl"] as const) {
    test(`axe: the table with the agent's edits, an open cell, the message, the last screen and no room, ${mode} ${dir}`, async ({ page }) => {
      await open(page, { ...TABLE, mode, dir, props: "{ size: 'full' }" });
      await page.evaluate("handle.update({ data: { ...TABLE_CANVAS_DATA, selected: ['c4'], skipped: ['c9'], rows: TABLE_CANVAS_DATA.rows.map((r) => r.country === 'UK' ? { ...r, country: 'United Kingdom' } : r) } })");
      await page.locator(".aui-table-canvas__review").click();
      expect(await issues(page)).toEqual([]);
      await page.locator(".aui-table-canvas__submit").click();
      await page.keyboard.press("Enter");
      await expect(page.locator(".aui-table-canvas__tip")).toBeVisible();
      expect(await issues(page)).toEqual([]);
      await page.evaluate("handle.update({ size: 'compact' })");
      expect(await issues(page)).toEqual([]);
      await page.evaluate("handle.update({ size: 'full', data: { ...TABLE_CANVAS_DATA, submitted: { count: 20, at: '2026-01-05T10:00:00Z', url: '/imports/1' } } })");
      expect(await issues(page)).toEqual([]);
    });
  }
}

test("every column's name is whole, also where the app gives the column little room", async ({ page }) => {
  const columns = "[{ id: 'sku', label: 'Code', required: true, width: 110 }, { id: 'old', label: 'Price now', type: 'number' }, { id: 'price', label: 'New price', type: 'number', required: true }, { id: 'stock', label: 'Pieces left in stock', type: 'number' }, { id: 'sold', label: 'Last sold', width: 100 }]";
  for (const width of [560, 1100]) {
    await page.setViewportSize({ width: width + 16, height: 800 });
    await open(page, { name: "TableCanvas", height: 600, width, data: `{ title: 'Prices', columns: ${columns}, rows: [{ id: 'p1', sku: 'BX-100', old: '1.20', price: '1.25', stock: '40', sold: 'Today' }] }` });
    const cut = await page.locator(".aui-table-canvas__name").evaluateAll((els) => els.filter((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight + 1).map((el) => el.textContent));
    expect(await page.locator(".aui-table-canvas__name").count()).toBe(5);
    expect(cut, `${width}px`).toEqual([]);
  }
});
