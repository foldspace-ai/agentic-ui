// JobProgress: a read-only chat card that follows a long job the agent started: how far it is, its steps and its outcome.
// The app sends the job again (update) each time it moves: the card asks nobody. Its one timer counts the elapsed time, only
// while the job runs. onCancel and onRetryJob may return a Promise: the card is busy until it settles.
import { control } from "../../core/control.ts";
import { defineComponent, pascal, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { renderState } from "../../core/state.ts";
import type { FailedItem, RenderContext, ScreenState } from "../../core/types.ts";
import { Badge, type Tone } from "../../primitives/Badge.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { PAGE_ROWS, Pages, keepPageHeight } from "../../primitives/Pages.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { jobProgressLabels, jobProgressParts } from "./labels.ts";
import { schema } from "./schema.gen.ts";
import type { JobProgressData, JobProgressProps, JobStatus, JobStep } from "./types.ts";

export type { JobProgressData, JobProgressLabel, JobProgressPart, JobProgressProps, JobStatus, JobStep, JobStepStatus } from "./types.ts";

type Ctx = RenderContext<JobProgressData, never, JobProgressProps>;

/** The card's own state, kept across update(). One per mounted root. */
interface View {
  ctx: Ctx;
  id: string;
  /** When the card first showed the job running, and when it saw it end: for a job that doesn't say. */
  began?: number;
  ended?: number;
  /** The user is asked whether to stop the job. */
  asking: boolean;
  /** In a chat: the steps, or all that failed, are open. */
  stepsOpen?: boolean;
  /** The page of failures that shows in a chat, from 1. */
  failPage?: number;
  /** The page of steps the user turned to in a chat; before that it is the one the job is at. */
  stepPage?: number;
  stepHold?: { height?: number };
  /** The height of a full page of failures. */
  failHold?: { height?: number };
  /** onCancel or onRetryJob is on its way: `run` is this one, so that one the job overtook changes nothing. */
  busy?: "cancel" | "retryJob";
  run?: object;
  error: string | null;
  /** What the user's press made of the job, until the data says something new. */
  override?: { of: string; status: JobStatus };
  /** The last job drawn, to tell what changed. */
  last?: Job;
  said: string;
  /** What had the focus in the card when the user pressed: a busy button is off, which takes the focus away. */
  from?: HTMLElement | null;
  /** The result, or the error, took the focus, which reads it out. */
  focused?: "result" | "error";
  timer?: ReturnType<typeof setInterval>;
  /** False once a redraw or destroy() cleaned up: nothing starts a timer then. */
  live: boolean;
}
const views = new WeakMap<HTMLElement, View>();

/** The most steps and failed items shown; under them is how many there are past that. */
const MAX = 50, MAX_FAILURES = 200;
const str = (v: unknown): string | undefined => (typeof v === "string" && v !== "" ? v : undefined);
const count = (v: unknown): number => (typeof v === "number" && v > 0 && v < Infinity ? v : 0);
const time = (v: unknown): number | undefined => {
  const t = typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : undefined;
};

/** The data with everything wrong dropped. */
function clean(raw: unknown) {
  const d = (raw && typeof raw === "object" ? raw : {}) as Partial<JobProgressData>;
  const ids = new Set<string>();
  const steps: (JobStep & { warn: boolean; failed: number })[] = [];
  for (const s of Array.isArray(d.steps) ? d.steps : []) {
    if (!str(s?.id) || ids.has(s.id)) continue;
    ids.add(s.id);
    const status = ["running", "done", "failed", "skipped"].includes(s.status) ? s.status : "pending", failed = count(s.failed);
    steps.push({ id: s.id, label: str(s.label) ?? s.id, status, detail: str(s.detail), failed, warn: status === "done" && failed > 0 });
  }
  const failures = new Map<string, Required<Pick<FailedItem, "label">> & FailedItem>();
  for (const f of Array.isArray(d.failures) ? d.failures : []) if (str(f?.id) && !failures.has(f.id)) failures.set(f.id, { id: f.id, label: str(f.label) ?? f.id, reason: str(f.reason) });
  const done = count(d.done), href = str(d.link?.href), report = str(d.reportHref);
  return {
    title: str(d.title) ?? "",
    subtitle: str(d.subtitle),
    icon: str(d.icon) as IconName | undefined,
    status: (["done", "partial", "failed", "cancelled"].includes(d.status!) ? d.status : "running") as JobStatus,
    done, total: count(d.total), failed: Math.min(count(d.failed), done),
    unit: str(d.unit), noun: str(d.jobNoun), steps: steps.slice(0, MAX), moreSteps: Math.max(0, steps.length - MAX),
    failures: [...failures.values()].slice(0, MAX_FAILURES), moreFailures: Math.max(0, failures.size - MAX_FAILURES),
    startedAt: time(d.startedAt), finishedAt: time(d.finishedAt),
    eta: typeof d.etaSeconds === "number" && d.etaSeconds >= 0 ? d.etaSeconds : undefined,
    summary: str(d.summary), error: str(d.error), notice: str(d.notice),
    link: href && str(d.link!.label) ? { label: d.link!.label, href: safeUrl(href) } : undefined,
    report: report ? safeUrl(report, true) : null,
    cancelable: typeof d.cancelable === "boolean" ? d.cancelable : undefined,
  };
}
type Job = ReturnType<typeof clean>;

const TONES: Record<JobStatus, [Tone, IconName]> = { running: ["primary", "refresh"], done: ["success", "check"], partial: ["warning", "alert"], failed: ["error", "x"], cancelled: ["neutral", "minus"] };

const runs = (j: Job) => j.status === "running";
/** The data's word on the job: while it stays the same, what the user's press made of the job holds. */
const wordOf = (j: Job) => `${j.status} ${j.startedAt}`;

// ---------- words ----------

/** A label with one of its values in bold. */
function bold(ctx: Ctx, key: string, params: Record<string, string>, strong: string): Child[] {
  const mark = "\u0000";
  const [before, after] = ctx.label(key, { ...params, [strong]: mark }).split(mark);
  return after === undefined ? [ctx.label(key, params)] : [before, h("b", {}, params[strong]), after];
}

/** "42 s", "1 min 12 s", "1 h 4 min". */
function duration(ctx: Ctx, ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000)), m = Math.floor(s / 60), hours = Math.floor(m / 60);
  const n = (v: number) => ctx.format.number(v);
  if (m < 1) return ctx.label("seconds", { s: n(s) });
  if (hours < 1) return s % 60 ? ctx.label("minutesSeconds", { m: n(m), s: n(s % 60) }) : ctx.label("minutes", { m: n(m) });
  return m % 60 ? ctx.label("hoursMinutes", { h: n(hours), m: n(m % 60) }) : ctx.label("hours", { h: n(hours) });
}

