import { keepHeight } from "../../core/keep-height.ts";
import { control } from "../../core/control.ts";
import { asking, cancelButton, checkAnswer, drawAnswer, drawOutcome, errorBox, isCancelled, settle, unsettled, type Asking } from "../../core/settle.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { focusIn, focusOn } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { hrefOf, linkTarget, list, num, obj, str } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { IconName, NumberFormat, RenderContext, ScreenState } from "../../core/types.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { Pages, keepPageHeight, pageState, pagesOf } from "../../primitives/Pages.ts";
import { pageWords, recordHead } from "../../primitives/RecordCard.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { schema } from "./schema.gen.ts";
import { compareLabels, compareParts } from "./labels.ts";
import type { ComparisonData, ComparisonItem, ComparisonProps, ComparisonResult, ComparisonRow, CompareValue } from "./types.ts";

export type { CompareValue, ComparisonData, ComparisonItem, ComparisonLabel, ComparisonPart, ComparisonProps, ComparisonResult, ComparisonRow } from "./types.ts";

type Ctx = RenderContext<ComparisonData, ComparisonResult, ComparisonProps>;
type Item = Partial<ComparisonItem> & { id: string; name: string };
type Row = Partial<ComparisonRow>;

const MAX_ITEMS = 4;
const MAX_ROWS = 40;
/** The rows a chat starts with: one less with four options, whose narrow columns wrap more. */
const FIRST = 5;

/** The choice, and what the user did to the table. All of it stays when the data or the size changes. */
interface View extends Asking<Ctx, ComparisonResult> {
  /** Their switch: undefined is the data's own. */
  onlyDiff?: boolean;
  /** The column they picked: undefined is the recommended one. */
  pick?: string;
  /** All rows show, in a chat. */
}
const views = new WeakMap<HTMLElement, View>();

const sr = (text: string) => h("span", { class: "aui-sr" }, text);

/** The options with an id, each id once. */
function itemsOf(v: unknown): Item[] {
  const ids = new Set<string>();
  return list<ComparisonItem>(v).flatMap((it) => {
    const id = str(it.id);
    if (!id || ids.has(id)) return [];
    ids.add(id);
    return [{ ...it, id, name: str(it.name) ?? id }];
  });
}

/** An item's value in a row; anything that isn't a value is "not included". */
function valueOf(row: Row, id: string): CompareValue {
  const v = obj<Record<string, unknown>>(row.values)[id];
  return typeof v === "boolean" ? v : num(v) ?? str(v) ?? null;
}

/** The ids with the row's best value: none without a direction, with one value to compare, or when all of them tie. */
function bestOf(row: Row, items: Item[]): Set<string> {
  const scored = items.flatMap(({ id }) => {
    const v = valueOf(row, id);
    return typeof v === "number" || typeof v === "boolean" ? [{ id, n: Number(v) }] : [];
  });
  if ((row.better !== "higher" && row.better !== "lower") || scored.length < 2) return new Set();
  const top = Math[row.better === "higher" ? "max" : "min"](...scored.map((s) => s.n));
  const best = scored.filter((s) => s.n === top);
  return new Set(best.length === items.length ? [] : best.map((s) => s.id));
}

/** A number as the data gives it, or in the row's format. Rounded, two options that differ would look the same. */
function numberText(format: Ctx["format"], v: number, f: unknown): string {
  const own = obj<NumberFormat>(f);
  return format.number(v, own.style && own.style !== "number" ? own : { digits: 20, ...own });
}

/** A value with its word: nothing is said by an icon or a color alone. */
function draw({ label, format, size }: Ctx, row: Row, v: CompareValue): Child {
  if (v === null) return [h("span", { class: "aui-compare__none", "aria-hidden": "true" }, "\u2013"), sr(label("none"))];
  if (typeof v === "boolean") {
    return [h("span", { class: `aui-compare__${v ? "yes" : "no"}`, "aria-hidden": "true" }, Icon(v ? "check" : "minus", 14)), sr(label(v ? "yes" : "no"))];
  }
  if (typeof v === "string") return v;
  if (row.kind === "rating") {
    const max = Math.min(10, Math.max(1, Math.round(num(row.max) ?? 5)));
    const stars = (cls: string, style?: object, n = max) => h("span", { class: cls, style }, Array.from({ length: n }, () => Icon("star", 11)));
    return [
      // One star beside the number in a chat: five of them are wider than its column.
      size === "full" ? h("span", { class: "aui-compare__stars", "aria-hidden": "true" }, stars("aui-compare__starsAll"),
        stars("aui-compare__starsOn", { width: `${Math.max(0, Math.min(1, v / max)) * 100}%` }))
        : h("span", { class: "aui-compare__stars", "aria-hidden": "true" }, stars("aui-compare__starsOne", undefined, 1)),
      h("span", { class: "aui-compare__rating aui-num" }, numberText(format, v, row.format)), sr(` ${label("outOf", { max: format.number(max) })}`),
    ];
  }
  return h("span", {}, numberText(format, v, row.format) + (str(row.unit) ? ` ${row.unit}` : ""));
}

