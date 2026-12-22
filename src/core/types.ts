// The types every component is built on: props, the component definition, the render context and the handle.
import type { IconName } from "../primitives/Icon.ts";
import type { Theme } from "./theme.ts";

export type { IconName } from "../primitives/Icon.ts";
export type { Theme, Mode } from "./theme.ts";

/** Number formatting for values and labels. */
export interface NumberFormat {
  style?: "currency" | "percent" | "compact" | "number";
  /** ISO 4217 code. Default: USD. */
  currency?: string;
  /** Most fraction digits. Default for money: its cents when it has some ("$4.40"), else none ("$52,000"). 0: never any. */
  digits?: number;
}

/** The four states every component draws. */
export type ViewState =
  | "ready"
  | "loading"
  | { kind: "empty"; title?: string; text?: string; icon?: IconName; action?: { label: string; onClick(): void } }
  | { kind: "error"; title?: string; text?: string; details?: string; retry?: () => void };

/** What onDataChange receives, the detail of aui-data-change: the new data, and what the user did to change it. */
export interface DataChangeDetail<D> {
  data: D;
  reason: string;
}

export type LabelValue = string | ((...args: any[]) => string);

export interface BaseProps<D> {
  /** Controlled (with onDataChange) or plain display data. */
  data?: D;
  /** Uncontrolled: the component keeps its own copy. data + defaultData: a dev warning, data wins. */
  defaultData?: D;
  /** Default "ready". */
  state?: ViewState;
  /** Every visible and screen-reader word. A string with {placeholders}, or a function (for plurals). */
  labels?: Record<string, LabelValue>;
  /** Overrides the inherited theme for this one component. */
  theme?: Theme;
  /** Default: the nearest [lang], then navigator.language. */
  locale?: string;
  /** Default: the nearest [dir]. */
  dir?: "ltr" | "rtl" | "auto";
  /**
   * Default "auto", by the width it gets: compact in a chat (320 to 552 px), full from 640 px, with every row, filter and
   * action. A canvas is for desktop: full from 520 px; below, it only shows its title and "Open on a computer". What the user
   * typed and opened stays when the size changes.
   */
  size?: "auto" | "compact" | "full";
  /**
   * On the root, as `data-testid`: how your tests tell two of the same card apart. startTesting() calls the card by it too.
   */
  testId?: string;
  /** Your class on any named part. */
  classNames?: Partial<Record<string, string>>;
  /** On the root. */
  className?: string;
  /** On the root. */
  style?: string | Partial<CSSStyleDeclaration>;
  /** Fired once, when first shown in "ready". */
  onReady?(): void;
  /** The user pressed "Try again" in the error state. */
  onRetry?(): void;
  /** A change the user made inside a stateful component: one argument, { data, reason }, the detail of aui-data-change. */
  onDataChange?(detail: DataChangeDetail<D>): void;
  /**
   * What is on the screen changed: the user picked, typed, filtered, opened or answered. At most once per 250 ms. Pass
   * `text` to your agent and it knows what the user sees.
   */
  onScreenChange?(screen: ScreenState): void;
  /**
   * A flow event (the component's `tracks`): the same detail as the DOM event `aui-track`. Nothing is sent anywhere
   * unless you send it (yourself, or with `createReporter`).
   */
  onTrack?(detail: TrackDetail): void;
  /** Changes a flow event before it fires (aui-track and onTrack); return null to drop it. */
  redact?(detail: TrackDetail): TrackDetail | null;
}

/** The card as a WebMCP tool, in your own words. */
export interface WebMcpTool {
  /** The tool's name, e.g. "create_deal": letters, digits, "_", "-" and ".". Default: from the title. */
  name?: string;
  /** What it does, for the agent. Default: what the card says. Who presses the button is always added. */
  description?: string;
  /**
   * true: the agent fills the card in and sends it, and the user doesn't check it first. Default false: the user presses the
   * button. For a whole page: `data-aui-webmcp="submit"` on an element around the cards; this one wins.
   */
  submit?: boolean;
}

/** One of several that didn't go through. */
export interface FailedItem {
  id: string;
  /** What the user knows it by. Default: its id. */
  label?: string;
  /** Why, in words for the user. */
  reason?: string;
}

