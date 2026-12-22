// KpiTiles: a read-only chat card with 2–6 headline numbers, each with a trend.
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, safeUrl } from "../../core/dom.ts";
import { countUp } from "../../core/motion.ts";
import { renderState } from "../../core/state.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Sparkline } from "../../primitives/Sparkline.ts";
import { isText, room, wraps } from "./room.ts";
import { schema } from "./schema.gen.ts";
import { kpiLabels, kpiParts } from "./labels.ts";
import type { RenderContext, ScreenState } from "../../core/types.ts";
import type { KpiMetric, KpiTilesData, KpiTilesProps } from "./types.ts";

export type { KpiMetric, KpiTilesData, KpiTilesLabel, KpiTilesPart, KpiTilesProps } from "./types.ts";

/** The most tiles shown; under them is how many more there are. */
const MAX = 6;
/** Values already shown (by element), so a redraw doesn't count up again. */
const shown = new WeakMap<Element, unknown>();

const isMetric = (m: unknown): m is KpiMetric => {
  const x = m as KpiMetric | null | undefined;
  return typeof x?.label === "string" && x.label !== "" && (typeof x.value === "number" || typeof x.value === "string");
};

const metricsOf = (data: unknown): KpiMetric[] => {
  const list = (data as Partial<KpiTilesData> | null | undefined)?.metrics;
  return Array.isArray(list) ? list.filter(isMetric) : [];
};

const skeleton = () => h("div", { class: "aui-kpi__grid", "data-n": 4 }, [52, 44, 58, 48].map((w, i) => h("div", { class: "aui-kpi__tile aui-sk-tile" },
  bone(`${w}%`, "9px", { i }), bone("64%", "20px", { i }), bone("40%", "14px", { i }), bone("100%", "20px", { i }))));

/** For the agent: the numbers as the user reads them. */
function describe({ view, data, format }: RenderContext<KpiTilesData, never, KpiTilesProps>): Partial<ScreenState> {
  if (view !== "ready") return {};
  const metrics = metricsOf(data).slice(0, MAX), title = typeof data?.title === "string" && data.title ? `"${data.title}"` : "The numbers";
  if (!metrics.length) return { text: `${title} ${title === "The numbers" ? "have" : "has"} nothing to show.` };
  const said = metrics.map((m) => {
    const by = m.delta?.value, vs = typeof m.delta?.vs === "string" ? m.delta.vs : "";
    const change = !Number.isFinite(by) ? "" : by ? `${by > 0 ? "up" : "down"} ${format.number(Math.abs(by), { style: "percent" })}${vs && ` ${vs}`}` : `no change${vs && `, ${vs}`}`;
    return `${m.label} ${typeof m.value === "number" ? format.number(m.value, m.format) : m.value}${change && ` (${change})`}`;
  });
  return { text: `${title} ${title === "The numbers" ? "are" : "shows"} ${said.join(", ")}.`, shown: { metrics: metrics.map((m) => m.label) } };
}

export const KpiTiles = /* @__PURE__ */ defineComponent<KpiTilesData, never, KpiTilesProps>({
  name: "KpiTiles",
  tag: "aui-kpi-tiles",
  block: "kpi",
  kind: "read-only",
  meta: {
    title: "KPI tiles",
    whenToUse: "The user asks how something is doing and the answer is 2–6 headline numbers (totals, rates, counts), each with a change vs a period.",
    whenNotToUse: "One number only (answer in text). A trend over time is the point (Chart). Many rows of the same metric (RecordsList or DataTable).",
    mobile: "same",
  },
  parts: kpiParts,
  labels: kpiLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    linkClick: { detail: "{ href: string }", cancelable: true, doc: "The footer link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The tiles were first shown with their data." },
    link_clicked: { doc: "The user clicked the footer link (also when your onLinkClick handles it)." },
  },
  describe,
  reports: [{ from: "onReady", means: "displayed", result: "The tiles were shown; the agent has nothing to wait for." }],
  render(ctx) {
    const d = (ctx.data && typeof ctx.data === "object" ? ctx.data : {}) as Partial<KpiTilesData>;
    const title = typeof d.title === "string" ? d.title : "";
    const subtitle = typeof d.subtitle === "string" ? d.subtitle : undefined;
    if (ctx.view !== "ready") return renderState(ctx, { title, subtitle, skeleton });
    const icon = typeof d.icon === "string" && ctx.size === "full" ? d.icon : undefined;

    const { part, label, format } = ctx;
    const every = metricsOf(d), metrics = every.slice(0, MAX), more = every.length - metrics.length;
    const fmt = (m: KpiMetric) => (typeof m.value === "number" ? format.number(m.value, m.format) : m.value);

    const tiles = metrics.map((m) => {
      const delta = Number.isFinite(m.delta?.value) ? m.delta : undefined;
      const sign = delta ? Math.sign(delta.value) : 0;
      const good = delta ? (delta.good ?? sign >= 0) : true;
      const tone = !delta || sign === 0 ? "flat" : good ? "good" : "bad";
      const value = fmt(m);
      return h("div", { key: m.label, class: part("tile"), role: "group", "aria-label": label("tile", { label: m.label, value }), "data-tone": tone },
        h("span", { class: part("label"), title: m.label }, m.label),
        h("span", { class: [part("value"), "aui-num", wraps(value) && "aui-kpi__value--long"], title: isText(value) ? value : null }, h("span", { class: "aui-kpi__n" }, value)),
        delta && h("div", { class: part("row") },
          h("span", { class: `${part("delta")} aui-num`, "data-tone": tone },
            sign !== 0 && Icon(sign > 0 ? "up" : "down", 12),
            h("span", { class: "aui-sr" }, `${label(sign > 0 ? "deltaUp" : sign < 0 ? "deltaDown" : "noChange")} `),
            format.number(Math.abs(delta.value), { style: "percent" })),
          typeof delta.vs === "string" && delta.vs && h("span", { class: part("vs") }, delta.vs)),
        (Array.isArray(m.trend) && Sparkline(m.trend, { label: label("trend", { label: m.label }), className: part("sparkline") }))
          || h("div", { class: "aui-kpi__nospark" }));
    });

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
      // The final values' room, also while they count up.
      body: [
        h("div", { class: part("grid"), "data-n": metrics.length, style: { "--n": room(metrics.map(fmt)) } }, tiles),
        more > 0 && h("p", { class: "aui-kpi__more" }, label("notShown", { count: format.number(more) })),
      ],
      footer: (footnote || link) && h("footer", { class: part("footer") }, h("span", { class: part("footnote") }, footnote), link),
    }));

    // Count up each value the first time it is shown (or when it changes); the text already holds the final value.
    ctx.root.querySelectorAll<HTMLElement>(".aui-kpi__n").forEach((el, i) => {
      const m = metrics[i];
      if (!m || shown.get(el) === m.value) return;
      const first = !shown.has(el);
      shown.set(el, m.value);
      if (first && typeof m.value === "number") countUp(el, m.value, (v) => format.number(v, m.format), fmt(m));
    });
  },
}, schema);
