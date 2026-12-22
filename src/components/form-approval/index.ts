// FormApproval: an input card. The agent drafts a create or edit form; the user checks, edits and approves it.
// What the user typed is the card's own: it outlives a failed save, an update from the app and a change of size.
import { control } from "../../core/control.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { asking, cancelButton, drawOutcome, drawSettled, errorBox, listen, receiptLink, savedPhase, settle, type Asking } from "../../core/settle.ts";
import { dropTool, offerTool, quoted, type Tool } from "../../core/webmcp.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { who } from "../../core/screen.ts";
import { uid } from "../../core/ids.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext } from "../../core/types.ts";
import {
  adopt, answers, cleanFields, cleanValue, controlOf, display, editsOf, editWords, formField, isBad, onEnter, otherErrors, problem, put, str, syncFields, take, toldValues, toolFields, toolProblems, touched, trackedValue, typedValue,
  type Answers, type Control, type Field,
} from "../../primitives/form-fields.ts";
import { fileField, stopFiles, type HeldFiles } from "../../primitives/file-field.ts";
import { cancelledLine, doneLine, moreWords } from "../../primitives/form-done.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { ShowMore } from "../../primitives/ShowMore.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { schema } from "./schema.gen.ts";
import { formApprovalLabels, formApprovalParts } from "./labels.ts";
import type { FormApprovalData, FormApprovalProps, FormApprovalResult, FormValues } from "./types.ts";

export type {
  FormApprovalData, FormApprovalLabel, FormApprovalPart, FormApprovalProps, FormApprovalResult, FormField, FormOption, FormReceipt, FormValues,
} from "./types.ts";

type Ctx = RenderContext<FormApprovalData, FormApprovalResult, FormApprovalProps>;

/** The card's own state: kept across redraws and update(), never sent anywhere. One per mounted root. */
interface View extends Asking<Ctx, FormApprovalResult>, Answers {
  /** The values that were submitted. */
  saved?: FormValues;
  /** Fields the user opened. In a chat the others are lines: a name and a value. */
  open: Set<string>;
  /** Every field shows. */
  all: boolean;
  files: HeldFiles;
}
const views = new WeakMap<HTMLElement, View>();

const TYPES = ["text", "email", "number", "date", "select", "textarea", "file"];
const MAX_FIELDS = 12;
/** The fields a chat shows before "Show all". */
const FIRST = 7;

/** The data with everything wrong dropped (bad data never throws; text stays text). */
function clean(raw: unknown) {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<FormApprovalData>;
  const r = d.receipt && typeof d.receipt === "object" ? d.receipt : {};
  return {
    title: str(d.title) ?? "",
    subtitle: str(d.subtitle),
    icon: (str(d.icon) ?? "pencil") as IconName,
    note: str(d.note),
    fields: cleanFields(d.fields, TYPES, MAX_FIELDS).map((f) => ({ ...f, drafted: f.raw.aiFilled === true, given: cleanValue(f, f.raw.value) })),
    cut: Array.isArray(d.fields) ? Math.max(0, d.fields.length - MAX_FIELDS) : 0,
    submitLabel: str(d.submitLabel),
    busyLabel: str(d.busyLabel),
    cancelLabel: str(d.cancelLabel),
    cancelledText: str(d.cancelledText),
    doneTitle: str(r.title),
    doneSubtitle: str(r.subtitle),
    doneFields: Array.isArray(r.fields) ? r.fields.filter((x) => typeof x === "string") : undefined,
    linkLabel: str(r.link?.label),
    linkHref: typeof r.link?.href === "string" ? safeUrl(r.link.href) : null,
  };
}
type Clean = ReturnType<typeof clean>;
type DraftField = Clean["fields"][number];

