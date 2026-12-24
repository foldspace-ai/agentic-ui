// Confirm: an input card. Before a consequential change the user sees exactly what changes and confirms or cancels it.
// How it waits, fails and settles is core/settle.ts, the same for every input card.
import { control } from "../../core/control.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { keepHeight } from "../../core/keep-height.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { uid } from "../../core/ids.ts";
import { asking, cancelButton, checkAnswer, drawOutcome, drawSettled, errorBox, receiptLink, settle, unsettled, type Asking } from "../../core/settle.ts";
import { dropTool, offerTool, quoted, type Tool } from "../../core/webmcp.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext } from "../../core/types.ts";
import { cancelledLine, doneLine } from "../../primitives/form-done.ts";
import { pageWords } from "../../primitives/RecordCard.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { MAX_PAGE_ROWS, PAGE_ROWS, Pages, keepPageHeight, pagesOf } from "../../primitives/Pages.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { schema } from "./schema.gen.ts";
import { confirmLabels, confirmParts } from "./labels.ts";
import type { ConfirmChange, ConfirmData, ConfirmProps, ConfirmResult } from "./types.ts";

export type { ConfirmChange, ConfirmData, ConfirmLabel, ConfirmPart, ConfirmProps, ConfirmResult } from "./types.ts";

type Ctx = RenderContext<ConfirmData, ConfirmResult, ConfirmProps>;

/** The card's own state: kept across redraws and update(), never sent anywhere. One per mounted root. */
interface View extends Asking<Ctx, ConfirmResult> {
  typed: string;
  /** The page of changes that shows in a chat, from 1. */
  page: number;
  /** The pages that were on the screen: the button waits for all of them. */
  seen: Set<number>;
  /** The height of a full page of changes. */
  hold: { height?: number };
}
const views = new WeakMap<HTMLElement, View>();

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
/** A change's value: a text or a number, or nothing. */
const value = (v: unknown): string | number | undefined => (typeof v === "string" && v !== "") || (typeof v === "number" && Number.isFinite(v)) ? v : undefined;
const isChange = (c: unknown): c is ConfirmChange => !!str((c as ConfirmChange | null | undefined)?.field);

/** The answer the app saved and passes back, as the phase it draws. Anything but { confirmed: boolean } is no answer. */
function answerPhase(props: Readonly<ConfirmProps>): "done" | "cancelled" | undefined {
  const confirmed: unknown = props.answer?.confirmed;
  return typeof confirmed !== "boolean" || unsettled(props.answer) ? undefined : confirmed ? "done" : "cancelled";
}

const MAX_CHANGES = 100;
/** The data with everything wrong dropped (bad data never throws; text stays text). */
function clean(raw: unknown) {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<ConfirmData>;
  const danger = d.tone === "destructive";
  const done = d.done ?? {};
  const changes = Array.isArray(d.changes) ? d.changes.filter(isChange) : [];
  const link = typeof done.link?.href === "string" ? done.link : undefined;
  return {
    title: str(d.title) ?? "",
    subtitle: str(d.subtitle),
    icon: (str(d.icon) ?? (danger ? "alert" : "shield")) as IconName,
    summary: str(d.summary),
    changes: changes.slice(0, MAX_CHANGES),
    cut: Math.max(0, changes.length - MAX_CHANGES),
    impact: str(d.impact),
    impactIcon: (str(d.impactIcon) ?? "info") as IconName,
    danger,
    warning: str(d.warning),
    word: danger ? (str(d.confirmWord)?.trim() ?? "") : "",
    confirmLabel: str(d.confirmLabel),
    busyLabel: str(d.busyLabel),
    cancelLabel: str(d.cancelLabel),
    removedLabel: str(d.removedLabel),
    doneTitle: str(done.title),
    doneText: str(done.text),
    doneLink: link ? { label: str(link.label), href: safeUrl(link.href) } : undefined,
    cancelledText: str(d.cancelledText),
  };
}
type Clean = ReturnType<typeof clean>;

function matches(v: View, word: string): boolean {
  return !word || v.typed.trim().toLowerCase() === word.toLowerCase();
}

