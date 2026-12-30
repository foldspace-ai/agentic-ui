// Wizard: an input card for a short setup. A few small steps, each checked before the next one, a review of every answer
// with Edit, then one submit. Every step sits in the same place, so the card is as tall as its tallest step and doesn't jump.
import { keepHeight } from "../../core/keep-height.ts";
import { control, controlName } from "../../core/control.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { asking, cancelButton, drawOutcome, drawSettled, errorBox, listen, receiptLink, savedPhase, settle, type Asking } from "../../core/settle.ts";
import { dropTool, offerTool, quoted, type Tool } from "../../core/webmcp.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { who } from "../../core/screen.ts";
import { uid } from "../../core/ids.ts";
import { renderState } from "../../core/state.ts";
import type { RenderContext } from "../../core/types.ts";
import {
  adopt, answers, cleanFields, cleanValue, controlOf, display, editsOf, editWords, errorLine, formField, isBad, onEnter, otherErrors, problem, put, str, syncFields, take,
  toldValues, toolFields, toolProblems, touched, trackedValue, typedValue,
  type Answers, type Control, type Field, type FieldValue,
} from "../../primitives/form-fields.ts";
import { fileField, stopFiles, uploading, type HeldFiles } from "../../primitives/file-field.ts";
import { cancelledLine, doneLine } from "../../primitives/form-done.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { Toggle } from "../../primitives/Toggle.ts";
import { schema } from "./schema.gen.ts";
import { wizardLabels, wizardParts } from "./labels.ts";
import type { WizardData, WizardProps, WizardResult, WizardValues } from "./types.ts";

export type {
  WizardData, WizardField, WizardLabel, WizardOption, WizardPart, WizardProps, WizardReceipt, WizardResult, WizardStep, WizardValues,
} from "./types.ts";

type Ctx = RenderContext<WizardData, WizardResult, WizardProps>;

/** The card's own state: kept across redraws and update(), never sent anywhere. One per mounted root. */
interface View extends Asking<Ctx, WizardResult>, Answers {
  /** The open step: its id (the app can add or remove steps meanwhile) and its place. null: the review. */
  step: string | null | undefined;
  at: number;
  /** The user came from the review to change something: Next goes back there. */
  fromReview: boolean;
  /** The optional steps the user skipped: nothing in them is checked or sent. A change in one takes it up again. */
  skipped: Set<string>;
  /** The way the last step came in; undefined before the first move, which has nothing to slide from. */
  back?: boolean;
  /** Read out: how many fields need attention. */
  said: string;
  saved?: WizardValues;
  files: HeldFiles;
}
const views = new WeakMap<HTMLElement, View>();

const TYPES = ["text", "email", "url", "number", "select", "textarea", "choice", "checks", "toggle", "file"];
const MAX_STEPS = 8, MAX_FIELDS = 12;
const over = (list: unknown, max: number): number => (Array.isArray(list) ? Math.max(0, list.length - max) : 0);

function given(f: Field): FieldValue {
  const v = f.raw.value;
  if (f.type === "toggle") return v === true;
  if (f.type === "checks") return Array.isArray(v) ? f.options.map((o) => o.value).filter((x) => v.includes(x)) : [];
  return cleanValue(f.type === "choice" ? { ...f, type: "select" } : f, v);
}

