import { control } from "../../core/control.ts";
import { asking, cancelButton, checkAnswer, drawAnswer, drawOutcome, errorBox, isCancelled, settle, unsettled, type Asking } from "../../core/settle.ts";
import { dropTool, offerTool, quoted, type Tool } from "../../core/webmcp.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { keepHeight } from "../../core/keep-height.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { focusIn, focusOn } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { who } from "../../core/screen.ts";
import { list, num, obj, picture, str } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { IconName, RenderContext, ScreenState } from "../../core/types.ts";
import { Card } from "../../primitives/Card.ts";
import { Icon } from "../../primitives/Icon.ts";
import { Pages, keepPageHeight, pagesOf } from "../../primitives/Pages.ts";
import { firstOf, pageWords, recordHead } from "../../primitives/RecordCard.ts";
import { SearchField } from "../../primitives/SearchField.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { TextField } from "../../primitives/TextField.ts";
import { schema } from "./schema.gen.ts";
import { pickerLabels, pickerParts } from "./labels.ts";
import type { PickerData, PickerOption, PickerOther, PickerProps, PickerResult } from "./types.ts";

export type { PickerData, PickerLabel, PickerOption, PickerOther, PickerPart, PickerProps, PickerResult } from "./types.ts";

type Ctx = RenderContext<PickerData, PickerResult, PickerProps>;
type Option = Partial<PickerOption> & { id: string; label: string; off: boolean };

const MAX_OPTIONS = 100;
/** This many options get a search. */
const SEARCH_FROM = 8;

/** The answer, and what the user did so far. All of it stays when the data or the size changes. */
interface View extends Asking<Ctx, PickerResult> {
  /** Their choice: undefined is the data's own. */
  chosen?: string[];
  query: string;
  /** All options show, in a chat. */
  /** The page of options that shows in a chat, from 1. */
  page?: number;
  /** The height of a full page of options. */
  hold: { height?: number };
  /** They are writing their own answer. */
  writing?: boolean;
  own: string;
}
const views = new WeakMap<HTMLElement, View>();

/** The options with an id, each id once. */
function optionsOf(v: unknown): Option[] {
  const ids = new Set<string>();
  return list<PickerOption>(v).flatMap((o) => {
    const id = str(o.id);
    if (!id || ids.has(id)) return [];
    ids.add(id);
    return [{ ...o, id, label: str(o.label) ?? id, off: o.disabled === true }];
  });
}

const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => str(x)) : []);

/** What the saved answer says: the options, a cancel, or nothing it can draw. */
function saved({ answer }: Readonly<PickerProps>): { result?: PickerResult; cancelled?: boolean } | null {
  if (unsettled(answer)) return null;
  if (isCancelled(answer)) return { cancelled: true };
  const a = obj<PickerResult>(answer), selected = texts(a.selected);
  const other = str(a.other);
  if (!selected.length) return other ? { result: { selected, labels: [], other } } : null;
  return { result: { selected, labels: Array.isArray(a.labels) ? a.labels : [] } };
}

/** "A, B and C", in the reader's language. */
function listed(locale: string, names: string[]): string {
  const options = { type: "conjunction" } as const;
  try { return new Intl.ListFormat(locale, options).format(names); } catch { return new Intl.ListFormat(undefined, options).format(names); }
}

/** In front of the label: a picture, initials or an icon. */
function lead(ctx: Ctx, o: Option): Child {
  const avatar = str(o.avatar), cls = ctx.part("lead");
  if (avatar) {
    const image = /^(https?:|\/|\.)/.test(avatar);
    return image ? picture(o.label, avatar, "circle", cls) : picture(o.label, undefined, "circle", cls, /[:/<]/.test(avatar) ? undefined : avatar.slice(0, 2).toUpperCase());
  }
  return str(o.icon) && h("span", { class: cls, "aria-hidden": "true" }, Icon(o.icon!, 18));
}

