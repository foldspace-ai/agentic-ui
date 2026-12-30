// The drawing Chart and ReportCanvas share: lines and bars on an axis (plain SVG), their legend, the readout under the
// pointer or the arrow keys, what a screen reader hears, and every number as a table.
import { control } from "../core/control.ts";
import { h, patch, type Child } from "../core/dom.ts";
import { uid } from "../core/ids.ts";
import type { NumberFormat, RenderContext } from "../core/types.ts";
import { Icon } from "./Icon.ts";

type Ctx = RenderContext<any, any, any>;

/** A series as it is drawn: one finite value per label, or null where it is missing. k: its place among its kind (its color, texture and mark). */
export interface Series { name: string; values: (number | null)[]; compare: boolean; k: number }

export interface PlotInput {
  type: "line" | "bar";
  title: string;
  labels: string[];
  series: Series[];
  stacked?: boolean;
  /** As a report draws it: straight lines, the compare series as bars beside the others, and a legend that only names the series. */
  plain?: boolean;
  format?: NumberFormat;
  /** false: up is bad. */
  good?: boolean;
  /** The plot's height in CSS, in each size: what is drawn where there is no page to ask (the server). */
  height: { compact: number; full: number };
  /** The plot's size in CSS, in a component this wide with this padding: so the first drawing is the real one. */
  size(width: number, pad: number): [w: number, h: number];
}

export interface Plot {
  /** One key per series (plain: one name per series); null with a single one. */
  legend: HTMLElement | null;
  box: HTMLElement;
  table: HTMLElement | null;
  /** After the patch: fits the drawing to its box and follows it. Returns the cleanup. */
  live(): () => void;
}

/** What outlives a redraw, by the component's root. at: the label the readout is on (-1: none). on: the series pointed at there; the others fade. */
interface Memory { id: string; off: Set<string>; at: number; on?: string; w?: number; h?: number; font: string; r: number; tip?: [number, number]; pen?: CanvasRenderingContext2D | null }
const memories = new WeakMap<object, Memory>();

const MAX_LABELS = 366;
const round = (n: number) => Math.round(n * 10) / 10;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
/** The frame the server sends marks formatted text with these (react/frame.ts); they have no width. */
const MARKS = /[\ue000\ue001]/g;

// ---------- the data ----------

export const cleanLabels = (raw: unknown): string[] =>
  (Array.isArray(raw) ? raw.slice(0, MAX_LABELS) : []).map((l) => (typeof l === "string" || typeof l === "number" ? String(l) : ""));

/** Up to three series, then the first compare series: named, each name once, one finite value per label (else null: it is missing). */
export function cleanSeries(raw: unknown, n: number): Series[] {
  const names = new Set<string>();
  const main: Series[] = [], compare: Series[] = [];
  for (const s of Array.isArray(raw) ? raw : []) {
    if (typeof s?.name !== "string" || !s.name || names.has(s.name)) continue;
    const list = s.compare === true ? compare : main;
    if (list.length >= (s.compare === true ? 1 : 3)) continue;
    names.add(s.name);
    const values = Array.from({ length: n }, (_, i) => {
      const v = Array.isArray(s.values) ? s.values[i] : null;
      return typeof v === "number" && Math.abs(v) < 1e300 ? v : null;
    });
    list.push({ name: s.name, values, compare: s.compare === true, k: list.length });
  }
  return [...main, ...compare];
}

/** There is a value to draw. */
export const hasValue = (s: Series): boolean => s.values.some((v) => v !== null);
/** The main series of one label, added up; null when all of them are missing there. */
export const totalAt = (main: Series[], i: number): number | null => {
  const there = main.flatMap((s) => s.values[i] ?? []);
  return there.length ? sum(there) : null;
};

/** A change in percent, to one digit. None from 0, or where a value is missing. */
export const changeOf = (now: number | null, then: number | null): number | undefined => (then && now !== null ? Math.round(((now - then) / Math.abs(then)) * 1000) / 10 : undefined);

// ---------- the math ----------

