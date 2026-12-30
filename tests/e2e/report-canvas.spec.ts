// ReportCanvas in a browser: the tabs follow the page and take the focus with them, the chart is the one Chart draws, a
// wide table scrolls by itself, narrow pages and phones, right to left, light and dark.
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const open = async (page: Page, props = "", { attrs = "", width = 900, height = 620 } = {}) => {
  await page.goto("/tests/fixtures/frame-typing/index.html");
  await page.setContent(`<body style="margin:0"><div id="scroller" style="width:${width}px;max-width:100%;height:${height}px;overflow:auto" ${attrs}><div id="app"></div></div></body>`);
  await page.addStyleTag({ path: "dist/agentic-ui.css" });
  await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
  await page.evaluate(async (more) => {
    const w = window as any;
    w.fixtures = (await import("/dist/testing.js" as string)).fixtures.ReportCanvas;
    w.data = structuredClone(w.fixtures.default.data);
    w.errors = [];
    w.addEventListener("error", (e: ErrorEvent) => w.errors.push(e.message));
    w.report = w.AgenticUI.ReportCanvas.mount(document.getElementById("app"), { data: w.data, locale: "en-US", size: "full", theme: { motion: "none" }, ...new Function(`return ({ ${more} })`)() });
  }, props);
};
const current = (page: Page) => page.locator(".aui-report__tab[aria-current=true]").textContent();
const sideways = (page: Page) => page.evaluate(() => {
  const el = document.getElementById("scroller")!;
  return el.scrollWidth - el.clientWidth;
});

test("what only screen readers get takes no room: the page ends where the report ends", async ({ page }) => {
  for (const props of ["data: w.fixtures.default.data", "data: w.fixtures.bars.data", `data: w.fixtures.default.data, size: "compact"`]) {
    for (const width of [375, 900]) {
      await open(page, props.replace("w.", "window."), { width, height: 300 });
      const over = await page.evaluate(() => {
        const s = document.getElementById("scroller")!;
        const big = [...document.querySelectorAll("#app .aui-sr")].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 1.5 || r.width > 1.5).length;
        return { big, down: s.scrollHeight - Math.max(s.clientHeight, Math.ceil(document.getElementById("app")!.getBoundingClientRect().height)) };
      });
      expect(over.big, `${props}, ${width}px`).toBe(0);
      expect(over.down, `${props}, ${width}px`).toBeLessThanOrEqual(1);
    }
  }
});

test("the chart's readout: the bar under the pointer, its series full and the others faded; by keyboard too", async ({ page }) => {
  await open(page, "data: window.fixtures.bars.data");
  await page.locator(".aui-plot").scrollIntoViewIfNeeded();
  const bar = await page.locator(".aui-plot__bar").first().evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; });
  await page.mouse.move(...bar);
  await expect(page.locator(".aui-plot__tip")).toBeVisible();
  const groups = await page.locator(".aui-plot__series").count();
  await expect(page.locator(".aui-plot__series--dim")).toHaveCount(groups > 1 ? groups - 1 : 0);
  await page.mouse.move(1, 1);
  await expect(page.locator(".aui-plot__tip")).toHaveCount(0);
  await page.locator(".aui-plot").focus();
  await page.keyboard.press("Home");
  await expect(page.locator(".aui-plot__tip")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".aui-plot__tip")).toHaveCount(0);
});

test("a tab scrolls to its section and puts the focus on its heading; scrolling moves the current tab", async ({ page }) => {
  await open(page);
  expect(await current(page)).toBe("Overview");
  await page.getByRole("button", { name: "Breakdown" }).click();
  await expect(page.locator(".aui-report__heading", { hasText: "MRR by region" })).toBeFocused();
  expect(await current(page)).toBe("Breakdown");
  const tabs = (await page.locator(".aui-report__nav").boundingBox())!, heading = (await page.locator(".aui-report__heading", { hasText: "MRR by region" }).boundingBox())!;
  expect(heading.y).toBeGreaterThanOrEqual(tabs.y + tabs.height - 1);
  await expect(page.locator(".aui-report__nav")).toHaveAttribute("data-stuck", "");
  await page.evaluate(() => {
    (document.activeElement as HTMLElement).blur();
    document.getElementById("scroller")!.scrollTop = 0;
  });
  await expect(page.locator(".aui-report__tab[aria-current=true]")).toHaveText("Overview");
  await expect(page.locator(".aui-report__nav")).not.toHaveAttribute("data-stuck", "");
});