const NAMES = [28, 22, 34, 26, 30, 24];
const LINES = [64, 72, 56, 68, 60, 70];

/** The options in bones, in the layout they will have, then the buttons. */
function skeleton(count: number, grid: boolean): Child {
  return [
    h("div", { class: `aui-rec__edge aui-picker__list${grid ? " aui-picker__list--grid" : ""}` }, Array.from({ length: count }, (_, i) =>
      h("div", { class: "aui-picker__option aui-picker__sk-option" },
        !grid && bone("28px", "28px", { cls: "aui-bone--round", i }),
        h("span", { class: "aui-sk-stack" }, bone(`${grid ? 60 : NAMES[i % 6]}%`, "10px", { i }), bone(`${grid ? 80 : LINES[i % 6]}%`, "8px", { i })),
        !grid && bone("16px", "16px", { cls: "aui-bone--round", i })))),
    h("div", { class: "aui-rec__foot" }, bone("72px", "32px", { cls: "aui-bone--box" }), bone("92px", "32px", { cls: "aui-bone--box" })),
  ];
}

/** What the card shows now: drawn by paint, said by describe. */
function read(v: View) {
  const { ctx } = v;
  const d = obj<PickerData>(ctx.data);
  const all = optionsOf(d.options), options = all.slice(0, MAX_OPTIONS), n = options.length;
  const multiple = d.multiple === true, grid = d.layout === "grid", page = ctx.size === "full";
  const max = multiple ? Math.min(n, Math.max(1, Math.floor(num(d.max) ?? n))) : 1;
  const usable = (ids: string[]) => new Set(ids.filter((id) => options.some((o) => o.id === id && !o.off)).slice(0, max));
  // Theirs, then the data's; only what is there and can be chosen, in the options' order.
  const want = usable(v.chosen ?? texts(d.selected));
  const searches = n >= SEARCH_FROM;
  const term = searches ? v.query.trim().toLowerCase() : "";
  const left = options.filter((o) => !term || [o.label, o.description, o.meta, o.badge].some((t) => str(t)?.toLowerCase().includes(term)));
  const first = firstOf(left.length, grid ? 9 : searches ? 4 : 5);
  // In a chat, what the agent suggests is never behind the button.
  const suggested = usable(texts(d.selected));
  const behind = page ? [] : left.slice(first).filter((o) => suggested.has(o.id));
  const rows = behind.length ? [...behind, ...left.filter((o) => !behind.includes(o))] : left;
  // A chat shows a page of them; a search starts at its first page.
  const pages = page ? 1 : pagesOf(rows.length, first), at = Math.min(v.page ?? 1, pages);
  const from = pages > 1 ? (at - 1) * first : 0, to = pages > 1 ? Math.min(rows.length, at * first) : rows.length, count = to - from;
  const other = d.other && typeof d.other === "object" ? obj<PickerOther>(d.other) : null;
  return { d, options, n, notShown: all.length - n, multiple, grid, page, max, want, chosen: options.filter((o) => want.has(o.id)), searches, term, rows, first, at, from, to, count, other, writing: !!v.writing && !!other };
}

