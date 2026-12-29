// FormCanvas: a long form beside the chat (a canvas) that the user and the agent fill in together, and
// FormCanvas.Card, an optional box about it for the chat. What the user types is the form's own until it is handed over (600 ms after the typing stops, or
// when they leave the field): no redraw, update, change of size, failed submit or removal loses it.
import { control } from "../../core/control.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { asking, errorBox, receiptLink, settle, type Asking } from "../../core/settle.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { stateBlock } from "../../core/state.ts";
import { motionOff } from "../../core/theme.ts";
import type { Component, ComponentDef, EventDoc, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { canOpen, CARD_TRACKS, cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { EmptyState } from "../../primitives/EmptyState.ts";
import {
  answers, cleanFields, cleanValue, controlOf, display, editWords, filesIn, formField, isBad, otherErrors, problem, str, syncFields, take, toldValues, trackedValue, typedValue,
  type Answers, type Control, type Field,
} from "../../primitives/form-fields.ts";
import { fileField, stopFiles, type HeldFiles } from "../../primitives/file-field.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { outcomeBox, unsettledPhase, unsure } from "../../primitives/outcome-box.ts";
import { SearchField } from "../../primitives/SearchField.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { Toggle } from "../../primitives/Toggle.ts";
import { schema } from "./schema.gen.ts";
import { formCanvasLabels, formCanvasParts } from "./labels.ts";
import type { FormCanvasCardProps, FormCanvasData, FormCanvasProps, FormCanvasReceipt, FormCanvasResult } from "./types.ts";

export type {
  FormCanvasCardProps, FormCanvasData, FormCanvasField, FormCanvasLabel, FormCanvasOption, FormCanvasPart, FormCanvasProps, FormCanvasReceipt, FormCanvasResult, FormCanvasSection,
} from "./types.ts";

type Ctx = RenderContext<FormCanvasData, FormCanvasResult, FormCanvasProps>;

const TYPES = ["text", "email", "tel", "url", "number", "date", "select", "textarea", "file"];
/** The typing is handed over this long after it stops. */
const SHARE_MS = 600;

/** The form's own state: kept across redraws, update() and changes of size. One per mounted root. */
interface View extends Asking<Ctx, FormCanvasResult>, Answers {
  /** The first data with fields is the start; what differs after it is the agent's change. */
  started: boolean;
  /** Each value as it was last handed over (or given): one that differs is still the user's alone. */
  shared: Record<string, string>;
  /** Values handed over that the app hasn't given back yet (a controlled form can be behind the typing). */
  sent: Record<string, string[]>;
  /** What the agent filled in, by field, and the fields where that still stands. */
  agent: Record<string, string>;
  suggested: Set<string>;
  /** Fields the agent changed while the form was open: they light up once (a and b: again). */
  flash: Record<string, "a" | "b">;
  /** The user pressed submit: from then on every problem shows. */
  tried: boolean;
  /** What is in the search box, as typed. */
  find: string;
  /** "Only what is missing" is on: the fields that were missing since. One that is filled in now stays, so nothing moves under the user. */
  left: Set<string> | null;
  /** The fields in sight; null: every one. */
  seen: Set<string> | null;
  /** The section the user is in. */
  active: string;
  /** The field Review went to last. */
  reviewed: string | null;
  said: string;
  /** Something isn't handed over yet. */
  dirty: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** A draw is running: a control it turns off loses the focus, which isn't the user leaving it. */
  drawing: boolean;
  /** What was submitted here, until the app's data says so too. */
  receipt: FormCanvasReceipt | null;
  files: HeldFiles;
  /** The last draw was the last screen. */
  wasDone: boolean;
  watcher: IntersectionObserver | undefined;
  watched: Element[];
}
const views = new WeakMap<HTMLElement, View>();
const record = <T,>(): Record<string, T> => Object.create(null);
const fresh = () => ({
  ...answers(), started: false, shared: record<string>(), sent: record<string[]>(), agent: record<string>(), suggested: new Set<string>(), flash: record<"a" | "b">(),
  tried: false, find: "", left: null as Set<string> | null, seen: null as Set<string> | null, reviewed: null, said: "", dirty: false, receipt: null,
});

const object = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);

/** The data with everything wrong dropped (bad data never throws; text stays text). */
function clean(raw: unknown) {
  const d = object(raw) as Partial<FormCanvasData>;
  const ids = new Set<string>(), fieldIds = new Set<string>(["__proto__"]);
  const sections = (Array.isArray(d.sections) ? d.sections : []).filter((s) => str(s?.id) && str(s.title) && !ids.has(s.id) && ids.add(s.id)).map((s) => ({
    id: s.id, title: s.title, description: str(s.description), icon: (str(s.icon) ?? "doc") as IconName, fields: cleanFields(s.fields, TYPES, Infinity, fieldIds),
  }));
  const sent = d.submitted && typeof d.submitted === "object" ? d.submitted : null;
  return {
    title: str(d.title) ?? "",
    intro: str(d.intro),
    eyebrow: str(d.eyebrow),
    sections,
    fields: sections.flatMap((s) => s.fields),
    values: object(d.values),
    suggested: new Set(texts(d.suggested)),
    submitLabel: str(d.submitLabel),
    busyLabel: str(d.busyLabel),
    doneTitle: str(d.doneTitle),
    doneText: str(d.doneText),
    receiptFields: Array.isArray(d.receiptFields) ? texts(d.receiptFields) : undefined,
    submitted: sent && { url: typeof sent.url === "string" ? safeUrl(sent.url) : null },
  };
}
type Clean = ReturnType<typeof clean>;
type Section = Clean["sections"][number];

function view(ctx: Ctx): View {
  let v = views.get(ctx.root);
  if (!v) {
    v = { ...asking(ctx, uid("aui-form")), ...fresh(), active: "", timer: undefined, drawing: false, files: new Map(), wasDone: false, watcher: undefined, watched: [] };
    views.set(ctx.root, v);
  }
  v.ctx = ctx;
  return v;
}

// ---------- the values: the user's, the app's and the agent's ----------

/** The value now. A choice that is no longer offered is none. */
const now = (v: View, f: Field): string => {
  const x = v.values[f.id] as string;
  return f.type === "select" ? cleanValue(f, x) : x;
};

/** Takes the app's values. One that changed since the last data is the agent's, unless the form itself handed it over. */
function follow(v: View, d: Clean): void {
  if (v.receipt && d.submitted) v.receipt = null; // the app knows now
  if (v.wasDone && !d.submitted && !v.receipt) { // the app took "submitted" away: a new form
    stopFiles(v, true);
    Object.assign(v, fresh());
    Object.assign(v, { phase: "idle", partial: undefined, message: undefined, error: null, fields: {} });
  }
  // Nothing changes under what is being sent. It is taken after a failed submit.
  if (v.started && v.phase !== "idle") return;
  const changed: Field[] = [];
  for (const f of d.fields) {
    const { id } = f;
    const value = Object.hasOwn(d.values, id) ? cleanValue(f, d.values[id]) : undefined;
    if (!(id in v.values)) {
      const start = v.started ? "" : value ?? "";
      v.values[id] = v.base[id] = v.first[id] = v.shared[id] = start;
      if (!v.started && start && d.suggested.has(id)) {
        v.suggested.add(id);
        v.agent[id] = start;
      }
    }
    if (value === undefined || value === v.base[id]) continue; // left out, or nothing new: keep what is there
    v.base[id] = value;
    const own = v.sent[id]?.indexOf(value) ?? -1;
    if (own >= 0) {
      v.sent[id]!.splice(0, own + 1);
      continue;
    }
    v.agent[id] = value;
    delete v.fields[id];
    changed.push(f);
    if (v.values[id] !== v.shared[id] || v.bad.has(id)) continue; // the user is typing there: theirs stays
    v.values[id] = v.shared[id] = value;
    v.flash[id] = v.flash[id] === "a" ? "b" : "a";
    if (value.trim()) v.suggested.add(id);
    else v.suggested.delete(id);
  }
  if (d.fields.length) v.started = true;
  if (!changed.length || d.submitted) return;
  v.said = v.ctx.label("agentFilled", { fields: changed.map((f) => f.label).join(", ") });
  later(v); // the app's data can hold only a part, and not yet what is marked
}

function later(v: View): void {
  v.dirty = true;
  clearTimeout(v.timer);
  v.timer = setTimeout(() => share(v), SHARE_MS);
}

/** Hands the values over (onDataChange), once per change. */
function share(v: View, removed?: boolean): void {
  clearTimeout(v.timer);
  v.timer = undefined;
  if (!v.dirty) return;
  v.dirty = false;
  handOver(v, "values", {}, removed);
}

function handOver(v: View, reason: "values" | "submitted", more: Partial<FormCanvasData>, removed?: boolean): void {
  const { ctx } = v;
  const { fields } = clean(ctx.data);
  const values: NonNullable<FormCanvasData["values"]> = {};
  for (const { id, type } of fields) {
    const value = v.values[id] as string;
    values[id] = type === "file" ? filesIn(value) : value;
    if (value !== v.shared[id]) v.sent[id] = [...(v.sent[id] ?? []), value].slice(-20);
    v.shared[id] = value;
  }
  const raw = object(ctx.data) as unknown as FormCanvasData;
  const data = { ...raw, values: { ...(object(raw.values) as FormCanvasData["values"]), ...values }, suggested: fields.filter((f) => v.suggested.has(f.id)).map((f) => f.id), ...more };
  // Removed: there is nothing to draw any more, only the last keystrokes to hand over.
  if (removed) ctx.emit("dataChange", { data, reason });
  else ctx.setData(data, reason);
}

/** What is wrong with a field, or null. An empty required one only counts after a submit. */
const wrong = (v: View, f: Field): string | null => problem(v.tried ? f : { ...f, required: false }, now(v, f), v.ctx.label, v.bad.has(f.id));
const filled = (v: View, f: Field): boolean => !!now(v, f).trim() && !problem(f, now(v, f), v.ctx.label, v.bad.has(f.id));

/** A search is worth its place from here on. */
const FEW = 8;
const inName = (f: Field, find: string) => f.label.toLowerCase().includes(find.trim().toLowerCase());
/** Which fields show: the search and the switch. */
function look(v: View, d: Clean): void {
  if (d.fields.length <= FEW) Object.assign(v, { find: "", left: null });
  if (v.left) for (const f of d.fields) if (f.id in v.fields || problem(f, now(v, f), v.ctx.label, v.bad.has(f.id))) v.left.add(f.id);
  v.seen = v.left || v.find.trim() ? new Set(d.fields.filter((f) => (!v.left || v.left.has(f.id)) && inName(f, v.find)).map((f) => f.id)) : null;
}
const inSight = (v: View, s: Section): boolean => !v.seen || s.fields.some((f) => v.seen!.has(f.id));
/** The form is about to go to a field: what hides it is taken off. */
function reveal(v: View, f: Field): void {
  if (!inName(f, v.find)) v.find = "";
  if (v.left && !v.left.has(f.id)) v.left = null;
}

interface Count { total: number; done: number; missing: Field[]; toFix: number }
function count(v: View, fields: Field[]): Count {
  const required = fields.filter((f) => f.required);
  const missing = required.filter((f) => !filled(v, f));
  return { total: required.length, done: required.length - missing.length, missing, toFix: fields.filter((f) => (v.tried && wrong(v, f)) || f.id in v.fields).length };
}
const complete = (n: Count) => n.total > 0 && n.done === n.total && !n.toFix;

/** section_done: every required field of the section is right. */
function trackDone(v: View, d: Clean, s: Section): void {
  if (complete(count(v, s.fields))) v.ctx.track("section_done", { step: s.id, stepIndex: d.sections.indexOf(s), values: Object.fromEntries(s.fields.map((f) => [f.id, trackedValue(typedValue(f, now(v, f)))])) });
}

// ---------- the user ----------

function onType(v: View, f: Field, e: Event): void {
  take(v, f.id, e.currentTarget as Control);
  changed(v, f);
}
function changed(v: View, f: Field): void {
  delete v.fields[f.id];
  if (v.values[f.id] !== v.agent[f.id]) v.suggested.delete(f.id);
  v.said = "";
  paint(v);
  if (f.type !== "file" || v.values[f.id] !== v.shared[f.id]) later(v); // how far an upload is isn't the app's to keep
}

function onLeave(v: View, s: Section, f: Field): void {
  if (v.drawing || v.phase !== "idle") return;
  if (now(v, f).trim() || v.bad.has(f.id)) v.shown.add(f.id);
  const d = clean(v.ctx.data);
  trackDone(v, d, d.sections.find((x) => x.id === s.id) ?? s);
  paint(v);
  share(v);
}

function scrollTo(v: View, el: Element | null | undefined, block: "start" | "center"): void {
  el?.scrollIntoView?.({ block, behavior: motionOff(v.ctx.root) ? "auto" : "smooth" });
}

function activate(v: View, id: string): void {
  if (v.active === id || v.drawing) return;
  v.active = id;
  paint(v);
  // On a narrow canvas the section buttons are a strip: the current one stays in sight.
  const item = v.ctx.root.querySelector<HTMLElement>('[aria-current="true"]')?.parentElement;
  const strip = item?.parentElement;
  if (strip && strip.scrollWidth > strip.clientWidth) strip.scrollLeft += item.getBoundingClientRect().left - strip.getBoundingClientRect().left - 20;
}

const sectionOf = (v: View, id: string) => [...v.ctx.root.querySelectorAll<HTMLElement>("[data-section]")].find((x) => x.dataset.section === id);

function goSection(v: View, id: string): void {
  activate(v, id);
  const el = sectionOf(v, id);
  scrollTo(v, el, "start");
  focusOn(el?.querySelector<HTMLElement>("[tabindex]"));
}

function goField(v: View, id: string): void {
  const c = controlOf(v.ctx.root, id);
  scrollTo(v, c?.closest("[data-field]"), "center");
  focusOn(c);
}

/** Review: the next field the agent filled in, after the one it went to before. */
function review(v: View): void {
  const { fields } = clean(v.ctx.data);
  const from = fields.findIndex((f) => f.id === v.reviewed);
  const next = fields.find((f, i) => i > from && v.suggested.has(f.id)) ?? fields.find((f) => v.suggested.has(f.id));
  if (!next) return;
  v.reviewed = next.id;
  reveal(v, next);
  paint(v);
  goField(v, next.id);
}

function submit(v: View): void {
  if (v.phase !== "idle") return;
  const d = clean(v.ctx.data);
  for (const f of d.fields) { const c = controlOf(v.ctx.root, f.id); if (c && isBad(c)) v.bad.add(f.id); }
  v.tried = true;
  const first = d.fields.find((f) => wrong(v, f));
  if (first) {
    reveal(v, first);
    paint(v);
    return goField(v, first.id);
  }
  share(v); // the app has exactly what is sent
  for (const s of d.sections) trackDone(v, d, s);
  const values = Object.fromEntries(d.fields.map((f) => [f.id, typedValue(f, now(v, f))]));
  v.ctx.track("submitted", { values: Object.fromEntries(Object.entries(values).map(([id, x]) => [id, trackedValue(x)])) });
  settle(v, "submit", () => answered(v), { values } satisfies FormCanvasResult);
}
/** The app answered (or is being asked again): the last screen once it went through. */
function answered(v: View): void {
  if (v.phase === "done") return finish(v);
  const first = v.phase === "idle" ? clean(v.ctx.data).fields.find((f) => f.id in v.fields) : undefined;
  if (first) reveal(v, first);
  paint(v);
  if (first) scrollTo(v, controlOf(v.ctx.root, first.id)?.closest("[data-field]"), "center"); // the focus comes there (settle.ts), without a scroll
}

/** It was sent: the data says so from now on. */
function finish(v: View): void {
  const submitted: FormCanvasReceipt = { ...(v.url && { url: v.url }), at: new Date().toISOString() };
  v.suggested.clear();
  v.receipt = submitted;
  paint(v);
  handOver(v, "submitted", { submitted });
}

// ---------- drawing ----------

const countText = (v: View, n: Count, long: boolean): string => {
  const { label, format } = v.ctx;
  return n.toFix ? label("toFix", { count: format.number(n.toFix) }) : complete(n) ? label("complete") : !n.total ? label("optional")
    : label(long ? "countRequired" : "count", { done: format.number(n.done), total: format.number(n.total) });
};

/** How far a section is: an arc, a check once it is complete, an alert when something is wrong. */
function ring(v: View, n: Count): HTMLElement {
  const state = n.toFix ? "bad" : complete(n) ? "done" : n.total ? "some" : "optional";
  const circle = { cx: 10, cy: 10, r: 8, "stroke-width": 2.5 };
  return h("span", { class: v.ctx.part("ring"), "data-state": state, "aria-hidden": "true" },
    state === "bad" ? Icon("alert", 16) : state === "done" ? Icon("check", 12) : state === "some" && h("svg", { width: 20, height: 20, viewBox: "0 0 20 20", fill: "none" },
      h("circle", { class: "aui-form-canvas__track", ...circle }),
      n.done > 0 && h("circle", { class: "aui-form-canvas__arc", ...circle, "stroke-linecap": "round", pathLength: 100, "stroke-dasharray": `${Math.round((n.done / n.total) * 100)} 100`, transform: "rotate(-90 10 10)" })));
}

const pill = (v: View, n: Count) => h("span", { class: v.ctx.part("count"), "data-state": n.toFix ? "bad" : complete(n) ? "done" : null },
  n.toFix ? Icon("alert", 12) : complete(n) && Icon("check", 12), h("span", {}, countText(v, n, true)));

/** The bar, drawn without a style: the server's first frame has it at its length too. */
function bar(v: View, n: Count): HTMLElement {
  const { part, label, format } = v.ctx;
  const full = n.done === n.total;
  return h("div", {
    class: `aui-progress ${part("progress")}`, role: "progressbar", "aria-label": label("progressBar"), "aria-valuemin": 0, "aria-valuemax": n.total, "aria-valuenow": n.done,
    "aria-valuetext": label("count", { done: format.number(n.done), total: format.number(n.total) }), "data-full": full || null,
  }, n.done > 0 && h("svg", { width: "100%", height: 6, viewBox: "0 0 100 6", preserveAspectRatio: "none", "aria-hidden": "true" },
    h("line", { x1: 0, y1: 3, x2: full ? 100 : Math.round((n.done / n.total) * 100), y2: 3, "stroke-width": 6, "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" })));
}

const badge = (ctx: Ctx, text?: string) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon("doc", 12), text ?? ctx.label("eyebrow"));

