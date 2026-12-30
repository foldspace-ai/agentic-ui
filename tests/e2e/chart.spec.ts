// Chart in a browser: the drawing fits its box, the readout follows the pointer, a touch and the keys, the legend and the
// donut keep the focus, a phone, right to left, light and dark.
import { expect, test, type Page } from "@playwright/test";

const LINE = `{ type: "line", title: "Revenue by month", labels: ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], format: { style: "currency" },
  series: [{ name: "2026", values: [118400, 124900, 131200, 128700, 139500, 184200] }, { name: "2025", values: [96200, 99800, 104500, 108100, 111900, 138600], compare: true }],
  footnote: "Excludes refunds", link: { label: "Open report", href: "#report" } }`;
const BARS = `{ type: "bar", stacked: true, title: "Signups by channel", labels: ["Oct 27", "Nov 3", "Nov 10", "Nov 17"],
  series: [{ name: "Organic", values: [462, 495, 521, 548] }, { name: "Paid", values: [281, 266, 302, 318] }, { name: "Referral", values: [112, 126, 131, 149] }] }`;
const DONUT = `{ type: "donut", title: "Accounts by plan", labels: ["Pro", "Business", "Starter", "Enterprise"], series: [{ name: "Accounts", values: [1046, 684, 438, 312] }] }`;

const open = async (page: Page, props: string, attrs = 'style="width:560px"') => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/tests/fixtures/frame-typing/index.html");
  await page.setContent(`<div id="app" ${attrs}></div>`);
  await page.addStyleTag({ path: "dist/agentic-ui.css" });
  await page.addScriptTag({ path: "dist/cdn/agentic-ui.js" });
  await page.evaluate(`window.chart = AgenticUI.Chart.mount(app, { locale: "en-US", ${props} }); undefined`);
};
const tip = (page: Page) => page.locator(".aui-plot__tip");
const at = (page: Page) => page.locator(".aui-plot__tip strong");

test("the drawing is as wide as its box, at any width, and follows it; no text is stretched or cut", async ({ page }) => {
  for (const data of [LINE, BARS]) {
    for (const width of [300, 560, 900]) {
      await open(page, `data: ${data}`, `style="width:${width}px"`);
      for (const w of [width, width - 40]) {
        await page.evaluate((w) => { document.getElementById("app")!.style.width = `${w}px`; }, w);
        await expect.poll(() => page.evaluate(() => {
          const plot = document.querySelector(".aui-plot")!;
          return Number(document.querySelector(".aui-plot__svg")!.getAttribute("viewBox")!.split(" ")[2]) - plot.clientWidth;
        }), `${w}px`).toBe(0);
        const out = await page.evaluate(() => {
          const box = document.querySelector(".aui-plot")!.getBoundingClientRect();
          const texts = [...document.querySelectorAll(".aui-plot__svg text")].map((t) => ({ t: t.textContent, r: t.getBoundingClientRect() }));
          const x = [...document.querySelectorAll(".aui-plot__x")].map((t) => t.getBoundingClientRect());
          return [...texts.filter(({ r }) => r.left < box.left - 2 || r.right > box.right + 2).map(({ t }) => t), ...x.filter((r, i) => i && r.left < x[i - 1]!.right + 2).map(() => "labels touch")];
        });
        expect(out, `${w}px`).toEqual([]);
      }
    }
  }
});

test("drawn once, at its real size, and the mount doesn't make the browser lay the page out", async ({ page }) => {
  await open(page, `data: ${LINE}`);
  const wrong = await page.evaluate(async (datas) => {
    const A = (window as any).AgenticUI, f = (await import("/dist/testing.js" as string)).fixtures, bad: string[] = [];
    const cases = [...datas.map((d) => ["Chart", new Function(`return (${d})`)()]), ["ReportCanvas", f.ReportCanvas.default.data], ["ReportCanvas", f.ReportCanvas.bars.data]] as [string, object][];
    for (const [name, data] of cases) for (const size of name === "Chart" ? ["full", "compact", undefined] : ["full"]) for (const width of [290, 375, 520, 560, 720, 1100]) for (const density of ["comfortable", "compact"]) {
      const el = document.body.appendChild(document.createElement("div"));
      el.style.width = `${width}px`;
      let reads = 0;
      const read = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth")!;
      Object.defineProperty(Element.prototype, "clientWidth", { configurable: true, get() { reads++; return read.get!.call(this); } });
      const handle = A[name].mount(el, { data, size, locale: "en-US", theme: { motion: "none", density } });
      Object.defineProperty(Element.prototype, "clientWidth", read);
      const svg = el.querySelector(".aui-plot__svg")!, plot = el.querySelector(".aui-plot")!;
      const first = svg.getAttribute("viewBox"), real = `0 0 ${plot.clientWidth} ${plot.clientHeight}`;
      const where = `${name}, ${size}, ${width}px, ${density}`;
      if (reads) bad.push(`${where}: measured ${reads} times while mounting`);
      if (first !== real) bad.push(`${where}: drawn at ${first}, is ${real}`);
      handle.destroy();
      el.remove();
    }
    return bad;
  }, [LINE, BARS]);
  expect(wrong).toEqual([]);
});

