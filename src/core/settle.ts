// How a card that waits for the user asks and settles (internal: every input card, and the canvases that submit).
// onSubmit and onCancel run once and may return a Promise; the card is busy until it settles. Then it says what it was told,
// never more: done, partly done (which rows, and why), not confirmed (sent, and no answer: it may have happened, so there is
// no second try before a check) or failed (the card stays open with everything in it). An answer the app saved
// (props.answer) wins over all of it.
import { control } from "./control.ts";
import { DEV, warn } from "./dev.ts";
import { h, patch, safeUrl, type Child } from "./dom.ts";
import { fire, reasonOf } from "./fire.ts";
import { focusIn, focusOn, unfocused } from "./focus.ts";
import { tellAnswer } from "./screen.ts";
import type { FailedItem, RenderContext } from "./types.ts";
import { Icon } from "../primitives/Icon.ts";
import { Pages } from "../primitives/Pages.ts";
import { Receipt } from "../primitives/Receipt.ts";
import { Spinner } from "../primitives/Spinner.ts";

/** Replaced by the app's bundler; see dev.ts. */
declare const process: { env: Record<string, string | undefined> };

type AnyCtx = RenderContext<any, any, any>;
/** idle: asking. partial and unknown wait for the user too; checking: onCheck runs. */
export type Phase = "idle" | "busy" | "cancelling" | "partial" | "unknown" | "checking" | "done" | "cancelled";
/** The saved answer of a card the user cancelled (Picker, Comparison). */
export interface CancelledAnswer { cancelled: true }

/** The asking card's own state, kept across redraws and update(). One per mounted root. R: what onSubmit gets. */
export interface Asking<C extends AnyCtx = AnyCtx, R = any> {
  ctx: C;
  /** Prefix of the card's ids. */
  id: string;
  phase: Phase;
  /** What was sent, or is on its way. */
  result?: R;
  /** What the last try sent: after "partly done" only the rows that were left. A check is about this one. */
  sent?: unknown;
  error: string | null;
  /** What the app said about single fields, by field id. */
  fields: Record<string, string>;
  /** The app's own words about the outcome. */
  message?: string;
  /** Partly done: how many of all, and the ones that failed. Stays after the user leaves them out. */
  partial?: { done: number; total: number; failed: FailedItem[] };
  /** Not confirmed: the app checked, and still doesn't know. */
  still?: boolean;
  /** Where onSubmit said the saved record is ({ url }). */
  url: string | null;
  /** When the card was answered: a double-click's second click can land on the receipt's link. */
  settledAt: number;
  /** The last draw showed the app's saved answer. */
  answered: boolean;
  /** An agent in the browser pressed the button (webmcp.ts), not the user. */
  byAgent?: boolean;
  /** What had the focus when the user answered: a busy card is off, which takes the focus away. */
  from: HTMLElement | null;
  /** The message or the answer's line took the focus, which reads it out: its live region is off, or it would be read twice. */
  focused: boolean;
  warned: string[];
  /** The saved answer this card took over ("not confirmed", "partly done"), so it does that once. */
  restored?: string;
}

export const asking = <C extends AnyCtx, R = any>(ctx: C, id: string): Asking<C, R> =>
  ({ ctx, id, phase: "idle", error: null, fields: {}, url: null, settledAt: 0, answered: false, from: null, focused: false, warned: [] });

/** A click on the receipt's link this soon after the answer is the tail of a double-click. */
const DOUBLE_CLICK_MS = 500;
/** The rows drawn of the ones that failed. All of them are counted, told to the agent and sent again. */
const MAX_ROWS = 50;
const thenable = (v: unknown): v is PromiseLike<unknown> => !!v && typeof (v as PromiseLike<unknown>).then === "function";
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);

/** A saved answer that isn't a success: "unknown", "failed", or "partial" with something missing. The card takes it over, and the user goes on from there. */
export const unsettled = (answer: unknown): boolean => {
  const { status, ...rest } = (answer ?? {}) as Counts & { status?: unknown };
  return status === "unknown" || status === "failed" || (status === "partial" && partly(rest).phase !== undefined);
};
/** The app's saved answer ({ approved } for a form), as the phase it draws; anything else is no answer. */
export const savedPhase = (answer: unknown): "done" | "cancelled" | undefined => {
  const ok = (answer as { approved?: unknown } | null | undefined)?.approved;
  return typeof ok !== "boolean" || unsettled(answer) ? undefined : ok ? "done" : "cancelled";
};
export const isCancelled = (answer: unknown): boolean => (answer as Partial<CancelledAnswer> | null | undefined)?.cancelled === true;