function field(v: View, s: Section, f: Field): HTMLElement {
  const { part, label, format } = v.ctx;
  const suggested = v.suggested.has(f.id);
  const edited = !suggested && f.id in v.agent && v.values[f.id] !== v.agent[f.id];
  const own = v.tried || v.shown.has(f.id) ? wrong(v, f) : null; // else what the app said about it
  const all = {
    id: `${v.id}-${f.id.replace(/[^\w-]/g, "_")}`, part, disabled: v.phase !== "idle",
    error: own ?? v.fields[f.id], told: !own,
    mark: suggested || edited ? {
      edited, text: label(edited ? "edited" : "suggested"),
      title: edited ? label("editedTitle", { value: display(f, v.agent[f.id], format, label("notSet")) }) : label("suggestedTitle"),
    } : null,
  };
  const box = f.type === "file" ? fileField(v, f, all, () => changed(v, f)) : formField(f, {
    ...all, value: v.values[f.id] as string, first: v.first[f.id]!, label, pick: (x) => { v.values[f.id] = x; changed(v, f); },
    on: { oninput: (e: Event) => onType(v, f, e), onchange: f.type === "select" ? (e: Event) => onType(v, f, e) : null, onblur: () => onLeave(v, s, f) },
  });
  const flash = v.flash[f.id];
  if (flash) (box as { dataset?: DOMStringMap }).dataset!.flash = flash; // never in the server's frame: nothing changed yet
  if (v.seen && !v.seen.has(f.id)) box.hidden = true;
  return box;
}

