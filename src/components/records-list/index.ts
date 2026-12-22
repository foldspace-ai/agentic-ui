// RecordsList: a read-only chat card with a list of records of one type; a row opens its record in your app. A chat starts with
// the first rows and opens the others in place.
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { hrefOf, linkTarget, list, num, numbered, obj, picture, shown, str, toneOf } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { IconName, RenderContext, ScreenState } from "../../core/types.ts";
import { Badge } from "../../primitives/Badge.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { firstOf, recordHead } from "../../primitives/RecordCard.ts";
import { ShowMore } from "../../primitives/ShowMore.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { schema } from "./schema.gen.ts";
import { recordsLabels, recordsParts } from "./labels.ts";
import type { ListRecord, RecordsListData, RecordsListProps } from "./types.ts";

export type { ListRecord, RecordsListData, RecordsListLabel, RecordsListPart, RecordsListProps } from "./types.ts";

type Ctx = RenderContext<RecordsListData, never, RecordsListProps>;

const MAX = 50;
/** The rows a chat starts with. */
const FIRST = 5;
/** The cards whose user opened all rows. It stays when the data or the size changes. */
const opened = /* @__PURE__ */ new WeakSet<Element>();

/** What leads the row: the photo, else the icon, else the initials. */
function lead(ctx: Ctx, r: Partial<ListRecord>, shape: "circle" | "square"): HTMLElement {
  if (str(r.icon) && !hrefOf(r.avatarUrl)) return h("span", { class: "aui-card__chip aui-records__chip", "aria-hidden": "true" }, Icon(r.icon!, 18));
  const name = str(r.avatar);
  return picture(name ?? r.title!, r.avatarUrl, shape, ctx.part("avatar"), name ? undefined : numbered(r.title!));
}

function row(ctx: Ctx, r: Partial<ListRecord>, shape: "circle" | "square", at: number): HTMLElement {
  const { part } = ctx;
  const href = hrefOf(r.href);
  const opens = !!href || typeof ctx.props.onRecordClick === "function";
  const value = shown(ctx.format, r.value, r.format);
  const status = obj<NonNullable<ListRecord["status"]>>(r.status);
  const props = {
    ...(opens && control("leave", "row", str(r.id) ?? `#${at}`, "open")), class: part("row"), "data-opens": opens,
    onclick: opens && ((e: Event) => {
      ctx.track("record_clicked");
      if (!ctx.emit("recordClick", { record: r })) e.preventDefault();
    }),
  };
  const inner: Child[] = [
    lead(ctx, r, shape),
    // Two or three lines each, then cut: the whole text is in the title.
    h("span", { class: "aui-records__main" },
      h("span", { class: part("recordTitle"), title: r.title }, r.title),
      str(r.meta) && h("span", { class: part("meta"), title: r.meta }, r.meta)),
    h("span", { class: "aui-records__trail" },
      value !== undefined && h("span", { class: `${part("value")} aui-num` }, value),
      str(status.label) && Badge({ label: status.label!, tone: toneOf(status.tone), className: part("status") })),
    opens && h("span", { class: part("chevron") }, Icon("chevron", 14)),
  ];
  return href ? h("a", { ...props, href, ...linkTarget(href) }, inner) : opens ? h("button", { ...props, type: "button" }, inner) : h("div", props, inner);
}

function showAll(ctx: Ctx, href: string | undefined, text: string): HTMLElement {
  const props = {
    ...control("leave", "show-all"), class: `aui-btn aui-btn--link ${ctx.part("showAll")}`,
    onclick: (e: Event) => {
      ctx.track("show_all_clicked");
      if (!ctx.emit("showAll", href ? { href } : {})) e.preventDefault();
    },
  };
  const inner = [h("span", {}, text), Icon("arrowRight", 14)]; // one item: the gap is for the icon, not inside the text
  return href ? h("a", { ...props, href, ...linkTarget(href) }, inner) : h("button", { ...props, type: "button" }, inner);
}

/** Rows of bones on the real rows' grid. */
function skeleton(count: number, shape: "circle" | "square"): Child {
  return h("div", { class: "aui-rec__edge" }, h("ul", { class: "aui-records__list" }, Array.from({ length: count }, (_, i) => h("li", {},
    h("div", { class: "aui-records__row" },
      bone("", "", { cls: `aui-records__sk-avatar aui-bone--${shape === "circle" ? "round" : "box"}`, i }), // sized in styles.css
      h("span", { class: "aui-records__main aui-records__sk-main" }, bone(`${[58, 44, 52, 38, 48, 56][i]}%`, "10px", { i }), bone(`${[72, 60, 80, 54, 66, 76][i]}%`, "9px", { i })),
      h("span", { class: "aui-records__trail aui-records__sk-trail" }, bone("56px", "10px", { i }), bone("64px", "16px", { cls: "aui-records__sk-status", i })))))));
}