/** At the start of each render of a card: the newest context, and whether the app's saved answer is one (`known`). */
export function checkAnswer(v: Asking, known: boolean, name: string, shape: string): void {
  if (known && !v.answered) v.settledAt = Date.now(); // the receipt takes the buttons' place, maybe in the middle of a double-click
  v.answered = known;
  tell(v);
  const { answer } = v.ctx.props as { answer?: unknown };
  if (known) v.message = str((answer as { message?: unknown } | null)?.message) ?? v.message;
  else if (unsettled(answer)) return restore(v, answer as Saved);
  if (DEV) if (process.env.NODE_ENV !== "production") {
    if (known || answer === undefined) return;
    let text: string;
    try { text = JSON.stringify(answer); } catch { text = String(answer); }
    if (v.warned.includes(text)) return;
    v.warned.push(text);
    warn(`${name}: answer is not ${shape}, so the card asks again.`);
  }
}
interface Counts { done?: unknown; total?: unknown; failed?: unknown }
interface Saved extends Counts { status: "unknown" | "partial" | "failed"; message?: unknown; fields?: unknown }
/** How many of how many: of all, also after a second try of some. Never more done than the ones that failed leave. */
function counts(out: Counts, failed: FailedItem[], before?: Asking["partial"]): Asking["partial"] {
  const whole = (n: unknown) => (Number.isFinite(n) ? Math.max(0, Math.floor(n as number)) : 0);
  const total = Math.max(before?.total ?? whole(out.total), failed.length);
  return { done: Math.min((before?.done ?? 0) + whole(out.done), total - failed.length), total, failed };
}

/**
 * What "partial" comes to. partial: with the rows that failed, the user can try those again. done: the app didn't say which,
 * so the card closes with the numbers. unknown: not even numbers. No phase: nothing is missing, so it is simply done.
 */
function partly(out: Counts, before?: Asking["partial"]): { phase?: "partial" | "done" | "unknown"; partial?: Asking["partial"] } {
  const failed = failedItems(out.failed), partial = counts(out, failed, before)!;
  if (failed.length) return { phase: "partial", partial };
  if (!partial.total) return { phase: "unknown" };
  return partial.done < partial.total ? { phase: "done", partial } : {};
}

/** Takes over a saved answer that isn't settled, once. */
function restore(v: Asking, answer: Saved): void {
  let key: string;
  try { key = JSON.stringify(answer); } catch { key = answer.status; }
  if (v.restored === key) return;
  v.restored = key;
  const { status, message, done, total, failed, fields, ...result } = answer;
  v.result = result;
  v.sent = undefined;
  v.message = str(message);
  const some = status === "partial" ? partly({ done, total, failed }) : {};
  v.partial = some.partial;
  v.phase = status === "failed" ? "idle" : some.phase ?? "unknown";
  v.error = status === "failed" ? v.message ?? v.ctx.label("failed") : null;
  v.fields = status === "failed" ? messages(fields) : {};
}

/** What the agent is told about the answer (screen.ts). */
const tell = (v: Asking): void => tellAnswer(v.ctx.root, () => {
  const { answer } = v.ctx.props as { answer?: unknown };
  const { phase, error, partial } = v;
  return {
    error, partial, byAgent: v.byAgent,
    phase: v.answered ? savedPhase(answer) ?? (isCancelled(answer) ? "cancelled" : "done")
      : phase === "idle" ? (error ? "failed" : "ready")
        : phase === "cancelling" ? "busy" : phase === "checking" ? "unknown" : phase === "done" && partial ? "partial" : phase,
  };
});

/** The same for a form: its answer is { approved, values }. */
export function listen<C extends AnyCtx>(v: Asking<C>, ctx: C, name: string): void {
  v.ctx = ctx;
  checkAnswer(v, !!savedPhase((ctx.props as { answer?: unknown }).answer), name, "{ approved: boolean, values }");
}

const messages = (raw: unknown): Record<string, string> =>
  raw && typeof raw === "object" ? Object.fromEntries(Object.entries(raw).filter(([, m]) => !!str(m))) as Record<string, string> : {};
const failedItems = (raw: unknown): FailedItem[] => (Array.isArray(raw) ? raw : [])
  .filter((x) => !!str(x?.id) || Number.isFinite(x?.id))
  .map((x) => ({ id: String(x.id), label: str(x.label), reason: str(x.reason) }));

/** Runs onSubmit(detail) or onCancel() once. paint: draws the card again. */
export function settle(v: Asking, kind: "submit" | "cancel", paint: () => void, detail?: unknown): void {
  if (kind === "submit") v.result = detail;
  v.partial = undefined;
  run(v, kind, paint, detail);
}