function timeLeft(ctx: Ctx, seconds: number): string {
  if (seconds < 45) return ctx.label("underMinuteLeft");
  const m = Math.round(seconds / 60);
  return m < 90 ? ctx.label("minutesLeft", { n: ctx.format.number(m) }) : ctx.label("hoursLeft", { n: ctx.format.number(m / 60, { digits: 1 }) });
}

/** The job's values, as its labels take them. */
function words(ctx: Ctx, j: Job) {
  const unit = j.unit ?? ctx.label("items"), n = (v: number) => ctx.format.number(v);
  return {
    unit, Unit: unit.charAt(0).toLocaleUpperCase() + unit.slice(1), job: j.noun ?? ctx.label("job"),
    done: n(j.status === "partial" ? j.done - j.failed : j.done), total: n(j.total), failed: n(j.failed), n: n(j.failed),
  };
}

const resultTitle = (ctx: Ctx, j: Job) => ctx.label(`result${pascal(j.status)}`, words(ctx, j));
const resultText = (j: Job) => (j.status === "failed" ? j.error ?? j.summary : j.summary);

/** What changed since the last drawing, in words: steps, then the outcome, then a new notice. Never the count. */
function news(ctx: Ctx, was: Job, j: Job, outcome: boolean): string {
  const said: (string | undefined)[] = [];
  j.steps.forEach((s, i) => {
    if (was.steps.find((o) => o.id === s.id)?.status === s.status) return;
    const params = { label: s.label, n: ctx.format.number(s.failed) };
    if (s.status === "running") said.push(ctx.label("saidStep", { n: ctx.format.number(i + 1), total: ctx.format.number(j.steps.length), label: s.label }));
    else if (s.status === "failed") said.push(ctx.label("saidStepFailed", params), s.detail && `${s.detail}.`.replace(/([.!?\u2026])\.$/, "$1"));
    else if (s.status === "skipped") said.push(ctx.label("saidStepSkipped", params));
    else if (s.warn) said.push(ctx.label("saidStepDoneFailed", params));
  });
  if (outcome) said.push(j.title && `${j.title}.`, `${resultTitle(ctx, j)}.`, resultText(j));
  if (runs(j) && j.notice && j.notice !== was.notice) said.push(j.notice);
  return said.filter(Boolean).join(" ");
}