function section(v: View, s: Section, i: number): HTMLElement {
  const { part } = v.ctx;
  return h("section", { key: s.id, class: part("section"), "data-section": s.id, hidden: !inSight(v, s), "aria-labelledby": `${v.id}-s${i}`, onfocusin: () => activate(v, s.id) },
    h("header", { class: part("sectionHead") },
      h("span", { class: `aui-card__chip ${part("sectionIcon")}`, "aria-hidden": "true" }, Icon(s.icon, 16)),
      h("div", { class: "aui-form-canvas__heading" },
        h("h3", { class: part("sectionTitle"), id: `${v.id}-s${i}`, tabindex: "-1" }, s.title),
        s.description && h("p", { class: part("sectionDescription") }, s.description)),
      pill(v, count(v, s.fields))),
    h("div", { class: part("fields") }, s.fields.map((f) => field(v, s, f))));
}
function navItem(v: View, s: Section): HTMLElement {
  const { part, label, format } = v.ctx;
  const n = count(v, s.fields);
  const status = countText(v, n, false);
  const name = !n.total || n.toFix || complete(n) ? label("sectionStatus", { section: s.title, status }) : label("sectionProgress", { section: s.title, done: format.number(n.done), total: format.number(n.total) });
  return h("li", { key: s.id, hidden: !inSight(v, s) },
    h("button", { ...control("input", "section", s.id), class: part("navItem"), type: "button", "aria-label": name, "aria-current": s.id === v.active ? "true" : null, onclick: () => goSection(v, s.id) },
      ring(v, n),
      h("span", { class: "aui-form-canvas__navText" },
        h("span", { class: part("navTitle") }, s.title), " ", // the name has what is seen, word for word
        h("span", { class: part("navMeta"), "data-state": n.toFix ? "bad" : null }, status))));
}

