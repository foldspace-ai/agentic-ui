// What every React component is made of: the wrapper that mounts the live component, and the frame the server sends for it.
import { CONTROL, KIND } from "../core/control.ts";
import { createElement, Fragment, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { iconPaths, type IconName } from "../primitives/Icon.ts";
import { createFormat } from "../core/format.ts";
import { labelText } from "../core/label.ts";
import { drawAs, safeUrl, type Child, type Props } from "../core/dom.ts";
import { DEV, warn } from "../core/dev.ts";
import { SETTLE_LABELS, STATE_LABELS, viewKind } from "../core/state.ts";
import type { BaseProps, Component, Handle } from "../core/types.ts";

/** Replaced by the app's bundler; see dev.ts. Typed here, not from @types/node. */
declare const process: { env: Record<string, string | undefined> };

// No layout effects on the server (React 18 warns): there the theme is either in the <style nonce> or not yet applied.
export const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;
// useSyncExternalStore tells a server render (and hydration) from a render in the browser.
const noSubscribe = () => () => {};
const isClient = () => true;
const isServer = () => false;

/**
 * Wraps a component for React: mounts after the first commit, updates in place, destroys on unmount. What the server sends
 * is liveFrame, unless the component draws its own `skeleton`.
 */
export function createReactComponent<P extends BaseProps<any>>(C: Component<P>, skeleton?: (props: P) => ReactNode) {
  function Wrapped(props: P) {
    const host = useRef<HTMLDivElement>(null);
    const handle = useRef<Handle<P> | undefined>(undefined);
    const latest = useRef(props);
    latest.current = props;
    const stable = useRef<Record<string, (...a: unknown[]) => unknown>>({});
    const [mounted, setMounted] = useState(false);

    // Callbacks (and redact) go in as stable forwarders to the newest prop, so a new arrow function each render isn't an update.
    const toProps = (p: P): P => {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(p)) {
        if (k === "children") continue;
        if ((/^on[A-Z]/.test(k) || k === "redact") && typeof v === "function") {
          out[k] = stable.current[k] ??= (...a: unknown[]) => (latest.current as Record<string, any>)[k]?.(...a);
        } else out[k] = v;
      }
      return out as P;
    };

    // The skeleton is for server HTML (and hydrating it): a render in the browser goes straight to the component, mounted
    // before the first paint, so a client render does the work once and never shows a skeleton.
    const fromServer = useSyncExternalStore(noSubscribe, isClient, isServer) === false;
    useClientLayoutEffect(() => {
      const h = C.mount(host.current!, toProps(latest.current));
      handle.current = h;
      setMounted(true);
      return () => {
        h.destroy();
        handle.current = undefined;
      };
    }, []);

    useEffect(() => {
      const h = handle.current;
      if (!h) return;
      const next = toProps(props) as Record<string, unknown>;
      const now = h.props as Record<string, unknown>;
      // update() merges. In React a prop that is gone is at its default again: cleared here, like one set to undefined.
      for (const k of Object.keys(now)) if (!(k in next)) next[k] = undefined;
      if (Object.keys(next).some((k) => !Object.is(next[k], now[k]))) h.update(next as P);
    });

    return createElement(Fragment, null, mounted || !fromServer ? null : !skeleton ? liveFrame(C, props) : viewKind(props.state) === "ready" || C.def.answered?.(props) ? skeleton(props) : stateFrame(C, props), createElement("div", { ref: host, className: "aui-host" }));
  }
  Wrapped.displayName = C.name;
  return Wrapped;
}

// ---------- server / first-render skeletons ----------
// The live component's own layout and classes, with what the server knows (titles, text, labels) as text and a
// bone wherever the browser formats (numbers: the locale may only be known there). So the skeleton takes the live
// size. Sizes come from classes (primitives.css), never a style attribute: a strict CSP (style-src without
// 'unsafe-inline') refuses those in server HTML.

export const e = createElement;

