// Chart, a read-only card: the headline, lines, bars, the donut, the legend, the readout, the numbers as a table, states
// and bad data. (No layout here: sizes, the pointer and focus are tested in a browser, tests/e2e/chart.spec.ts.)
import { afterEach, describe, expect, it, vi } from "vitest";
import { Chart, validate, type ChartData, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/chart/fixtures.ts";
import { scale, smoothPath } from "../../src/primitives/plot.ts";
import { createFormat } from "../../src/core/format.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-US" };
const host = () => document.body.appendChild(document.createElement("div"));
const mount = (data: unknown, more: object = {}) => {
  const el = host();
  return { el, handle: Chart.mount(el, { data: data as ChartData, ...still, ...more }) };
};
const line = () => structuredClone(fixtures.default);
const stacked = () => structuredClone(fixtures.stacked);
const donut = () => structuredClone(fixtures.donut);
const all = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
const text = (el: Element, sel: string) => el.querySelector(sel)?.textContent ?? null;
/** false: the chart took the key. */
const key = (el: Element, k: string) => el.querySelector(".aui-plot")!.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));
/** The headline as it is read out. */
const headline = (data: unknown) => text(mount(data).el, ".aui-chart__headline .aui-sr");

afterEach(() => { document.body.innerHTML = ""; });

