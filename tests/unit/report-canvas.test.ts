// ReportCanvas, a read-only canvas, and its card: the sections and their tabs, the headline numbers, the chart, the
// breakdown, the findings, the link, states and bad data. (Sizes, scrolling and focus in a browser:
// tests/e2e/report-canvas.spec.ts. The drawing itself: chart.test.ts.)
import { afterEach, describe, expect, it, vi } from "vitest";
import { ReportCanvas, validate, type ReportCanvasData, type TrackDetail } from "../../src/index.ts";
import { fixtures } from "../../src/components/report-canvas/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-US", size: "full" as const };
const host = () => document.body.appendChild(document.createElement("div"));
const mount = (data: unknown, more: object = {}) => {
  const el = host();
  return { el, handle: ReportCanvas.mount(el, { data: data as ReportCanvasData, ...still, ...more }) };
};
const report = () => structuredClone(fixtures.default);
const bars = () => structuredClone(fixtures.bars);
const all = (el: Element, sel: string) => [...el.querySelectorAll<HTMLElement>(sel)];
const texts = (el: Element, sel: string) => all(el, sel).map((x) => x.textContent);
const text = (el: Element, sel: string) => el.querySelector(sel)?.textContent ?? null;

afterEach(() => { document.body.innerHTML = ""; });

describe("ReportCanvas: the page", () => {
  it("has the badge, the title, the period, when it was read and the summary", () => {
    const { el } = mount(report());
    expect(text(el, ".aui-report__eyebrow")).toBe("Monthly report");
    expect(text(el, "h2.aui-report__title")).toBe("Revenue, October 2026");
    expect(text(el, ".aui-report__period")).toBe("Oct 1 to Oct 31, 2026");
    expect(text(el, ".aui-report__updated")).toBe("Updated 8 min ago");
    expect(text(el, ".aui-report__summary")).toContain("MRR grew 6.2%");
    expect(text(el, ".aui-report__foot")).toBe("Ask me about any number in this report.");
    expect(text(mount(bars()).el, ".aui-report__eyebrow")).toBe("Report");
  });

  it("one section per part of the data, each named by its heading; a tab for each when there are 3 or more", () => {
    const { el } = mount(report());
    expect(texts(el, ".aui-report__heading")).toEqual(["Overview", "Trend", "MRR by region", "Insights"]);
    for (const s of all(el, ".aui-report__section")) expect(document.getElementById(s.getAttribute("aria-labelledby")!)).toBe(s.querySelector(".aui-report__heading"));
    expect(texts(el, ".aui-report__tab")).toEqual(["Overview", "Trend", "Breakdown", "Insights"]);
    expect(all(el, ".aui-report__tab").map((t) => t.getAttribute("aria-current"))).toEqual(["true", "false", "false", "false"]);
    expect(el.querySelector("nav")!.getAttribute("aria-label")).toBe("Report sections");
    const b = mount(bars()).el;
    expect(texts(b, ".aui-report__heading")).toEqual(["Overview", "Chart", "Insights"]);
    const few = bars();
    delete few.insights;
    expect(mount(few).el.querySelector("nav")).toBeNull();
  });

  it("a tab moves the focus to its section's heading and is the current one; it survives update()", () => {
    const { el, handle } = mount(report());
    click(all(el, ".aui-report__tab")[2]);
    expect(document.activeElement).toBe(all(el, ".aui-report__heading")[2]);
    expect(all(el, ".aui-report__tab").map((t) => t.getAttribute("aria-current"))).toEqual(["false", "false", "true", "false"]);
    handle.update({ data: { ...report(), title: "Revenue, November 2026" } });
    expect(text(el, ".aui-report__title")).toBe("Revenue, November 2026");
    expect(all(el, ".aui-report__tab")[2]!.getAttribute("aria-current")).toBe("true");
    expect(document.activeElement).toBe(all(el, ".aui-report__heading")[2]);
  });

  it("is a read-only canvas: its role, onReady once, the flow events; it never changes the data", async () => {
    expect(ReportCanvas.def.kind).toBe("canvas");
    expect(ReportCanvas.def.canvas).toEqual({ role: "report", editable: false });
    expect(ReportCanvas.def.reports).toEqual([{ from: "onReady", means: "displayed", result: expect.any(String) }]);
    expect(Object.keys(ReportCanvas.def.events)).not.toContain("dataChange");
    const onReady = vi.fn(), log: string[] = [];
    const { el, handle } = mount(report(), { onReady, onLinkClick: () => false, onTrack: (t: TrackDetail) => { log.push(`${t.event} ${t.surface}`); } });
    handle.update({ data: report() });
    await tick();
    click(el.querySelector(".aui-report__link"));
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(log).toEqual(["shown canvas", "link_clicked canvas"]);
  });
});

