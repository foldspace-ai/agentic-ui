// ArticleCanvas: an article the user and the agent write together, block by block, and
// ArticleCanvas.Card, an optional box about it for the chat. Each block is one editable element whose content only the user's browser and fill() write (patch() leaves
// it alone); markdown.ts turns it into the block's text and back, selection.ts keeps the caret. What the user writes is shared
// after a pause (core/draft.ts) and merged with what the app sends meanwhile.
import { control } from "../../core/control.ts";
import { setFieldValue, shift } from "../../core/caret.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { createDraft, type Draft } from "../../core/draft.ts";
import { fire, reasonOf } from "../../core/fire.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { stateBlock } from "../../core/state.ts";
import { motionOff } from "../../core/theme.ts";
import type { Component, ComponentDef, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { Avatar } from "../../primitives/Avatar.ts";
import { Badge } from "../../primitives/Badge.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { FILE_DROP_LABELS, FileDrop } from "../../primitives/FileDrop.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { createUploads, uploadRows, type Uploads } from "../../primitives/upload.ts";
import { allRows, MAX_ROWS, placeIn, readRows, setCell } from "../../primitives/table-rows.ts";
import { CARD_TRACKS, cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { schema } from "./schema.gen.ts";
import { articleLabels, articleParts } from "./labels.ts";
import { escapeMd, inline, plain, safeHref, tidy, toMd } from "./markdown.ts";
import { between, caretIn, rangeIn, select, textOf } from "./selection.ts";
import type { ArticleCanvasBlock, ArticleCanvasBlockType, ArticleCanvasCardProps, ArticleCanvasData, ArticleCanvasProps } from "./types.ts";

export type {
  ArticleCanvasBlock, ArticleCanvasBlockType, ArticleCanvasCardProps, ArticleCanvasData, ArticleCanvasLabel, ArticleCanvasPart, ArticleCanvasProps,
} from "./types.ts";

type Ctx = RenderContext<ArticleCanvasData, never, ArticleCanvasProps>;

/** The most blocks, items of a list and tags shown. */
const MAX = 200, MAX_ITEMS = 100, MAX_TAGS = 10;
/** The most columns the user can make. */
const MAX_COLUMNS = 10;
/** What a text can become, and all there is. */
const TEXTS: ArticleCanvasBlockType[] = ["p", "h2", "h3", "ul", "ol", "quote", "callout"];
const TYPES: ArticleCanvasBlockType[] = [...TEXTS, "image", "table"];
const TYPE_ICON: Record<ArticleCanvasBlockType, IconName> = { p: "pencil", h2: "heading", h3: "heading", ul: "list", ol: "list", quote: "quote", callout: "info", image: "image", table: "table" };
/** Typed at the start of a paragraph, with a space after it: the block becomes this type. */
const SHORTCUTS: [RegExp, ArticleCanvasBlockType][] = [[/^### /, "h3"], [/^## /, "h2"], [/^(-|\\\*) /, "ul"], [/^1\. /, "ol"], [/^> /, "quote"]];
/** Words a minute. */
const PACE = 230;

const isList = (t: ArticleCanvasBlockType) => t === "ul" || t === "ol";
const isHeading = (t: ArticleCanvasBlockType) => t === "h2" || t === "h3";

// ---------- the data, with everything wrong dropped ----------

/** A block as drawn: a list has items, an image its address and description, a table its rows, every other type has text. */
interface Block { id: string; type: ArticleCanvasBlockType; text: string; items: string[]; url?: string; alt?: string; rows?: string[][]; header?: boolean }
interface Model {
  kind?: string; icon: IconName; collection: string[]; title: string; subtitle: string; author?: string; tags: string[];
  blocks: Block[]; publishedAt?: string; url?: string;
}

/** Text, or a number the agent sent as one. */
const text = (v: unknown): string | undefined =>
  typeof v === "string" ? v.replace(/\r\n?/g, "\n") : typeof v === "number" && Number.isFinite(v) ? String(v) : undefined;
const oneLine = (v: unknown) => text(v)?.replace(/\s*\n\s*/g, " ");
const texts = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max) : []).map(text).filter((x) => x !== undefined);

/** An address an image may load from. */
const imageUrl = (v: unknown): string => { const url = (text(v) ?? "").trim(); return /^(https?:\/\/|\/(?![/\\]))/i.test(url) ? url : ""; };
const emptyRows = (): string[][] => Array.from({ length: 3 }, () => ["", "", ""]);
const filled = (rows: string[][]) => (rows.length ? rows : emptyRows());
/** The blocks, each with the app's own object it was read from. An id that is missing or used twice gets one of its own. */
function readBlocks(raw: unknown): [Block, ArticleCanvasBlock][] {
  const ids = new Set<string>(), out: [Block, ArticleCanvasBlock][] = [];
  (Array.isArray(raw) ? raw.slice(0, MAX) : []).forEach((b: ArticleCanvasBlock, i) => {
    if (!b || typeof b !== "object") return;
    const type = TYPES.includes(b.type) ? b.type : "p", list = isList(type);
    const items = texts(b.items, MAX_ITEMS);
    let id = text(b.id) || `b${i + 1}`;
    while (ids.has(id)) id += `-${i + 1}`;
    ids.add(id);
    if (type === "image") return void out.push([{ id, type, text: "", items: [], url: imageUrl(b.url), alt: oneLine(b.alt) ?? "" }, b]);
    if (type === "table") return void out.push([{ id, type, text: "", items: [], rows: filled(readRows(b.rows)), header: b.header !== false }, b]);
    out.push([{
      id, type,
      text: list ? "" : text(b.text) ?? items.join("\n"),
      items: !list ? [] : items.length ? items : (text(b.text) ?? "").split("\n").slice(0, MAX_ITEMS),
    }, b]);
  });
  return out;
}

function clean(raw: unknown): Model {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const blocks = readBlocks(d.blocks).map(([b]) => b);
  return {
    kind: text(d.kind),
    icon: (text(d.icon) || "doc") as IconName,
    collection: (text(d.collection) ?? "").split("/").map((x) => x.trim()).filter(Boolean),
    title: oneLine(d.title) ?? "",
    subtitle: oneLine(d.subtitle) ?? "",
    author: text(d.author),
    tags: texts(d.tags, MAX_TAGS).filter(Boolean),
    // An article with nothing in it is one empty paragraph to write in.
    blocks: blocks.length ? blocks : [{ id: "b1", type: "p", text: "", items: [] }],
    publishedAt: text(d.publishedAt),
    url: text(d.url),
  };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const paragraph = (id: string, words = ""): Block => ({ id, type: "p", text: words, items: [] });
/** The block as another type: its lines become a list's items, and back. */
const retype = (b: Block, type: ArticleCanvasBlockType): Block => {
  const words = isList(b.type) ? b.items.join("\n") : b.text;
  return isList(type) ? { id: b.id, type, text: "", items: words.split("\n").slice(0, MAX_ITEMS) } : { id: b.id, type, text: words, items: [] };
};

const countWords = (d: Model) => [d.title, d.subtitle, ...d.blocks.flatMap((b) => [b.text, ...b.items, ...(b.rows ?? []).flat()])].map(plain).join(" ").match(/\S+/g)?.length ?? 0;
const minutes = (words: number) => Math.max(1, Math.round(words / PACE));

// ---------- the canvas's own state ----------

/** Where the user goes after the next drawing: a block (and which item or cell of it), and the selection in it. */
interface Place { id: string; item?: number; cell?: string; at: [number, number] }
interface View {
  ctx: Ctx;
  id: string;
  draft: Draft<Model>;
  /** What the app last gave: what differs from it is the user's. */
  given: Model;
  /** The app's data the draft's base was read from (or what was last sent). */
  raw: unknown;
  /** The field or block the user has written in since they entered it: it keeps their text, whatever arrives. */
  typing: string | null;
  /** What the agent changed last (keyOf), until the user changes it; round tells one time from the next, so each flashes. */
  agent: Set<string>;
  round: number;
  note: string;
  /** The block the toolbar acts on, the selection in it, and which marks the selection has. */
  current: string | null;
  /** In a table: the cell, "row:column". */
  cell: string | null;
  at: [number, number];
  bold: boolean;
  italic: boolean;
  /** The link box: the text it is for, and the address it has. */
  link: { at: [number, number]; href: string; error: boolean } | null;
  /** Words are selected: the menu beside them shows. */
  menu: boolean;
  /** "/" on an empty line: the line, what was typed after it, and the option the arrows are on. */
  slash: { id: string; find: string; at: number } | null;
  /** The uploads of the images that aren't there yet, by block. */
  uploads: Map<string, Uploads>;
  /** The images whose address the user gave can't be used, and the addresses with no image. */
  wrong: Set<string>;
  broken: Set<string>;
  /** The selection whose menu the user closed with Escape: it stays closed until they select something else. */
  hushed: string;
  /** The pointer is down in the article: the menu waits until the selection is made. */
  held: boolean;
  reason: "edit" | "publish";
  /** What the live region says. */
  say: string;
  publishing: boolean;
  /** Why publishing failed. */
  error: string;
  /** Changed since it was published. */
  stale: boolean;
  /** What each block's element holds, so only what changed is written again. */
  shown: WeakMap<Element, string>;
  go: Place | null;
  /** The last draw showed the canvas: what comes in next is a change. */
  ready: boolean;
  sending: boolean;
  painting: boolean;
  gone: boolean;
}
const views = new WeakMap<HTMLElement, View>();
/** Names a block among the title and the summary. */
const keyOf = (id: string) => `b:${id}`;

function view(ctx: Ctx): View {
  let v = views.get(ctx.root);
  if (!v) {
    const made: View = {
      ctx, id: uid("aui-art"), draft: createDraft(clean(ctx.data), same, () => send(made)), given: clean(ctx.data), raw: ctx.data, typing: null, agent: new Set(), round: 0, note: "",
      current: null, cell: null, slash: null, uploads: new Map(), wrong: new Set(), broken: new Set(), at: [0, 0], bold: false, italic: false, link: null, menu: false, hushed: "", held: false, reason: "edit", say: "", publishing: false, error: "", stale: false, shown: new WeakMap(),
      go: null, ready: false, sending: false, painting: false, gone: false,
    };
    views.set(ctx.root, (v = made));
  }
  v.ctx = ctx;
  return v;
}

/** A block's element, or a cell's: a table has one for each. */
const editOf = (v: View, id: string | null, cell: string | null = null) => [...v.ctx.root.querySelectorAll<HTMLElement>("[data-edit]")]
  .find((el) => el.getAttribute("data-edit") === id && (cell == null || el.getAttribute("data-cell") === cell));
/** The element the toolbar acts on. */
const currentEdit = (v: View) => editOf(v, v.current, v.cell);
/** What an image has to write in: its description, or its address while it has none. */
const IMAGE_FIELDS = "[data-alt], [data-image-url]";
const imageField = (v: View, id: string) => [...v.ctx.root.querySelectorAll<HTMLElement>(IMAGE_FIELDS)].find((el) => (el.getAttribute("data-alt") ?? el.getAttribute("data-image-url")) === id);
const blockOf = (v: View, id: string | null | undefined) => v.draft.model.blocks.find((b) => b.id === id);
/** The block an event happened in. */
const editAt = (e: Event) => (e.target as Element).closest<HTMLElement>("[data-edit]");

/** The app's data with what the user changed written in; everything else goes back as it came, what isn't shown too. */
function outgoing(v: View): ArticleCanvasData {
  const raw = (v.raw && typeof v.raw === "object" ? v.raw : {}) as ArticleCanvasData;
  const was = clean(raw), now = v.draft.model;
  if (same(was, now)) return raw;
  const from = new Map(readBlocks(raw.blocks).map(([b, source]) => [b.id, { b, source }]));
  const out: ArticleCanvasData = { ...raw };
  for (const key of ["title", "subtitle", "publishedAt", "url"] as const) if (now[key] !== was[key]) out[key] = now[key]!;
  if (!same(now.blocks, was.blocks)) {
    out.blocks = now.blocks.map((b) => {
      const { b: old, source } = from.get(b.id) ?? {};
      if (source && source.id === b.id && same(old, b)) return source;
      const next: ArticleCanvasBlock = { ...source, id: b.id, type: b.type };
      for (const key of ["text", "items", "url", "alt", "rows", "header"] as const) delete next[key];
      if (b.type === "image") return { ...next, ...(b.url && { url: b.url }), alt: b.alt };
      if (b.rows) return { ...next, ...((!b.header || source?.header !== undefined) && { header: b.header }), rows: allRows(b.rows, source?.rows) };
      if (!isList(b.type)) return { ...next, text: b.text };
      return { ...next, items: [...b.items, ...(Array.isArray(source?.items) ? source.items.slice(MAX_ITEMS) : [])] };
    }).concat(Array.isArray(raw.blocks) ? raw.blocks.slice(MAX) : []);
  }
  return out;
}

function send(v: View): void {
  const data = (v.raw = outgoing(v)), reason = v.reason;
  v.reason = "edit";
  v.sending = true;
  try {
    // Removed: there is nothing left to draw, only the app to tell.
    if (v.gone) v.ctx.emit("dataChange", { data, reason });
    else v.ctx.setData(data, reason);
  } finally { v.sending = false; }
  if (!v.gone) paint(v);
}

/**
 * `next` with what the user has on top of `base`: what the app changed wins, except where they are writing. Blocks they removed
 * stay removed and blocks they added stay after the one they followed, unless the app changed them. changed: what it changed.
 */
function merge(v: View, base: Model, mine: Model, next: Model, changed: Set<string>): Model {
  const field = (key: "title" | "subtitle") => {
    if (next[key] === base[key]) return mine[key];
    if (v.typing === key) return mine[key];
    changed.add(key);
    return next[key];
  };
  const was = new Map(base.blocks.map((b) => [b.id, b])), have = new Map(mine.blocks.map((b) => [b.id, b]));
  const title = field("title"), subtitle = field("subtitle");
  if (same(next.blocks, base.blocks)) return { ...next, title, subtitle, blocks: mine.blocks };
  const blocks: Block[] = [];
  for (const b of next.blocks) {
    const my = have.get(b.id), key = keyOf(b.id);
    if (my && v.typing === key) blocks.push(my);
    else if (!same(was.get(b.id), b)) {
      changed.add(key);
      blocks.push(b);
    } else if (my) blocks.push(my);
  }
  const there = new Set(next.blocks.map((b) => b.id));
  mine.blocks.forEach((b, i) => {
    if (there.has(b.id) || (was.has(b.id) && v.typing !== keyOf(b.id))) return;
    blocks.splice(blocks.findIndex((x) => x.id === mine.blocks[i - 1]?.id) + 1, 0, b);
  });
  return { ...next, title, subtitle, blocks: blocks.length ? blocks : clean(null).blocks };
}

/** The app's data, when it says something new. */
function receive(v: View): void {
  const { ctx, draft } = v, next = clean(ctx.data), { base } = draft;
  if (draft.news(next)) {
    if (!v.sending) v.given = next;
    const changed = new Set<string>(), model = merge(v, base, draft.model, next, changed);
    if (next.publishedAt !== base.publishedAt) v.stale = false;
    // Not the agent's change: the first data after loading, none at all, or the app's answer to the user's own.
    if (v.ready && !v.sending && ctx.data && ctx.view === "ready" && changed.size) {
      const blocks = changed.size - Number(changed.has("title")) - Number(changed.has("subtitle"));
      v.agent = changed;
      v.round++;
      v.note = v.say = ctx.label("agentEdited", changed.has("title"), changed.has("subtitle"), blocks);
      if (next.publishedAt) v.stale = true;
    }
    v.raw = ctx.data;
    draft.take(next, model);
  } else if (same(next, draft.base)) v.raw = ctx.data;
  v.ready = ctx.view === "ready";
}

// ---------- what the user writes ----------

/** The user changed the article: drawn at once, shared after the pause. keys: what they changed. go: where they are then. */
function change(v: View, next: Partial<Model>, keys: string[], go?: Place | null): void {
  v.draft.model = { ...v.draft.model, ...next };
  for (const key of keys) v.agent.delete(key);
  v.typing = keys[keys.length - 1]!;
  if (v.draft.model.publishedAt) v.stale = true;
  v.ctx.track("edited", { step: v.typing.replace(/^b:/, "") });
  v.draft.later();
  if (go) v.go = go;
  paint(v);
}

/** Writes these blocks in the place of the one at i (or of `count` from there). */
function replace(v: View, i: number, blocks: Block[], go?: Place | null, count = 1): void {
  const list = [...v.draft.model.blocks], gone = list.splice(i, count, ...blocks);
  change(v, { blocks: list }, [...gone, ...blocks].map((b) => keyOf(b.id)), go);
}

let made = 0;
function newId(v: View): string {
  let id: string;
  do id = `b${Date.now().toString(36)}${(++made).toString(36)}`; while (blockOf(v, id));
  return id;
}

/** What an element holds: a cell's text, or the block's. */
const keyFor = (b: Block, cell: string | null) => {
  const [r, c] = cell ? placeIn(cell) : [];
  return JSON.stringify(cell ? b.rows![r!]?.[c!] : [isList(b.type) && b.type, b.text, b.items]);
};

/** What the block's element holds now. */
function read(edit: HTMLElement, b: Block): Block {
  if (!isList(b.type)) return { ...b, text: tidy(toMd(edit)) };
  // A browser may leave text beside the list, or no list at all.
  const items = [...edit.childNodes].flatMap((n) => (/^[UO]L$/.test(n.nodeName) ? [...n.childNodes] : [n]))
    .map((n) => tidy(n.nodeType === 3 ? escapeMd(n.nodeValue!) : toMd(n)));
  return { ...b, items: items.length > MAX_ITEMS ? items.slice(0, MAX_ITEMS) : items };
}

/** The user wrote in a block: its element already shows it. */
function wrote(v: View, edit: HTMLElement): void {
  const i = v.draft.model.blocks.findIndex((b) => b.id === edit.getAttribute("data-edit")), b = v.draft.model.blocks[i];
  if (!b) return;
  // A browser leaves a <br> in what it emptied: without it the placeholder shows.
  if (edit.childNodes.length === 1 && edit.firstChild!.nodeName === "BR") edit.replaceChildren();
  const cell = edit.getAttribute("data-cell");
  if (cell) {
    const [r, c] = placeIn(cell), words = tidy(toMd(edit));
    if (b.rows![r]?.[c] === words) return;
    const now = { ...b, rows: setCell(b.rows!, cell, words) };
    v.shown.set(edit, keyFor(now, cell));
    return replace(v, i, [now]);
  }
  const now = read(edit, b);
  if (isList(b.type) && !edit.querySelector("li")) {
    const words = now.items.join("\n");
    return replace(v, i, [paragraph(b.id, words)], { id: b.id, at: caretIn(edit) ?? [0, 0] });
  }
  const shortcut = b.type === "p" && SHORTCUTS.find(([re]) => re.test(now.text));
  if (shortcut && !shortcut[0].test(b.text)) {
    return replace(v, i, [retype({ ...now, text: now.text.replace(shortcut[0], "") }, shortcut[1])], { id: b.id, at: [0, 0] });
  }
  if (same(now, b)) return;
  // "/" on an empty line opens the menu; what follows narrows it, until a space after nothing was found.
  const find = b.type === "p" ? /^\/(.*)$/.exec(textOf(edit))?.[1] : undefined;
  const open = find != null && (v.slash?.id === b.id || (!find && !b.text)) && !(/\s/.test(find) && !choices(v, find).length);
  v.slash = open ? { id: b.id, find, at: 0 } : null;
  if (open && !choices(v, find).length) v.say = v.ctx.label("slashNone");
  v.shown.set(edit, keyFor(now, null));
  replace(v, i, [now]);
}

function oninput(v: View, e: Event): void {
  const el = e.target as HTMLTextAreaElement, key = el.getAttribute("data-field") as "title" | "subtitle" | null;
  if (key) return change(v, { [key]: el.value.replace(/\s*\n+\s*/g, " ") }, [key]);
  const image = el.getAttribute("data-alt");
  if (image != null) {
    const i = v.draft.model.blocks.findIndex((b) => b.id === image), b = v.draft.model.blocks[i];
    if (b) replace(v, i, [{ ...b, alt: el.value }]);
    return;
  }
  const edit = editAt(e);
  if (edit) wrote(v, edit);
}

/** The user left a field or a block: what they wrote is shared now. */
function left(v: View, e: FocusEvent): void {
  if (v.painting || v.link) return; // a block that moves takes the focus with it for a moment; the link box belongs to its block
  v.typing = null;
  const to = e.relatedTarget as Node | null;
  if (v.slash) {
    v.slash = null;
    paint(v);
  }
  if (v.menu && !(to && (e.target as Element).closest(".aui-article__block")?.contains(to))) {
    v.menu = false;
    paint(v);
  }
  v.draft.flush();
}

/** The block becomes another type; the user stays at the same words. */
function convert(v: View, type: ArticleCanvasBlockType, at: [number, number]): void {
  const i = v.draft.model.blocks.findIndex((b) => b.id === v.current), b = v.draft.model.blocks[i];
  if (b && b.type !== type) replace(v, i, [retype(b, type)], { id: b.id, at });
}

/** The document's own commands keep the browser's undo. */
const command = (v: View, name: string, value?: string): void => {
  try { v.ctx.root.ownerDocument.execCommand(name, false, value); } catch { /* no such command here: nothing changes */ }
};

/** A heading is bold and a quote is italic already: there the button would only take it away. */
const canMark = (v: View, b: Block | undefined, mark: "bold" | "italic") => !!b && !(mark === "bold" ? isHeading(b.type) || (b.header && v.cell?.startsWith("0:")) : b.type === "quote");

function mark(v: View, name: "bold" | "italic"): void {
  const edit = currentEdit(v);
  if (!edit || v.publishing || !canMark(v, blockOf(v, v.current), name)) return;
  // Pressed by keyboard: back to the words it is for.
  if (focusIn(v.ctx.root) !== edit) select(edit, ...v.at);
  command(v, name);
  wrote(v, edit);
  follow(v);
}

// ---------- the menu beside the selected words ----------

const selectionKey = (v: View) => `${v.current}:${v.cell}:${v.at.join("-")}`;

/** Escape: the menu goes, and the user is in the text with the same words selected. */
function closeMenu(v: View): void {
  const edit = currentEdit(v);
  v.menu = false;
  v.hushed = selectionKey(v);
  if (edit && focusIn(v.ctx.root) !== edit) select(edit, ...v.at); // before the button with the focus goes
  paint(v);
}

/** Puts the menu above the selected words, or below them where there is no room, and inside the canvas. */
function placeMenu(v: View): void {
  const menu = v.ctx.root.querySelector<HTMLElement>(".aui-article__menu"), edit = menu && currentEdit(v);
  const words = edit && rangeIn(edit)?.getBoundingClientRect?.();
  if (!menu || !words) return; // the focus is in the menu: it stays where it is
  const view = menu.closest(".aui-article__page")!, page = view.getBoundingClientRect(), from = menu.parentElement!.getBoundingClientRect();
  const least = view.querySelector(".aui-article__bar")!.getBoundingClientRect().bottom + 4, w = menu.offsetWidth, tall = menu.offsetHeight;
  const above = words.top - tall - 8, below = words.bottom + 8;
  const top = above >= least ? above : below + tall <= page.bottom - 4 ? below : least;
  const left = Math.max(page.left + 8, Math.min(words.left + words.width / 2 - w / 2, page.left + view.clientWidth - w - 8));
  menu.style.left = `${Math.round(left - from.left)}px`;
  menu.style.top = `${Math.round(top - from.top)}px`;
}

// ---------- links ----------

function openLink(v: View): void {
  const edit = currentEdit(v);
  if (!edit || v.publishing) return;
  if (v.link) return closeLink(v);
  const r = rangeIn(edit);
  const at = r?.startContainer, a = (at?.nodeType === 1 ? (at as Element) : at?.parentElement)?.closest("a");
  const link = a && edit.contains(a) ? a : null;
  const start = link && textOf(between(edit, null, [link, 0]).cloneContents()).length;
  v.link = { at: start != null ? [start, start + textOf(link!).length] : (r && caretIn(edit)) ?? v.at, href: link?.getAttribute("href") ?? "", error: false };
  v.typing = keyOf(v.current!);
  v.menu = false; // it is back with the words, once the box closes
  paint(v);
  const input = v.ctx.root.querySelector<HTMLInputElement>("[data-link]");
  focusOn(input);
  input?.select();
}

/** back: the user goes on in the text, with the same words selected. */
function closeLink(v: View, back = true): void {
  const link = v.link, edit = currentEdit(v);
  v.link = null;
  if (back && link && edit) select(edit, ...link.at);
  else v.typing = null;
  paint(v);
}

function setLink(v: View): void {
  const { link } = v, input = v.ctx.root.querySelector<HTMLInputElement>("[data-link]"), edit = currentEdit(v);
  if (!link || !input || !edit) return;
  const typed = input.value.trim(), href = safeHref(typed && !/^([a-z][a-z\d+.-]*:|\/)/i.test(typed) ? `https://${typed}` : typed);
  if (!href) {
    v.link = { ...link, error: true };
    paint(v);
    return focusOn(input);
  }
  const [start, end] = link.at;
  closeLink(v);
  if (start === end) {
    command(v, "insertText", href);
    select(edit, start, start + href.length);
  }
  command(v, "createLink", href);
  const after = caretIn(edit)?.[1];
  wrote(v, edit);
  if (after != null) select(edit, after);
}

function removeLink(v: View): void {
  const edit = currentEdit(v);
  closeLink(v);
  if (!edit) return;
  command(v, "unlink");
  wrote(v, edit);
}

// ---------- the keys of an editor ----------

/** From the title to the summary to the text. */
function fieldKey(v: View, e: KeyboardEvent): void {
  const el = e.target as HTMLTextAreaElement, title = el.getAttribute("data-field") === "title";
  const still = el.selectionStart === el.selectionEnd && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
  const other = v.ctx.root.querySelector<HTMLTextAreaElement>(`[data-field="${title ? "subtitle" : "title"}"]`)!;
  if (e.key === "Enter" || (e.key === "ArrowDown" && still && el.selectionStart === el.value.length)) {
    e.preventDefault();
    if (!title) return goTo(v, 0, false);
    focusOn(other);
    other.setSelectionRange(0, 0);
  } else if (e.key === "ArrowUp" && still && !title && !el.selectionStart) {
    e.preventDefault();
    focusOn(other);
    other.setSelectionRange(other.value.length, other.value.length);
  }
}

/** Into the block at i, at its start or its end; above the first one is the summary. */
function goTo(v: View, i: number, end: boolean): void {
  const b = v.draft.model.blocks[i];
  if (b?.type === "image") focusOn(imageField(v, b.id));
  else if (b) {
    const edit = editOf(v, b.id, b.rows && end ? lastCell(b) : null)!;
    select(edit, end ? textOf(edit).length : 0);
  } else if (i < 0) {
    const el = v.ctx.root.querySelector<HTMLTextAreaElement>('[data-field="subtitle"]')!;
    focusOn(el);
    el.setSelectionRange(el.value.length, el.value.length);
  }
}

const lastCell = (b: Block) => `${b.rows!.length - 1}:${b.rows![0]!.length - 1}`;
const itemAt = (edit: HTMLElement, node: Node) => [...edit.querySelectorAll("li")].findIndex((li) => li.contains(node));

function onkey(v: View, e: KeyboardEvent): void {
  if (e.isComposing || v.publishing) return;
  if (e.key === "Escape" && v.menu) {
    e.preventDefault();
    e.stopPropagation(); // only the menu closes, not what the canvas is in
    return closeMenu(v);
  }
  if (v.slash && slashKey(v, e)) return;
  if ((e.target as Element).hasAttribute("data-field")) return fieldKey(v, e);
  if ((e.target as Element).matches(IMAGE_FIELDS) && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
    // One line: up and down go on through the article.
    const id = (e.target as Element).getAttribute("data-alt") ?? (e.target as Element).getAttribute("data-image-url");
    e.preventDefault();
    return goTo(v, v.draft.model.blocks.findIndex((b) => b.id === id) + (e.key === "ArrowUp" ? -1 : 1), e.key === "ArrowUp");
  }
  const edit = editAt(e), { blocks } = v.draft.model, i = blocks.findIndex((b) => b.id === edit?.getAttribute("data-edit")), b = blocks[i];
  if (!edit || !b) return;
  const mod = (e.metaKey || e.ctrlKey) && !e.altKey, key = e.key.toLowerCase();
  if (mod && (key === "b" || key === "i" || key === "k")) {
    e.preventDefault();
    follow(v);
    return key === "k" ? openLink(v) : mark(v, key === "b" ? "bold" : "italic");
  }
  // Into the menu, with the words as they are selected now: the browser tells of a selection a moment later.
  if (e.key === "Tab") follow(v);
  const r = rangeIn(edit), at = caretIn(edit);
  if (!r || !at) return;
  if (b.rows) return cellKey(v, e, edit, i, b, r, at);
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    enter(v, edit, r, i, b);
  } else if (e.key === "Backspace" && r.collapsed && !mod && !e.altKey) {
    if (isList(b.type) ? backspaceItem(v, edit, r, i, b) : !at[0] && backspace(v, i, b)) e.preventDefault();
  } else if ((e.key === "ArrowUp" || e.key === "ArrowDown") && r.collapsed && !e.shiftKey && !mod && !e.altKey) {
    const up = e.key === "ArrowUp";
    if (!blocks[i + (up ? -1 : 1)] && !up) return;
    if (!atEdge(edit, r, up, at[0])) return;
    e.preventDefault();
    goTo(v, i + (up ? -1 : 1), up);
  }
}

/** In a table: Enter goes to the cell below (and makes a row under the last one); up and down go through the rows and out. */
function cellKey(v: View, e: KeyboardEvent, edit: HTMLElement, i: number, b: Block, r: Range, at: [number, number]): void {
  const [row, col] = placeIn(edit.getAttribute("data-cell")!), up = e.key === "ArrowUp", plainKey = !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey;
  const to = (n: number) => { const cell = editOf(v, b.id, `${n}:${col}`)!; select(cell, up ? textOf(cell).length : 0); };
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    if (row < b.rows!.length - 1) to(row + 1);
    else resize(v, b.id, "addRow", [row, col]);
  } else if ((up || e.key === "ArrowDown") && r.collapsed && plainKey && atEdge(edit, r, up, at[0])) {
    const next = row + (up ? -1 : 1);
    if (!b.rows![next] && !up && !v.draft.model.blocks[i + 1]) return;
    e.preventDefault();
    if (b.rows![next]) to(next);
    else goTo(v, i + (up ? -1 : 1), up);
  }
}

/** Enter: the rest of the text goes to a new paragraph, or to the list's next item. */
function enter(v: View, edit: HTMLElement, r: Range, i: number, b: Block): void {
  const { blocks } = v.draft.model, room = blocks.length < MAX;
  const part = (el: HTMLElement, from?: [Node, number] | null, to?: [Node, number]) => tidy(toMd(between(el, from, to).cloneContents()));
  const start: [Node, number] = [r.startContainer, r.startOffset], end: [Node, number] = [r.endContainer, r.endOffset];
  const next = paragraph(newId(v));
  if (isList(b.type)) {
    const lis = [...edit.querySelectorAll("li")], first = itemAt(edit, start[0]), last = itemAt(edit, end[0]);
    if (first < 0 || last < 0) return;
    if (!textOf(lis[first]!) && first === last) {
      // On an empty item it leaves the list.
      if (!room) return;
      const items = b.items.filter((_, n) => n !== first);
      return replace(v, i, items.length ? [{ ...b, items }, next] : [next], { id: next.id, at: [0, 0] });
    }
    if (first === last && b.items.length >= MAX_ITEMS) return;
    const items = [...b.items];
    items.splice(first, last - first + 1, part(lis[first]!, null, start), part(lis[last]!, end));
    return replace(v, i, [{ ...b, items }], { id: b.id, item: first + 1, at: [0, 0] });
  }
  if (!room) return command(v, "insertLineBreak");
  const before = part(edit, null, start), after = part(edit, end);
  // At the start of a text: an empty paragraph above, and the user stays with their text.
  if (!before && after) return replace(v, i, [next, { ...b, text: after }], { id: b.id, at: [0, 0] });
  replace(v, i, [{ ...b, text: before }, { ...next, text: after }], { id: next.id, at: [0, 0] });
}

/** At the start of a block: a heading becomes text, an empty paragraph goes, and another joins the one above it. */
function backspace(v: View, i: number, b: Block): boolean {
  if (b.type !== "p") return replace(v, i, [retype(b, "p")], { id: b.id, at: [0, 0] }), true;
  const above = v.draft.model.blocks[i - 1];
  if (!above) return false;
  if (above.type === "image" || above.rows) {
    // Nothing joins an image or a table: an empty line goes, and the user is in the one above.
    if (!b.text) replace(v, i, [], null);
    goTo(v, i - 1, true);
    return true;
  }
  const end = textOf(editOf(v, above.id)!).length, go: Place = { id: above.id, at: [end, end] };
  if (!b.text) replace(v, i - 1, [above], go, 2);
  else if (!isList(above.type)) replace(v, i - 1, [{ ...above, text: above.text + b.text }], go, 2);
  return true;
}

/** At the start of a list's item: it joins the one above it, and the first one leaves the list. */
function backspaceItem(v: View, edit: HTMLElement, r: Range, i: number, b: Block): boolean {
  const n = itemAt(edit, r.startContainer), lis = edit.querySelectorAll("li");
  if (n < 0 || textOf(between(lis[n]!, null, [r.startContainer, r.startOffset]).cloneContents())) return false;
  const items = [...b.items], [item = ""] = items.splice(n, 1);
  if (n) {
    const end = textOf(lis[n - 1]!).length;
    items[n - 1] += item;
    replace(v, i, [{ ...b, items }], { id: b.id, item: n - 1, at: [end, end] });
  } else if (!items.length) replace(v, i, [paragraph(b.id, item)], { id: b.id, at: [0, 0] });
  else if (v.draft.model.blocks.length < MAX) {
    const first = paragraph(newId(v), item);
    replace(v, i, [first, { ...b, items }], { id: first.id, at: [0, 0] });
  }
  return true;
}

/** The caret is on the block's first line (up) or its last one. */
function atEdge(edit: HTMLElement, r: Range, up: boolean, at: number): boolean {
  if (at === (up ? 0 : textOf(edit).length)) return true;
  const caret = r.getClientRects()[0], box = edit.getBoundingClientRect(), line = parseFloat(getComputedStyle(edit).lineHeight) || 24;
  return !!caret && (up ? caret.top - box.top : box.bottom - caret.bottom) < line * .75;
}

/** Pasted as plain text: paragraphs become blocks, and lines a list's items. */
function onpaste(v: View, e: ClipboardEvent): void {
  const words = e.clipboardData?.getData("text/plain").replace(/\r\n?/g, "\n"), edit = editAt(e);
  if (words == null || v.publishing) return;
  if (!edit) return; // the title and the summary are plain fields: oninput makes one line of it
  e.preventDefault();
  insert(v, edit, words);
}

function insert(v: View, edit: HTMLElement, words: string): void {
  const id = edit.getAttribute("data-edit"), b = blockOf(v, id);
  if (!b) return;
  if (b.rows) {
    command(v, "insertText", words.trim().replace(/\s*[\n\t]\s*/g, " "));
    return wrote(v, edit);
  }
  const list = isList(b.type), parts = words.split(list ? /\n+/ : /\n\s*\n/).map((x) => x.trim().replace(/\n/g, " ")).filter(Boolean);
  if (!parts.length) return;
  command(v, "insertText", parts.length > 1 ? parts[0] : words.replace(/\s*\n\s*/g, " "));
  wrote(v, edit);
  const { blocks } = v.draft.model, i = blocks.findIndex((x) => x.id === id), now = blocks[i], more = parts.slice(1).map(escapeMd), r = rangeIn(edit);
  if (!now || !more.length) return;
  if (list) {
    const n = r ? itemAt(edit, r.startContainer) : now.items.length - 1, items = [...now.items];
    items.splice(n + 1, 0, ...more);
    items.length = Math.min(items.length, MAX_ITEMS);
    const last = Math.min(n + more.length, items.length - 1), end = plain(items[last]!).length;
    return replace(v, i, [{ ...now, items }], { id: now.id, item: last, at: [end, end] });
  }
  const added = more.slice(0, MAX - blocks.length).map((x) => paragraph(newId(v), x)), last = added[added.length - 1];
  if (last) replace(v, i, [now, ...added], { id: last.id, at: [Infinity, Infinity] });
}

/** What a browser would do by itself and the article can't hold: dropped markup comes in as text, other formats don't. */
function onbeforeinput(v: View, e: InputEvent): void {
  const edit = editAt(e);
  if (!edit) return;
  if (/^format(?!Bold|Italic)/.test(e.inputType)) e.preventDefault();
  if (e.inputType !== "insertFromDrop") return;
  e.preventDefault();
  const to = e.getTargetRanges()[0], words = e.dataTransfer?.getData("text/plain");
  if (to) {
    const end = textOf(between(edit, null, [to.endContainer, to.endOffset]).cloneContents()).length;
    select(edit, end);
  }
  if (words) insert(v, edit, words.replace(/\r\n?/g, "\n"));
}

/** The toolbar follows the caret. */
function follow(v: View): void {
  const { root } = v.ctx, was = focusIn(root), edit = was?.closest<HTMLElement>("[data-edit]");
  if (v.painting || v.link || v.gone) return;
  const b = blockOf(v, edit?.getAttribute("data-edit"));
  if (!edit || !b) {
    // In the title the toolbar has nothing to do; on the toolbar itself it keeps the block it was on.
    if (!was?.matches(`[data-field], ${IMAGE_FIELDS}, .aui-drop *`) || !v.current) return;
    v.current = v.cell = null;
    return paint(v);
  }
  const cell = edit.getAttribute("data-cell"), moved = b.id !== v.current || cell !== v.cell;
  v.cell = cell;
  const has = (name: "bold" | "italic") => {
    try { return canMark(v, b, name) && root.ownerDocument.queryCommandState(name); } catch { return false; }
  };
  const bold = has("bold"), italic = has("italic");
  const at = caretIn(edit);
  v.at = at ?? v.at;
  const same = !moved && bold === v.bold && italic === v.italic;
  Object.assign(v, { current: b.id, bold, italic });
  const words = !!at && at[0] !== at[1];
  if (!words || v.hushed !== selectionKey(v)) v.hushed = "";
  const menu = words && !v.held && !v.hushed;
  if (same && menu === v.menu) return placeMenu(v);
  v.menu = menu;
  paint(v);
}

function add(v: View): void {
  const { blocks } = v.draft.model, last = blocks[blocks.length - 1]!;
  if (last.type === "p" && !last.text) return goTo(v, blocks.length - 1, false);
  const next = paragraph(newId(v));
  if (blocks.length < MAX) replace(v, blocks.length, [next], { id: next.id, at: [0, 0] }, 0);
}

/** Takes a whole block away; the user goes on in the one that was above it, or below. */
function removeBlock(v: View, id: string): void {
  const { blocks } = v.draft.model, i = blocks.findIndex((b) => b.id === id), b = blocks[i];
  if (!b || v.publishing) return;
  const left = blocks.length > 1;
  v.say = v.ctx.label("blockRemoved", v.ctx.label(b.type));
  if (v.current === id) v.current = v.cell = null;
  replace(v, i, left ? [] : [paragraph(newId(v))], null);
  goTo(v, left ? Math.max(0, i - 1) : 0, left && i > 0);
}

// ---------- tables ----------

/** A row or a column more or less, at the cell the user is in (or was last), else at the end. */
function resize(v: View, id: string, what: "addRow" | "removeRow" | "addColumn" | "removeColumn", at?: [number, number]): void {
  const i = v.draft.model.blocks.findIndex((b) => b.id === id), b = v.draft.model.blocks[i];
  if (!b?.rows || v.publishing) return;
  const rows = b.rows.map((r) => [...r]), wide = rows[0]!.length;
  let [r, c] = at ?? (v.current === id && v.cell ? placeIn(v.cell) : [rows.length - 1, wide - 1]);
  if (what === "addRow") {
    if (rows.length >= MAX_ROWS) return;
    rows.splice(++r, 0, Array<string>(wide).fill(""));
    v.say = v.ctx.label("rowAdded", v.ctx.format.number(r + 1));
  } else if (what === "addColumn") {
    c++;
    for (const row of rows) row.splice(c, 0, "");
    v.say = v.ctx.label("columnAdded", v.ctx.format.number(c + 1));
  } else if (what === "removeRow") {
    rows.splice(r, 1);
    v.say = v.ctx.label("rowRemoved", v.ctx.format.number(r + 1));
  } else {
    for (const row of rows) row.splice(c, 1);
    v.say = v.ctx.label("columnRemoved", v.ctx.format.number(c + 1));
  }
  r = Math.min(r, rows.length - 1);
  c = Math.min(c, rows[0]!.length - 1);
  Object.assign(v, { current: id, cell: `${r}:${c}`, at: [0, 0] });
  replace(v, i, [{ ...b, rows }], { id, cell: v.cell!, at: [0, 0] });
}

// ---------- images ----------

/** The address the user typed. */
function setImage(v: View, id: string, url: string): void {
  const i = v.draft.model.blocks.findIndex((b) => b.id === id), b = v.draft.model.blocks[i];
  if (!b || v.publishing) return;
  if (!url) {
    v.wrong.add(id);
    paint(v);
    return focusOn(imageField(v, id));
  }
  v.wrong.delete(id);
  const { typing } = v, had = !!focusIn(v.ctx.root)?.closest(`.${v.ctx.part("figure").split(" ")[0]}`)?.contains(imageField(v, id) ?? null);
  replace(v, i, [{ ...b, url }]);
  // An upload ends while they may be writing somewhere else.
  if (!had) v.typing = typing;
  else focusOn(imageField(v, id));
}

/** The upload of an image's file; its address then takes its place. */
function uploadOf(v: View, id: string): Uploads {
  const known = v.uploads.get(id);
  if (known) return known;
  const up: Uploads = createUploads(() => ({
    accept: "image/*", maxFiles: 1,
    onUpload: async (file, { progress, signal }) => {
      const answer = await v.ctx.props.onUpload!(file, { progress, signal }), url = imageUrl(answer?.url);
      if (!url) throw new Error(v.ctx.label("imageNoAddress"));
      return { id: url, url };
    },
  }), () => {
    const [file] = up.files();
    if (file?.url) {
      up.stop();
      v.uploads.delete(id);
      setImage(v, id, file.url);
    } else paint(v);
  });
  v.uploads.set(id, up);
  return up;
}
const uploading = (v: View) => [...v.uploads.values()].some((up) => up.busy());

// ---------- the "/" menu ----------

const bare = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").trim();
/** The types whose name has what the user typed. */
const choices = (v: View, find: string) => TYPES.filter((t) => bare(v.ctx.label(t)).includes(bare(find)));

/** The empty line becomes this block. After an image or a table there is a line to go on. */
function choose(v: View, type: ArticleCanvasBlockType): void {
  const { blocks } = v.draft.model, i = blocks.findIndex((b) => b.id === v.slash?.id), b = blocks[i];
  v.slash = null;
  if (!b) return;
  const blank = paragraph(b.id);
  if (type !== "image" && type !== "table") return replace(v, i, [retype(blank, type)], { id: b.id, at: [0, 0] });
  const made: Block = type === "image" ? { ...blank, type, url: "", alt: "" } : { ...blank, type, rows: emptyRows(), header: true };
  const more = i === blocks.length - 1 && blocks.length < MAX ? [paragraph(newId(v))] : [];
  replace(v, i, [made, ...more], { id: b.id, cell: type === "table" ? "0:0" : undefined, at: [0, 0] });
}

function slashKey(v: View, e: KeyboardEvent): boolean {
  const slash = v.slash!, all = choices(v, slash.find), step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
  if (e.key === "Escape") {
    e.stopPropagation(); // only the menu closes, not what the canvas is in
    v.slash = null;
    paint(v);
  } else if (step && all.length) {
    v.slash = { ...slash, at: (slash.at + step + all.length) % all.length };
    paint(v);
  } else if ((e.key === "Enter" || (e.key === "Tab" && !e.shiftKey)) && all.length) choose(v, all[slash.at]!);
  else return false;
  e.preventDefault();
  return true;
}

function slashMenu(v: View, b: Block): Child {
  const { slash, ctx: { part, label } } = v;
  if (slash?.id !== b.id || v.publishing) return null;
  const all = choices(v, slash.find);
  return h("div", { key: "slash", class: part("slash"), onmousedown: (e: Event) => e.preventDefault() }, all.length
    ? h("ul", { id: `${v.id}-slash`, role: "listbox", "aria-label": label("slashMenu") }, all.map((t, i) => h("li", {
      ...control("input", "add-block", t), key: t, id: `${v.id}-slash-${t}`, class: part("option"), role: "option", "aria-selected": String(i === slash.at), onclick: () => choose(v, t),
    }, Icon(TYPE_ICON[t], 15), label(t))))
    : h("p", { class: "aui-article__none" }, label("slashNone")));
}

/** Scrolls to a block (or a field) and puts the user at its end. */
function show(v: View, el: HTMLElement | null | undefined, block: ScrollLogicalPosition): void {
  if (!el) return;
  el.scrollIntoView?.({ behavior: motionOff(v.ctx.root) ? "auto" : "smooth", block });
  const edit = el.querySelector<HTMLElement>("[data-edit]");
  if (edit) select(edit, textOf(edit).length);
  else focusOn(el.querySelector<HTMLElement>(`[data-field], ${IMAGE_FIELDS}`));
}

async function publish(v: View): Promise<void> {
  if (v.publishing || uploading(v) || typeof v.ctx.props.onPublish !== "function") return;
  v.typing = null;
  v.draft.flush();
  v.publishing = true;
  v.link = null;
  v.menu = false;
  v.slash = null;
  v.error = "";
  paint(v);
  const { title, subtitle, blocks } = v.draft.model;
  try {
    const answer = (await fire(v.ctx, "publish", { data: outgoing(v) })) as { url?: unknown } | undefined;
    if (v.gone) return;
    const { model } = v.draft, url = text(answer?.url);
    v.draft.model = { ...model, publishedAt: new Date().toISOString(), ...(url && { url }) };
    // The agent may have written on while it was on its way.
    v.stale = !same([title, subtitle, blocks], [model.title, model.subtitle, model.blocks]);
    v.say = v.ctx.label("publishDone");
    v.reason = "publish";
    v.ctx.track("published");
  } catch (err) {
    if (v.gone) return;
    v.error = v.ctx.label("publishFailed", reasonOf(err, v.ctx.label("publishError")));
    v.ctx.track("publish_failed");
  }
  v.publishing = false;
  v.draft.flush();
  paint(v);
}

// ---------- drawing ----------

const eyebrow = (ctx: Ctx, d: Model) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon(d.icon, 12), d.kind || ctx.label("kind"));
const breadcrumb = (ctx: Ctx, d: Model) => d.collection.length > 0
  && h("span", { class: ctx.part("breadcrumb") }, d.collection.map((x, i) => [i > 0 && Icon("chevron", 12), h("span", {}, x)]));