test("the page is no taller or wider than the card: the table for screen readers takes no room", async ({ page }) => {
  for (const data of [LINE, BARS, DONUT]) {
    for (const width of [290, 720]) {
      await open(page, `data: ${data}`, `style="width:${width}px"`);
      const over = await page.evaluate(() => {
        document.body.style.margin = "0";
        // The page's own size, not the window's: a frame as small as the card.
        const box = document.querySelector("#app")!.getBoundingClientRect();
        const ends = [...document.querySelectorAll(".aui-chart .aui-sr")].map((el) => el.getBoundingClientRect()).filter((r) => r.height > 1.5 || r.width > 1.5).length;
        document.documentElement.style.cssText = `height:${box.height}px;overflow:auto`;
        document.body.style.cssText = `margin:0;height:${box.height}px;overflow:auto`;
        return { ends, down: document.body.scrollHeight - Math.ceil(box.height), across: document.body.scrollWidth - innerWidth };
      });
      expect(over.ends, `${width}px`).toBe(0);
      expect(over.down, `${width}px`).toBeLessThanOrEqual(1);
      expect(over.across, `${width}px`).toBeLessThanOrEqual(0);
    }
  }
});

test("a finger: a key with a short name is still 44px wide", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await open(page, `data: { type: "line", title: "T", labels: ["a", "b"], series: [{ name: "A", values: [1, 2] }, { name: "B", values: [2, 3] }] }`, 'data-aui-pointer="coarse"');
  const sizes = await page.locator(".aui-plot__key").evaluateAll((all) => all.map((b) => b.getBoundingClientRect()).map((r) => Math.min(r.width, r.height)));
  expect(sizes.length).toBe(2);
  expect(Math.min(...sizes)).toBeGreaterThanOrEqual(44);
});

test("the readout is at the point under the pointer, stays inside the chart, and goes with the pointer", async ({ page }) => {
  await open(page, `data: ${LINE}`);
  const box = (await page.locator(".aui-plot").boundingBox())!;
  for (const [x, label] of [[0.12, "Jan"], [0.99, "Jun"]] as const) {
    await page.mouse.move(box.x + box.width * x, box.y + box.height / 2);
    await expect(at(page)).toHaveText(label);
    const t = (await tip(page).boundingBox())!;
    expect(t.x).toBeGreaterThanOrEqual(box.x - 1);
    expect(t.x + t.width).toBeLessThanOrEqual(box.x + box.width + 1);
  }
  await expect(tip(page)).toContainText("$184,200");
  await page.mouse.move(box.x + 10, box.y + box.height + 200);
  await expect(tip(page)).toHaveCount(0);
});

test("the keys: focus shows the latest period, arrows move, new data keeps the place and the focus, Escape puts it away", async ({ page, browserName }) => {
  await open(page, `data: ${LINE}`);
  await page.locator(".aui-chart__key").last().focus();
  await page.keyboard.press(browserName === "webkit" ? "Alt+Tab" : "Tab");
  await expect(page.locator(".aui-plot")).toBeFocused();
  await expect(at(page)).toHaveText("Jun");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(at(page)).toHaveText("Apr");
  await page.evaluate(`chart.update({ data: { ...${LINE}, title: "Revenue, updated" } })`);
  await expect(page.locator(".aui-plot")).toBeFocused();
  await expect(at(page)).toHaveText("Apr");
  await page.keyboard.press("Escape");
  await expect(tip(page)).toHaveCount(0);
});

test("a legend key and a slice keep the focus when they are pressed", async ({ page }) => {
  await open(page, `data: ${BARS}`);
  const key = page.locator(".aui-chart__key").first();
  await key.focus();
  await page.keyboard.press("Enter");
  await expect(key).toHaveAttribute("aria-pressed", "false");
  await expect(key).toBeFocused();
  await expect(page.locator(".aui-plot__bar")).toHaveCount(8);

  await open(page, `data: ${DONUT}`);
  const slice = page.locator(".aui-chart__slice").nth(1);
  await slice.focus();
  await expect(page.locator(".aui-chart__center")).toHaveText("28%Business");
  await page.keyboard.press("Space");
  await expect(slice).toHaveAttribute("aria-pressed", "true");
  await expect(slice).toBeFocused();
  await slice.blur();
  await expect(page.locator(".aui-chart__center")).toHaveText("28%Business");
});