describe("Chart: the card", () => {
  it("has the title, the subtitle, the footnote and the link; an icon only where the data has one and there is room", () => {
    const { el } = mount(line());
    expect(text(el, ".aui-chart__title")).toBe("Revenue by month");
    expect(text(el, ".aui-chart__subtitle")).toBe("Jan to Nov 2026 · all plans");
    expect(text(el, ".aui-chart__footnote")).toBe("Excludes refunds");
    expect(el.querySelector(".aui-chart__link")!.getAttribute("href")).toBe("/reports/revenue?by=month");
    const icon = (d: ChartData, more?: object) => !!mount(d, more).el.querySelector(".aui-card__chip");
    expect([icon(line()), icon({ ...line(), icon: "users" }), icon({ ...line(), icon: "users" }, { size: "compact" }), icon(line(), { state: "loading" })]).toEqual([false, true, false, false]);
  });

  it("series and periods past the maximum are counted, not just left out", () => {
    const { el } = mount({ ...line(), series: ["A", "B", "C", "D", "E"].map((name) => ({ name, values: [1, 2, 3] })) });
    expect(all(el, ".aui-chart__key").map((k) => k.textContent)).toEqual(["A", "B", "C"]);
    expect(text(el, ".aui-chart__more")).toBe("and 2 more series");
    const long = mount({ ...line(), labels: Array.from({ length: 400 }, (_, i) => `Day ${i + 1}`) }).el;
    expect(text(long, ".aui-chart__more")).toBe("and 34 more periods");
    expect(mount(line()).el.querySelector(".aui-chart__more")).toBeNull();
  });

  it("tells the agent what it shows, and what the user picked", () => {
    const { el, handle } = mount(line());
    expect(handle.screen()).toEqual({
      component: "Chart", phase: "ready",
      text: "\"Revenue by month\" is a line chart of 2026 and 2025, from Jan to Nov. Revenue in November: $184,200, up 32.9% vs Nov 2025.",
      shown: { type: "line", series: ["2026", "2025"], from: "Jan", to: "Nov" },
    });
    click(all(el, ".aui-chart__key")[1]);
    expect(handle.screen().shown).toMatchObject({ series: ["2026"], hidden: ["2025"] });
    const ring = mount(donut());
    expect(ring.handle.screen().text).toMatch(/^"Accounts by plan" is a donut chart of Pro, Business, Starter, Enterprise and Legacy\. Paying accounts: 2,576, up 4\.8% vs October\.$/);
    expect(ring.handle.screen().selected).toBeUndefined();
    click(all(ring.el, ".aui-chart__slice")[1]);
    expect(ring.handle.screen().selected).toBe("Business");
    expect(mount({ ...line(), labels: [], series: [] }).handle.screen().text).toBe("\"Revenue by month\" has no numbers to show.");
  });

  it("the headline: the number, its change with a tone, what it is; read out as one sentence", () => {
    const { el } = mount(line());
    expect(text(el, ".aui-chart__value")).toBe("$184,200");
    expect(text(el, ".aui-chart__delta")).toBe("32.9%");
    expect(el.querySelector(".aui-chart__delta")!.getAttribute("data-tone")).toBe("good");
    expect(text(el, ".aui-chart__meta")).toBe("Revenue in November · vs Nov 2025");
    expect(headline(line())).toBe("Revenue in November: $184,200, up 32.9% vs Nov 2025");
  });

  it("a headline the data doesn't give: the last period against the compare series, or against the period before", () => {
    const d = line();
    delete d.headline;
    expect(headline(d)).toBe("Nov: $184,200, up 32.9% vs 2025");
    d.series.pop();
    expect(headline(d)).toBe("Nov: $184,200, up 6.8% vs Oct");
    const s = stacked();
    delete s.headline;
    expect(text(mount(s).el, ".aui-chart__value")).toBe("1,015"); // 548 + 318 + 149
    const p = donut();
    delete p.headline;
    expect(headline(p)).toBe("Total: 2,576");
  });

  it("good: false turns the change's tone; a fall and no change have their own", () => {
    const tone = (h: object) => mount({ ...line(), headline: h }).el.querySelector(".aui-chart__delta")!.getAttribute("data-tone");
    expect([tone({ delta: 5, good: false }), tone({ delta: -5 }), tone({ delta: -5, good: false }), tone({ delta: 0 })]).toEqual(["bad", "bad", "good", "flat"]);
  });

  it("the link click is cancelable, with the callback and the event carrying the same detail", () => {
    const onLinkClick = vi.fn((_detail: { href: string }) => false as const);
    const { el } = mount(line(), { onLinkClick });
    const heard = vi.fn();
    el.addEventListener("aui-link-click", (e) => heard((e as CustomEvent).detail));
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    el.querySelector(".aui-chart__link")!.dispatchEvent(ev);
    expect(onLinkClick.mock.calls).toEqual([[{ href: "/reports/revenue?by=month" }]]);
    expect(heard.mock.calls).toEqual([[{ href: "/reports/revenue?by=month" }]]);
    expect(ev.defaultPrevented).toBe(true);
  });

  it("is read-only: onReady once, its report is displayed; the flow events are shown and link_clicked", async () => {
    expect(Chart.def.kind).toBe("read-only");
    expect(Chart.def.reports).toEqual([{ from: "onReady", means: "displayed", result: expect.any(String) }]);
    const onReady = vi.fn(), log: string[] = [];
    const { el, handle } = mount(line(), { onReady, onTrack: (t: TrackDetail) => { log.push(`${t.event} ${t.surface}`); }, onLinkClick: () => false });
    handle.update({ data: line() });
    await tick();
    click(el.querySelector(".aui-chart__link"));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(log).toEqual(["shown card", "link_clicked card"]);
  });
});

