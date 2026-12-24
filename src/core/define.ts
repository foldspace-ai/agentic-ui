// defineComponent: one definition becomes a component with mount(el, props) → { update, destroy, props }.
// The same definition drives the web component (src/elements) and the React component (src/react), and
// its metadata (reports, canvas, owners, tracks) tells an agent's host what to do with it. Nothing here runs on import.
import { DEV, warn } from "./dev.ts";
import { devChecks, type DevMemo } from "./dev-checks.ts";
import { markMounted } from "./mounted.ts";
import { createFormat } from "./format.ts";
import { labelText } from "./label.ts";
import { schemaRegistry, type Schema } from "./schema-registry.ts";
import { renderState, SETTLE_LABELS, STATE_LABELS, viewKind } from "./state.ts";
import { setStyle } from "./dom.ts";
import { applyThemeFrom } from "./theme.ts";
import { readScreen, watchScreen } from "./screen.ts";
import { createTracker } from "./track.ts";
import type { BaseProps, Component, ComponentDef, EventDoc, FormatApi, Handle, LabelValue, RenderContext, TrackDoc, ViewState } from "./types.ts";

/** Replaced by the app's bundler; see dev.ts. Typed here, not from @types/node. */
declare const process: { env: Record<string, string | undefined> };

/**
 * size "auto": compact below the width (a chat column is 320 to 552 px wide), full from it on. A canvas is full earlier: it
 * stands beside the chat. It only flips back once the width is half the hysteresis past it.
 */
export const SIZE = { card: 640, canvas: 520, hysteresis: 40 } as const;
export type Size = "compact" | "full";

export function nextSize(current: Size | undefined, width: number, from: number = SIZE.card): Size {
  const half = SIZE.hysteresis / 2;
  return width < from + (current === "compact" ? half : current ? -half : 0) ? "compact" : "full";
}

/**
 * The events every component has. Reference these constants (not SHARED_EVENTS.x) in a definition: a property read
 * at module level counts as a side effect for bundlers, which would keep the component in every bundle.
 */
export const READY_EVENT: EventDoc = { detail: "undefined", doc: "Fired once, when the component is first shown with its data (state \"ready\")." };
export const RETRY_EVENT: EventDoc = { detail: "undefined", doc: "The user pressed \"Try again\" in the error state." };
export const DATA_CHANGE_EVENT: EventDoc = { detail: "{ data: Data; reason: string }", doc: "The user changed the data inside the component. Controlled: pass data back. Uncontrolled: the component already kept it." };
export const SCREEN_EVENT: EventDoc = { detail: "ScreenState", doc: "What is on the screen changed: the user picked, typed, filtered, opened or answered. At most once per 250 ms. Pass its text to your agent and it knows what the user sees." };
export const TRACK_EVENT: EventDoc = { detail: "TrackDetail", doc: "A flow event (see Flow events). Nothing is sent anywhere unless you send it." };
/** The events and flow events of every component the user answers, about an outcome that isn't simply done. */
export const CHECK_EVENT: EventDoc = { detail: "Result", doc: "The user pressed \"Check for me\" after an answer that never got a reply. Look up whether it happened and return the outcome (or a Promise of it): \"done\", or \"failed\" to let the user try again. The detail is what onSubmit got." };
export const UNCONFIRMED_TRACK: TrackDoc = { doc: "The answer was sent and no reply came (a TimeoutError, or status \"unknown\"): it may have happened.", perAttempt: true };
export const PARTIAL_TRACK: TrackDoc = { doc: "Some of it went through and some didn't (status \"partial\"). Which ones is never sent.", perAttempt: true };
export const SHARED_EVENTS = { ready: READY_EVENT, retry: RETRY_EVENT, dataChange: DATA_CHANGE_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT };

export const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export const pascal = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Reads an attribute from the nearest element that has it, crossing shadow roots. */
export function closestAttr(el: Element, name: string): string | null {
  let node: Node | null = el;
  while (node) {
    if (node.nodeType === 1) {
      const v = (node as Element).getAttribute(name);
      if (v) return v;
      node = node.parentNode;
    } else node = (node as ShadowRoot).host ?? null;
  }
  return null;
}

function copy<T>(v: T): T {
  if (v == null || typeof v !== "object") return v;
  try {
    return structuredClone(v);
  } catch {
    return v; // holds functions: keep the reference
  }
}