function run(v: Asking, kind: "submit" | "cancel" | "check", paint: () => void, detail?: unknown): void {
  const before = v.partial;
  if (kind === "submit") v.sent = detail;
  tell(v);
  v.phase = kind === "submit" ? "busy" : kind === "cancel" ? "cancelling" : "checking";
  v.error = null;
  v.fields = {};
  // Safari doesn't focus a button the user clicks: nothing has the focus then, so it can go on in the card.
  v.from = focusIn(v.ctx.root) ?? (unfocused() ? v.ctx.root : null);
  paint();

  /** The card is in front of the user again. The focus goes to what it says, never back on a button: a held key must not submit. */
  const ask = (phase: Phase) => {
    v.phase = phase;
    v.focused = !!v.from && (!!focusIn(v.from) || unfocused());
    v.from = null;
    paint();
    if (v.focused) focusOn(["[data-field-error]", "[data-error]:not([hidden])", "[tabindex='-1']"].map((s) => v.ctx.root.querySelector<HTMLElement>(s)).find(Boolean));
  };
  const track = (name: string) => { if (!v.answered) v.ctx.track(name); };
  const unknown = (message?: string) => {
    v.still = kind === "check";
    v.message = message;
    ask("unknown");
    if (kind !== "check") track("unconfirmed");
  };
  const fail = (err: unknown, fields?: unknown, message?: string) => {
    if (kind !== "cancel" && (err as Error | null)?.name === "TimeoutError") return unknown();
    if (kind === "check" && err) return unknown(); // the check itself failed: nothing is known yet
    v.error = message ?? reasonOf(err, v.ctx.label("failed"));
    v.fields = messages(fields ?? (err as { fields?: unknown } | null)?.fields);
    if (!before) v.byAgent = false; // the next try is the user's, unless the agent presses again
    v.partial = before; // a second try of some of them: the list, and what is already done, stay
    ask(before ? "partial" : "idle");
    // Not why: the reason can hold personal data. Answered by the app meanwhile: nothing failed for the user.
    if (kind !== "cancel") track("failed");
  };
  const done = (res: unknown) => {
    if (kind === "cancel") v.phase = "cancelled";
    else {
      const out = (res && typeof res === "object" ? res : {}) as Partial<Record<"status" | "message" | "url" | "done" | "total" | "failed" | "fields", unknown>>;
      const message = str(out.message);
      if (out.status === "failed") return fail(null, out.fields, message);
      if (out.status === "unknown" || (kind === "check" && !res)) return unknown(message);
      const some = out.status === "partial" ? partly(out, before) : {};
      if (some.phase === "unknown") return unknown(message);
      v.message = message;
      v.partial = some.partial;
      if (v.partial) {
        if (some.phase === "partial") ask("partial");
        track("partial");
        if (some.phase === "partial") return;
      }
      v.url = str(out.url) ? safeUrl(out.url as string) : null;
      v.phase = "done";
    }
    v.settledAt = Date.now();
    paint();
  };

  let out: unknown;
  try {
    out = fire(v.ctx, kind, detail);
  } catch (err) {
    return fail(err);
  }
  if (thenable(out)) out.then(done, fail);
  else done(out);
}

/**
 * Draws "partly done" and "not confirmed", or returns false for the card to draw itself. retry: what onSubmit gets for a
 * second try of these ids; default what was sent, with { retry: true, only: ids }.
 */