/** What the card shows now: drawn by render, said by describe. */
function read(ctx: Ctx) {
  const d = obj<RecordsListData>(ctx.data);
  const given = list<ListRecord>(d.records).filter((r) => str(r.title)), records = given.slice(0, MAX);
  const total = Math.max(num(d.total) ?? 0, given.length);
  const first = firstOf(records.length, FIRST), open = opened.has(ctx.root);
  return { d, records, total, first, open, count: open || ctx.size === "full" ? records.length : first };
}

/** For the agent: which records show. */
function describe(ctx: Ctx): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const { d, records, total, count } = read(ctx);
  const name = str(d.title) ? `"${d.title}"` : "a list", noun = str(d.noun) ?? recordsLabels.noun;
  if (!records.length) return { text: `The user sees ${name} with no ${noun} in it.` };
  return { text: `The user sees ${count} of ${total} ${noun} in ${name}.`, shown: { records: records.slice(0, count).map((r) => str(r.id) ?? r.title!) } };
}

export const RecordsList = /* @__PURE__ */ defineComponent<RecordsListData, never, RecordsListProps>({
  name: "RecordsList",
  tag: "aui-records-list",
  block: "records",
  kind: "read-only",
  meta: {
    title: "Records list",
    whenToUse: "A list of records of one type (open tickets, deals closing soon, recent orders): 3–50 rows, the ones that matter first, each with a title, one line of detail and a value or status. Rows open the record in your app.",
    whenNotToUse: "One record (EntityCard). The user compares several columns or sorts (DataTable). The user must pick one to go on (Picker).",
    mobile: "same",
  },
  parts: recordsParts,
  labels: recordsLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    recordClick: { detail: "{ record: ListRecord }", cancelable: true, doc: "A row was clicked. Prevent it (return false) to open the record yourself." },
    showAll: { detail: "{ href?: string }", cancelable: true, doc: "\"Show all\" was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The records were first shown." },
    record_clicked: { doc: "The user clicked a row (also when your onRecordClick handles it). Which one is never sent." },
    show_all_clicked: { doc: "The user clicked \"Show all\" (also when your onShowAll handles it)." },
  },
  reports: [{ from: "onReady", means: "displayed", result: "The records were shown; the agent has nothing to wait for." }],
  describe,
  render,
}, schema);

function render(ctx: Ctx): void {
  const { d, records, total, first, open, count } = read(ctx);
  const title = str(d.title) ?? "", subtitle = str(d.subtitle), icon = (str(d.icon) ?? "list") as IconName;
  const shape = d.avatarShape === "circle" ? "circle" : "square";
  if (ctx.view !== "ready") return renderState(ctx, { title, subtitle, skeleton: () => skeleton(Math.min(6, records.length) || FIRST, shape) });

  const { part, label, format } = ctx;
  const noun = str(d.noun) ?? label("noun"), href = hrefOf(d.allHref);
  const missing = total - records.length;
  const all = missing > 0 && (href || typeof ctx.props.onShowAll === "function") && showAll(ctx, href, label("showAll", { total: format.number(total), noun }));
  const note = str(d.footnote) ?? (all ? label("count", { shown: format.number(records.length), total: format.number(total) }) : undefined);
  const ids = new Set<string>();
  const keys = records.map((r, i) => (str(r.id) && !ids.has(r.id!) ? (ids.add(r.id!), r.id!) : `#${i}`));

  patch(ctx.root, Card({
    header: recordHead(ctx, { title, subtitle, icon }),
    className: `aui-rec ${part("card")}`,
    attrs: { "aria-label": title || null },
    body: records.length
      ? ShowMore({
        className: "aui-rec__edge", label: title || noun, total: records.length, first, all: ctx.size === "full", open,
        onToggle: (on) => { if (on) opened.add(ctx.root); else opened.delete(ctx.root); render(ctx); },
        // With a way to the others, its button says how many there are.
        notShown: all ? 0 : missing,
        labels: {
          // Next to "Show all 120 deals", which goes to the app, this one says what it brings.
          showAll: () => (all ? label("showRest", { count: format.number(records.length - first) }) : label("showRows", { total: format.number(records.length) })),
          showLess: () => label("showLess"), notShown: () => label("notShown", { count: format.number(missing) }),
        },
        rows: () => h("ul", { class: part("list") }, records.slice(0, count).map((r, i) => h("li", { key: keys[i], style: { animationDelay: `${Math.min(i, 8) * 40}ms` } }, row(ctx, r, shape, i)))),
      })
      : h("p", { class: part("none") }, str(d.emptyText) ?? label("none", { noun })),
    footer: (note || all) && h("footer", { class: ["aui-rec__foot", part("footer")] }, note && h("span", { class: `aui-rec__text ${part("footnote")} aui-num` }, note), all),
  }));
}