/** Bone classes: a width (an even % or px), a height, and the shimmer's stagger. A new size needs its rule in primitives.css. */
export function boneClass(width: string, height: string | null, i: number, cls: string): string {
  const c = ["aui-bone"];
  if (cls) c.push(cls);
  const pct = /^(\d+(?:\.\d+)?)%$/.exec(width);
  if (pct) c.push(`aui-bone--w${Math.min(100, Math.max(2, Math.round(Number(pct[1]) / 2) * 2))}`);
  else if (/^\d+px$/.test(width)) c.push(`aui-bone--x${parseInt(width, 10)}`);
  if (height) c.push(`aui-bone--h${parseInt(height, 10)}`);
  c.push(`aui-bone--d${Math.min(9, i)}`);
  return c.join(" ");
}
export const bone = (width: string, height: string, i = 0, cls = "") => e("span", { className: boneClass(width, height, i, cls) });
/** A bone one text line high in the font of its parent (a no-break space sets the line box). */
export const line = (width: string, i = 0) => e("span", { className: boneClass(width, null, i, "") }, "\u00a0");

type SkProps = { size?: string; dir?: string; locale?: string; labels?: Record<string, unknown>; classNames?: Partial<Record<string, string>>; className?: string };
/** A part's class, with the app's classNames[name] (they can change a part's size). */
export const partOf = (p: SkProps, block: string) => (name: string) => {
  const extra = p.classNames?.[name];
  return extra ? `aui-${block}__${name} ${extra}` : `aui-${block}__${name}`;
};
/** A label as the live component words it: the app's labels first, then the English default. */
export const labelOf = (p: SkProps, defaults: Record<string, unknown>) => (key: string, ...args: unknown[]) =>
  labelText(p.labels?.[key] ?? defaults[key] ?? key, args);
const oneOf = (value: string | undefined, ...these: string[]) => (these.includes(value!) ? value : undefined);
/**
 * The skeleton's root: the live root's classes (and the app's className), dir and lang (a browser picks the font by it),
 * plus aui-ssr. No data-size: the stylesheet goes by the width.
 */
export const rootProps = (block: string, p: SkProps) => ({ className: [`aui-ssr aui aui-${block}`, p.className, p.classNames?.root].filter(Boolean).join(" "), "data-size": oneOf(p.size, "compact", "full"), dir: oneOf(p.dir, "ltr", "rtl"), lang: p.locale || undefined, "data-state": "loading" });

/**
 * What the live code passes to h(), as a React element: no handler, no style attribute. A button is a span (nothing to
 * press yet). A bone's size becomes the width and height attributes, which a strict CSP allows: a table has them, and takes
 * "46%" and "9px" ("auto" is none). (The stylesheet makes it a plain block, and it is hidden from screen readers.)
 */
function element(tag: string, { class: cls, style, ...props }: Props, children: Child[]) {
  const attrs: Props = { className: [cls].flat().filter(Boolean).join(" ") };
  for (const [k, v] of Object.entries(props)) {
    if (v != null && v !== false && typeof v !== "function" && k !== CONTROL && k !== KIND) attrs[/^(aria|data)-/.test(k) ? k : k.replace(/-(.)/g, (_, c: string) => c.toUpperCase())] = v;
  }
  if (style) {
    const { width, height, "--aui-delay": delay } = style as Record<string, string>;
    tag = "table";
    Object.assign(attrs, { width, height, "aria-hidden": "true" }).className += ` aui-bone--d${parseInt(delay!) / 90}`;
  }
  return e(tag === "button" ? "span" : tag, attrs, ...(children.flat(9) as ReactNode[]));
}

/**
 * state "loading", empty or error: drawn by the live component's own code, so the frame is the live one. `render` draws
 * something else with it.
 */
export function stateFrame<P extends BaseProps<any>>({ def }: Component<P>, p: P, render: (ctx: any) => unknown = def.render) {
  const block = def.block ?? def.tag.replace(/^aui-/, "");
  const attrs: Record<string, string> = {}, frames: ReactNode[] = [];
  const draw = (size: "compact" | "full") => drawAs({ h: element, patch: (c) => { frames.push(...(c.flat(9) as ReactNode[])); } }, () => {
    render({
      root: { setAttribute: (k: string, v: string) => { attrs[k] = v; } }, props: p, data: p.data ?? p.defaultData, view: p.state, size,
      part: partOf(p as SkProps, block), label: labelOf(p as SkProps, { ...STATE_LABELS, ...SETTLE_LABELS, ...def.labels }),
    });
  });
  // A canvas sends its page and the box it is where it has no room, like its skeleton; a card is the same drawing on both.
  if (p.size !== "compact" || def.kind !== "canvas") draw("full");
  if (p.size !== "full" && def.kind === "canvas") draw("compact");
  return e("div", { ...rootProps(block, p as SkProps), ...attrs, ...(render === def.render && { "data-state": viewKind(p.state) }) }, ...frames);
}

