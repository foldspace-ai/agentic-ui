// Confirm's before/after rows at every card width from 280 to 500 px: the name is readable (no word is broken, at least
// READABLE px or its whole length), the values are whole, and when the two don't fit side by side the name is on top and
// the values are under it, at the same edge.
import { expect, test, type Page } from "@playwright/test";
import { countLines } from "./lines.js";

test.beforeEach(({ page }) => page.addInitScript(countLines));

const READABLE = 80;
const usd = { style: "currency", currency: "USD", digits: 2 };
const CASES: Record<string, { changes: object[]; locale?: string; dir?: "rtl"; zoom?: number }> = {
  "short names and values": { changes: [{ field: "Seats", from: 20, to: 25 }, { field: "Plan", from: "Team", to: "Business" }, { field: "Add-on", from: "Reports" }, { field: "Region", to: "EU" }] },
  "long values": { changes: [{ field: "Budget", from: 1284000000, to: 2568000000.5, format: usd }, { field: "Credit limit", from: "Not set by anyone yet", to: "Approved by finance" }, { field: "Owner", from: "alexandra.longname@example.com" }] },
  "long names": { changes: [{ field: "Subscription renewal notification recipients", from: 20, to: 25 }, { field: "Internationalization", from: "Off", to: "On" }, { field: "Monthly recurring revenue target", from: 48200, to: 96400, format: usd }] },
  "long names and long values": { changes: [{ field: "Annual infrastructure spending commitment", from: 1284000000, to: 2568000000.5, format: usd }, { field: "Administration", from: -12840000.5, to: 12840000.5, format: { ...usd, currency: "CHF" } }] },
  "Hebrew, right to left": { locale: "he-IL", dir: "rtl", changes: [{ field: "תקציב שנתי לתשתיות ותפעול", from: 1284000000, to: 2568000000.5, format: { ...usd, currency: "ILS" } }, { field: "מושבים", from: 20, to: 25 }, { field: "מסגרת אשראי", from: -12840000.5, to: 12840000.5, format: { ...usd, currency: "ILS" } }] },
};
for (const name of ["long values", "long names and long values"]) CASES[`200% zoom, ${name}`] = { ...CASES[name]!, zoom: 2 };

/** The card at every width: what a user sees of each row, in the card's own px. */
const sweep = async (page: Page, c: object) => {
  await page.goto("/tests/fixtures/modes/");
  await page.waitForFunction(() => (window as any).ready);
  return page.evaluate((c) => {
    const { changes, locale = "en-US", dir, zoom = 1 } = c as any;
    const slot = document.getElementById("slots")!.appendChild(document.createElement("div"));
    document.documentElement.style.zoom = String(zoom);
    (window as any).AgenticUI.Confirm.mount(slot, { data: { title: "Change the plan", changes }, locale, dir, theme: { motion: "none" } });
    const card = slot.querySelector(".aui-confirm")!;
    /** The lines of a text, and its outer edges. */
    const text = (node: Node, from = 0, to = node.textContent!.length) => {
      const r = document.createRange(); r.setStart(node, from); r.setEnd(node, to);
      const b = r.getBoundingClientRect();
      return { l: b.left / zoom, r: b.right / zoom, w: b.width / zoom, lines: (window as any).lines(r) as number };
    };
    const natural = (el: HTMLElement) => { const old = el.style.cssText; el.style.cssText = "position:absolute;width:max-content;max-width:none"; const w = el.getBoundingClientRect().width / zoom; el.style.cssText = old; return w; };
    const out = [];
    for (let width = 280; width <= 500; width += 4) {
      slot.style.width = `${width}px`;
      const rows = [...card.querySelectorAll<HTMLElement>(".aui-confirm__row")].map((row) => {
        const field = row.querySelector<HTMLElement>(".aui-confirm__field")!, values = row.querySelector<HTMLElement>(".aui-confirm__values")!;
        const rb = row.getBoundingClientRect(), fb = field.getBoundingClientRect(), vb = values.getBoundingClientRect(), pad = parseFloat(getComputedStyle(row).paddingLeft);
        const name = field.textContent!, node = field.firstChild!, l = rb.left / zoom + pad, r = rb.right / zoom - pad;
        const numbers = [...values.querySelectorAll("del, ins")].map((v) => { const t = [...v.childNodes].filter((n) => n.nodeType === 3).at(-1)!; return { text: t.textContent!, ...text(t) }; });
        const nt = text(node), first = values.firstElementChild!.getBoundingClientRect(); // a value, or the "Added" tag before it
        return {
          name, inner: r - l, fieldWidth: fb.width / zoom, oneLine: natural(field), valuesWidth: natural(values),
          broken: [...name.matchAll(/\S+/g)].filter((m) => text(node, m.index, m.index + m[0].length).lines > 1).map((m) => m[0]),
          stacked: vb.top >= fb.bottom - 1, overlap: vb.top < fb.bottom - 1 && Math.min(fb.right, vb.right) - Math.max(fb.left, vb.left) > 1,
          nameStart: dir === "rtl" ? r - nt.r : nt.l - l, valuesStart: dir === "rtl" ? r - first.right / zoom : first.left / zoom - l,
          numbers, out: Math.max(...numbers.map((n) => Math.max(l - n.l, n.r - r))),
        };
      });
      out.push({ card: width, rows, scrolls: card.scrollWidth > card.clientWidth + 1 || [...card.querySelectorAll(".aui-confirm__row")].some((x) => x.scrollWidth > x.clientWidth + 1) });
    }
    return out;
  }, c);
};

