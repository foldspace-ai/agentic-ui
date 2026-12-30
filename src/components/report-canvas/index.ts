// ReportCanvas: a read-only report beside the chat (headline numbers, one chart, a breakdown table, the findings), and
// ReportCanvas.Card, an optional box about it for the chat. The agent reads the data and explains it; nothing here changes it.
// The chart is the drawing Chart has (primitives/plot.ts).
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { focusIn, focusOn } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { countUp } from "../../core/motion.ts";
import { stateBlock } from "../../core/state.ts";
import { motionOff } from "../../core/theme.ts";
import type { Component, ComponentDef, EventDoc, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { DownloadButton, toCsv } from "../../primitives/DownloadButton.ts";
import { sortOrder, type Dir } from "../../primitives/sort.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Sparkline } from "../../primitives/Sparkline.ts";
import { cleanLabels, cleanSeries, deltaPill, plot, saidDelta, type Plot } from "../../primitives/plot.ts";
import { reportLabels, reportParts } from "./labels.ts";
import { schema } from "./schema.gen.ts";
import type { ReportCanvasCardProps, ReportCanvasData, ReportCanvasProps, ReportChart, ReportColumn, ReportCsv, ReportInsight, ReportKpi, ReportPeriod, ReportRow, ReportTable } from "./types.ts";

export type { ReportCanvasCardProps, ReportCanvasData, ReportCanvasLabel, ReportCanvasPart, ReportCanvasProps, ReportChart, ReportColumn, ReportCsv, ReportInsight, ReportKpi, ReportPeriod, ReportRow, ReportSeries, ReportTable } from "./types.ts";

type Ctx = RenderContext<ReportCanvasData, never, ReportCanvasProps>;
type Key = "overview" | "chart" | "breakdown" | "insights";

/** The page's own state: kept across update() and changes of size. One per mounted root. */
interface View {
  id: string;
  /** The section the user is at (its tab is the current one); none yet: the first. */
  at?: Key;
  /** The page is scrolled under the tabs: they get an edge. */
  stuck: boolean;
  /** The table's column the user sorted by, by its place in the data (-1: the rows' names) and its name: other data may have another one there. */
  sort?: { at: number; name: string; dir: Dir };
  /** What a screen reader hears after sorting. */
  say?: string;
  /** The period the user asked for, and the data at that time: other data is the answer. */
  asked?: { id: string; data: unknown; loading?: boolean };
  /** Whether the table scrolls sideways, looked at again. */
  fit?: () => void;
}
const views = new WeakMap<HTMLElement, View>();
/** Headline numbers already shown (by element), so a redraw doesn't count up again. */
const shown = new WeakMap<Element, unknown>();

const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const finite = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const value = (v: unknown): v is number | string => finite(v) || (typeof v === "string" && v !== "");
const list = <T>(v: unknown): Partial<T>[] => (Array.isArray(v) ? v : []).filter((x) => x && typeof x === "object");
const record = <T>(v: unknown): Partial<T> | undefined => (v && typeof v === "object" && !Array.isArray(v) ? v : undefined);

/** The most numbers and the most findings on the page. */
const MAX = 8;

function viewOf({ root }: Ctx): View {
  let v = views.get(root);
  if (!v) views.set(root, (v = { id: uid("aui-report"), stuck: false }));
  return v;
}

/** The data with everything wrong dropped, and how many things there are past each maximum. */
function clean(raw: unknown) {
  const d = record<ReportCanvasData>(raw) ?? {};
  const c = record<ReportChart>(d.chart), t = record<ReportTable>(d.table);
  const labels = c && cleanLabels(c.labels);
  const columns = t && (Array.isArray(t.columns) ? t.columns : []).map((col: Partial<ReportColumn>, at) => ({ col, at })).filter(({ col }) => str(col?.label));
  const every = t && list<ReportRow>(t.rows).filter((r) => str(r.label)), rows = every && every.map((r) => ({ label: r.label!, values: Array.isArray(r.values) ? r.values : [] }));
  const periods = (list<ReportPeriod>(d.periods).filter((p) => str(p.id) && str(p.label)) as ReportPeriod[]).slice(0, 6);
  const href = str(d.link?.href), url = href && str(d.link!.label) ? safeUrl(href) : null;
  const kpis = list<ReportKpi>(d.kpis).filter((k) => str(k.label) && value(k.value)) as ReportKpi[], found = list<ReportInsight>(d.insights).filter((x) => str(x.title));
  return {
    title: str(d.title) ?? "", eyebrow: str(d.eyebrow), summary: str(d.summary), period: str(d.period), periods: periods.length > 1 ? periods : [], periodId: str(d.periodId), updated: str(d.updated),
    kpis: kpis.slice(0, MAX), moreKpis: kpis.length - MAX,
    chart: c && labels && {
      type: c.type === "bar" ? "bar" as const : "line" as const, title: str(c.title) ?? "", labels, format: c.format,
      series: cleanSeries(Array.isArray(c.series) ? c.series.slice(0, 3) : [], labels.length),
      more: Array.isArray(c.series) ? c.series.length - 3 : 0,
    },
    table: t && columns!.length > 0 && rows!.length > 0 ? {
      title: str(t.title) ?? "", rowLabel: str(t.rowLabel) ?? "", columns: columns!.slice(0, 6), moreColumns: columns!.length - 6, rows: rows!, all: columns!,
      csv: record<ReportCsv>(t.csv),
      limit: finite(t.limit) && t.limit >= 1 ? Math.min(50, Math.floor(t.limit)) : 6,
    } : undefined,
    moreInsights: found.length - MAX,
    insights: found.slice(0, MAX).map((x) => ({
      tone: x.tone === "positive" || x.tone === "negative" ? x.tone : "neutral" as const, title: x.title!, detail: str(x.detail),
    })),
    link: url != null ? { label: d.link!.label, href: url } : undefined,
  };
}
type Report = ReturnType<typeof clean>;

const TONES: Record<ReportInsight["tone"], IconName> = { positive: "up", negative: "alert", neutral: "info" };

// ---------- the page ----------

const textOf = (ctx: Ctx, k: ReportKpi) => (typeof k.value === "number" ? ctx.format.number(k.value, k.format) : k.value);

function kpiTile(ctx: Ctx, k: ReportKpi): HTMLElement {
  const { part, label } = ctx;
  const delta = finite(k.delta?.value) ? k.delta : undefined, text = textOf(ctx, k);
  const sign = Math.sign(delta?.value ?? 0), good = delta?.good ?? sign > 0;
  const vs = str(delta?.vs);
  return h("div", { key: k.label, class: part("kpi"), role: "group", "aria-label": label("kpi", { label: k.label, value: text }), "data-tone": !sign ? "flat" : good ? "good" : "bad" },
    h("span", { class: part("kpiLabel"), title: k.label }, k.label),
    h("span", { class: `${part("value")} aui-num` }, text),
    delta && h("div", { class: "aui-report__deltaRow" },
      h("span", { class: "aui-sr" }, `${saidDelta(ctx, delta.value)} `),
      h("span", { "aria-hidden": "true" }, deltaPill(ctx, delta.value, good === sign > 0, part("delta"))),
      vs && h("span", { class: part("vs") }, vs)),
    Sparkline(k.trend as number[], { label: label("sparkline", { label: k.label }), className: part("sparkline") }) ?? h("div", { class: "aui-report__nospark" }));
}

/** Counts each number up the first time it shows; the text already holds the final value. */
function count(ctx: Ctx, kpis: ReportKpi[]): void {
  ctx.root.querySelectorAll<HTMLElement>(".aui-report__value").forEach((el, i) => {
    const k = kpis[i];
    if (!k || shown.get(el) === k.value) return;
    const first = !shown.has(el);
    shown.set(el, k.value);
    if (first && typeof k.value === "number") countUp(el, k.value, (v) => ctx.format.number(v, k.format), textOf(ctx, k));
  });
}

const insights = (ctx: Ctx, d: Report) => h("ul", { class: ctx.part("insights") }, d.insights.map((x, i) =>
  h("li", { key: i, class: ctx.part("insight"), "data-tone": x.tone },
    h("span", { class: "aui-report__mark", "aria-hidden": "true" }, Icon(TONES[x.tone], 16)),
    h("div", {},
      h("p", { class: ctx.part("insightTitle") }, h("span", { class: "aui-sr" }, ctx.label(x.tone)), x.title),
      x.detail && h("p", { class: ctx.part("insightDetail") }, x.detail)))));

function cell(ctx: Ctx, v: unknown, col: Partial<ReportColumn>, max: number): HTMLElement {
  const { format, label } = ctx;
  if (!finite(v)) return h("td", {}, str(v) ?? label("noValue"));
  if (col.delta === true) {
    const sign = Math.sign(v);
    return h("td", {}, h("span", { class: "aui-report__change aui-num", "data-tone": !sign ? "flat" : (sign > 0) === (col.upIsGood !== false) ? "good" : "bad" },
      h("span", { class: "aui-sr" }, saidDelta(ctx, v)),
      h("span", { "aria-hidden": "true" }, sign !== 0 && Icon(sign > 0 ? "up" : "down", 12), format.number(Math.abs(v), { style: "percent" }))));
  }
  const text = format.number(v, col.format);
  return h("td", { class: "aui-num" }, col.bar === true && max > 0
    ? h("span", { class: "aui-report__share" }, h("span", { class: "aui-report__track", "aria-hidden": "true" }, h("span", { class: "aui-report__fill", style: { inlineSize: `${Math.max(0, (v / max) * 100)}%` } })), text)
    : text);
}

type Table = NonNullable<Report["table"]>;
const numeric = (t: Table, at: number) => at >= 0 && t.rows.some((r) => finite(r.values[at]));
const orderWord = (number: boolean, dir: Dir) => (number ? (dir === "desc" ? "highToLow" : "lowToHigh") : dir === "asc" ? "aToZ" : "zToA");

/** The user's sort, while its column is there, and the rows in its order. */
function order(ctx: Ctx, t: Table, v: View | undefined) {
  const s = v?.sort, on = s && (s.at < 0 ? t.rowLabel === s.name : t.columns.some(({ col, at }) => at === s.at && col.label === s.name)) ? s : undefined;
  if (!on) return { rows: t.rows };
  const number = numeric(t, on.at);
  const keys = t.rows.map((r) => (on.at < 0 ? r.label : value(r.values[on.at]) ? r.values[on.at] : undefined)).map((k) => (number && !finite(k) ? undefined : k));
  return { on, rows: sortOrder(keys, on.dir, ctx.locale).map((i) => t.rows[i]!) };
}

/** What is in the table's panel. A sort draws it again by itself: the rest of the page stays as it is. */
function table(ctx: Ctx, t: Table, view: View, more: Child): Child[] {
  const { part, label, format } = ctx;
  const { on, rows } = order(ctx, t, view);
  const rest = t.rows.length - Math.min(t.limit, t.rows.length);
  /** Numbers from the highest and texts from A first, then the other way, then the data's order. */
  const press = (e: Event, at: number, name: string) => {
    const number = numeric(t, at), start: Dir = number ? "desc" : "asc", back: Dir = number ? "asc" : "desc";
    const dir = on?.at !== at ? start : on.dir === start ? back : undefined;
    view.sort = dir && { at, name, dir };
    view.say = dir ? label("sorted", { column: name, order: label(orderWord(number, dir)) }) : label("unsorted");
    patch((e.currentTarget as Element).closest(".aui-report__panel")!, ...table(ctx, t, view, more));
    view.fit?.();
  };
  const head = (at: number, name: string) => {
    const mine = on?.at === at;
    return h("th", { scope: "col", "aria-sort": mine ? (on.dir === "asc" ? "ascending" : "descending") : null }, t.rows.length < 2 ? name
      : h("button", { ...control("input", "sort", at < 0 ? "row" : String(at)), class: part("sort"), type: "button", onclick: (e: Event) => press(e, at, name) },
        name, h("span", { class: "aui-report__arrow", "data-dir": mine ? on.dir : null }, Icon(mine ? "chevron" : "sort", 11))));
  };
  const max = t.columns.map(({ at }) => Math.max(0, ...t.rows.map((r) => (finite(r.values[at]) ? r.values[at] as number : 0))));
  return [
    // Wider than the page, it scrolls: then live() makes it a stop for the keys.
    h("div", { class: "aui-report__scroll", role: "group", "aria-labelledby": `${view.id}-breakdown` },
      h("table", { class: part("table") },
        h("caption", { class: "aui-sr" }, t.title),
        h("thead", {}, h("tr", {}, t.rowLabel ? head(-1, t.rowLabel) : h("td", {}), t.columns.map(({ col, at }) => head(at, col.label!)))),
        h("tbody", {}, rows.slice(0, t.limit).map((r, i) => h("tr", { key: i, class: part("row") },
          h("th", { scope: "row" }, h("span", { class: "aui-report__rank aui-num", "aria-hidden": "true" }, format.number(i + 1)), r.label),
          t.columns.map(({ col, at }, c) => cell(ctx, r.values[at], col, max[c]!))))))),
    h("span", { class: "aui-sr", role: "status" }, view.say),
    (rest > 0 || t.csv) && h("div", { class: part("more") }, h("span", {}, rest > 0 && label(rest === 1 ? "moreRow" : "moreRows", { n: format.number(rest) })),
      t.csv && DownloadButton({
        className: part("csv"), label: str(t.csv.label) ?? label("csv"), filename: `${(str(t.csv.filename) ?? (t.title || "report")).replace(/\.csv$/i, "")}.csv`, variant: "link",
        labels: { done: (p) => label("csvDone", p), failed: () => label("csvFailed") },
        onDownload: () => ctx.track("downloaded"),
        content: () => toCsv(order(ctx, t, view).rows.map((r) => ({ row: r.label, ...Object.fromEntries(r.values.map((x, i) => [`c${i}`, x])) })),
          [{ key: "row", label: t.rowLabel }, ...t.all.map(({ col, at }) => ({ key: `c${at}`, label: col.label }))]),
      }),
      rest > 0 && more)];
}

function link(ctx: Ctx, name: string, href: string, cls: string, ...children: Child[]): HTMLElement {
  return h("a", {
    ...control("leave", name), class: cls, href,
    onclick: (e: Event) => {
      ctx.track("link_clicked");
      if (!ctx.emit("linkClick", { href })) e.preventDefault();
    },
  }, children);
}

const eyebrow = (ctx: Ctx, d: Report) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon("chart", 12), d.eyebrow ?? ctx.label("eyebrow"));

