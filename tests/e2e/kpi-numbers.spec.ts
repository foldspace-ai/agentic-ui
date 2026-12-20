// KpiTiles never cuts a number: at every card width from 280 to 700 px the whole value is on one line inside its tile.
// What gives way, in this order: nothing while it fits, then the size of the numbers (16 px at least, the same in every
// tile), then the number of tiles in a row. While a number counts up nothing moves: the final value has its room from
// the first frame. (The server's first frame: next.spec.ts.)
import { expect, test, type Page } from "@playwright/test";
import { countLines } from "./lines.js";

test.beforeEach(({ page }) => page.addInitScript(countLines));

/** The room is worked out, not measured: with the safety for wide and monospace fonts it may give way this much early. */
const EARLY = 1.2;
const usd = { style: "currency", currency: "USD" }, trend = [3, 5, 4, 7];
const tile = (label: string, value: number | string, format?: object) => ({ label, value, format, trend, delta: { value: 12.4, vs: "vs Q3" } });
const CASES: Record<string, { metrics: object[]; locale?: string; dir?: "rtl"; zoom?: number }> = {
  "short values": { metrics: [tile("Deals", 23), tile("Win rate", 31.5, { style: "percent" }), tile("Days", 38), tile("Users", 1284000, { style: "compact" })] },
  "a seven-digit amount": { metrics: [tile("Open pipeline", 1284000, usd), tile("Win rate", 31.5, { style: "percent" }), tile("Deals", 23), tile("Days", 38)] },
  "long, percent and compact together": { metrics: [tile("Net result", -12840000.5, { ...usd, digits: 2 }), tile("Pipeline", 1284000, usd), tile("Margin", -112.45, { style: "percent", digits: 2 }), tile("Visits", 12840000, { style: "compact", digits: 2 })] },
  "a currency in letters (CHF)": { locale: "en-US", metrics: [tile("Umsatz", 12840000.5, { style: "currency", currency: "CHF", digits: 2 }), tile("Kosten", -1284000, { style: "currency", currency: "CHF" }), tile("Marge", 31.5, { style: "percent" }), tile("Deals", 23)] },
  "Hebrew, right to left": { locale: "he-IL", dir: "rtl", metrics: [tile("הכנסות", -12840000.5, { style: "currency", currency: "ILS", digits: 2 }), tile("צנרת", 1284000, { style: "currency", currency: "ILS" }), tile("שיעור", 31.5, { style: "percent" }), tile("עסקאות", 23)] },
  "text given as the value": { metrics: [tile("Net result", "-$12,840,000.50"), tile("Best plan", "Team"), tile("Visits", "12.8M – 13.1M"), tile("Deals", "23")] },
  "200% zoom": { zoom: 2, metrics: [tile("Net result", -12840000.5, { ...usd, digits: 2 }), tile("Pipeline", 1284000, usd), tile("Win rate", 31.5, { style: "percent" }), tile("Deals", 23)] },
};

async function open(page: Page) {
  await page.goto("/tests/fixtures/modes/");
  await page.waitForFunction(() => (window as any).ready);
  await page.evaluate(() => document.fonts.ready);
  await page.evaluate(() => {
    /** What a user sees of the numbers in one card. Lengths in the card's own px. */
    (window as any).look = (card: Element, zoom = 1) => {
      const grid = card.querySelector(".aui-kpi__grid")!, box = (r: DOMRect) => ({ l: r.left / zoom, r: r.right / zoom, t: r.top / zoom, b: r.bottom / zoom, w: r.width / zoom });
      const tiles = [...grid.children].map((t) => {
        const v = t.querySelector(".aui-kpi__value > *") as HTMLElement, range = document.createRange(), cs = getComputedStyle(v), ts = getComputedStyle(t);
        range.selectNodeContents(v);
        const pad = parseFloat(ts.paddingLeft) + parseFloat(ts.borderLeftWidth), tb = box(t.getBoundingClientRect()), vb = box(range.getBoundingClientRect());
        return {
          text: v.textContent!, size: Math.round(parseFloat(cs.fontSize) * 100) / 100, tile: tb, value: vb, inner: tb.w - 2 * pad,
          lines: (window as any).lines(range) as number,
          out: Math.max(tb.l + pad - vb.l, vb.r - (tb.r - pad)), // how far the text passes the tile's padding
          hidden: /hidden|clip/.test(cs.overflowX) && v.scrollWidth > v.clientWidth + 1,
          base: parseFloat(ts.fontSize),
        };
      });
      return { tiles, columns: new Set(tiles.map((t) => Math.round(t.tile.l))).size, width: grid.getBoundingClientRect().width / zoom, scrolls: grid.scrollWidth > grid.clientWidth + 1 || card.scrollWidth > card.clientWidth + 1 };
    };
  });
}