/** The choice, for an agent outside the page. */
function tool(v: View): Tool {
  const { ctx } = v, { d, options, want, multiple, max, n, other } = read(v), title = str(d.title) ?? "";
  return {
    component: "Picker", title, does: `Choose in ${quoted(title, "this list")} for the user`, about: [str(d.subtitle), str(d.note)],
    button: str(d.submitLabel) ?? ctx.label("submit"),
    fields: [
      {
        name: "choice", type: multiple ? "many" : "select", ...(multiple && { most: max }), needed: !want.size && !other,
        about: `${title || ctx.label("chooseOne")}${multiple && max < n ? `: at most ${max}` : ""}`,
        options: options.filter((o) => !o.off).map((o) => {
          const more = [str(o.description), str(o.badge), [str(o.meta), str(o.metaSub)].filter(Boolean).join(" ")].filter(Boolean).join(", ");
          return { value: o.id, text: more ? `${o.label}: ${more}` : o.label };
        }),
      },
      ...(other ? [{ name: "other", type: "text" as const, about: `${str(other.question) ?? ctx.label("otherQuestion")} Only if none of the options fits` }] : []),
    ],
    take(name, value) {
      if (name === "other") {
        v.own = value as string;
        v.writing = !!v.own.trim();
      } else {
        v.chosen = typeof value === "string" ? [value] : value as string[];
        v.writing = false;
        v.query = "";
        const now = read(v);
        // The user sees what they are asked to agree to: the page of the first one chosen.
        const where = now.chosen.length ? now.rows.indexOf(now.chosen[0]!) : -1;
        if (where >= 0 && (where < now.from || where >= now.to)) v.page = Math.floor(where / now.first) + 1;
      }
      v.error = null;
      v.fields = {};
      paint(v);
    },
    send: {
      wrong: () => { const now = read(v); return (now.writing ? v.own.trim() : now.chosen.length) ? [] : ["Nothing is chosen"]; },
      press: () => ctx.root.querySelector<HTMLElement>(".aui-picker__submit")?.click(),
    },
  };
}