const spinner = () => h("span", { class: "aui-spinner", "aria-hidden": "true" });
const pulse = () => h("span", { class: "aui-article__pulse", "aria-hidden": "true" });

type Tool = "bold" | "italic" | "link";
const LETTER: Record<Tool, string> = { bold: "B", italic: "I", link: "K" };

/** Bold, Italic or Link: in the toolbar, and in the menu beside the selected words. */
function toolButton(v: View, name: Tool, where: "format" | "selection", on: boolean): HTMLElement {
  const { part, label } = v.ctx, link = name === "link";
  const mac = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform);
  return h("button", {
    ...control("input", where, name), key: name, class: part(where === "format" ? "tool" : "menuTool"), type: "button", "aria-label": label(name), title: label("withKeys", label(name), `${mac ? "⌘" : "Ctrl+"}${LETTER[name]}`),
    "aria-pressed": link ? null : String(!v.publishing && !!blockOf(v, v.current) && v[name]), "aria-haspopup": link ? "dialog" : null, "aria-expanded": link ? String(!!v.link) : null,
    // The press doesn't take the focus, nor the selection, from the text.
    disabled: !on, onmousedown: (e: Event) => e.preventDefault(), onclick: () => (link ? openLink(v) : mark(v, name)),
  }, Icon(name, 16));
}

