// OnboardingCanvas: a setup guide beside the chat (a canvas), and OnboardingCanvas.Card, an optional box about it for the chat.
// Which step is open is view state: it survives update() and changes of size.
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { focusIn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { stateBlock } from "../../core/state.ts";
import type { Component, ComponentDef, EventDoc, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { CARD_TRACKS, cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { EmptyState } from "../../primitives/EmptyState.ts";
import { Icon } from "../../primitives/Icon.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { schema } from "./schema.gen.ts";
import { onboardingLabels, onboardingParts } from "./labels.ts";
import type { OnboardingCanvasCardProps, OnboardingCanvasData, OnboardingCanvasProps, OnboardingStep } from "./types.ts";

export type { OnboardingCanvasCardProps, OnboardingCanvasData, OnboardingCanvasLabel, OnboardingCanvasPart, OnboardingCanvasProps, OnboardingStep } from "./types.ts";

type Ctx = RenderContext<OnboardingCanvasData, never, OnboardingCanvasProps>;

/** The most steps shown; after them is how many more there are. */
const MAX = 20;
/** v.focus value: the finish screen's button. */
const FINISH = "\u0000finish";

/** The guide's own state (view state): kept across redraws, update() and changes of size. One per mounted root. */
interface View {
  ctx: Ctx;
  /** A step the user opened to read; null: the current step is open. */
  open: string | null;
  /** Where focus goes after the next draw (the next step's button after "I've done this"). */
  focus: string | null;
  id: string;
  /** The steps not done at the last draw: one of them done now is step_done (a step that comes done isn't). */
  todo: Set<string>;
}
const views = new WeakMap<HTMLElement, View>();

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** One step with everything wrong dropped (text stays text, an unsafe href is dropped), or null to skip it. */
function cleanStep(raw: unknown): OnboardingStep | null {
  const s = raw as Partial<OnboardingStep> | null;
  if (!s || typeof s !== "object" || typeof s.id !== "string" || !s.id || typeof s.title !== "string" || !s.title) return null;
  const step: OnboardingStep = { id: s.id, title: s.title, detail: str(s.detail) ?? "", done: s.done === true };
  if (typeof s.minutes === "number" && Number.isFinite(s.minutes) && s.minutes > 0) step.minutes = s.minutes;
  if (s.cta && typeof s.cta === "object" && typeof s.cta.label === "string") {
    step.cta = { label: s.cta.label };
    const href = typeof s.cta.href === "string" ? safeUrl(s.cta.href) : null;
    if (href) step.cta.href = href;
  }
  if (s.auto === true) step.auto = true;
  return step;
}

/** The data with everything wrong dropped. */
function clean(raw: unknown) {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<OnboardingCanvasData>;
  const seen = new Set<string>();
  const every = (Array.isArray(d.steps) ? d.steps : []).map(cleanStep)
    .filter((s): s is OnboardingStep => !!s && !seen.has(s.id) && !!seen.add(s.id));
  const steps = every.slice(0, MAX);
  const at = steps.findIndex((s) => s.id === d.current);
  const current = at >= 0 ? at : steps.findIndex((s) => !s.done);
  return {
    title: str(d.title) ?? "",
    intro: str(d.intro),
    eyebrow: str(d.eyebrow),
    doneTitle: str(d.doneTitle),
    doneText: str(d.doneText),
    steps,
    current,
    total: every.length,
    done: every.filter((s) => s.done).length,
    left: every.filter((s) => !s.done).reduce((t, s) => t + (s.minutes ?? 0), 0),
  };
}
type Clean = ReturnType<typeof clean>;

function view(ctx: Ctx): View {
  let v = views.get(ctx.root);
  if (!v) views.set(ctx.root, (v = { ctx, open: null, focus: null, id: uid("aui-onb"), todo: new Set() }));
  v.ctx = ctx;
  return v;
}

/** The user clicked a step's button: onStepClick / aui-step-click, then (unless prevented) the step's link. */
function go(v: View, step: OnboardingStep, stepIndex: number): void {
  v.ctx.track("cta_clicked", { step: step.id, stepIndex });
  if (!v.ctx.emit("stepClick", { step })) return;
  if (step.cta?.href) v.ctx.root.ownerDocument.defaultView?.open(step.cta.href, "_top");
}

/** "I've done this": the step is done and the next one not done (after it, else before it) becomes current. */
function markDone(v: View, d: Clean, step: OnboardingStep): void {
  const raw = v.ctx.data as OnboardingCanvasData;
  if (!raw || !Array.isArray(raw.steps)) return;
  const steps = raw.steps.map((x) => (x && typeof x === "object" && x.id === step.id ? { ...x, done: true } : x));
  const at = d.steps.findIndex((x) => x.id === step.id);
  const rest = d.steps.map((x) => (x.id === step.id ? { ...x, done: true } : x));
  const next = rest.find((x, i) => i > at && !x.done) ?? rest.find((x) => !x.done);
  v.ctx.track("step_done", { step: step.id, stepIndex: at });
  v.open = null;
  v.focus = next ? next.id : FINISH;
  v.ctx.setData({ ...raw, steps, current: next?.id ?? null }, "step-done");
}

/** One segment per step: done, current or todo. */
function progress(ctx: Ctx, d: Clean): HTMLElement {
  const { total } = d;
  return h("div", {
    class: `aui-progress aui-progress--segments ${ctx.part("progress")}`, role: "progressbar",
    "aria-label": ctx.label("progressBar"), "aria-valuemin": 0, "aria-valuemax": total, "aria-valuenow": d.done,
    "aria-valuetext": ctx.label("progress", ctx.format.number(d.done), ctx.format.number(total)),
  }, d.steps.map((s, i) => h("span", { class: "aui-progress__seg", "data-state": s.done ? "done" : i === d.current ? "current" : "todo" })));
}

const hasGo = (ctx: Ctx, step: OnboardingStep) => !!step.cta || typeof ctx.props.onStepClick === "function";

function stepItem(v: View, d: Clean, step: OnboardingStep, i: number): HTMLElement {
  const { ctx } = v;
  const { part, label, format } = ctx;
  const isCurrent = i === d.current;
  const isOpen = v.open ? v.open === step.id : isCurrent;
  const bodyId = `${v.id}-s${i}`;
  const meta: Child = step.done
    ? [Icon("check", 12), label("stepDone")]
    : isCurrent ? label("upNext") : step.minutes ? [Icon("clock", 12), label("minutes", format.number(step.minutes))] : "";
  return h("li", {
    key: step.id, class: part("step"), "data-step": step.id, "data-state": step.done ? "done" : "todo",
    "data-current": isCurrent || null, "data-open": isOpen || null,
  },
    h("span", { class: part("dot"), "aria-hidden": "true" }, step.done ? Icon("check", 14) : format.number(i + 1)),
    h("div", { class: "aui-onboarding__main" },
      h("button", {
        ...control("input", "step", step.id), class: part("toggle"), type: "button", "aria-expanded": String(isOpen), "aria-controls": isOpen ? bodyId : null,
        onclick: () => { v.open = isOpen && !isCurrent ? null : step.id; paint(v); },
      },
        h("span", { class: part("stepTitle") }, step.title),
        h("span", { class: part("meta") }, meta)),
      isOpen && h("div", { class: part("body"), id: bodyId },
        step.detail && h("p", { class: part("detail") }, step.detail),
        !step.done && isCurrent && h("div", { class: part("actions") },
          hasGo(ctx, step) && h("button", { ...control("leave", "step", step.id, "go"), class: `aui-btn aui-btn--primary ${part("cta")}`, type: "button", "data-primary": "", onclick: () => go(v, step, i) },
            step.cta?.label ?? label("showMe"), Icon("chevron", 14)),
          !step.auto && h("button", { ...control("commit", "step", step.id, "done"), class: `aui-btn aui-btn--ghost ${part("markDone")}`, type: "button", onclick: () => markDone(v, clean(v.ctx.data), step) },
            Icon("check", 14), label("markDone"))),
        !step.done && isCurrent && step.auto && h("p", { class: part("auto") }, label("auto")))));
}

const eyebrow = (ctx: Ctx, text?: string) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon("flag", 12), text ?? ctx.label("eyebrow"));

/** The desktop canvas: header, progress, the steps; or the finish screen once every step is done. */
function page(v: View, d: Clean): HTMLElement {
  const { ctx } = v;
  const { part, label, format } = ctx;
  const { total } = d;
  let inner: Child;
  if (!total) {
    inner = [eyebrow(ctx, d.eyebrow), d.title && h("h2", { class: part("title") }, d.title), EmptyState({ title: label("noSteps"), icon: "check" })];
  } else if (d.done === total) {
    inner = h("div", { class: part("finished") },
      h("span", { class: "aui-onboarding__big", "aria-hidden": "true" }, Icon("check", 28)),
      h("h2", { class: part("finishedTitle") }, d.doneTitle ?? label("doneTitle")),
      h("p", { class: part("finishedText") }, d.doneText ?? label("doneText")),
      h("button", { ...control("commit", "finish"), class: `aui-btn aui-btn--primary ${part("finish")}`, type: "button", onclick: () => v.ctx.emit("finish") }, label("finish")));
  } else {
    inner = [
      eyebrow(ctx, d.eyebrow),
      h("h2", { class: part("title") }, d.title),
      d.intro && h("p", { class: part("intro") }, d.intro),
      progress(ctx, d),
      h("div", { class: part("progressLabel") },
        h("span", { class: part("count") }, label("progress", format.number(d.done), format.number(total))),
        d.left > 0 && h("span", { class: part("left") }, label("minutesLeft", format.number(d.left)))),
      h("ol", { class: part("steps") }, d.steps.map((s, i) => stepItem(v, d, s, i))),
      total > d.steps.length && h("p", { class: "aui-more__rest" }, label("notShown", { count: format.number(total - d.steps.length) })),
    ];
  }
  // The focus moves on after "I've done this": Enter still held down must not press what it lands on.
  const onkeydown = (e: KeyboardEvent) => { if (e.repeat && e.key === "Enter") e.preventDefault(); };
  return h("div", { class: part("page"), onkeydown }, h("div", { class: "aui-onboarding__inner" }, inner));
}

/** The canvas's states, drawn as the guide's own page: the steps in bones while loading, or a centered empty / error block. */
function pageState(ctx: Ctx, d: Clean): void {
  const { part, label } = ctx;
  const loading = ctx.view === "loading";
  let body: Child;
  if (loading) {
    body = h("div", { "aria-hidden": "true" },
      h("div", { class: "aui-progress aui-progress--segments" }, Array.from({ length: 5 }, (_, i) => bone("auto", "6px", { i }))),
      h("div", { class: "aui-onboarding__progressLabel" }, bone("72px", "10px"), bone("96px", "10px")),
      Array.from({ length: 5 }, (_, i) => i === 2
        ? h("div", { class: "aui-onboarding__sk-step aui-onboarding__sk-open" }, bone("28px", "28px", { cls: "aui-bone--round", i }),
            h("div", { class: "aui-sk-stack" }, bone("44%", "12px", { i }), bone("92%", "9px", { i }), bone("70%", "9px", { i }),
              h("div", { class: "aui-onboarding__sk-btns" }, bone("132px", "36px", { cls: "aui-bone--box", i }), bone("118px", "36px", { cls: "aui-bone--box", i }))))
        : h("div", { class: "aui-onboarding__sk-step" }, bone("28px", "28px", { cls: "aui-bone--round", i }),
            h("div", { class: "aui-sk-stack" }, bone(`${[46, 38, 0, 52, 42][i]}%`, "12px", { i })))));
  } else body = h("div", { class: "aui-onboarding__st-box" }, h("div", { class: "aui-onboarding__st-panel" }, stateBlock(ctx)));
  patch(ctx.root, h("div", {
    class: `${part("page")} aui-onboarding__state`, role: loading ? "status" : null, "aria-busy": loading ? "true" : null, "aria-live": loading ? "polite" : null,
  },
    loading && h("span", { class: "aui-sr" }, label("loading")),
    h("div", { class: "aui-onboarding__inner" },
      eyebrow(ctx, d.eyebrow),
      d.title ? h("h2", { class: part("title") }, d.title) : loading && h("h2", { class: part("title") }, bone("58%", "24px")),
      d.intro ? h("p", { class: part("intro") }, d.intro) : loading && h("div", { class: `${part("intro")} aui-sk-lines`, "aria-hidden": "true" }, bone("88%", "10px"), bone("62%", "10px")),
      body)));
}

/** Flow events after a ready draw: steps done since the last one, the step the user sees (none where there is no room), every step done. */
function follow(v: View, d: Clean): void {
  const { track } = v.ctx;
  d.steps.forEach((s, stepIndex) => { if (s.done && v.todo.has(s.id)) track("step_done", { step: s.id, stepIndex }); });
  v.todo = new Set(d.steps.filter((s) => !s.done).map((s) => s.id));
  const open = v.open ?? d.steps[d.current]?.id;
  if (open && v.ctx.size !== "compact") track("step_opened", { step: open, stepIndex: d.steps.findIndex((s) => s.id === open) });
  if (d.steps.length && !v.todo.size) track("finished");
}

/** Moves focus where "I've done this" asked: the new current step's button, or the finish button. */
function applyFocus(v: View): void {
  const target = v.focus;
  v.focus = null;
  const root = v.ctx.root;
  // The app may send the next step late (a controlled guide): not when the user is elsewhere by then.
  if (!target || !(focusIn(root) || unfocused())) return;
  if (target === FINISH) return root.querySelector<HTMLElement>(".aui-onboarding__finish")?.focus();
  // Only when that step is now the current one (controlled: the app may have sent something else).
  const li = [...root.querySelectorAll<HTMLElement>(".aui-onboarding__step[data-current]")].find((x) => x.getAttribute("data-step") === target);
  (li?.querySelector<HTMLElement>("[data-primary]") ?? li?.querySelector<HTMLElement>(".aui-onboarding__toggle"))?.focus();
}

function paint(v: View): void {
  const { ctx } = v;
  const d = clean(ctx.data);
  if (v.open && !d.steps.some((s) => s.id === v.open)) v.open = null;
  if (ctx.size === "compact") {
    drawNarrow(ctx, d.title);
    return ctx.view === "ready" ? follow(v, d) : undefined;
  }
  if (ctx.view !== "ready") return pageState(ctx, d);
  patch(ctx.root, page(v, d));
  follow(v, d);
  applyFocus(v);
}

/** For the agent: how far the guide is, the step it is at, and the one the user opened to read. */
function describe(ctx: Ctx): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const { root } = ctx, d = clean(ctx.data), name = d.title && ` "${d.title}"`;
  if (ctx.size === "compact") return narrowScreen(d.title);
  if (!d.total) return { text: `The setup guide${name} has no steps to show.` };
  const at = d.steps[d.current], opened = views.get(root)?.open;
  return {
    text: `The setup guide${name} is on the screen: ${d.done === d.total ? "every step is done" : `${d.done} of ${d.total} steps done${at ? `, now at "${at.title}"` : ""}`}.`,
    shown: { steps: d.steps.map((s) => s.id), done: d.steps.filter((s) => s.done).map((s) => s.id), current: at?.id },
    selected: opened && opened !== at?.id ? opened : undefined,
  };
}

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The guide was first shown with its steps." },
  step_opened: { doc: "The user sees a step's detail: the current step (when shown, or when it becomes current) or one they opened. step: its id.", perStep: true },
  step_done: { doc: "A step became done: the user pressed \"I've done this\", or your app set done. step: its id.", perStep: true },
  cta_clicked: { doc: "The user pressed a step's button. step: its id.", perStep: true },
  finished: { doc: "Every step is done.", ends: true },
  left: { doc: "The guide was removed before every step was done.", ends: true },
};