/** A choice that is no longer offered is none. */
const now = (v: View, f: Field): string => (f.type === "select" ? cleanValue(f, v.values[f.id]) : (v.values[f.id] as string));
const wrong = (v: View, f: Field): string | null => problem(f, now(v, f), v.ctx.label, v.bad.has(f.id));
/** A control, not a line: the user opened or changed it, something is wrong with it, or it still needs a value. */
const isOpen = (v: View, f: Field): boolean =>
  v.ctx.size === "full" || v.open.has(f.id) || touched(v, f.id) || v.shown.has(f.id) || f.id in v.fields || (f.required && !now(v, f).trim());

function onInput(v: View, f: Field, e: Event): void {
  take(v, f.id, e.currentTarget as Control);
  changed(v, f);
}
function changed(v: View, f: Field): void {
  v.open.add(f.id);
  delete v.fields[f.id];
  if (v.shown.has(f.id) && !wrong(v, f)) v.shown.delete(f.id);
  paint(v);
}

/** The submit button, and Enter in a one-line field. Never a form submission: a sandboxed frame blocks those. */
function onSubmit(v: View): void {
  if (v.phase !== "idle") return;
  const { root } = v.ctx;
  const { fields } = clean(v.ctx.data);
  for (const f of fields) { // a half-typed date doesn't always tell (no input event)
    const c = controlOf(root, f.id);
    if (c && isBad(c)) v.bad.add(f.id);
  }
  const bad = fields.filter((f) => wrong(v, f));
  v.shown = new Set(bad.map((f) => f.id));
  if (bad.length) {
    paint(v);
    controlOf(root, bad[0]!.id)?.focus();
    return;
  }
  const values: FormValues = Object.fromEntries(fields.map((f) => [f.id, typedValue(f, now(v, f))]));
  v.saved = values;
  v.ctx.track("submitted", { values: Object.fromEntries(Object.entries(values).map(([id, x]) => [id, trackedValue(x)])) });
  settle(v, "submit", () => paint(v), { approved: true, values } satisfies FormApprovalResult);
}

function onCancel(v: View): void {
  stopFiles(v);
  v.ctx.track("cancelled");
  settle(v, "cancel", () => paint(v));
}

function field(v: View, f: DraftField, i: number): HTMLElement {
  const { label, part, format } = v.ctx;
  const value = now(v, f);
  const error = v.shown.has(f.id) ? wrong(v, f) : null, compact = v.ctx.size === "compact";
  const edited = value !== f.given || v.bad.has(f.id);
  const said = f.type === "number" || f.type === "date" ? f.given : display(f, f.given, format, "");
  const key = onEnter(f, () => onSubmit(v));
  const all = {
    id: `${v.id}-f${i}-${f.id.replace(/[^\w-]/g, "_")}`, part, disabled: v.phase !== "idle",
    error: error ?? v.fields[f.id], told: !error, needed: compact ? (f.required && !value.trim() && label("needed")) || "" : null,
    mark: f.drafted ? { edited, text: label(edited ? "edited" : "suggested"), title: edited ? label("editedTitle", { value: said || label("emptyValue") }) : label("suggestedTitle") } : null,
  };
  return f.type === "file" ? fileField(v, f, all, () => changed(v, f)) : formField(f, {
    ...all, value, first: v.first[f.id]!, choose: label("choose"),
    on: { oninput: (e: Event) => onInput(v, f, e), onchange: f.type === "select" || f.type === "date" ? (e: Event) => onInput(v, f, e) : null, onkeydown: key ?? null,
      // The one the user is in stays open when the card gets narrow.
      onfocus: () => v.open.add(f.id), onblur: () => { if (v.ctx.size === "full" && !touched(v, f.id)) v.open.delete(f.id); } },
  });
}