/** Steps of 1, 2, 2.5 or 5 (times ten) that cover lo to hi: about `count` of them. */
export function scale(lo: number, hi: number, count: number): number[] {
  const size = Math.max(Math.abs(lo), Math.abs(hi));
  if (hi === lo) hi = lo + Math.max(1, size / 1000);
  else if (hi - lo < size / 1e9) hi = lo + size / 1e9; // a step too small to count in
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 2.5, 5].find((m) => m * mag >= raw) ?? 10) * mag;
  const ticks: number[] = [];
  for (let k = Math.floor(lo / step); k <= Math.ceil(hi / step); k++) ticks.push(Number((k * step).toPrecision(12)));
  return ticks;
}

/** The points in a row without a gap. */
function runsOf(pts: ([number, number] | null)[]): [number, number][][] {
  const runs: [number, number][][] = [];
  pts.forEach((p, i) => { if (p) { if (i && pts[i - 1]) runs.at(-1)!.push(p); else runs.push([p]); } });
  return runs;
}

const straightPath = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${round(x)} ${round(y)}`).join("");

/** A smooth line through every point that never goes past one (monotone cubic). */
export function smoothPath(pts: [number, number][]): string {
  const n = pts.length;
  if (n < 3) return straightPath(pts);
  const dx = (i: number) => pts[i + 1]![0] - pts[i]![0];
  const slope = (i: number) => (pts[i + 1]![1] - pts[i]![1]) / dx(i);
  const t = pts.map((_, i) => {
    if (!i || i === n - 1) return 0;
    const a = slope(i - 1), b = slope(i);
    const p = (a * dx(i) + b * dx(i - 1)) / (dx(i - 1) + dx(i));
    return (Math.sign(a) + Math.sign(b)) * Math.min(Math.abs(a), Math.abs(b), 0.5 * Math.abs(p)) || 0;
  });
  t[0] = (3 * slope(0) - t[1]!) / 2;
  t[n - 1] = (3 * slope(n - 2) - t[n - 2]!) / 2;
  let d = `M${round(pts[0]![0])} ${round(pts[0]![1])}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = pts[i]!, [x1, y1] = pts[i + 1]!, third = dx(i) / 3;
    d += `C${round(x0 + third)} ${round(y0 + t[i]! * third)} ${round(x1 - third)} ${round(y1 - t[i + 1]! * third)} ${round(x1)} ${round(y1)}`;
  }
  return d;
}

/** A bar from its base to its value, the corners at the top rounded. */
function barPath(x: number, w: number, base: number, top: number, r: number): string {
  if (top >= base || r <= 0) return `M${round(x)} ${round(base)}h${round(w)}V${round(top)}H${round(x)}Z`;
  const c = Math.min(r, base - top, w / 2);
  return `M${round(x)} ${round(base)}V${round(top + c)}Q${round(x)} ${round(top)} ${round(x + c)} ${round(top)}H${round(x + w - c)}Q${round(x + w)} ${round(top)} ${round(x + w)} ${round(top + c)}V${round(base)}Z`;
}

// ---------- pieces ----------

export const colorOf = (s: Series) => (s.compare ? "aui-plot--cmp" : `aui-plot--s${s.k}`);

/** Up, down or flat: an arrow, the percent, and a word for screen readers. */
export function deltaPill(ctx: Ctx, delta: number, good: boolean, cls = ""): HTMLElement {
  const sign = Math.sign(delta);
  return h("span", { class: ["aui-plot__delta aui-num", cls], "data-tone": !sign ? "flat" : (sign > 0) === good ? "good" : "bad" },
    sign !== 0 && Icon(sign > 0 ? "up" : "down", 12), ctx.format.number(Math.abs(delta), { style: "percent" }));
}

/** The change in words: "up 12%". */
export const saidDelta = (ctx: Ctx, delta: number, digits = 1): string =>
  (delta ? ctx.label(delta > 0 ? "deltaUp" : "deltaDown", { percent: ctx.format.number(Math.abs(delta), { style: "percent", digits }) }) : ctx.label("noChange"));

/** A line's own mark, so it is told from the others without its color: a circle, a square, a diamond. */
function mark(k: number, x: number, y: number, r: number, props: object): Child {
  const size = round(r * 1.8), d = round(r * 1.35);
  return k === 1 ? h("rect", { ...props, x: round(x - size / 2), y: round(y - size / 2), width: size, height: size })
    : k === 2 ? h("path", { ...props, d: `M${round(x)} ${round(y - d)}l${d} ${d}l${-d} ${d}l${-d} ${-d}Z` })
    : h("circle", { ...props, cx: round(x), cy: round(y), r });
}