function top(v: View, d: Clean): HTMLElement {
  const { part, label, format } = v.ctx;
  const n = d.fields.filter((f) => v.suggested.has(f.id)).length;
  return h("header", { class: "aui-form-canvas__top" },
    badge(v.ctx, d.eyebrow),
    h("h2", { class: part("title") }, d.title),
    d.intro && h("p", { class: part("intro") }, d.intro),
    n > 0 && h("div", { class: part("note") }, Icon("sparkle", 16),
      h("span", {}, n === 1 ? label("filledInOne") : label("filledIn", { count: format.number(n) })),
      h("button", { ...control("input", "review-next"), class: `aui-btn aui-btn--link ${part("review")}`, type: "button", disabled: v.phase !== "idle", onclick: () => review(v) }, label("review"), Icon("arrowRight", 14))));
}

/** Over the section buttons of a long form: the search in the names of the fields, and the switch to what is missing. */
function finder(v: View, d: Clean): Child {
  const { part, label, format, root } = v.ctx;
  if (d.fields.length <= FEW) return null;
  const total = d.fields.length, found = v.find.trim() ? v.seen!.size : undefined;
  return h("div", { key: "find", class: part("find") },
    SearchField({
      className: part("search"), label: label("find", { count: format.number(total) }), value: v.find, found, total, disabled: v.phase !== "idle",
      labels: { clear: () => label("clearFind"), found: () => label("found", { found: format.number(found ?? 0), total: format.number(total) }) },
      onInput: (x) => { v.find = x; paint(v); },
      attrs: {
        // Enter goes to the first one.
        onkeydown: (e: KeyboardEvent) => {
          if (e.key !== "Enter" || e.isComposing || !v.find.trim()) return;
          e.preventDefault();
          const first = d.fields.find((f) => v.seen?.has(f.id));
          if (first) goField(v, first.id);
        },
      },
    }),
    Toggle({
      className: part("onlyMissing"), control: "only-missing", label: label("onlyMissing"), checked: !!v.left, disabled: v.phase !== "idle",
      onChange: (on) => { v.left = on ? new Set() : null; paint(v); if (!focusIn(root)) focusOn(root.querySelector<HTMLElement>(".aui-form-canvas__onlyMissing")); },
    }));
}