/** A filled field in a chat: its name and value on one line, which opens the control. */
function line(v: View, f: DraftField): HTMLElement {
  const { label, part, format, root } = v.ctx;
  const value = display(f, now(v, f), format, "");
  return h("button", {
    ...control("input", "field", f.id), "data-sensitive": f.sensitive, key: `r-${f.id}`, class: ["aui-formrow", f.wide && "aui-field--wide", part("row")], type: "button", "data-row": f.id, disabled: v.phase !== "idle",
    onclick: () => { v.open.add(f.id); paint(v); controlOf(root, f.id)?.focus(); },
  },
  h("span", { class: "aui-sr" }, label("edit"), " "),
  h("span", { class: "aui-formrow__name" }, f.label),
  h("span", { class: "aui-formrow__value aui-num", "data-empty": !value || null, title: f.type === "textarea" ? value : null }, value || label("notSet")),
  f.drafted && h("span", { class: `aui-fieldmark ${part("mark")}`, title: label("suggestedTitle") }, Icon("sparkle", 12), h("span", { class: "aui-sr" }, label("suggested"))),
  Icon("pencil", 13));
}

/** Every field's control, or in a chat the lines of the ones that are filled in. */
function fields(v: View, d: Clean): HTMLElement {
  const { ctx } = v, compact = ctx.size === "compact";
  const draw = (f: DraftField, i: number) => (isOpen(v, f) ? field(v, f, i) : line(v, f));
  return h("div", { key: "fields", class: compact && "aui-formrows" }, ShowMore({
    label: ctx.label("fields"), total: d.fields.length, first: FIRST, notShown: d.cut, all: !compact || d.fields.slice(FIRST).every((f) => isOpen(v, f)), open: v.all, labels: moreWords(ctx),
    // One that waits for the user is never behind the button.
    rows: (n) => h("div", { class: [compact ? "aui-formlines" : "aui-formgrid", ctx.part("fields")] }, d.fields.map((f, i) => (i < n || isOpen(v, f) ? draw(f, i) : null))),
    onToggle: (open) => { v.all = open; paint(v); },
  }));
}

function card(v: View, d: Clean): HTMLElement {
  const { part, label } = v.ctx;
  const busy = v.phase === "busy";
  const full = v.ctx.size === "full";
  const drafted = full ? d.fields.filter((f) => f.drafted).length : 0;
  const sub = d.subtitle ?? (full ? undefined : d.note);
  const ids = { title: `${v.id}-title`, note: `${v.id}-note` };
  return h("section", {
    class: `aui-card aui-formcard ${part("card")}`, "data-phase": v.phase, "aria-labelledby": ids.title, "aria-describedby": d.note && full ? ids.note : null,
    "aria-busy": String(v.phase !== "idle"),
  },
  h("header", { class: `aui-card__head ${part("header")}` },
    full && h("span", { class: `aui-card__chip ${part("icon")}`, "aria-hidden": "true" }, Icon(d.icon, 18)),
    h("div", { class: "aui-card__heading" },
      h("h3", { class: `aui-card__title ${part("title")}`, id: ids.title }, d.title),
      sub && h("p", { class: `aui-card__sub ${part("subtitle")}` }, sub)),
    drafted > 0 && h("span", { class: `aui-badge ${part("badge")}`, title: drafted === 1 ? label("draftedTitleOne") : label("draftedTitle", { count: v.ctx.format.number(drafted) }) },
      Icon("sparkle", 12), label("drafted"))),
  full && d.note && h("p", { class: part("note"), id: ids.note }, Icon("sparkle", 16), h("span", {}, d.note)),
  fields(v, d),
  errorBox(v), otherErrors(v.fields, d.fields),
  h("div", { class: `aui-formbar ${part("actions")}` },
    full && h("span", { class: part("hint") }, label("approveHint")),
    cancelButton(v, d.cancelLabel ?? label("cancel"), () => onCancel(v)),
    h("button", {
      ...control("commit", "submit"), class: `aui-btn aui-btn--primary ${part("submit")}`, type: "button", disabled: v.phase !== "idle", "aria-busy": busy ? "true" : null, onclick: () => onSubmit(v),
    }, busy ? [Spinner(), d.busyLabel ?? label("busy")] : [Icon("check", 16), d.submitLabel ?? label("save")])));
}