const meta = (ctx: Ctx, d: Report): Child => [
  (d.period || d.updated) && h("p", { class: ctx.part("meta") },
    d.period && h("span", { class: ctx.part("period") }, d.period),
    d.updated && h("span", { class: ctx.part("updated") }, ctx.label("updated", { when: d.updated }))),
  d.periods.length > 0 && h("div", { key: "periods", class: ctx.part("periods"), role: "group", "aria-label": ctx.label("periods") }, periodButtons(ctx, d)),
];

/** The one that was asked for is busy until its numbers are here: the page still shows the other one's. */
function periodButtons(ctx: Ctx, d: Report): Child[] {
  const view = viewOf(ctx), asked = view.asked;
  return d.periods.map((p) => h("button", {
    ...control("input", "period", p.id), key: p.id, class: "aui-report__periodBtn", type: "button", "aria-pressed": String(p.id === d.periodId), "aria-busy": p.id === asked?.id && "true",
    onclick: (e: Event) => {
      if (p.id === (view.asked?.id ?? d.periodId)) return;
      const group = (e.currentTarget as Element).parentElement!;
      view.asked = p.id === d.periodId ? undefined : { id: p.id, data: ctx.data };
      patch(group, ...periodButtons(ctx, d));
      ctx.track("period_changed");
      ctx.emit("periodChange", { id: p.id });
    },
  }, p.id === asked?.id && Spinner(), p.label));
}