/** What the saved answer says: an option, the way out, or nothing it can draw. */
function saved({ answer }: Readonly<ComparisonProps>, items: Item[] = []): { result?: ComparisonResult; cancelled?: boolean } | null {
  if (unsettled(answer)) return null;
  if (isCancelled(answer)) return { cancelled: true };
  const a = obj<ComparisonResult>(answer), chosen = str(a.chosen);
  return chosen ? { result: { chosen, label: items.find((i) => i.id === chosen)?.name ?? str(a.label) ?? chosen } } : null;
}

function skeleton(columns: number, rows: number): Child {
  const cols = Array.from({ length: columns }, (_, i) => i);
  return h("div", { class: "aui-rec__edge" }, h("div", { class: "aui-compare__table", "data-n": columns },
    h("div", { class: "aui-compare__row aui-compare__row--head" }, h("div", { class: "aui-compare__corner" }),
      cols.map((i) => h("div", { class: "aui-compare__item" }, bone("58%", "10px", { i }), bone("46%", "8px", { i })))),
    Array.from({ length: rows }, (_, r) => h("div", { class: "aui-compare__row" },
      h("div", { class: "aui-compare__label" }, bone(`${[70, 52, 80, 60][r % 4]}%`, "9px", { i: r })),
      cols.map((i) => h("div", { class: "aui-compare__cell" }, bone(`${[52, 40, 60][(i + r) % 3]}%`, "10px", { i: r + i })))))));
}

/** A row as it draws: its section, its values, the best of them, and whether they are the same everywhere. */
interface Line { row: Row; key: string; group?: string; values: CompareValue[]; alike: boolean; top: Set<string> }
function linesOf(rows: Row[], items: Item[]): Line[] {
  let group: string | undefined;
  return rows.map((row, i) => {
    group = str(row.group) ?? group;
    const values = items.map((it) => valueOf(row, it.id));
    const alike = items.length > 1 && values.every((x) => x === values[0]);
    return { row, key: `r${i}`, group, values, alike, top: alike ? new Set<string>() : bestOf(row, items) };
  });
}

/** What the card shows now: drawn by paint, said by describe. */
function read(v: View) {
  const { ctx } = v;
  const d = obj<ComparisonData>(ctx.data);
  const all = itemsOf(d.items), items = all.slice(0, MAX_ITEMS);
  const every = list<ComparisonRow>(d.rows);
  const lines = linesOf(every.slice(0, MAX_ROWS), items);
  const same = lines.filter((l) => l.alike).length;
  const onlyDiff = v.onlyDiff ?? d.onlyDifferences === true;
  // A chat answers "which one?": the rows that differ come first, a page at a time. With more than one page the switch
  // leaves only those.
  const chat = ctx.size !== "full", differ = lines.filter((l) => !l.alike);
  const visible = onlyDiff ? differ : chat ? [...differ, ...lines.filter((l) => l.alike)] : lines;
  const size = items.length === MAX_ITEMS ? FIRST - 1 : FIRST, state = pageState(ctx.root);
  const pages = chat ? pagesOf(visible.length, size) : 1, page = Math.min(state.page, pages);
  const from = pages > 1 ? (page - 1) * size : 0, to = pages > 1 ? Math.min(visible.length, page * size) : visible.length;
  const brief = chat && pagesOf(lines.length, size) > 1;
  const recommended = obj<NonNullable<ComparisonData["recommended"]>>(d.recommended);
  const rec = items.find((i) => i.id === recommended.id);
  const selectable = d.selectable === true;
  const can = (id?: string) => items.find((i) => i.id === id && !str(i.disabledReason));
  const on = selectable ? can(v.pick) ?? can(rec?.id) : rec;
  return { d, items, moreItems: all.length - items.length, lines, moreRows: every.length - lines.length, same, onlyDiff, visible, size, state, page, from, to, chat, brief, rec, reason: rec && str(recommended.reason), selectable, on };
}

