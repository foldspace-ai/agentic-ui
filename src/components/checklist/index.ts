import { control } from "../../core/control.ts";
import { asking, cancelButton, checkAnswer, drawOutcome, errorBox, isCancelled, settle, unsettled, type Asking } from "../../core/settle.ts";
import { dropTool, offerTool, quoted, type Tool } from "../../core/webmcp.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { keepHeight } from "../../core/keep-height.ts";
import { focusOn } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { labelText } from "../../core/label.ts";
import { list, num, obj, str } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext, ScreenState } from "../../core/types.ts";
import { Card } from "../../primitives/Card.ts";
import { drawReceipt } from "../../primitives/draw-receipt.ts";
import { Icon } from "../../primitives/Icon.ts";
import { ProgressBar } from "../../primitives/ProgressBar.ts";
import { SearchField } from "../../primitives/SearchField.ts";
import { Pages, keepPageHeight } from "../../primitives/Pages.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { schema } from "./schema.gen.ts";
import { checklistLabels, checklistParts } from "./labels.ts";
import type { ChecklistData, ChecklistItem, ChecklistProps, ChecklistResult, ChecklistValue } from "./types.ts";

export type { ChecklistData, ChecklistItem, ChecklistLabel, ChecklistPart, ChecklistProps, ChecklistResult, ChecklistValue } from "./types.ts";

type Ctx = RenderContext<ChecklistData, ChecklistResult, ChecklistProps>;
type Item = Partial<ChecklistItem> & { id: string; label: string; off: boolean };
type Field = ChecklistValue & { options: { value: string; label: string }[] };

const MAX_ITEMS = 200;
/** This many rows get a search. */
const SEARCH_FROM = 8;
/** In the chat, more rows than this go behind "Show all". */
const FIRST = 5;

/** The answer, and what the user did so far, by row. It stays when the data changes. */
interface View extends Asking<Ctx, ChecklistResult> {
  ticks: Map<string, boolean>;
  values: Map<string, string>;
  query: string;
  /** The page of rows that shows in a chat, from 1. */
  page: number;
  /** The height of a full page of rows. */
  hold: { height?: number };
  /** Only these rows show: the ones that were selected when "7 selected" was pressed. */
  only?: Set<string>;
  /** The user pressed the button with a value missing: what is wrong shows from then on. */
  checked: boolean;
  /** What the app said about rows, by id, until the user changes them. */
  said: Record<string, string>;
  /** v.fields when it was last looked at. */
  seen?: Record<string, string>;
  /** All that was sent, when only some of it is tried again. */
  whole?: ChecklistResult;
  /** How far onSubmit says it is. */
  at?: { done: number; label?: string };
}
const views = new WeakMap<HTMLElement, View>();

/** The rows with an id, each id once; the first 200, and how many there are past them. */
function itemsOf(v: unknown): { items: Item[]; rest: number } {
  const ids = new Set<string>();
  const items = list<ChecklistItem>(v).flatMap((o) => {
    const id = str(o.id);
    if (!id || ids.has(id)) return [];
    ids.add(id);
    return [{ ...o, id, label: str(o.label) ?? id, off: o.disabled === true }];
  });
  return { items: items.slice(0, MAX_ITEMS), rest: Math.max(0, items.length - MAX_ITEMS) };
}
function fieldOf(v: unknown): Field | undefined {
  const { type, label, min, max, options } = obj<ChecklistValue>(v);
  if (type !== "number" && type !== "text" && type !== "select") return undefined;
  return { type, label: str(label) ?? "", min: num(min), max: num(max), options: list<{ value: string; label: string }>(options).flatMap((o) => (str(o.value) ? [{ value: o.value!, label: str(o.label) ?? o.value! }] : [])) };
}

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => str(x)) : []);
/** What the saved answer says: the rows, a cancel, or nothing it can draw. */
function saved({ answer }: Readonly<ChecklistProps>): { result?: ChecklistResult; cancelled?: boolean } | null {
  if (unsettled(answer)) return null;
  if (isCancelled(answer)) return { cancelled: true };
  const a = obj<ChecklistResult>(answer), selected = texts(a.selected);
  return selected.length ? { result: { ...a, selected, labels: Array.isArray(a.labels) ? a.labels : [] } } : null;
}