function paint(v: View): void {
  offerTool(v, () => tool(v));
  const { ctx, phase } = v;
  const { root, label, part, format } = ctx;
  const { d, options, n, notShown, multiple, grid, page, max, want, chosen, searches, term, rows, first, at, other, writing } = read(v);
  const title = str(d.title) ?? "", subtitle = str(d.subtitle), icon = (str(d.icon) ?? (multiple ? "list" : "check")) as IconName;
  const redraw = () => paint(v);

  // The app may only know the ids of the ones that failed: the user knows the names.
  const { selected: sent = [], labels: sentLabels = [], other: wrote } = v.result ?? {}, nameOf = (x: string) => str(sentLabels[sent.indexOf(x)]) ?? options.find((o) => o.id === x)?.label;
  for (const f of v.partial?.failed ?? []) f.label ??= nameOf(f.id);
  const again = (ids: string[]): PickerResult => {
    const only = sent.filter((x) => ids.includes(x));
    return { selected: only, labels: only.map((x) => nameOf(x) ?? x), ...(wrote != null && { other: wrote }), retry: true };
  };
  if (drawOutcome(v, redraw, again)) return;
  const answer = saved(ctx.props);
  if (answer?.cancelled || (!answer && phase === "cancelled")) return drawAnswer(v, "cancelled", { text: str(d.cancelledText) ?? label("cancelled") });
  if (answer || phase === "done") {
    const { selected, labels, other: own } = answer?.result ?? v.result!;
    const found = selected.map((id) => options.find((o) => o.id === id));
    const names = own ? [own] : selected.map((id, i) => found[i]?.label ?? str(labels[i]) ?? id);
    const one = found.length === 1 ? found[0] : undefined;
    const said = names.length > 3 ? [...names.slice(0, 2), label("more", { count: format.number(names.length - 2) })] : names;
    const line = v.message ?? (page && str(one?.description)); // one short line in a chat
    return drawAnswer(v, "done", {
      text: [h("div", {}, h("span", { class: "aui-choice__lead" }, `${str(d.receiptLabel) ?? label("chosen")} `), h("strong", {}, listed(ctx.locale, said))),
        line && h("p", { class: "aui-card__sub" }, line)],
      end: str(one?.meta) && h("span", { class: "aui-choice__end aui-num" }, one!.meta, str(one!.metaSub) && h("small", {}, ` ${one!.metaSub}`)),
    });
  }

  const cancel = cancelButton(v, str(d.cancelLabel) ?? label("cancel"), () => {
    ctx.track("cancelled");
    settle(v, "cancel", redraw);
  });
  if (ctx.view !== "ready") {
    return renderState(ctx, {
      title, subtitle, skeleton: () => skeleton(page ? n || 4 : Math.min(n || 4, 5), grid),
      footer: ctx.view !== "loading" && [errorBox(v), h("footer", { class: ["aui-rec__foot", part("actions")] }, cancel)],
    });
  }

  const off = phase !== "idle", busy = phase === "busy", full = multiple && chosen.length >= max;
  const own = v.own.trim();
  const submit = () => {
    if (v.phase !== "idle" || !(writing ? own : chosen.length)) return;
    ctx.track("chosen");
    settle(v, "submit", redraw, writing ? { selected: [], labels: [], other: own } : { selected: chosen.map((o) => o.id), labels: chosen.map((o) => o.label) });
  };
  // Never a form: a sandboxed frame blocks its submission. Enter does the same here.
  const onkeydown = (e: KeyboardEvent) => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    if (!e.repeat) submit();
  };
  const toggle = (id: string, on: boolean) => {
    v.chosen = multiple ? [...[...want].filter((x) => x !== id), ...(on ? [id] : [])] : [id];
    v.error = null;
    redraw();
  };
  /** To the field for their own answer, and back. The focus goes along. */
  const turn = (to: boolean) => {
    const follow = !!focusIn(root);
    v.writing = to;
    v.error = null;
    v.fields = {};
    redraw();
    if (follow) focusOn(root.querySelector<HTMLElement>(to ? ".aui-picker__own input" : ".aui-picker__other"));
  };

  const draw = (o: Option): Child => {
    const id = `${v.id}-${options.indexOf(o)}`, on = want.has(o.id), locked = full && !on && !o.off;
    const meta = !grid && str(o.meta), metaSub = !grid && str(o.metaSub), line = (o.off && str(o.disabledReason)) || str(o.description);
    return h("label", { class: part("option"), key: o.id, for: id, "data-on": on && "", "data-disabled": o.off && "", "data-locked": locked && "" },
      // Over the whole option: a finger and a screen reader find it where it is drawn.
      h("input", {
        ...control("input", "option", o.id), class: "aui-picker__input", type: multiple ? "checkbox" : "radio", name: v.id, id, value: o.id, checked: on, disabled: o.off || locked || off,
        // Its name is the label, the badge and the price; its line is read after it.
        "aria-labelledby": `${id}-l${meta || metaSub ? ` ${id}-m` : ""}`, "aria-describedby": line && `${id}-d`,
        onchange: (e: Event) => toggle(o.id, (e.currentTarget as HTMLInputElement).checked),
      }),
      !grid && lead(ctx, o),
      h("span", { class: "aui-picker__main" },
        h("span", { class: "aui-picker__label", id: `${id}-l` },
          h("span", { class: part("name") }, o.label),
          str(o.badge) && h("span", { class: part("badge") }, o.badge)),
        line && h("span", { class: part("description"), id: `${id}-d` }, line),
        (meta || metaSub) && h("span", { class: part("meta"), id: `${id}-m` }, meta && h("b", { class: "aui-num" }, meta), metaSub && h("small", {}, metaSub))),
      h("span", { class: part("mark"), "aria-hidden": "true" }, multiple && Icon("check", 12)));
  };

  const button = (name: "submit", text: string, ready: boolean) => h("button", {
    ...control("commit", "submit"), class: `aui-btn aui-btn--primary ${part(name)}`, type: "button", disabled: off || !ready, "aria-busy": busy && "true", onclick: submit,
  }, busy ? [Spinner(), str(d.busyLabel) ?? label("busy")] : text);

  /** A label with its count in bold. */
  const bold = (name: "chosenCount" | "chosenOf"): Child => {
    const [before, after] = label(name, { count: "\0", max: format.number(max) }).split("\0");
    return [before, h("b", { class: "aui-num" }, format.number(chosen.length)), after];
  };
  const one = chosen[0];
  const status = multiple
    ? one ? bold(max < n ? "chosenOf" : "chosenCount") : max < n ? label("chooseUpTo", { max: format.number(max) }) : label("chooseAny")
    : one ? [h("b", {}, one.label), str(one.meta) && ` \u00b7 ${one.meta}`] : label("chooseOne");

  const ownField: Child = writing && h("div", { key: "own", class: part("own"), onkeydown },
    TextField({
      label: str(other!.question) ?? label("otherQuestion"), value: v.own, placeholder: str(other!.placeholder), disabled: off, error: v.fields.other, control: "other-answer",
      onInput: (value) => { v.own = value; v.error = null; v.fields = {}; redraw(); },
    }));
  const choose: Child = !writing && [
    page && str(d.note) && h("p", { class: part("note") }, d.note),
    searches && SearchField({
      className: part("search"), label: label("searchName"), placeholder: str(d.searchPlaceholder) ?? label("search", { count: format.number(n) }),
      value: v.query, disabled: off, found: term ? rows.length : undefined, total: n,
      labels: { clear: () => label("clearSearch"), found: (p) => label("found", { count: format.number(Number(p.found)), total: format.number(Number(p.total)) }) },
      onInput: (value) => { v.query = value; v.page = 1; redraw(); },
      attrs: {
        class: part("query"), "aria-controls": v.id,
        onkeydown: (e: KeyboardEvent) => {
          if (e.key !== "ArrowDown") return;
          const open = [...root.querySelectorAll<HTMLInputElement>(".aui-picker__input:not(:disabled)")];
          if (!open.length) return;
          e.preventDefault();
          focusOn(open.find((i) => i.checked) ?? open[0]);
        },
      },
    }),
    Pages({
      className: "aui-rec__edge", label: title || label("searchName"), total: rows.length, size: first, all: page, page: at, hold: v.hold, locale: ctx.locale,
      onPage: (to) => { v.page = to; redraw(); }, notShown: term ? 0 : notShown, labels: pageWords(ctx),
      rows: (from, to) => [
        h("div", {
          class: `${part("list")}${grid ? " aui-picker__list--grid" : ""}`, id: v.id, role: multiple ? "group" : "radiogroup", "aria-label": title || null, onkeydown,
        }, rows.slice(from, to).map(draw)),
        // In the list's place, so a search with no result is as tall as one with four.
        h("p", { class: part("none"), hidden: rows.length > 0 || !term }, !rows.length && term && label("noMatch", { query: v.query.trim() })),
      ],
    }),
    other && h("button", { ...control("input", "other"), class: `aui-more__btn aui-rec__edge ${part("other")}`, type: "button", disabled: off, onclick: () => turn(true) }, str(other.label) ?? label("other")),
  ];

  patch(root, Card({
    header: recordHead(ctx, { title, subtitle, icon }),
    className: `aui-rec ${part("card")}`,
    attrs: { "aria-label": title || null, "aria-busy": off && "true", "data-phase": phase, "data-multiple": multiple && "" },
    body: [ownField, choose, errorBox(v)],
    footer: writing
      ? h("footer", { class: ["aui-rec__foot", part("actions")] },
        h("button", { ...control("input", "back"), key: "back", class: `aui-btn aui-btn--ghost ${part("back")}`, type: "button", disabled: off, onclick: () => turn(false) }, label("back")),
        button("submit", label("useThis"), !!own))
      : h("footer", { class: ["aui-rec__foot", part("actions")] },
        h("span", { class: part("status"), "aria-live": multiple && "polite" }, status),
        cancel, button("submit", str(d.submitLabel) ?? label("submit"), !!one)),
  }));
  keepPageHeight(root, v.hold);
  keepHeight(root, ctx.size !== "full");
  // The app's message for the field: the focus goes there after a failure.
  if (v.fields.other) root.querySelector?.(".aui-picker__own input")?.setAttribute("data-field-error", "");
  // A click checks an input by itself, and turns its radio group's others off: what is drawn decides.
  for (const i of root.querySelectorAll?.<HTMLInputElement>(".aui-picker__input") ?? []) if (i.checked !== want.has(i.value)) i.checked = want.has(i.value);
}