/** After: the receipt, or one line. */
function settled(v: View, d: Clean, phase: "done" | "cancelled"): Child {
  const { part, label, format } = v.ctx;
  if (phase === "cancelled") return cancelledLine((v.answered && v.message) || (d.cancelledText ?? label(v.result && !v.answered ? "cancelledAfter" : "cancelled")));
  const raw = v.answered ? v.ctx.props.answer?.values : v.saved;
  const values = raw && typeof raw === "object" ? raw : undefined;
  // A sensitive value never stays in the chat, not even when the app lists its field.
  const open = d.fields.filter((f) => !f.sensitive), shown = d.doneFields ? d.doneFields.flatMap((id) => open.filter((f) => f.id === id)) : open.slice(0, 3);
  const said = values && shown.map((f) => display(f, values[f.id], format, "")).filter(Boolean).join(" · ");
  const text = v.message ?? ((d.doneFields && said) || d.doneSubtitle || said || (v.answered ? undefined : label("receiptSubtitle"))); // a saved one may be long ago
  return doneLine(
    h("p", { class: `aui-receipt__title ${part("title")}` }, d.doneTitle ?? label("receiptTitle")),
    text && h("p", { class: `aui-receipt__text aui-num ${part("receipt")}` }, text),
    receiptLink(v, v.url ?? d.linkHref, d.linkLabel ?? label("open")));
}

const SK_LABEL = [34, 26, 22, 30, 24, 38, 28];
/** The form in bones: the fields where they will be, the buttons. */
function skeleton(v: View, d: Clean): HTMLElement {
  const compact = v.ctx.size === "compact";
  const fields: { wide: boolean; type: string; open: boolean }[] = d.fields.length ? d.fields.slice(0, compact ? FIRST : undefined).map((f) => ({ ...f, open: isOpen(v, f) })) : SK_LABEL.map((_, i) => ({ wide: !i || i > 4, type: "text", open: !compact }));
  return h("div", {},
    h("div", { class: compact && "aui-formrows" }, h("div", { class: compact ? "aui-formlines" : "aui-formgrid" }, fields.map((f, i) => (f.open
      ? h("div", { class: ["aui-field aui-formfield aui-form__sk-field", f.wide && "aui-field--wide"] },
        bone(`${SK_LABEL[i % SK_LABEL.length]}%`, "9px", { i }), bone("", "", { cls: `aui-bone--box aui-form__sk-${f.type === "textarea" ? "area" : "input"}`, i })) // sized in styles.css
      : h("div", { class: ["aui-formrow", f.wide && "aui-field--wide"] }, h("span", { class: "aui-formrow__name" }, bone(`${SK_LABEL[i % SK_LABEL.length]! + 30}%`, "9px", { i })), bone("46%", "9px", { i })))))),
    h("div", { class: "aui-formbar aui-form__actions" }, [4, 5].map((i) => bone("", "", { cls: "aui-bone--box", i }))));
}

/** The form for an agent outside the page. */
function tool(v: View): Tool {
  const d = clean(v.ctx.data);
  return {
    component: "FormApproval", title: d.title, does: `Fill in ${quoted(d.title, "this form")} for the user`, about: [d.subtitle, d.note],
    button: d.submitLabel ?? v.ctx.label("save"), fields: toolFields(d.fields, (f) => now(v, f)),
    take(name, value) {
      const f = d.fields.find((x) => x.id === name);
      if (!f) return;
      put(v.ctx.root, v, f, value);
      changed(v, f);
    },
    send: { wrong: () => toolProblems(d.fields, (f) => wrong(v, f)), press: () => onSubmit(v) },
  };
}

