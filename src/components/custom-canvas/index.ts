// CustomCanvas: a canvas drawn from simple blocks (headings, text, key values, checklists, callouts, tables) the user and the agent
// shape together, and CustomCanvas.Card, an optional box about it for the chat. The user ticks checklists and edits what is editable in
// place: shared after a pause (core/draft.ts) and merged with what the app sends meanwhile.
import { control } from "../../core/control.ts";
import { holdCaret } from "../../core/caret.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { createDraft, type Draft } from "../../core/draft.ts";
import { fire, reasonOf } from "../../core/fire.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { stateBlock } from "../../core/state.ts";
import type { Component, ComponentDef, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { Badge } from "../../primitives/Badge.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { ProgressBar } from "../../primitives/ProgressBar.ts";
import { allRows, readRows, setCell } from "../../primitives/table-rows.ts";
import { bone, skeletonLines } from "../../primitives/Skeleton.ts";
import { CARD_TRACKS, cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { schema } from "./schema.gen.ts";
import { customLabels, customParts } from "./labels.ts";
import type { CustomCanvasBlock, CustomCanvasButton, CustomCanvasCardProps, CustomCanvasData, CustomCanvasProps, CustomCanvasStatus } from "./types.ts";

export type {
  CustomCanvasBlock, CustomCanvasButton, CustomCanvasCardProps, CustomCanvasData, CustomCanvasItem, CustomCanvasLabel, CustomCanvasPart, CustomCanvasProps, CustomCanvasStatus,
} from "./types.ts";

type Ctx = RenderContext<CustomCanvasData, never, CustomCanvasProps>;

/** The most blocks, rows of a block and footer buttons shown; the rest are cut. */
const MAX = 50;
const MAX_BUTTONS = 4;
const TONE_ICON: Record<string, IconName> = { info: "info", success: "check", warning: "alert", error: "alert" };

// ---------- the data, with everything wrong dropped ----------

/** A row or a block as drawn. at: its place in the app's list, where the user's change is written. */
interface Row { id: string; at: number; label: string; value: string; done: boolean; hint?: string }
interface Block { id: string; at: number; type: CustomCanvasBlock["type"]; text: string; items: Row[]; tone: string; editable: boolean; rows?: string[][]; header?: boolean }
interface Model {
  canvasTitle?: string; eyebrow?: string; title: string; subtitle?: string; status?: Required<CustomCanvasStatus>;
  blocks: Block[]; buttons: CustomCanvasButton[]; footnote?: string;
}

/** Text, or a number the agent sent as one; its line breaks as a field has them. */
const text = (v: unknown): string | undefined =>
  typeof v === "string" ? v.replace(/\r\n?/g, "\n") : typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;
const oneOf = <T extends string>(v: unknown, list: readonly T[], fallback: T): T => (list.includes(v as T) ? (v as T) : fallback);

/** The objects of a list, cut to its maximum, each with its place. */
function entries(raw: unknown, max: number): [Record<string, unknown>, number][] {
  return (Array.isArray(raw) ? raw.slice(0, max) : []).map((x, at) => [x, at] as [Record<string, unknown>, number]).filter(([x]) => x && typeof x === "object");
}

/** An id no other has: the agent may leave one out, or use it twice. */
function idOf(raw: unknown, at: number, seen: Set<string>): string {
  let id = text(raw) || `b${at + 1}`;
  while (seen.has(id)) id += `-${at + 1}`;
  seen.add(id);
  return id;
}

function clean(raw: unknown): Model {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const ids = new Set<string>();
  const blocks: Block[] = [];
  for (const [b, at] of entries(d.blocks, MAX)) {
    const type = oneOf(b.type, ["heading", "text", "keyValue", "checklist", "callout", "table"], "" as CustomCanvasBlock["type"]);
    const words = text(b.text) ?? "";
    const editable = b.editable === true;
    const rows = type === "table" ? readRows(b.rows) : undefined;
    const rowIds = new Set<string>();
    const items = type === "keyValue" || type === "checklist"
      ? entries(b.items, MAX).filter(([x]) => text(x.label)).map(([x, i]): Row => ({
        id: idOf(x.id, i, rowIds), at: i, label: text(x.label)!, value: (text(x.value) ?? "").replace(/\n/g, " "), done: x.done === true, hint: text(x.hint),
      }))
      : [];
    // Nothing to show or to write in: not a block.
    if (!type || (rows ? !rows.length : type === "keyValue" ? !items.length : type !== "checklist" && !words && !(type === "text" && editable))) continue;
    blocks.push({ id: idOf(b.id, at, ids), at, type, text: words, items, tone: oneOf(b.tone, ["info", "success", "warning", "error"], "info"), editable, ...(rows && { rows, header: b.header !== false }) });
  }
  const status = d.status as Partial<CustomCanvasStatus> | undefined;
  const statusLabel = status && typeof status === "object" ? text(status.label) : undefined;
  const buttonIds = new Set<string>();
  return {
    canvasTitle: text(d.canvasTitle),
    eyebrow: text(d.eyebrow),
    title: text(d.title) ?? "",
    subtitle: text(d.subtitle),
    status: statusLabel ? { label: statusLabel, tone: oneOf(status!.tone, ["neutral", "primary", "success", "warning", "error"], "neutral") } : undefined,
    blocks,
    buttons: entries(d.buttons, MAX_BUTTONS)
      .map(([b]) => ({ id: text(b.id) ?? "", label: text(b.label) ?? "", primary: b.primary === true }))
      .filter((b) => b.id && b.label && !buttonIds.has(b.id) && !!buttonIds.add(b.id)),
    footnote: text(d.footnote),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** What a block says, wherever it stands in the list. */
const said = (b: Block) => JSON.stringify(b, (k, x) => (k === "at" ? undefined : x));

// ---------- the canvas's own state ----------

interface View {
  ctx: Ctx;
  id: string;
  draft: Draft<Model>;
  /** What the app last gave: what differs from it is the user's. */
  given: Model;
  /** The app's data the draft's base was read from (or what was last sent). */
  raw: unknown;
  /** The field the user has written in since they entered it: it keeps their text, whatever arrives. */
  typing: string | null;
  /** Blocks the agent changed (and how often: each time flashes), and the rows it added, until the user changes the block. */
  agent: Map<string, number>;
  fresh: Set<string>;
  /** Why the next share happens. */
  reason: "edit" | "check" | "action" | undefined;
  /** What the live region says. */
  say: string;
  /** The footer button at work, and why the last one failed. */
  busy: string | null;
  error: string;
  /** The last draw showed the canvas: what comes in next is a change. */
  ready: boolean;
  sending: boolean;
  painting: boolean;
  gone: boolean;
}
const views = new WeakMap<HTMLElement, View>();
const keyOf = (block: string, item?: string | null) => JSON.stringify([block, item ?? null]);

function view(ctx: Ctx): View {
  let v = views.get(ctx.root);
  if (!v) {
    const made: View = {
      ctx, id: uid("aui-cus"), draft: createDraft(clean(ctx.data), same, () => send(made)), given: clean(ctx.data), raw: ctx.data, typing: null, agent: new Map(), fresh: new Set(),
      reason: undefined, say: "", busy: null, error: "", ready: false, sending: false, painting: false, gone: false,
    };
    views.set(ctx.root, (v = made));
  }
  v.ctx = ctx;
  return v;
}

/** The app's data with what the user changed written in; everything else goes back as it came. */
function outgoing(v: View): CustomCanvasData {
  const raw = v.raw as CustomCanvasData;
  const was = clean(raw);
  if (same(was, v.draft.model)) return raw;
  const blocks = [...raw.blocks];
  v.draft.model.blocks.forEach((b, i) => {
    const old = was.blocks[i]!;
    if (same(b, old)) return;
    const next = { ...blocks[b.at]! };
    if (b.text !== old.text) next.text = b.text;
    if (b.rows && !same(b.rows, old.rows)) next.rows = allRows(b.rows, next.rows);
    b.items.forEach((row, j) => {
      const before = old.items[j]!;
      if (same(row, before)) return;
      const items = (next.items = [...next.items!]);
      items[row.at] = { ...items[row.at]!, ...(row.value !== before.value && { value: row.value }), ...(row.done !== before.done && { done: row.done }) };
    });
    blocks[b.at] = next;
  });
  return { ...raw, blocks };
}

function send(v: View): void {
  const data = (v.raw = outgoing(v));
  const reason = v.reason ?? "edit";
  v.reason = undefined;
  v.sending = true;
  try {
    // Removed: there is nothing left to draw, only the app to tell.
    if (v.gone) v.ctx.emit("dataChange", { data, reason });
    else v.ctx.setData(data, reason);
  } finally { v.sending = false; }
  if (!v.gone) paint(v);
}

const sameSize = (...tables: (string[][] | undefined)[]) => tables.every((t) => t?.length === tables[0]!.length && t[0]!.length === tables[0]![0]!.length);
/** `next` with what the user has on top of `base`: what the app changed wins, except in the field they are writing in. */
function merge(v: View, base: Model, mine: Model, next: Model, mark: boolean): Model {
  const byId = <T extends { id: string }>(list: T[] | undefined) => new Map((list ?? []).map((x) => [x.id, x]));
  const was = byId(base.blocks), have = byId(mine.blocks);
  const pick = <T,>(key: string, old: T, my: T, now: T): T => (now === old || v.typing === key ? my : now);
  return {
    ...next,
    blocks: next.blocks.map((b) => {
      const old = was.get(b.id), my = have.get(b.id);
      const oldRows = byId(old?.items), myRows = byId(my?.items);
      if (mark && (!old || said(old) !== said(b))) {
        v.agent.set(b.id, (v.agent.get(b.id) ?? 0) + 1);
        if (old) for (const r of b.items) if (!oldRows.has(r.id)) v.fresh.add(keyOf(b.id, r.id));
      }
      if (!old || !my || my.type !== b.type) return b;
      return {
        ...b,
        text: pick(keyOf(b.id), old.text, my.text, b.text),
        // A table of another size is another table: only one as large keeps what the user wrote.
        ...(b.rows && { rows: sameSize(b.rows, old.rows, my.rows) ? b.rows.map((row, r) => row.map((x, c) => pick(keyOf(b.id, `${r}:${c}`), old.rows![r]![c]!, my.rows![r]![c]!, x))) : b.rows }),
        items: b.items.map((r) => {
          const o = oldRows.get(r.id), m = myRows.get(r.id);
          return o && m ? { ...r, value: pick(keyOf(b.id, r.id), o.value, m.value, r.value), done: r.done === o.done ? m.done : r.done } : r;
        }),
      };
    }),
  };
}

/** The app's data, when it says something new. */
function receive(v: View): void {
  const { ctx, draft } = v;
  const next = clean(ctx.data);
  const base = draft.base;
  if (draft.news(next)) {
    if (!v.sending) v.given = next;
    // Not the agent's change: the first data after loading, or the app's answer to the user's own.
    const mark = v.ready && !v.sending && ctx.view === "ready";
    const before = new Map(v.agent);
    const model = merge(v, base, draft.model, next, mark);
    const count = [...v.agent].filter(([id, n]) => before.get(id) !== n).length;
    if (count) v.say = ctx.label("agentUpdated", count);
    v.raw = ctx.data;
    draft.take(next, model);
  } else if (same(next, draft.base)) v.raw = ctx.data;
  v.ready = ctx.view === "ready";
}

// ---------- what the user does ----------

/** The user changed a field: kept at once, shared after the pause. */
function changed(v: View, target: EventTarget | null): void {
  const el = target as HTMLInputElement | HTMLTextAreaElement;
  const id = el.getAttribute("data-block");
  const item = el.getAttribute("data-item");
  const block = v.draft.model.blocks.find((b) => b.id === id);
  if (id == null || !block) return;
  const waiting = !same(v.draft.model, v.draft.base);
  const tick = el.type === "checkbox";
  const done = (el as HTMLInputElement).checked;
  const now: Block = item == null ? { ...block, text: el.value }
    : block.rows ? { ...block, rows: setCell(block.rows, item, el.value) }
    : { ...block, items: block.items.map((r) => (r.id !== item ? r : tick ? { ...r, done } : { ...r, value: el.value })) };
  v.draft.model = { ...v.draft.model, blocks: v.draft.model.blocks.map((b) => (b === block ? now : b)) };
  if (!tick) v.typing = keyOf(id, item);
  v.reason = tick && v.reason !== "edit" ? "check" : "edit";
  const marked = v.agent.delete(id);
  for (const r of block.items) v.fresh.delete(keyOf(id, r.id));
  if (tick) {
    const n = v.ctx.format.number;
    v.say = v.ctx.label(done ? "ticked" : "unticked", block.items.find((r) => r.id === item)?.label, n(now.items.filter((r) => r.done).length), n(now.items.length));
  }
  v.ctx.track("edited", { step: id });
  v.draft.later();
  // A key changes nothing else on the canvas, unless it is the first one.
  if (tick || marked || waiting === same(v.draft.model, v.draft.base)) paint(v);
}

/** The user left a field: what they wrote is shared now. */
function left(v: View): void {
  if (v.painting) return; // a block that moves takes the focus with it for a moment
  v.typing = null;
  v.draft.flush();
}

async function press(v: View, b: CustomCanvasButton): Promise<void> {
  if (v.busy) return;
  v.draft.flush(); // the agent sees what the button acts on
  v.busy = b.id;
  v.error = "";
  v.ctx.track("action_clicked", { step: b.id });
  paint(v);
  let had = false;
  try {
    const change = await fire(v.ctx, "action", { id: b.id, data: outgoing(v) });
    if (v.gone) return;
    had = !!focusIn(v.ctx.root);
    if (typeof v.ctx.props.onAction === "function") v.say = v.ctx.label("actionDone", b.label);
    if (change && typeof change === "object") {
      const data = outgoing(v);
      const was = clean(data);
      v.raw = { ...data, ...change };
      if ("blocks" in change) v.given = clean(v.raw);
      v.draft.model = merge(v, was, was, clean(v.raw), false);
      v.reason = "action";
      v.draft.flush();
    }
  } catch (err) {
    if (v.gone) return;
    v.error = reasonOf(err, v.ctx.label("actionFailed", b.label));
    v.ctx.track("action_failed", { step: b.id });
  }
  v.busy = null;
  paint(v);
  // The button is gone with its work done: the user goes on from the canvas's title, not from the top of the page.
  if (had && unfocused()) focusOn(v.ctx.root.querySelector<HTMLElement>("h2"));
}

// ---------- drawing ----------

const eyebrow = (ctx: Ctx, words?: string) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon("doc", 12), words ?? ctx.label("eyebrow"));
const status = (ctx: Ctx, d: Model) => d.status && Badge({ ...d.status, className: ctx.part("status") });

function progress(ctx: Ctx, rows: Row[]): HTMLElement {
  const done = rows.filter((r) => r.done).length;
  const words = ctx.label("progress", ctx.format.number(done), ctx.format.number(rows.length));
  return h("div", { class: "aui-custom__head" },
    h("span", { class: `aui-num ${ctx.part("progress")}` }, words),
    ProgressBar({ value: done, max: rows.length || 1, label: ctx.label("progressBar"), valueText: words, tone: "success" }));
}

const callout = (ctx: Ctx, b: Block) => h("div", { key: "body", class: ctx.part("callout"), "data-tone": b.tone, role: b.tone === "warning" || b.tone === "error" ? "note" : null },
  Icon(TONE_ICON[b.tone]!, 16), h("p", {}, h("span", { class: "aui-sr" }, ctx.label(b.tone)), b.text));

/** The rows of a keyValue block, as text. */
const value = (ctx: Ctx, r: Row) => r.value || h("span", { class: "aui-custom__unset" }, ctx.label("notSet"));

/** A table; editable, every cell under the header row is a field. */
function table(v: View, b: Block, i: number): HTMLElement {
  const { ctx: { part, label, format: { number } }, draft: { model: { blocks } } } = v, rows = b.rows!, above = blocks[i - 1];
  const name = above?.type === "heading" ? above.text : label("table"), columnOf = (c: number) => (b.header && rows[0]![c]) || label("column", number(c + 1));
  const row = (cells: string[], r: number, tag: "th" | "td") => h("tr", { key: r }, cells.map((x, c) => h(tag, { key: c, class: part("cell"), ...(tag === "th" && { scope: "col" }) }, b.editable && tag === "td"
    ? h("input", { ...control("input", "block", b.id, `${r}:${c}`), class: part("input"), type: "text", value: x, "data-block": b.id, "data-item": `${r}:${c}`, autocomplete: "off", "aria-label": label("cell", columnOf(c), number(r + 1)) })
    : x)));
  // Many columns scroll in their own box; without a field in it the keyboard needs the box itself.
  return h("div", { key: "body", class: "aui-custom__tablebox", ...(!b.editable && rows[0]!.length > 6 && { tabindex: 0, role: "region", "aria-label": name }) }, h("table", { class: part("table"), "aria-label": name },
    b.header && h("thead", {}, row(rows[0]!, 0, "th")), h("tbody", {}, rows.map((x, r) => (b.header && !r ? null : row(x, r, "td"))))));
}

function body(v: View, b: Block, i: number): Child {
  const { ctx, draft } = v;
  const { part, label } = ctx;
  const id = (row: Row) => `${v.id}-${i}-${row.at}`;
  if (b.type === "heading") return h("h3", { key: "body", class: part("heading") }, b.text);
  if (b.type === "callout") return callout(ctx, b);
  if (b.rows) return table(v, b, i);
  if (b.type === "text") {
    if (!b.editable) return h("p", { key: "body", class: part("text") }, b.text);
    const above = draft.model.blocks[i - 1];
    return h("textarea", {
      ...control("input", "block", b.id), key: "body", class: part("field"), rows: 3, "data-block": b.id, placeholder: label("placeholder"),
      "aria-label": above?.type === "heading" ? above.text : label("text"),
    }, b.text);
  }
  if (b.type === "keyValue") {
    return h("dl", { key: "body", class: part("values") }, b.items.map((r) => h("div", { key: r.id, class: part("row") },
      h("dt", {}, b.editable ? h("label", { for: id(r) }, r.label) : r.label),
      h("dd", {},
        b.editable
          ? h("input", { ...control("input", "block", b.id, r.id), class: part("input"), type: "text", id: id(r), value: r.value, "data-block": b.id, "data-item": r.id, autocomplete: "off", placeholder: label("notSet"), "aria-describedby": r.hint ? `${id(r)}-h` : null })
          : value(ctx, r),
        r.hint && h("small", { class: part("hint"), id: `${id(r)}-h` }, r.hint)))));
  }
  return h("div", { key: "body" },
    progress(ctx, b.items),
    b.items.length > 0 && h("ul", { class: part("list") }, b.items.map((r) => {
      const isNew = v.fresh.has(keyOf(b.id, r.id));
      return h("li", { key: r.id }, h("label", { class: part("item"), for: id(r), "data-done": r.done || null, "data-new": isNew || null },
        h("input", { ...control("input", "block", b.id, r.id), class: part("check"), type: "checkbox", id: id(r), checked: r.done, "data-block": b.id, "data-item": r.id, "aria-describedby": r.hint ? `${id(r)}-h` : null }),
        h("span", { class: "aui-custom__words" }, h("b", {}, r.label), r.hint && h("small", { class: part("hint"), id: `${id(r)}-h` }, r.hint)),
        isNew && h("span", { class: part("new") }, label("newItem"))));
    })));
}

function page(v: View): HTMLElement {
  const { ctx, draft: { model: d, base } } = v;
  const { part, label } = ctx;
  const title = `${v.id}-t`;
  const shared = same(d, base);
  // Nothing in it takes the focus: the keyboard scrolls the canvas itself.
  const still = !d.blocks.some((b) => b.type === "checklist" ? b.items.length : b.editable && (b.type === "text" || b.type === "keyValue" || b.type === "table"));
  return h("div", { class: part("page") },
    h("div", { class: part("main"), ...(still && { tabindex: 0, role: "region", "aria-labelledby": title }) },
      h("article", {
        class: part("doc"), "aria-labelledby": title,
        oninput: (e: Event) => { if ((e.target as HTMLInputElement).type !== "checkbox") changed(v, e.target); },
        onchange: (e: Event) => { if ((e.target as HTMLInputElement).type === "checkbox") changed(v, e.target); },
        onfocusout: () => left(v),
      },
        h("header", { class: "aui-custom__top" },
          h("div", { class: "aui-custom__badges" }, eyebrow(ctx, d.eyebrow), status(ctx, d)),
          h("h2", { class: part("title"), id: title, tabindex: -1 }, d.title),
          d.subtitle && h("p", { class: part("subtitle") }, d.subtitle)),
        h("div", { class: part("blocks") }, d.blocks.map((b, i) => {
          const agent = v.agent.get(b.id);
          return h("section", { key: b.id, class: part("block"), "data-id": b.id, "data-type": b.type, "data-agent": agent ? String(agent % 2) : null },
            agent && h("span", { key: "mark", class: part("mark") }, Icon("sparkle", 11), label("updated")),
            body(v, b, i));
        })))),
    h("footer", { class: part("footer") }, h("div", { class: "aui-custom__bar" },
      h("div", { class: "aui-custom__notes" },
        d.footnote && h("span", { key: "note", class: part("footnote") }, d.footnote),
        h("span", { key: "error", class: part("error"), role: "alert", hidden: !v.error }, v.error && [Icon("alert", 13), h("span", {}, v.error)]),
        h("span", { key: "share", class: part("share"), "data-state": shared ? "shared" : "sharing" },
          shared ? Icon("check", 12) : h("span", { class: "aui-custom__pulse", "aria-hidden": "true" }), label(shared ? "shared" : "sharing"))),
      d.buttons.length > 0 && h("div", { class: "aui-custom__buttons" }, d.buttons.map((b) => h("button", {
        ...control("commit", "button", b.id), key: b.id, class: `aui-btn aui-btn--${b.primary ? "primary" : "ghost"} ${part("button")}`, type: "button",
        "aria-busy": v.busy === b.id ? "true" : null, "aria-disabled": v.busy ? "true" : null, onclick: () => void press(v, b),
      }, v.busy === b.id && h("span", { class: "aui-spinner", "aria-hidden": "true" }), b.label))))),
    h("div", { class: "aui-sr aui-custom__live", role: "status", "aria-live": "polite" }, v.say));
}

/** ctx with this canvas's icon on an empty state that names none. */
const withIcon = (ctx: Ctx): Ctx => (typeof ctx.view === "object" && ctx.view.kind === "empty" ? { ...ctx, view: { ...ctx.view, icon: ctx.view.icon ?? "doc" } } : ctx);

const boneRows = (widths: number[], first: (i: number) => Child) => h("div", { class: "aui-custom__sk-rows" },
  widths.map((w, i) => h("div", {}, first(i), bone(`${w}%`, "10px", { i }))));

/** The canvas's states, drawn as its own page: the blocks and the footer in bones, or a centered empty / error block. */
function pageState(ctx: Ctx, d: Model): void {
  const { part, label } = ctx;
  if (ctx.view !== "loading") {
    return patch(ctx.root, h("div", { class: `${part("page")} aui-custom__state` }, h("div", { class: "aui-custom__center" }, h("div", {}, stateBlock(withIcon(ctx))))));
  }
  patch(ctx.root, h("div", { class: `${part("page")} aui-custom__state`, role: "status", "aria-busy": "true", "aria-live": "polite" },
    h("span", { class: "aui-sr" }, label("loading")),
    h("div", { class: part("main") }, h("div", { class: part("doc") },
      h("div", { class: "aui-custom__top" },
        h("div", { class: "aui-custom__badges" }, d.eyebrow ? eyebrow(ctx, d.eyebrow) : bone("92px", "20px", { cls: "aui-bone--box" })),
        h("h2", { class: part("title") }, d.title || bone("46%", "18px")),
        bone("64%", "10px")),
      h("div", { class: part("blocks"), "aria-hidden": "true" },
        boneRows([38, 30, 46, 26], (i) => bone("22%", "9px", { i })),
        h("div", { class: "aui-custom__sk-heading" }, bone("30%", "12px", { i: 2 })),
        skeletonLines(3),
        boneRows([52, 40, 60], (i) => bone("18px", "18px", { cls: "aui-bone--box", i }))))),
    h("div", { class: part("footer"), "aria-hidden": "true" }, h("div", { class: "aui-custom__bar" },
      h("div", { class: "aui-custom__notes" }, bone("50%", "10px")),
      h("div", { class: "aui-custom__buttons" }, bone("88px", "36px", { cls: "aui-bone--box" }), bone("120px", "36px", { cls: "aui-bone--box" }))))));
}

const FIELDS = "[data-block]";
const fieldKey = (el: Element) => keyOf(el.getAttribute("data-block")!, el.getAttribute("data-item"));

function paint(v: View): void {
  const { ctx, draft } = v;
  if (ctx.size === "compact") return drawNarrow(withIcon(ctx), draft.model.title);
  if (ctx.view !== "ready") return pageState(ctx, draft.model);
  const drawing = page(v);
  // Nobody is in it before the first drawing (and the server has no page to ask).
  const back = !ctx.root.childElementCount ? () => {} : holdCaret(ctx.root, (was) => (was.matches(FIELDS) ? [...ctx.root.querySelectorAll<HTMLElement>(FIELDS)].find((el) => fieldKey(el) === fieldKey(was)) : undefined));
  v.painting = true;
  try {
    patch(ctx.root, drawing);
    // A field the user wrote in no longer follows its attribute.
    const rows = new Map<string, string | Row>();
    for (const b of draft.model.blocks) {
      rows.set(keyOf(b.id), b.text);
      b.rows?.forEach((row, r) => row.forEach((x, c) => rows.set(keyOf(b.id, `${r}:${c}`), x)));
      for (const r of b.items) rows.set(keyOf(b.id, r.id), r);
    }
    ctx.root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(FIELDS).forEach((el) => {
      const now = rows.get(fieldKey(el))!;
      if (typeof now === "string") { if (el.value !== now) el.value = now; }
      else if (el.type === "checkbox") (el as HTMLInputElement).checked = now.done;
      else if (el.value !== now.value) el.value = now.value;
    });
    back();
  } finally { v.painting = false; }
}

// ---------- for the agent ----------

const stepsOf = (d: Model) => d.blocks.flatMap((b) => (b.type === "checklist" ? b.items : []));
const named = (d: Model) => (d.title ? `"${d.title}"` : "The canvas");
const doneOf = (rows: Row[]) => (rows.length ? ` ${rows.filter((r) => r.done).length} of ${rows.length} steps are done.` : "");

/** The card's line: how many steps are done, else its status, else what it is. */
const line = (ctx: Ctx, d: Model): string | undefined => {
  const steps = stepsOf(d);
  return steps.length ? ctx.label("cardProgress", ctx.format.number(steps.filter((r) => r.done).length), ctx.format.number(steps.length)) : d.status?.label ?? d.eyebrow ?? d.subtitle;
};

/** The canvas: how far it is and what the user changed. Their words are in `edited`, by block (or block.row), never in the sentence. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  if (ctx.size === "compact") return narrowScreen(v.draft.model.title);
  const d = v.draft.model, edited: Record<string, { from: unknown; to: unknown }> = {};
  for (const b of d.blocks) {
    const was = v.given.blocks.find((x) => x.id === b.id);
    if (!was) continue;
    if (b.text !== was.text) edited[b.id] = { from: was.text, to: b.text };
    b.rows?.forEach((row, r) => row.forEach((x, c) => {
      const old = was.rows?.[r]?.[c];
      if (old !== undefined && x !== old) edited[`${b.id}.${r + 1}:${c + 1}`] = { from: old, to: x };
    }));
    for (const r of b.items) {
      const old = was.items.find((x) => x.id === r.id);
      if (old && r.value !== old.value) edited[`${b.id}.${r.id}`] = { from: old.value, to: r.value };
      if (old && r.done !== old.done) edited[`${b.id}.${r.id}`] = { from: old.done, to: r.done };
    }
  }
  const n = Object.keys(edited).length;
  return {
    text: `${named(v.given)} is on the screen.${doneOf(stepsOf(d))}${n ? ` The user changed ${n === 1 ? "one thing" : `${n} things`} in it.` : ""}${v.error ? ` A button didn't work: ${v.error}` : ""}`,
    shown: { status: d.status?.label, blocks: d.blocks.map((b) => b.id), buttons: d.buttons.map((b) => b.label) }, edited,
  };
}

// ---------- the definition ----------

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The canvas was first shown with its blocks." },
  edited: { doc: "The user changed a block for the first time: wrote in it or ticked a row. step: the block's id. Never what they wrote.", perStep: true },
  action_clicked: { doc: "The user pressed a footer button. step: its id.", perAttempt: true },
  action_failed: { doc: "A footer button's work failed (onAction threw or rejected). step: its id.", perAttempt: true },
  left: { doc: "The canvas was removed.", ends: true },
};

const WHEN_TO_USE = "None of the typed canvases fits: a plan, a brief, a runbook or a review shaped together from headings, text, key values, checklists, callouts and tables. Your action's prompt must say what the agent may change.";
const WHEN_NOT_TO_USE = "The content is a form, a table, an article, code or a report: use that canvas, whose type tells the agent how to behave. A one-off answer (a chat card).";

/** CustomCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<CustomCanvasData, never, CustomCanvasCardProps> = {
  name: "CustomCanvas.Card",
  tag: "aui-custom-canvas-card",
  block: "custom",
  kind: "read-only",
  meta: { title: "Custom canvas, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  parts: customParts,
  labels: customLabels,
  props: ["open"],
  events: { ready: READY_EVENT, open: OPEN_EVENT, retry: RETRY_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: CARD_TRACKS,
  describe: (ctx) => {
    const d = clean(ctx.data);
    return ctx.view === "ready" ? cardScreen(ctx, "canvas", d.title, "it", line(ctx, d)) : {};
  },
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  render(ctx) {
    const d = clean(ctx.data);
    drawCard(withIcon(ctx), d.title, line(ctx, d));
  },
};

export const CustomCanvas = /* @__PURE__ */ defineComponent<CustomCanvasData, never, CustomCanvasProps>({
  name: "CustomCanvas",
  tag: "aui-custom-canvas",
  block: "custom",
  kind: "canvas",
  meta: { title: "Custom canvas", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: customParts,
  labels: customLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    dataChange: {
      detail: "{ data: CustomCanvasData; reason: \"edit\" | \"check\" | \"action\" }",
      doc: "The user changed the canvas: 600 ms after they stop, when they leave the field, or when the canvas is removed. Controlled: pass data back. Uncontrolled: the component already kept it. reason \"edit\": they wrote in a text or a value; \"check\": they only ticked rows; \"action\": what onAction resolved with.",
    },
    action: {
      detail: "{ id: string; data: CustomCanvasData }",
      doc: "The user pressed a footer button; data is the canvas with everything they wrote. onAction may return a Promise: the button is busy until it settles. Resolve with the fields to change (a new status, say); throw or reject to show why it didn't work.",
    },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: TRACKS,
  describe,
  reports: [{ from: "onDataChange", means: "changed", result: "The user changed the canvas: pass on the new data, whose blocks hold what they wrote and ticked." }],
  canvas: { role: "other", editable: true },
  render(ctx) {
    const v = view(ctx);
    receive(v);
    paint(v);
    return (removed) => {
      if (!removed) return;
      v.gone = true;
      v.draft.flush();
    };
  },
  card: cardDef,
}, schema) as Omit<Component<CustomCanvasProps>, "Card"> & { readonly Card: Component<CustomCanvasCardProps> };