/** Beside the selected words, in their block: Tab goes from the text into it. What a block has already isn't offered. */
function menu(v: View, b: Block): Child {
  if (!v.menu || v.link || v.publishing || v.current !== b.id) return null;
  return h("div", { key: "menu", class: v.ctx.part("menu"), role: "toolbar", "aria-label": v.ctx.label("selectionMenu"), onmousedown: (e: Event) => e.preventDefault() },
    canMark(v, b, "bold") && toolButton(v, "bold", "selection", true), canMark(v, b, "italic") && toolButton(v, "italic", "selection", true), toolButton(v, "link", "selection", true));
}

function toolbar(v: View): HTMLElement {
  const { ctx, link } = v, { part, label } = ctx;
  const b = v.publishing ? undefined : blockOf(v, v.current);
  // In the title, or nowhere, there is nothing to format: the controls hide, and their room stays so nothing moves.
  return h("div", { class: part("toolbar"), role: "toolbar", "aria-label": label("toolbar"), "data-off": !blockOf(v, v.current) },
    h("select", {
      ...control("input", "block-type"), class: part("type"), "aria-label": label("blockType"), disabled: !b || !!b.rows, onchange: (e: Event) => convert(v, (e.target as HTMLSelectElement).value as ArticleCanvasBlockType, v.at),
    }, [...TEXTS, ...(b?.rows ? [b.type] : [])].map((t) => h("option", { value: t, selected: t === (b?.type ?? "p") }, label(t)))),
    toolButton(v, "bold", "format", canMark(v, b, "bold")),
    toolButton(v, "italic", "format", canMark(v, b, "italic")),
    toolButton(v, "link", "format", !!b),
    link && h("div", {
      key: "link", class: part("linkbox"), role: "dialog", "aria-label": label(link.href ? "editLink" : "addLink"),
      // Safari doesn't focus a pressed button: the address would lose the focus to nothing, and the box would close before the click.
      onmousedown: (e: Event) => { if ((e.target as Element).tagName !== "INPUT") e.preventDefault(); },
      onkeydown: (e: Event) => {
        const { key } = e as KeyboardEvent;
        if (key === "Escape" || (key === "Enter" && (e.target as Element).tagName === "INPUT")) {
          e.preventDefault();
          e.stopPropagation();
          if (key === "Enter") setLink(v);
          else closeLink(v);
        }
      },
      onfocusout: (e: Event) => {
        const to = (e as FocusEvent).relatedTarget as Node | null;
        if (v.link && !v.painting && document.hasFocus() && !(to && (e.currentTarget as Element).contains(to))) {
          closeLink(v, false);
          v.draft.flush();
        }
      },
    },
      h("input", {
        ...control("input", "link-url"), class: part("linkinput"), type: "url", "data-link": true, value: link.href, placeholder: label("linkPlaceholder"), "aria-label": label("linkAddress"),
        autocomplete: "off", "aria-invalid": link.error ? "true" : null, "aria-describedby": link.error ? `${v.id}-e` : null,
      }),
      h("button", { ...control("input", "link-save"), key: "set", class: "aui-btn aui-btn--primary aui-btn--sm", type: "button", onclick: () => setLink(v) }, label(link.href ? "linkSave" : "linkAdd")),
      link.href && h("button", { ...control("input", "link-remove"), key: "remove", class: "aui-btn aui-btn--ghost aui-btn--sm", type: "button", onclick: () => removeLink(v) }, label("linkRemove")),
      link.error && h("p", { key: "error", class: part("linkerror"), id: `${v.id}-e`, role: "alert" }, label("linkError"))));
}