function paint(v: View): void {
  const { ctx } = v;
  const d = clean(ctx.data);
  for (const f of d.fields) adopt(v, f.id, f.given);
  offerTool(v, () => tool(v));
  const phase = savedPhase(ctx.props.answer) ?? v.phase; // a saved answer wins, also over one on its way
  if (drawOutcome(v, () => paint(v))) return;
  if (phase === "done" || phase === "cancelled") {
    stopFiles(v); // answered somewhere else: nothing more is sent from here
    return drawSettled(v, phase, () => settled(v, d, phase), "aui-formcard");
  }
  if (!v.error) v.focused = false;
  if (ctx.view !== "ready") {
    renderState(ctx, {
      icon: ctx.size === "full" ? d.icon : undefined, title: d.title || undefined, subtitle: d.subtitle, skeleton: () => skeleton(v, d),
      // Empty or error: nothing to approve, so Cancel lets the user (and a waiting agent) move on.
      footer: typeof ctx.view === "object" && [errorBox(v), h("div", { class: `aui-formbar ${ctx.part("actions")}` }, cancelButton(v, d.cancelLabel ?? ctx.label("cancel"), () => onCancel(v)))],
    });
    return;
  }
  patch(ctx.root, card(v, d));
  syncFields(ctx.root, (id) => v.values[id]);
}

export const FormApproval = /* @__PURE__ */ defineComponent<FormApprovalData, FormApprovalResult, FormApprovalProps>({
  name: "FormApproval",
  tag: "aui-form-approval",
  block: "form",
  kind: "input",
  meta: {
    title: "Form with approval",
    whenToUse: "The agent is about to create or change a record and has drafted most values. The user checks, edits and approves; only then is anything written.",
    whenNotToUse: "A single yes or no (Confirm). Choosing one of a few options (Picker). More than ~8 fields or dependent sections (Wizard, or FormCanvas on desktop).",
    mobile: "variant",
  },
  parts: formApprovalParts,
  labels: formApprovalLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ approved: true; values: Record<string, string | number | { id: string; url?: string; name: string; size?: number }[]> }", doc: "The user approved the form, with every value by field id (a file field: references, your server has the files). Write the record in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the form and every answer, with its message). It can give an Outcome: partly done, not confirmed, or failed with a message per field. Fires once, and once more per try." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user cancelled (also from the empty and error states). A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with the form." },
    submitted: { doc: "The user approved the form. values: what it holds, without the fields marked sensitive; of files only how many. msSinceShown is the time they took.", perAttempt: true, ends: true },
    failed: { doc: "The save didn't go through (onSubmit threw or was rejected); the form stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user cancelled (also from the empty and error states). msSinceShown is the time they took to decide.", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user approved the form: pass on { approved: true, values }, the answer the agent waits for." },
    { from: "onCancel", means: "cancelled", result: "The user cancelled: tell the waiting agent, so it stops waiting." },
  ],
  props: ["answer", "webmcp"],
  webmcp: true,
  answered: (props) => !!savedPhase(props.answer),
  describe({ data, props, root, view }) {
    const d = clean(data), v = views.get(root);
    if (view !== "ready" || !v) return {};
    const what = d.title ? `"${d.title}"` : "the form";
    const phase = savedPhase(props.answer) ?? v.phase;
    if (phase === "cancelled") return { text: `The user cancelled ${what}.` };
    const edited = editsOf(v, d.fields, (f) => typedValue(f, now(v, f)));
    if (phase === "done") return v.partial ? { edited } : { text: v.byAgent ? `${who(v)} sent ${what}.` : `The user approved ${what}.`, selected: toldValues(v.answered ? props.answer?.values : v.saved), edited };
    if (phase !== "idle" || v.error) return { edited };
    return { text: [`The user is checking ${what}.`, ...editWords(d.fields, edited, d.fields.filter((f) => wrong(v, f)))].join(" "), edited };
  },
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) {
      v = { ...asking(ctx, uid("aui-form")), ...answers(), open: new Set(), all: false, files: new Map() };
      v.answered = !!savedPhase(ctx.props.answer);
      views.set(ctx.root, v);
    }
    listen(v, ctx, "FormApproval");
    paint(v);
    const { files } = v;
    return (removed) => { if (removed) { stopFiles({ files }, true); dropTool(ctx.root); } };
  },
}, schema);