// ---------- what the user does ----------

/** Runs onCancel or onRetryJob (and fires its event) once; busy while its Promise runs, its error on a rejection. */
function press(v: View, kind: "cancel" | "retryJob"): void {
  if (v.busy) return;
  const run = (v.run = {});
  v.busy = kind;
  v.error = null;
  v.from = focusIn(v.ctx.root);
  v.ctx.track(kind === "cancel" ? "stopped" : "retried");
  paint(v);
  const settle = (failure?: unknown) => {
    if (v.run !== run) return; // the job overtook it
    v.run = v.busy = undefined;
    v.asking = false;
    if (failure === undefined) v.override = { of: wordOf(clean(v.ctx.data)), status: kind === "cancel" ? "cancelled" : "running" };
    else {
      const job = clean(v.ctx.data).noun ?? v.ctx.label("job");
      v.error = (failure instanceof Error && failure.message) || (typeof failure === "string" && failure) || v.ctx.label(kind === "cancel" ? "stopError" : "retryError", { job });
      // On the message, not on a button: a key still held down must not press again.
      if (v.from && (focusIn(v.from) || unfocused())) v.focused = "error";
    }
    if (v.live) paint(v);
    // It runs again, and the pressed button is gone: on to the one that stops it, which asks first.
    if (kind === "retryJob" && failure === undefined && v.from && unfocused()) focusOn(v.ctx.root.querySelector<HTMLElement>(".aui-job__cancel"));
    v.from = null;
  };
  try {
    v.ctx.root.dispatchEvent(new CustomEvent(kind === "cancel" ? "aui-cancel" : "aui-retry-job", { bubbles: true, composed: true }));
    const callback = (kind === "cancel" ? v.ctx.props.onCancel : v.ctx.props.onRetryJob) as ((detail?: undefined) => unknown) | undefined;
    const out = typeof callback === "function" ? callback(undefined) : undefined;
    if (out && typeof (out as PromiseLike<unknown>).then === "function") (out as PromiseLike<unknown>).then(() => settle(), (err) => settle(err ?? null));
    else settle();
  } catch (err) {
    settle(err ?? null);
  }
}

/** Enter still held down, after the buttons under it changed, presses nothing. */
const noRepeat = (e: KeyboardEvent) => { if (e.repeat && e.key === "Enter") e.preventDefault(); };

/** Opens the question, or puts it away. The focus goes with it. */
function ask(v: View, asking: boolean): void {
  if (v.busy) return;
  const take = focusIn(v.ctx.root) || unfocused();
  v.asking = asking;
  v.error = null;
  paint(v);
  if (take) focusOn(v.ctx.root.querySelector<HTMLElement>(asking ? ".aui-job__keepGoing" : ".aui-job__cancel"));
}

// ---------- the card ----------

/** The elapsed time, and what is left. Nothing for a finished job whose times nobody knows. */
function clock(v: View, j: Job): Child[] | null {
  const { ctx } = v;
  const start = j.startedAt ?? v.began, end = runs(j) ? Date.now() : j.finishedAt ?? v.ended;
  if (start === undefined || end === undefined) return null;
  const passed = duration(ctx, end - start), seconds = (end - start) / 1000;
  let left: number | undefined;
  if (runs(j) && j.done < j.total) {
    // In the first 3 seconds the pace says little. (With startedAt it is there from the start: what is drawn goes by the data.)
    left = j.eta ?? (j.done && (seconds > 3 || j.startedAt !== undefined) ? ((j.total - j.done) / j.done) * Math.max(3, seconds) : undefined);
  }
  // In a chat only the one that matters: what is left, or how long it took.
  if (ctx.size === "compact") return [h("span", {}, left !== undefined ? timeLeft(ctx, left) : bold(ctx, runs(j) ? "elapsed" : "took", { time: passed }, "time"))];
  return [
    h("span", {}, Icon("clock", 12), h("span", {}, bold(ctx, runs(j) ? "elapsed" : "took", { time: passed }, "time"))),
    left !== undefined && h("span", {}, timeLeft(ctx, left)),
  ];
}