/**
 * What became of an answer: what onSubmit (and onCheck) return, or their Promise gives. Nothing, or status "done": it is
 * done. A rejection is "failed", and an error named "TimeoutError" is "unknown".
 */
export type Outcome =
  | {
    status?: "done";
    /** A line on the receipt. */
    message?: string;
    /** Where the saved record is: the receipt links to it. */
    url?: string;
  }
  | {
    /** Some of it went through. The user can try the rest again, or leave it out. */
    status: "partial";
    done: number;
    total: number;
    failed: FailedItem[];
    message?: string;
  }
  | {
    /** It was sent and no answer came, so it may have happened. The card offers a check (onCheck), never a second try. */
    status: "unknown";
    message?: string;
  }
  | {
    /** It didn't go through. The card stays open with everything the user entered. */
    status: "failed";
    message?: string;
    /** A message per field, by the field's id: shown on the field. */
    fields?: Record<string, string>;
  };

/** What is on the screen and what the user did with it, for the agent. Never a password or a field marked sensitive. */
export interface ScreenState {
  /** The component's name. */
  component: string;
  phase: "loading" | "empty" | "error" | "ready" | "busy" | "done" | "partial" | "unknown" | "failed" | "cancelled";
  /** One or two plain sentences, in English, that an agent can use as they are. */
  text: string;
  /** What the user sees now: the rows' ids, the open tab, the filter. At most 50 of a list. */
  shown?: Record<string, unknown>;
  /** What the user picked or typed. */
  selected?: unknown;
  /** What differs from what the agent gave, by field. */
  edited?: Record<string, { from: unknown; to: unknown }>;
}

/** A flow event: what aui-track and onTrack carry. */
export interface TrackDetail {
  /** The component's name, e.g. "Confirm". */
  component: string;
  /** One per mounted component: stays the same across update() and changes of size. */
  flowId: string;
  /** The event, one of the component's tracks, e.g. "confirmed". */
  event: string;
  /** When it happened (ms since 1970, Date.now()). */
  at: number;
  /** Milliseconds since the component was first shown (shown: 0). */
  msSinceShown: number;
  /** Where it happened: "canvas" (a canvas with room for it) or "card" (every card, a canvas's .Card, and a canvas with no room). */
  surface: "canvas" | "card";
  /** The step it is about (a step's id). */
  step?: string;
  /** The step's position, from 0. */
  stepIndex?: number;
  /** Set on the event that ends the flow: its name ("confirmed", "cancelled", "finished", "left"). */
  outcome?: string;
  /** Field values the user entered. Never a password field or a field the data marks `sensitive: true`. */
  values?: Record<string, unknown>;
}

/** What a component passes to ctx.track besides the name. values: true collects the root's fields. */
export interface TrackExtra {
  step?: string;
  stepIndex?: number;
  values?: Record<string, unknown> | true;
}

/** One flow event a component defines. */
export interface TrackDoc {
  /** One line: when it fires. */
  doc: string;
  /** Fires once per step (by `step`) instead of once per flow. */
  perStep?: boolean;
  /** Fires each time instead of once per flow: an attempt that can fail and be made again. */
  perAttempt?: boolean;
  /** Ends the flow: the detail carries outcome, and "left" no longer fires on unmount. */
  ends?: boolean;
}

export interface EventDoc {
  /** The detail's TypeScript type, as text (for the AI files). */
  detail: string;
  cancelable?: boolean;
  doc: string;
}

/** What a callback means to whoever shows the component (your app, or an agent's host). */
export interface ReportDoc {
  /** The callback. */
  from: "onReady" | "onSubmit" | "onCancel" | "onDataChange";
  means: "displayed" | "submitted" | "cancelled" | "changed";
  /** One sentence: what to pass on to the agent. */
  result: string;
}

/** What a canvas is, so a host can tell the agent how to treat it. */
export type CanvasRole = "document" | "form" | "report" | "table" | "code" | "onboarding" | "other";