function bar(v: View, words: number): HTMLElement {
  const { ctx, draft: { model: d, base } } = v, { part, label, format } = ctx;
  const shared = same(d, base), again = !!d.publishedAt;
  return h("div", { class: part("bar") },
    h("div", { class: "aui-article__tools" },
      toolbar(v),
      h("div", { class: "aui-article__right" },
        v.agent.size > 0 && h("button", { ...control("input", "review-next"), key: "note", class: part("note"), type: "button", onclick: () => show(v, ctx.root.querySelector<HTMLElement>("[data-agent]"), "center") }, Icon("sparkle", 12), v.note),
        h("span", { key: "words", class: `aui-num ${part("words")}` }, label("words", words, format.number(words))),
        h("span", { key: "share", class: part("share"), "data-state": shared ? "shared" : "sharing" }, shared
          ? [Icon("check", 14), h("span", { class: "aui-article__long" }, label("saved")), h("span", { class: "aui-article__short" }, label("savedShort"))]
          : [pulse(), label("saving")]),
        typeof ctx.props.onPublish === "function" && h("button", {
          ...control("commit", "publish"), key: "publish", class: `aui-btn aui-btn--primary ${part("publish")}`, type: "button", disabled: !d.title.trim() || uploading(v), "aria-busy": v.publishing ? "true" : null, onclick: () => void publish(v),
        }, v.publishing ? [spinner(), label(again ? "updating" : "publishing")] : label(again ? "update" : "publish")))),
    v.error && h("div", { key: "alert", class: part("alert"), role: "alert" }, Icon("alert", 15), h("span", {}, v.error),
      h("button", { ...control("commit", "publish-again"), class: "aui-btn aui-btn--ghost aui-btn--sm", type: "button", onclick: () => void publish(v) }, label("retry"))));
}