/** "and 3 more", where something is past its maximum. */
const past = (ctx: Ctx, n: number, word: "notShown" | "moreSeries" | "moreColumns" = "notShown") => n > 0 && h("p", { class: "aui-report__rest" }, ctx.label(word, { count: ctx.format.number(n) }));

/** Draws the page. Returns the cleanup of what follows it: the chart's fit, the section the user is at, the table's width. */
function page(ctx: Ctx, d: Report): () => void {
  const { part, label, root } = ctx;
  const view = viewOf(ctx);
  let chart: Plot | undefined;
  const sections: { key: Key; title: string; tab: string; body: Child }[] = [];
  const add = (key: Key, title: string, body: Child, tab = title) => sections.push({ key, title, tab, body });

  if (d.kpis.length) add("overview", label("overview"), [h("div", { class: part("kpis"), "data-n": Math.min(4, d.kpis.length) }, d.kpis.map((k) => kpiTile(ctx, k))), past(ctx, d.moreKpis)]);
  if (d.chart) {
    const line = d.chart.type === "line";
    // The page's and the panel's padding and border, as in styles.css.
    chart = plot(ctx, { ...d.chart, plain: true, height: { full: 240, compact: 200 }, size: (w) => (w <= 520 ? [w - 58, 200] : [Math.min(w, 960) - 98, 240]) });
    add("chart", label(line ? "trend" : "chart"), [h("div", { class: `aui-report__panel ${part("chart")}` },
      h("div", { class: "aui-report__chartHead" }, d.chart.title && h("h4", { class: part("chartTitle") }, d.chart.title), chart.legend),
      chart.box, chart.table), past(ctx, d.chart.more, "moreSeries")]);
  }
  if (d.table) add("breakdown", d.table.title || label("breakdown"), [h("div", { class: "aui-report__panel" }, table(ctx, d.table, view, d.link && link(ctx, "see-all", d.link.href, "aui-btn aui-btn--link", label("seeAll"), Icon("chevron", 14)))), past(ctx, d.table.moreColumns, "moreColumns")], label("breakdown"));
  if (d.insights.length) add("insights", label("insights"), [insights(ctx, d), past(ctx, d.moreInsights)]);

  const at = sections.some((s) => s.key === view.at) ? view.at : sections[0]?.key;
  const section = (key: Key) => root.querySelector<HTMLElement>(`[data-section="${key}"]`);
  const tabs = () => root.querySelectorAll<HTMLElement>(".aui-report__tab");
  const mark = (key: Key) => {
    view.at = key;
    tabs().forEach((t) => t.setAttribute("aria-current", String(t.getAttribute("data-go") === key)));
  };
  const go = (key: Key) => {
    const el = section(key);
    el?.scrollIntoView?.({ behavior: motionOff(root) ? "auto" : "smooth", block: "start" });
    el?.querySelector<HTMLElement>(".aui-report__heading")?.focus({ preventScroll: true });
    mark(key);
  };

  patch(root, h("article", { class: part("page"), "aria-label": d.title || null },
    h("div", { class: "aui-report__inner" },
      h("header", {},
        h("div", { class: "aui-report__top" }, eyebrow(ctx, d),
          d.link && link(ctx, "open-in-app", d.link.href, `aui-btn aui-btn--ghost ${part("link")}`, Icon("external", 14), h("span", {}, d.link.label))),
        d.title && h("h2", { class: part("title") }, d.title),
        meta(ctx, d),
        d.summary && h("p", { class: part("summary") }, d.summary)),
      sections.length > 2 && [
        h("div", { class: "aui-report__edge", "aria-hidden": "true" }),
        h("nav", { class: part("nav"), "aria-label": label("sections"), "data-stuck": view.stuck },
          sections.map((s) => h("button", { ...control("input", "section", s.key), key: s.key, class: part("tab"), type: "button", "data-go": s.key, "aria-current": String(s.key === at), onclick: () => go(s.key) }, s.tab))),
      ],
      sections.map((s) => h("section", { key: s.key, class: part("section"), "data-section": s.key, "aria-labelledby": `${view.id}-${s.key}` },
        h("h3", { class: part("heading"), id: `${view.id}-${s.key}`, tabindex: "-1" }, s.title),
        s.body)),
      h("p", { class: part("foot") }, label("askMe")))));

  count(ctx, d.kpis);
  const off: (() => void)[] = [];
  if (chart) off.push(chart.live());
  const scroll = root.querySelector<HTMLElement>(".aui-report__scroll");
  if (scroll) {
    const fit = () => (scroll.scrollWidth > scroll.clientWidth + 1 ? scroll.setAttribute("tabindex", "0") : scroll.removeAttribute("tabindex"));
    view.fit = fit;
    if (typeof ResizeObserver === "undefined") fit();
    else { // it calls at once, before the browser paints
      const sizes = new ResizeObserver(fit);
      sizes.observe(scroll);
      off.push(() => sizes.disconnect());
    }
  }
  const nav = root.querySelector<HTMLElement>(".aui-report__nav");
  if (nav && typeof IntersectionObserver !== "undefined") {
    // The tab of the topmost section in the upper half of the page, below the tabs.
    const seen = new Set<string>();
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) seen[e.isIntersecting ? "add" : "delete"](e.target.getAttribute("data-section")!);
      const top = sections.find((s) => seen.has(s.key));
      // Where the user went with a tab counts while they are there: the last section may never reach the top.
      const here = section(view.at!)?.querySelector(".aui-report__heading") === (root.getRootNode() as Document).activeElement;
      if (top && !here) mark(top.key);
    }, { rootMargin: "-64px 0px -55% 0px" });
    sections.forEach((s) => io.observe(section(s.key)!));
    const edge = new IntersectionObserver(([e]) => {
      view.stuck = !e!.isIntersecting && e!.boundingClientRect.top < nav.getBoundingClientRect().top - 2;
      nav.toggleAttribute("data-stuck", view.stuck);
    });
    edge.observe(root.querySelector(".aui-report__edge")!);
    off.push(() => {
      io.disconnect();
      edge.disconnect();
    });
  }
  return () => off.forEach((f) => f());
}