/** In place of the sections when the search or the switch leaves none. */
function noMatch(v: View): Child {
  const { part, label, root } = v.ctx, find = v.find.trim();
  if (!v.seen || v.seen.size) return null;
  return h("div", { key: "noMatch", class: part("noMatch") },
    h("p", {}, find ? label("noField", { term: find }) : label("nothingMissing")),
    h("button", {
      ...control("input", "show-every-field"), class: "aui-btn aui-btn--link", type: "button",
      onclick: () => { Object.assign(v, { find: "", left: null }); paint(v); focusOn(root.querySelector<HTMLElement>(".aui-form-canvas__search input")); },
    }, label("everyField")));
}

/** The form: its header, the section buttons, the sections, and the footer with the progress and the submit button. */
function page(v: View, d: Clean): HTMLElement {
  const { part, label, format } = v.ctx;
  if (!d.sections.length) {
    return h("div", { class: part("page") }, h("div", { class: "aui-form-canvas__wrap" }, top(v, d), EmptyState({ title: label("noSections"), icon: "doc" })));
  }
  const all = count(v, d.fields);
  const busy = v.phase === "busy";
  return h("div", { class: part("page"), "aria-busy": String(busy) },
    h("div", { class: "aui-form-canvas__wrap" },
      top(v, d),
      h("div", { class: part("layout") },
        h("div", { class: "aui-form-canvas__side" }, finder(v, d),
          h("nav", { class: part("nav"), "aria-label": label("sections"), hidden: v.seen?.size === 0 }, h("ol", {}, d.sections.map((s) => navItem(v, s))))),
        h("div", { class: part("main") }, noMatch(v), d.sections.map((s, i) => section(v, s, i))))),
    h("footer", { class: part("footer") }, h("div", { class: "aui-form-canvas__footIn" },
      outcomeBox(v, () => answered(v)) ?? errorBox(v), otherErrors(v.fields, d.fields),
      !unsettledPhase(v) && h("div", { class: "aui-form-canvas__footRow" },
        h("div", { class: "aui-form-canvas__prog" },
          h("div", { class: part("progressText") },
            all.total > 0 && h("span", {}, h("strong", {}, label("count", { done: format.number(all.done), total: format.number(all.total) })), " ",
              h("span", { class: "aui-form-canvas__long" }, label("requiredFields")), h("span", { class: "aui-form-canvas__short" }, label("requiredShort"))),
            all.toFix > 0 && h("span", { class: part("attention") }, Icon("alert", 12), h("span", {}, all.toFix === 1 ? label("attentionOne") : label("attention", { count: format.number(all.toFix) }))),
            h("span", { class: part("shared") }, label("shared"))),
          all.total > 0 && bar(v, all)),
        h("button", { ...control("commit", "submit"), class: `aui-btn aui-btn--primary ${part("submit")}`, type: "button", disabled: v.phase !== "idle", "aria-busy": busy ? "true" : null, onclick: () => submit(v) },
          busy ? [Spinner(), d.busyLabel ?? label("busy")] : [d.submitLabel ?? label("submit"), Icon("arrowRight", 16)])))),
    h("p", { class: `aui-sr ${part("live")}`, "aria-live": "polite" }, v.said));
}