/** The content of a block's element. */
const content = (b: Block): Child[] => (isList(b.type) ? [h(b.type, {}, b.items.map((x) => h("li", {}, x ? inline(x) : h("br"))))] : inline(b.text));

/** data-agent: what the agent changed last; its two values take turns, so it flashes each time. */
const agentMark = (v: View, key: string) => (v.agent.has(key) ? { "data-agent": String(v.round % 2) } : {});
const edited = (v: View, key: string) => v.agent.has(key) && h("span", { key: "mark", class: v.ctx.part("mark") }, Icon("sparkle", 11), v.ctx.label("edited"));

/** The buttons of a block that isn't a text. */
const tool = (v: View, name: string, words: string, run: () => void, off = false, pressed?: boolean) => h("button", {
  ...control("input", name), key: name, class: "aui-btn aui-btn--ghost aui-btn--sm", type: "button", disabled: off || v.publishing, "aria-pressed": pressed == null ? null : String(pressed), onclick: run,
}, words);

/** An image with its description; without an address, where to get one from. */
function image(v: View, b: Block, i: number): Child[] {
  const { part, label, locale, props } = v.ctx, id = `${v.id}-i${i}`, own = { "data-alt": b.id }, wrong = v.wrong.has(b.id), bad = v.broken.has(b.url!);
  const remove = h("button", {
    ...control("input", "remove-image", b.id), key: "remove", class: "aui-btn aui-btn--ghost aui-btn--sm", type: "button", disabled: v.publishing, "aria-label": label("imageRemove"), title: label("imageRemove"), onclick: () => removeBlock(v, b.id),
  }, Icon("trash", 14));
  if (b.url) return [
    bad ? h("p", { key: "broken", class: "aui-article__broken" }, Icon("alert", 15), label("imageBroken"))
      : h("img", { key: "img", class: part("image"), src: b.url, alt: b.alt, referrerpolicy: "no-referrer", decoding: "async", // The element stays when the address changes: it says which one failed.
        onerror: (e: Event) => { v.broken.add((e.currentTarget as Element).getAttribute("src")!); paint(v); } }),
    h("div", { key: "about", class: "aui-article__imagebar" },
      h("label", { for: id }, label("imageAlt")),
      h("input", { ...control("input", "image-alt", b.id), ...own, class: `aui-input ${part("alt")}`, id, type: "text", value: b.alt, placeholder: label("imageAltHint"), autocomplete: "off", readonly: v.publishing }),
      remove),
  ];
  const word = (key: string, values?: unknown) => label(`file${key[0]!.toUpperCase()}${key.slice(1)}` as "fileType", values);
  const up = typeof props.onUpload === "function" ? uploadOf(v, b.id) : null;
  const take = () => setImage(v, b.id, imageUrl((imageField(v, b.id) as HTMLInputElement).value));
  return [
    up && FileDrop({
      control: "image-file", label: label("image"), accept: "image/*", multiple: false,
      files: uploadRows(up, { accept: "image/*", maxFiles: 1 }, word, locale), full: up.full(), disabled: v.publishing, locale,
      labels: Object.fromEntries(Object.keys(FILE_DROP_LABELS).map((key) => [key, (values: unknown) => word(key, values)])),
      onFiles: (files) => up.add(files), onRemove: (x) => up.remove(x), onRetry: (x) => up.retry(x),
    }),
    h("div", { key: "about", class: "aui-article__imagebar" },
      h("label", { for: id }, label("imageAddress")),
      h("input", {
        ...control("input", "image-url", b.id), "data-image-url": b.id, class: `aui-input ${part("alt")}`, id, type: "url", placeholder: "https://", autocomplete: "off", readonly: v.publishing,
        "aria-invalid": wrong ? "true" : null, "aria-describedby": wrong ? `${id}-e` : null,
        onkeydown: (e: KeyboardEvent) => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); take(); } },
      }),
      tool(v, "image-add", label("imageAdd"), take), remove),
    wrong && h("p", { key: "wrong", class: "aui-article__linkerror", id: `${id}-e`, role: "alert" }, label("imageError")),
  ];
}