/** The data with everything wrong dropped (bad data never throws; text stays text). */
function clean(raw: unknown) {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<WizardData>;
  const r = d.receipt && typeof d.receipt === "object" ? d.receipt : {};
  const ids = new Set<string>(), fieldIds = new Set<string>();
  const steps = (Array.isArray(d.steps) ? d.steps : []).slice(0, MAX_STEPS).filter((s) => str(s?.id) && str(s.title) && !ids.has(s.id) && ids.add(s.id)).map((s) => ({
    id: s.id, title: s.title, description: str(s.description), optional: s.optional === true, cut: over(s.fields, MAX_FIELDS),
    fields: cleanFields(s.fields, TYPES, MAX_FIELDS, fieldIds).map((f) => ({ ...f, given: given(f), mono: f.raw.mono === true, step: s.id })),
  }));
  return {
    title: str(d.title) ?? "",
    subtitle: str(d.subtitle),
    icon: (str(d.icon) ?? "sparkle") as IconName,
    steps,
    cut: over(d.steps, MAX_STEPS),
    fields: steps.flatMap((s) => s.fields),
    reviewTitle: str(d.reviewTitle),
    reviewText: str(d.reviewDescription),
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
type StepField = Clean["fields"][number];

/** The app's new values (except where the user changed them), and the place of the open step. */
function follow(v: View, d: Clean): void {
  for (const f of d.fields) adopt(v, f.id, f.given);
  const last = d.steps.length;
  if (v.step === undefined) v.at = 0;
  else if (v.step === null) v.at = last;
  else {
    const i = d.steps.findIndex((s) => s.id === v.step);
    v.at = i >= 0 ? i : Math.min(v.at, Math.max(last - 1, 0)); // taken away: the nearest one
  }
  if (last) v.step = v.at < last ? d.steps[v.at]!.id : null;
}

/** A choice that is no longer offered is none. */
function now(v: View, f: Field): FieldValue {
  const x = v.values[f.id]!;
  if (Array.isArray(x)) return f.options.map((o) => o.value).filter((o) => x.includes(o));
  return f.type === "select" || f.type === "choice" ? (f.options.some((o) => o.value === x) ? x : "") : x;
}

const isWeb = (s: string) => { try { return /^https?:$/.test(new URL(s).protocol); } catch { return false; } };
function matches(pattern: unknown, value: string): boolean {
  if (typeof pattern !== "string" || !pattern) return true;
  try { return new RegExp(`^(?:${pattern})$`).test(value); } catch { return true; }
}

function wrong(v: View, f: StepField): string | null {
  const { label } = v.ctx;
  if (v.skipped.has(f.step)) return null;
  const value = now(v, f);
  if (typeof value === "boolean") return null;
  if (typeof value !== "string") return f.required && !value.length ? label("chooseOne") : null;
  if (f.type === "url" && value.trim()) { if (!isWeb(value.trim())) return label("url"); } else {
    const p = problem(f, value, label, v.bad.has(f.id));
    if (p) return p;
  }
  return f.type !== "file" && value.trim() && !matches(f.raw.pattern, value.trim()) ? str(f.raw.patternMessage) ?? label("pattern") : null;
}

const typed = (v: View, f: Field) => { const x = now(v, f); return typeof x === "string" ? typedValue(f, x) : x; };
const valuesOf = (v: View, fields: Field[]): WizardValues => Object.fromEntries(fields.map((f) => [f.id, typed(v, f)]));
const tracked = (values: WizardValues) => Object.fromEntries(Object.entries(values).map(([id, x]) => [id, trackedValue(x)]));

function changed(v: View, f: StepField): void {
  v.skipped.delete(f.step);
  delete v.fields[f.id];
  if (v.shown.has(f.id) && !wrong(v, f)) v.shown.delete(f.id);
  v.said = "";
  paint(v);
}

/** Checks a step. With a problem: opens the step, shows every one and goes to the first. on: the user only goes on, which needn't wait for an upload. */
function check(v: View, d: Clean, at: number, on?: boolean): boolean {
  const { root, label, format } = v.ctx;
  for (const f of d.steps[at]!.fields) { const c = controlOf(root, f.id); if (c && isBad(c)) v.bad.add(f.id); }
  const bad = d.steps[at]!.fields.filter((f) => wrong(v, f) && !(on && uploading(v, f.id)));
  if (!bad.length) return true;
  for (const f of bad) v.shown.add(f.id);
  v.back = at < v.at;
  v.at = at;
  v.step = d.steps[at]!.id;
  v.said = bad.length === 1 ? label("attentionOne") : label("attention", { count: format.number(bad.length) });
  paint(v);
  controlOf(root, bad[0]!.id)?.focus();
  return false;
}

/** Opens a step, or the review (the place after the last step); the focus goes to its heading, which reads it out. */
function go(v: View, d: Clean, at: number): void {
  v.back = at < v.at;
  v.at = at;
  v.step = at < d.steps.length ? d.steps[at]!.id : null;
  if (v.step === null) v.fromReview = false;
  v.error = null;
  v.said = "";
  paint(v);
  v.ctx.root.querySelector<HTMLElement>('[data-active="true"] [tabindex]')?.focus();
}

/** The first step from `from` on with a field the app refused. */
const refused = (v: View, d: Clean, from = 0): number => d.steps.findIndex((s, i) => i >= from && s.fields.some((f) => f.id in v.fields));
/** The save came back with a message for a field: its step opens, and the focus goes to the message (settle.ts). */
function answered(v: View): void {
  const d = clean(v.ctx.data), at = v.phase === "idle" && v.error ? refused(v, d) : -1;
  if (at >= 0) Object.assign(v, { back: true, at, step: d.steps[at]!.id, fromReview: true });
  paint(v);
}

/** From a finished or skipped step: to the next one, or back to the review. */
function onward(v: View, d: Clean): void {
  const next = v.fromReview ? refused(v, d, v.at + 1) : v.at + 1;
  go(v, d, next < 0 ? d.steps.length : next);
}

/** Leaves an optional step out. What the user typed in it stays, for when they come back. */
function onSkip(v: View, e: MouseEvent): void {
  if (v.phase !== "idle" || e.detail > 1) return;
  const d = clean(v.ctx.data), step = d.steps[v.at]!;
  v.skipped.add(step.id);
  for (const f of step.fields) { v.shown.delete(f.id); delete v.fields[f.id]; }
  v.ctx.track("step_skipped", { step: step.id, stepIndex: v.at });
  onward(v, d);
}

/** The main button, and Enter in a one-line field. Never a form submission: a sandboxed frame blocks those. */
function onNext(v: View, e?: MouseEvent): void {
  if (v.phase !== "idle" || (e && e.detail > 1)) return; // a double-click's second click would skip a step, or submit
  const d = clean(v.ctx.data);
  if (v.at < d.steps.length) {
    const step = d.steps[v.at]!, at = v.at;
    v.skipped.delete(step.id);
    if (!check(v, d, at, true)) return;
    v.ctx.track("step_done", { step: step.id, stepIndex: at, values: tracked(valuesOf(v, step.fields)) });
    return onward(v, d);
  }
  // The review: every step again, the app may have changed one since.
  for (let i = 0; i < d.steps.length; i++) if (!check(v, d, i)) { v.fromReview = true; return paint(v); }
  const values = valuesOf(v, d.fields.filter((f) => !v.skipped.has(f.step)));
  v.saved = values;
  v.ctx.track("submitted", { values: tracked(values) });
  settle(v, "submit", () => answered(v), { approved: true, values } satisfies WizardResult);
}

function onCancel(v: View): void {
  if (v.phase !== "idle") return;
  stopFiles(v);
  v.ctx.track("cancelled");
  settle(v, "cancel", () => paint(v));
}

/** Several choices (checkboxes) or one (radio buttons): cards, or one row for short options without a description. */
function options(v: View, f: StepField, id: string, error: string | null): HTMLElement {
  const { part } = v.ctx;
  const value = now(v, f);
  const multi = Array.isArray(value);
  const cards = multi || f.options.some((o) => o.description);
  const ids = { hint: `${id}-hint`, error: `${id}-error` };
  const describedBy = [f.hint && ids.hint, error && ids.error].filter(Boolean).join(" ") || null;
  return h("fieldset", {
    key: f.id, "data-field": f.id, class: ["aui-field", "aui-formfield", error && "aui-field--invalid", part("field")], role: multi ? null : "radiogroup",
    "aria-describedby": describedBy, disabled: v.phase !== "idle",
  },
  h("legend", { class: `aui-field__label ${part("label")}` }, f.label, f.required && h("span", { class: "aui-field__req", "aria-hidden": "true" }, " *")),
  h("div", { class: cards ? part("cards") : part("segments"), "data-columns": multi && f.options.length > 3 ? 2 : null }, f.options.map((o, i) => {
    const on = multi ? value.includes(o.value) : value === o.value;
    return h("label", { key: o.value, class: part("option"), "data-on": on || null, for: `${id}-o${i}` },
      h("input", {
        ...control("input", "field", f.id, o.value), id: `${id}-o${i}`, class: "aui-sr", type: multi ? "checkbox" : "radio", name: `${id}-o0`, value: o.value, checked: on, "data-sensitive": f.sensitive,
        disabled: v.phase !== "idle", "aria-invalid": error ? "true" : null, "aria-describedby": o.description ? `${id}-d${i}` : null,
        onchange: (e: Event) => {
          const checked = (e.currentTarget as HTMLInputElement).checked;
          const rest = multi ? value.filter((x) => x !== o.value) : [];
          v.values[f.id] = !multi ? o.value : f.options.map((x) => x.value).filter((x) => rest.includes(x) || (checked && x === o.value));
          changed(v, f);
        },
      }),
      cards && h("span", { class: "aui-wizard__mark", "data-round": !multi || null, "aria-hidden": "true" }, multi && Icon("check", 12)),
      !cards ? o.label : h("span", { class: "aui-wizard__otext" },
        h("span", { class: "aui-wizard__olabel" }, o.label),
        o.description && h("span", { class: ["aui-wizard__odesc", f.mono && "aui-wizard__odesc--mono"], id: `${id}-d${i}` }, o.description)));
  })),
  f.hint && h("p", { class: `aui-field__hint ${part("fieldHint")}`, id: ids.hint }, f.hint),
  errorLine({ error, told: f.id in v.fields, part }, ids.error));
}

function field(v: View, f: StepField, id: string): HTMLElement {
  const { part, label } = v.ctx;
  const own = v.shown.has(f.id) ? wrong(v, f) : null, error = own ?? v.fields[f.id] ?? null;
  if (f.type === "choice" || f.type === "checks") return options(v, f, id, error);
  const value = now(v, f);
  if (typeof value === "boolean") {
    return h("div", { key: f.id, "data-field": f.id, class: ["aui-field", "aui-formfield", part("field")] }, Toggle({
      control: controlName("field", f.id), label: f.label, hint: f.hint, checked: value, disabled: v.phase !== "idle", className: part("toggle"), onChange: (on) => { v.values[f.id] = on; changed(v, f); },
    }), errorLine({ error, told: true, part }, `${id}-error`));
  }
  if (f.type === "file") return fileField(v, f, { id, part, disabled: v.phase !== "idle", error, told: !own }, () => changed(v, f));
  const onInput = (e: Event) => { take(v, f.id, e.currentTarget as Control); changed(v, f); };
  return formField(f, {
    id, value: value as string, first: v.first[f.id]!, part, label, pick: (x) => { v.values[f.id] = x; changed(v, f); }, disabled: v.phase !== "idle", error, told: !own, mono: f.mono,
    on: { oninput: onInput, onchange: f.type === "select" ? onInput : null, onkeydown: onEnter(f, () => onNext(v)) ?? null },
  });
}

/** A value in words (the review and the receipt). Empty: "". */
function words(ctx: Ctx, f: Field, value: unknown): string {
  if (f.type === "toggle") return ctx.label(value === true ? "on" : "off");
  if (f.type === "checks") return (Array.isArray(value) ? f.options.filter((o) => value.includes(o.value)).map((o) => o.label).join(", ") : "") || ctx.label("none");
  return f.type === "number" ? String(value ?? "") : display(f.type === "choice" ? { ...f, type: "select" } : f, value, ctx.format, "");
}
const list = (v: View, fields: Field[]): HTMLElement =>
  h("dl", { class: v.ctx.part("values") }, fields.map((f) => {
    const onWay = uploading(v, f.id), text = onWay ? v.ctx.label("fileOnWay") : words(v.ctx, f, now(v, f));
    return [
      h("dt", { key: `t-${f.id}` }, f.label),
      h("dd", { key: `d-${f.id}`, class: "aui-num", "data-empty": !text || null }, text || v.ctx.label("notSet"), errorLine({ error: v.fields[f.id] ?? (f.type === "file" && v.bad.has(f.id) && !onWay ? v.ctx.label("fileWait") : null), part: v.ctx.part }, `${v.id}-r-${f.id}`)),
    ];
  }));
const more = (v: View, count: number): Child => count > 0 && h("p", { class: "aui-more__rest" }, v.ctx.label("notShown", { count: v.ctx.format.number(count) }));

function panel(v: View, i: number, key: string, title: string, text: string | undefined, body: Child, mark?: Child): HTMLElement {
  const { part } = v.ctx;
  const active = i === v.at;
  // The hidden ones keep their place (and what was typed) but nobody can reach them: visibility: hidden in styles.css.
  return h("div", { key, class: part("step"), role: "group", "aria-labelledby": `${v.id}-s${i}`, "data-active": String(active), "aria-hidden": active ? null : "true" },
    h("h4", { class: part("stepTitle"), id: `${v.id}-s${i}`, tabindex: "-1" }, title), mark,
    text && h("p", { class: part("stepDescription") }, text),
    body);
}

function card(v: View, d: Clean): HTMLElement {
  const { part, label, format } = v.ctx;
  const busy = v.phase === "busy", idle = v.phase === "idle", cancelling = v.phase === "cancelling";
  const last = d.steps.length;
  const cancel = cancelling ? label("cancelling") : d.cancelLabel ?? label("cancel");
  const review = v.at === last;
  return h("section", { class: `aui-card aui-formcard ${part("card")}`, "data-phase": v.phase, "aria-labelledby": `${v.id}-title`, "aria-busy": String(!idle) },
    h("header", { class: `aui-card__head ${part("header")}` },
      v.ctx.size === "full" && h("span", { class: `aui-card__chip ${part("icon")}`, "aria-hidden": "true" }, Icon(d.icon, 18)),
      h("div", { class: "aui-card__heading" },
        h("h3", { class: `aui-card__title ${part("title")}`, id: `${v.id}-title` }, d.title),
        d.subtitle && h("p", { class: `aui-card__sub ${part("subtitle")}` }, d.subtitle)),
      h("span", { class: `aui-num ${part("count")}` }, label("step", { step: format.number(v.at + 1), steps: format.number(last + 1) })),
      h("button", { ...control("input", "cancel"), class: `aui-iconbtn ${part("close")}`, type: "button", "aria-label": cancel, title: cancel, disabled: !idle, "aria-busy": cancelling ? "true" : null, onclick: () => onCancel(v) },
        cancelling ? Spinner() : Icon("x", 16))),
    h("div", { class: part("progress"), "aria-hidden": "true" },
      h("span", { class: part("bar") }, Array.from({ length: last + 1 }, (_, i) => h("span", { class: part("seg"), "data-state": i < v.at ? "done" : i === v.at ? "current" : "todo" })))),
    h("div", { class: part("stage"), "data-height": v.ctx.props.stepHeight === "own" ? "own" : null, "data-dir": v.back === undefined ? null : v.back ? "back" : "on" },
      d.steps.map((s, i) => panel(v, i, `s-${s.id}`, s.title, s.description,
        h("div", { class: part("fields") }, s.fields.map((f, j) => field(v, f, `${v.id}-${i}-${j}-${f.id.replace(/[^\w-]/g, "_")}`)), more(v, s.cut)), s.optional && h("span", { class: part("optional") }, label("optional")))),
      panel(v, last, "review", d.reviewTitle ?? label("review"), d.reviewText ?? label("reviewText"),
        h("div", { class: part("review") }, d.steps.map((s, i) => h("section", { key: s.id, class: part("group"), "aria-labelledby": `${v.id}-g${i}` },
          h("div", { class: "aui-wizard__ghead" },
            h("h5", { class: part("groupTitle"), id: `${v.id}-g${i}` }, s.title),
            h("button", {
              ...control("input", "edit", s.id), class: `aui-btn aui-btn--link ${part("edit")}`, type: "button", disabled: !idle, "aria-label": label("editStep", { step: s.title }),
              onclick: () => { v.fromReview = true; go(v, clean(v.ctx.data), i); },
            }, Icon("pencil", 12), label("edit"))),
          v.skipped.has(s.id) ? h("p", { class: part("skipped") }, label("skipped")) : list(v, s.fields))), more(v, d.cut)))),
    errorBox(v), otherErrors(v.fields, d.fields),
    h("span", { class: `aui-sr ${part("live")}`, "aria-live": "polite" }, v.said),
    h("div", { class: `aui-formbar ${part("actions")}` },
      v.at > 0 && h("button", { ...control("input", "back"), key: "back", class: `aui-btn aui-btn--ghost ${part("back")}`, type: "button", disabled: !idle, onclick: () => go(v, clean(v.ctx.data), v.at - 1) }, Icon("arrowLeft", 16), label("back")),
      d.steps[v.at]?.optional && h("button", { ...control("input", "skip"), key: "skip", class: `aui-btn aui-btn--ghost ${part("skip")}`, type: "button", disabled: !idle, onclick: (e: MouseEvent) => onSkip(v, e) }, label("skip")),
      h("button", {
        ...(review ? control("commit", "submit") : control("input", "next")), key: review ? "submit" : "next", class: `aui-btn aui-btn--primary ${part(review ? "submit" : "next")}`, type: "button", disabled: !idle || !last, "aria-busy": busy ? "true" : null, onclick: (e: MouseEvent) => onNext(v, e),
      }, busy ? [Spinner(), d.busyLabel ?? label("busy")] : review ? [Icon("check", 16), d.submitLabel ?? label("submit")] : [label(v.fromReview ? "toReview" : "next"), Icon("arrowRight", 16)])));
}

/** After: the receipt, or one line. */
function settled(v: View, d: Clean, phase: "done" | "cancelled"): Child {
  const { part, label } = v.ctx;
  if (phase === "cancelled") return cancelledLine((v.answered && v.message) || (d.cancelledText ?? label(v.result && !v.answered ? "cancelledAfter" : "cancelled")));
  const raw = v.answered ? v.ctx.props.answer?.values : v.saved;
  const values = raw && typeof raw === "object" ? raw : undefined;
  // A sensitive value never stays in the chat, not even when the app lists its field.
  const open = d.fields.filter((f) => !f.sensitive), shown = d.doneFields ? d.doneFields.flatMap((id) => open.filter((f) => f.id === id)) : open.slice(0, 3);
  const said = values && shown.filter((f) => f.id in values).map((f) => words(v.ctx, f, values[f.id])).filter(Boolean).join(" · ");
  const text = v.message ?? ((d.doneFields && said) || d.doneSubtitle || said || (v.answered ? undefined : label("receiptSubtitle"))); // a saved one may be long ago
  return doneLine(
    h("p", { class: `aui-receipt__title ${part("title")}` }, d.doneTitle ?? label("receiptTitle")),
    text && h("p", { class: `aui-receipt__text aui-num ${part("receipt")}` }, text),
    receiptLink(v, v.url ?? d.linkHref, d.linkLabel ?? label("open")));
}

/** The wizard in bones: the step bar, the first step's heading and fields, the button. */
function skeleton(d: Clean): HTMLElement {
  const labels = [18, 30, 24, 34];
  const fields = Math.min(d.steps[0]?.fields.length || 2, 4);
  return h("div", {},
    h("div", { class: "aui-wizard__progress" }, h("span", { class: "aui-wizard__bar" }, Array.from({ length: (d.steps.length || 3) + 1 }, (_, i) => bone("100%", "3px", { i })))),
    h("div", { class: "aui-wizard__sk-step" }, bone("26%", "12px", { i: 1 }), bone("48%", "9px", { i: 1 })),
    h("div", { class: "aui-wizard__fields" }, Array.from({ length: fields }, (_, i) =>
      h("div", { class: "aui-field aui-wizard__sk-field" }, bone(`${labels[i % labels.length]}%`, "9px", { i: i + 2 }), bone("", "", { cls: "aui-bone--box aui-wizard__sk-input", i: i + 2 })))), // sized in styles.css
    h("div", { class: "aui-formbar aui-wizard__actions" }, bone("", "", { cls: "aui-bone--box aui-wizard__sk-next", i: 5 })));
}

/** Every step in one form, for an agent outside the page. */
function tool(v: View): Tool {
  const d = clean(v.ctx.data);
  return {
    component: "Wizard", title: d.title, does: `Fill in ${quoted(d.title, "this setup")} for the user, every step at once`, about: [d.subtitle],
    button: d.submitLabel ?? v.ctx.label("submit"), fields: toolFields(d.fields, (f) => now(v, f)),
    take(name, value) {
      const f = d.fields.find((x) => x.id === name);
      if (!f) return;
      put(v.ctx.root, v, f, value);
      changed(v, f);
    },
    send: { wrong: () => toolProblems(d.fields, (f) => wrong(v, f as StepField)), press: () => onNext(v) },
    // To the review, or to the first step that still needs the user. The focus stays where it is.
    filled() {
      // An optional step the agent left alone, and that isn't right as it is, is skipped.
      for (const s of d.steps) if (s.optional && !s.fields.some((f) => touched(v, f.id)) && s.fields.some((f) => wrong(v, f))) v.skipped.add(s.id);
      const left = d.steps.findIndex((s) => s.fields.some((f) => wrong(v, f))), at = left < 0 ? d.steps.length : left;
      Object.assign(v, { back: at < v.at, at, step: d.steps[at]?.id ?? null, fromReview: left >= 0 });
      paint(v);
    },
  };
}

function paint(v: View): void {
  const { ctx } = v;
  const d = clean(ctx.data);
  follow(v, d);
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
      icon: ctx.size === "full" ? d.icon : undefined, title: d.title || undefined, subtitle: d.subtitle, skeleton: () => skeleton(d),
      // Empty or error: nothing to set up, so Cancel lets the user (and a waiting agent) move on.
      footer: typeof ctx.view === "object" && [errorBox(v), h("div", { class: `aui-formbar ${ctx.part("actions")}` }, cancelButton(v, d.cancelLabel ?? ctx.label("cancel"), () => onCancel(v)))],
    });
    return;
  }
  patch(ctx.root, card(v, d));
  // The review can be longer than a step: the card grows once and stays, also on the way back.
  keepHeight(ctx.root, ctx.size !== "full");
  syncFields(ctx.root, (id) => v.values[id]);
}