export interface ComponentDef<D, R, P extends BaseProps<D>> {
  name: string;
  tag: string;
  /**
   * The CSS block: classes are `aui-<block>` and `aui-<block>__<part>`. Default: the tag without `aui-`.
   * Set it when the classes should be shorter than the tag (`.aui-kpi__title` on `aui-kpi-tiles`).
   */
  block?: string;
  kind: "read-only" | "input" | "canvas";
  meta: { title: string; whenToUse: string; whenNotToUse: string; /** On a phone: the same, a variant of it, or not there (canvases). */ mobile: "same" | "variant" | "desktop-only" };
  parts: readonly string[];
  labels: Record<string, LabelValue>;
  events: Record<string, EventDoc>;
  /**
   * The flow events (aui-track / onTrack), each with a one-line meaning. Each fires at most once per flow (perStep: once
   * per step; perAttempt: each time). "shown" fires on its own when the component is first shown; "left" when it is removed before an event
   * that ends the flow.
   */
  tracks?: Record<string, TrackDoc>;
  /** What each callback means to the component's host, and what to pass on to the agent. */
  reports: ReportDoc[];
  /** Who may change a path of the data. The library doesn't enforce it: the host puts back what isn't the agent's. */
  owners?: Record<string, "app" | "user" | "agent">;
  /** Canvases: what it is, and whether the agent may edit the data (the paths it owns) or only read it. */
  canvas?: { role: CanvasRole; editable: boolean };
  /** The component's own props besides its callbacks: `<aui-…>` takes each as a property and as a JSON attribute. */
  props?: readonly string[];
  /** The card is a WebMCP tool while it waits for the user (core/webmcp.ts). */
  webmcp?: true;
  /** True while a prop already holds the user's answer: the component is "ready" whatever `state` says, and ready and shown don't fire. */
  answered?(props: Readonly<P>): boolean;
  /**
   * What the agent should know of the screen: the rows that show, the user's picks and edits, and a sentence about them.
   * Leave out what doesn't apply: the phase and a plain sentence are filled in. Never a typed value in `text`.
   */
  describe?(ctx: RenderContext<D, R, P>): Partial<ScreenState>;
  /** Draws. What it returns runs before the next draw, and with true when the component is removed (still on the page). */
  render(ctx: RenderContext<D, R, P>): void | ((removed?: boolean) => void);
  card?: ComponentDef<D, R, P>;
}

export interface FormatApi {
  number(v: number, f?: NumberFormat): string;
  /** Short, for an axis: "$50K", "1.25M", "32.5%". Its digits are its own: f.digits doesn't count. */
  short(v: number, f?: NumberFormat): string;
  /** o: { time?: boolean; year?: boolean } or any Intl.DateTimeFormatOptions. */
  date(v: string | number | Date, o?: object): string;
  relative(v: string | number | Date): string;
}

// R, the Result type, documents what an input component's onSubmit gives; the context itself doesn't use it.
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export interface RenderContext<D, R, P> {
  root: HTMLElement;
  props: Readonly<P>;
  data: D;
  view: ViewState;
  size: "compact" | "full";
  dir: "ltr" | "rtl";
  locale: string;
  /** Controlled: only fires onDataChange. Uncontrolled: stores, redraws, fires. */
  setData(next: D, reason: string): void;
  /** Fires on<Name>(…) and the DOM event aui-<name>. false when prevented. */
  emit(name: string, detail?: unknown): boolean;
  /** Fires a flow event (one of def.tracks): aui-track and onTrack. Once per flow (perStep: once per step; perAttempt: each time). */
  track(name: string, extra?: TrackExtra): void;
  label(key: string, ...args: unknown[]): string;
  /** What handle.screen() gives. */
  screen(): ScreenState;
  /** "aui-<block>__<name>" plus the user's classNames[name]. */
  part(name: string): string;
  format: FormatApi;
}

export interface Handle<P> {
  update(props: Partial<P>): void;
  /** What is on the screen now, and what the user did with it. */
  screen(): ScreenState;
  destroy(): void;
  readonly props: Readonly<P>;
}

export interface Component<P> {
  readonly name: string;
  readonly tag: string;
  readonly def: ComponentDef<any, any, any>;
  mount(el: HTMLElement, props: P): Handle<P>;
  readonly Card?: Component<P>;
}