test("the donut: the pointer on a slice of the ring shows it in the middle, a click keeps it", async ({ page }) => {
  await open(page, `data: ${DONUT}`);
  const ring = (await page.locator(".aui-chart__ring").boundingBox())!;
  // Pro is the first 42%, from the top, clockwise: 3 o'clock is in it. Enterprise ends the ring, just before the top.
  await page.mouse.move(ring.x + ring.width * 0.92, ring.y + ring.height / 2);
  await expect(page.locator(".aui-chart__center")).toHaveText("42%Pro");
  await page.mouse.move(ring.x + ring.width * 0.35, ring.y + ring.height * 0.11);
  await expect(page.locator(".aui-chart__center")).toHaveText("13%Enterprise");
  await page.mouse.down();
  await page.mouse.up();
  await page.mouse.move(ring.x - 5, ring.y + ring.height + 150);
  await expect(page.locator(".aui-chart__center")).toHaveText("13%Enterprise");
});

/** The series that are full while one is pointed at, by their place. */
const full = (page: Page) => page.locator(".aui-plot__series").evaluateAll((all) => all.flatMap((g, i) => (Number(getComputedStyle(g).opacity) > 0.9 ? [i] : [])));

test("the pointer on a bar, a part of a stack or a line's point: that series stays full, the others fade", async ({ page }) => {
  const centre = (sel: string, n: number) => page.locator(sel).nth(n).evaluate((el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2] as const; });
  for (const data of [BARS, BARS.replace("stacked: true, ", "")]) {
    await open(page, `data: ${data}`);
    for (const s of [0, 1, 2]) {
      await page.mouse.move(...await centre(".aui-plot__bar", s * 4 + 1));
      await expect(at(page)).toHaveText("Nov 3");
      expect(await full(page)).toEqual([s]);
      await expect(page.locator(".aui-plot__row--on .aui-plot__name")).toHaveText(["Organic", "Paid", "Referral"][s]!);
    }
    await page.mouse.move(2, 2);
    await expect(tip(page)).toHaveCount(0);
    expect(await full(page)).toEqual([0, 1, 2]);
  }
  await open(page, `data: ${LINE}`);
  const end = await centre(".aui-plot__end", 0);
  await page.mouse.move(end[0] - 2, end[1]);
  await expect(page.locator(".aui-plot__row--on")).toContainText("2026");
  expect((await full(page)).length).toBe(1);
});

test("the donut's readout: beside the slice under the pointer or in focus, inside the card; Escape puts it away", async ({ page }) => {
  for (const width of [290, 560]) {
    await open(page, `data: ${DONUT}`, `style="width:${width}px"`);
    const card = (await page.locator(".aui-chart__donut").boundingBox())!;
    for (let i = 0; i < 4; i++) {
      await page.locator(".aui-chart__slice").nth(i).focus();
      await expect(tip(page)).toBeVisible();
      const t = (await tip(page).boundingBox())!;
      expect(t.x, `${width}px`).toBeGreaterThanOrEqual(card.x - 1);
      expect(t.x + t.width, `${width}px`).toBeLessThanOrEqual(card.x + card.width + 1);
      const middle = (await page.locator(".aui-chart__center b").boundingBox())!;
      expect(t.y + t.height <= middle.y || t.y >= middle.y + middle.height || t.x >= middle.x + middle.width || t.x + t.width <= middle.x, `slice ${i} at ${width}px: the middle can be read`).toBe(true);
    }
    await expect(at(page)).toHaveText("Enterprise");
    await expect(tip(page)).toContainText("312");
    await page.keyboard.press("Escape");
    await expect(tip(page)).toHaveCount(0);
  }
  const ring = (await page.locator(".aui-chart__ring").boundingBox())!;
  await page.mouse.move(ring.x + ring.width * 0.92, ring.y + ring.height / 2);
  await expect(at(page)).toHaveText("Pro");
  await page.mouse.move(2, 2);
  await expect(tip(page)).toHaveCount(0);
});

test("destroyed: no listener or observer draws again", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page, `data: ${LINE}`);
  await page.evaluate(`chart.destroy(); app.style.width = "300px"; document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));`);
  await page.waitForTimeout(100);
  expect(await page.locator(".aui-plot").count()).toBe(0);
  expect(errors).toEqual([]);
});

test.describe("a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("nothing sideways, targets of 44px; a tap shows the readout, a tap elsewhere puts it away", async ({ page }) => {
    for (const data of [LINE, BARS, DONUT]) {
      await open(page, `data: ${data}, size: "compact"`, "");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      const small = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>(".aui-chart :is(a, button)")]
        .map((el) => [el.textContent, el.getBoundingClientRect().height] as const).filter(([, h]) => h < 44));
      expect(small).toEqual([]);
      if (data === DONUT) {
        const ring = (await page.locator(".aui-chart__ring").boundingBox())!;
        await page.touchscreen.tap(ring.x + ring.width * 0.92, ring.y + ring.height / 2);
        await expect(at(page)).toHaveText("Pro");
        await page.touchscreen.tap(20, 780);
        await expect(tip(page)).toHaveCount(0);
        continue;
      }
      const box = (await page.locator(".aui-plot").boundingBox())!;
      await page.touchscreen.tap(box.x + box.width - 12, box.y + 60);
      await expect(tip(page)).toBeVisible();
      await page.touchscreen.tap(box.x + 20, box.y + box.height + 200);
      await expect(tip(page)).toHaveCount(0);
    }
  });
});