/** For the agent: what shows and what is chosen. What the user typed is never in it. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (!v) return {};
  const { d, options, n, multiple, max, chosen, term, rows, from, to, count, writing } = read(v);
  const where = str(d.title) ? ` in "${d.title}"` : "";
  const result = saved(ctx.props)?.result ?? (v.phase === "done" ? v.result : undefined);
  if (result?.other) return { text: `${who(v)} wrote ${v.byAgent ? "its" : "their"} own answer${where}.` };
  if (result) {
    const names = result.selected.map((id, i) => options.find((o) => o.id === id)?.label ?? str(result.labels[i]) ?? id);
    const not = v.phase === "done" ? v.partial?.failed.map((f) => f.id) ?? [] : [];
    return { text: `${who(v)} chose ${listed("en", names)}${where}.`, selected: result.selected.filter((id) => !not.includes(id)) };
  }
  const selected = !writing && chosen.length ? { selected: chosen.map((o) => o.id) } : {};
  if (ctx.view !== "ready" || v.phase !== "idle" || v.error) return selected;
  if (writing) return { text: `The user wants none of the options${where} and is writing their own answer. Nothing is sent yet.` };
  const upTo = multiple ? max < n ? ` (up to ${max})` : " (several)" : "";
  return {
    text: `The user is choosing${where}${upTo}; ${count} of ${n} options show${term ? ", filtered by a search" : ""}.${chosen.length ? ` Chosen so far: ${listed("en", chosen.map((o) => o.label))}.` : ""} Nothing is sent yet.`,
    shown: { options: rows.slice(from, to).map((o) => o.id) },
    ...selected,
  };
}

export const Picker = /* @__PURE__ */ defineComponent<PickerData, PickerResult, PickerProps>({
  name: "Picker",
  tag: "aui-picker",
  kind: "input",
  meta: {
    title: "Picker",
    whenToUse: "The next step depends on a choice between 2–100 concrete options the agent already has (a plan, a time slot, an owner), and each option needs more than a word: a description, a price, a badge.",
    whenNotToUse: "Short questions whose answers are a few words (AskUserQuestion). A yes or no before a change (Confirm). Values the user types in (FormApproval). Answers that build on each other (Wizard). More than 100 options (ask, then search).",
    mobile: "same",
  },
  parts: pickerParts,
  labels: pickerLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ selected: string[]; labels: string[]; other?: string; retry?: true }", doc: "The user chose and pressed the button (or Enter on an option). Act on it in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the card open with its message). Fires once." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user cancelled (also from the empty and error states). A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with its options." },
    chosen: { doc: "The user chose and continued. msSinceShown is the time they took to decide. Which options is never sent.", perAttempt: true, ends: true },
    failed: { doc: "The choice didn't go through (onSubmit threw or was rejected); the card stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user cancelled (also from the empty and error states). msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user chose: pass on { selected, labels }, or { other } with the user's own words, the answer the agent waits for." },
    { from: "onCancel", means: "cancelled", result: "The user cancelled: tell the waiting agent that nothing was chosen." },
  ],
  props: ["answer", "webmcp"],
  webmcp: true,
  answered: (props) => !!saved(props),
  describe,
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = { ...asking<Ctx, PickerResult>(ctx, uid("aui-picker")), query: "", own: "", hold: {} }));
    v.ctx = ctx;
    checkAnswer(v, !!saved(ctx.props), "Picker", "{ selected: string[] } or { cancelled: true }");
    paint(v);
    return (removed) => { if (removed) dropTool(ctx.root); };
  },
}, schema);