/** The card at every width, 280 to 700 px: one entry per width. */
const sweep = (page: Page, c: object, css = "") => page.evaluate(([c, css]) => {
  const { metrics, locale = "en-US", dir, zoom = 1 } = c as any;
  const slot = document.getElementById("slots")!.appendChild(document.createElement("div"));
  document.documentElement.style.zoom = String(zoom);
  slot.style.cssText = css;
  (window as any).AgenticUI.KpiTiles.mount(slot, { data: { title: "Numbers", metrics }, locale, dir, theme: { motion: "none" } });
  const out = [];
  for (let width = 280; width <= 700; width += 4) {
    slot.style.width = `${width}px`;
    out.push({ card: width, ...(window as any).look(slot.querySelector(".aui-kpi"), zoom) });
  }
  return out;
}, [c, css] as const);

for (const [name, c] of Object.entries(CASES)) {
  test(`${name}: the whole number shows at every width, 280 to 700 px`, async ({ page }) => {
    await open(page);
    const wrong: string[] = [];
    const sizes = new Set<number>();
    for (const w of await sweep(page, c)) {
      const say = (s: string) => wrong.push(`${w.card}px: ${s}`);
      for (const t of w.tiles) {
        if (t.hidden || t.out > 1) say(`"${t.text}" is cut: ${Math.round(t.out)}px past its tile's padding`);
        if (t.lines > 1 && /\d/.test(t.text)) say(`"${t.text}" wraps`);
        if (t.size < 16) say(`"${t.text}" is ${t.size}px`);
      }
      if (Math.max(...w.tiles.map((t: any) => t.size)) - Math.min(...w.tiles.map((t: any) => t.size)) > 0.1) say(`sizes differ: ${w.tiles.map((t: any) => t.size)}`);
      if (w.columns === 3) say("three and one");
      if (w.scrolls) say("scrolls sideways");
      sizes.add(w.tiles[0].size);

      // Nothing gives way before it has to. Four tiles: in one row when each has 132 px, else two and two, numbers at 1.72em.
      const full = w.tiles[0].base * 1.72, columns = w.width >= 4 * 132 ? 4 : 2, room = w.width / columns - 28;
      const widest = Math.max(...w.tiles.filter((t: any) => /\d/.test(t.text)).map((t: any) => t.value.w / t.size)); // in em
      if (widest * full * EARLY <= room && (w.columns !== columns || Math.abs(w.tiles[0].size - full) > 0.1)) say(`fits, yet ${w.columns} columns at ${w.tiles[0].size}px`);
      if (widest * 16 * EARLY <= room && w.columns !== columns) say(`fits at 16px, yet ${w.columns} columns for ${columns}`);
    }
    expect(wrong).toEqual([]);
    if (name.startsWith("long")) expect(sizes.size, "the sizes in between are used").toBeGreaterThan(5);
  });
}

// The room is worked out from the width of "0" in the page's own font, so a wide, narrow or monospace font holds too.
for (const font of ["Verdana, DejaVu Sans", "Times New Roman, serif", "Arial", "Menlo, DejaVu Sans Mono, monospace"]) {
  test(`in another font (${font}) no number leaves its tile`, async ({ page }) => {
    await open(page);
    const wrong = (await sweep(page, CASES["long, percent and compact together"]!, `--aui-font: ${font}`))
      .flatMap((w: any) => w.tiles.filter((t: any) => t.hidden || t.out > 13 || t.lines > 1).map((t: any) => `${w.card}px: "${t.text}" ${Math.round(t.out)}px out, ${t.lines} lines`));
    expect(wrong).toEqual([]);
  });
}