describe("Chart: lines", () => {
  it("one line per series: the compare one dashed and under the others, the first with its area and end dot", () => {
    const { el } = mount(line());
    expect(all(el, ".aui-plot__line")).toHaveLength(2);
    expect(all(el, ".aui-plot__line")[0]!.classList.contains("aui-plot__line--cmp")).toBe(true);
    expect(all(el, ".aui-plot__area")).toHaveLength(1);
    expect(all(el, ".aui-plot__end")).toHaveLength(1);
  });

  it("the axis is short, in the format and locale; the last label always shows", () => {
    const { el } = mount(line());
    const axis = all(el, ".aui-plot__y").map((t) => t.textContent);
    expect(axis.at(-1)).toBe("$200K");
    expect(all(el, ".aui-plot__x").map((t) => t.textContent)).toContain("Nov");
    const rate = { ...line(), format: { style: "percent" }, series: [{ name: "Rate", values: line().labels.map((_, i) => 30 + i / 2) }] };
    expect(text(mount(rate, { locale: "de-DE" }).el, ".aui-plot__y")).toMatch(/^\d+(,\d+)?\s%$/);
  });

  it("is readable without color: each of several series has its own end mark, the same in the legend", () => {
    const d = line();
    d.series = ["A", "B", "C"].map((name, k) => ({ name, values: d.labels.map((_, i) => i * (k + 1)) }));
    const { el } = mount(d);
    expect(all(el, ".aui-plot__end").map((m) => m.getAttribute("data-mark"))).toEqual(["0", "1", "2"]);
    expect(new Set(all(el, ".aui-plot__end").map((m) => m.tagName + (m.getAttribute("d") ?? "").replace(/[^A-Za-z]/g, ""))).size).toBe(3);
    expect(all(el, ".aui-chart__key .aui-plot__sw").map((m) => m.getAttribute("data-mark"))).toEqual(["0", "1", "2"]);
  });

  it("one point and all-equal values draw without NaN", () => {
    for (const d of [{ ...line(), labels: ["Jan"], series: [{ name: "A", values: [5] }] }, { ...line(), series: [{ name: "A", values: line().labels.map(() => 0) }] }]) {
      for (const type of ["line", "bar"]) expect(mount({ ...d, type }).el.innerHTML).not.toMatch(/NaN|Infinity|undefined/);
    }
  });
});