/** Changes on a page in a chat: 5, and 10 when there are more than 15, so a hundred of them are ten pages. */
const sizeOf = (changes: number) => (changes > MAX_PAGE_ROWS ? 10 : PAGE_ROWS);
/** How a chat pages the changes, and whether every page was on the screen. Nothing is approved unseen. */
function paging(v: View, changes: number) {
  const size = sizeOf(changes), pages = v.ctx.size === "full" ? 1 : pagesOf(changes, size), page = Math.min(v.page, pages);
  return { size, pages, page, sawAll: pages === 1 || Array.from({ length: pages }, (_, i) => i + 1).every((p) => p === page || v.seen.has(p)) };
}

/**
 * The confirm button's click, and Enter in the type-to-confirm field. Never a form submission: in an
 * iframe with sandbox="allow-scripts" the browser blocks forms (tests/e2e/sandbox.spec.ts).
 */
function onConfirm(v: View, e: Event): void {
  e.preventDefault();
  const d = clean(v.ctx.data);
  if (v.phase !== "idle" || !matches(v, d.word) || !paging(v, d.changes.length).sawAll) return;
  // No values: the only field is the type-to-confirm word, a challenge the data already holds.
  v.ctx.track("confirmed");
  settle(v, "submit", () => paint(v), { confirmed: true } satisfies ConfirmResult);
}

const cancel = (v: View, d: Clean) => cancelButton(v, d.cancelLabel ?? v.ctx.label("cancel"), () => {
  v.ctx.track("cancelled");
  settle(v, "cancel", () => paint(v));
});

function onType(v: View, e: Event): void {
  v.typed = (e.currentTarget as HTMLInputElement).value;
  paint(v);
}

function row(ctx: Ctx, d: Clean, c: ConfirmChange): HTMLElement {
  const { part, label, format } = ctx;
  const from = value(c.from), to = value(c.to);
  const show = (x: string | number) => (typeof x === "number" ? format.number(x, c.format && typeof c.format === "object" ? c.format : undefined) : x);
  const sr = (key: "was" | "from" | "to") => h("span", { class: "aui-sr" }, label(key));
  const kind = from !== undefined && to === undefined ? "removed" : from === undefined && to !== undefined ? "added" : "changed";
  let vals: Child[];
  if (kind === "removed") vals = [h("del", {}, sr("was"), show(from!)), h("span", { class: part("tag"), "data-tone": "error" }, Icon("x", 11), d.removedLabel ?? label("removed"))];
  else if (kind === "added") vals = [h("span", { class: part("tag") }, Icon("plus", 11), label("added")), h("ins", {}, show(to!))];
  else vals = [
    h("del", {}, sr("from"), from !== undefined ? show(from) : label("notSet")),
    Icon("arrowRight", 14),
    h("ins", {}, sr("to"), to !== undefined ? show(to) : label("notSet")),
  ];
  return h("li", { class: `aui-formrow ${part("row")}`, "data-change": kind },
    h("span", { class: part("field") }, c.field),
    h("span", { class: `${part("values")} aui-num` }, vals));
}

/** "Type {word} to confirm", with the word as code (unless the label is a function that words it differently). */
function typeLabel(ctx: Ctx, word: string): Child[] {
  const mark = "\u0000";
  const text = ctx.label("typeToConfirm", { word: mark });
  if (!text.includes(mark)) return [ctx.label("typeToConfirm", { word })];
  const [before, after] = text.split(mark);
  return [before, h("code", {}, word), after];
}