export function drawOutcome(v: Asking, paint: () => void, retry: (ids: string[]) => unknown = (only) => ({ ...v.result, retry: true, only })): boolean {
  const { label, root, props } = v.ctx;
  const closed = v.phase === "done" && !!v.partial;
  const again = v.phase === "busy" && !!v.partial;
  if (v.answered || !(v.phase === "unknown" || v.phase === "checking" || v.phase === "partial" || closed || again)) return false;
  const take = closed && (!!focusIn(root) || (!!v.from && unfocused()));
  if (closed) {
    v.from = null;
    v.focused = take;
  }
  const busy = again || v.phase === "checking";
  const button = (name: Record<string, string>, text: string, look: string, onclick: () => void, working?: string) => h("button", {
    ...name,
    class: `aui-btn aui-btn--${look}`, type: "button", disabled: busy, "aria-busy": working && "true", onclick,
  }, working ? [Spinner(), working] : text);

  // A second try of some rows that got no answer is "not confirmed" too: the list comes back when the check says it didn't happen.
  if (!v.partial || v.phase === "unknown" || v.phase === "checking") {
    const check = typeof (props as { onCheck?: unknown }).onCheck === "function";
    patch(root, Receipt({
      status: "unknown", title: label("unknownTitle"), text: v.message ?? label(v.still ? "stillUnknown" : "unknownText"), focused: v.focused,
      actions: check && button(control("input", "check"), label("check"), "primary", () => { if (v.phase === "unknown") run(v, "check", paint, v.sent ?? v.result); }, busy ? label("checking") : undefined),
    }));
    return true;
  }

  const { done, total, failed } = v.partial, n = failed.length || total - done;
  patch(root, Receipt({
    status: "partial", title: label("partialTitle", { done, total }), focused: v.focused,
    text: v.message ?? label(closed && failed.length ? "leftOut" : "partialText", { count: n }),
    actions: !closed && [
      Pages({
        className: "aui-outcome__pages", label: label("partialTitle", { done, total }), total: Math.min(failed.length, MAX_ROWS), notShown: Math.max(0, n - MAX_ROWS), locale: v.ctx.locale,
        labels: { range: (p) => label("range", p), previous: () => label("previous"), next: () => label("next"), notShown: (p) => label("moreFailed", p) },
        rows: (from, to) => h("ul", { class: "aui-outcome__list" }, failed.slice(from, to).map((f) => h("li", { key: f.id, class: "aui-outcome__row" },
          h("span", {}, f.label ?? f.id), f.reason && h("small", {}, f.reason)))),
      }),
      errorBox(v),
      h("div", { class: "aui-outcome__actions" },
        button(control("input", "leave-out"), label("leaveOut", { count: n }), "ghost", () => {
          if (v.phase !== "partial") return;
          v.from = focusIn(root);
          v.error = null;
          v.phase = "done";
          v.settledAt = Date.now();
          paint();
        }),
        button(control("commit", "retry-failed"), label("tryThese", { count: n }), "primary", () => {
          if (v.phase !== "partial") return;
          v.byAgent = false; // this one is the user's
          run(v, "submit", paint, retry(failed.map((f) => f.id)));
        }, again ? label("tryingThese") : undefined)),
    ],
  }));
  if (take && !focusIn(root)) focusOn(root.querySelector<HTMLElement>("[tabindex]"));
  return true;
}

/** Why the callback failed. In the card before there is an error, so a screen reader reads it when it comes (or the focus does). */
export const errorBox = (v: Asking): HTMLElement =>
  h("div", {
    class: `aui-failed ${v.ctx.part("error")}`, role: "alert", hidden: !v.error, "data-error": "", tabindex: v.focused && "-1", "aria-live": v.focused && "off",
  }, v.error && [Icon("alert", 16), h("span", {}, v.error)]);

/** The Cancel button: busy while onCancel runs. */
export const cancelButton = (v: Asking, text: string, cancel: () => void): HTMLElement => {
  const cancelling = v.phase === "cancelling";
  return h("button", {
    ...control("input", "cancel"),
    class: `aui-btn aui-btn--ghost ${v.ctx.part("cancel")}`, type: "button", disabled: v.phase !== "idle",
    "aria-busy": cancelling ? "true" : null, onclick: () => { if (v.phase === "idle") cancel(); },
  }, cancelling ? [Spinner(), v.ctx.label("cancelling")] : text);
};

/** The card after the answer: role status, or the focus when the user's was in the card. `body` is drawn inside. */
export function drawSettled(v: Asking, phase: "done" | "cancelled", body: () => Child, cls = ""): void {
  const { root, part } = v.ctx;
  const take = !!focusIn(root) || (!!v.from && unfocused());
  v.from = null;
  if (take || v.error) v.focused = take;
  v.error = null;
  patch(root, h("section", { class: `aui-card ${cls} ${part("card")}`.replace("  ", " "), "data-phase": phase },
    h("div", { class: `${cls && `${cls}__line `}${part(phase)}`, role: "status", tabindex: v.focused && "-1", "aria-live": v.focused && "off" }, body())));
  if (take && !focusIn(root)) focusOn(root.querySelector<HTMLElement>("[tabindex]"));
}

/**
 * The same as one compact line for a choice: `line` is what it says, its words and what stands at the end, or for a
 * cancelled card its text.
 */
export const drawAnswer = (v: Asking, phase: "done" | "cancelled", line: { text: Child; end?: Child }): void => drawSettled(v, phase, () => (phase === "done"
  ? [h("span", { class: "aui-card__chip aui-choice__ok", "aria-hidden": "true" }, Icon("check", 16)), h("div", { class: "aui-choice__text" }, line.text), line.end]
  : [h("span", { class: "aui-choice__off", "aria-hidden": "true" }, Icon("x", 14)), h("span", {}, line.text)]), "aui-choice");

/** The receipt's link, if there is one that is safe to follow. The second click of a double-click on Submit isn't followed. */
export const receiptLink = (v: Asking, href: string | null | undefined, text: string, look = "link"): Child =>
  href && h("a", {
    ...control("leave", "done-link"),
    class: `aui-btn aui-btn--${look} ${v.ctx.part("link")}`, href, target: "_top",
    onclick: (e: MouseEvent) => { if (e.detail > 1 || Date.now() - v.settledAt < DOUBLE_CLICK_MS) e.preventDefault(); },
  }, text, Icon("external", 14));
