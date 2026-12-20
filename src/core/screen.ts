// What a component tells its host about the screen, so the agent knows it too: handle.screen(), onScreenChange and
// aui-screen-change. A component adds its own with `describe`; the phase and a plain sentence come from here.
import { DEV, warn } from "./dev.ts";
import type { ComponentDef, FailedItem, RenderContext, ScreenState } from "./types.ts";

/** Replaced by the app's bundler; see dev.ts. */
declare const process: { env: Record<string, string | undefined> };

/** Where a card the user answers is (settle.ts): its phase, and what there is to say about it. */
export interface AnswerState {
  phase: ScreenState["phase"];
  error?: string | null;
  partial?: { done: number; total: number; failed: FailedItem[] };
  byAgent?: boolean;
}
/** Who answered a card, for the agent of the app: its user, or another agent that is allowed to (WebMCP). */
export const who = (v: { byAgent?: boolean }): string => (v.byAgent ? "An agent in the browser" : "The user");
const answers = new WeakMap<HTMLElement, () => AnswerState>();
export const tellAnswer = (root: HTMLElement, read: () => AnswerState): void => void answers.set(root, read);

const MAX_ITEMS = 50, MAX_DEPTH = 6, MAX_NAMES = 10;
/** Plain values only, and no list that makes the agent's message long. */
function short(v: unknown, depth = 0): unknown {
  if (!v || typeof v !== "object") return v;
  if (depth >= MAX_DEPTH) return undefined;
  if (Array.isArray(v)) return v.slice(0, MAX_ITEMS).map((x) => short(x, depth + 1));
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, short(x, depth + 1)]).filter(([, x]) => x !== undefined));
}
const filled = (v: unknown) => v != null && (typeof v !== "object" || Object.keys(v).length > 0);

/** The plain sentence of each phase. English: it is for the agent, not for the user. */
function sentence(name: string, { phase, error, partial, byAgent }: AnswerState): string {
  switch (phase) {
    case "loading": return `${name} is loading.`;
    case "empty": return `${name} has nothing to show.`;
    case "error": return `${name} couldn't load.`;
    case "busy": return `${who({ byAgent })} answered ${name} and it is being sent.`;
    case "done": return `${who({ byAgent })} answered ${name}.`;
    case "cancelled": return `The user cancelled ${name}.`;
    case "unknown": return `The answer to ${name} was sent, and it isn't known if it went through.`;
    case "partial": {
      if (!partial) return `Some of ${name} went through.`;
      const { done, total, failed } = partial, n = failed.length, names = failed.slice(0, MAX_NAMES).map((f) => f.label ?? f.id);
      return `${done} of ${total} in ${name} went through.${n ? ` Not these: ${names.join(", ")}${n > MAX_NAMES ? `, and ${n - MAX_NAMES} more` : ""}.` : ""}`;
    }
    case "failed": return `The answer to ${name} didn't go through${error ? `: ${error}` : "."}`;
    default: return `${name} is on the screen.`;
  }
}

type Ctx = RenderContext<any, any, any>;
/** safe: leaves out what is secret (track.ts), or gives undefined when it can't be told what is. */
export function readScreen(def: ComponentDef<any, any, any>, component: string, ctx: Ctx, safe: (v: Record<string, unknown>) => Record<string, unknown> | undefined): ScreenState {
  const state = (ctx.root.getAttribute("data-state") ?? "ready") as ScreenState["phase"];
  const told = answers.get(ctx.root)?.();
  const answer: AnswerState = told && (state === "ready" || told.phase !== "ready") ? told : { phase: state };
  let own: Partial<ScreenState> | undefined, title: unknown, values: Record<string, unknown> | undefined;
  try {
    title = (ctx.data as { title?: unknown } | null | undefined)?.title;
    own = def.describe?.(ctx) ?? {};
    values = safe({ shown: own.shown, selected: own.selected, edited: own.edited });
  } catch (err) {
    if (DEV) if (process.env.NODE_ENV !== "production") warn(`${def.name}: describe failed: ${(err as Error)?.message ?? err}`);
  }
  const phase = own?.phase ?? answer.phase;
  // The component's own words are about what the user did. What became of it is only known here, when it isn't simply done.
  const unsure = !own?.phase && (phase === "partial" || phase === "unknown");
  const out: ScreenState = {
    component, phase, text: (!unsure && values && own?.text) || sentence(typeof title === "string" && title ? `"${title}"` : component, { ...answer, phase }),
  };
  for (const key of ["shown", "selected", "edited"] as const) {
    const v = short(values?.[key]);
    if (filled(v)) Object.assign(out, { [key]: v });
  }
  return out;
}

const EVERY_MS = 250;
/** Marks what only tells the time (a running job's "0:42"): its ticks are no news for the agent, and wake nothing. */
const CLOCK = "[data-aui-clock]";
const ticks = ({ target }: MutationRecord) => {
  const el = target instanceof Element ? target : target.parentElement;
  return !el || !!el.closest(CLOCK); // a text with no parent was taken out since, and that has its own record
};

/**
 * Calls tell(state) when what is on the screen changed: at most once per 250 ms, the last one always. It watches the
 * component's own element (a draw, a field the user types in), so no component has to say that it changed.
 */
export function watchScreen(root: HTMLElement, read: () => ScreenState, tell: (s: ScreenState) => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const keyOf = (s: ScreenState) => { try { return JSON.stringify(s); } catch { return s.text; } };
  let last = keyOf(read());
  const check = () => {
    timer = undefined;
    // The page closed before the timer ran: nobody is left to tell. (A test runner leaves a window without its page.)
    if (root.ownerDocument.defaultView?.document !== root.ownerDocument) return;
    const now = read(), key = keyOf(now);
    if (key === last) return;
    last = key;
    tell(now);
  };
  const later = () => { timer ??= setTimeout(check, EVERY_MS); };
  const observer = typeof MutationObserver === "undefined" ? undefined : new MutationObserver((records) => { if (!records.every(ticks)) later(); });
  observer?.observe(root, { childList: true, subtree: true, attributes: true, characterData: true });
  const typed = ["input", "change"] as const;
  for (const e of typed) root.addEventListener(e, later);
  return () => {
    const open = !!observer?.takeRecords().some((r) => !ticks(r)) || timer !== undefined;
    observer?.disconnect();
    for (const e of typed) root.removeEventListener(e, later);
    clearTimeout(timer);
    if (open) check();
  };
}