// ---------- the card ----------

/** The card's line: the period and when it was read, else the first number. */
const line = (ctx: Ctx, d: Report): string | undefined =>
  [d.period, d.updated && ctx.label("updated", { when: d.updated })].filter(Boolean).join(" · ") || (d.kpis[0] && ctx.label("kpi", { label: d.kpis[0].label, value: textOf(ctx, d.kpis[0]) }));

// ---------- for the agent ----------

/** What shows, in a sentence and as lists. */
function describe(ctx: Ctx): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const d = clean(ctx.data), is = d.title ? `"${d.title}"` : "The report";
  if (ctx.size === "compact") return narrowScreen(d.title);
  const numbers = d.kpis.map((k) => `${k.label} ${textOf(ctx, k)}${finite(k.delta?.value) ? ` (${saidDelta(ctx, k.delta.value)})` : ""}`);
  const says = numbers.length ? ` It shows ${numbers.join(", ")}.` : "";
  const rows = d.table && order(ctx, d.table, views.get(ctx.root));
  const at = ctx.root.querySelector('.aui-report__tab[aria-current="true"]')?.textContent ?? undefined;
  return {
    text: `${is} is on the screen${at ? `, at ${at}` : ""}.${says}`,
    shown: { section: at, period: d.periods.find((p) => p.id === d.periodId)?.label ?? d.period, sortedBy: rows?.on?.name, numbers: d.kpis.map((k) => k.label), chart: d.chart?.title, rows: rows?.rows.slice(0, d.table!.limit).map((r) => r.label), findings: d.insights.map((x) => x.title) },
  };
}

