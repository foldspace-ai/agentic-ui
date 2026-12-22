// Flow events: ctx.track(name, extra) → the DOM event aui-track (bubbles, composed, not cancelable) and onTrack(detail),
// the same detail object. One flow per mounted component. Nothing here sends anything anywhere: an app listens
// (onTrack, aui-track) or opts in to createReporter.
import { DEV, warn } from "./dev.ts";
import type { BaseProps, ComponentDef, TrackDetail, TrackExtra } from "./types.ts";

// Development warnings: the inline NODE_ENV test (see dev.ts), so production bundles drop them.
declare const process: { env: Record<string, string | undefined> };

/** A random id: crypto.randomUUID where there is one (secure pages), else time + random. */
function newFlowId(): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  return typeof c?.randomUUID === "function" ? c.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

/**
 * What the data marks sensitive: an object with sensitive: true gives its id / name / key / field and the key it sits
 * under. One with none of those can't be matched to a field: then no values are sent at all (unkeyed).
 */
function sensitiveKeys(data: unknown, out = { keys: new Set<string>(), unkeyed: false }, key?: string, depth = 0) {
  if (!data || typeof data !== "object" || depth > 8) return out;
  const o = data as Record<string, unknown>;
  if (o.sensitive === true || o.type === "password") {
    const ids = [o.id, o.name, o.key, o.field].filter((k): k is string => typeof k === "string" && k !== "");
    for (const k of ids) out.keys.add(k);
    if (key) out.keys.add(key);
    else if (!ids.length) out.unkeyed = true;
  }
  for (const [k, v] of Object.entries(o)) sensitiveKeys(v, out, Array.isArray(data) ? undefined : k, depth + 1);
  return out;
}

type Field = HTMLInputElement & HTMLSelectElement & HTMLTextAreaElement;
const FIELDS = "input, select, textarea";
/** Autocomplete tokens of secrets: passwords, one-time codes, card details. */
const SECRET_AUTOCOMPLETE = /(^|\s)(current-password|new-password|one-time-code|cc-[\w-]+)(\s|$)/i;

const filterValue = (v: unknown, hidden: Set<string>, at: string): unknown =>
  Array.isArray(v) ? v.map((x) => filterValue(x, hidden, at)) : v && typeof v === "object" ? filterValues(v as Record<string, unknown>, hidden, at) : v;

/** Drops every key (at any depth) that is secret by its name or its dotted path. */
function filterValues(values: Record<string, unknown>, hidden: Set<string>, path = ""): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    const at = path ? `${path}.${k}` : k;
    if (hidden.has(k) || hidden.has(at)) continue;
    out[k] = filterValue(v, hidden, at);
  }
  return out;
}

export interface Tracker {
  track(name: string, extra?: TrackExtra): void;
  /** The first "ready" draw: events until shown() are held, so shown comes first. */
  arm(): void;
  /** Fires shown (when listed) and the held events. */
  show(): void;
  /** Unmount: "left" when the flow was shown and nothing ended it. */
  leave(): void;
  /** The values without the secret ones; undefined when the data marks a field sensitive and it can't be told which. */
  safe(values: Record<string, unknown>): Record<string, unknown> | undefined;
  /** Tells of a control whether its value is secret, as things are now. */
  secrets(): (el: Element) => boolean;
  /** After each draw: remembers the secret fields (a password field stays secret after a "show password" toggle). */
  drawn(): void;
}

/**
 * component: what the events call the component (a canvas's card reports as the canvas, so its funnels merge);
 * surface: "canvas" or "card" at the time of each event.
 */