describe("ReportCanvas: the headline numbers", () => {
  it("each with its value, its change and tone, and its sparkline; at most 4", () => {
    const { el } = mount(report());
    expect(texts(el, ".aui-report__value")).toEqual(["$482,300", "128", "108.4%", "$9,850"]);
    expect(all(el, ".aui-report__delta").map((d) => d.getAttribute("data-tone"))).toEqual(["good", "good", "good", "bad"]);
    expect(all(el, ".aui-report__kpi")[3]!.getAttribute("aria-label")).toBe("Churned MRR: $9,850");
    expect(all(el, ".aui-report__kpi")[3]!.textContent).toContain("up 18%");
    expect(texts(el, ".aui-report__vs")[0]).toBe("vs Sep");
    expect(all(el, ".aui-report__sparkline").map((s) => s.getAttribute("aria-label"))[0]).toBe("MRR trend");
    const d = report();
    d.kpis = Array.from({ length: 11 }, (_, i) => ({ label: `Number ${i + 1}`, value: i }));
    expect(all(mount(d).el, ".aui-report__kpi")).toHaveLength(8);
    expect(text(mount(d).el, '[data-section="overview"] .aui-report__rest')).toBe("and 3 more");
    expect(mount(report()).el.querySelector(".aui-report__rest")).toBeNull();
    expect(mount(bars()).el.querySelector(".aui-report__sparkline")).toBeNull();
  });

  it("a fall is bad, unless the data says it is good; no change has no arrow", () => {
    const tone = (delta: object) => {
      const d = all(mount({ ...report(), kpis: [{ label: "A", value: 1, delta }] }).el, ".aui-report__delta")[0]!;
      return [d.getAttribute("data-tone"), !!d.querySelector("svg")];
    };
    expect([tone({ value: -2 }), tone({ value: -2, good: true }), tone({ value: 0 })]).toEqual([["bad", true], ["good", true], ["flat", false]]);
  });
});