/** The last screen. The focus goes to its title when the user was in the form; else it is read out. */
function drawDone(v: View, d: Clean): void {
  const { root, part, label, format } = v.ctx;
  if (!v.wasDone) v.focused = !!focusIn(root) || (!!v.from && unfocused());
  const first = !v.wasDone, left = v.partial; // some of it was left out
  v.from = null;
  // A sensitive value is never on the last screen, not even when the app lists its field.
  const open = d.fields.filter((f) => !f.sensitive), shown = d.receiptFields ? d.receiptFields.flatMap((id) => open.filter((f) => f.id === id)) : open.filter((f) => f.required).slice(0, 3);
  const link = receiptLink(v, v.receipt?.url ?? d.submitted?.url, label("openRecord"), "ghost");
  patch(root, h("div", { class: part("page") }, h("div", { class: part("finished"), role: "status", "aria-live": v.focused ? "off" : null },
    h("span", { class: "aui-form-canvas__big", "aria-hidden": "true" }, Icon("check", 28)),
    h("h2", { class: part("finishedTitle"), tabindex: "-1" }, left ? label("partialTitle", { done: left.done, total: left.total }) : d.doneTitle ?? label("submitted")),
    h("p", { class: part("finishedText") }, v.message ?? (left ? label("leftOut", { count: left.failed.length }) : d.doneText ?? label("submittedText"))),
    shown.length > 0 && h("dl", { class: part("receipt") }, shown.map((f) => [h("dt", { key: `t-${f.id}` }, f.label), h("dd", { key: `d-${f.id}`, class: "aui-num" }, display(f, v.values[f.id], format, label("notSet")))])),
    h("div", { class: part("actions") }, link,
      h("button", { ...control("commit", "finish"), class: `aui-btn aui-btn--primary ${part("finish")}`, type: "button", onclick: () => v.ctx.emit("finish") }, label("finish"))))));
  if (first && v.focused) focusOn(root.querySelector<HTMLElement>("h2"));
}

/** The form's own page in bones: the section buttons, two sections, the footer. */
function skeleton(): Child {
  const fields = (n: number, i: number) => Array.from({ length: n }, (_, j) => h("div", { class: ["aui-field", !j && "aui-field--wide"] },
    bone(`${[34, 46, 40, 52, 30][j % 5]}%`, "9px", { i: i + j }), bone("100%", "38px", { cls: "aui-bone--box", i: i + j })));
  const box = (n: number, i: number) => h("div", { class: "aui-form-canvas__section" },
    h("div", { class: "aui-form-canvas__sectionHead" }, bone("30px", "30px", { cls: "aui-bone--box", i }),
      h("div", { class: "aui-form-canvas__heading aui-sk-stack" }, bone("32%", "12px", { i }), bone("58%", "9px", { i })), bone("52px", "20px", { cls: "aui-bone--box", i })),
    h("div", { class: "aui-form-canvas__fields" }, fields(n, i)));
  return h("div", { class: "aui-form-canvas__layout" },
    h("div", { class: "aui-form-canvas__nav" }, h("ol", {}, [72, 88, 64, 80].map((w, i) =>
      h("li", { class: "aui-form-canvas__sk-nav" }, bone("20px", "20px", { cls: "aui-bone--round", i }), bone(`${w}px`, "10px", { i }))))),
    h("div", { class: "aui-form-canvas__main" }, box(5, 0), box(3, 3)));
}