/** A bar's fill: its color, with a texture on all but the first series. */
const texture = (s: Series) => (s.compare ? "c" : s.k);
const fillOf = (id: string, s: Series) => (texture(s) ? `url(#${id}-t${texture(s)}) currentColor` : "currentColor");

/** A series' sample, in the legend and the readout: drawn as the series is. */
function swatch(id: string, d: PlotInput, s: Series, marked: boolean): HTMLElement {
  const bar = d.type === "bar" && (!s.compare || d.plain);
  return h("svg", { class: `aui-plot__sw ${colorOf(s)}`, "data-mark": s.compare ? "cmp" : s.k, viewBox: bar ? "0 0 10 10" : "0 0 16 10", "aria-hidden": "true", focusable: "false" },
    s.compare && !bar ? h("line", { class: "aui-plot__swline", x1: 1, x2: 15, y1: 5, y2: 5, "stroke-dasharray": "3.5 3" })
      : bar ? h("rect", { class: "aui-plot__swbar", width: 10, height: 10, fill: fillOf(id, s) })
      : [h("line", { class: "aui-plot__swline", x1: 1, x2: 15, y1: 5, y2: 5 }), marked && mark(s.k, 8, 5, 3, { class: "aui-plot__swmark" })]);
}

// ---------- in words ----------

/** What a screen reader hears for lines and bars; the numbers follow in the table. */
function summary(ctx: Ctx, d: PlotInput): string {
  const { label } = ctx;
  const f = (v: number) => ctx.format.number(v, d.format);
  const n = d.labels.length, s = d.series.find((x) => !x.compare && hasValue(x));
  if (!n || !s) return d.title ? label("saidNoData", { title: d.title }) : label("noData");
  const v = s.values;
  let hi = v.findIndex((x) => x !== null), lo = hi;
  v.forEach((x, i) => { if (x === null) return; if (x > v[hi]!) hi = i; if (x < v[lo]!) lo = i; });
  const change = n > 1 ? changeOf(v[n - 1]!, v[0]!) : undefined;
  const others = d.series.filter((x) => x !== s).map((x) => x.name);
  return [
    label("said", {
      kind: label(d.type === "line" ? "lineChart" : d.stacked ? "stackedChart" : "barChart"), title: d.title, first: d.labels[0], last: d.labels[n - 1],
      name: s.name, high: d.labels[hi], highValue: f(v[hi]!), low: d.labels[lo], lowValue: f(v[lo]!),
    }),
    change != null && label("saidChange", { change: saidDelta(ctx, Math.round(change), 0) }),
    others.length > 0 && label("saidOthers", { names: others.join(", ") }),
    label("saidTable"),
  ].filter(Boolean).join(" ");
}

/** A number of the data as text; a dash where it is missing. */
export const amount = (ctx: Ctx, v: number | null, f?: NumberFormat): string => (v === null ? "\u2013" : ctx.format.number(v, f));

/** Every number, for screen readers. */
export function numbersTable(title: string, head: string[], rows: string[][]): HTMLElement {
  // In a box: a table takes no height smaller than its rows, so hidden by itself it makes the page taller.
  const th = (scope: string, t?: string) => (t?.trim() ? h("th", { scope }, t) : h("td", {}));
  return h("div", { class: "aui-sr" }, h("table", {}, title && h("caption", {}, title),
    h("thead", {}, h("tr", {}, head.map((t) => th("col", t)))),
    h("tbody", {}, rows.map(([first, ...cells]) => h("tr", {}, th("row", first), cells.map((c) => h("td", {}, c)))))));
}

// ---------- the plot ----------

/** Where the readout goes: next to x, away from the point at y. */
interface Spot { x: number; y: number; reach: number; top: number; bottom: number }