/** flowName (internal): the component name flow events carry; a canvas's card reports as its canvas. */
export function defineComponent<D, R, P extends BaseProps<D>>(def: ComponentDef<D, R, P>, schema?: object, flowName?: string): Component<P> {
  const block = def.block ?? def.tag.replace(/^aui-/, "");
  if (schema) schemaRegistry.set(def.name, schema as Schema);
  const shared: Record<string, LabelValue> = def.kind === "read-only" ? STATE_LABELS : { ...STATE_LABELS, ...SETTLE_LABELS };
  const knownLabels = new Set([...Object.keys(shared), ...Object.keys(def.labels)]);
  const knownParts = new Set(["root", "card", ...def.parts]);

  function mount(el: HTMLElement, initial: P): Handle<P> {
    let props = { ...initial } as P;
    let own: D | undefined = initial.data === undefined ? copy(initial.defaultData) : undefined;
    const doc = el.ownerDocument;
    const root = doc.createElement("div");
    el.appendChild(root);

    let destroyed = false;
    let cleanup: ((removed?: boolean) => void) | undefined;
    /** The card's height before it went to loading again, kept while it loads. */
    let roomWhileLoading = 0;
    let readyFired = false;
    let shownArmed = false;
    let removeTheme: (() => void) | undefined;
    let themeKey = "";
    let styleSet: string[] = [];
    let styleValue: unknown;
    let autoSize: Size | undefined;
    const from = def.kind === "canvas" ? SIZE.canvas : SIZE.card;
    let formatCache: { locale: string; api: FormatApi } | undefined;
    const memo: DevMemo = { warnedBoth: false, lastChecked: {} };
    let observer: ResizeObserver | undefined;

    const answered = () => !!def.answered?.(props);
    const controlled = () => props.data !== undefined;
    const currentData = () => (controlled() ? props.data : own) as D;
    // A canvas is "canvas"; every card, and a canvas too narrow to draw (it says "Open on a computer"), is "card".
    const tracker = createTracker(def, root, () => props, currentData, () => (def.kind === "canvas" && size() !== "compact" ? "canvas" : "card"), flowName ?? def.name);
    let last!: RenderContext<D, R, P>;
    const screen = () => readScreen(def, flowName ?? def.name, last, tracker.safe);
    const track = (name: string, extra?: Parameters<typeof tracker.track>[1]) => { if (!destroyed) tracker.track(name, extra); };

    const setSize = () => (props.size === "full" || props.size === "compact" ? props.size : undefined);
    const size = () => setSize() ?? autoSize ?? "full";

    const watchSize = () => {
      if (setSize()) {
        observer?.disconnect();
        observer = undefined;
        return;
      }
      if (observer || typeof ResizeObserver === "undefined") return;
      // The component's own box, not el's: el may have none (display: contents, as React's host and ThemeProvider).
      root.className = "aui"; // its width comes from this class
      const width = root.offsetWidth;
      if (width) autoSize = nextSize(undefined, width, from); // before the first draw: no flash of the wrong size
      // The first width here counts from nothing: the one above may be shared with the server's frame, which React removes next.
      let seen: typeof autoSize;
      observer = new ResizeObserver((entries) => {
        const w = entries[0]?.contentRect.width;
        if (destroyed || !w) return; // not laid out (hidden, or no layout engine)
        seen = nextSize(seen, w, from);
        if (seen === autoSize) return;
        autoSize = seen;
        // Not watched while its own redraw changes its height: the browser would report a "ResizeObserver loop" error.
        observer!.unobserve(root);
        requestAnimationFrame(() => { if (!destroyed) observer?.observe(root); });
        draw(); // a redraw that keeps the DOM (patch), so focus and open parts stay
      });
      observer.observe(root);
    };

    const label = (key: string, ...args: unknown[]): string => {
      return labelText(props.labels?.[key] ?? def.labels[key] ?? shared[key] ?? key, args);
    };

    const part = (name: string) => {
      const extra = props.classNames?.[name];
      return extra ? `aui-${block}__${name} ${extra}` : `aui-${block}__${name}`;
    };

    const emit = (name: string, detail?: unknown): boolean => {
      const event = new CustomEvent(`aui-${kebab(name)}`, {
        detail, bubbles: true, composed: true, cancelable: !!def.events[name]?.cancelable,
      });
      root.dispatchEvent(event);
      const cb = (props as Record<string, unknown>)[`on${pascal(name)}`];
      let result: unknown;
      if (typeof cb === "function") result = cb(detail); // every callback: exactly the event's detail
      return !event.defaultPrevented && result !== false;
    };

    const setData = (next: D, reason: string) => {
      if (destroyed) return;
      if (!controlled()) {
        own = next;
        draw();
      }
      emit("dataChange", { data: next, reason });
    };

    function draw(): void {
      if (destroyed) return;
      cleanup?.();
      cleanup = undefined;
      const view: ViewState = (!answered() && props.state) || "ready";
      const kind = viewKind(view);
      const locale = props.locale || closestAttr(el, "lang") || (typeof navigator !== "undefined" ? navigator.language : "") || "en-US";
      const dir = props.dir === "ltr" || props.dir === "rtl" ? props.dir : closestAttr(el, "dir") === "rtl" ? "rtl" : "ltr";
      if (!formatCache || formatCache.locale !== locale) formatCache = { locale, api: createFormat(locale) };

      root.setAttribute("class", ["aui", `aui-${block}`, props.classNames?.root, props.className].filter(Boolean).join(" "));
      root.setAttribute("data-state", kind);
      root.setAttribute("data-size", size());
      root.toggleAttribute("data-canvas", def.kind === "canvas" && size() === "full");
      if (props.dir === "ltr" || props.dir === "rtl") root.setAttribute("dir", props.dir);
      else root.removeAttribute("dir");
      if (props.testId) root.setAttribute("data-testid", props.testId);
      else root.removeAttribute("data-testid");
      if (props.locale) root.setAttribute("lang", props.locale);
      else root.removeAttribute("lang");
      try {
        const key = props.theme ? JSON.stringify(props.theme) : "";
        if (key !== themeKey) {
          removeTheme?.();
          removeTheme = undefined;
          themeKey = key;
          if (props.theme) removeTheme = applyThemeFrom(root, props.theme, `${def.name}: the theme prop`);
        }
      } catch (err) {
        // A theme that throws when read (a getter, a Proxy) is ignored, like any bad value: the component still renders.
        if (DEV) if (process.env.NODE_ENV !== "production") {
          warn(`${def.name}: the theme prop can't be read (${(err as Error)?.message ?? err}); it is ignored.`);
        }
      }
      if (props.style !== styleValue) {
        for (const name of styleSet) root.style.removeProperty(name);
        styleSet = setStyle(root, props.style);
        styleValue = props.style;
      }
      if (DEV) if (process.env.NODE_ENV !== "production") {
        // The checks read the data; data that throws when read is the render's to handle (the error state below).
        try { devChecks(def.name, knownLabels, knownParts, props, currentData(), memo); } catch { /* render reports it */ }
      }

      const ctx: RenderContext<D, R, P> = last = {
        root, props, data: currentData(), view, size: size(), dir, locale,
        setData, emit, track, label, part, screen, format: formatCache.api,
      };
      // The first ready draw with data: flow events the render fires wait for shown (after this task), so shown comes first.
      // A canvas with no room only says "Open on a computer": it is shown once it has room.
      const showing = kind === "ready" && !(def.kind === "canvas" && size() === "compact") && !shownArmed && currentData() !== undefined && !answered();
      if (showing) {
        shownArmed = true;
        tracker.arm();
      }
      // A card that loads again (a refresh, a retry) keeps the height it had, so the chat under it doesn't move.
      const before = root.querySelector<HTMLElement>(":scope > .aui-card");
      if (kind === "loading" && before && !before.hasAttribute("aria-busy")) roomWhileLoading = before.offsetHeight;
      try {
        const out = def.render(ctx);
        if (typeof out === "function") cleanup = out;
        const card = root.querySelector<HTMLElement>(":scope > .aui-card");
        // Through the CSSOM, never a style attribute: a strict CSP refuses those.
        if (kind === "loading" && roomWhileLoading) card?.style.setProperty("min-height", `${roomWhileLoading}px`);
        else if (kind !== "loading" && roomWhileLoading) {
          roomWhileLoading = 0;
          card?.style.removeProperty("min-height");
        }
        tracker.drawn();
      } catch (err) {
        // Bad data never throws out of a component: show the error state instead.
        if (DEV) if (process.env.NODE_ENV !== "production") {
          warn(`${def.name}: render failed: ${(err as Error)?.message ?? err}`);
        }
        root.setAttribute("data-state", "error");
        try {
          renderState({ ...ctx, view: { kind: "error", text: (err as Error)?.message } });
        } catch { /* nothing more we can do */ }
      }
      if (kind === "ready" && !readyFired && !answered()) {
        readyFired = true;
        // After the current task, so a listener added right after mount (or after the element connects) hears it.
        // Answered by then (an update in the same task): it never asked, so ready and shown wait until it does.
        queueMicrotask(() => {
          if (answered()) readyFired = false;
          else if (!destroyed) emit("ready");
        });
      }
      if (showing) {
        queueMicrotask(() => {
          if (answered()) shownArmed = false;
          else if (!destroyed) tracker.show();
        });
      }
    }

    markMounted(root, { screen, secrets: tracker.secrets, title: () => (currentData() as { title?: unknown } | null | undefined)?.title, testId: () => props.testId });
    watchSize();
    draw();
    const unwatch = watchScreen(root, screen, (s) => emit("screenChange", s));

    return {
      get props() { return props; },
      update(next: Partial<P>) {
        if (destroyed) return;
        props = { ...props, ...next };
        if ("size" in next) watchSize();
        draw();
      },
      screen,
      destroy() {
        if (destroyed) return;
        try { unwatch(); } catch { /* a listener's problem never stops the teardown */ }
        try { tracker.leave(); } catch { /* a listener's problem never stops the teardown */ }
        destroyed = true;
        observer?.disconnect();
        try { cleanup?.(true); } finally {
          removeTheme?.();
          root.remove();
        }
      },
    };
  }

  const component: Component<P> = {
    name: def.name,
    tag: def.tag,
    def,
    mount,
    ...(def.card ? { Card: defineComponent(def.card, schema, def.name) } : {}),
  };
  return component;
}