/** The canvas's states, drawn as the form's own page: in bones while it loads, or a centered empty / error block. */
function pageState(ctx: Ctx, d: Clean): void {
  const { part, label } = ctx;
  const loading = ctx.view === "loading";
  patch(ctx.root, h("div", {
    class: `${part("page")} aui-form-canvas__state`, role: loading ? "status" : null, "aria-busy": loading ? "true" : null, "aria-live": loading ? "polite" : null,
  },
  loading && h("span", { class: "aui-sr" }, label("loading")),
  h("div", { class: "aui-form-canvas__wrap" },
    h("header", { class: "aui-form-canvas__top" },
      badge(ctx, d.eyebrow),
      d.title ? h("h2", { class: part("title") }, d.title) : loading && h("h2", { class: part("title") }, bone("54%", "22px")),
      d.intro ? h("p", { class: part("intro") }, d.intro) : loading && h("div", { class: `${part("intro")} aui-sk-lines`, "aria-hidden": "true" }, bone("90%", "10px"), bone("64%", "10px"))),
    loading ? h("div", { class: "aui-form-canvas__bones", "aria-hidden": "true" }, skeleton())
      : h("div", { class: "aui-form-canvas__st-box" }, h("div", { class: "aui-form-canvas__st-panel" }, stateBlock(ctx)))),
  loading && h("div", { class: "aui-form-canvas__footer", "aria-hidden": "true" }, h("div", { class: "aui-form-canvas__footIn" }, h("div", { class: "aui-form-canvas__footRow" },
    h("div", { class: "aui-form-canvas__prog" }, bone("38%", "10px"), bone("100%", "6px", { cls: "aui-form-canvas__sk-bar" })), bone("140px", "36px", { cls: "aui-bone--box" }))))));
}

/** The section in sight is the current one, as the user scrolls. Watches again only when the sections are other elements. */
function watch(v: View): void {
  const els = [...v.ctx.root.querySelectorAll<HTMLElement>("[data-section]")];
  if (els.length === v.watched.length && els.every((x, i) => x === v.watched[i])) return;
  v.watcher?.disconnect();
  v.watcher = undefined;
  v.watched = els;
  if (!els.length || typeof IntersectionObserver === "undefined") return;
  const seen = new Set<Element>();
  v.watcher = new IntersectionObserver((entries) => {
    for (const x of entries) if (x.isIntersecting) seen.add(x.target); else seen.delete(x.target);
    const first = v.watched.find((x) => seen.has(x)) as HTMLElement | undefined;
    if (first) activate(v, first.dataset.section!);
  }, { rootMargin: "-10% 0px -55% 0px" });
  for (const x of els) v.watcher.observe(x);
}

function paint(v: View): void {
  const { ctx } = v;
  const d = clean(ctx.data);
  v.drawing = true;
  try {
    follow(v, d);
    if (!v.error && !unsettledPhase(v)) v.focused = v.focused && v.wasDone;
    look(v, d);
    const done = !!d.submitted || !!v.receipt;
    if (!d.sections.some((s) => s.id === v.active && inSight(v, s))) v.active = (d.sections.find((s) => inSight(v, s)) ?? d.sections[0])?.id ?? "";
    if (ctx.size === "compact") {
      for (const id of v.bad) if (!v.files.has(id)) v.bad.delete(id); // there is no control any more: what it couldn't read is gone
      drawNarrow(ctx, d.title);
    } else if (ctx.view !== "ready") pageState(ctx, d);
    else if (done) drawDone(v, d);
    else {
      patch(ctx.root, page(v, d));
      syncFields(ctx.root, (id) => v.values[id]);
    }
    v.wasDone = done;
    watch(v);
  } finally {
    v.drawing = false;
  }
}

/** For the agent: how far the form is, what the user changed and what is missing. */
function describe(ctx: Ctx, asCard?: boolean): Partial<ScreenState> {
  const d = clean(ctx.data), v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  // What became of the answer is said also where the form has no room.
  if (!asCard && ctx.size === "compact") return narrowScreen(d.title, d.submitted || v.receipt ? (v.partial ? "partial" : "done") : unsure(v));
  const what = d.title ? `"${d.title}"` : "the form", values = toldValues(Object.fromEntries(d.fields.map((f) => [f.id, typedValue(f, now(v, f))])))!;
  const opens = asCard && canOpen(ctx.props as FormCanvasCardProps);
  if (asCard && (ctx.props as FormCanvasCardProps).open) return cardScreen(ctx, "form", d.title, "the form");
  if (d.submitted || v.receipt) return v.partial ? { phase: "partial" } : { phase: "done", text: `The user submitted ${what}.`, selected: values };
  const from = (f: Field) => v.agent[f.id] ?? v.first[f.id] ?? "";
  const edited = Object.fromEntries(d.fields.filter((f) => now(v, f) !== from(f)).map((f) => [f.id, toldValues({ from: typedValue(f, from(f)), to: values[f.id] }) as { from: unknown; to: unknown }]));
  const shown = opens ? { open: false } : asCard ? undefined : { section: v.active, ...(v.left && { onlyMissing: true }), ...(v.find.trim() && { found: v.seen?.size }) };
  if (v.phase !== "idle" || v.error) return { shown, edited };
  const n = count(v, d.fields), far = n.total ? `: ${n.done} of ${n.total} required fields are right` : "";
  return {
    text: [`${asCard ? `The card of ${what} shows how far it is` : `The user is filling in ${what}`}${far}.`, ...editWords(d.fields, edited, d.fields.filter((f) => (f.required && !filled(v, f)) || wrong(v, f))), ...(opens ? ["The user hasn't opened the form."] : [])].join(" "),
    shown, edited,
  };
}