export const Wizard = /* @__PURE__ */ defineComponent<WizardData, WizardResult, WizardProps>({
  name: "Wizard",
  tag: "aui-wizard",
  kind: "input",
  meta: {
    title: "Wizard",
    whenToUse: "A setup needs 5–12 answers in 2–8 small groups, and later answers make more sense once earlier ones are in: connect an integration, create a webhook. The user reviews everything before anything is created.",
    whenNotToUse: "Up to ~8 fields the agent can mostly draft (FormApproval). One choice (Picker). Steps the user does in your app, not answers in the card (OnboardingCanvas). A long form with many sections (FormCanvas on desktop).",
    mobile: "variant",
  },
  parts: wizardParts,
  labels: wizardLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    submit: { detail: "{ approved: true; values: Record<string, string | number | boolean | string[] | { id: string; url?: string; name: string; size?: number }[]> }", doc: "The user checked the review and confirmed, with every value by field id (a file field: references, your server has the files). Save in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the review and every answer, with its message). It can give an Outcome: partly done, not confirmed, or failed with a message per field, which opens that field's step. Fires once, and once more per try." },
    check: CHECK_EVENT,
    cancel: { detail: "undefined", doc: "The user closed the setup (also from the empty and error states). A returned Promise keeps the card busy the same way. Fires once." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with its first step." },
    step_done: { doc: "The user finished a step (Next, with everything in it right). step: its id; values: what it holds, without the fields marked sensitive; of files only how many.", perStep: true },
    step_skipped: { doc: "The user skipped an optional step. step: its id.", perStep: true },
    submitted: { doc: "The user confirmed the review. values: every answer, without the fields marked sensitive; of files only how many. msSinceShown is the time they took.", perAttempt: true, ends: true },
    failed: { doc: "The save didn't go through (onSubmit threw or was rejected); the review stays open. The reason is never sent.", perAttempt: true },
    unconfirmed: UNCONFIRMED_TRACK,
    partial: PARTIAL_TRACK,
    cancelled: { doc: "The user closed the setup (also from the empty and error states).", ends: true },
  },
  reports: [
    { from: "onSubmit", means: "submitted", result: "The user confirmed the setup: pass on { approved: true, values }, the answer the agent waits for." },
    { from: "onCancel", means: "cancelled", result: "The user cancelled: tell the waiting agent, so it stops waiting." },
  ],
  props: ["answer", "webmcp", "stepHeight"],
  webmcp: true,
  answered: (props) => !!savedPhase(props.answer),
  describe({ data, props, root, view }) {
    const d = clean(data), v = views.get(root);
    if (view !== "ready" || !v) return {};
    const what = d.title ? `"${d.title}"` : "the setup";
    const phase = savedPhase(props.answer) ?? v.phase;
    if (phase === "cancelled") return { text: `The user cancelled ${what}.` };
    const edited = editsOf(v, d.fields, (f) => typed(v, f));
    if (phase === "done") return v.partial ? { edited } : { text: v.byAgent ? `${who(v)} sent ${what}.` : `The user approved ${what}.`, selected: toldValues(v.answered ? props.answer?.values : v.saved), edited };
    const step = d.steps[v.at], shown = { step: step?.id ?? "review" };
    if (phase !== "idle" || v.error) return { shown, edited };
    const where = step ? `on step ${v.at + 1} of ${d.steps.length + 1}, "${step.title}", of ${what}` : `checking every answer of ${what} before it is sent`;
    return { text: [`The user is ${where}.`, ...editWords(d.fields, edited, (step ?? d).fields.filter((f) => wrong(v, f)))].join(" "), shown, edited };
  },
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) {
      v = { ...asking(ctx, uid("aui-wizard")), ...answers(), step: undefined, at: 0, fromReview: false, skipped: new Set(), back: undefined, said: "", files: new Map() };
      v.answered = !!savedPhase(ctx.props.answer);
      views.set(ctx.root, v);
    }
    listen(v, ctx, "Wizard");
    paint(v);
    const { files } = v;
    return (removed) => { if (removed) { stopFiles({ files }, true); dropTool(ctx.root); } };
  },
}, schema);