const ticked = (v: View, o: Item): boolean => !o.off && (v.ticks.get(o.id) ?? o.checked === true);
const valueOf = (v: View, o: Item): string => v.values.get(o.id) ?? (typeof o.value === "number" || typeof o.value === "string" ? String(o.value) : "");

/** The rows as they are: the ones that are ticked, at most `max` of them, and the limits. */
function read(v: View) {
  const d = obj<ChecklistData>(v.ctx.data), { items, rest } = itemsOf(d.items), field = fieldOf(d.value);
  const open = items.filter((o) => !o.off).length;
  const max = Math.min(open, Math.max(1, Math.floor(num(d.max) ?? open))), min = Math.min(max, Math.max(1, Math.floor(num(d.min) ?? 1)));
  const on = items.filter((o) => ticked(v, o)).slice(0, max);
  return { d, items, rest, field, max, min, limited: max < open, on, isOn: new Set(on.map((o) => o.id)) };
}

/** What is wrong with a ticked row's value. */
function wrong({ ctx: { label, format } }: View, field: Field, value: string): string | undefined {
  const text = value.trim();
  if (field.type !== "number") return text && (field.type !== "select" || field.options.some((o) => o.value === value)) ? undefined : label("needsValue");
  const n = text ? Number(text) : NaN;
  if (!Number.isFinite(n)) return label("needsNumber");
  if (n < (field.min ?? -Infinity)) return label("tooSmall", { min: format.number(field.min!) });
  return n > (field.max ?? Infinity) ? label("tooLarge", { max: format.number(field.max!) }) : undefined;
}

/** "Ridge vent, Coil nails and 5 more", in the reader's language. */
function listed(ctx: Ctx, names: string[]): string {
  const options = { type: "conjunction" } as const;
  const said = names.length > 3 ? [...names.slice(0, 2), ctx.label("more", { count: ctx.format.number(names.length - 2) })] : names;
  try { return new Intl.ListFormat(ctx.locale, options).format(said); } catch { return new Intl.ListFormat(undefined, options).format(said); }
}

const WIDTHS = [44, 36, 52, 40, 30];
const skeleton = (count: number): Child => [
  h("div", { class: "aui-checklist__list" }, Array.from({ length: Math.min(FIRST, count || FIRST) }, (_, i) =>
    h("div", { class: "aui-checklist__item" }, h("div", { class: "aui-checklist__row" }, bone("18px", "18px", { cls: "aui-bone--box", i }), bone(`${WIDTHS[i]}%`, "11px", { i }))))),
  h("div", { class: "aui-checklist__actions" }, bone("72px", "32px", { cls: "aui-bone--box", i: 3 }), bone("96px", "32px", { cls: "aui-bone--box", i: 4 })),
];

/** With more rows than this, an agent outside the page can tick them but not set each one's value: the form would be endless. */
const MAX_VALUES = 50;
/** The list, for an agent outside the page. */
function tool(v: View): Tool {
  const { d, items, field, on, max, min, limited } = read(v), title = str(d.title) ?? "", open = items.filter((o) => !o.off);
  const limits = [min > 1 && `at least ${min}`, limited && `at most ${max}`].filter(Boolean).join(", ");
  return {
    component: "Checklist", title, does: `Tick rows in ${quoted(title, "this list")} for the user`, about: [str(d.subtitle), str(d.note)],
    fields: [
      {
        name: "items", type: "many", most: max, needed: !on.length, about: `Every row that should be ticked${limits ? `: ${limits}` : ""}`,
        options: open.map((o) => ({ value: o.id, text: str(o.meta) ? `${o.label}: ${o.meta}` : o.label })),
      },
      ...(field && open.length <= MAX_VALUES ? open.map((o) => ({
        name: `value_${o.id}`, type: field.type, about: `${field.label || "Value"} for ${o.label}`, min: field.min, max: field.max,
        ...(field.type === "select" && { options: field.options.map((x) => ({ value: x.value, text: x.label })) }),
      })) : []),
    ],
    take(name, value) {
      if (Array.isArray(value)) {
        for (const o of open) v.ticks.set(o.id, value.includes(o.id));
        v.said = {};
        v.query = "";
        // The user sees what they are asked to agree to: the page of the first one ticked.
        const where = items.findIndex((o) => value.includes(o.id));
        v.only = undefined;
        if (where >= 0) v.page = Math.floor(where / FIRST) + 1;
      } else {
        const id = name.slice("value_".length), { [id]: _, ...others } = v.said;
        v.values.set(id, value as string);
        v.said = others;
      }
      v.error = null;
      paint(v);
    },
    send: {
      wrong() {
        const now = read(v);
        return now.on.length < now.min ? [`Tick at least ${now.min}`] : now.on.flatMap((o) => { const why = now.field && wrong(v, now.field, valueOf(v, o)); return why ? [`${o.label}: ${why}`] : []; });
      },
      press: () => v.ctx.root.querySelector<HTMLElement>(".aui-checklist__submit")?.click(),
    },
  };
}

