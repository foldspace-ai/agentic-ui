// Chart: a read-only chat card with one chart: a trend (line), amounts per period (bar) or parts of a whole (donut).
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, safeUrl } from "../../core/dom.ts";
import { countUp } from "../../core/motion.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext, ScreenState } from "../../core/types.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { donut } from "./donut.ts";
import { changeOf, cleanLabels, cleanSeries, deltaPill, hasValue, plot, saidDelta, totalAt, type Series } from "../../primitives/plot.ts";
import { chartLabels, chartParts } from "./labels.ts";
import { schema } from "./schema.gen.ts";
import type { ChartData, ChartHeadline, ChartProps } from "./types.ts";

export type { ChartData, ChartHeadline, ChartLabel, ChartPart, ChartProps, ChartSeries } from "./types.ts";

/** Headlines already shown (by element), so a redraw doesn't count up again. */
const shown = new WeakMap<Element, unknown>();

/** The number above the chart: what the data says, and the rest from the series. */
function headlineOf(ctx: RenderContext<ChartData, never, ChartProps>, d: Partial<ChartData>, type: ChartData["type"], labels: string[], series: Series[]) {
  const given = (d.headline && typeof d.headline === "object" ? d.headline : {}) as ChartHeadline;
  const main = series.filter((s) => !s.compare), compare = series.find((s) => s.compare), n = labels.length;
  if (!n || !main.length) return null;
  const stack = type === "bar" && d.stacked ? main : [main.find(hasValue) ?? main[0]!], whole = (i: number) => stack.every((s) => s.values[i] !== null);
  let last = n - 1, value = totalAt(stack, last), delta: number | undefined, vs: string | undefined;
  while (value === null && last > 0) value = totalAt(stack, --last); // the last one there is
  let name = labels[last]!;
  if (type === "donut") {
    value = main[0]!.values.reduce<number>((sum, v) => sum + Math.max(0, v ?? 0), 0);
    name = ctx.label("total");
  } else if (value === null) return null;
  else if (compare || last > 0) {
    // Only against what is there: a stack with a part missing is not the same thing.
    if (whole(last) && (compare || whole(last - 1))) delta = changeOf(value, compare ? compare.values[last]! : totalAt(stack, last - 1));
    if (delta != null || given.delta != null) vs = ctx.label("vs", { name: compare ? compare.name : labels[last - 1] });
  }
  const shows = typeof given.value === "string" || Number.isFinite(given.value) ? given.value! : value;
  return {
    value: shows,
    text: typeof shows === "number" ? ctx.format.number(shows, d.format) : shows,
    label: typeof given.label === "string" ? given.label : name,
    delta: Number.isFinite(given.delta) ? given.delta : delta,
    good: given.good !== false,
    vs: typeof given.vs === "string" ? given.vs : vs,
  };
}

/** For the agent: the kind of chart, what is drawn, the number above it, and what the user picked or hid. */
function describe(ctx: RenderContext<ChartData, never, ChartProps>): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const { root } = ctx, d = (ctx.data && typeof ctx.data === "object" ? ctx.data : {}) as Partial<ChartData>;
  const type = d.type === "bar" || d.type === "donut" ? d.type : "line", title = typeof d.title === "string" && d.title ? `"${d.title}"` : "The chart";
  const labels = cleanLabels(d.labels), series = cleanSeries(d.series, labels.length), head = headlineOf(ctx, d, type, labels, series);
  const texts = (sel: string) => [...root.querySelectorAll(sel)].map((el) => el.textContent!), list = (names: string[]) => names.join(", ").replace(/, ([^,]*)$/, " and $1");
  if (!head || root.querySelector(".aui-plot__none")) return { text: `${title} has no numbers to show.` };
  const hidden = texts('.aui-plot__key[aria-pressed="false"]'), names = series.map((s) => s.name).filter((n) => !hidden.includes(n)), slices = texts(".aui-chart__name");
  const from = labels[0], to = labels.at(-1);
  const says = `${head.label}: ${head.text}${head.delta != null ? `, ${[saidDelta(ctx, head.delta), head.vs].filter(Boolean).join(" ")}` : ""}.`;
  return {
    text: `${title} is a ${type} chart of ${list(type === "donut" ? slices : names)}${type === "donut" ? "" : `, from ${from} to ${to}`}. ${says}`,
    shown: type === "donut" ? { type, slices } : { type, series: names, hidden: hidden.length ? hidden : undefined, from, to },
    selected: root.querySelector('.aui-chart__slice[aria-pressed="true"] .aui-chart__name')?.textContent ?? undefined,
  };
}

const skeleton = () => h("div", {},
  h("div", { class: "aui-chart__sk-head" }, bone("38%", "24px"), bone("44px", "16px", { i: 1 })),
  bone("30%", "9px", { i: 2 }),
  h("div", { class: "aui-chart__sk-plot" }, [62, 80, 72, 92, 84, 102, 96, 118].map((height, i) => h("span", {}, bone("100%", `${height}px`, { i: Math.min(9, i + 2) })))),
  h("div", { class: "aui-chart__sk-axis" }, [0, 1, 2, 3].map((i) => bone("26px", "8px", { i: i + 3 }))));