function render(ctx: Ctx) {
  const v = view(ctx);
  paint(v);
  return (removed?: boolean) => {
    if (!removed) return;
    v.watcher?.disconnect();
    share(v, true);
    stopFiles(v, true);
  };
}

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The form was first shown with its sections." },
  section_done: { doc: "Every required field of a section is right (when the user leaves a field of it, or submits). step: its id; values: what it holds, without the fields marked sensitive; of files only how many.", perStep: true },
  submitted: { doc: "The user submitted the form. values: every answer, without the fields marked sensitive; of files only how many. msSinceShown is the time they took.", perAttempt: true, ends: true },
  failed: { doc: "The submit didn't go through (onSubmit threw or was rejected); the form stays open. The reason is never sent.", perAttempt: true },
  unconfirmed: UNCONFIRMED_TRACK,
  partial: PARTIAL_TRACK,
  left: { doc: "The form was removed before it was submitted.", ends: true },
};

// Module-level values here are plain literals (no spread, no property read): anything else keeps this component in
// every bundle, even one that imports only applyTheme.
const WHEN_TO_USE = "A long form (a few sections, from ten fields to hundreds) the user fills in over a few turns, with the agent filling what it can find. The user sends it from the canvas.";
const WHEN_NOT_TO_USE = "Up to ~8 fields the agent can draft in one go (FormApproval). Answers that depend on earlier ones, in a few steps (Wizard). Rows of the same shape (TableCanvas).";
const DATA_CHANGE: EventDoc = {
  detail: "{ data: FormCanvasData; reason: \"values\" | \"submitted\" }",
  doc: "The data changed inside the form. Controlled: pass data back. Uncontrolled: the form already kept it. reason \"values\": what the user typed (600 ms after it stops, or when they leave the field), or what the agent filled in is marked. reason \"submitted\": onSubmit went through, data.submitted is set.",
};

/** FormCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<FormCanvasData, FormCanvasResult, FormCanvasCardProps> = {
  name: "FormCanvas.Card",
  tag: "aui-form-canvas-card",
  block: "form-canvas",
  kind: "read-only",
  meta: { title: "Form, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  parts: formCanvasParts,
  labels: formCanvasLabels,
  props: ["open"],
  events: { ready: READY_EVENT, open: OPEN_EVENT, retry: RETRY_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: CARD_TRACKS,
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  describe: (ctx) => describe(ctx, true),
  render: (ctx) => {
    const v = view(ctx);
    const d = clean(ctx.data);
    // Nobody types here: the card shows the app's data as it is.
    Object.assign(v, fresh());
    follow(v, d);
    const n = count(v, d.fields), { label, format } = ctx;
    drawCard(ctx, d.title, d.submitted ? label("submitted") : n.total ? label("cardProgress", { done: format.number(n.done), total: format.number(n.total) }) : undefined);
  },
};

export const FormCanvas = /* @__PURE__ */ defineComponent<FormCanvasData, FormCanvasResult, FormCanvasProps>({
  name: "FormCanvas",
  tag: "aui-form-canvas",
  kind: "canvas",
  meta: { title: "Form", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: formCanvasParts,
  labels: formCanvasLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    dataChange: DATA_CHANGE,
    submit: { detail: "{ values: Record<string, string | number | { id: string; url?: string; name: string; size?: number }[]> }", doc: "The user submitted the form, with every value by field id (a file field: references, your server has the files). Save in the callback; return a Promise to keep the form busy until it settles (a rejection keeps the form and every answer, with its message). It can give an Outcome: partly done, not confirmed, or failed with a message per field." },
    check: CHECK_EVENT,
    finish: { detail: "undefined", doc: "The user pressed the last screen's button. Close or remove the form." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: TRACKS,
  reports: [
    { from: "onDataChange", means: "changed", result: "The user filled in or changed fields: pass on the new data, with its values and suggested." },
    { from: "onSubmit", means: "submitted", result: "The user submitted the form: pass on { values }. The agent can't change it any more." },
  ],
  // The agent fills in values. The form itself keeps the list of what it filled in, and only the user submits.
  owners: { suggested: "app", submitted: "user" },
  canvas: { role: "form", editable: true },
  describe: (ctx) => describe(ctx),
  render,
  card: cardDef,
}, schema) as Omit<Component<FormCanvasProps>, "Card"> & { readonly Card: Component<FormCanvasCardProps> };