// ---------- the live frame ----------

/** Around every text the browser formats (a number, a date): the frame shows it as a bone of that text. */
const OPEN = "\ue000", CLOSE = "\ue001";
const MARKS = /[\ue000\ue001]/g;
/**
 * Ids and what points at them: a server's differ from the browser's, and a canvas's two drawings would share them. And what makes a
 * text editable: what someone typed would be gone at the mount.
 */
const NOT_SENT = /^(id|for|name|autofocus|opaque|contenteditable|aria-(labelledby|describedby|controls|owns|activedescendant|errormessage|details))$/;
/** Where React's name isn't the attribute's. */
const REACT_NAMES: Record<string, string> = {
  tabindex: "tabIndex", readonly: "readOnly", maxlength: "maxLength", minlength: "minLength", colspan: "colSpan", rowspan: "rowSpan",
  inputmode: "inputMode", autocomplete: "autoComplete", autocapitalize: "autoCapitalize", spellcheck: "spellCheck", enterkeyhint: "enterKeyHint",
  srcset: "srcSet", datetime: "dateTime", crossorigin: "crossOrigin", referrerpolicy: "referrerPolicy", value: "defaultValue", checked: "defaultChecked",
};

/** A text with its formatted parts as bones: invisible, so a line wraps where the live one does. */
function bones(text: string): ReactNode[] {
  return text.split(OPEN).flatMap((piece, i) => {
    if (!i) return piece ? [piece] : [];
    const [formatted, rest] = piece.split(CLOSE);
    return [e("span", { className: "aui-bone aui-bone--text", suppressHydrationWarning: true }, formatted), ...(rest ? [rest] : [])];
  });
}

/** The options drawn as selected: React wants that said on the select. */
const selected = /* @__PURE__ */ new WeakSet<object>();

/** What the live code passes to h(), as a React element: element() for a whole component, with fields and formatted text. */
function liveElement(tag: string, { text, ...props }: Props, children: Child[]): ReactNode {
  const kids = (text != null ? [String(text)] : children.flat(9)) as unknown[];
  const style = props.style as Record<string, unknown> | undefined;
  if (style && typeof style === "object" && "--aui-delay" in style) return element(tag, props, children);
  const attrs: Props = { suppressHydrationWarning: true };
  for (const [k, v] of Object.entries(props)) {
    // A style has no place in server HTML (a strict CSP): what gives a component its size is a class or an attribute.
    if (k === "class" || k === "style" || NOT_SENT.test(k) || k === CONTROL || k === KIND || v == null || v === false || typeof v === "function") continue;
    const value = typeof v === "string" ? v.replace(MARKS, "") : v;
    if (/^(href|src|action|formaction)$/.test(k) && safeUrl(String(value), "download" in props) == null) continue;
    const name = /^(aria|data)-/.test(k) ? k : REACT_NAMES[k] ?? k.replace(/[-:](.)/g, (_, c: string) => c.toUpperCase());
    // "": how h() is told an attribute that only has to be there. React wants true for its own, and "" for data-*.
    attrs[name] = value === "" && /^(disabled|readOnly|required|multiple|hidden|open|defaultChecked|selected|download)$/.test(name) ? true : value === true && /^(aria|data)-/.test(name) ? "" : value;
  }
  const className = [props.class].flat().filter(Boolean).join(" ");
  if (className) attrs.className = className;
  // Not a control yet: nothing listens, and what someone typed would be gone at the mount.
  if (tag === "button") tag = "span";
  if (tag === "input" || tag === "textarea") Object.assign(attrs, { readOnly: true, tabIndex: -1 });
  if (tag === "select") {
    const chosen = kids.find((c) => selected.has(c as object)) as { props: { value?: string } } | undefined;
    Object.assign(attrs, { tabIndex: -1 }, chosen && { defaultValue: chosen.props.value });
  }
  if (tag === "textarea" && kids.length) return e(tag, { defaultValue: kids.join("").replace(MARKS, ""), ...attrs });
  if (tag === "option") {
    const { selected: on, defaultValue: value, ...rest } = attrs;
    const option = e(tag, { ...rest, value }, kids.filter((c) => c != null && c !== false).join("").replace(MARKS, ""));
    if (on) selected.add(option);
    return option;
  }
  if (/^(text|tspan|title)$/.test(tag)) { // SVG text: no bone fits in it, so a formatted one is there and not seen
    const said = kids.filter((c) => c != null && c !== false);
    if (said.some((c) => typeof c === "string" && c.includes(OPEN))) attrs.className = `${className} aui-bone-svg`.trim();
    return e(tag, attrs, ...said.map((c) => (typeof c === "object" ? c as ReactNode : String(c).replace(MARKS, ""))));
  }
  return e(tag, attrs, ...kids.flatMap((c) => (c == null || c === false ? [] : typeof c === "string" || typeof c === "number" ? bones(String(c)) : [c as ReactNode])));
}