test("an update keeps the place: the scroll, the current tab, the focus", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Breakdown" }).click();
  const top = () => page.evaluate(() => document.getElementById("scroller")!.scrollTop);
  const before = await top();
  await page.evaluate(() => (window as any).report.update({ data: { ...(window as any).data, title: "Revenue, November 2026" } }));
  await expect(page.locator(".aui-report__title")).toHaveText("Revenue, November 2026");
  expect(Math.abs((await top()) - before)).toBeLessThanOrEqual(1);
  expect(await current(page)).toBe("Breakdown");
  await expect(page.locator(".aui-report__heading", { hasText: "MRR by region" })).toBeFocused();
});

test("the chart fits its panel and reads out a point under the arrow keys; bars have the compare series beside them", async ({ page }) => {
  await open(page);
  const plot = page.locator(".aui-plot");
  const box = (await plot.boundingBox())!;
  expect(Math.round(box.height)).toBe(240);
  expect(await plot.locator("svg").first().evaluate((s) => s.getAttribute("viewBox"))).toBe(`0 0 ${Math.round(box.width)} 240`);
  await plot.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowLeft");
  await expect(page.locator(".aui-plot__tip")).toContainText("Sep");
  await expect(page.locator(".aui-plot__tip")).toContainText("$454,100");
  await page.keyboard.press("Escape");
  await expect(page.locator(".aui-plot__tip")).toBeHidden();
  await page.evaluate(() => (window as any).report.update({ data: (window as any).fixtures.bars.data }));
  const bars = await page.locator(".aui-plot__bar").evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right)]));
  expect(bars).toHaveLength(16);
  expect(bars[8]![0]).toBeGreaterThanOrEqual(bars[0]![1]!);
});

test("a table wider than the page scrolls by itself, and the keys reach it only then", async ({ page }) => {
  await open(page);
  const scroll = page.locator(".aui-report__scroll");
  await expect(scroll).not.toHaveAttribute("tabindex", "0");
  await page.evaluate(() => { document.getElementById("scroller")!.style.width = "330px"; });
  await expect(scroll).toHaveAttribute("tabindex", "0");
  expect(await sideways(page)).toBe(0);
  await scroll.focus();
  // WebKit drops a press that comes right after the focus, on any scrolling box.
  await expect.poll(async () => {
    await page.keyboard.press("ArrowRight");
    return scroll.evaluate((el) => el.scrollLeft);
  }).toBeGreaterThan(0);
});

test("from a wide page to a narrow one: nothing sideways, the numbers in 4, 2 columns, the header link keeps its name", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const [width, columns] of [[1100, 4], [700, 2], [400, 2], [320, 2]] as const) {
    await open(page, "", { width });
    expect(await sideways(page)).toBe(0);
    const tops = await page.locator(".aui-report__kpi").evaluateAll((all) => all.map((x) => Math.round(x.getBoundingClientRect().top)));
    expect(tops.filter((t) => t === tops[0])).toHaveLength(columns);
    await expect(page.getByRole("link", { name: "Open in app" })).toBeVisible();
  }
});

test.describe("a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("gets \"Open on a computer\"; the page itself, where the app asks for it, has targets of 44px", async ({ page }) => {
    await open(page, "size: undefined", { width: 375 });
    await expect(page.locator(".aui-canvas-card__line")).toHaveText("Open on a computer");
    expect(await sideways(page)).toBe(0);
    await open(page, "", { width: 375 });
    const small = await page.locator(".aui-report a, .aui-report button").evaluateAll((all) => all.map((x) => x.getBoundingClientRect()).filter((r) => r.width < 43.5 || r.height < 43.5).length);
    expect(small).toBe(0);
    expect(await sideways(page)).toBe(0);
  });
});

