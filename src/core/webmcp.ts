// WebMCP: a card that asks the user for something is also a tool for an agent outside the page (ChatGPT's browser, Chrome).
// The agent calls it with values, they go into the card as if the user typed them, and the user presses the card's own
// button. Then the agent hears how it ended (the same as handle.screen()). Where the developer allows it, the agent sends it too.
// Registered in JavaScript: ChatGPT doesn't see a <form toolname> (tried in December 2026). Nothing is added to the page.
// The browser doesn't check what an agent sends, and cancels a running call when its tool goes: both are handled here.
import { closestAttr, kebab } from "./define.ts";
import { DEV, warn } from "./dev.ts";
import type { Asking } from "./settle.ts";
import type { ScreenState, WebMcpTool } from "./types.ts";

/** Replaced by the app's bundler; see dev.ts. */
declare const process: { env: Record<string, string | undefined> };

/** many: several of the options. toggle: on or off. */
export type ToolFieldType = "text" | "email" | "tel" | "url" | "number" | "date" | "textarea" | "select" | "many" | "toggle";
export type ToolValue = string | boolean | string[];
export interface ToolField {
  name: string;
  type: ToolFieldType;
  /** What the agent reads about it. */
  about: string;
  options?: { value: string; text: string }[];
  min?: number;
  max?: number;
  /** many: the most of them. */
  most?: number;
  /** It still needs a value. One that has a value can be left out of the call. */
  needed?: boolean;
}
export interface Tool {
  /** The component's name, for a title that gives no tool name. */
  component: string;
  title: string;
  /** What calling it does, e.g. 'Fill in "New deal" for the user'. quoted: the title in it. */
  does: string;
  /** What else the card says. */
  about: (string | undefined)[];
  /** The words on the button the user presses. */
  button?: string;
  fields: ToolField[];
  /** Puts a value in the card, as if the user did, and draws it. */
  take(name: string, value: ToolValue): void;
  /** The agent filled in all it wanted to. */
  filled?(): void;
  /** Presses the card's button, for an agent that may. A card without it is always the user's to answer (Confirm). */
  send?: {
    /** What is wrong with it as it is, in words for the agent; nothing: it can go. */
    wrong(): string[];
    press(): void;
  };
}

type Reply = ScreenState | { text: string };
interface Offered {
  v: Asking;
  /** It was on the page: when it isn't any more, its tool has no use. */
  seen?: boolean;
  make: () => Tool;
  /** What the browser has of it, as text: registered again when it changes. */
  key?: string;
  name?: string;
  /** Ends the registration. */
  gone?: AbortController;
  /** The agent may press the button. */
  maySend?: boolean;
  /** The calls that wait for the answer. */
  waiting: ((reply: Reply) => void)[];
  /** Somebody pressed a button since the call began. agent: it was the agent. */
  sent?: boolean;
  agent?: boolean;
  /** The agent is getting its answer: the tool may change soon, not now. */
  closing?: boolean;
}
const offered = new WeakMap<HTMLElement, Offered>();
/** The names in use. Weak: a card taken off the page without destroy() can still be freed. */
const names = /* @__PURE__ */ new Map<string, WeakRef<Offered>>();
/** And then its tool goes as well. */
const freed = /* @__PURE__ */ new FinalizationRegistry<AbortController>((gone) => { gone.abort(); });