test("a number too long for any size takes a second line, and every tile its 16px", async ({ page }) => {
  await open(page);
  const metrics = [tile("Range", "$1,284,000.00 to $12,840,000.50 USD"), ...(CASES["a seven-digit amount"]!.metrics)];
  for (const w of await sweep(page, { metrics })) {
    expect(w.tiles.filter((t: any) => t.hidden || t.out > 1 || t.size !== 16), `${w.card}px`).toEqual([]);
    expect([w.columns, w.scrolls]).toEqual([1, false]);
    const range = w.tiles[0];
    if (w.card === 280) expect(range.lines, "counted as two lines").toBe(2);
    expect(range.value.b, "inside the tile").toBeLessThan(range.tile.b - 40);
  }
});

test("a value that is only words ends in … when it is too long, with the whole text as its title", async ({ page }) => {
  await open(page);
  const [w] = await sweep(page, { metrics: [tile("Status", "Not available this quarter"), tile("Deals", 23)] });
  expect([w.columns, w.tiles[0].hidden, w.tiles[0].lines]).toEqual([2, true, 1]);
  expect(w.tiles[1].size, "words don't make the numbers smaller").toBeCloseTo(w.tiles[1].base * 1.72, 1);
  await expect(page.getByTitle("Not available this quarter")).toBeVisible();
});

test("the trend lines of a row are on one height, also where one tile's change takes two lines and another's one", async ({ page }) => {
  await open(page);
  const at = (value: number, vs: string) => ({ label: "Open tickets", value, trend, delta: { value: 14.3, vs } });
  const found = await page.evaluate(([metrics]) => [300, 412, 560, 720].map((width) => {
    const slot = document.getElementById("slots")!.appendChild(document.createElement("div"));
    slot.style.width = `${width}px`;
    (window as any).AgenticUI.KpiTiles.mount(slot, { data: { title: "Support", metrics }, locale: "en-US", theme: { motion: "none" } });
    const rows = new Map<number, Set<number>>(), changes = new Set<number>();
    for (const t of slot.querySelectorAll(".aui-kpi__tile")) {
      const y = Math.round(t.getBoundingClientRect().top);
      rows.set(y, (rows.get(y) ?? new Set()).add(Math.round(t.querySelector(".aui-kpi__sparkline")!.getBoundingClientRect().bottom)));
      changes.add(Math.round(t.querySelector(".aui-kpi__row")!.getBoundingClientRect().height));
    }
    return { width, heights: [...rows.values()].map((r) => r.size), differ: changes.size > 1 };
  }), [[at(48, "vs last week"), at(22, "faster"), at(63, "vs last week")]] as const);
  expect(found.some((f) => f.differ), "at one of the widths a change takes two lines and another one").toBe(true);
  for (const f of found) expect(f.heights.every((n) => n === 1), JSON.stringify(f)).toBe(true);
});

for (const width of [300, 360, 420, 520, 640]) {
  test(`counting up in a ${width}px card: no tile or size changes, and no frame cuts a number`, async ({ page }) => {
    // On a clock the test moves, 60 frames a second: every frame is looked at, however slowly the machine draws.
    await page.clock.install({ time: 0 });
    await open(page);
    await page.clock.pauseAt(60_000);
    await page.evaluate(([c, width]) => {
      const slot = document.getElementById("slots")!.appendChild(document.createElement("div"));
      slot.style.width = `${width}px`;
      (window as any).AgenticUI.KpiTiles.mount(slot, { data: { title: "Numbers", metrics: (c as any).metrics }, locale: "en-US" });
    }, [CASES["long, percent and compact together"]!, width] as const);
    const frames: any[] = [];
    for (let ms = 0; ms < 1000; ms += 16) {
      frames.push(await page.evaluate(() => (window as any).look(document.querySelector("#slots > :last-child .aui-kpi"))));
      await page.clock.runFor(16);
    }
    expect(new Set(frames.map((f) => f.tiles[0].text)).size, "it counts").toBeGreaterThan(30);
    const last = frames.at(-1);
    expect(last.tiles[0].text).toBe("-$12,840,000.50");
    const shape = (f: any) => ({ columns: f.columns, tiles: f.tiles.map((t: any) => [t.size, Math.round(t.tile.w), Math.round(t.tile.b - t.tile.t)]) });
    expect([...new Set(frames.map((f) => JSON.stringify(shape(f))))]).toEqual([JSON.stringify(shape(last))]);
    expect(frames.flatMap((f) => f.tiles.filter((t: any) => t.hidden || t.out > 1).map((t: any) => t.text))).toEqual([]);
  });
}