test("right to left: the card mirrors, the plot runs left to right, the numbers are in the locale", async ({ page }) => {
  await open(page, `data: { ...${LINE}, icon: "chart" }, size: "full", dir: "rtl", locale: "he-IL"`);
  const m = await page.evaluate(() => {
    const box = (el: Element) => el.getBoundingClientRect();
    const x = [...document.querySelectorAll(".aui-plot__x")], plot = box(document.querySelector(".aui-plot")!);
    return {
      chip: box(document.querySelector(".aui-chart__icon")!).left, title: box(document.querySelector(".aui-chart__title")!).left,
      first: box(x[0]!).left, last: box(x.at(-1)!).left, axis: box(document.querySelector(".aui-plot__y")!).left - plot.left,
    };
  });
  expect(m.chip).toBeGreaterThan(m.title);
  expect(m.first).toBeLessThan(m.last);
  expect(m.axis).toBeGreaterThanOrEqual(-1);
  expect(m.axis).toBeLessThan(40);
  await expect(page.locator(".aui-chart__value")).toHaveText(new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(184200));
});

test("high contrast: the axis and every series stand out, and each control has an edge", async ({ page, browserName }) => {
  test.skip(browserName === "webkit", "Safari has no forced-colors mode");
  for (const colorScheme of ["dark", "light"] as const) for (const data of [LINE, BARS, DONUT]) {
    await page.emulateMedia({ forcedColors: "active", colorScheme });
    await open(page, `data: ${data}`);
    const weak = await page.evaluate(() => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
      const light = (color: string) => {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
      };
      // The palette is the browser's or the reader's: its background may be black or white.
      const probe = document.body.appendChild(document.createElement("div"));
      probe.style.backgroundColor = "Canvas";
      const paper = light(getComputedStyle(probe).backgroundColor);
      const check = (sel: string, least: number, prop: "color" | "fill" | "backgroundColor") => [...document.querySelectorAll(sel)].flatMap((el) => {
        const ink = light(getComputedStyle(el)[prop]), ratio = (Math.max(ink, paper) + 0.05) / (Math.min(ink, paper) + 0.05);
        return ratio < least ? [`${el.getAttribute("class")} "${el.textContent}" ${ratio.toFixed(2)}`] : [];
      });
      return [
        ...check(".aui-plot__svg text", 4.5, "fill"), ...check(".aui-plot__series, .aui-plot__sw, .aui-chart__arc", 3, "color"), ...check(".aui-chart__dot", 3, "backgroundColor"),
        ...[...document.querySelectorAll(".aui-chart button")].filter((b) => !parseFloat(getComputedStyle(b).borderTopWidth)).map((b) => `${b.className}: no edge`),
      ];
    });
    expect(weak, colorScheme).toEqual([]);
  }
});

for (const mode of ["light", "dark"] as const) {
  test(`${mode}: the text stands out from the card; the first series too`, async ({ page }) => {
    for (const data of [LINE, BARS, DONUT]) {
      await open(page, `data: ${data}, theme: { mode: "${mode}" }`);
      const weak = await page.evaluate(() => {
        const canvas = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
        const layers = (el: Element | null): string[] => (el ? [...layers(el.parentElement), getComputedStyle(el).backgroundColor] : ["#fff"]);
        const light = (colors: string[]) => {
          for (const c of colors) { canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); }
          const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const check = (sel: string, least: number, prop: "color" | "fill") => [...document.querySelectorAll(sel)].flatMap((el) => {
          const behind = layers(el), a = light(behind), b = light([...behind, getComputedStyle(el)[prop]]);
          const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
          return ratio < least ? [`${el.getAttribute("class")} "${el.textContent}" ${ratio.toFixed(2)}`] : [];
        });
        return [
          ...check(".aui-chart :is(h3, p, .aui-chart__value, .aui-chart__meta, .aui-plot__delta, .aui-chart__key, .aui-chart__name, .aui-chart__share, .aui-chart__amount, .aui-chart__center b, .aui-chart__center span, .aui-chart__footnote, a)", 4.5, "color"),
          ...check(".aui-plot__svg text", 4.5, "fill"), ...check(".aui-plot__series.aui-plot--s0", 3, "color"),
        ];
      });
      expect(weak).toEqual([]);
    }
  });
}