interface ModelContext extends EventTarget {
  registerTool?(tool: object, options: { signal: AbortSignal }): Promise<void> | undefined;
}
/** What the browser gives a page for its tools, under the names it has had so far. */
function api(root: HTMLElement): ModelContext | undefined {
  const doc = root.ownerDocument as (Document & { modelContext?: ModelContext }) | undefined;
  const win = doc?.defaultView as (Window & { origin?: string }) | null | undefined;
  if (!win || win.origin === "null") return undefined; // a sandboxed frame: not a place an agent can trust
  const on = doc!.modelContext ?? (win.navigator as Navigator & { modelContext?: ModelContext }).modelContext;
  return typeof on?.registerTool === "function" ? on : undefined;
}

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1).trimEnd()}…` : s);
/** Texts as sentences, one after the other. */
export const sentences = (texts: (string | undefined)[], max = 300): string =>
  texts.map((t) => cut((t ?? "").replace(/\s+/g, " ").trim(), max)).filter(Boolean).map((t) => (/[.!?\u2026]$/.test(t) ? t : `${t}.`)).join(" ");

const slug = (s: string) => s.slice(0, 200).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^a-z0-9]+/g, "_").slice(0, 60).replace(/^_+|_+$/g, "").replace(/_form$/, "");
/** A title in a sentence: in quotes, and short. */
export const quoted = (title: string, otherwise: string): string => (title ? `"${cut(title, 200)}"` : otherwise);
/** The names WebMCP takes. */
const NAME = /^[\w.-]{1,128}$/;
/** The most that is said about a field's choices. */
const MAX_CHOICES = 4000;

/** A field, as JSON Schema. */
function schemaOf(f: ToolField): object {
  const { type } = f, values = f.options?.map((o) => o.value) ?? [];
  const more = (f.options ?? []).filter((o) => o.text.toLowerCase() !== o.value.toLowerCase()).map((o) => `${o.value}: ${cut(o.text, 200)}`).join("; ");
  const description = [cut(f.about, 500), cut(more, MAX_CHOICES), type === "date" && "YYYY-MM-DD"].filter(Boolean).join(". ");
  if (type === "select") return { type: "string", enum: values, description };
  if (type === "many") return { type: "array", items: { type: "string", enum: values }, ...(f.most !== undefined && { maxItems: f.most }), description };
  if (type === "toggle") return { type: "boolean", description };
  if (type === "number") return { type, ...(f.min !== undefined && { minimum: f.min }), ...(f.max !== undefined && { maximum: f.max }), description };
  return { type: "string", ...(type === "date" && { format: "date" }), description };
}

const isDay = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s);

/** What the agent sent for a field, as the card takes it; or what it should have been. */
function read(f: ToolField, sent: unknown): { value: ToolValue } | { not: string } {
  const choices = f.options?.map((o) => o.value) ?? [], oneOf = () => cut(choices.map((c) => JSON.stringify(c)).join(", "), MAX_CHOICES);
  if (f.type === "toggle") return typeof sent === "boolean" ? { value: sent } : sent === "true" || sent === "false" ? { value: sent === "true" } : { not: "true or false" };
  if (f.type === "many") {
    const all = typeof sent === "string" ? [sent] : Array.isArray(sent) ? [...new Set(sent)] : undefined;
    // Not cut to what fits: the agent would hear that all of it went through.
    return all?.every((x) => choices.includes(x)) && all.length <= (f.most ?? Infinity) ? { value: all } : { not: `a list of ${f.most !== undefined ? `at most ${f.most} of ` : ""}these: ${oneOf()}` };
  }
  const text = typeof sent === "string" || (typeof sent === "number" && Number.isFinite(sent)) ? String(sent) : undefined;
  if (text === "") return { value: "" }; // taken out
  if (f.type === "select") return text !== undefined && choices.includes(text) ? { value: text } : { not: `one of these: ${oneOf()}` };
  if (f.type === "number") {
    const { min = -Infinity, max = Infinity } = f, n = text?.trim() ? Number(text) : NaN;
    return n >= min && n <= max && Number.isFinite(n) ? { value: text!.trim() } : { not: ["a number", min > -Infinity && `at least ${min}`, max < Infinity && `at most ${max}`].filter(Boolean).join(", ") };
  }
  if (f.type === "date") return text !== undefined && isDay(text) ? { value: text } : { not: "a date, YYYY-MM-DD" };
  return text !== undefined ? { value: text } : { not: "a text" };
}

/** What the app allows, as it is now: on the card, or on an element around it. */
function allowed({ ctx: { root, props } }: Asking) {
  const set = (props as { webmcp?: boolean | WebMcpTool }).webmcp, own: WebMcpTool = set && typeof set === "object" ? set : {}, around = closestAttr(root, "data-aui-webmcp");
  return { own, off: set === false || around === "off", submit: typeof own.submit === "boolean" ? own.submit : around === "submit" };
}

/** An agent calls the tool. */
function call(v: Asking, t: Offered, input: unknown): Reply | Promise<Reply> {
  const { root } = v.ctx;
  if (!root.isConnected) { // taken off the page without destroy()
    setTimeout(() => dropTool(root));
    return { text: "This card is not on the page any more. Nothing was changed." };
  }
  if (v.answered || v.phase === "done" || v.phase === "cancelled") return v.ctx.screen();
  const now = allowed(v); // the app may have changed its mind since the tool was drawn
  if (now.off) {
    setTimeout(() => dropTool(root, OFF));
    return { text: `${OFF} Nothing was changed.` };
  }
  const wait = () => new Promise<Reply>((reply) => { t.waiting.push(reply); });
  if (v.phase !== "idle") { // on its way already
    t.sent = true;
    return wait();
  }
  const { fields } = t.make(), taken: [string, ToolValue][] = [], wrong: string[] = [];
  for (const [name, sent] of input && typeof input === "object" && !Array.isArray(input) ? Object.entries(input) : []) {
    if (sent == null) continue; // nothing to say about it
    const f = fields.find((x) => x.name === name), got = f ? read(f, sent) : undefined;
    if (!got) wrong.push(`there is no field ${JSON.stringify(cut(name, 100))}`);
    else if ("not" in got) wrong.push(`${JSON.stringify(name)} takes ${got.not}`);
    else taken.push([name, got.value]);
  }
  if (wrong.length) return { ...v.ctx.screen(), text: sentences(["Nothing was changed", ...wrong.slice(0, 20).map((w) => w[0]!.toUpperCase() + w.slice(1))], MAX_CHOICES) };

  const out = wait(); // first: while a call waits, the tool stays as it is
  for (const [name, value] of taken) t.make().take(name, value);
  t.make().filled?.();
  const { send, title } = t.make();
  if (!t.maySend || !now.submit || !send) {
    root.setAttribute("data-agent", ""); // the card stands out: it waits for the user (primitives.css)
    root.scrollIntoView?.({ block: "nearest" });
    return out;
  }
  const missing = send.wrong();
  if (!missing.length) {
    t.agent = v.byAgent = true;
    send.press();
    if (v.phase === "idle") v.byAgent = false; // a step further, or nothing went out
  }
  // Nothing went out. A failure has told the agent already.
  if (t.waiting.length && !t.sent && v.phase === "idle") {
    answer(v, t, { ...v.ctx.screen(), text: sentences([`Not sent: ${quoted(title, "the form")} isn't complete. What you filled in is in the card`, ...missing.slice(0, 20)]) });
  }
  return out;
}