function meter(v: View, j: Job): Child[] {
  const { part, label, format } = v.ctx;
  const w = { ...words(v.ctx, j), done: format.number(j.done) };
  const share = (n: number) => (j.total ? Math.round(Math.min(1, n / j.total) * 10000) / 100 : 0);
  const partial = j.status === "partial" && j.failed > 0;
  const percent = j.status === "done" ? 100 : Math.floor(share(j.done));
  // The percent sign is small, on the side the locale has it. (The marks are the server frame's, around a formatted number.)
  const digits = format.number(percent), sign = format.number(percent, { style: "percent", digits: 0 }).replace(/[\ue000\ue001]/g, "").split(digits.replace(/[\ue000\ue001]/g, ""));
  const says = label("count", w), chat = v.ctx.size === "compact";
  if (chat && j.status === "done") return []; // a receipt
  const times = chat && !runs(j) ? null : clock(v, j); // beside the result
  return [
    (!chat || runs(j) || j.status === "failed") && h("div", { class: part("meter") },
      h("div", { class: "aui-job__main" },
        !chat && h("span", { class: `${part("percent")} aui-num` }, sign[0] && h("small", {}, sign[0]), digits, sign[1] && h("small", {}, sign[1])),
        h("span", { class: `${part("count")} aui-num` }, bold(v.ctx, "count", w, "done"))),
      times && h("div", { class: `${part("time")} aui-num`, "data-aui-clock": "" }, times)),
    h("div", {
      class: part("bar"), role: "progressbar", "aria-labelledby": `${v.id}-title`, "aria-valuemin": 0, "aria-valuemax": j.total, "aria-valuenow": Math.min(j.done, j.total),
      "aria-valuetext": partial ? label("countFailed", { count: says, failed: w.failed }) : says,
    },
      h("span", { class: "aui-job__fill", style: { inlineSize: `${j.status === "done" ? 100 : share(partial ? j.done - j.failed : j.done)}%` } }),
      partial && h("span", { class: "aui-job__fail", style: { inlineSize: `${share(j.failed)}%` } })),
    partial && !chat && h("div", { class: part("key") },
      h("span", {}, h("i", { "aria-hidden": "true" }), label("keyDone", { n: format.number(j.done - j.failed) })),
      h("span", {}, h("i", { class: "aui-job__keyfail", "aria-hidden": "true" }), label("keyFailed", { n: w.failed }))),
  ];
}