/** The table, each cell a text of its own, and its buttons under it. */
function table(v: View, b: Block, name: string): Child[] {
  const { part, label, format: { number } } = v.ctx, rows = b.rows!, wide = rows[0]!.length;
  const columnOf = (c: number) => (b.header && plain(rows[0]![c]!).trim()) || label("column", number(c + 1));
  const row = (cells: string[], r: number) => {
    const head = b.header && !r;
    return h("tr", { key: r }, cells.map((x, c) => h(head ? "th" : "td", { key: c, ...(head && { scope: "col" }) }, h("div", {
      ...control("input", "cell", b.id, `${r}:${c}`), opaque: true, class: part("cell"), "data-edit": b.id, "data-cell": `${r}:${c}`, role: "textbox", "aria-multiline": "true", spellcheck: "true",
      contenteditable: v.publishing ? "false" : "true", tabindex: 0, "aria-readonly": v.publishing ? "true" : null, "aria-label": head ? label("headerCell", number(c + 1)) : label("cell", columnOf(c), number(r + 1)),
    }, inline(x)))));
  };
  return [
    h("div", { key: "table", class: "aui-article__tablebox" }, h("table", { class: part("table"), "aria-label": name },
      b.header && h("thead", {}, row(rows[0]!, 0)), h("tbody", {}, rows.map((x, r) => (b.header && !r ? null : row(x, r)))))),
    // The press doesn't take the user out of the cell the button is for.
    h("div", { key: "tools", class: part("tableTools"), role: "group", "aria-label": label("tableTools"), onmousedown: (e: Event) => e.preventDefault() },
      tool(v, "add-row", label("addRow"), () => resize(v, b.id, "addRow"), rows.length >= MAX_ROWS), tool(v, "remove-row", label("removeRow"), () => resize(v, b.id, "removeRow"), rows.length < 2),
      tool(v, "add-column", label("addColumn"), () => resize(v, b.id, "addColumn"), wide >= MAX_COLUMNS), tool(v, "remove-column", label("removeColumn"), () => resize(v, b.id, "removeColumn"), wide < 2),
      tool(v, "header-row", label("headerRow"), () => {
        const i = v.draft.model.blocks.findIndex((x) => x.id === b.id), now = v.draft.model.blocks[i];
        if (now) replace(v, i, [{ ...now, header: !now.header }]);
      }, false, b.header),
      tool(v, "remove-table", label("tableRemove"), () => removeBlock(v, b.id))),
  ];
}