for (const [name, c] of Object.entries(CASES)) {
  test(`${name}: every row reads well at every width, 280 to 500 px`, async ({ page }) => {
    const problems: string[] = [];
    for (const w of await sweep(page, c)) {
      const say = (s: string) => problems.push(`${w.card}px: ${s}`);
      if (w.scrolls) say("scrolls sideways");
      for (const r of w.rows) {
        if (r.broken.length) say(`"${r.name}" breaks inside ${r.broken.join(", ")}`);
        if (r.fieldWidth < Math.min(READABLE, r.oneLine) - 1) say(`"${r.name}" has ${Math.round(r.fieldWidth)}px`);
        if (r.overlap) say(`"${r.name}" is under its values`);
        if (r.out > 1) say(`"${r.name}": a value is ${Math.round(r.out)}px outside`);
        for (const n of r.numbers) if (/\d/.test(n.text) && n.lines > 1) say(`${n.text} is on ${n.lines} lines`);
        if (r.stacked && (Math.abs(r.nameStart) > 1 || r.valuesStart > 2)) say(`"${r.name}" is stacked, but starts at ${Math.round(r.nameStart)} and its values at ${Math.round(r.valuesStart)}`);
        // Up to 320px every row is stacked, as before. Above it, only what doesn't fit (a short name counts as readable width + some).
        if (r.stacked && w.card > 340 && Math.max(r.oneLine, READABLE + 15) + 16 + r.valuesWidth <= r.inner) say(`"${r.name}" is stacked, yet it fits side by side`);
      }
    }
    expect(problems).toEqual([]);
  });
}

test("in a wide card nothing is stacked: names at the start, values at the end", async ({ page }) => {
  await page.goto("/tests/fixtures/modes/");
  await page.waitForFunction(() => (window as any).ready);
  const gaps = await page.evaluate((changes) => {
    const slot = document.getElementById("slots")!.appendChild(document.createElement("div"));
    slot.style.width = "720px";
    (window as any).AgenticUI.Confirm.mount(slot, { data: { title: "T", changes }, locale: "en-US", theme: { motion: "none" } });
    return [...slot.querySelectorAll(".aui-confirm__row")].map((row) => {
      const [r, f, v] = [row, row.children[0]!, row.children[1]!].map((e) => e.getBoundingClientRect()) as [DOMRect, DOMRect, DOMRect];
      return { start: Math.round(f.left - r.left), end: Math.round(r.right - v.right), same: v.top < f.bottom };
    });
  }, [...CASES["short names and values"]!.changes, ...CASES["long names"]!.changes, ...CASES["long names and long values"]!.changes]);
  for (const g of gaps) expect(g).toEqual({ start: 14, end: 14, same: true });
});

test("a line above what the change costs, from edge to edge, with changes and without", async ({ page }) => {
  await page.goto("/tests/fixtures/modes/");
  await page.waitForFunction(() => (window as any).ready);
  const lines = await page.evaluate(() => [[{ field: "Seats", from: 20, to: 25 }], []].map((changes) => {
    const slot = document.getElementById("slots")!.appendChild(document.createElement("div"));
    slot.style.width = "412px";
    (window as any).AgenticUI.Confirm.mount(slot, { data: { title: "Send the update", summary: "It goes out now.", impact: "312 customers get it.", changes }, locale: "en-US", theme: { motion: "none" } });
    const card = slot.querySelector(".aui-card")!.getBoundingClientRect();
    const impact = slot.querySelector<HTMLElement>(".aui-confirm__impact")!, text = impact.querySelector("span")!.getBoundingClientRect();
    // The line is the impact's own, or the bottom one of the rows above it.
    const line = [impact, impact.previousElementSibling as HTMLElement].find((el, i) => parseFloat(getComputedStyle(el)[i ? "borderBottomWidth" : "borderTopWidth"]) >= 1);
    const box = line?.getBoundingClientRect();
    return { line: !!box, edges: box ? [Math.round(box.left - card.left), Math.round(card.right - box.right)] : null, text: Math.round(text.left - card.left) };
  }));
  for (const l of lines) expect(l).toEqual({ line: true, edges: [1, 1], text: lines[0]!.text });
});