function steps(v: View, j: Job): Child {
  const { part, label, format } = v.ctx, chat = v.ctx.size === "compact", long = chat && j.steps.length > 5;
  if (!j.steps.length) return null;
  const row = (s: Job["steps"][number], i: number) => {
    const n = format.number(s.failed);
    const word = s.warn ? label("stepDoneFailed", { n }) : label(`step${pascal(s.status)}`);
    const tag = s.warn ? label("keyFailed", { n }) : s.status === "pending" || s.status === "done" ? null : word;
    const icon = s.warn ? "!" : s.status === "done" ? Icon("check", 12) : s.status === "failed" ? Icon("x", 12) : s.status === "skipped" ? Icon("minus", 12) : null;
    return h("li", { key: s.id, class: part("step"), "data-status": s.warn ? "warn" : s.status, "aria-current": s.status === "running" ? "step" : null },
      h("span", { class: "aui-job__mark", "aria-hidden": "true" }, icon),
      h("div", { class: "aui-job__text" },
        h("span", { class: part("stepLabel") }, h("span", { class: "aui-sr" }, label("step", { n: format.number(i + 1), status: word })), s.label),
        s.detail && h("span", { class: part("stepDetail") }, s.detail)),
      tag && h("span", { class: part("stepTag"), "aria-hidden": "true" }, tag));
  };
  const some = (from: number, to: number) => h("ol", { class: part("steps"), "aria-label": label("steps") }, j.steps.slice(from, to).map((s, i) => row(s, from + i)));
  // In a chat many steps come five on a page. The page is the one the job is at, until the user turns it.
  const here = Math.max(0, j.steps.findIndex((s) => s.status === "running" || s.status === "failed"));
  const list = long
    ? Pages({
      className: "aui-job__pages", label: label("steps"), total: j.steps.length, notShown: j.moreSteps, page: v.stepPage ?? Math.floor(here / PAGE_ROWS) + 1, hold: (v.stepHold ??= {}), locale: v.ctx.locale,
      onPage: (to) => {
        v.stepPage = to;
        paint(v);
      },
      labels: {
        range: (p) => label("range", p), previous: () => label("previous"), next: () => label("next"),
        notShown: (p) => label("notShown", { count: format.number(Number(p.count)) }),
      },
      rows: some,
    })
    : [some(0, j.steps.length), j.moreSteps > 0 && h("p", { class: "aui-more__rest" }, label("notShown", { count: format.number(j.moreSteps) }))];
  // A clean finish folds the steps away; with room, anything that went wrong keeps them in view. A chat has the one it is at.
  if (!chat && j.status !== "done") return list;
  // In a chat a job that finished shows what came of it (and what failed): the steps were for the wait.
  if (chat && (j.status === "done" || j.status === "partial")) return null;
  const at = j.steps.findIndex((s) => s.status === (runs(j) ? "running" : "failed") || (!runs(j) && s.warn)), now = j.status !== "done" && j.steps[at];
  // What is open on the page counts: the toggle event comes a moment after the click, and an update may be in between.
  v.stepsOpen = v.ctx.root.querySelector<HTMLDetailsElement>(".aui-job__fold")?.open ?? v.stepsOpen;
  return h("details", {
    class: "aui-job__fold", open: v.stepsOpen,
    ontoggle: (e: Event) => {
      const el = e.currentTarget as HTMLDetailsElement;
      if (el.open !== !!v.stepsOpen) paint(v);
    },
  },
    h("summary", { ...control("input", "steps"), class: part("toggle") }, now
      ? [h("span", { class: "aui-job__mark", "data-status": now.warn ? "warn" : now.status, "aria-hidden": "true" }, now.warn ? "!" : now.status === "failed" && Icon("x", 12)),
        // A job that ended went past a step with failures: it is named, and isn't where the job is.
        h("span", { class: "aui-job__now" }, !runs(j) && now.warn ? now.label : label("stepNow", { n: format.number(at + 1), total: format.number(j.steps.length + j.moreSteps), label: now.label })),
        !runs(j) && now.warn && h("span", { class: "aui-job__stepTag" }, label("keyFailed", { n: format.number(now.failed) })),
        h("span", { class: "aui-job__show" }, label(v.stepsOpen ? "closeSteps" : "openSteps"))]
      : [Icon("chevron", 12), label("showSteps", { n: format.number(j.steps.length + j.moreSteps) })]), list);
}

/** What failed, and why. */
function failures(v: View, j: Job): Child {
  const { part, label, format, size } = v.ctx;
  if (!j.failures.length || (j.status !== "partial" && j.status !== "failed")) return null;
  return Pages({
    className: "aui-job__failures", label: label("failures"), total: j.failures.length, notShown: j.moreFailures, all: size === "full", page: v.failPage ?? 1, hold: (v.failHold ??= {}), locale: v.ctx.locale,
    onPage: (to) => {
      v.failPage = to;
      paint(v);
    },
    labels: {
      range: (p) => label("range", p), previous: () => label("previous"), next: () => label("next"),
      notShown: (p) => label("notShown", { count: format.number(Number(p.count)) }),
    },
    rows: (from, to) => h("ul", { "aria-label": label("failures") }, j.failures.slice(from, to).map((f) => h("li", { key: f.id, class: part("failure") },
      Icon("alert", 14), h("span", {}, f.label), f.reason && h("small", {}, f.reason)))),
  });
}

/** Why stopping or retrying failed. In the card before there is an error, so a screen reader reads it when it comes (or the focus does). */
const errorBox = (v: View): HTMLElement => h("p", {
  class: v.ctx.part("error"), role: "alert", hidden: !v.error, tabindex: v.focused === "error" && "-1", "aria-live": v.focused === "error" && "off",
}, v.error);

function link(v: View, j: Job, button: boolean): Child {
  const href = j.link?.href;
  return href != null && h("a", {
    ...control("leave", "done-link"),
    class: [button && "aui-btn aui-btn--primary", v.ctx.part("link")], href,
    onclick: (e: Event) => {
      v.ctx.track("link_clicked");
      if (!v.ctx.emit("linkClick", { href })) e.preventDefault();
    },
  }, j.link!.label, Icon("arrowRight", button ? 15 : 14));
}