// ---------- states ----------

const four = [0, 1, 2, 3];

/** The page in a state: its header above the report in bones, or a centered empty or error block. */
function pageState(ctx: Ctx, d: Report): void {
  const { part, label } = ctx;
  const loading = ctx.view === "loading";
  const heading = (w: string, i: number) => h("div", { class: "aui-report__sk-heading" }, bone(w, "11px", { i }));
  const body = loading ? h("div", { "aria-hidden": "true" },
    h("div", { class: "aui-report__sk-nav" }, [72, 56, 84, 64].map((w, i) => bone(`${w}px`, "26px", { cls: "aui-bone--box", i }))),
    h("div", { class: "aui-report__section" }, heading("80px", 0),
      h("div", { class: "aui-report__kpis", "data-n": 4 }, four.map((i) => h("div", { class: "aui-report__sk-kpi" }, bone("48%", "9px", { i }), bone("64%", "22px", { i }), bone("38%", "14px", { i }), bone("100%", "26px", { i }))))),
    h("div", { class: "aui-report__section" }, heading("64px", 2),
      h("div", { class: "aui-report__panel aui-report__chart" }, bone("34%", "11px", { i: 2 }),
        h("div", { class: "aui-report__sk-bars" }, [76, 86, 83, 99, 104, 115, 110, 126, 133, 142, 151, 173].map((y, i) => h("span", {}, bone("100%", `${y}px`, { i: i % 6 })))))),
    h("div", { class: "aui-report__section" }, heading("110px", 4),
      h("div", { class: "aui-report__panel" }, [30, 26, 22, 24].map((w, i) => h("div", { class: "aui-report__sk-row" }, bone(`${w}%`, "10px", { i }), bone("48px", "10px", { i }), bone("72px", "10px", { i }), bone("44px", "10px", { i }))))))
    : h("div", { class: "aui-report__st-box" }, h("div", { class: "aui-report__st-panel" }, stateBlock(ctx)));
  patch(ctx.root, h("div", {
    class: `${part("page")} aui-report__state`, role: loading ? "status" : null, "aria-busy": loading ? "true" : null, "aria-live": loading ? "polite" : null,
  },
    loading && h("span", { class: "aui-sr" }, label("loading")),
    h("div", { class: "aui-report__inner" },
      eyebrow(ctx, d),
      d.title ? h("h2", { class: part("title") }, d.title) : loading && h("h2", { class: part("title") }, bone("56%", "24px")),
      meta(ctx, d) || (loading && h("div", { class: part("meta"), "aria-hidden": "true" }, bone("160px", "10px"))),
      loading && h("div", { class: `${part("summary")} aui-sk-lines`, "aria-hidden": "true" }, bone("94%", "11px"), bone("68%", "11px")),
      body)));
}