function paint(v: View): void {
  offerTool(v, () => tool(v));
  const { ctx, phase } = v;
  const { root, label, part, format } = ctx;
  const { d, items, rest, field, max, min, limited, on, isOn } = read(v);
  const title = str(d.title) ?? "", subtitle = str(d.subtitle), n = format.number;
  const redraw = () => paint(v);
  const counted = (many: unknown, one: unknown, count: number) => { const text = (count === 1 && str(one)) || str(many); return text && labelText(text, [{ count: n(count) }]); };

  // The app may only know the ids of the ones that failed: the user knows the names.
  const names = (id: string) => v.result?.labels?.[v.result.selected?.indexOf(id)] || items.find((o) => o.id === id)?.label;
  for (const f of v.partial?.failed ?? []) f.label ??= names(f.id);
  const again = (ids: string[]): ChecklistResult => {
    v.whole ??= v.result;
    const { selected = [], labels, values } = v.result ?? {}, only = selected.filter((id) => ids.includes(id));
    return {
      selected: only, labels: only.map((id) => labels?.[selected.indexOf(id)] ?? names(id) ?? id), retry: true,
      ...(values && { values: Object.fromEntries(only.filter((id) => id in values).map((id) => [id, values[id]!])) }),
    };
  };
  if (drawOutcome(v, redraw, again)) return;

  const answer = saved(ctx.props);
  if (answer?.cancelled || (!answer && phase === "cancelled")) return drawReceipt(v, { status: "cancelled", title: label("cancelled"), text: str(d.cancelledText) ?? label("nothing"), className: part("cancelled") });
  if (answer || phase === "done") {
    const { selected, labels } = answer?.result ?? v.whole ?? v.result!, count = selected.length;
    return drawReceipt(v, {
      title: counted(d.doneText, d.doneOneText, count) ?? label("done", { count }), className: part("done"),
      text: v.message ?? listed(ctx, selected.map((id, i) => str(labels?.[i]) ?? names(id) ?? id)),
      link: { label: label("openRecord"), href: (!answer && v.url) || undefined },
    });
  }

  const cancel = cancelButton(v, str(d.cancelLabel) ?? label("cancel"), () => {
    ctx.track("cancelled");
    settle(v, "cancel", redraw);
  });
  if (ctx.view !== "ready") {
    return renderState(ctx, { title, subtitle, skeleton: () => skeleton(items.length), footer: ctx.view !== "loading" && [errorBox(v), h("footer", { class: part("actions") }, cancel)] });
  }

  const term = items.length >= SEARCH_FROM ? v.query.trim().toLowerCase() : "";
  const matches = (o: Item) => !term || [o.label, o.meta, o.reason].some((t) => str(t)?.toLowerCase().includes(term));
  const off = phase !== "idle", sending = phase === "busy", full = on.length >= max;
  const all = ctx.size === "full";

  // New messages about rows: every row can be seen, so the first one with a message gets the focus.
  if (v.seen !== v.fields) {
    v.seen = v.fields;
    if (Object.keys(v.fields).length) {
      v.said = v.fields;
      reveal(v);
      return paint(v);
    }
  }
  // "7 selected" pressed: only the rows that were selected then. One unticked there stays until the view changes.
  const shown = items.filter((o) => matches(o) && (!v.only || v.only.has(o.id)));
  const problem = (o: Item): string | undefined => v.said[o.id] ?? (v.checked && field && isOn.has(o.id) ? wrong(v, field, valueOf(v, o)) : undefined);

  const submit = () => {
    const now = read(v);
    if (v.phase !== "idle" || now.on.length < now.min) return;
    const bad = now.field && now.on.find((o) => wrong(v, now.field!, valueOf(v, o)));
    if (bad) {
      v.checked = true;
      v.error = null;
      reveal(v);
      paint(v);
      return focusOn(root.querySelector<HTMLElement>("[data-field-error]"));
    }
    ctx.track("submitted");
    v.said = {};
    v.at = v.whole = undefined;
    settle(v, "submit", redraw, {
      selected: now.on.map((o) => o.id), labels: now.on.map((o) => o.label),
      ...(now.field && { values: Object.fromEntries(now.on.map((o) => [o.id, now.field!.type === "number" ? Number(valueOf(v, o)) : valueOf(v, o)])) }),
    });
  };
  const change = (id: string) => {
    const { [id]: _, ...others } = v.said;
    v.said = others;
    v.error = null;
    paint(v);
  };
  const tick = (id: string, to: boolean) => {
    v.ticks.set(id, to);
    change(id);
  };

  // All that the search shows, also the ones behind "Show all": the box says how many.
  const can = shown.filter((o) => !o.off), done = can.length > 0 && can.every((o) => isOn.has(o.id)), some = can.some((o) => isOn.has(o.id));
  const tooMany = on.length + can.filter((o) => !isOn.has(o.id)).length > max;
  const tickAll = () => {
    for (const o of can) v.ticks.set(o.id, !done);
    v.error = null;
    paint(v);
  };

  const draw = (o: Item): Child => {
    const id = `${v.id}-${items.indexOf(o)}`, is = isOn.has(o.id), locked = full && !is && !o.off, what = problem(o);
    const value = valueOf(v, o), reason = o.off && str(o.reason), meta = str(o.meta);
    const box = field && !o.off && {
      ...control("input", "option", o.id, "value"), id: `${id}-v`, class: `aui-input ${field.type === "select" ? "aui-select__control " : ""}${part("value")}`, disabled: !is || off, "data-item": o.id, "data-field-error": what && "",
      "aria-label": label("valueName", { label: field.label, item: o.label }), "aria-invalid": what ? "true" : null, "aria-describedby": what ? `${id}-e` : null,
    };
    const typed = (e: Event) => { v.values.set(o.id, (e.currentTarget as HTMLInputElement).value); change(o.id); };
    return h("li", { class: part("item"), key: o.id, "data-on": is && "", "data-disabled": o.off && "", "data-locked": locked && "" },
      h("div", { class: "aui-checklist__row" },
        h("label", { class: "aui-checklist__check" },
          h("input", {
            ...control("input", "option", o.id), class: "aui-check__box", type: "checkbox", value: o.id, checked: is, disabled: o.off || locked || off, "data-field-error": what && !box && "",
            "aria-describedby": [reason && `${id}-r`, what && !box && `${id}-e`].filter(Boolean).join(" ") || null,
            onchange: (e: Event) => tick(o.id, (e.currentTarget as HTMLInputElement).checked),
          }),
          h("span", { class: "aui-checklist__text" }, h("span", { class: part("label") }, o.label), reason && h("small", { class: part("reason"), id: `${id}-r` }, reason)),
          meta && h("span", { class: `aui-num ${part("meta")}` }, meta)),
        box && (field.type === "select"
          ? h("span", { class: "aui-select" }, h("select", { ...box, onchange: typed },
            !field.options.some((x) => x.value === value) && h("option", { value: "", selected: true }, label("choose")),
            field.options.map((x) => h("option", { value: x.value, selected: x.value === value }, x.label))), Icon("chevron", 14))
          : h("input", { ...box, type: field.type, value, min: field.type === "number" ? field.min : null, max: field.type === "number" ? field.max : null, step: field.type === "number" ? "any" : null, autocomplete: "off", oninput: typed }))),
      what && h("p", { class: "aui-field__error aui-checklist__wrong", id: `${id}-e` }, what));
  };

  const status = on.length < min && min > 1 ? label("atLeast", { min: n(min) }) : limited ? label("upTo", { max: n(max) }) : "";
  const total = v.result?.selected.length ?? 0;
  const at = sending && v.at ? v.at.label ? label("progressAt", { done: n(v.at.done), total: n(total), label: v.at.label }) : label("progress", { done: n(v.at.done), total: n(total) }) : undefined;

  const rows = (): Child => [
    items.length >= SEARCH_FROM && SearchField({
      className: part("search"), label: label("search", { count: n(items.length) }), value: v.query, disabled: off, found: term ? shown.length : undefined, total: items.length,
      labels: { clear: label("clear"), found: (x: unknown) => label("found", x) }, onInput: (query) => { v.query = query; v.page = 1; paint(v); },
    }),
    items.length > 1 && h("div", { class: part("all") },
      h("label", { class: "aui-checklist__check" },
        h("input", { ...control("input", "select-all"), class: "aui-check__box", type: "checkbox", checked: done, "data-some": some && !done && "", disabled: off || !can.length || (!done && tooMany), onchange: tickAll }),
        h("span", { class: "aui-checklist__text" }, term ? label("selectFound", { count: n(can.length) }) : label("selectAll"))),
      h("button", {
        ...control("input", "only-selected"), class: `aui-num ${part("count")}`, type: "button", "aria-pressed": String(!!v.only), title: label("showSelected"), disabled: off || (!on.length && !v.only),
        onclick: () => { v.only = v.only ? undefined : new Set(isOn); v.page = 1; paint(v); },
      }, label("count", { count: n(on.length) })),
      h("span", { class: "aui-sr", role: "status" }, label("count", { count: n(on.length) }))),
    shown.length > 0 || v.hold.height ? Pages({
      className: part("rows"), label: title || label("selectAll"), total: shown.length, size: FIRST, all, page: v.page, hold: v.hold, locale: ctx.locale, notShown: term || v.only ? 0 : rest,
      // A search with no result is as tall as a page: the buttons stay where they are.
      rows: (from, to) => (shown.length ? h("ul", { class: part("list"), "data-values": field && "" }, shown.slice(from, to).map(draw)) : h("p", { class: part("none") }, label("noMatch", { query: v.query.trim() }))),
      onPage: (to) => { v.page = to; paint(v); },
      labels: { range: (x: unknown) => label("range", x), previous: label("previous"), next: label("next"), notShown: (x: unknown) => label("notShown", x) },
    }) : h("p", { class: part("none") }, label("noMatch", { query: v.query.trim() })),
  ];

  patch(root, Card({
    title, subtitle,
    parts: { head: part("header"), title: part("title"), subtitle: part("subtitle") },
    className: part("card"),
    attrs: { role: "group", "aria-label": title || null, "aria-busy": off && "true", "data-phase": phase },
    body: [
      str(d.note) && h("p", { class: part("note") }, d.note),
      at ? h("div", { class: part("working"), key: "working" }, ProgressBar({ value: v.at!.done, max: total || 1, label: title || label("busy"), valueText: at }), h("p", { role: "status" }, at))
        : h("div", {
          key: "rows",
          // Never a form: a sandboxed frame blocks its submission. Enter in a row does the same here.
          onkeydown: (e: KeyboardEvent) => {
            if (e.key !== "Enter" || e.isComposing || !(e.target as HTMLElement).closest("li input")) return;
            e.preventDefault();
            if (!e.repeat) submit();
          },
        }, rows()),
      errorBox(v),
    ],
    footer: h("footer", { class: part("actions") },
      h("span", { class: part("status"), role: "status" }, status),
      cancel,
      h("button", { ...control("commit", "submit"), class: `aui-btn aui-btn--primary ${part("submit")}`, type: "button", disabled: off || on.length < min, "aria-busy": sending && "true", onclick: submit },
        sending ? [Spinner(), str(d.busyLabel) ?? label("busy")]
          // One box: on a server page the number is a placeholder of its own, and the button would put its gap around it.
          : h("span", null, counted(d.submitLabel, d.submitOneLabel, on.length) ?? label("submit", { count: on.length })))),
  }));
  keepPageHeight(root, v.hold);
  keepHeight(root, ctx.size !== "full");
  // A click checks a box by itself: what is drawn decides. Nothing in HTML says "some of them".
  for (const i of root.querySelectorAll?.<HTMLInputElement>(".aui-check__box") ?? []) {
    const to = i.hasAttribute("checked");
    if (i.checked !== to) i.checked = to;
    i.indeterminate = i.hasAttribute("data-some");
  }
}