/** The drawing at the size in memory. `spot`: where the readout's point is. */
function draw(ctx: Ctx, d: PlotInput, m: Memory): { svg: Child; tip: Child; spot?: Spot; indexAt(px: number): number; seriesAt(i: number, px: number, py: number): string | undefined } {
  const { label, format } = ctx;
  const W = Math.max(120, m.w ?? (ctx.size === "compact" ? 330 : 640)), H = Math.max(80, m.h ?? d.height[ctx.size]);
  const n = d.labels.length, bar = d.type === "bar";
  const shown = d.series.filter((s) => !m.off.has(s.name));
  const main = shown.filter((s) => !s.compare), cmp = shown.find((s) => s.compare);
  const stacked = bar && !!d.stacked && main.length > 1;
  const totals = d.labels.map((_, i) => sum(main.map((s) => Math.max(0, s.values[i] ?? 0))));
  const measure = (t: string) => {
    const text = t.replace(MARKS, "");
    if (!m.pen) return text.length * 6.4;
    m.pen.font = `11px ${m.font}`;
    return m.pen.measureText(text).width + 1;
  };

  // The axis: the tightest one whose lines stay 26px apart, so its numbers never touch.
  const given = (stacked ? [...totals, ...(cmp?.values ?? [])] : shown.flatMap((s) => s.values)).filter((v) => v !== null), values = given.length ? given : [0];
  let lo = Math.min(...values), hi = Math.max(...values);
  if (bar || (lo >= 0 && lo < hi * 0.5)) lo = Math.min(0, lo);
  if (bar) hi = Math.max(0, hi);
  const top = 10, bottom = H - 24, ph = bottom - top;
  const ticks = d.plain ? scale(lo, hi, H < 210 ? 3 : 4) : [5, 4, 3, 2].map((c) => scale(lo, hi, c)).filter((t) => ph / (t.length - 1) >= 26)
    .sort((a, b) => (a.at(-1)! - a[0]!) - (b.at(-1)! - b[0]!) || a.length - b.length)[0] ?? scale(lo, hi, 1);
  const t0 = ticks[0]!, t1 = ticks.at(-1)!;
  let axis = ticks.map((t) => format.short(t, d.format));
  if (new Set(axis).size < ticks.length) { // too close together to be short
    const digits = Math.min(20, Math.max(0, 1 - Math.floor(Math.log10(ticks[1]! - t0))));
    axis = ticks.map((t) => format.number(t, { ...d.format, digits }));
  }
  const left = Math.min(W / 2, Math.ceil(Math.max(...axis.map(measure))) + 10), right = W - (bar ? 0 : 8), pw = right - left;
  const Y = (v: number) => top + ph - ((v - t0) / (t1 - t0 || 1)) * ph;
  const band = pw / n;
  const X = (i: number) => (bar ? left + band * (i + 0.5) : left + (n === 1 ? pw / 2 : (i / (n - 1)) * pw));

  // The labels below: every so many, counted from the last (the latest period always has its own).
  const limit = W * 0.4;
  const cut = (t: string) => {
    if (measure(t) <= limit) return t;
    let end = Math.min(t.length, Math.ceil(limit / 4));
    while (end > 1 && measure(`${t.slice(0, end)}…`) > limit) end--;
    return `${t.slice(0, end).trimEnd()}…`;
  };
  const names = d.labels.map(cut), widths = names.map(measure);
  const every = Math.max(1, Math.ceil((Math.max(...widths) + 12) / (bar ? band : n > 1 ? pw / (n - 1) : pw)));
  const below: Child[] = [];
  let edge = Infinity;
  for (let i = n - 1; i >= 0; i -= every) {
    const w = widths[i]!, x = Math.min(W - w / 2, Math.max(w / 2, X(i)));
    if (x + w / 2 + 8 > edge) continue;
    edge = x - w / 2;
    below.unshift(h("text", { class: "aui-plot__x", x: round(x), y: H - 6, "text-anchor": "middle" }, names[i]));
  }

  const at = m.at, on = at >= 0 && at < n;
  const dim = (i: number) => on && i !== at && "aui-plot__bar--dim";
  const one = on && shown.length > 1 && shown.some((s) => s.name === m.on) ? m.on : undefined;
  const seriesClass = (s: Series) => ["aui-plot__series", colorOf(s), one !== undefined && s.name !== one && "aui-plot__series--dim"];
  /** The line within reach of the pointer. */
  let seriesAt = (i: number, _px: number, py: number): string | undefined => {
    const away = (s: Series) => (s.values[i] == null ? Infinity : Math.abs(Y(s.values[i]!) - py));
    const near = [...shown].sort((a, b) => away(a) - away(b))[0];
    return near && away(near) <= 24 ? near.name : undefined;
  };
  let reach = 14;
  let marks: Child[];
  if (bar) {
    const cols = d.plain ? shown : main, ns = stacked ? 1 : Math.max(1, cols.length);
    const group = Math.min(band * (ns > 1 ? 0.78 : 0.6), ns * (d.plain ? 44 : stacked ? 36 : 28));
    const gap = ns > 1 ? Math.min(2, group * 0.05) : 0, bw = (group - gap * (ns - 1)) / ns, r = Math.min(m.r, bw / 2.5, 6);
    reach = group / 2 + 8;
    const zero = Y(Math.max(t0, Math.min(0, t1)));
    /** The bar the pointer is on: its column at any height (a small one is hard to hit), or its part of a stack. */
    seriesAt = (i, px, py) => {
      const x = px - (X(i) - group / 2), c = d.plain ? null : cmp?.values[i];
      if (x < -4 || x > group + 4) return undefined;
      if (c != null && Math.abs(Y(c) - py) <= 5) return cmp!.name;
      if (!stacked) return cols[Math.max(0, Math.min(ns - 1, Math.floor(x / (bw + gap))))]?.name;
      let from = 0;
      return cols.find((s) => {
        const v = Math.max(0, s.values[i] ?? 0), hit = v > 0 && py <= Y(from) && py >= Y(from + v);
        from += v;
        return hit;
      })?.name;
    };
    const sums = d.labels.map(() => 0);
    marks = cols.map((s, si) => h("g", { key: s.name, class: seriesClass(s) }, d.labels.map((_, i) => {
      const v = s.values[i] ?? null, x = X(i) - group / 2;
      if (v === null) return null;
      let path: string;
      if (stacked) {
        if (v <= 0) return null;
        const base = Y(sums[i]!) - (sums[i] ? 1.5 : 0), end = Y((sums[i]! += v)); // a hairline of paper between two
        const last = !cols.slice(si + 1).some((o) => (o.values[i] ?? 0) > 0);
        path = barPath(x, bw, base, last ? end : Math.min(end, base - 0.5), last ? r : 0);
      } else path = barPath(x + si * (bw + gap), bw, zero, Y(v), r);
      return h("path", { key: i, class: ["aui-plot__bar", dim(i)], d: path, fill: fillOf(m.id, s), style: { "--i": i } });
    })));
    // The compare series: a dashed mark over each group, with paper around it to stay legible on the bars.
    if (cmp && !d.plain) marks.push(h("g", { key: cmp.name, class: seriesClass(cmp) }, cmp.values.map((v, i) => {
      if (v === null) return null;
      const line = { x1: round(X(i) - group / 2 - 4), x2: round(X(i) + group / 2 + 4), y1: round(Y(v)), y2: round(Y(v)) };
      return [h("line", { class: "aui-plot__markbg", ...line }), h("line", { class: ["aui-plot__mark", dim(i)], ...line })];
    })));
  } else {
    // The compare line goes under the others; the first has the soft area and the halo.
    marks = [...(cmp ? [cmp] : []), ...main].map((s) => {
      const runs = runsOf(s.values.map((v, i) => (v === null ? null : [X(i), Y(v)]))), end = runs.at(-1)?.at(-1);
      const path = runs.map(d.plain ? straightPath : smoothPath), lead = s === main[0], here = on ? s.values[at] ?? null : null;
      // One value between two gaps has no line: a dot. The last value has its mark.
      const lone = runs.flatMap((r) => (r.length === 1 && (s.compare || r[0] !== end) ? r : []));
      return h("g", { key: s.name, class: seriesClass(s) },
        lead && n > 1 && h("path", { key: "area", class: "aui-plot__area", d: runs.map((r, i) => (r.length > 1 ? `${path[i]}L${round(r.at(-1)![0])} ${bottom}L${round(r[0]![0])} ${bottom}Z` : "")).join(""), fill: `url(#${m.id}-a)` }),
        h("path", { key: "line", class: ["aui-plot__line", s.compare ? "aui-plot__line--cmp" : "aui-plot__line--main"], d: path.join(""), pathLength: s.compare ? null : 1 }),
        n > 1 && lone.map(([x, y], i) => h("circle", { key: `lone${i}`, class: "aui-plot__lone", cx: round(x), cy: round(y), r: s.compare ? 1.75 : 2.5 })),
        lead && end && h("circle", { key: "halo", class: "aui-plot__halo", cx: round(end[0]), cy: round(end[1]), r: 7.5 }),
        !s.compare && end && mark(s.k, ...end, lead ? 4 : 3.4, { key: `end${s.k}`, class: "aui-plot__end", "data-mark": s.k }),
        h("circle", { key: "dot", class: "aui-plot__dot", cx: here === null ? 0 : round(X(at)), cy: here === null ? 0 : round(Y(here)), r: 4.25, visibility: here === null ? "hidden" : null }));
    });
  }

  const textures = bar ? d.series.filter((s) => (s.compare ? d.plain : s.k)) : [];
  const cross = on ? Math.round(X(at)) + 0.5 : 0;
  const svg = h("svg", { class: "aui-plot__svg", viewBox: `0 0 ${W} ${H}`, "aria-hidden": "true", focusable: "false" },
    h("defs", {},
      !bar && h("linearGradient", { id: `${m.id}-a`, class: "aui-plot--s0", x1: 0, y1: 0, x2: 0, y2: 1 },
        h("stop", { offset: "0%", "stop-color": "currentColor", "stop-opacity": main.length > 1 ? 0.12 : 0.22 }),
        h("stop", { offset: "100%", "stop-color": "currentColor", "stop-opacity": 0 })),
      textures.map((s) => h("pattern", { id: `${m.id}-t${texture(s)}`, class: colorOf(s), width: 6, height: 6, patternUnits: "userSpaceOnUse" },
        h("rect", { width: 6, height: 6, fill: "currentColor" }),
        s.compare || s.k === 1 ? h("path", { class: "aui-plot__tex", d: "M-1 1l2 -2M0 6l6 -6M5 7l2 -2" }) : h("circle", { class: "aui-plot__texdot", cx: 3, cy: 3, r: 1.1 })))),
    h("g", { class: "aui-plot__grid" },
      ticks.map((t, i) => {
        const y = Math.round(Y(t)) + 0.5;
        return [h("line", { class: t === 0 || (bar && !i) ? "aui-plot__base" : null, x1: left, x2: right, y1: y, y2: y }), h("text", { class: "aui-plot__y", x: left - 10, y, dy: "0.32em", "text-anchor": "end" }, axis[i])];
      }), below),
    bar ? h("rect", { class: "aui-plot__band", x: on ? round(left + band * at) : 0, y: top, width: round(band), height: ph, rx: Math.min(m.r * 1.5, 8), visibility: on ? null : "hidden" })
      : h("line", { class: "aui-plot__cross", x1: cross, x2: cross, y1: top, y2: bottom, visibility: on ? null : "hidden" }),
    h("g", {}, marks));

  let tip: Child = null, spot: Spot | undefined;
  if (on) {
    const f = (v: number | null) => amount(ctx, v, d.format);
    const now = stacked ? (totalAt(main, at) === null ? null : totals[at]!) : main[0]!.values[at]!;
    const change = cmp && (stacked || main.length === 1) && main.every((s) => s.values[at] !== null) ? changeOf(now, cmp.values[at]!) : undefined;
    spot = { x: X(at), y: Y(now ?? main.find((s) => s.values[at] != null)?.values[at] ?? t0), reach, top, bottom };
    tip = h("div", { class: ["aui-plot__tip", m.tip && "aui-plot__tip--move"], "aria-hidden": "true", style: m.tip && { left: `${m.tip[0]}px`, top: `${m.tip[1]}px` } },
      h("strong", {}, d.labels[at]),
      shown.map((s) => h("span", { class: ["aui-plot__row", s.name === one && "aui-plot__row--on"] }, swatch(m.id, d, s, main.length > 1), d.series.length > 1 && h("span", { class: "aui-plot__name" }, s.name), h("b", { class: "aui-num" }, f(s.values[at]!)))),
      stacked && h("span", { class: "aui-plot__row aui-plot__row--total" }, h("span", { class: "aui-plot__name" }, label("total")), h("b", { class: "aui-num" }, f(now))),
      change != null && h("span", { class: "aui-plot__row" }, deltaPill(ctx, change, d.good !== false), h("span", { class: "aui-plot__name" }, label("vs", { name: cmp!.name }))));
  }
  return { svg, tip, spot, seriesAt, indexAt: (px) => Math.max(0, Math.min(n - 1, bar ? Math.floor((px - left) / band) : Math.round(((px - left) / pw) * (n - 1)))) };
}