function paint(v: View): void {
  const { ctx, phase } = v;
  const { root, label, part, format } = ctx;
  const { d, items, moreItems, lines, moreRows, same, onlyDiff, visible, size, state, page, chat, brief, rec, reason, selectable, on } = read(v);
  const n = items.length;
  const title = str(d.title) ?? "", subtitle = str(d.subtitle), icon = (str(d.icon) ?? "table") as IconName;
  const redraw = () => paint(v);

  if (drawOutcome(v, redraw, () => ({ ...v.result!, retry: true }))) return;
  const answer = saved(ctx.props, items);
  if (answer?.cancelled || (!answer && phase === "cancelled")) return drawAnswer(v, "cancelled", { text: str(d.cancelledText) ?? label("cancelled") });
  if (answer || phase === "done") {
    const { chosen, label: name } = answer?.result ?? v.result!;
    const it = items.find((i) => i.id === chosen);
    return drawAnswer(v, "done", {
      text: [h("span", { class: "aui-choice__lead" }, `${str(d.receiptLabel) ?? label("chosen")} `), h("strong", {}, name), v.message && h("p", { class: "aui-card__sub" }, v.message)],
      end: str(it?.price) && h("span", { class: "aui-choice__end aui-num" }, it!.price, str(it!.priceSub) && h("small", {}, ` ${it!.priceSub}`)),
    });
  }

  const cancel = selectable && cancelButton(v, str(d.cancelLabel) ?? label("cancel"), () => {
    ctx.track("cancelled");
    settle(v, "cancel", redraw);
  });
  if (ctx.view !== "ready") {
    return renderState(ctx, {
      title, subtitle, skeleton: () => skeleton(n || 3, FIRST),
      footer: cancel && ctx.view !== "loading" && [errorBox(v), h("footer", { class: ["aui-rec__foot", part("footer")] }, cancel)],
    });
  }

  const badge = str(d.recommendedLabel) ?? label("recommended");
  const off = phase !== "idle";
  const chooseText = str(d.chooseLabel) ?? label("choose");
  const noteId = `${v.id}-note`;
  const reachable = selectable && !off && items.some((it) => !str(it.disabledReason));

  const heading = (it: Item): Child => {
    const why = selectable && str(it.disabledReason);
    const inside: Child = [
      h("span", { class: "aui-compare__top" }, selectable && h("span", { class: "aui-compare__mark", "aria-hidden": "true" }),
        h("span", { class: part("name") }, it.name, it === rec && sr(`, ${badge}`))),
      (str(it.price) || str(it.priceSub)) && h("span", { class: "aui-compare__cost" },
        str(it.price) && h("span", { class: `${part("price")} aui-num` }, it.price), str(it.price) && str(it.priceSub) && " ", str(it.priceSub) && h("span", {}, it.priceSub)),
      str(it.description) && !brief && h("span", { class: part("description") }, it.description),
      why && h("span", { class: part("off") }, why),
    ];
    return h("div", { key: it.id, class: part("item"), role: "columnheader", "data-on": it === on && "", "data-off": why && "" },
      selectable ? h("label", { class: "aui-compare__pick" },
        h("input", {
          ...control("input", "item", it.id), class: "aui-compare__input", type: "radio", name: v.id, value: it.id, checked: it === on, disabled: off || !!why,
          onchange: () => { v.pick = it.id; redraw(); },
        }), inside) : inside);
  };
  const table = (shown: Line[]) => h("div", {
    class: part("table"), id: v.id, role: "table", "aria-label": title || null, "aria-describedby": reason && !brief && noteId, "data-n": n,
    // Three columns scroll sideways in a narrow card: with no radio to reach, the table takes the focus for the arrow keys.
    // An open list takes it itself.
    tabindex: n > 2 && !reachable && "0",
  },
  h("div", { class: "aui-compare__row aui-compare__row--head", role: "row" },
    h("div", { class: "aui-compare__corner", role: "columnheader" }, sr(label("attribute"))), items.map(heading)),
  shown.flatMap(({ row, key, group, values, alike, top }, i) => [
    !brief && group && group !== shown[i - 1]?.group && h("div", { key: `g-${key}`, class: "aui-compare__row aui-compare__row--group", role: "row" },
      h("div", { class: part("group"), role: "rowheader", "aria-colspan": n + 1 }, group)),
    h("div", { key, class: part("row"), role: "row", "data-same": alike && "" },
      h("div", { class: part("label"), role: "rowheader" }, str(row.label), str(row.hint) && h("span", { class: part("hint") }, row.hint)),
      items.map((it, k) => {
        const best = top.has(it.id);
        return h("div", { class: part("cell"), role: "cell", "data-best": best && "", "data-on": it === on && "" },
          h("span", { class: "aui-compare__value" },
            best && !brief && h("span", { class: "aui-compare__star", "aria-hidden": "true" }, Icon("star", 11)),
            draw(ctx, row, values[k]!), best && sr(`, ${label("best")}`)));
      })),
  ]));

  const busy = phase === "busy";
  const choose = selectable && h("button", {
    ...control("commit", "submit"),
    class: `aui-btn aui-btn--primary ${part("choose")}`, type: "button", disabled: off || !on, "aria-busy": busy && "true",
    onclick: () => {
      if (v.phase !== "idle" || !on) return;
      ctx.track("chosen");
      settle(v, "submit", redraw, { chosen: on.id, label: on.name });
    },
  }, busy ? [Spinner(), str(d.busyLabel) ?? label("busy")] : h("span", {}, on ? label("chooseItem", { choose: chooseText, name: on.name }) : chooseText));

  const link = obj<NonNullable<ComparisonData["link"]>>(d.link), href = hrefOf(link.href), linkText = str(link.label);
  const way = !selectable && href && linkText && h("a", {
    ...control("leave", "link"),
    class: `aui-btn aui-btn--link ${part("link")}`, href, ...linkTarget(href),
    onclick: (e: Event) => {
      ctx.track("link_clicked");
      if (!ctx.emit("linkClick", { label: linkText, href })) e.preventDefault();
    },
  }, linkText, Icon("chevron", 14));

  const footnote = str(d.footnote), best = !brief && visible.some((l) => l.top.size);
  const counts = { count: format.number(lines.length - same), total: format.number(lines.length), hidden: format.number(same) };
  const tools = same > 0 && (!chat || brief) && h("div", { class: "aui-compare__tools" },
    h("button", {
      ...control("input", "only-differences"), class: part("switch"), type: "button", role: "switch", "aria-checked": String(onlyDiff),
      onclick: () => {
        const had = !!focusIn(root);
        v.onlyDiff = !onlyDiff;
        state.page = 1;
        redraw();
        // With one page left it stands where the arrows were: the focus stays on it.
        if (had && !focusIn(root)) focusOn(root.querySelector<HTMLElement>("[role=switch]"));
      },
    }, h("span", { class: "aui-compare__track", "aria-hidden": "true" }), h("span", {}, label("onlyDifferences"))),
    h("span", { class: [part("count"), chat && "aui-sr"], "aria-live": "polite" }, label(onlyDiff ? "differHidden" : "differ", counts)));
  const notes = [
    // With pages the card has no room for it: the agent says why in its message (see data.recommended).
    reason && !brief && h("p", { class: part("note"), id: noteId }, h("b", {}, `${rec!.name}: `), reason),
    !chat && tools,
    (best || footnote || moreItems > 0) && h("p", { class: "aui-rec__text" },
      best && h("span", { class: part("legend") }, Icon("star", 11), label("bestInRow")),
      best && footnote && " \u00b7 ", footnote && h("span", { class: part("footnote") }, footnote),
      moreItems > 0 && h("span", { class: "aui-compare__rest" }, `${best || footnote ? " \u00b7 " : ""}${label("moreItems", { count: moreItems })}`)),
  ].filter(Boolean);

  patch(root, Card({
    header: recordHead(ctx, {
      title, subtitle, icon,
      end: rec && h("span", { class: ["aui-rec__tag", part("badge")], title: `${badge}: ${rec.name}` }, `${badge}: ${rec.name}`),
    }),
    className: `aui-rec ${part("card")}`,
    attrs: { "aria-label": title || null, "aria-busy": off && "true", "data-phase": phase, "data-brief": brief && "" },
    body: [
      n > 0 && Pages({
        className: "aui-rec__edge aui-compare__rows", label: title || label("attribute"), total: visible.length, size, all: ctx.size === "full", page, hold: state.hold, locale: ctx.locale,
        onPage: (to) => { state.page = to; redraw(); }, notShown: moreRows, foot: chat && tools, labels: pageWords(ctx),
        rows: (from, to) => table(visible.slice(from, to)),
      }),
      notes.length > 0 && h("div", { class: "aui-rec__edge aui-compare__notes" }, notes),
      errorBox(v),
    ],
    footer: (choose || way) && h("footer", { class: ["aui-rec__foot", part("footer")] }, cancel || null, choose || way),
  }));
  keepPageHeight(root, state.hold);
  keepHeight(root, chat);
}