/** Every row can be seen. */
function reveal(v: View): void {
  v.query = "";
  v.only = undefined;
  // The page of the first row with a message.
  const { items } = read(v), where = items.findIndex((o) => v.said[o.id] ?? v.fields[o.id]);
  if (where >= 0 && v.ctx.size !== "full") v.page = Math.floor(where / FIRST) + 1;
}

// ---------- for the agent ----------

/** The rows that show and the ones that are ticked. What the user typed is in `edited`, never in the sentence. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  const answer = saved(ctx.props);
  if (answer) return { selected: answer.result && { ...answer.result } };
  const { d, items, rest, field, on, isOn } = read(v), name = str(d.title);
  const selected = v.phase === "idle" ? { ids: on.map((o) => o.id), labels: on.map((o) => o.label) } : { ...(v.whole ?? v.result) };
  const term = v.query.trim().toLowerCase();
  const shown = { rows: items.filter((o) => !term || [o.label, o.meta, o.reason].some((t) => str(t)?.toLowerCase().includes(term))).map((o) => o.label) };
  const edited = Object.fromEntries(items.filter((o) => field && v.values.has(o.id) && v.values.get(o.id) !== String(o.value ?? "")).map((o) => [o.id, { from: o.value ?? null, to: v.values.get(o.id) }]));
  if (v.phase !== "idle" || v.error) return { shown, selected, edited };
  const did = (to: boolean) => items.filter((o) => !o.off && isOn.has(o.id) === to && (o.checked === true) !== to).map((o) => o.label);
  const said = (verb: string, names: string[]) => (names.length ? ` The user ${verb} ${names.slice(0, 5).join(", ")}${names.length > 5 ? ` and ${names.length - 5} more` : ""}.` : "");
  return {
    text: `${name ? `"${name}"` : "The list"}: ${on.length} of ${items.length + rest} ticked, not sent yet.${said("ticked", did(true))}${said("unticked", did(false))}${term ? " The list is filtered." : ""}`,
    shown, selected, edited,
  };
}

export const Checklist = /* @__PURE__ */ defineComponent<ChecklistData, ChecklistResult, ChecklistProps>({
  name: "Checklist",
  tag: "aui-checklist",
  kind: "input",
  meta: {
    title: "Checklist",
    whenToUse: "The agent found a list of items and the user decides which ones to go on with, 2 to 200: invoice lines to add, contacts to invite, orders to close. The agent ticks its suggestion; each row can have a number, a text or a choice of its own.",
    whenNotToUse: "One choice, or a few options that each need a description or a price (Picker). Rows to read, sort and page (DataTable). Rows with several fields to fix (TableCanvas). One yes or no for all of them (Confirm).",
    mobile: "same",
  },
  parts: checklistParts,
  labels: checklistLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ selected: string[]; labels: string[]; values?: Record<string, string | number>; retry?: true }", doc: "The user ticked the rows and pressed the button. Act on them in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the card open with its message). The callback also gets { progress(done, label) } to show how far it is. Again with retry for the rows that didn't go through, if the user tries those again." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user cancelled (also from the empty and error states). A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with its rows." },
    submitted: { doc: "The user sent the ticked rows. msSinceShown is the time they took. Which rows is never sent.", perAttempt: true, ends: true },
    failed: { doc: "It didn't go through (onSubmit threw or was rejected); the card stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user cancelled (also from the empty and error states). msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user chose rows: pass on { selected, labels, values }, and what your app did with them: how many went through, and which didn't and why." },
    { from: "onCancel", means: "cancelled", result: "The user cancelled: tell the waiting agent that nothing was chosen." },
  ],
  props: ["answer", "webmcp"],
  webmcp: true,
  answered: (props) => !!saved(props),
  describe,
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = { ...asking<Ctx, ChecklistResult>(ctx, uid("aui-checklist")), ticks: new Map(), values: new Map(), query: "", page: 1, hold: {}, checked: false, said: {} }));
    const view = v, { onSubmit } = ctx.props;
    // onSubmit gets a second argument: how it tells how far it is.
    v.ctx = typeof onSubmit !== "function" ? ctx : { ...ctx, props: { ...ctx.props, onSubmit: (result: ChecklistResult) => onSubmit(result, { progress: (done, label) => {
      if (view.phase !== "busy" || !(done >= 0)) return;
      view.at = { done: Math.min(done, view.result?.selected.length ?? done), label: str(label) };
      paint(view);
    } }) } };
    checkAnswer(v, !!saved(ctx.props), "Checklist", "{ selected: string[] } or { cancelled: true }");
    paint(v);
    return (removed) => { if (removed) dropTool(ctx.root); };
  },
}, schema);