function block(v: View, b: Block, i: number, all: Block[]): HTMLElement {
  const { part, label, format } = v.ctx, key = keyOf(b.id), name = label("block", label(b.type), format.number(i + 1), format.number(all.length));
  if (b.type === "image" || b.rows) {
    return h("div", { key: b.id, class: part("block"), "data-type": b.type, ...agentMark(v, key) }, edited(v, key),
      b.rows ? table(v, b, name) : h("div", { key: "image", class: part("figure"), role: "group", "aria-label": name }, image(v, b, i)), b.rows && menu(v, b));
  }
  const slash = v.slash?.id === b.id && !v.publishing ? choices(v, v.slash.find) : [];
  const placeholder = b.type === "p" ? "placeholderP" : b.type === "h2" ? "placeholderH2" : b.type === "h3" ? "placeholderH3" : b.type === "quote" ? "placeholderQuote" : "placeholderCallout";
  return h("div", { key: b.id, class: part("block"), "data-type": b.type, ...agentMark(v, key) },
    edited(v, key),
    b.type === "callout" && h("span", { key: "icon", class: "aui-article__info" }, Icon("info", 18)),
    h("div", {
      ...control("input", "block", b.id), key: "edit", opaque: true, class: part("edit"), "data-edit": b.id, role: "textbox", "aria-multiline": "true", spellcheck: "true",
      contenteditable: v.publishing ? "false" : "true", tabindex: 0 /* a dialog that keeps the focus in looks for it */, "aria-readonly": v.publishing ? "true" : null,
      "aria-label": name,
      ...(slash.length > 0 && { "aria-controls": `${v.id}-slash`, "aria-activedescendant": `${v.id}-slash-${slash[v.slash!.at]}` }), "data-placeholder": isList(b.type) ? null : label(placeholder),
    }, content(b)),
    menu(v, b), slashMenu(v, b));
}

/** The title or the summary: one line that grows. Its box is as high as the same text in data-value (styles.css). */
function field(v: View, key: "title" | "subtitle"): HTMLElement {
  const { part, label } = v.ctx, value = v.draft.model[key], placeholder = label(key === "title" ? "untitled" : "subtitlePlaceholder");
  return h("div", { class: `aui-article__block aui-article__block--${key}`, ...agentMark(v, key) },
    edited(v, key),
    h("div", { key: "field", class: "aui-article__grow", "data-value": value || placeholder },
      h("textarea", { ...control("input", key), class: part(key), rows: 1, "data-field": key, "aria-label": label(key), placeholder, spellcheck: "true", readonly: v.publishing }, value)));
}

/** "Type ## for a heading": the label's {0}, {1} and {2} as keys. */
const hint = (ctx: Ctx): Child[] => ctx.label("hint", "\ue010", "\ue011", "\ue012").split(/([\ue010-\ue012])/)
  .map((s) => (/^[\ue010-\ue012]$/.test(s) ? h("kbd", {}, ["##", "-", ">"][s.charCodeAt(0) - 0xe010]) : s));

function page(v: View): HTMLElement {
  const { ctx, draft: { model: d } } = v, { part, label, format } = ctx;
  const words = countWords(d), heads = d.blocks.filter((b) => isHeading(b.type) && plain(b.text).trim());
  const on = (run: (v: View, e: any) => void) => (e: Event) => run(v, e);
  return h("div", { class: part("page") },
    bar(v, words),
    h("div", { class: "aui-article__wrap" },
      h("div", { class: part("doc"), oninput: on(oninput), onkeydown: on(onkey), onpaste: on(onpaste), onbeforeinput: on(onbeforeinput), onfocusin: () => follow(v), onfocusout: on(left), onpointerdown: () => { v.held = true; } },
        h("div", { class: "aui-article__top" }, eyebrow(ctx, d), breadcrumb(ctx, d),
          Badge({ className: part("status"), label: label(!d.publishedAt ? "draft" : v.stale ? "unpublished" : "published"), tone: !d.publishedAt ? "neutral" : v.stale ? "warning" : "success" })),
        field(v, "title"),
        field(v, "subtitle"),
        h("div", { class: part("byline") },
          d.author && [Avatar({ name: d.author, size: 26 }), h("b", {}, d.author), h("span", { "aria-hidden": "true" }, "·")],
          h("span", { class: "aui-num" }, label("readTime", format.number(minutes(words)))),
          d.tags.length > 0 && h("span", { class: part("tags") }, d.tags.map((t) => h("span", { class: part("tag") }, t)))),
        h("hr", { class: "aui-article__rule" }),
        h("div", { class: part("body"), "data-blank": d.blocks.length === 1 && d.blocks[0]!.type === "p" && !d.blocks[0]!.text }, d.blocks.map((b, i, all) => block(v, b, i, all))),
        h("button", { ...control("input", "add-paragraph"), class: part("add"), type: "button", disabled: v.publishing || d.blocks.length >= MAX, onclick: () => add(v) }, Icon("plus", 14), label("add")),
        h("p", { class: part("hint") }, Icon("message", 14), h("span", {}, hint(ctx)))),
      heads.length > 1 && h("nav", { class: part("outline"), "aria-label": label("outline") }, h("p", { "aria-hidden": "true" }, label("outline")),
        h("ul", {}, heads.map((b) => h("li", { key: b.id }, h("button", {
          ...control("input", "toc", b.id), type: "button", "data-level": b.type, onclick: () => show(v, editOf(v, b.id)?.closest<HTMLElement>(".aui-article__block"), "start"),
        }, plain(b.text))))))),
    h("div", { class: "aui-sr aui-article__live", role: "status", "aria-live": "polite" }, v.say));
}

/** The card's line: "Help article · 3 min read · Draft"; without a kind (whose own word is "Draft" too) only the rest. */
const line = ({ label, format }: Ctx, d: Model): string => {
  const time = label("readTime", format.number(minutes(countWords(d)))), state = label(d.publishedAt ? "published" : "draft");
  return d.kind ? label("cardSubtitle", d.kind, time, state) : `${time} · ${state}`;
};

// ---------- states ----------

/** ctx with this canvas's icon on an empty state that names none. */
const withIcon = (ctx: Ctx, icon: IconName): Ctx => (typeof ctx.view === "object" && ctx.view.kind === "empty" ? { ...ctx, view: { ...ctx.view, icon: ctx.view.icon ?? icon } } : ctx);
const bones = (widths: number[], size: string, i: number) => h("div", { class: "aui-article__sk-lines" }, widths.map((w) => bone(`${w}%`, size, { i })));

/** The card, or the canvas that has no room. */
const drawBox = (ctx: Ctx, d: Model, draw: typeof drawCard, says?: string): void => draw(withIcon(ctx, d.icon), d.title || (ctx.view === "ready" ? ctx.label("untitled") : ""), says);

/** The canvas's states, drawn as its own page: the article in bones, or a centered empty / error block under its title. */
function pageState(ctx: Ctx, d: Model): void {
  const { part, label } = ctx, loading = ctx.view === "loading";
  const heading = (words: Child) => h("h2", { class: part("title") }, words);
  patch(ctx.root, h("div", { class: `${part("page")} aui-article__state`, ...(loading && { role: "status", "aria-busy": "true", "aria-live": "polite" }) },
    loading && h("span", { key: "loading", class: "aui-sr" }, label("loading")),
    loading && h("div", { key: "bar", class: part("bar"), "aria-hidden": "true" }, h("div", { class: "aui-article__tools" },
      h("div", { class: part("toolbar") }, bone("96px", "30px"), [1, 1, 1].map((i) => bone("30px", "30px", { i }))),
      h("div", { class: "aui-article__right" }, h("span", { class: part("share") }, pulse(), label("loading"))))),
    h("div", { key: "page", class: "aui-article__wrap" }, loading
      ? h("div", { class: part("doc"), "aria-hidden": "true" },
        h("div", { class: "aui-article__top" }, d.kind ? eyebrow(ctx, d) : bone("96px", "22px", { cls: "aui-article__sk-pill" }), breadcrumb(ctx, d) || bone("120px", "12px", { i: 1 })),
        heading(d.title || bone("68%", "30px")),
        bones([92, 54], "15px", 1),
        h("div", { class: part("byline") }, bone("26px", "26px", { cls: "aui-article__sk-pill", i: 2 }), bone("140px", "12px", { i: 2 })),
        h("hr", { class: "aui-article__rule" }),
        bones([100, 97, 62], "12px", 2),
        h("div", { class: "aui-article__sk-heading" }, bone("38%", "18px", { i: 3 })),
        [86, 74, 80].map((w, i) => h("div", { class: "aui-article__sk-item" }, bone("14px", "12px", { i: 3 + i }), bone(`${w}%`, "12px", { i: 3 + i }))),
        h("div", { class: "aui-article__sk-callout" }, bone("90%", "12px", { i: 5 }), bone("48%", "12px", { i: 5 })))
      : h("div", { class: part("doc") },
        h("div", { class: "aui-article__top" }, eyebrow(ctx, d), breadcrumb(ctx, d)),
        d.title && heading(d.title),
        h("div", { class: "aui-article__center" }, h("div", {}, stateBlock(withIcon(ctx, d.icon))))))));
}