/** The calls that wait hear how it ended. The tool changes or goes after that: before, the browser would cancel them. */
function answer(v: Asking, t: Offered, reply: Reply): void {
  for (const tell of t.waiting.splice(0)) tell(reply);
  t.sent = t.agent = false;
  t.closing = true;
  v.ctx.root.removeAttribute("data-agent");
  setTimeout(() => {
    t.closing = false;
    if (offered.get(v.ctx.root) === t) offerTool(v, t.make);
  });
}
/** How it ended. The agent's own doing isn't told as the user's. */
function ended(v: Asking, t: Offered): Reply {
  const screen = v.ctx.screen();
  return t.agent && screen.phase === "done" ? { ...screen, text: `You sent ${quoted(t.make().title, "it")}, and it went through. The user didn't check it first.` } : screen;
}

/** The agent gave up: what it filled in stays, for the user. One listener for all cards: one each would keep them in memory. */
function stopped(e: Event): void {
  const t = names.get((e as Event & { toolName?: string }).toolName ?? "")?.deref();
  if (!t?.waiting.length) return;
  t.waiting = [];
  t.sent = t.agent = false;
  t.v.ctx.root.removeAttribute("data-agent");
  offerTool(t.v, t.make);
}

function create(v: Asking, on: ModelContext, make: () => Tool): Offered {
  const { root } = v.ctx, t: Offered = { v, make, waiting: [] };
  // The first version fires its events on the window. The same listener twice is one.
  for (const x of [on, root.ownerDocument.defaultView]) x?.addEventListener?.("toolcancel", stopped);
  setTimeout(() => { t.seen ||= root.isConnected; }); // built first, then put on the page
  return t;
}

function withdraw(t: Offered): void {
  if (t.name && names.get(t.name)?.deref() === t) names.delete(t.name);
  t.gone?.abort();
  t.gone = t.key = undefined;
}

/**
 * What the browser calls. It keeps this for as long as the page is open, so this must not keep the card: only the weak
 * reference is in its scope (a function inside register() would share that one's, with the card in it).
 */