function result(v: View, j: Job): Child {
  if (runs(j)) return null;
  const { part } = v.ctx;
  const [tone, icon] = TONES[j.status];
  const text = resultText(j);
  if (v.ctx.size === "compact") {
    const times = clock(v, j);
    return [
      h("div", { class: "aui-job__line" },
        h("span", { class: part("resultTitle") }, resultTitle(v.ctx, j)),
        times && h("span", { class: `${part("time")} aui-num`, "data-aui-clock": "" }, times)),
      text && h("p", { class: part("resultText") }, text),
      (j.status === "partial" || j.status === "done") && link(v, j, false),
      errorBox(v),
    ];
  }
  return h("div", { class: part("result"), "data-tone": tone, tabindex: v.focused === "result" && "-1" },
    h("span", { class: "aui-job__chip", "aria-hidden": "true" }, Icon(icon, 16)),
    h("div", { class: "aui-job__text" },
      h("p", { class: part("resultTitle") }, resultTitle(v.ctx, j)),
      text && h("p", { class: part("resultText") }, text),
      j.status === "partial" && link(v, j, false), // here, so the buttons below are about what failed
      errorBox(v)));
}

function actions(v: View, j: Job): Child {
  const { part, label, props } = v.ctx;
  const w = words(v.ctx, j);
  if (runs(j)) {
    const stopping = v.busy === "cancel";
    if (v.asking) {
      return h("div", {
        key: "ask", class: `${part("actions")} aui-job__ask`, role: "group", "aria-labelledby": `${v.id}-ask`,
        onkeydown: (e: KeyboardEvent) => {
          noRepeat(e);
          if (e.key !== "Escape") return;
          e.stopPropagation();
          ask(v, false);
        },
      },
        h("p", { class: part("question"), id: `${v.id}-ask` }, h("b", {}, label("stopTitle", w)), h("span", {}, label("stopText", w))),
        h("button", { ...control("input", "keep-going"), class: `aui-btn aui-btn--ghost ${part("keepGoing")}`, type: "button", disabled: stopping, onclick: () => ask(v, false) }, label("keepGoing")),
        h("button", { ...control("commit", "stop"), class: `aui-btn aui-btn--danger ${part("stop")}`, type: "button", disabled: stopping, "aria-busy": stopping ? "true" : null, onclick: () => press(v, "cancel") },
          stopping ? [Spinner(), label("stopping")] : [Icon("x", 15), label("stop", w)]));
    }
    return h("div", { key: "run", class: part("actions"), onkeydown: noRepeat },
      errorBox(v),
      h("span", { class: part("hint") }, Icon("info", 13), h("span", {}, label("background"))),
      (j.cancelable ?? typeof props.onCancel === "function") && h("button", { ...control("input", "cancel"), class: `aui-btn aui-btn--ghost ${part("cancel")}`, type: "button", onclick: () => ask(v, true) }, label("cancel", w)));
  }
  const partial = j.status === "partial", bad = partial || j.status === "failed", retrying = v.busy === "retryJob", report = j.report;
  const buttons = [
    bad && report != null && h("a", {
      ...control("leave", "download-report"),
      class: `aui-btn aui-btn--ghost ${part("download")}`, href: report, download: "",
      onclick: (e: Event) => {
        v.ctx.track("report_downloaded");
        if (!v.ctx.emit("download", { href: report })) e.preventDefault();
      },
    }, Icon("doc", 15), label("download")),
    j.status === "done" && v.ctx.size === "full" && link(v, j, true),
    (partial ? j.failed > 0 : bad) && typeof props.onRetryJob === "function" && h("button", {
      ...control("commit", "retry-failed"),
      class: `aui-btn aui-btn--primary ${part("retry")}`, type: "button", disabled: retrying, "aria-busy": retrying ? "true" : null, onclick: () => press(v, "retryJob"),
    }, retrying ? [Spinner(), label("retryingJob")] : [Icon("refresh", 15), label(partial ? "retryItems" : "retryJob", w)]),
  ].filter(Boolean) as Child[];
  return buttons.length > 0 && h("div", { key: "end", class: `${part("actions")} aui-job__end`, "data-pair": buttons.length > 1, onkeydown: noRepeat }, buttons);
}