/** Writes the blocks that changed into their elements. True: it wrote in this one. */
function fill(v: View, watched: Element | null | undefined): boolean {
  let wrote = false;
  for (const edit of v.ctx.root.querySelectorAll<HTMLElement>("[data-edit]")) {
    const b = blockOf(v, edit.getAttribute("data-edit"))!, cell = edit.getAttribute("data-cell"), key = keyFor(b, cell), has = v.shown.get(edit);
    if (has === key) continue;
    v.shown.set(edit, key);
    if (has === undefined) continue; // just drawn with it
    const [r, c] = cell ? placeIn(cell) : [];
    edit.replaceChildren(...((cell ? inline(b.rows![r!]![c!]!) : content(b)) as Node[]));
    if (edit === watched) wrote = true;
  }
  return wrote;
}

function paint(v: View): void {
  const { ctx, draft } = v, { root } = ctx;
  if (ctx.size === "compact") return drawBox(ctx, draft.model, drawNarrow);
  if (ctx.view !== "ready") return pageState(ctx, draft.model);
  // What isn't waiting for its image any more has no upload.
  for (const [id, up] of v.uploads) if (blockOf(v, id)?.type !== "image" || blockOf(v, id)!.url) { up.stop(); v.uploads.delete(id); }
  // The server has no page to ask, and neither has the first drawing.
  const first = !root.childElementCount, was = first ? null : focusIn(root);
  const edit = was?.closest<HTMLElement>("[data-edit]"), words = edit ? textOf(edit) : "", at = edit && caretIn(edit);
  v.painting = true;
  try {
    // Before the drawing: a field's own text would change under the caret.
    if (!first) root.querySelectorAll<HTMLTextAreaElement>("[data-field]").forEach((el) => setFieldValue(el, draft.model[el.getAttribute("data-field") as "title" | "subtitle"]));
    const opened = !!v.slash && !root.querySelector(".aui-article__slash");
    patch(root, page(v));
    if (!first) root.querySelectorAll<HTMLInputElement>("[data-alt]").forEach((el) => setFieldValue(el, blockOf(v, el.getAttribute("data-alt"))?.alt ?? ""));
    if (opened) root.querySelector(".aui-article__slash")?.scrollIntoView?.({ block: "nearest" });
    const type = root.querySelector("select");
    if (type) type.value = blockOf(v, v.current)?.type ?? "p";
    const written = fill(v, edit), { go } = v;
    v.go = null;
    if (go) {
      const to = editOf(v, go.id, go.cell);
      if (!to) focusOn(imageField(v, go.id));
      else {
        const li = go.item == null ? null : to.querySelectorAll("li")[go.item];
        const start = li ? textOf(between(to, null, [li, 0]).cloneContents()).length : 0, all = textOf(to).length;
        select(to, Math.min(start + go.at[0], all), Math.min(start + go.at[1], all));
      }
    } else if (edit && at && (written || focusIn(root) !== edit)) {
      const now = editOf(v, edit.getAttribute("data-edit"), edit.getAttribute("data-cell"));
      if (now) select(now, ...shift(words, textOf(now), ...at));
    } else if (was && !was.isConnected && unfocused()) {
      // "Try again" while it works, the note once the text is the user's: they go on beside it.
      focusOn(root.querySelector<HTMLElement>(".aui-article__publish") ?? root.querySelector<HTMLElement>("[data-field]"));
    }
  } finally { v.painting = false; }
  if (v.current && !blockOf(v, v.current)) v.current = v.cell = null;
  placeMenu(v);
}

// ---------- for the agent ----------

const named = (d: Model) => (d.title ? `The article "${d.title}"` : "The article");
const about = (d: Model) => `${countWords(d)} words, ${d.publishedAt ? "published" : "a draft"}`;

/** The page: how long it is and what the user changed. Their words are in `edited`, by block, never in the sentence. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  if (ctx.size === "compact") return narrowScreen(v.draft.model.title);
  const { given, draft: { model: d } } = v, edited: Record<string, { from: unknown; to: unknown }> = {};
  const put = (key: string, from: unknown, to: unknown) => { if (!same(from, to)) edited[key] = { from, to }; };
  const says = (b?: Block) => (!b ? null : b.type === "image" ? { type: b.type, url: b.url, alt: b.alt } : b.rows ? { type: b.type, rows: b.rows } : (isList(b.type) ? { type: b.type, items: b.items } : { type: b.type, text: b.text }));
  put("title", given.title, d.title);
  put("subtitle", given.subtitle, d.subtitle);
  for (const id of new Set([...given.blocks, ...d.blocks].map((b) => b.id))) put(id, says(given.blocks.find((b) => b.id === id)), says(blockOf(v, id)));
  const n = Object.keys(edited).length;
  return {
    text: `${named(given)} is on the screen: ${about(d)}${d.publishedAt && v.stale ? ", with changes that aren't published" : ""}.${n ? ` The user changed ${n === 1 ? "one part" : `${n} parts`} of it.` : ""}${v.publishing ? " It is being published." : v.error ? ` ${v.error}` : ""}`,
    shown: { blocks: d.blocks.slice(0, 50).map((b) => b.id), in: v.current ?? undefined }, edited,
  };
}

// ---------- the definition ----------

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The canvas was first shown with its article." },
  edited: { doc: "The user changed the title, the summary or a block for the first time. step: title, subtitle or the block's id. Never what they wrote.", perStep: true },
  published: { doc: "The article was published (onPublish resolved).", perAttempt: true },
  publish_failed: { doc: "Publishing failed (onPublish threw or rejected).", perAttempt: true },
  left: { doc: "The canvas was removed.", ends: true },
};

const WHEN_TO_USE = "The user and the agent write one article together over several turns: a help article, a blog post, release notes. The user writes and formats; the agent drafts, shortens or rewrites parts.";
const WHEN_NOT_TO_USE = "A short answer (the chat). Structured fields with rules (FormCanvas). Code, a query or a config (CodeCanvas). Text the agent writes once and the user never edits (a chat card).";

/** ArticleCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<ArticleCanvasData, never, ArticleCanvasCardProps> = {
  name: "ArticleCanvas.Card",
  tag: "aui-article-canvas-card",
  block: "article",
  kind: "read-only",
  meta: { title: "Article, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  parts: articleParts,
  labels: articleLabels,
  props: ["open"],
  events: { ready: READY_EVENT, open: OPEN_EVENT, retry: RETRY_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: CARD_TRACKS,
  describe: (ctx) => {
    const d = clean(ctx.data);
    return ctx.view === "ready" ? cardScreen(ctx, "article", d.title, "it", about(d)) : {};
  },
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  render(ctx) {
    const d = clean(ctx.data);
    drawBox(ctx, d, drawCard, line(ctx, d));
  },
};

export const ArticleCanvas = /* @__PURE__ */ defineComponent<ArticleCanvasData, never, ArticleCanvasProps>({
  name: "ArticleCanvas",
  tag: "aui-article-canvas",
  block: "article",
  kind: "canvas",
  meta: { title: "Article canvas", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: articleParts,
  labels: articleLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    dataChange: {
      detail: "{ data: ArticleCanvasData; reason: \"edit\" | \"publish\" }",
      doc: "The user changed the article: 600 ms after they stop, when they leave the block, or when the canvas is removed. Controlled: pass data back. Uncontrolled: the component already kept it. reason \"edit\": they wrote or formatted; \"publish\": it was published, and publishedAt and url say so.",
    },
    publish: {
      detail: "{ data: ArticleCanvasData }",
      doc: "The user pressed Publish (or Update); data is the article as they see it. onPublish may return a Promise: the button is busy and the article read-only until it settles. Resolve with { url }; throw or reject to show why it didn't work.",
    },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: TRACKS,
  describe,
  reports: [{ from: "onDataChange", means: "changed", result: "The user changed the article: pass on the new data, which holds everything they wrote." }],
  canvas: { role: "document", editable: true },
  render(ctx) {
    const v = view(ctx);
    receive(v);
    paint(v);
    const doc = ctx.root.ownerDocument, onselect = () => follow(v), release = () => {
      if (!v.held) return;
      v.held = false;
      follow(v);
    };
    doc.addEventListener("selectionchange", onselect);
    doc.addEventListener("pointerup", release);
    doc.addEventListener("pointercancel", release);
    return (removed) => {
      doc.removeEventListener("selectionchange", onselect);
      doc.removeEventListener("pointerup", release);
      doc.removeEventListener("pointercancel", release);
      if (!removed) return;
      v.gone = true;
      for (const up of v.uploads.values()) up.stop();
      v.draft.flush();
    };
  },
  card: cardDef,
}, schema) as Omit<Component<ArticleCanvasProps>, "Card"> & { readonly Card: Component<ArticleCanvasCardProps> };
