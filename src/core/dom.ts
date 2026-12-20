// The DOM layer: h() builds nodes (never from HTML strings), patch() updates a subtree in place.
// Styles only ever go through the CSSOM (el.style.setProperty), never a style attribute, so a strict CSP works.

/** Anything h() accepts as a child. null, undefined and false are skipped. */
export type Child = Node | string | number | null | undefined | false | Child[];
/** h() props: class (string or list), style (object or "a: b; c: d"), text, key, on<Event> handlers, other attributes. */
export type Props = Record<string, unknown>;

const SVG_NS = "http://www.w3.org/2000/svg";
const SVG_TAGS = new Set(["svg", "path", "circle", "rect", "line", "polyline", "polygon", "defs", "linearGradient", "pattern", "stop", "g", "text", "tspan", "title"]);
const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href"]);

/** Handlers live here, not on the node, so patch() can swap them without re-binding. */
const handlers = new WeakMap<EventTarget, Record<string, (e: Event) => unknown>>();
/** patch() matches list items by this key (the item's id). */
const keys = new WeakMap<Node, string>();
/** Nodes patch() must not look inside. */
const opaque = new WeakSet<Node>();

function dispatch(this: EventTarget, e: Event): unknown {
  return handlers.get(e.currentTarget ?? this)?.[e.type]?.call(e.currentTarget, e);
}

function setHandler(el: Element, type: string, fn: ((e: Event) => unknown) | undefined): void {
  let map = handlers.get(el);
  if (!map) handlers.set(el, (map = {}));
  if (fn && !(type in map)) el.addEventListener(type, dispatch);
  if (fn) map[type] = fn;
  else delete map[type];
}

/**
 * A URL from data is only set when it is safe to follow: http(s), mailto, tel, a path (/…, ./…, ?…) or #…;
 * data: only on a download link. Anything else (javascript:, vbscript:, …) is dropped.
 */
export function safeUrl(raw: string, download = false): string | null {
  const v = String(raw).trim();
  // eslint-disable-next-line no-control-regex
  const scheme = /^([a-z][a-z\d+.-]*):/i.exec(v.replace(/[\u0000- ]/g, ""))?.[1]?.toLowerCase();
  if (!scheme) return v;
  if (["http", "https", "mailto", "tel"].includes(scheme)) return v;
  if (scheme === "data" && download) return v;
  return null;
}

/** Applies a style object or a "a: b; c: d" string through the CSSOM. Returns the property names it set. */
export function setStyle(el: HTMLElement | SVGElement, style: unknown): string[] {
  const set: string[] = [];
  const put = (k: string, v: unknown) => {
    if (v == null || v === false) return;
    const name = k.startsWith("--") || k.includes("-") ? k : k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    el.style.setProperty(name, String(v));
    set.push(name);
  };
  if (typeof style === "string") {
    for (const decl of style.split(";")) {
      const i = decl.indexOf(":");
      if (i > 0) put(decl.slice(0, i).trim(), decl.slice(i + 1).trim());
    }
  } else if (style && typeof style === "object") {
    for (const [k, v] of Object.entries(style)) put(k, v);
  }
  return set;
}

/** Draws without a document: h() makes whatever `h` returns, and patch() only hands its children to `patch`. */
export interface Drawing { h(tag: string, props: Props, children: Child[]): unknown; patch(children: Child[]): void }
let drawing: Drawing | undefined;
/** For the React server HTML (not the package API): a component's own drawing code, run as React elements. */
export function drawAs(d: Drawing, run: () => void): void {
  drawing = d;
  try { run(); } finally { drawing = undefined; }
}

/** Plain-DOM element builder. Text is always text: there is no way to pass HTML. */
export function h<T extends Element = HTMLElement>(tag: string, props?: Props | null, ...children: Child[]): T {
  if (drawing) return drawing.h(tag, props ?? {}, children) as T;
  const doc = typeof document !== "undefined" ? document : undefined;
  if (!doc) throw new Error("agentic-ui: h() needs a document (call it after mount, not on import or on the server)");
  const el = (SVG_TAGS.has(tag) ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag)) as Element & { style: CSSStyleDeclaration };
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value == null || value === false) continue;
    if (key === "class") {
      const cls = Array.isArray(value) ? value.filter(Boolean).join(" ") : String(value);
      if (cls) el.setAttribute("class", cls);
    } else if (key === "style") setStyle(el as HTMLElement, value);
    else if (key === "key") keys.set(el, String(value));
    else if (key === "opaque") opaque.add(el);
    else if (key === "text") el.textContent = String(value);
    else if (key.startsWith("on") && typeof value === "function") setHandler(el, key.slice(2).toLowerCase(), value as (e: Event) => unknown);
    else if (URL_ATTRS.has(key)) {
      const url = safeUrl(String(value), key === "href" && "download" in (props ?? {}));
      if (url != null) el.setAttribute(key, url);
    } else el.setAttribute(key, value === true ? "" : String(value));
  }
  append(el, children);
  return el as unknown as T;
}