const skeleton = (chat: boolean) => chat ? h("div", {},
  h("div", { class: "aui-job__meter" }, bone("120px", "10px"), bone("84px", "10px", { i: 1 })),
  h("div", { class: "aui-job__sk-bar" }, bone("100%", "6px", { i: 2 })),
  h("div", { class: "aui-job__sk-step" }, bone("16px", "16px", { cls: "aui-bone--round", i: 3 }), bone("46%", "10px", { i: 3 })))
  : h("div", {},
  h("div", { class: "aui-job__meter" }, h("div", { class: "aui-job__main" }, bone("58px", "26px"), bone("110px", "10px", { i: 1 })), bone("84px", "10px", { i: 2 })),
  h("div", { class: "aui-job__sk-bar" }, bone("100%", "8px", { i: 3 })),
  h("div", { class: "aui-job__sk-steps" }, [52, 38, 60, 44].map((w, i) => h("div", { class: "aui-job__sk-step" }, bone("20px", "20px", { cls: "aui-bone--round", i: i + 4 }), bone(`${w}%`, "10px", { i: i + 4 })))));

function paint(v: View): void {
  const { ctx } = v;
  const { part, label } = ctx;
  clearInterval(v.timer);
  const j = clean(ctx.data);
  if (ctx.view !== "ready") return renderState(ctx, { title: j.title || undefined, subtitle: j.subtitle, skeleton: () => skeleton(ctx.size === "compact") });

  const word = wordOf(j);
  if (v.override && v.override.of !== word) v.override = undefined;
  if (v.override) j.status = v.override.status;
  const was = v.last, ending = !!was && runs(was) && !runs(j);
  // The button the focus was on goes away as the job ends: the focus goes to the result, never to another button.
  const take = ending && (!!focusIn(ctx.root)?.closest(".aui-job__actions") || (!!v.from && unfocused()));
  if (was && was.status !== j.status) {
    v.asking = false;
    v.error = null;
    v.run = v.busy = undefined;
  }
  if (runs(j)) {
    v.began ??= Date.now();
    v.ended = undefined;
  } else if (ending) v.ended = Date.now();
  if (take) v.focused = "result";
  else if (runs(j) ? v.focused === "result" : v.focused === "error" && !v.error) v.focused = undefined;
  // Only what is new is said: the same words stay as they are, and aren't read again.
  const fresh = was && news(ctx, was, j, was.status !== j.status && !runs(j) && !take);
  if (fresh) v.said = fresh;
  v.last = j;

  const notice = runs(j) && j.notice && h("p", { class: part("notice") }, Icon("alert", 14), h("span", {}, j.notice));
  ctx.root.setAttribute("data-status", j.status);
  const heading = [
    h("h3", { class: `aui-card__title ${part("title")}`, id: `${v.id}-title` }, j.title),
    j.subtitle && h("p", { class: `aui-card__sub ${part("subtitle")}` }, j.subtitle),
  ];
  const spoken = h("span", { class: "aui-sr", role: "status", "aria-live": "polite" }, v.said);
  const [tone, icon] = TONES[j.status];
  const card = ctx.size === "compact"
    ? h("section", { class: `aui-card ${part("card")}`, "aria-labelledby": `${v.id}-title` },
      runs(j) ? h("header", { class: part("header") }, heading)
        : h("header", { key: "end", class: `${part("header")} ${part("result")}`, "data-tone": tone, tabindex: v.focused === "result" && "-1" },
          h("span", { class: "aui-job__chip", "aria-hidden": "true" }, Icon(icon, 14)),
          h("div", { class: "aui-job__text" }, heading, result(v, j))),
      meter(v, j),
      notice,
      failures(v, j),
      steps(v, j),
      actions(v, j),
      spoken)
    : h("section", { class: `aui-card ${part("card")}`, "aria-labelledby": `${v.id}-title` },
      h("header", { class: `aui-card__head ${part("header")}` },
        j.icon && h("span", { class: `aui-card__chip ${part("icon")}`, "aria-hidden": "true" }, Icon(j.icon, 18)),
        h("div", { class: "aui-card__heading" }, heading),
        Badge({ label: label(j.status), tone, className: part("badge") })),
      meter(v, j),
      notice,
      steps(v, j),
      result(v, j),
      failures(v, j),
      actions(v, j),
      spoken);
  patch(ctx.root, card);
  // A short last page is as tall as a full one, so the buttons under it stay where they are.
  for (const [sel, hold] of [[".aui-job__failures", v.failHold], [".aui-job__pages", v.stepHold]] as const) {
    const pages = ctx.root.querySelector(sel);
    if (pages && hold) keepPageHeight(pages, hold);
  }
  const focus = take ? ".aui-job__result" : v.focused === "error" && v.from ? ".aui-job__error" : null;
  if (focus) focusOn(ctx.root.querySelector<HTMLElement>(focus));
  if (!runs(j) || !v.live) return;
  v.timer = setInterval(() => {
    const el = ctx.root.querySelector(".aui-job__time");
    if (el && ctx.root.isConnected) patch(el, clock(v, j));
    else clearInterval(v.timer); // taken off the page without destroy()
  }, 1000);
}