test("right to left: the first column is on the right, share bars fill from the right, numbers are in the locale", async ({ page }) => {
  await open(page, `locale: "ar-EG"`, { attrs: 'dir="rtl"' });
  const [head, last] = [(await page.locator(".aui-report__table thead th").first().boundingBox())!, (await page.locator(".aui-report__table thead th").last().boundingBox())!];
  expect(head.x).toBeGreaterThan(last.x);
  const gap = await page.locator(".aui-report__track").nth(1).evaluate((t) => Math.abs(t.getBoundingClientRect().right - t.firstElementChild!.getBoundingClientRect().right));
  expect(gap).toBeLessThan(1);
  expect(await page.locator(".aui-report__value").nth(1).textContent()).toBe(new Intl.NumberFormat("ar-EG").format(128));
  expect(await sideways(page)).toBe(0);
});

test("high contrast: the tabs have an edge and the share bars are filled; a page without a doctype keeps the table's color", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari has no forced-colors mode");
  await page.emulateMedia({ forcedColors: "active", colorScheme: "dark" });
  await open(page);
  expect(await page.locator(".aui-report__tab").evaluateAll((all) => all.filter((b) => !parseFloat(getComputedStyle(b).borderTopWidth)).length)).toBe(0);
  expect(await page.locator(".aui-report__fill").first().evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgb(0, 0, 0)");
  await page.emulateMedia({ forcedColors: "none" });
  await open(page, `theme: { mode: "dark", motion: "none" }`);
  expect(await page.evaluate(() => document.compatMode)).toBe("BackCompat");
  expect(await page.locator(".aui-report__row th").first().evaluate((el) => getComputedStyle(el).color === getComputedStyle(el.closest(".aui-report")!).color)).toBe(true);
});

for (const mode of ["light", "dark"] as const) {
  test(`${mode}: every text stands out from what is behind it`, async ({ page }) => {
    await open(page, `theme: { mode: "${mode}", motion: "none" }`, { height: 2400 });
    const low = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
      const layers = (el: Element | null): string[] => (el ? [...layers(el.parentElement), getComputedStyle(el).backgroundColor] : ["#fff"]);
      const light = (colors: string[]) => {
        for (const c of colors) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); }
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      const said = [...document.querySelectorAll(".aui-report__page *")].filter((el) => !el.closest("svg, .aui-sr") && [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
      return said.flatMap((el) => {
        const behind = layers(el), a = light(behind), b = light([...behind, getComputedStyle(el).color]);
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        return ratio < 4.5 ? [`${el.className || el.tagName} "${el.textContent}" ${ratio.toFixed(2)}`] : [];
      });
    });
    expect(low).toEqual([]);
  });
}

test("a column is sorted by keyboard with the focus on its header; another period keeps the focus through the loading", async ({ page }) => {
  await open(page, `data: { ...window.data, table: { ...window.data.table, csv: {} }, periods: [{ id: "m", label: "Month" }, { id: "q", label: "Quarter" }], periodId: "m" },
    onPeriodChange: ({ id }) => { window.report.update({ state: "loading" }); setTimeout(() => window.report.update({ state: "ready", data: { ...window.report.props.data, periodId: id } }), 200); }`);
  const header = page.getByRole("button", { name: "Change", exact: true }), first = page.locator(".aui-report__row th").first();
  await header.focus();
  await page.keyboard.press("Enter");
  await expect(first).toContainText("Asia Pacific");
  await expect(header).toBeFocused();
  await expect(page.getByRole("columnheader", { name: "Change" })).toHaveAttribute("aria-sort", "descending");
  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download CSV" }).click();
  expect((await file).suggestedFilename()).toBe("MRR by region.csv");
  const axe = await new AxeBuilder({ page }).include("#app").analyze();
  expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical").map((v) => v.id)).toEqual([]);
  const quarter = page.getByRole("button", { name: "Quarter" });
  await quarter.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".aui-report__state")).toBeVisible();
  await expect(quarter).toBeFocused();
  await expect(quarter).toHaveAttribute("aria-pressed", "true");
  await expect(quarter).toBeFocused();
  await page.evaluate(() => { document.getElementById("scroller")!.style.width = "530px"; });
  expect(await sideways(page)).toBe(0);
});