function card(v: View, d: Clean): HTMLElement {
  const { ctx } = v;
  const { part, label } = ctx;
  const busy = v.phase === "busy";
  const { size, pages, page, sawAll } = paging(v, d.changes.length);
  v.seen.add(page);
  const ok = matches(v, d.word) && sawAll;
  const ids = { title: `${v.id}-title`, sum: `${v.id}-sum`, word: `${v.id}-word`, hint: `${v.id}-hint` };
  const idle = [Icon(d.danger ? "trash" : "check", 16), d.confirmLabel ?? label(d.danger ? "delete" : "confirm")];

  const typeBox = d.word && h("div", { class: part("type"), "data-match": ok || null },
    h("label", { for: ids.word }, typeLabel(ctx, d.word)),
    h("div", { class: "aui-confirm__wrap" },
      h("input", {
        ...control("input", "confirm-word"), id: ids.word, class: `aui-input ${part("input")}`, type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false",
        "aria-describedby": ids.hint, disabled: v.phase !== "idle", oninput: (e: Event) => onType(v, e),
        onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter" && !e.isComposing) onConfirm(v, e); },
      }),
      h("span", { class: "aui-confirm__match", "aria-hidden": "true" }, Icon("check", 16))),
    h("span", { class: [part("hint"), ctx.size === "compact" && "aui-sr"], id: ids.hint }, label("typeHint")));

  return h("section", {
    class: `aui-card aui-formcard ${part("card")}`, "data-phase": v.phase, "aria-labelledby": ids.title, "aria-describedby": d.summary ? ids.sum : null,
    "aria-busy": String(v.phase !== "idle"),
  },
    h("header", { class: `aui-card__head ${part("header")}` },
      ctx.size === "full" && h("span", { class: `aui-card__chip ${part("icon")}`, "aria-hidden": "true" }, Icon(d.icon, 18)),
      h("div", { class: "aui-card__heading" },
        h("h3", { class: `aui-card__title ${part("title")}`, id: ids.title }, d.title),
        d.subtitle && h("p", { class: `aui-card__sub ${part("subtitle")}` }, d.subtitle))),
    d.summary && h("p", { class: part("summary"), id: ids.sum }, d.summary),
    d.danger && h("p", { class: part("alert") }, Icon("alert", 14), h("strong", {}, d.warning ?? label("warning"))),
    d.changes.length > 0 && h("div", { class: "aui-formrows" }, Pages({
      label: label("changes"), total: d.changes.length, size, notShown: d.cut, all: ctx.size === "full", page, hold: v.hold, locale: ctx.locale, labels: pageWords(ctx),
      rows: (from, to) => h("ul", { class: part("changes"), "aria-label": label("changes") }, d.changes.slice(from, to).map((c) => row(ctx, d, c))),
      onPage: (to) => { v.page = to; paint(v); },
    })),
    d.impact && h("p", { class: part("impact") }, Icon(d.impactIcon, 14), h("span", {}, d.impact)),
    typeBox,
    errorBox(v),
    // Its place is there from the start, so the buttons don't move when it changes.
    pages > 1 && h("p", { class: part("seen"), role: "status" }, sawAll ? label("sawAll", { total: ctx.format.number(d.changes.length) }) : label("seeAll")),
    h("div", { class: `aui-formbar ${part("actions")}` },
      cancel(v, d),
      h("button", {
        ...control("commit", "confirm"), class: `aui-btn ${d.danger ? "aui-btn--danger" : "aui-btn--primary"} ${part("confirm")}`, type: "button", onclick: (e: Event) => onConfirm(v, e),
        disabled: v.phase !== "idle" || !ok, "aria-busy": busy ? "true" : null,
      }, busy ? [Spinner(), d.busyLabel ?? label("busy")] : idle)));
}

/** After: one compact line (done with its link, or cancelled). */
function finished(v: View, d: Clean, phase: "done" | "cancelled"): Child {
  const { part, label } = v.ctx;
  if (phase === "cancelled") {
    // After a try that failed, only the app knows what is true: it was sent.
    return cancelledLine((v.answered && v.message) || (d.cancelledText ?? label(v.result && !v.answered ? "cancelledAfter" : "cancelled")));
  }
  const text = v.message ?? d.doneText;
  return doneLine(
    h("p", { class: `aui-receipt__title ${part("doneTitle")}` }, d.doneTitle ?? label("doneTitle")),
    text && h("p", { class: `aui-receipt__text ${part("doneText")}` }, text),
    receiptLink(v, v.url ?? d.doneLink?.href, d.doneLink?.label ?? label("open")));
}

/** The confirm card in bones: the summary, the before/after rows, the impact line and the two buttons. */
function skeleton(count: number): HTMLElement {
  const field = [26, 38, 46, 32];
  return h("div", {},
    h("div", { class: "aui-confirm__sk-sum" }, bone("94%", "10px"), bone("62%", "10px", { i: 1 })),
    h("div", { class: "aui-formrows" }, Array.from({ length: count }, (_, i) =>
      h("div", { class: "aui-formrow aui-confirm__sk-row" }, bone(`${field[i % field.length]}%`, "10px", { i }), bone("96px", "10px", { i })))),
    h("div", { class: "aui-confirm__impact" }, bone("72%", "9px", { i: 3 })),
    h("div", { class: "aui-formbar aui-confirm__actions" }, [4, 5].map((i) => bone("", "", { cls: "aui-bone--box", i })))); // sized in styles.css
}