describe("ReportCanvas: the chart", () => {
  it("is the shared drawing: straight lines, a legend that only names the series, the numbers as a table", () => {
    const { el } = mount(report());
    expect(text(el, ".aui-report__chartTitle")).toBe("Monthly recurring revenue");
    expect(all(el, ".aui-plot__line")).toHaveLength(2);
    expect(all(el, ".aui-plot__line")[0]!.getAttribute("d")).not.toContain("C");
    expect(texts(el, ".aui-report__legend li")).toEqual(["MRR", "Target"]);
    expect(el.querySelector(".aui-report__chart button")).toBeNull();
    expect(el.querySelector(".aui-plot")!.getAttribute("aria-label")).toContain("Line chart: Monthly recurring revenue, Nov to Oct. MRR is highest in Oct ($482,300)");
    expect(all(el, ".aui-report__chart table tbody tr")).toHaveLength(12);
  });

  it("bars: the compare series has its own bars, with a texture of their own", () => {
    const { el } = mount(bars());
    expect(all(el, ".aui-plot__bar")).toHaveLength(16);
    expect(all(el, ".aui-plot__mark")).toHaveLength(0);
    const fills = all(el, ".aui-plot__series").map((g) => g.querySelector(".aui-plot__bar")!.getAttribute("fill")!);
    expect(fills[0]).toBe("currentColor");
    expect(fills[1]).toMatch(/^url\(#/);
    expect(el.querySelector(`pattern[id="${/#([^)]+)/.exec(fills[1]!)![1]}"]`)).not.toBeNull();
  });

  it("3 series are drawn and the others counted; no numbers say so", () => {
    const d = bars();
    d.chart!.series = ["A", "B", "C", "D"].map((name) => ({ name, values: [1, 2, 3, 4, 5, 6, 7, 8] }));
    expect(texts(mount(d).el, ".aui-report__legend li")).toEqual(["A", "B", "C"]);
    expect(text(mount(d).el, '[data-section="chart"] .aui-report__rest')).toBe("and 1 more series");
    d.chart!.labels = [];
    expect(text(mount(d).el, ".aui-plot__none")).toBe("No data for this period.");
  });
});

describe("ReportCanvas: the breakdown", () => {
  it("the rows the limit lets in, each value in its column's format, and how many more there are", () => {
    const { el } = mount(report());
    expect(texts(el, ".aui-report__table thead th")).toEqual(["Region", "Customers", "MRR", "Change"]);
    expect(all(el, ".aui-report__row")).toHaveLength(5);
    expect(all(el, ".aui-report__row")[0]!.textContent).toBe("1North America1,612$228,400up 5.8%5.8%");
    expect(text(el, ".aui-report__table caption")).toBe("MRR by region");
    expect(text(el, ".aui-report__more")).toBe("1 more rowSee all");
    const d = report();
    d.table!.limit = 2;
    delete d.link;
    expect(text(mount(d).el, ".aui-report__more")).toBe("4 more rows");
    d.table!.limit = 10;
    expect(mount(d).el.querySelector(".aui-report__more")).toBeNull();
    d.table!.rows = Array.from({ length: 70 }, (_, i) => ({ label: `Row ${i + 1}`, values: [i] }));
    d.table!.columns = Array.from({ length: 8 }, (_, i) => ({ label: `Column ${i + 1}` }));
    const long = mount(d).el;
    expect(text(long, ".aui-report__more"), "all of them are counted").toBe("60 more rows");
    expect(all(long, ".aui-report__table thead th")).toHaveLength(1 + 6);
    expect(text(long, '[data-section="breakdown"] .aui-report__rest')).toBe("and 2 more columns");
  });

  it("a share bar is scaled to the column's largest value; a change has an arrow, a tone and a word", () => {
    const d = report();
    d.table!.limit = 6;
    const { el } = mount(d);
    const fills = all(el, ".aui-report__fill").map((f) => parseFloat(f.style.inlineSize));
    expect(fills[0]).toBe(100);
    expect(fills[1]).toBeCloseTo((121900 / 228400) * 100, 1);
    expect(all(el, ".aui-report__change").map((c) => c.getAttribute("data-tone"))).toEqual(["good", "good", "good", "good", "good", "bad"]);
    d.table!.columns[2]!.upIsGood = false;
    expect(all(mount(d).el, ".aui-report__change")[0]!.getAttribute("data-tone")).toBe("bad");
  });

  it("a missing value is a dash, a string shows as it is", () => {
    const d = report();
    d.table!.rows = [{ label: "A", values: ["n/a"] }];
    expect(text(mount(d).el, ".aui-report__row")).toBe("1An/a––");
  });
});

describe("ReportCanvas: the findings and the link", () => {
  it("each finding has its tone in an icon and in words; past 8 they are counted", () => {
    const { el } = mount(report());
    expect(texts(el, ".aui-report__insightTitle").map((t) => t!.split(": ")[0])).toEqual(["Good news", "Needs attention", "Note"]);
    expect(all(el, ".aui-report__insight").map((i) => i.getAttribute("data-tone"))).toEqual(["positive", "negative", "neutral"]);
    const d = report();
    d.insights = Array.from({ length: 12 }, (_, i) => ({ tone: "neutral" as const, title: `Finding ${i}` }));
    expect(all(mount(d).el, ".aui-report__insight")).toHaveLength(8);
    expect(text(mount(d).el, '[data-section="insights"] .aui-report__rest')).toBe("and 4 more");
  });

  it("the link is in the header and under the table; a click is cancelable, with the callback and the event", () => {
    const onLinkClick = vi.fn((_detail: { href: string }) => false as const);
    const { el } = mount(report(), { onLinkClick });
    const heard = vi.fn();
    el.addEventListener("aui-link-click", (e) => heard((e as CustomEvent).detail));
    const links = all(el, "a");
    expect(links.map((a) => a.textContent)).toEqual(["Open in app", "See all"]);
    for (const a of links) {
      const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
      a.dispatchEvent(ev);
      expect(ev.defaultPrevented).toBe(true);
    }
    const detail = { href: "/reports/revenue?month=2026-10" };
    expect(onLinkClick.mock.calls).toEqual([[detail], [detail]]);
    expect(heard.mock.calls).toEqual([[detail], [detail]]);
    expect(all(mount({ ...report(), link: { label: "x", href: "javascript:alert(1)" } }).el, "a")).toHaveLength(0);
  });
});

describe("ReportCanvas.Card beside an open report", () => {
  const small = (props: object = {}) => {
    const el = host(), onOpen = vi.fn(), heard = vi.fn();
    el.addEventListener("aui-open", heard);
    const handle = ReportCanvas.Card.mount(el, { data: report(), onOpen, ...still, ...props });
    return { el, handle, onOpen, heard, button: () => el.querySelector<HTMLButtonElement>(".aui-canvas-card button")! };
  };

  it("with onOpen it is one small card: the title, the period and Open; pressing it asks the app", () => {
    const { el, onOpen, heard, button } = small();
    expect(text(el, "h3")).toBe("Revenue, October 2026");
    expect(text(el, ".aui-canvas-card__line")).toMatch(/^Oct 1 to Oct 31, 2026/);
    click(button());
    expect([onOpen.mock.calls.length, heard.mock.calls.length]).toEqual([1, 1]);
    expect(button().textContent).toBe("Open");
  });

  it("open: says so, and the button is Opened and asks nothing; closed again, Open", () => {
    const { el, handle, onOpen, button } = small({ open: true });
    expect([text(el, ".aui-canvas-card__line"), button().textContent]).toEqual(["Open beside the chat", "Opened"]);
    click(button());
    expect(onOpen).not.toHaveBeenCalled();
    const before = button();
    handle.update({ open: false });
    expect(button().textContent).toBe("Open");
    expect(button()).toBe(before);
  });

  it("without a period it says the first number; loading has bones; a report that failed says so", () => {
    const { period: _p, updated: _u, ...rest } = report();
    expect(text(small({ data: rest }).el, ".aui-canvas-card__line")).toMatch(/: \$482,300$/);
    expect(small({ state: "loading" }).el.querySelector(".aui-canvas-card .aui-bone")).not.toBeNull();
    expect(small({ state: { kind: "error", text: "No answer" } }).el.querySelector(".aui-error")).not.toBeNull();
  });

  it("its words are the component's labels", () => {
    expect(small({ labels: { open: "Öffnen" } }).button().textContent).toBe("Öffnen");
  });

  it("in HTML, the open attribute alone is enough", async () => {
    await import("../../src/elements/index.ts");
    const el = host(), tag = document.createElement("aui-report-canvas-card") as HTMLElement & { data: unknown };
    tag.data = report();
    tag.setAttribute("open", "");
    el.append(tag);
    expect(tag.querySelector("button")!.textContent).toBe("Opened");
    tag.setAttribute("open", "false");
    expect(tag.querySelector("button")!.textContent).toBe("Open");
  });
});

describe("ReportCanvas: what the agent is told", () => {
  it("the page: its numbers, its section and its lists", () => {
    const s = mount(report()).handle.screen();
    expect(s.text).toMatch(/^"Revenue, October 2026" is on the screen, at Overview\. It shows .*\$482,300 \(.+\)/);
    expect(s.shown).toMatchObject({ section: "Overview", chart: report().chart!.title });
    expect((s.shown as { rows: string[] }).rows).toHaveLength(report().table!.limit!);
  });

  it("the card: what it says, and whether the report is open", () => {
    const say = (props: object) => ReportCanvas.Card.mount(host(), { data: report(), ...still, ...props }).screen();
    expect(say({}).text).toMatch(/^The card of "Revenue, October 2026" is in the chat\.$/);
    expect(say({ onOpen() {} })).toMatchObject({ shown: { open: false }, text: "The card of \"Revenue, October 2026\" is in the chat; the user hasn't opened the report." });
    expect(say({ onOpen() {}, open: true })).toMatchObject({ shown: { open: true }, text: "The report \"Revenue, October 2026\" is open beside the chat." });
    expect(say({ state: "loading" }).phase).toBe("loading");
  });
});

describe("ReportCanvas: labels, classes, states, bad data", () => {
  it("every word is a label, a class lands on its part, numbers are in the locale", () => {
    const { el } = mount(report(), {
      locale: "de-DE", labels: { overview: "Überblick", moreRow: "{n} Zeile mehr", positive: "Gut: ", said: "Diagramm {title}." }, classNames: { title: "my-title", kpi: "my-kpi", plot: "my-plot" },
    });
    expect(text(el, ".aui-report__tab")).toBe("Überblick");
    expect(text(el, ".aui-report__more")).toContain("1 Zeile mehr");
    expect(text(el, ".aui-report__insightTitle")).toMatch(/^Gut: /);
    expect(el.querySelector(".aui-plot")!.getAttribute("aria-label")).toMatch(/^Diagramm Monthly/);
    expect(el.querySelector(".aui-report__title.my-title")).not.toBeNull();
    expect(all(el, ".my-kpi")).toHaveLength(4);
    expect(el.querySelector(".aui-plot.my-plot")).not.toBeNull();
    expect(texts(el, ".aui-report__value")[1]).toBe("128");
    expect(texts(el, ".aui-report__value")[0]).toMatch(/^482\.300\s\$$/);
  });

  it("loading, empty and error: the report's own page, and where there is no room for it", () => {
    for (const size of ["full", "compact"]) {
      const at = (state: object | string) => mount(report(), { state, size }).el;
      const loading = at("loading");
      expect(loading.querySelector(".aui-bone")).not.toBeNull();
      expect(loading.querySelector("[role=status]")!.getAttribute("aria-busy")).toBe("true");
      expect(text(loading, "h2, h3")).toBe("Revenue, October 2026");
      expect(text(at({ kind: "empty", title: "No report yet" }), ".aui-empty__title")).toBe("No report yet");
      expect(text(at({ kind: "error", text: "No answer" }), ".aui-error__text")).toBe("No answer");
    }
  });

  it("bad data never throws: what is wrong is skipped, lists are cut, text stays text", async () => {
    await captureWarnings(() => {
      for (const d of [null, 5, "x", [], { kpis: {}, chart: 3, table: "no", insights: 1 }, { title: 4, kpis: [null], table: { columns: "a", rows: 2 }, chart: { series: 1 } }]) {
        for (const size of ["full", "compact"]) expect(() => mount(d, { size })).not.toThrow();
      }
      const { el } = mount({
        ...report(), title: "<img src=x>", kpis: [{ label: "No value" }, { value: 3 }, { label: "A", value: NaN, delta: { value: "up" }, trend: "x" }, { label: "B", value: 2 }],
        table: { title: "T", rowLabel: "R", columns: [{ label: "One", format: "x" }, null, { label: "Two", bar: true }], rows: [{ label: "a", values: [1, 2, -3] }, null, { values: [1] }, { label: "b", values: "no" }], limit: -4 },
        insights: [{ tone: "loud", title: "Odd tone" }, { tone: "positive" }, "x"],
      });
      expect(text(el, ".aui-report__title")).toBe("<img src=x>");
      expect(all(el, ".aui-report__kpi")).toHaveLength(1);
      expect(texts(el, ".aui-report__table thead th")).toEqual(["R", "One", "Two"]);
      expect(all(el, ".aui-report__row")).toHaveLength(2);
      expect(all(el, ".aui-report__insight").map((i) => i.getAttribute("data-tone"))).toEqual(["neutral"]);
      expect(el.innerHTML).not.toMatch(/NaN|Infinity|undefined|\[object/);
    });
    for (const d of Object.values(fixtures)) expect(validate("ReportCanvas", d)).toEqual([]);
  });

  it("no empty heading or table header when a title or a label is missing; no two landmarks with one name", () => {
    const data = report() as any;
    data.chart.title = "";
    data.chart.labels[1] = "";
    data.table.rowLabel = undefined;
    const { el } = mount(data);
    expect(all(el, "h2, h3, h4, th").filter((x) => !x.textContent!.trim()).map((x) => x.outerHTML)).toEqual([]);
    const names = all(el, "section, [role=region]").map((x) => x.getAttribute("aria-labelledby") ?? x.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(names.length);
  });

  it("removed: nothing of it stays", () => {
    const { el, handle } = mount(report());
    handle.destroy();
    expect(el.innerHTML).toBe("");
  });
});

describe("ReportCanvas: sorting the breakdown, its file and the periods", () => {
  const names = (el: Element) => all(el, ".aui-report__row th").map((x) => x.lastChild!.textContent);
  const head = (el: Element, name: string) => all(el, ".aui-report__table thead button").find((b) => b.textContent === name)!;
  const sorts = (el: Element) => all(el, ".aui-report__table thead th").map((t) => t.getAttribute("aria-sort"));
  const said = (el: Element) => text(el, ".aui-report__panel > [role=status]");

  it("a header sorts every row, not only the ones that show: numbers high to low, then low to high, then as listed", () => {
    const d = report();
    d.table!.limit = 3;
    const { el, handle } = mount(d);
    expect(sorts(el)).toEqual([null, null, null, null]);
    click(head(el, "Change"));
    expect([names(el), sorts(el), said(el)]).toEqual([["Asia Pacific", "Western Europe", "North America"], [null, null, null, "descending"], "Sorted by Change, high to low."]);
    click(head(el, "Change"));
    expect([names(el), sorts(el)[3]]).toEqual([["Latin America", "Nordics", "UK and Ireland"], "ascending"]);
    handle.update({ data: { ...d, title: "Another" } });
    expect(names(el), "an update keeps the order").toEqual(["Latin America", "Nordics", "UK and Ireland"]);
    click(head(el, "Change"));
    expect([names(el), sorts(el)[3], said(el)]).toEqual([["North America", "Western Europe", "UK and Ireland"], null, "Rows as listed."]);
    click(head(el, "Region"));
    expect([names(el), said(el)]).toEqual([["Asia Pacific", "Latin America", "Nordics"], "Sorted by Region, A to Z."]);
    expect((handle.screen().shown as { sortedBy: string }).sortedBy).toBe("Region");
  });

  it("a missing value is last either way; one row has nothing to sort", () => {
    const d = report();
    d.table!.rows = [{ label: "A", values: [] }, { label: "B", values: [1] }, { label: "C", values: [2] }] as never;
    const { el } = mount(d);
    click(head(el, "Customers"));
    expect(names(el)).toEqual(["C", "B", "A"]);
    click(head(el, "Customers"));
    expect(names(el)).toEqual(["B", "C", "A"]);
    d.table!.rows.length = 1;
    expect(mount(d).el.querySelector(".aui-report__table thead button")).toBeNull();
  });

  it("table.csv: a button for a file with every row and column in the order on the screen", async () => {
    const d = report();
    expect(mount(d).el.querySelector(".aui-report__csv")).toBeNull();
    d.table!.csv = {};
    d.table!.limit = 2;
    const files: Blob[] = [], make = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { files.push(b as Blob); return "blob:x"; });
    const press = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const onTrack = vi.fn();
    const { el } = mount(d, { onTrack });
    click(head(el, "Customers"));
    click(head(el, "Customers"));
    click(el.querySelector<HTMLElement>(".aui-report__csv button")!);
    await tick();
    const lines = (await files[0]!.text()).replace("\ufeff", "").trim().split("\r\n");
    expect([(press.mock.instances[0] as unknown as HTMLAnchorElement).download, lines.length, lines[0], lines[1]]).toEqual(["MRR by region.csv", 7, "Region,Customers,MRR,Change", "Latin America,128,13400,-1.5"]);
    expect(onTrack.mock.calls.map(([t]) => (t as TrackDetail).event)).toContain("downloaded");
    make.mockRestore();
    press.mockRestore();
  });

  const PERIODS = [{ id: "m", label: "Month" }, { id: "q", label: "Quarter" }, { id: "y", label: "Year" }];
  it("periods are buttons that ask the app; the current one stays current until its numbers are here", () => {
    const onPeriodChange = vi.fn();
    const { el, handle } = mount({ ...report(), periods: PERIODS, periodId: "m" }, { onPeriodChange });
    const group = el.querySelector(".aui-report__periods")!, buttons = () => all(el, ".aui-report__periods button");
    const state = () => buttons().map((b) => `${b.getAttribute("aria-pressed")} ${b.getAttribute("aria-busy")}`);
    expect([group.getAttribute("role"), group.getAttribute("aria-label"), buttons().map((b) => b.textContent)]).toEqual(["group", "Period", ["Month", "Quarter", "Year"]]);
    expect(text(el, ".aui-report__period")).toBe("Oct 1 to Oct 31, 2026");
    click(buttons()[0]);
    expect(onPeriodChange).not.toHaveBeenCalled(); // it shows already
    buttons()[1]!.focus();
    click(buttons()[1]);
    expect(onPeriodChange.mock.calls).toEqual([[{ id: "q" }]]);
    expect(state()).toEqual(["true null", "false true", "false null"]);
    click(buttons()[1]);
    expect(onPeriodChange).toHaveBeenCalledTimes(1);
    // The app loads: the buttons stay, and so does the focus.
    handle.update({ state: "loading" });
    expect(document.activeElement).toBe(buttons()[1]);
    handle.update({ state: "ready", data: { ...report(), periods: PERIODS, periodId: "q" } });
    expect([state(), document.activeElement === buttons()[1]]).toEqual([["false null", "true null", "false null"], true]);
    expect((handle.screen().shown as { period: string }).period).toBe("Quarter");
  });

  it("no periods, or one: the period is a text as before", () => {
    expect(mount(report()).el.querySelector(".aui-report__periods")).toBeNull();
    expect(mount({ ...report(), periods: PERIODS.slice(0, 1) }).el.querySelector(".aui-report__periods")).toBeNull();
  });
});