const caller = (self: WeakRef<Offered>) => (input: unknown): Promise<Reply> => {
  const t = self.deref();
  return Promise.resolve(t ? call(t.v, t, input) : { text: "This card is not on the page any more. Nothing was changed." });
};

/** Gives the tool to the browser, under the first free name. */
function register(v: Asking, t: Offered, on: ModelContext, base: string, tool: object, n = 1): void {
  const named = (i: number) => (i > 1 ? `${base.slice(0, 120)}_${i}` : base);
  // Cards the app took off the page without destroy(): the agent shouldn't see them, nor should they keep a name.
  for (const other of [...names.values()]) {
    const x = other.deref();
    if (x && x !== t && x.seen && !x.v.ctx.root.isConnected) dropTool(x.v.ctx.root);
  }
  while (names.get(named(n))?.deref()) n++;
  const name = named(n), gone = new AbortController(), self = new WeakRef(t);
  t.name = name;
  t.gone = gone;
  names.set(name, self);
  freed.register(t, gone);
  const failed = (e: unknown) => {
    if (t.gone !== gone) return; // it was us
    withdraw(t);
    // The page has a tool of that name, or another copy of the library does.
    if ((e as Error | null)?.name === "InvalidStateError" && n < 50) register(v, t, on, base, tool, n + 1);
  };
  try { Promise.resolve(on.registerTool!({ name, ...tool, execute: caller(self) }, { signal: gone.signal })).catch(failed); } catch (e) { failed(e); }
}

const OFF = "This card no longer takes anything from an agent.";
/** The card is gone, or no longer asks: so is its tool. An agent that still waits is told. */
export function dropTool(root: HTMLElement, why = "The card was taken off the page before the user answered."): void {
  const t = offered.get(root);
  if (!t) return;
  offered.delete(root);
  root.removeAttribute("data-agent");
  if (!t.waiting.length) return withdraw(t);
  for (const tell of t.waiting.splice(0)) tell({ text: why });
  setTimeout(() => withdraw(t));
}

/** At the start of every draw of a card that asks: its tool is there while the user can answer, and says what the card says. */
export function offerTool(v: Asking, make: () => Tool): void {
  const { root, view } = v.ctx;
  let t = offered.get(root);
  if (t) t.make = make;
  const { own, off, submit } = allowed(v);
  if (off && !t?.closing) return dropTool(root, OFF);
  if (t?.waiting.length) {
    if (!v.answered && (v.phase === "busy" || v.phase === "cancelling" || v.phase === "checking")) t.sent = true;
    else if (v.answered || t.sent || v.phase !== "idle") answer(v, t, ended(v, t));
    return;
  }
  if (t?.closing) return;
  const on = api(root);
  if (!on || view !== "ready" || v.phase !== "idle" || v.answered) return dropTool(root);

  const tool = make();
  if (!t) offered.set(root, (t = create(v, on, make)));
  t.seen ||= root.isConnected;
  t.maySend = !!tool.send && submit;
  const named = typeof own.name === "string" && NAME.test(own.name);
  if (DEV) if (process.env.NODE_ENV !== "production") {
    if (own.name !== undefined && !named && !v.warned.includes("webmcp")) {
      v.warned.push("webmcp");
      warn(`${tool.component}: webmcp.name ${JSON.stringify(own.name)} is not a name WebMCP takes (letters, digits, "_", "-" and ".", up to 128); the card's own is used.`);
    }
  }
  const base = named ? own.name! : `${slug(tool.title) || slug(kebab(tool.component))}_form`;
  const offer = {
    description: sentences([
      ...(typeof own.description === "string" && own.description ? [own.description] : [tool.does, ...tool.about].map((x) => x && cut(x, 300))),
      tool.fields.length ? "What you leave out keeps its value" : "",
      t.maySend ? "Calling it also sends it: the user doesn't check it first" : `Nothing happens until the user checks it and presses ${tool.button ? `"${cut(tool.button, 80)}"` : "the button"}. Don't press it for them`,
    ], 1000),
    inputSchema: {
      type: "object", properties: Object.fromEntries(tool.fields.map((f) => [f.name, schemaOf(f)])),
      required: tool.fields.filter((f) => f.needed).map((f) => f.name), additionalProperties: false,
    },
  };
  const key = JSON.stringify([base, offer]);
  if (t.key === key) return;
  withdraw(t);
  t.key = key;
  register(v, t, on, base, offer);
}