describe("Chart: bars", () => {
  it("grouped: one bar per series and label; the compare series is a dashed mark over them", () => {
    const { el } = mount({ ...stacked(), stacked: false });
    expect(all(el, ".aui-plot__bar")).toHaveLength(24);
    expect(all(el, ".aui-plot__mark")).toHaveLength(8);
  });

  it("stacked: a zero has no segment, and the axis starts at zero", () => {
    const d = stacked();
    d.series[1]!.values[0] = 0;
    const { el } = mount(d);
    expect(all(el, ".aui-plot__bar")).toHaveLength(23);
    expect(text(el, ".aui-plot__y")).toBe("0");
  });

  it("is readable without color: the second and third series have a texture, the same in the legend", () => {
    const { el } = mount(stacked());
    const fills = all(el, ".aui-plot__series").map((g) => g.querySelector(".aui-plot__bar")?.getAttribute("fill")).filter(Boolean) as string[];
    expect(fills[0]).toBe("currentColor");
    expect(fills[1]).toMatch(/^url\(#.+-t1\) currentColor$/);
    expect(fills[2]).toMatch(/^url\(#.+-t2\) currentColor$/);
    for (const f of fills.slice(1)) expect(el.querySelector(`pattern[id="${/#([^)]+)/.exec(f)![1]}"]`)).not.toBeNull();
    expect(all(el, ".aui-chart__key .aui-plot__sw").map((m) => m.getAttribute("data-mark"))).toEqual(["0", "1", "2", "cmp"]);
  });

  it("negative values go below zero", () => {
    const { el } = mount({ ...stacked(), stacked: false, series: [{ name: "Net", values: [5, -5, 3, -2, 1, 0, 4, -1] }] });
    expect(all(el, ".aui-plot__y").some((t) => t.textContent!.startsWith("-"))).toBe(true);
    expect(el.innerHTML).not.toContain("NaN");
  });
});

describe("Chart: the legend", () => {
  const keysOf = (el: Element) => all(el, ".aui-chart__key") as HTMLButtonElement[];
  const pressed = (el: Element) => keysOf(el).map((k) => k.getAttribute("aria-pressed"));

  it("a key hides and shows its series; the last one stays on; it survives update()", () => {
    const { el, handle } = mount(stacked());
    expect(keysOf(el).map((k) => k.textContent)).toEqual(["Organic", "Paid", "Referral", "Last year"]);
    expect(pressed(el)).toEqual(["true", "true", "true", "true"]);
    expect(keysOf(el)[0]!.title).toBe("Hide Organic");
    click(keysOf(el)[0]);
    expect(pressed(el)[0]).toBe("false");
    expect(keysOf(el)[0]!.title).toBe("Show Organic");
    expect(all(el, ".aui-plot__bar")).toHaveLength(16);
    click(keysOf(el)[1]);
    expect([keysOf(el)[2]!.getAttribute("aria-disabled"), keysOf(el)[2]!.title]).toEqual(["true", "At least one series stays on"]);
    click(keysOf(el)[2]);
    expect(pressed(el)).toEqual(["false", "false", "true", "true"]);
    handle.update({ data: stacked() });
    expect(pressed(el)).toEqual(["false", "false", "true", "true"]);
    click(keysOf(el)[0]);
    expect(all(el, ".aui-plot__bar")).toHaveLength(16);
  });

  it("one series has no legend; new data without the series that showed shows what there is", () => {
    const d = line();
    d.series.pop();
    expect(mount(d).el.querySelector(".aui-chart__legend")).toBeNull();
    const { el, handle } = mount(stacked());
    click(keysOf(el)[0]);
    handle.update({ data: { ...stacked(), series: [stacked().series[0]!] } });
    expect(all(el, ".aui-plot__bar")).toHaveLength(8);
  });
});

describe("Chart: the readout (arrow keys)", () => {
  it("moves with the arrows, Home and End, stops at the ends, and Escape puts it away", () => {
    const { el } = mount(line());
    const at = () => text(el, ".aui-plot__tip strong");
    expect(at()).toBeNull();
    key(el, "ArrowLeft");
    expect(at()).toBe("Oct");
    expect(all(el, ".aui-plot__row b").map((b) => b.textContent)).toEqual(["$172,400", "$131,800"]);
    expect(text(el, ".aui-plot__tip")).toContain("vs 2025");
    key(el, "Home");
    key(el, "ArrowLeft");
    expect(at()).toBe("Jan");
    key(el, "End");
    key(el, "ArrowRight");
    expect(at()).toBe("Nov");
    key(el, "Escape");
    expect(at()).toBeNull();
  });

  it("up and down go through the series: the others fade, and it is the bold row; past the ends all are full again", () => {
    for (const make of [line, stacked]) {
      const { el } = mount(make());
      const faded = () => all(el, ".aui-plot__series").filter((g) => g.classList.contains("aui-plot__series--dim")).length, on = () => all(el, ".aui-plot__row--on .aui-plot__name").map((x) => x.textContent);
      const names = make().series.map((s) => s.name);
      expect(key(el, "ArrowDown")).toBe(true); // no readout yet: the page scrolls
      key(el, "End");
      expect([faded(), on()]).toEqual([0, []]);
      for (const name of names) {
        key(el, "ArrowDown");
        expect([faded(), on()], name).toEqual([names.length - 1, [name]]);
      }
      key(el, "ArrowLeft");
      expect(on()).toEqual([names.at(-1)]);
      expect(key(el, "ArrowDown")).toBe(true);
      expect(faded()).toBe(0);
    }
  });

  it("one series: its label and its value, no name; nothing fades", () => {
    for (const type of ["line", "bar"] as const) {
      const { el } = mount({ type, title: "T", labels: ["a", "b"], series: [{ name: "Only", values: [1, 2] }] });
      key(el, "Home");
      expect([text(el, ".aui-plot__tip strong"), all(el, ".aui-plot__row").map((x) => x.textContent), el.querySelector(".aui-plot__series--dim")]).toEqual(["a", ["1"], null]);
    }
  });

  it("a stacked chart's readout has the total", () => {
    const { el } = mount(stacked());
    key(el, "End");
    expect(text(el, ".aui-plot__row--total")).toBe("Total1,015");
  });

  it("leaves other keys to the page, and goes away on blur", () => {
    const { el } = mount(line());
    expect(key(el, "a")).toBe(true);
    expect(key(el, "ArrowLeft")).toBe(false);
    el.querySelector(".aui-plot")!.dispatchEvent(new FocusEvent("blur"));
    expect(el.querySelector(".aui-plot__tip")).toBeNull();
  });
});

describe("Chart: what a screen reader gets", () => {
  it("a sentence as the chart's name, and every number in a table", () => {
    const { el } = mount(line());
    expect(el.querySelector(".aui-plot")!.getAttribute("role")).toBe("img");
    expect(el.querySelector(".aui-plot")!.getAttribute("aria-label")).toBe("Line chart: Revenue by month, Jan to Nov. 2026 is highest in Nov ($184,200) and lowest in Jan ($118,400). Over the period: up 56%. Also shows 2025. The numbers are in the table that follows.");
    expect(all(el, "table th[scope=col]").map((t) => t.textContent)).toEqual(["Period", "2026", "2025"]);
    expect(all(el, "table tbody tr")).toHaveLength(11);
    expect(all(el, "table tbody tr")[0]!.textContent).toBe("Jan$118,400$96,200");
    expect(text(el, "table caption")).toBe("Revenue by month");
  });

  it("a donut: the shares in the sentence, and a table with values and shares", () => {
    const { el } = mount(donut());
    expect(el.querySelector(".aui-chart__ring")!.getAttribute("aria-label")).toContain("Donut chart: Accounts by plan. Pro 41% (1,046), Business 27% (684)");
    expect(all(el, "table tbody tr")[0]!.textContent).toBe("Pro1,04641%");
  });
});

describe("Chart: the donut", () => {
  it("one arc and one row per slice; the middle has the largest; with more than 5, the fifth on are Other", () => {
    const { el } = mount(donut());
    expect(all(el, ".aui-chart__arc")).toHaveLength(5);
    expect(all(el, ".aui-chart__slice").map((r) => r.textContent)).toEqual(["Pro41%1,046", "Business27%684", "Starter17%438", "Enterprise12%312", "Legacy4%96"]);
    expect(text(el, ".aui-chart__center")).toBe("41%Pro");
    const d = donut();
    d.labels.push("Free");
    d.series[0]!.values.push(4);
    const more = mount(d).el;
    expect(all(more, ".aui-chart__slice")).toHaveLength(5);
    expect(all(more, ".aui-chart__slice")[4]!.textContent).toBe("Other4%100");
    expect(all(more, "table tbody tr")).toHaveLength(6); // the table keeps every slice
  });

  it("a press picks a slice, a second press lets it go; the middle follows; it survives update()", () => {
    const { el, handle } = mount(donut());
    const rows = () => all(el, ".aui-chart__slice");
    click(rows()[1]);
    expect(rows().map((r) => r.getAttribute("aria-pressed"))).toEqual(["false", "true", "false", "false", "false"]);
    expect(text(el, ".aui-chart__center")).toBe("27%Business");
    expect(all(el, ".aui-chart__arc--on")).toHaveLength(1);
    handle.update({ data: donut() });
    expect(text(el, ".aui-chart__center")).toBe("27%Business");
    click(rows()[1]);
    expect(text(el, ".aui-chart__center")).toBe("41%Pro");
    click(all(el, ".aui-chart__arc")[2]);
    expect(text(el, ".aui-chart__center")).toBe("17%Starter");
  });

  it("a slice in focus has a readout with its name, share and value; Escape and leaving put it away", () => {
    const { el } = mount(donut());
    const slice = all(el, ".aui-chart__slice")[1]!;
    expect(el.querySelector(".aui-plot__tip")).toBeNull();
    slice.focus();
    expect([text(el, ".aui-plot__tip strong"), text(el, ".aui-plot__row"), el.querySelector(".aui-plot__tip")!.getAttribute("aria-hidden")]).toEqual(["Business", "27%684", "true"]);
    expect(all(el, ".aui-chart__arc--on")).toHaveLength(1);
    const esc = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    slice.dispatchEvent(esc);
    expect([el.querySelector(".aui-plot__tip"), esc.defaultPrevented]).toEqual([null, true]);
    all(el, ".aui-chart__slice")[2]!.focus();
    expect(text(el, ".aui-plot__tip strong")).toBe("Starter");
    (document.activeElement as HTMLElement).blur();
    expect(el.querySelector(".aui-plot__tip")).toBeNull();
    all(el, ".aui-chart__arc")[0]!.dispatchEvent(new Event("pointerenter"));
    expect(text(el, ".aui-plot__tip strong")).toBe("Pro");
    document.body.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    expect(el.querySelector(".aui-plot__tip")).toBeNull();
  });

  it("zero and negative slices aren't drawn; no slice at all says so", () => {
    const d = donut();
    d.series[0]!.values = [10, 0, -5, 30, 0];
    expect(all(mount(d).el, ".aui-chart__slice")).toHaveLength(2);
    d.series[0]!.values = [0, 0, 0, 0, 0];
    expect(text(mount(d).el, ".aui-plot__none")).toBe("No data for this period.");
  });
});

describe("Chart: labels, classes, locale", () => {
  it("every word is a label, and a class lands on its part", () => {
    const { el } = mount(line(), {
      labels: { hide: "Ocultar {name}", deltaUp: (p: { percent: string }) => `sube ${p.percent}`, period: "Periodo" },
      classNames: { title: "my-title", plot: "my-plot", key: "my-key" },
    });
    expect(all(el, ".aui-chart__key")[1]!.title).toBe("Ocultar 2025");
    expect(text(el, ".aui-chart__headline .aui-sr")).toContain("sube 32.9%");
    expect(text(el, "table th")).toBe("Periodo");
    expect(el.querySelector(".aui-chart__title.my-title")).not.toBeNull();
    expect(el.querySelector(".aui-plot.my-plot")).not.toBeNull();
    expect(all(el, ".aui-chart__key.my-key")).toHaveLength(2);
  });

  it("numbers are in the locale", () => {
    const { el } = mount(line(), { locale: "de-DE", dir: "rtl" });
    expect(text(el, ".aui-chart__value")).toBe(createFormat("de-DE").number(184200, { style: "currency" }));
    expect(el.querySelector(".aui-chart")!.getAttribute("dir")).toBe("rtl");
  });
});

describe("Chart: states and bad data", () => {
  it("loading, empty and error are the card's own", () => {
    const at = (state: object | string) => mount(line(), { state }).el;
    expect(at("loading").querySelector(".aui-chart__sk-plot")).not.toBeNull();
    expect(text(at({ kind: "empty", title: "No sales yet" }), ".aui-empty__title")).toBe("No sales yet");
    expect(text(at({ kind: "error", text: "No answer" }), ".aui-error__text")).toBe("No answer");
  });

  it("no labels or no series: the card says so, and nothing throws", () => {
    for (const d of [{ ...line(), labels: [] }, { ...line(), series: [] }, { ...line(), type: "bar", labels: [] }]) {
      const { el } = mount(d);
      expect(text(el, ".aui-plot__none")).toBe("No data for this period.");
      expect(el.querySelector(".aui-plot")!.getAttribute("aria-label")).toBe("Revenue by month: no data.");
      expect(key(el, "ArrowLeft")).toBe(true);
    }
  });

  it("bad values are missing, a series without a name or with one already used is skipped, more than 3 + 1 are cut", async () => {
    await captureWarnings(() => {
      const { el } = mount({ ...line(), type: "pie", labels: ["a", "b", 3], series: [
        { name: "A", values: [1, "2", NaN] }, { values: [1, 2, 3] }, { name: "A", values: [9, 9, 9] }, null, 7,
        { name: "B", values: [1e308, -1e308, 1] }, { name: "C", values: [] }, { name: "D", values: [1, 2, 3] },
        { name: "X", values: [1, 2, 3], compare: true }, { name: "Y", values: [1, 2, 3], compare: true },
      ], link: { label: "x", href: "javascript:alert(1)" }, headline: "big" });
      expect(all(el, ".aui-chart__key").map((k) => k.textContent)).toEqual(["A", "B", "C", "X"]);
      expect(all(el, "table tbody tr")[1]!.textContent).toBe("b\u2013\u2013\u2013$2");
      expect(el.innerHTML).not.toMatch(/NaN|Infinity|javascript:/);
    });
  });

  it("garbage as data doesn't throw; good data validates", async () => {
    await captureWarnings(() => { for (const d of [null, 5, "x", [], { labels: {}, series: "no" }]) expect(() => mount(d)).not.toThrow(); });
    for (const d of Object.values(fixtures)) expect(validate("Chart", d)).toEqual([]);
  });
});

describe("the chart's math", () => {
  it("scale: 1, 2, 2.5 or 5 steps that cover the values", () => {
    expect(scale(0, 184200, 4)).toEqual([0, 50000, 100000, 150000, 200000]);
    expect(scale(-5, 5, 4)).toEqual([-5, -2.5, 0, 2.5, 5]);
    expect(scale(0, 0, 4)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(scale(0, 0.0000004, 4)).toEqual([0, 1e-7, 2e-7, 3e-7, 4e-7]);
  });

  it("the smooth line goes through every point and never past it", () => {
    const d = smoothPath([[0, 0], [10, 10], [20, 10], [30, 0]]);
    expect(d).toMatch(/^M0 0C.* 10 10C.* 20 10C.* 30 0$/);
    const ys = [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]));
    expect([Math.min(...ys), Math.max(...ys)]).toEqual([0, 10]);
  });

  it("format.short: an axis number, short, with its currency or percent sign", () => {
    const f = createFormat("en-US");
    expect([f.short(50000, { style: "currency" }), f.short(1250000), f.short(32.5, { style: "percent" }), f.short(2.5), f.short(1e6, { style: "currency", currency: "nope" })]).toEqual(["$50K", "1.25M", "32.5%", "2.5", "$1M"]);
    expect(createFormat("not a locale").short(1000)).toMatch(/1/);
  });
});

describe("a value that is missing", () => {
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
  const data = (values: unknown[], more: object = {}) => ({ type: "line", title: "Sign-ups", labels: MONTHS, series: [{ name: "Sign-ups", values }], ...more });
  const paths = (el: Element, cls: string) => [...el.querySelectorAll(cls)].map((p) => p.getAttribute("d")!);
  const row = (el: Element, i: number) => all(el, "table tbody tr")[i]!.textContent;

  it("null is valid data, and the line and the area have a gap there, not a fall to 0", () => {
    const d = data([42, 48, null, 55, 61, 66]);
    expect(validate("Chart", d)).toEqual([]);
    const { el } = mount(d);
    for (const cls of [".aui-plot__line", ".aui-plot__area"]) expect(paths(el, cls)[0]!.match(/M/g)).toHaveLength(2);
    expect(row(el, 2)).toBe("Mar\u2013");
    expect(el.innerHTML).not.toMatch(/NaN|Infinity|null/);
  });

  it("the axis is made of the values there are", () => {
    const { el } = mount(data([942, 948, null, 955, 961, 966]));
    expect(all(el, ".aui-plot__y").map((t) => t.textContent)).not.toContain("0");
  });

  it("a value alone between two gaps is a dot", () => {
    expect(mount(data([42, null, 50, null, 61, 66])).el.querySelectorAll(".aui-plot__lone")).toHaveLength(2); // Jan and Mar
    expect(mount(data([42, 48, 50, 55, 61, 66])).el.querySelectorAll(".aui-plot__lone")).toHaveLength(0);
  });

  it("no bar, and in a stack the others stand; the readout says it is missing", () => {
    const { el } = mount(data([4, 5, null, 6, 7, 8], { type: "bar" }));
    expect(el.querySelectorAll(".aui-plot__bar")).toHaveLength(5);
    for (const k of ["Home", "ArrowRight", "ArrowRight"]) key(el, k);
    expect(text(el, ".aui-plot__tip")).toBe("Mar\u2013");
    const two = mount(data([], { type: "bar", stacked: true, series: [{ name: "A", values: [1, 1, null, 1, 1, 1] }, { name: "B", values: [2, 2, 2, 2, 2, 2] }] })).el;
    expect(two.querySelectorAll(".aui-plot__bar")).toHaveLength(11);
  });

  it("a stack: the readout's total is what is drawn, and a part that is missing has no change", () => {
    const tip = (a: unknown, b: unknown) => {
      const { el } = mount(data([], { labels: ["Jan"], type: "bar", stacked: true, series: [{ name: "A", values: [a] }, { name: "B", values: [b] }, { name: "Last", values: [4], compare: true }] }));
      key(el, "Home");
      return text(el, ".aui-plot__tip")!;
    };
    expect(tip(5, 3)).toContain("Total8");
    expect(tip(5, 3)).toContain("100%");
    expect(tip(5, -3)).toContain("Total5"); // a part below 0 isn't drawn
    expect(tip(5, null)).toContain("Total5");
    expect(tip(5, null)).not.toContain("%");
  });

  it("the headline is the last value there is, compared only with one that is there", () => {
    expect(headline(data([42, 48, 50, 55, 61, null]))).toBe("May: 61, up 10.9% vs Apr");
    expect(headline(data([42, 48, 50, 55, null, 66]))).toBe("Jun: 66");
    const cmp = { name: "2025", values: [1, 2, 3, 4, 5, null], compare: true };
    expect(headline(data([], { series: [{ name: "2026", values: [1, 2, 3, 4, 5, 6] }, cmp] }))).toBe("Jun: 6");
  });

  it("the highest and the lowest are read from the values there are", () => {
    const said = mount(data([null, 48, null, 55, 61, 66])).el.querySelector(".aui-plot")!.getAttribute("aria-label")!;
    expect(said).toContain("48");
    expect(said).not.toMatch(/\b0\b|\u2013|NaN/);
  });

  it("every value missing is no data; a real 0 stays 0", () => {
    expect(text(mount(data([null, null, null, null, null, null])).el, ".aui-plot__none")).toBe("No data for this period.");
    const { el } = mount(data([42, 48, 0, 55, 61, 66]));
    expect(paths(el, ".aui-plot__line")[0]!.match(/M/g)).toHaveLength(1);
    expect(row(el, 2)).toBe("Mar0");
  });

  it("the first series has no values at all: the headline and the agent's text are about the next one", () => {
    const { el, handle } = mount(data([], { labels: ["Jan", "Feb", "Mar"], series: [{ name: "A", values: [null, null, null] }, { name: "B", values: [1, 2, 3] }] }));
    expect(text(el, ".aui-chart__headline .aui-sr")).toBe("Mar: 3, up 50% vs Feb");
    expect(handle.screen().text).toContain("Mar: 3");
  });

  it("a donut: what is missing is said as missing, not as 0", () => {
    const { el } = mount({ type: "donut", title: "Spend", labels: ["a", "b", "c", "d"], series: [{ name: "Spend", values: [4, null, 6, 0] }], format: { style: "currency" } });
    const said = el.querySelector(".aui-chart__ring")!.getAttribute("aria-label")!;
    expect(said).toContain("a 40% ($4)");
    expect(said).toContain("d 0% ($0)");
    expect(said).not.toContain("b 0%");
    expect(said).toContain("b \u2013");
    expect(row(el, 1)).toBe("b\u2013\u2013");
  });

  it("a series that is all missing, hidden or beside another, breaks nothing", () => {
    const { el } = mount(data([], { series: [{ name: "A", values: [1, 2, 3, 4, 5, 6] }, { name: "B", values: [] }] }));
    click(all(el, ".aui-chart__key")[0]!);
    expect(el.innerHTML).not.toMatch(/NaN|Infinity|null/);
  });
});