export function createTracker(def: ComponentDef<any, any, any>, root: HTMLElement, props: () => BaseProps<any>, data: () => unknown,
  surface: () => TrackDetail["surface"], component: string): Tracker {
  const tracks = def.tracks ?? {};
  const flowId = newFlowId();
  const fired = new Set<string>();
  let shownAt: number | undefined;
  let held: [string, TrackExtra | undefined][] | null = null;
  let ended = false;
  /** Names and ids of fields that are, or ever were, secret; and the elements themselves. */
  const secret = new Set<string>();
  const secretEls = new WeakSet<Element>();

  /** Notes the secret fields now in the root; returns every field's value (by name, else id) that isn't secret. */
  function scan(): Record<string, unknown> {
    const values: Record<string, unknown> = {};
    root.querySelectorAll<Field>(FIELDS).forEach((f) => {
      const type = (f.type || "").toLowerCase();
      if (secretEls.has(f) || type === "password" || SECRET_AUTOCOMPLETE.test(f.getAttribute("autocomplete") || "") || f.hasAttribute("data-sensitive")) {
        secretEls.add(f);
        if (f.name) secret.add(f.name);
        if (f.id) secret.add(f.id);
        return;
      }
      const key = f.name || f.id;
      if (!key || /^(button|submit|reset|file|hidden|image)$/.test(type)) return;
      if (type === "checkbox") values[key] = f.checked;
      else if (type === "radio") { if (f.checked) values[key] = f.value; }
      else values[key] = f.value;
    });
    return values;
  }

  function fire(name: string, extra?: TrackExtra): void {
    const doc = tracks[name];
    if (!doc) {
      if (DEV) if (process.env.NODE_ENV !== "production") warn(`${def.name}: track("${name}") is not one of its tracks (${Object.keys(tracks).join(", ") || "none"}); nothing fired.`);
      return;
    }
    const step = extra?.step;
    const key = doc.perStep ? `${name}\u0000${step}` : name;
    if (fired.has(key) && !doc.perAttempt) return;
    fired.add(key);
    if (doc.ends) ended = true;
    const at = name === "shown" && shownAt !== undefined ? shownAt : Date.now();
    let detail: TrackDetail | null = { component, flowId, event: name, at, msSinceShown: shownAt === undefined ? 0 : Math.max(0, at - shownAt), surface: surface() };
    if (step !== undefined) detail.step = step;
    if (extra?.stepIndex !== undefined) detail.stepIndex = extra.stepIndex;
    if (doc.ends) detail.outcome = name;
    if (extra?.values) {
      const fields = scan();
      const marked = sensitiveKeys(data());
      if (marked.unkeyed) {
        if (DEV) if (process.env.NODE_ENV !== "production") warn(`${def.name}: the data marks a field sensitive without an id, name, key or field, so no values were sent. Give it one.`);
      } else {
        for (const k of secret) marked.keys.add(k);
        const values = filterValues(extra.values === true ? fields : extra.values, marked.keys);
        if (Object.keys(values).length) detail.values = values;
      }
    }
    const p = props();
    if (typeof p.redact === "function") {
      try {
        const out = p.redact(detail);
        if (out === null) return;
        if (out && typeof out === "object") detail = out;
      } catch (err) {
        if (DEV) if (process.env.NODE_ENV !== "production") warn(`${def.name}: redact threw, so the ${name} event was dropped: ${(err as Error)?.message ?? err}`);
        return;
      }
    }
    // A component removed before its last event (left) is detached: the event goes to its document instead.
    const target: EventTarget = root.isConnected ? root : root.ownerDocument;
    target.dispatchEvent(new CustomEvent("aui-track", { detail, bubbles: true, composed: true, cancelable: false }));
    if (typeof p.onTrack === "function") {
      try {
        p.onTrack(detail);
      } catch (err) {
        if (DEV) if (process.env.NODE_ENV !== "production") warn(`${def.name}: onTrack threw: ${(err as Error)?.message ?? err}`);
      }
    }
  }

  return {
    track(name, extra) {
      if (held) held.push([name, extra]);
      else fire(name, extra);
    },
    arm() {
      held = [];
    },
    show() {
      const queue = held ?? [];
      held = null;
      shownAt = Date.now();
      if (tracks.shown) fire("shown");
      for (const [n, x] of queue) fire(n, x);
    },
    safe(values) {
      scan();
      const marked = sensitiveKeys(data());
      for (const k of secret) marked.keys.add(k);
      // Each value on its own: a field's dotted path starts at the field.
      return marked.unkeyed ? undefined : Object.fromEntries(Object.entries(values).map(([k, v]) => [k, filterValue(v, marked.keys, "")]));
    },
    secrets() {
      scan();
      const marked = sensitiveKeys(data());
      for (const k of secret) marked.keys.add(k);
      return (el) => marked.unkeyed || secretEls.has(el) || el.hasAttribute("data-sensitive") || marked.keys.has((el as Partial<Field>).name || "\0");
    },
    drawn() {
      if (Object.keys(tracks).length) scan();
    },
    leave() {
      if (shownAt !== undefined && !ended && tracks.left) fire("left");
    },
  };
}