/** For the agent: how far, at which step, what failed. Never the clock, which would be news every second. */
function describe(ctx: Ctx): Partial<ScreenState> {
  if (ctx.view !== "ready") return {};
  const j = clean(ctx.data), v = views.get(ctx.root), n = (x: number) => ctx.format.number(x);
  if (v?.override && v.override.of === wordOf(j)) j.status = v.override.status;
  const unit = j.unit ?? "items", good = j.status === "partial" ? j.done - j.failed : j.done, at = j.steps.findIndex((s) => s.status === "running");
  const far = `${n(good)} of ${n(j.total)} ${unit}`, why = resultText(j), of = j.title ? `"${j.title}"` : "The job";
  const text = {
    running: `${of} is running: ${far}${at < 0 ? "" : `, at step ${n(at + 1)} of ${n(j.steps.length + j.moreSteps)} (${j.steps[at]!.label})`}.${j.notice ? ` It says: ${j.notice}` : ""}${v?.asking ? " The user is asked whether to stop it." : ""}`,
    done: `${of} is done: ${far}.`,
    partial: `${of} ended partly: ${far} done, ${n(j.failed)} failed.`,
    failed: `${of} failed at ${far}${why ? `: ${why}` : "."}`,
    cancelled: `${of} was stopped at ${far}.`,
  }[j.status];
  const bad = j.status === "partial" || j.status === "failed";
  return {
    phase: j.status !== "running" ? j.status : v?.busy ? "busy" : "ready", text,
    shown: {
      status: j.status, done: good, total: j.total, failed: j.failed || undefined, step: runs(j) ? j.steps[at]?.id : undefined,
      failures: bad && j.failures.length ? j.failures : undefined,
    },
  };
}

export const JobProgress = /* @__PURE__ */ defineComponent<JobProgressData, never, JobProgressProps>({
  name: "JobProgress",
  tag: "aui-job-progress",
  block: "job",
  kind: "read-only",
  meta: {
    title: "Job progress",
    whenToUse: "The agent started a job that takes more than a few seconds and runs on its own: an import, an export, a sync, a bulk update. The user watches it move, stops it, and acts on what failed.",
    whenNotToUse: "A change that finishes in a second or two (do it, then show the result). A yes or no before the job starts (Confirm first). Setup steps the user does by hand (OnboardingCanvas). A job whose result the agent must read before it answers (wait for it instead).",
    mobile: "variant",
  },
  parts: jobProgressParts,
  labels: jobProgressLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    cancel: { detail: "undefined", doc: "The user stopped the job (after the question in the card). Stop it in the callback; return a Promise to keep the card busy until it settles (a rejection keeps the job running and shows its message). Listening to the event instead: set data.cancelable." },
    retryJob: { detail: "undefined", doc: "The user asked to run again what failed. The button is there only with the callback; a returned Promise keeps it busy the same way. The new progress comes through the data." },
    download: { detail: "{ href: string }", cancelable: true, doc: "The error report was clicked. Prevent it (return false) to download the file yourself." },
    linkClick: { detail: "{ href: string }", cancelable: true, doc: "The result's link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The card was first shown with its job." },
    stopped: { doc: "The user stopped the job: they answered yes to the question. It may still fail to stop.", perAttempt: true },
    retried: { doc: "The user asked to run again what failed.", perAttempt: true },
    report_downloaded: { doc: "The user clicked the error report (also when your onDownload handles it)." },
    link_clicked: { doc: "The user clicked the result's link (also when your onLinkClick handles it)." },
  },
  describe,
  reports: [{ from: "onReady", means: "displayed", result: "The job's card was shown; the agent doesn't wait for the job to end." }],
  render(ctx) {
    let v = views.get(ctx.root);
    if (!v) views.set(ctx.root, (v = { ctx, id: uid("aui-job"), asking: false, error: null, said: "", live: true }));
    const view = v;
    view.ctx = ctx;
    view.live = true;
    paint(view);
    return () => {
      view.live = false;
      clearInterval(view.timer);
    };
  },
}, schema);