const STEP_CLICK: EventDoc = {
  detail: "{ step: OnboardingStep }", cancelable: true,
  doc: "The user clicked a step's button (take them to the step in your app). Unless prevented (return false), step.cta.href opens.",
};

// Module-level values here are plain literals (no spread, no property read): anything else keeps this component in
// every bundle, even one that imports only applyTheme.
const WHEN_TO_USE = "A new user needs to finish 3–7 setup steps in your app, in order. The guide stays open beside the chat while the user works and the agent explains the current step.";
const WHEN_NOT_TO_USE = "One step (say it in the chat). Steps the agent does itself (that's an action, not a guide). Answers the user gives in the card (Wizard).";

/** OnboardingCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<OnboardingCanvasData, never, OnboardingCanvasCardProps> = {
  name: "OnboardingCanvas.Card",
  tag: "aui-onboarding-canvas-card",
  block: "onboarding",
  kind: "read-only",
  meta: { title: "Onboarding guide, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  props: ["open"],
  parts: onboardingParts,
  labels: onboardingLabels,
  events: { ready: READY_EVENT, retry: RETRY_EVENT, open: OPEN_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: CARD_TRACKS,
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  describe(ctx) {
    const d = clean(ctx.data);
    return ctx.view === "ready" ? cardScreen(ctx, "setup guide", d.title, "the guide", d.total ? `${d.done} of ${d.total} steps done` : "no steps to show") : {};
  },
  render(ctx) {
    const d = clean(ctx.data), { format, label } = ctx;
    drawCard(ctx, d.title, d.total ? label("progress", format.number(d.done), format.number(d.total)) : label("noSteps"));
  },
};

export const OnboardingCanvas = /* @__PURE__ */ defineComponent<OnboardingCanvasData, never, OnboardingCanvasProps>({
  name: "OnboardingCanvas",
  tag: "aui-onboarding-canvas",
  block: "onboarding",
  kind: "canvas",
  meta: { title: "Onboarding guide", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: onboardingParts,
  labels: onboardingLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    dataChange: {
      detail: "{ data: OnboardingCanvasData; reason: \"step-done\" }",
      doc: "The user changed the data inside the component. Controlled: pass data back. Uncontrolled: the component already kept it. reason \"step-done\": the user pressed \"I've done this\" on the current step.",
    },
    stepClick: STEP_CLICK,
    finish: { detail: "undefined", doc: "The user pressed the last screen's button (every step done). Close or remove the guide." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: TRACKS,
  reports: [{ from: "onDataChange", means: "changed", result: "The user marked a step done: pass on the new data, with its steps and current." }],
  // The user ticks a step ("I've done this") and the app sets it when the user really did it; the agent never does.
  owners: { "steps[].done": "user" },
  canvas: { role: "onboarding", editable: true },
  describe,
  render(ctx) {
    paint(view(ctx));
  },
  card: cardDef,
}, schema) as Omit<Component<OnboardingCanvasProps>, "Card"> & { readonly Card: Component<OnboardingCanvasCardProps> };