export const Chart = /* @__PURE__ */ defineComponent<ChartData, never, ChartProps>({
  name: "Chart",
  tag: "aui-chart",
  block: "chart",
  kind: "read-only",
  meta: {
    title: "Chart",
    whenToUse: "The answer is a shape, not one number: a trend over time (line), amounts per period or channel (bars), or how a whole splits up (donut). One to three series, plus a previous period to compare against.",
    whenNotToUse: "A few headline numbers without their history (KpiTiles). Exact values to look up or sort (DataTable). More than three series, or a full report with findings (ReportCanvas).",
    mobile: "same",
  },
  parts: chartParts,
  labels: chartLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    linkClick: { detail: "{ href: string }", cancelable: true, doc: "The footer link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The chart was first shown with its data." },
    link_clicked: { doc: "The user clicked the footer link (also when your onLinkClick handles it)." },
  },
  describe,
  reports: [{ from: "onReady", means: "displayed", result: "The chart was shown; the agent has nothing to wait for." }],
  render(ctx) {
    const { part } = ctx;
    const d = (ctx.data && typeof ctx.data === "object" ? ctx.data : {}) as Partial<ChartData>;
    const type = d.type === "bar" || d.type === "donut" ? d.type : "line";
    const title = typeof d.title === "string" ? d.title : "";
    const subtitle = typeof d.subtitle === "string" ? d.subtitle : undefined;
    if (ctx.view !== "ready") return renderState(ctx, { title, subtitle, skeleton });
    const icon = typeof d.icon === "string" && ctx.size === "full" ? d.icon : undefined;

    const labels = cleanLabels(d.labels), series = cleanSeries(d.series, labels.length);
    // What is past the maximum: named once, as the ones drawn.
    const named = new Set((Array.isArray(d.series) ? d.series : []).map((s) => s?.name).filter((n) => typeof n === "string" && n)).size;
    const moreSeries = type === "donut" ? 0 : named - series.length, morePeriods = Array.isArray(d.labels) ? d.labels.length - labels.length : 0;
    const more = [moreSeries > 0 && ctx.label("moreSeries", { count: ctx.format.number(moreSeries) }), morePeriods > 0 && ctx.label("morePeriods", { count: ctx.format.number(morePeriods) })].filter(Boolean);
    const head = headlineOf(ctx, d, type, labels, series);
    const said = head && ctx.label("headline", { label: head.label, value: head.text })
      + (head.delta != null ? `, ${[saidDelta(ctx, head.delta), head.vs].filter(Boolean).join(" ")}` : "");
    const ring = type === "donut" ? donut(ctx, { title, labels, series: series.find((s) => !s.compare), format: d.format }) : null;
    const lines = type === "donut" ? null
      : plot(ctx, { type, title, labels, series, stacked: !!d.stacked, format: d.format, good: head?.good, height: { full: 172, compact: 184 }, size: (w, pad) => [w - 2 * pad + 2, ctx.size === "compact" ? 184 : 172] });

    const href = typeof d.link?.href === "string" ? safeUrl(d.link.href) : null;
    const link = href != null && typeof d.link!.label === "string" ? h("a", {
      ...control("leave", "link"),
      class: `aui-btn aui-btn--link ${part("link")}`, href,
      onclick: (e: Event) => {
        ctx.track("link_clicked");
        if (!ctx.emit("linkClick", { href })) e.preventDefault();
      },
    }, d.link!.label, Icon("chevron", 14)) : null;
    const footnote = typeof d.footnote === "string" ? d.footnote : "";

    patch(ctx.root, Card({
      icon, title, subtitle,
      className: part("card"),
      parts: { head: part("header"), chip: part("icon"), title: part("title"), subtitle: part("subtitle") },
      attrs: { "aria-label": title || null },
      body: [
        head && h("div", { class: part("headline") },
          h("span", { class: "aui-sr" }, said),
          h("div", { class: "aui-chart__row", "aria-hidden": "true" },
            h("span", { class: `${part("value")} aui-num` }, head.text),
            head.delta != null && deltaPill(ctx, head.delta, head.good, part("delta"))),
          h("div", { class: part("meta"), "aria-hidden": "true" }, [head.label, head.vs].filter(Boolean).join(" · "))),
        ring ? [ring.box, ring.table] : [lines!.legend, lines!.box, lines!.table],
        more.length > 0 && h("p", { class: "aui-chart__more" }, more.join(" · ")),
      ],
      footer: (footnote || link) && h("footer", { class: part("footer") }, h("span", { class: part("footnote") }, footnote), link),
    }));

    // Count the headline up the first time it is shown; the text already holds the final value.
    const value = ctx.root.querySelector<HTMLElement>(".aui-chart__value");
    if (value && head && shown.get(value) !== head.value) {
      const first = !shown.has(value);
      shown.set(value, head.value);
      if (first && typeof head.value === "number") countUp(value, head.value, (v) => ctx.format.number(v, d.format), head.text);
    }
    ring?.live();
    return lines?.live();
  },
}, schema);