/** Thrown by the first patch(): the drawing is complete, and what the live code does next needs the page. */
const DRAWN = {};

/**
 * What the server sends for a component: the live component's own drawing of its data or state, not yet working. Numbers and
 * dates are bones (the reader's locale and time zone may only be known in the browser). The server doesn't know the width
 * either: it sends the compact and the full drawing, each in a root like the live one, and the stylesheet shows one.
 */
export function liveFrame<P extends BaseProps<any>>({ def }: Component<P>, p: P): ReactNode {
  const block = def.block ?? def.tag.replace(/^aui-/, "");
  const view = (!def.answered?.(p) && p.state) || "ready";
  const { number, short, date, relative } = createFormat(p.locale || "en-US", "UTC");
  const mark = (s: string) => OPEN + s + CLOSE;
  const draw = (size: "compact" | "full"): ReactNode => {
    const attrs: Record<string, unknown> = { className: `aui aui-${block}`, "data-size": size, "data-state": viewKind(view), "data-ssr": size, "data-canvas": def.kind === "canvas" && size === "full" ? "" : undefined };
    let drawn: ReactNode[] = [];
    const root = {
      setAttribute: (k: string, v: string) => { attrs[k] = v; }, removeAttribute: (k: string) => { delete attrs[k]; },
      getAttribute: () => null, querySelector: () => null, querySelectorAll: () => [], contains: () => false,
    };
    try {
      drawAs({ h: liveElement, patch: (c) => { drawn = c.flat(9).filter((x) => x != null && x !== false) as ReactNode[]; throw DRAWN; } }, () => {
        def.render({
          root: root as unknown as HTMLElement, props: p, data: p.data ?? p.defaultData, view, size, dir: p.dir === "rtl" ? "rtl" : "ltr", locale: p.locale || "en-US",
          setData() {}, emit: () => true, track() {}, screen: () => ({ component: def.name, phase: "ready", text: "" }),
          part: partOf(p as SkProps, block), label: labelOf(p as SkProps, { ...STATE_LABELS, ...SETTLE_LABELS, ...def.labels }),
          format: { number: (v, f) => mark(number(v, f)), short: (v, f) => mark(short(v, f)), date: (v, o) => mark(date(v, o)), relative: (v) => mark(relative(v)) },
        });
      });
    } catch (err) {
      // Data that can't be drawn: the live component says so when it mounts.
      if (DEV) if (process.env.NODE_ENV !== "production") {
        if (err !== DRAWN) warn(`${def.name}: its server frame can't be drawn: ${(err as Error)?.message ?? err}`);
      }
    }
    return e("div", attrs, ...drawn);
  };
  const { className, ...root } = rootProps(block, p as SkProps);
  return e("div", { ...root, className: className.replace(` aui-${block}`, ""), "aria-busy": def.answered?.(p) ? undefined : "true", "data-canvas": def.kind === "canvas" ? "" : undefined },
    p.size !== "compact" && draw("full"), p.size !== "full" && draw("compact"));
}

/** An icon as the live component draws it. */
export const icon = (name: IconName, size: number, dir = "") => e("svg", {
  className: "aui-icon" + dir, width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor",
  strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true",
}, iconPaths(name).map((d, i) => e("path", { key: i, d })));

/** A canvas's React component with its card as .Card (a function, so bundlers can drop both when unused). */
export function withCard<C extends object, K>(canvas: C, card: K): C & { Card: K } {
  return Object.assign(canvas, { Card: card });
}
/** C.Card, read inside a call (a property read at module level would keep the component in every bundle). */
export const cardOf = <P,>(C: { readonly Card: Component<P> }): Component<P> => C.Card;