function toNodes(children: Child[], doc: Document, out: Node[] = []): Node[] {
  for (const child of children) {
    if (Array.isArray(child)) toNodes(child, doc, out);
    // nodeType, not instanceof Node: a node from another frame's document fails instanceof.
    else if (child != null && child !== false) out.push(typeof child === "object" && "nodeType" in child ? child : doc.createTextNode(String(child)));
  }
  return out;
}

function append(el: Element, children: Child[]): void {
  for (const n of toNodes(children, el.ownerDocument)) el.appendChild(n);
}

const keyOf = (n: Node) => keys.get(n);

function same(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType) return false;
  if (a.nodeType !== 1) return true;
  const x = a as Element, y = b as Element;
  // A button is the same one only with the same classes: one that turned into another under the user's finger (or focus,
  // or a half-pressed key) would do the other's job.
  return x.namespaceURI === y.namespaceURI && x.tagName === y.tagName && keyOf(x) === keyOf(y) && (x.tagName !== "BUTTON" || x.className === y.className);
}

function patchElement(old: Element, next: Element): void {
  // Attributes: drop the ones that are gone, set the changed ones. The style attribute goes through the CSSOM.
  // A changed value / checked from data reaches what the control shows; unchanged ones keep the user's input.
  for (const { name } of [...old.attributes]) {
    if (next.hasAttribute(name)) continue;
    old.removeAttribute(name);
    if (name === "checked" && "checked" in old) (old as HTMLInputElement).checked = false;
  }
  for (const { name, value } of [...next.attributes]) {
    if (old.getAttribute(name) === value) continue;
    if (name === "style") {
      (old as HTMLElement).style.cssText = (next as HTMLElement).style.cssText;
      continue;
    }
    old.setAttribute(name, value);
    if (name === "value" && "value" in old) (old as HTMLInputElement).value = value;
    if (name === "checked" && "checked" in old) (old as HTMLInputElement).checked = true;
  }
  // Handlers: the kept node runs the newest closures.
  const oldMap = handlers.get(old) ?? {};
  const newMap = handlers.get(next) ?? {};
  for (const type of Object.keys(oldMap)) if (!(type in newMap)) setHandler(old, type, undefined);
  for (const [type, fn] of Object.entries(newMap)) setHandler(old, type, fn);
  if (opaque.has(next)) {
    opaque.add(old);
    return;
  }
  morph(old, [...next.childNodes]);
}

function morph(parent: Node, next: Node[]): void {
  const old = [...parent.childNodes];
  const keyed = new Map<string, Node>();
  for (const n of old) {
    const k = keyOf(n);
    if (k != null) keyed.set(k, n);
  }
  // 1. Match each new node to an old one (by key, else the next unkeyed old node of the same kind).
  const used = new Set<Node>();
  let cursor = 0;
  const matches = next.map((n) => {
    const k = keyOf(n);
    if (k != null) {
      const c = keyed.get(k);
      if (c && !used.has(c) && same(c, n)) return used.add(c), c;
      return undefined;
    }
    while (cursor < old.length && (used.has(old[cursor]!) || keyOf(old[cursor]!) != null)) cursor++;
    const c = old[cursor];
    if (c && same(c, n)) {
      cursor++;
      used.add(c);
      return c;
    }
    return undefined;
  });
  // 2. Remove what is gone first, so kept nodes rarely move (a moved node loses focus).
  for (const n of old) if (!used.has(n)) parent.removeChild(n);
  // 3. Update the kept nodes and put every node in place.
  next.forEach((n, i) => {
    const match = matches[i];
    let node: Node = n;
    if (match) {
      if (match.nodeType === 1) patchElement(match as Element, n as Element);
      else if (match.nodeValue !== n.nodeValue) match.nodeValue = n.nodeValue;
      node = match;
    }
    const current = parent.childNodes[i];
    if (current !== node) parent.insertBefore(node, current ?? null);
  });
}

/**
 * Makes parent's children match `children`, keeping every node that matches (same tag, same key, a button's classes), so focus,
 * scroll, text selection and open parts survive a redraw. Items with a `key` (their id) are matched by key.
 */
export function patch(parent: Element | ShadowRoot, ...children: Child[]): void {
  if (drawing) return drawing.patch(children);
  const doc = (parent as Node).ownerDocument ?? document;
  morph(parent, toNodes(children, doc));
}