/** The question, for an agent outside the page. It has nothing to fill in, the word a user may have to type least of all. */
function tool(v: View): Tool {
  const d = clean(v.ctx.data);
  return {
    component: "Confirm", title: d.title, does: `Ask the user to confirm ${quoted(d.title, "this change")}`, about: [d.subtitle, d.summary, d.impact, d.warning],
    button: d.confirmLabel ?? v.ctx.label("confirm"), fields: [], take() { /* no fields */ },
  };
}

function paint(v: View): void {
  const { ctx } = v;
  const d = clean(ctx.data);
  offerTool(v, () => tool(v));
  ctx.root.setAttribute("data-tone", d.danger ? "destructive" : "default");
  if (drawOutcome(v, () => paint(v))) return;
  const phase = answerPhase(ctx.props) ?? v.phase; // a saved answer wins, also over one on its way
  if (phase === "done" || phase === "cancelled") return drawSettled(v, phase, () => finished(v, d, phase), "aui-formcard");
  if (!v.error) v.focused = false;
  if (ctx.view !== "ready") {
    renderState(ctx, {
      icon: ctx.size === "full" ? d.icon : undefined, title: d.title || undefined, subtitle: d.subtitle,
      skeleton: () => skeleton(d.changes.length ? Math.min(d.changes.length, 5) : 3),
      // Empty or error: nothing to confirm, so Cancel lets the user (and a waiting agent) move on.
      footer: typeof ctx.view === "object" && [errorBox(v), h("div", { class: `aui-formbar ${ctx.part("actions")}` }, cancel(v, d))],
    });
    return;
  }
  patch(ctx.root, card(v, d));
  keepPageHeight(ctx.root, v.hold);
  keepHeight(ctx.root, ctx.size !== "full");
}

export const Confirm = /* @__PURE__ */ defineComponent<ConfirmData, ConfirmResult, ConfirmProps>({
  name: "Confirm",
  tag: "aui-confirm",
  kind: "input",
  meta: {
    title: "Confirm",
    whenToUse: "The agent is about to make a change the user should approve first: billing, permissions, bulk updates, deletes, anything sent to other people. The values are settled; the user only says yes or no.",
    whenNotToUse: "The user still has values to fill in or correct (FormApproval). A choice between options (Picker). A change that is cheap to undo and was asked for in so many words (do it and show the result).",
    mobile: "variant",
  },
  parts: confirmParts,
  labels: confirmLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ confirmed: true }", doc: "The user confirmed. Make the change in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the card open with its message). It can give an Outcome: partly done, not confirmed or failed. Fires once, and once more per try." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user cancelled (also from the empty and error states). A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with the change to confirm." },
    confirmed: { doc: "The user confirmed (the button, or Enter in the type-to-confirm field). msSinceShown is the time they took to decide. The typed word is never sent.", perAttempt: true, ends: true },
    failed: { doc: "The change the user confirmed didn't go through (onSubmit threw or was rejected); the card stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user cancelled (also from the empty and error states). msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user confirmed: pass on { confirmed: true }, the answer the agent waits for." },
    { from: "onCancel", means: "cancelled", result: "The user cancelled: tell the waiting agent, so it stops waiting." },
  ],
  props: ["answer", "webmcp"],
  webmcp: true,
  answered: (props) => !!answerPhase(props),
  describe({ data, props, root, view }) {
    const d = clean(data);
    const what = d.title ? `"${d.title}"` : "the change";
    const phase = answerPhase(props) ?? views.get(root)?.phase;
    if (phase === "done") return views.get(root)?.partial ? {} : { text: `The user confirmed ${what}.` };
    if (phase === "cancelled") return { phase, text: `The user cancelled ${what}.` };
    if (phase !== "idle" || view !== "ready" || views.get(root)?.error) return {};
    return { text: `The user is asked to confirm ${what}.${d.word ? " They have to type a word first." : ""}` };
  },
  render(ctx) {
    const known = !!answerPhase(ctx.props);
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = { ...asking<Ctx, ConfirmResult>(ctx, uid("aui-confirm")), typed: "", page: 1, seen: new Set(), hold: {}, answered: known }));
    v.ctx = ctx;
    checkAnswer(v, known, "Confirm", "{ confirmed: boolean }");
    paint(v);
    return (removed) => { if (removed) dropTool(ctx.root); };
  },
}, schema);