/** A plot of lines or bars: what to put in the card, and live() for after the patch. */
export function plot(ctx: Ctx, d: PlotInput): Plot {
  const { label, part } = ctx;
  let m = memories.get(ctx.root);
  if (!m) memories.set(ctx.root, (m = { id: uid("aui-plot"), off: new Set(), at: -1, font: "", r: 4 }));
  const memory = m;
  const n = d.labels.length, main = d.series.filter((s) => !s.compare);
  const name = { class: `aui-plot ${part("plot")}`, role: "img", "aria-label": summary(ctx, d) };
  if (!n || !main.some(hasValue)) return { legend: null, box: h("div", name, h("p", { class: "aui-plot__none" }, label("noData"))), table: null, live: () => () => {} };
  if (main.every((s) => memory.off.has(s.name))) memory.off.clear();
  memory.at = Math.min(memory.at, n - 1);
  // The first drawing at the size the plot will have, so it is drawn once. (live() corrects it where the page differs.)
  const win = ctx.root.ownerDocument?.defaultView, look = (el: Element) => {
    const cs = win!.getComputedStyle(el);
    return { font: cs.fontFamily, r: parseFloat(cs.getPropertyValue("--k-r")) || 0, pad: parseFloat(cs.getPropertyValue("--k-pad")) || 0 };
  };
  const pen = () => { memory.pen ??= ctx.root.ownerDocument.createElement("canvas").getContext("2d"); };
  const wide = memory.w === undefined && win ? ctx.root.offsetWidth : 0;
  if (wide) {
    const { font, r, pad } = look(ctx.root), [w, hh] = d.size(wide, pad);
    Object.assign(memory, { w, h: hh, font, r });
    pen();
  }

  let box: HTMLElement | null = null, keys: HTMLElement | null = null;
  let drawn: ReturnType<typeof draw>;
  const inside = (): Child[] => {
    drawn = draw(ctx, d, memory);
    return [drawn.svg, drawn.tip];
  };
  /** Puts the readout beside its point: on the other side near the end, below a high point and above a low one. */
  const place = () => {
    const tip = box?.querySelector<HTMLElement>(".aui-plot__tip"), s = drawn.spot;
    if (!tip || !s) return;
    const w = tip.offsetWidth, max = box!.clientWidth;
    const x = s.x + s.reach + w <= max ? s.x + s.reach : Math.max(0, s.x - s.reach - w);
    const y = s.y < (s.top + s.bottom) / 2 ? Math.max(0, s.bottom - tip.offsetHeight) : 0;
    memory.tip = [Math.round(x), Math.round(y)];
    tip.style.left = `${memory.tip[0]}px`;
    tip.style.top = `${memory.tip[1]}px`;
  };
  const paint = () => {
    if (!box) return;
    patch(box, ...inside());
    place();
  };
  const show = (i: number, series?: string) => {
    if (i === memory.at && series === memory.on) return;
    memory.at = i;
    memory.on = series;
    if (i < 0) memory.tip = undefined;
    paint();
  };
  const point = (e: Event) => {
    const r = box!.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const { clientX, clientY } = e as PointerEvent;
    const x = ((clientX - r.left) / r.width) * box!.clientWidth, i = drawn.indexAt(x);
    show(i, drawn.seriesAt(i, x, ((clientY - r.top) / r.height) * box!.clientHeight));
  };

  const legend = (): Child[] => {
    const left = main.filter((s) => !memory.off.has(s.name)).length;
    return d.series.map((s) => {
      const off = memory.off.has(s.name), last = !off && !s.compare && left <= 1;
      return h("button", {
        ...control("input", "series", d.series.indexOf(s)), key: s.name, type: "button", class: `aui-plot__key ${part("key")}`, "aria-pressed": String(!off), "aria-disabled": last ? "true" : null,
        title: last ? label("lastSeries") : label(off ? "show" : "hide", { name: s.name }),
        onclick: () => {
          if (last) return;
          if (!memory.off.delete(s.name)) memory.off.add(s.name);
          if (keys) patch(keys, ...legend());
          paint();
        },
      }, swatch(memory.id, d, s, main.length > 1), h("span", { class: "aui-plot__name" }, s.name));
    });
  };

  return {
    legend: d.series.length < 2 ? null
      // Plain: names only, and every number is in the table, so a screen reader needs none of it.
      : d.plain ? h<HTMLElement>("ul", { class: `aui-plot__names ${part("legend")}`, "aria-hidden": "true" }, d.series.map((s) => h("li", { key: s.name, class: part("key") }, swatch(memory.id, d, s, main.length > 1), s.name)))
      : h<HTMLElement>("div", { class: `aui-plot__legend ${part("legend")}`, role: "group", "aria-label": label("legend") }, legend()),
    box: h("div", {
      ...name, tabindex: 0,
      onpointermove: point,
      onpointerdown: point,
      onpointerleave: (e: Event) => { if ((e as PointerEvent).pointerType === "mouse") show(-1); },
      onfocus: () => { if (box?.matches(":focus-visible")) show(n - 1); },
      onblur: () => show(-1),
      onkeydown: (e: Event) => {
        const i = memory.at < 0 ? n - 1 : memory.at, { key } = e as KeyboardEvent;
        // Up and down go through the series at that label. Past the first or the last one the page scrolls, as anywhere.
        const step = key === "ArrowDown" ? 1 : key === "ArrowUp" ? -1 : 0, names = d.series.map((s) => s.name).filter((s) => !memory.off.has(s));
        if (step) {
          const next = names[names.indexOf(memory.on!) + step];
          if (memory.at < 0 || names.length < 2 || (!next && memory.on === undefined)) return;
          if (next || step < 0) e.preventDefault();
          return show(memory.at, next);
        }
        const to = { ArrowLeft: Math.max(0, i - 1), ArrowRight: Math.min(n - 1, i + 1), Home: 0, End: n - 1, Escape: -1 }[key];
        if (to == null || (to < 0 && memory.at < 0)) return;
        e.preventDefault();
        if (to < 0) e.stopPropagation(); // only the readout goes, not what the chart is in
        show(to, to < 0 ? undefined : memory.on);
      },
    }, inside()),
    table: numbersTable(d.title, [label("period"), ...d.series.map((s) => s.name)],
      d.labels.map((l, i) => [l, ...d.series.map((s) => amount(ctx, s.values[i]!, d.format))])),
    live() {
      box = ctx.root.querySelector<HTMLElement>(".aui-plot")!;
      keys = ctx.root.querySelector<HTMLElement>(".aui-plot__legend");
      const doc = box.ownerDocument;
      const fit = () => {
        const w = box!.clientWidth, hh = box!.clientHeight;
        if (!w || !hh || !win) return; // not laid out: drawn at the size it has in CSS
        const { font, r } = look(box!);
        if (w === memory.w && hh === memory.h && font === memory.font && r === memory.r) return;
        Object.assign(memory, { w, h: hh, font, r });
        pen();
        paint();
      };
      place();
      // The observer calls at once, before the browser paints: measuring here would make it lay the page out twice.
      const sizes = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(fit);
      if (sizes) sizes.observe(box);
      else fit();
      // A tap elsewhere puts a touch's readout away (composedPath sees through a shadow root).
      const away = (e: PointerEvent) => { if (memory.at >= 0 && !e.composedPath().includes(box!)) show(-1); };
      doc.addEventListener("pointerdown", away);
      return () => {
        sizes?.disconnect();
        doc.removeEventListener("pointerdown", away);
      };
    },
  };
}