// ---------- the definitions ----------

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The report was first shown with its data." },
  link_clicked: { doc: "The user clicked the link to the full report (also when your onLinkClick handles it)." },
  period_changed: { doc: "The user picked another period (data.periods). Which one is never sent." },
  downloaded: { doc: "The user downloaded the CSV file (table.csv). What is in it is never sent." },
};
const LINK_CLICK: EventDoc = { detail: "{ href: string }", cancelable: true, doc: "The link to the full report was clicked (in the header, or under the table). Prevent it (return false) to open it yourself." };

const PERIOD_CHANGE: EventDoc = { detail: "{ id: string }", doc: "The user picked another of data.periods. Load it and pass the new data with its periodId; the button is busy until then." };

// Module-level values here are plain literals (no spread, no property read): anything else keeps this component in
// every bundle, even one that imports only applyTheme.
const WHEN_TO_USE = "The user asks how something did over a period and the answer needs room: a few headline numbers, a trend, a breakdown and what stands out. The agent explains it beside the chat.";
const WHEN_NOT_TO_USE = "A few numbers that fit in the chat (KpiTiles). One trend (Chart). Data the user edits (TableCanvas or FormCanvas). Raw exports with hundreds of rows (link to your app).";

/** ReportCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<ReportCanvasData, never, ReportCanvasCardProps> = {
  name: "ReportCanvas.Card",
  tag: "aui-report-canvas-card",
  block: "report",
  kind: "read-only",
  meta: { title: "Report, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  parts: reportParts,
  labels: reportLabels,
  props: ["open"],
  events: { ready: READY_EVENT, open: OPEN_EVENT, retry: RETRY_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: { shown: { doc: "The card was first shown with its data." } },
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  describe: (ctx) => (ctx.view === "ready" ? cardScreen(ctx, "report", clean(ctx.data).title, "the report") : {}),
  render(ctx) {
    const d = clean(ctx.data);
    drawCard(ctx, d.title, line(ctx, d));
  },
};

export const ReportCanvas = /* @__PURE__ */ defineComponent<ReportCanvasData, never, ReportCanvasProps>({
  name: "ReportCanvas",
  tag: "aui-report-canvas",
  block: "report",
  kind: "canvas",
  meta: { title: "Report", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: reportParts,
  labels: reportLabels,
  events: { ready: READY_EVENT, retry: RETRY_EVENT, linkClick: LINK_CLICK, periodChange: PERIOD_CHANGE, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: TRACKS,
  reports: [{ from: "onReady", means: "displayed", result: "The report was shown; the agent has nothing to wait for, and answers from the same data." }],
  canvas: { role: "report", editable: false },
  describe,
  render(ctx) {
    const d = clean(ctx.data);
    if (ctx.size === "compact") return drawNarrow(ctx, d.title);
    const view = viewOf(ctx), asked = view.asked, had = focusIn(ctx.root)?.closest<HTMLElement>(".aui-report__periodBtn")?.dataset.fsControl;
    // Other data, or the end of the loading: the answer to the period that was asked for.
    if (asked && (ctx.data !== asked.data || (asked.loading && ctx.view !== "loading"))) view.asked = undefined;
    else if (asked) asked.loading ||= ctx.view === "loading";
    const off = ctx.view === "ready" ? page(ctx, d) : pageState(ctx, d);
    // The page and its loading are two drawings: the focus goes along.
    if (had && !focusIn(ctx.root)) focusOn([...ctx.root.querySelectorAll<HTMLElement>(".aui-report__periodBtn")].find((b) => b.dataset.fsControl === had));
    return off;
  },
  card: cardDef,
}, schema) as Omit<Component<ReportCanvasProps>, "Card"> & { readonly Card: Component<ReportCanvasCardProps> };