/** For the agent: the options, the rows that show, and the column the user picked. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (!v) return {};
  const { d, items, onlyDiff, visible, from, to, on, selectable } = read(v);
  const name = str(d.title) ? `"${d.title}"` : "the comparison";
  const result = saved(ctx.props, items)?.result ?? (v.phase === "done" ? v.result : undefined);
  if (result) return { text: `The user chose ${result.label} in ${name}.`, selected: { chosen: result.chosen } };
  if (ctx.view !== "ready" || v.phase !== "idle" || v.error) return on && v.pick ? { selected: { chosen: on.id } } : {};
  const count = to - from;
  return {
    text: `The user is comparing ${items.map((i) => i.name).join(", ")} in ${name}; ${count} of ${visible.length} rows show.${selectable && on ? ` ${on.name} is marked${v.pick ? " by the user" : ""}, and nothing is chosen yet.` : ""}`,
    shown: { options: items.map((i) => i.id), rows: visible.slice(from, to).map((l) => str(l.row.label) ?? ""), ...(onlyDiff && { onlyDifferences: true }) },
    ...(selectable && v.pick && on && { selected: { chosen: on.id } }),
  };
}

export const Comparison = /* @__PURE__ */ defineComponent<ComparisonData, ComparisonResult, ComparisonProps>({
  name: "Comparison",
  tag: "aui-comparison",
  block: "compare",
  kind: "read-only",
  meta: {
    title: "Comparison",
    whenToUse: "The user weighs 2–4 concrete options on the same attributes: plans, vendor quotes, versions, offers. The answer is in how they differ, row by row. Selectable when the next step is choosing one (the card then waits).",
    whenNotToUse: "One option (EntityCard). Five or more, or options that share few attributes (RecordsList or DataTable). A choice where one line per option is enough (Picker). Numbers over time (Chart).",
    mobile: "same",
  },
  parts: compareParts,
  labels: compareLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ chosen: string; label: string; retry?: true }", doc: "With data.selectable: the user chose an option. Make the change in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the card open with its message). Fires once." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "With data.selectable: the user chose none (also from the empty and error states). A returned Promise keeps the card busy the same way. Fires once." },
    linkClick: { detail: "{ label: string; href: string }", cancelable: true, doc: "The footer's link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with its options." },
    link_clicked: { doc: "The user clicked the footer's link (also when your onLinkClick handles it)." },
    chosen: { doc: "The user chose an option. msSinceShown is the time they took to decide. Which one is never sent.", perAttempt: true, ends: true },
    failed: { doc: "The choice didn't go through (onSubmit threw or was rejected); the card stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user chose none (also from the empty and error states). msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onReady", means: "displayed", result: "Without data.selectable: the comparison was shown; the agent has nothing to wait for." },
    { from: "onSubmit", means: "submitted", result: "With data.selectable: the user chose an option; pass on { chosen, label }, the answer the agent waits for." },
    { from: "onCancel", means: "cancelled", result: "With data.selectable: the user chose none; tell the waiting agent that nothing was changed." },
  ],
  props: ["answer"],
  answered: (props) => !!saved(props),
  describe,
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = asking(ctx, uid("aui-compare"))));
    v.ctx = ctx;
    checkAnswer(v, !!saved(ctx.props), "Comparison", "{ chosen: string } or { cancelled: true }");
    paint(v);
  },
}, schema);
