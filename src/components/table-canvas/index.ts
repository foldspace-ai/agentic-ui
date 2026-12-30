// TableCanvas: rows the user and the agent clean up in bulk before the app saves them (a canvas), and TableCanvas.Card,
// an optional box about it for the chat. The table is a grid with one tab stop; the arrow keys move inside it. What the user changes is
// the table's own until it is handed over (600 ms after the last change): no redraw, update, change of size, failed submit
// or removal loses it.
import { Pager } from "../../primitives/Pager.ts";
import { control } from "../../core/control.ts";
import { CHECK_EVENT, defineComponent, PARTIAL_TRACK, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT, UNCONFIRMED_TRACK } from "../../core/define.ts";
import { asking, errorBox, receiptLink, settle, type Asking } from "../../core/settle.ts";
import { h, patch, safeUrl, type Child } from "../../core/dom.ts";
import { focusIn, focusOn, unfocused } from "../../core/focus.ts";
import { uid } from "../../core/ids.ts";
import { stateBlock } from "../../core/state.ts";
import type { Component, ComponentDef, EventDoc, RenderContext, ScreenState, TrackDoc } from "../../core/types.ts";
import { canOpen, CARD_TRACKS, cardScreen, drawCard, drawNarrow, narrowScreen, OPEN_EVENT } from "../../primitives/CanvasCard.ts";
import { EmptyState } from "../../primitives/EmptyState.ts";
import { cleanFields, otherErrors, problem, str, type Field } from "../../primitives/form-fields.ts";
import { Icon, type IconName } from "../../primitives/Icon.ts";
import { outcomeBox, unsettledPhase, unsure } from "../../primitives/outcome-box.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { SearchField } from "../../primitives/SearchField.ts";
import { Spinner } from "../../primitives/Spinner.ts";
import { schema } from "./schema.gen.ts";
import { tableCanvasLabels, tableCanvasParts } from "./labels.ts";
import type { TableCanvasCardProps, TableCanvasData, TableCanvasProps, TableCanvasReceipt, TableCanvasResult, TableCanvasRow } from "./types.ts";

export type {
  TableCanvasCardProps, TableCanvasColumn, TableCanvasData, TableCanvasLabel, TableCanvasPart, TableCanvasProps, TableCanvasReceipt, TableCanvasResult, TableCanvasRow,
} from "./types.ts";

type Ctx = RenderContext<TableCanvasData, TableCanvasResult, TableCanvasProps>;

const TYPES = ["text", "email", "tel", "url", "number", "select"];
const WIDTH: Record<string, number> = { text: 170, email: 230, tel: 160, url: 190, number: 110, select: 150 };
const TYPE_ICON: Record<string, IconName> = { text: "doc", email: "mail", tel: "phone", url: "link", number: "bars", select: "list" };
const INPUT_MODE: Record<string, string> = { email: "email", tel: "tel", number: "decimal", url: "url" };
const MAX_COLUMNS = 12;
/** Rows on a page. The table holds, checks and sends every row; it draws one page of them. */
const PAGE = 50;
/** The first column: the row's checkbox, number and status. */
const HEAD_WIDTH = 92;
/** Each character of a row number past three ("5,000" has two) makes the first column this much wider. The styles know the same steps. */
const DIGIT = 7, MAX_WIDE = 6;
const wide = (v: View) => Math.min(MAX_WIDE, Math.max(0, v.ctx.format.number(v.d.rows.length).length - 3));
const headWidth = (v: View) => HEAD_WIDTH + wide(v) * DIGIT;
/** The edits are handed over this long after the last one. */
const SHARE_MS = 600;

type Filter = "all" | "fix" | "agent";
/** Where the user is: a row's id (null: the header) and a cell (0: the checkbox and status, then the columns). */
interface Place { row: string | null; col: number }

/** One value the user and the app both change: a cell, or whether a row is selected or skipped ("1" or ""). */
interface Cell {
  value: string;
  /** The app's last one. */
  base: string;
  /** As it was last handed over (or given): one that differs is still the user's alone. */
  shared: string;
  /** Values handed over that the app hasn't given back yet. */
  sent: string[];
  /** What the app or the agent gave last: what differs from it is the user's edit. */
  given: string;
  /** The agent changed it: what was there before. */
  prev?: string;
  /** It lights up once (a and b: again). */
  flash?: "a" | "b";
}

interface Editing {
  row: string;
  col: string;
  /** What the editor was opened with: unchanged, the cell keeps what it holds. */
  from: string;
  /** The text the control is first drawn with. */
  first: string;
  text: string;
  /** The user chooses with the keys: the first arrow mustn't close the list. */
  keyed: boolean;
}

/** One cell the user changed (or put back), to undo and to do again. */
interface Step {
  row: string;
  col: string;
  from: string;
  to: string;
  /** What was there before the agent's change, when the cell was marked as the agent's: undo marks it again. */
  mark?: string;
}

/** The table's own state: kept across redraws, update() and changes of size. One per mounted root. */
interface View extends Asking<Ctx, TableCanvasResult> {
  /** The first rows are the start; what differs after them is the agent's change. */
  started: boolean;
  cells: Map<string, Cell>;
  known: string[];
  filter: Filter;
  sort: { col: string; dir: 1 | -1 } | null;
  /** What is in the search box, as typed. */
  find: string;
  /** The row the user was in before the search, until they go to one it found. */
  before: string | null;
  /** The search was just emptied: the page with the user's row shows. */
  seek: boolean;
  /** The user's steps, the last one at the end; and the ones they took back. */
  done: Step[];
  undone: Step[];
  /** The rows shown, in order. A row that was just fixed stays until the filter changes. */
  list: string[];
  /** What `list` was made from. */
  shape: string;
  /** The page of `list` that is drawn, from 0. */
  page: number;
  /** Each row's place in the data, from 0. */
  index: Map<string, number>;
  at: Place;
  editing: Editing | null;
  /** How many rows the first try sent: a second one sends only the failed ones. */
  count: number;
  /** The user pressed the button with rows still wrong. */
  blocked: boolean;
  said: string;
  /** Something isn't handed over yet. */
  dirty: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
  /** A draw is running: an editor it removes loses the focus, which isn't the user leaving it. */
  drawing: boolean;
  /** What was submitted here, until the app's data says so too. */
  receipt: TableCanvasReceipt | null;
  /** The last draw was the last screen. */
  wasDone: boolean;
  /** The last draw's data and problems. */
  d: Clean;
  issues: Issues;
}
const views = new WeakMap<HTMLElement, View>();
const fresh = () => ({
  started: false, cells: new Map<string, Cell>(), known: [] as string[], filter: "all" as Filter, sort: null, find: "", before: null, seek: false, done: [] as Step[], undone: [] as Step[], list: [] as string[], shape: "", page: 0, index: new Map<string, number>(), at: { row: null, col: 1 } as Place,
  editing: null, count: 0, blocked: false, said: "", dirty: false, receipt: null,
});

interface Column extends Field { unique: boolean; width: number; icon: IconName }
interface Row { id: string; raw: Record<string, unknown> }
const text = (v: unknown): string => (typeof v === "string" ? v.replace(/[\r\n]+/g, " ") : typeof v === "number" && Number.isFinite(v) ? String(v) : "");
const object = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Room for a column's name on one line, about: the server can't measure. A wide letter (Chinese, Japanese, Korean) counts for two, and a very long name takes two lines. */
const nameWidth = (name: string, required: boolean) => Math.min(260, Math.ceil(74 + [...name].reduce((w, c) => w + (c > "\u2e7f" ? 13 : 6.8), required ? 10 : 0)));

/** The data with everything wrong dropped (bad data never throws; text stays text). A row without an id, or with one used before, gets one. */
function clean(raw: unknown) {
  const d = object(raw) as Partial<TableCanvasData>;
  const columns: Column[] = cleanFields(d.columns, TYPES, MAX_COLUMNS, new Set(["id", "__proto__"])).map((f) => ({
    ...f, unique: f.raw.unique === true, icon: (str(f.raw.icon) ?? TYPE_ICON[f.type]) as IconName,
    width: typeof f.raw.width === "number" && Number.isFinite(f.raw.width) ? Math.round(Math.min(600, Math.max(60, f.raw.width))) : Math.max(WIDTH[f.type]!, nameWidth(f.label, f.required)),
  }));
  const ids = new Set<string>();
  const rows: Row[] = (Array.isArray(d.rows) ? d.rows : []).flatMap((r: unknown, i) => {
    if (!r || typeof r !== "object") return [];
    let id = text((r as TableCanvasRow).id) || `r${i + 1}`;
    while (ids.has(id)) id += "_";
    ids.add(id);
    return [{ id, raw: r as Record<string, unknown> }];
  });
  const list = (v: unknown) => new Set((Array.isArray(v) ? v : []).filter((x) => ids.has(x as string)) as string[]);
  const noun = Array.isArray(d.noun) && str(d.noun[0]) && str(d.noun[1]) ? (d.noun as [string, string]) : null;
  const sent = d.submitted && typeof d.submitted === "object" ? d.submitted : null;
  return {
    title: str(d.title) ?? "",
    intro: str(d.intro),
    eyebrow: str(d.eyebrow),
    columns, rows, noun,
    cutColumns: Array.isArray(d.columns) ? Math.max(0, d.columns.length - MAX_COLUMNS) : 0,
    selected: list(d.selected),
    skipped: list(d.skipped),
    submitLabel: str(d.submitLabel),
    submitted: sent && { count: typeof sent.count === "number" && sent.count >= 0 ? sent.count : rows.length, url: typeof sent.url === "string" ? safeUrl(sent.url) : null },
  };
}
type Clean = ReturnType<typeof clean>;

function view(ctx: Ctx): View {
  let v = views.get(ctx.root);
  if (!v) {
    v = { ...asking(ctx, uid("aui-table")), ...fresh(), timer: undefined, drawing: false, wasDone: false, d: clean(null), issues: new Map() };
    views.set(ctx.root, v);
  }
  v.ctx = ctx;
  return v;
}

// ---------- the cells: the user's, the app's and the agent's ----------

const key = (row: string, col: string) => `${row}\u0000${col}`;
/** Not a column's id: cleanFields takes none that is empty, and these start with the separator. */
const SELECTED = "\u0000s", SKIPPED = "\u0000x";
const cellOf = (v: View, row: string, col: string) => v.cells.get(key(row, col));
const valueOf = (v: View, row: string, col: string): string => cellOf(v, row, col)?.value ?? "";
const isOn = (v: View, row: string, flag: typeof SELECTED | typeof SKIPPED) => !!valueOf(v, row, flag);
const rowsOn = (v: View, flag: typeof SELECTED | typeof SKIPPED) => v.d.rows.filter((r) => isOn(v, r.id, flag)).map((r) => r.id);
const numberOf = (v: View, row: string) => v.ctx.format.number((v.index.get(row) ?? -1) + 1);

/** A row the last try didn't save. It stays the user's: they can put it right before the next one. */
const failed = (v: View, row: string) => (v.phase === "done" ? undefined : v.partial?.failed.find((f) => f.id === row));
/** Nothing is being sent: the user and the agent can change what is still to be saved. */
const open = (v: View): boolean => v.phase === "idle" || v.phase === "partial";
const canEdit = (v: View, row: string): boolean => v.phase === "idle" || (v.phase === "partial" && !!failed(v, row));
const needsFix = (v: View, row: string): boolean => v.issues.has(row) || !!failed(v, row);

/** Takes the app's value of a cell. True when the agent changed it (not the table's own value coming back). */
function adopt(v: View, row: string, col: string, given: string, mark: boolean): boolean {
  const c = cellOf(v, row, col);
  if (!c) {
    const added = mark && v.started && !!given;
    v.cells.set(key(row, col), { value: given, base: given, shared: given, given, sent: [], ...(added && { prev: "", flash: "a" as const }) });
    return added;
  }
  if (given === c.base) return false;
  c.base = given;
  const own = c.sent.indexOf(given);
  if (own >= 0) {
    c.sent.splice(0, own + 1);
    return false;
  }
  if (c.value !== c.shared) return false; // the user just changed it: theirs stays, and is handed over next
  c.shared = given;
  if (given === c.value) return false;
  if (mark) {
    c.prev = c.value;
    c.flash = c.flash === "a" ? "b" : "a";
  }
  c.value = c.given = given;
  return true;
}

/** Takes the app's rows. What changed since the last data is the agent's, unless the table itself handed it over. */
function follow(v: View, d: Clean): void {
  if (v.receipt && d.submitted) v.receipt = null; // the app knows now
  if (v.wasDone && !d.submitted && !v.receipt) { // the app took "submitted" away: a new table
    Object.assign(v, fresh(), { phase: "idle", partial: undefined, message: undefined, error: null, fields: {} });
  }
  // Nothing changes under what is being sent. It is taken after a failed submit.
  if (v.started && !open(v)) return;
  const { label } = v.ctx;
  const ids = new Set(d.rows.map((r) => r.id)), before = new Set(v.known);
  let changed = 0;
  const theirs = new Set<string>();
  const added = v.started ? d.rows.filter((r) => !before.has(r.id)).length : 0;
  const removed = v.known.filter((id) => !ids.has(id)).length;
  if (removed) for (const k of [...v.cells.keys()]) if (!ids.has(k.slice(0, k.indexOf("\u0000")))) v.cells.delete(k);
  for (const { id, raw } of d.rows) {
    for (const c of d.columns) if (adopt(v, id, c.id, text(raw[c.id]), true)) {
      changed++;
      theirs.add(key(id, c.id));
    }
    adopt(v, id, SELECTED, d.selected.has(id) ? "1" : "", false);
    adopt(v, id, SKIPPED, d.skipped.has(id) ? "1" : "", false);
  }
  v.known = d.rows.map((r) => r.id);
  v.index = new Map(v.known.map((id, i) => [id, i]));
  v.d = d;
  // A step on a cell the agent changed since, or that is gone, can't be taken back: it would undo the agent's change.
  if (v.done.length || v.undone.length) {
    const still = (s: Step) => ids.has(s.row) && !theirs.has(key(s.row, s.col)) && d.columns.some((c) => c.id === s.col);
    v.done = v.done.filter(still);
    v.undone = v.undone.filter(still);
  }
  if (d.rows.length) v.started = true;
  if (!changed && !added && !removed) return;
  if (d.submitted || !before.size) return;
  const left = problems(v).size;
  v.said = [
    changed && label(changed === 1 ? "agentChangedOne" : "agentChanged", { count: v.ctx.format.number(changed) }),
    added && label("agentAdded", counted(v, added)),
    removed && label("agentRemoved", counted(v, removed)),
    left ? label(left === 1 ? "stillToFixOne" : "stillToFix", counted(v, left)) : label("nothingToFix"),
  ].filter(Boolean).join(" ");
}

function later(v: View): void {
  v.dirty = true;
  clearTimeout(v.timer);
  v.timer = setTimeout(() => {
    share(v);
    paint(v); // controlled, nothing else may draw "The agent sees your edits"
  }, SHARE_MS);
}

/** Hands the rows over (onDataChange), once per change. */
function share(v: View, removed?: boolean): void {
  clearTimeout(v.timer);
  v.timer = undefined;
  if (!v.dirty) return;
  v.dirty = false;
  const differs = (col: string) => v.d.rows.some(({ id }) => { const c = cellOf(v, id, col); return !!c && c.value !== c.shared; });
  const reason = v.d.columns.some((c) => differs(c.id)) ? "cells" : differs(SKIPPED) ? "skipped" : differs(SELECTED) ? "selected" : null;
  if (reason) handOver(v, reason, {}, removed);
}

function handOver(v: View, reason: "cells" | "selected" | "skipped" | "submitted", more: Partial<TableCanvasData>, removed?: boolean): void {
  const { ctx, d } = v;
  for (const c of v.cells.values()) {
    if (c.value !== c.shared) c.sent = [...c.sent, c.value].slice(-20);
    c.shared = c.value;
  }
  const own = new Map(d.rows.map((r) => [r.raw, r.id]));
  const raw = object(ctx.data) as unknown as TableCanvasData;
  // A row the table doesn't hold (not an object) goes back as it came.
  const rows = (Array.isArray(raw.rows) ? raw.rows : []).map((r) => {
    const id = own.get(r);
    if (id === undefined) return r;
    const out: TableCanvasRow = { ...r, id };
    for (const c of d.columns) if (valueOf(v, id, c.id) !== text(r[c.id])) out[c.id] = valueOf(v, id, c.id);
    return out;
  });
  const data: TableCanvasData = { ...raw, rows, selected: rowsOn(v, SELECTED), skipped: rowsOn(v, SKIPPED), ...more };
  // Removed: there is nothing to draw any more, only the last edits to hand over.
  if (removed) ctx.emit("dataChange", { data, reason });
  else ctx.setData(data, reason);
}

// ---------- what is wrong ----------

/** The wrong cells: what is wrong, by column, by row. */
type Issues = Map<string, Map<string, string>>;

function wrong(v: View, c: Column, value: string): string | null {
  const x = value.trim();
  if (c.type === "select") {
    if (x && !c.options.some((o) => o.value === x)) return v.ctx.label("option", { options: c.options.slice(0, 4).map((o) => o.label).join(", ") + (c.options.length > 4 ? "…" : "") });
    return problem({ ...c, type: "text" }, x, v.ctx.label);
  }
  return problem(c, c.type === "number" ? x.replace(/,/g, "") : x, v.ctx.label);
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const duplicate = (v: View, c: Column, rows: string[]) => v.ctx.label("duplicate", { column: c.label.toLowerCase(), rows: rows.map((id) => numberOf(v, id)).join(", ") });

/** Every row's problems: what a cell may hold, and a value that should be one of a kind. Excluded rows have none. */
function problems(v: View): Issues {
  const out: Issues = new Map();
  const rows = v.d.rows.filter((r) => !isOn(v, r.id, SKIPPED)).map((r) => r.id);
  const twice = new Map(v.d.columns.filter((c) => c.unique).map((c) => {
    const by = new Map<string, string[]>();
    for (const id of rows) {
      const x = valueOf(v, id, c.id).trim().toLowerCase();
      if (x) by.set(x, [...(by.get(x) ?? []), id]);
    }
    return [c.id, by];
  }));
  for (const id of rows) {
    const list = new Map<string, string>();
    for (const c of v.d.columns) {
      const value = valueOf(v, id, c.id);
      const others = (twice.get(c.id)?.get(value.trim().toLowerCase()) ?? []).filter((x) => x !== id);
      const what = wrong(v, c, value) ?? (others.length ? duplicate(v, c, others) : null);
      if (what) list.set(c.id, what);
    }
    if (list.size && (!v.partial || failed(v, id))) out.set(id, list); // a saved row is right, whatever it looks like now
  }
  return out;
}

/** What is wrong with the text in the editor. */
function wrongNow(v: View, e: Editing, c: Column): string | null {
  const what = wrong(v, c, e.text);
  if (what || !c.unique || !e.text.trim()) return what;
  const other = v.d.rows.find((r) => r.id !== e.row && !isOn(v, r.id, SKIPPED) && same(valueOf(v, r.id, c.id), e.text));
  return other ? duplicate(v, c, [other.id]) : null;
}

interface Count { total: number; ready: number; fix: number; skip: number }
function count(v: View): Count {
  const total = v.d.rows.length, skip = rowsOn(v, SKIPPED).length, fix = v.d.rows.filter((r) => needsFix(v, r.id)).length;
  return { total, ready: total - skip - fix, fix, skip };
}

/** What n rows are called. */
const noun = (v: View, n: number): string => (n === 1 ? v.d.noun?.[0] ?? v.ctx.label("row") : v.d.noun?.[1] ?? v.ctx.label("rows"));
const counted = (v: View, n: number) => ({ count: v.ctx.format.number(n), noun: noun(v, n) });

// ---------- which rows, in which order ----------

const edited = (v: View, row: string) => v.d.columns.some((c) => cellOf(v, row, c.id)?.prev !== undefined);

const term = (v: View) => v.find.trim().toLowerCase();

/** Makes the list again when the filter, the search, the order, the rows or the columns changed; not when a cell did. */
function relist(v: View, focused: boolean): void {
  const { columns, rows } = v.d;
  if (v.sort && !columns.some((c) => c.id === v.sort!.col)) v.sort = null;
  const looked = term(v), how = JSON.stringify([v.filter, v.sort, looked]), what = JSON.stringify([columns.map((c) => c.id), rows.map((r) => r.id)]);
  if (v.shape === how + what) return;
  // Only the rows or columns changed: what is in sight stays in sight.
  const keep = new Set(v.shape.startsWith(how) ? v.list : []);
  v.shape = how + what;
  const ids = rows.map((r) => r.id).filter((id) => keep.has(id) || ((v.filter === "all" || (v.filter === "fix" ? needsFix(v, id) : edited(v, id)))
    && (!looked || columns.some((c) => valueOf(v, id, c.id).toLowerCase().includes(looked)))));
  if (v.sort) {
    const { col, dir } = v.sort;
    const number = columns.find((c) => c.id === col)!.type === "number";
    const num = (x: string) => Number(x.replace(/,/g, "")) || 0;
    ids.sort((a, b) => {
      const x = valueOf(v, a, col).trim(), y = valueOf(v, b, col).trim();
      if (!x || !y) return x ? -1 : y ? 1 : 0; // empty cells last
      return (number ? num(x) - num(y) : x.localeCompare(y, v.ctx.locale, { numeric: true, sensitivity: "base" })) * dir;
    });
  }
  v.list = ids;
  const { row, col } = v.at;
  // Another filter or order starts at its first page; new rows from the app leave the user on theirs.
  if (!keep.size) v.page = v.seek ? Math.floor(Math.max(0, ids.indexOf(row!)) / PAGE) : 0;
  v.seek = false;
  v.page = Math.max(0, Math.min(v.page, pagesOf(v) - 1));
  if (row == null ? !focused : !shown(v).includes(row)) v.at.row = shown(v)[0] ?? null;
  v.at.col = Math.min(col, columns.length);
}

const pagesOf = (v: View) => Math.ceil(v.list.length / PAGE);
/** The rows that are drawn: one page of the list. */
const shown = (v: View) => v.list.slice(v.page * PAGE, (v.page + 1) * PAGE);

/** The filter or the order changed: nothing lights up again because it moved. */
function rearrange(v: View, change: () => void): void {
  for (const c of v.cells.values()) delete c.flash;
  change();
  paint(v);
}

// ---------- the user ----------

const table = (v: View) => v.ctx.root.querySelector("table");
const cellAt = (v: View, { row, col }: Place): HTMLElement | null =>
  (table(v)?.rows[row == null ? 0 : shown(v).indexOf(row) + 1]?.cells[col] ?? null) as HTMLElement | null;

/** Moves the grid's one tab stop, and the focus with it. Only the two cells and the bar change: no redraw. */
function goTo(v: View, row: string | null, col: number, scroll = true): void {
  v.at = { row, col: Math.max(0, Math.min(v.d.columns.length, col)) };
  if (row != null) v.before = null;
  const { root } = v.ctx;
  // A row of another page: that page is drawn first.
  const page = row == null ? v.page : Math.floor(v.list.indexOf(row) / PAGE);
  if (page >= 0 && page !== v.page) {
    v.page = page;
    paint(v);
  }
  table(v)?.querySelectorAll('[tabindex="0"]').forEach((x) => x.setAttribute("tabindex", "-1"));
  const el = cellAt(v, v.at);
  el?.setAttribute("tabindex", "0");
  const bar = root.querySelector("[data-cellbar]");
  if (bar) patch(bar, cellbar(v));
  focusOn(el);
  if (scroll) el?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
}

function move(v: View, rows: number, cols: number): void {
  // From the header the arrows go into the page that shows.
  const header = v.at.row == null;
  if (header && rows <= 0) return goTo(v, null, v.at.col + cols);
  const i = header ? v.page * PAGE - 1 : v.list.indexOf(v.at.row!);
  // Up from a page's first row is the row before it; only the table's first row leads to the header.
  const next = Math.max(-1, Math.min(v.list.length - 1, i + rows));
  goTo(v, next < 0 ? null : v.list[next]!, v.at.col + cols);
}

/** The user changed cells, the selection or the excluded rows. */
function changed(v: View, said = ""): void {
  v.said = said;
  later(v);
  paint(v);
}

function setCell(v: View, row: string, col: string, value: string): boolean {
  const c = cellOf(v, row, col);
  if (!c || c.value === value) return false;
  c.value = value;
  delete c.prev;
  delete c.flash;
  return true;
}

function setFlag(v: View, rows: string[], flag: typeof SELECTED | typeof SKIPPED, on: boolean): void {
  for (const id of rows) setCell(v, id, flag, on ? "1" : "");
}

const sayCount = (v: View, name: string, n: number) => v.ctx.label(name, counted(v, n));
function saySelected(v: View): string {
  const n = rowsOn(v, SELECTED).length;
  return n ? sayCount(v, "selected", n) : v.ctx.label("selectionCleared");
}

function select(v: View, row: string): void {
  if (v.phase !== "idle") return;
  setFlag(v, [row], SELECTED, !isOn(v, row, SELECTED));
  changed(v, saySelected(v));
}

/** The search box: the rows with that text in any column. Emptied, the user is back at their row: one they went to, or the one before the search. */
function search(v: View, find: string): void {
  rearrange(v, () => {
    if (!term(v)) v.before = v.at.row;
    v.find = find;
    v.said = ""; // the box reads out how many it found
    if (term(v)) return;
    v.seek = true;
    v.at.row = v.before ?? v.at.row;
    v.before = null;
  });
}

/** Every row again: one the user has to see is hidden by the filter or the search. */
function showAll(v: View): void {
  v.filter = "all";
  v.find = "";
}

/** Every row shown, or none when they all are already. */
function selectShown(v: View, on = !v.list.every((id) => isOn(v, id, SELECTED))): void {
  if (v.phase !== "idle") return;
  setFlag(v, v.list, SELECTED, on);
  changed(v, saySelected(v));
}

function exclude(v: View, rows: string[], on: boolean): void {
  setFlag(v, rows, SKIPPED, on);
  changed(v, sayCount(v, on ? "excluded" : "included", rows.length));
}

function setFilter(v: View, filter: Filter): void {
  if (v.filter === filter) return;
  rearrange(v, () => { v.filter = filter; });
  v.said = sayCount(v, "shown", v.list.length); // known once the rows are drawn
  const live = v.ctx.root.querySelector("[data-live]");
  if (live) patch(live, v.said);
}

function toggleSort(v: View, col: string): void {
  if (!open(v)) return;
  rearrange(v, () => { v.sort = v.sort?.col !== col ? { col, dir: 1 } : v.sort.dir === 1 ? { col, dir: -1 } : null; });
  goTo(v, null, v.d.columns.findIndex((c) => c.id === col) + 1);
}

/** Review: the next cell the agent changed, after the one the user is in. */
function review(v: View): void {
  if (v.d.rows.some((r) => edited(v, r.id) && !v.list.includes(r.id))) rearrange(v, () => showAll(v));
  const all = v.list.flatMap((id, i) => v.d.columns.flatMap((c, j) => (cellOf(v, id, c.id)?.prev === undefined ? [] : [{ id, i, col: j + 1 }])));
  const here = v.at.row == null ? -1 : v.list.indexOf(v.at.row);
  const next = all.find((x) => x.i > here || (x.i === here && x.col > v.at.col)) ?? all[0];
  if (next) goTo(v, next.id, next.col);
}

/** The user puts another value in a cell: a step they can undo. */
function put(v: View, row: string, col: string, to: string): boolean {
  const { value: from = "", prev: mark } = cellOf(v, row, col) ?? {};
  if (!setCell(v, row, col, to)) return false;
  v.done.push({ row, col, from, to, ...(mark !== undefined && { mark }) });
  v.undone = [];
  return true;
}

/** The step Undo or Redo takes: the last one in a row that can still be changed. */
const nextStep = (v: View, steps: Step[]): Step | undefined => steps.filter((s) => canEdit(v, s.row)).pop();

function takeStep(v: View, again: boolean): void {
  const [from, to] = again ? [v.undone, v.done] : [v.done, v.undone], s = nextStep(v, from);
  if (!s) return;
  from.splice(from.indexOf(s), 1);
  to.push(s);
  setCell(v, s.row, s.col, again ? s.to : s.from);
  if (!again && s.mark !== undefined) cellOf(v, s.row, s.col)!.prev = s.mark;
  if (!v.list.includes(s.row)) showAll(v);
  const col = v.d.columns.findIndex((c) => c.id === s.col);
  changed(v, v.ctx.label(again ? "redone" : "undone", { column: v.d.columns[col]!.label, row: numberOf(v, s.row) }));
  goTo(v, s.row, col + 1);
}

/** Undo and Redo, anywhere in the canvas but in a text field: that has its own. */
function onPageKey(v: View, ev: KeyboardEvent): void {
  if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.isComposing || (ev.target as Element).closest("input:not([type=checkbox]), select")) return;
  // On a keyboard of another alphabet the key is known by its place.
  const k = ev.key > "\u007f" && ev.key.length === 1 ? ev.code.slice(3).toLowerCase() : ev.key.toLowerCase();
  if (k !== "z" && k !== "y") return;
  ev.preventDefault();
  ev.stopPropagation(); // the app's own undo isn't meant
  takeStep(v, k === "y" || ev.shiftKey);
}

function revert(v: View, row: string, col: string): void {
  const prev = cellOf(v, row, col)?.prev;
  if (prev === undefined || !canEdit(v, row)) return;
  put(v, row, col, prev);
  changed(v, v.ctx.label("reverted"));
  goTo(v, row, v.d.columns.findIndex((c) => c.id === col) + 1);
}

const editorOf = (v: View) => v.ctx.root.querySelector<HTMLInputElement | HTMLSelectElement>("[data-editor]");

function edit(v: View, typed?: string): void {
  const { row, col } = v.at;
  const c = v.d.columns[col - 1];
  if (row == null || !c || !canEdit(v, row)) return;
  const from = valueOf(v, row, c.id);
  v.editing = { row, col: c.id, from, first: typed ?? from, text: typed ?? from, keyed: false };
  paint(v);
  const el = editorOf(v);
  focusOn(el);
  if (el?.tagName === "INPUT") (el as HTMLInputElement).setSelectionRange(el.value.length, el.value.length);
}

/** Closes the editor and keeps what was typed in it. */
function keep(v: View): void {
  const e = v.editing;
  v.editing = null;
  if (e && e.text !== e.from && put(v, e.row, e.col, e.text)) later(v);
}

function closeEditor(v: View, save: boolean, rows = 0, cols = 0): void {
  if (save) keep(v);
  v.editing = null;
  v.said = "";
  paint(v);
  if (rows || cols) move(v, rows, cols);
  else goTo(v, v.at.row, v.at.col, false);
}

function onEditorKey(v: View, ev: KeyboardEvent): void {
  if (!v.editing || ev.isComposing) return;
  const list = (ev.currentTarget as Element).tagName === "SELECT";
  if (ev.key === "Escape") closeEditor(v, false);
  else if (ev.key === "Enter") closeEditor(v, true, list ? 0 : ev.shiftKey ? -1 : 1);
  else if (ev.key === "Tab") closeEditor(v, true, 0, ev.shiftKey ? -1 : 1);
  else {
    if (list) v.editing.keyed = true;
    return;
  }
  ev.preventDefault();
  ev.stopPropagation(); // Escape closes the editor, not what the canvas is in
}

function onKey(v: View, ev: KeyboardEvent): void {
  if (v.editing || !open(v) || ev.isComposing) return;
  const { row, col } = v.at;
  const { columns } = v.d;
  const mod = ev.ctrlKey || ev.metaKey;
  const c = columns[col - 1];
  const k = ev.key;
  const forward = v.ctx.dir === "rtl" ? -1 : 1;
  if (k === "ArrowDown") move(v, 1, 0);
  else if (k === "ArrowUp") move(v, -1, 0);
  else if (k === "ArrowRight") move(v, 0, forward);
  else if (k === "ArrowLeft") move(v, 0, -forward);
  else if (k === "PageDown") move(v, 10, 0);
  else if (k === "PageUp") move(v, -10, 0);
  else if (k === "Home") goTo(v, mod ? v.list[0] ?? null : row, mod ? col : 0);
  else if (k === "End") goTo(v, mod ? v.list[v.list.length - 1] ?? null : row, mod ? col : columns.length);
  else if (mod && k.toLowerCase() === "a") selectShown(v, true);
  else if (row == null) {
    if (k !== "Enter" && k !== " ") return;
    if (c) toggleSort(v, c.id);
    else selectShown(v);
  } else if ((k === " " && (!c || ev.shiftKey)) || (k === "Enter" && !c)) select(v, row);
  else if (!c) return;
  else if (k === "Enter" || k === "F2") edit(v);
  else if (k === "Delete" || k === "Backspace") { if (canEdit(v, row) && put(v, row, c.id, "")) changed(v); }
  else if (k.length === 1 && !mod && !ev.altKey && c.type !== "select") edit(v, k);
  else return;
  ev.preventDefault();
  ev.stopPropagation();
}

/** The cell of an event: its place, or null (the editor, the line of an empty filter). */
function placeOf(ev: Event): Place | null {
  const t = ev.target as Element;
  const cell = t.closest?.("td, th") as HTMLTableCellElement | null;
  if (!cell || t.closest("[data-editor]")) return null;
  const row = (cell.parentElement as HTMLElement).dataset.row ?? null;
  return row == null && cell.tagName === "TD" ? null : { row, col: cell.cellIndex };
}

function onClick(v: View, ev: Event): void {
  const at = placeOf(ev);
  if (at) goTo(v, at.row, at.col, false);
}

function onDoubleClick(v: View, ev: Event): void {
  const at = placeOf(ev);
  if (!at || at.row == null || !at.col || v.editing) return;
  goTo(v, at.row, at.col, false);
  edit(v);
}

function submit(v: View): void {
  if (v.phase !== "idle") return;
  keep(v);
  v.issues = problems(v);
  if (v.issues.size) {
    v.blocked = true;
    v.error = null;
    rearrange(v, () => { v.filter = "fix"; v.find = ""; v.shape = ""; });
    const row = v.list[0]!;
    return goTo(v, row, v.d.columns.findIndex((c) => v.issues.get(row)?.has(c.id)) + 1);
  }
  share(v); // the app has exactly what is sent
  const rows = v.d.rows.filter((r) => !isOn(v, r.id, SKIPPED)).map(({ id }) => sentRow(v, id));
  if (!rows.length) return;
  v.blocked = false;
  v.ctx.track("submitted", { values: { rows: rows.length, excluded: v.d.rows.length - rows.length } });
  v.count = rows.length;
  settle(v, "submit", () => answered(v), { rows } satisfies TableCanvasResult);
}
const sentRow = (v: View, id: string): TableCanvasRow => ({ id, ...Object.fromEntries(v.d.columns.map((c) => [c.id, valueOf(v, id, c.id).trim()])) });

/** The app answered (or is being asked again). Partly done: only the failed rows show, by the name the user knows them by. */
function answered(v: View): void {
  if (v.phase === "done") return finish(v, v.partial ? v.partial.done : v.count);
  if (v.phase !== "partial") return paint(v);
  const first = v.d.columns[0]!.id;
  v.partial!.failed = v.partial!.failed.map((f) => ({ ...f, label: f.label ?? (valueOf(v, f.id, first) || undefined) }));
  rearrange(v, () => { v.filter = v.d.rows.some((r) => failed(v, r.id)) ? "fix" : v.filter; v.find = ""; v.shape = ""; });
}

/** "Partly done" and "not confirmed", in the footer. The second try sends the failed rows as they are now, and waits until they are right. */
function outcome(v: View): Child {
  const box = outcomeBox(v, () => answered(v), (only) => {
    const rows = only.filter((id) => v.d.rows.some((r) => r.id === id)).map((id) => sentRow(v, id));
    return { rows: rows.length ? rows : v.result!.rows, retry: true, only } satisfies TableCanvasResult;
  });
  if (!box || v.phase !== "partial" || !v.issues.size) return box;
  box.querySelector(".aui-btn--primary")!.setAttribute("disabled", "");
  return [box, h("p", { key: "left", class: "aui-failed" }, Icon("alert", 16), h("span", {}, v.ctx.label(v.issues.size === 1 ? "stillToFixOne" : "stillToFix", counted(v, v.issues.size))))];
}

/** They were sent: the data says so from now on. */
function finish(v: View, n: number): void {
  const submitted: TableCanvasReceipt = { count: n, ...(v.url && { url: v.url }), at: new Date().toISOString() };
  v.receipt = submitted;
  paint(v);
  handOver(v, "submitted", { submitted });
}

// ---------- drawing ----------

/** Spreadsheet letters: A, B, … */
const letter = (i: number) => String.fromCharCode(65 + i);
const strong = (n: string) => h("strong", { class: "aui-num" }, n);
const badge = (ctx: Ctx, words?: string) => h("span", { class: `aui-badge ${ctx.part("eyebrow")}` }, Icon("table", 12), words ?? ctx.label("eyebrow"));

function statusMark(v: View, kind: "ok" | "bad" | "skip", name: string): HTMLElement {
  return h("span", { class: v.ctx.part("status"), "data-state": kind, role: "img", "aria-label": name, title: name }, Icon(kind === "ok" ? "check" : kind === "bad" ? "alert" : "minus", kind === "bad" ? 12 : 14));
}

/** Ready, wrong and excluded rows as one bar, drawn without a style: the server's first frame has it too. */
function meter(v: View, n: Count): HTMLElement {
  const { part, label, format } = v.ctx;
  const at = (x: number) => `${n.total ? Math.round((x / n.total) * 1000) / 10 : 0}%`;
  const piece = (from: number, to: number, state: string) => to > from && h("line", { x1: at(from), x2: at(to), y1: 3, y2: 3, "stroke-width": 6, "data-state": state, "stroke-dasharray": state === "skip" ? "3 3" : null });
  const gap = (x: number) => x > 0 && x < n.total && h("line", { x1: at(x), x2: at(x), y1: 0, y2: 6, "stroke-width": 2, "data-state": "gap" });
  return h("div", { class: part("meter"), role: "img", "aria-label": label("meter", { ready: format.number(n.ready), fix: format.number(n.fix), excluded: format.number(n.skip) }) },
    h("svg", { width: "100%", height: 6, "aria-hidden": "true" },
      piece(0, n.ready, "ok"), piece(n.ready, n.ready + n.fix, "bad"), piece(n.ready + n.fix, n.total, "skip"), gap(n.ready), n.fix > 0 && gap(n.ready + n.fix)));
}

function toolbar(v: View, n: Count): HTMLElement {
  const { part, label, format } = v.ctx;
  const off = v.phase !== "idle", still = !open(v);
  const agent = v.d.rows.reduce((t, r) => t + v.d.columns.filter((c) => cellOf(v, r.id, c.id)?.prev !== undefined).length, 0);
  const picked = rowsOn(v, SELECTED);
  const filter = (f: Filter, name: string, many: number, icon?: IconName) => h("button", { ...control("input", "filter", f), key: f, class: part("filter"), type: "button", disabled: still, "aria-pressed": String(v.filter === f), onclick: () => setFilter(v, f) },
    icon && Icon(icon, 13), name, h("span", { class: part("filterCount"), "data-state": f !== "all" && many ? f : null }, format.number(many)));
  return h("div", { class: part("toolbar") },
    h("div", { key: "filters", class: part("filters"), role: "group", "aria-label": label("show") },
      filter("all", label("all"), n.total), filter("fix", label("needsFix"), n.fix, "alert"),
      (agent > 0 || v.filter === "agent") && filter("agent", label("agentEdits"), agent, "sparkle")),
    agent > 0 && h("button", { ...control("input", "review-next"), key: "review", class: part("review"), type: "button", disabled: still, onclick: () => review(v), "aria-label": agent === 1 ? label("reviewNameOne") : label("reviewName", { count: format.number(agent) }) },
      Icon("sparkle", 13), label("review"), Icon("arrowRight", 13)),
    picked.length > 0 && h("div", { key: "selection", class: part("selection"), role: "group", "aria-label": label("selection") },
      h("strong", { class: "aui-num" }, label("selected", counted(v, picked.length))),
      picked.some((id) => !isOn(v, id, SKIPPED)) && h("button", { ...control("input", "exclude"), key: "x", class: part("exclude"), type: "button", disabled: off, onclick: () => exclude(v, picked, true) }, Icon("minus", 13), label("exclude")),
      picked.some((id) => isOn(v, id, SKIPPED)) && h("button", { ...control("input", "include"), key: "i", class: part("include"), type: "button", disabled: off, onclick: () => exclude(v, picked, false) }, Icon("plus", 13), label("include")),
      h("button", { ...control("input", "clear-selection"), key: "c", class: part("clear"), type: "button", disabled: off, "aria-label": label("clear"), title: label("clear"), onclick: () => { setFlag(v, picked, SELECTED, false); changed(v, saySelected(v)); } }, Icon("x", 13))));
}

/** The bar above the table: where the user is, what the whole cell holds, what is wrong with it, and the keys. */
function cellbar(v: View): Child[] {
  const { label, part } = v.ctx;
  const { row, col } = v.at;
  const c = v.d.columns[col - 1];
  const hidden = { "aria-hidden": "true" }; // the cell itself says all of it
  const keys = (...list: [string, string][]) => h("span", { class: "aui-table-canvas__keys", ...hidden }, list.map(([k, what]) => [h("kbd", {}, k), label(what)]));
  const ref = (name: string) => h("span", { class: "aui-table-canvas__ref", ...hidden }, name);
  const enter = label("keyEnter");
  if (row == null) {
    return [ref(c ? letter(col - 1) : "↓"), h("span", { class: "aui-table-canvas__where", ...hidden }, c ? label("sortBy", { column: c.label }) : label("selectAll")), keys([enter, c ? "keySorts" : "keySelects"], ["↓", "keyRows"])];
  }
  const num = numberOf(v, row);
  const bad = v.issues.get(row), no = failed(v, row) && reason(v, row);
  const said = (kind: string, icon: IconName, words: string) => h("span", { class: "aui-table-canvas__msg", "data-state": kind }, Icon(icon, 13), h("span", { title: words }, words));
  if (!c) {
    return [ref(num), h("span", { class: "aui-table-canvas__where", ...hidden }, h("b", {}, label("rowName", { row: num })),
      isOn(v, row, SKIPPED) ? h("span", {}, label("excludedRow")) : no ? said("bad", "alert", no) : v.partial ? h("span", {}, label("done")) : bad ? said("bad", "alert", [...bad.values()].join(" · ")) : h("span", {}, label("ready"))), keys([label("keySpace"), "keySelects"])];
  }
  const value = valueOf(v, row, c.id) || label("empty"), prev = cellOf(v, row, c.id)?.prev, what = bad?.get(c.id) ?? no;
  return [
    ref(`${letter(col - 1)}${num}`),
    h("span", { class: "aui-table-canvas__where", ...hidden }, h("b", {}, c.label), h("span", { class: "aui-table-canvas__whole", title: value }, value),
      what && said("bad", "alert", what), prev !== undefined && said("agent", "sparkle", label("changedFrom", { value: prev || label("empty") }))),
    prev !== undefined && h("button", { ...control("input", "revert"), class: part("revert"), type: "button", disabled: !canEdit(v, row), "aria-label": label("revertName", { column: c.label, row: num }), onclick: () => revert(v, row, c.id) }, Icon("undo", 12), label("revert")),
    v.editing ? keys([enter, "keySaves"], [label("keyEscape"), "keyCancels"]) : canEdit(v, row) && keys([enter, "keyEdits"], ...(v.phase === "idle" ? [[label("keySpace"), "keySelects"] as [string, string]] : [])),
  ];
}

/** Why a row wasn't saved. */
const reason = (v: View, row: string): string => failed(v, row)?.reason ?? v.ctx.label("rowFailed");
const tab = (v: View, row: string | null, col: number) => (v.at.row === row && v.at.col === col ? "0" : "-1");

function head(v: View): HTMLElement {
  const { part, label } = v.ctx;
  const on = v.list.filter((id) => isOn(v, id, SELECTED)).length;
  const all = on > 0 && on === v.list.length;
  return h("tr", { role: "row", "aria-rowindex": 1 },
    h("th", { role: "columnheader", scope: "col", class: "aui-table-canvas__c0", tabindex: tab(v, null, 0), "aria-label": label("selectColumn") },
      h("span", { class: "aui-table-canvas__c0in" }, h("input", {
        ...control("input", "select-all"), class: part("check"), type: "checkbox", tabindex: "-1", checked: all, "data-some": on > 0 && !all, disabled: v.phase !== "idle", "aria-label": label("selectAll"), onchange: () => selectShown(v),
      }))),
    v.d.columns.map((c, i) => {
      const dir = v.sort?.col === c.id ? v.sort.dir : 0;
      return h("th", { key: c.id, role: "columnheader", scope: "col", class: i ? null : "aui-table-canvas__c1", tabindex: tab(v, null, i + 1), "aria-sort": dir ? (dir === 1 ? "ascending" : "descending") : null },
        h("button", { ...control("input", "sort", c.id), class: part("sort"), type: "button", tabindex: "-1", disabled: !open(v), onclick: () => toggleSort(v, c.id) },
          h("span", { class: "aui-table-canvas__type", "aria-hidden": "true" }, Icon(c.icon, 13)),
          h("span", { class: "aui-table-canvas__name", title: c.label }, c.label, c.required && [h("span", { class: "aui-field__req", "aria-hidden": "true" }, " *"), h("span", { class: "aui-sr" }, label("requiredColumn"))]),
          h("span", { class: "aui-table-canvas__arrow", "aria-hidden": "true" }, Icon(dir ? "chevron" : "sort", 13))));
    }));
}

function editor(v: View, e: Editing, c: Column): Child[] {
  const { part, label } = v.ctx;
  const what = wrongNow(v, e, c);
  const tip = `${v.id}-tip`;
  const read = (ev: Event) => { e.text = (ev.currentTarget as HTMLInputElement).value; };
  const props = {
    ...control("input", "cell", e.row, c.id, "edit"), key: "editor", class: part("editor"), "data-editor": "", "data-sensitive": c.sensitive, "aria-label": label("cellName", { column: c.label, row: numberOf(v, e.row) }), "aria-describedby": what ? tip : null, "aria-invalid": what ? "true" : null,
    oninput: (ev: Event) => { read(ev); paint(v); },
    onkeydown: (ev: KeyboardEvent) => onEditorKey(v, ev),
    onblur: (ev: FocusEvent) => {
      // Not when the whole window lost the focus: the editor still has it there.
      if (v.drawing || v.editing !== e || (v.ctx.root.getRootNode() as Document | ShadowRoot).activeElement === ev.currentTarget) return;
      keep(v);
      paint(v);
    },
  };
  const offered = c.options.some((o) => o.value === e.first);
  return [
    c.type === "select"
      ? h("select", { ...props, onchange: (ev: Event) => { read(ev); if (e.keyed) paint(v); else closeEditor(v, true); } },
        !offered && h("option", { value: e.first, selected: true }, e.first ? label("notAnOption", { value: e.first }) : label("choose")),
        c.options.map((o) => h("option", { value: o.value, selected: o.value === e.first }, o.label)))
      : h("input", { ...props, type: "text", value: e.first || null, spellcheck: "false", autocomplete: "off", inputmode: INPUT_MODE[c.type] }),
    h("span", { key: "tip", class: part("tip"), id: tip, role: "alert", hidden: !what }, what && [Icon("alert", 12), h("span", {}, what)]),
  ];
}

function cell(v: View, row: string, c: Column, i: number): HTMLElement {
  const { part, label } = v.ctx;
  const { value, prev, flash } = cellOf(v, row, c.id)!;
  const what = v.issues.get(row)?.get(c.id);
  const e = v.editing?.row === row && v.editing.col === c.id ? v.editing : null;
  return h("td", {
    ...control("input", "cell", row, c.id), "data-sensitive": c.sensitive, key: c.id, role: "gridcell", class: [part("cell"), !i && "aui-table-canvas__c1"], tabindex: tab(v, row, i + 1), "data-type": c.type, "data-agent": prev !== undefined, "data-flash": flash, "data-editing": !!e,
    "aria-invalid": what ? "true" : null, "aria-readonly": canEdit(v, row) ? null : "true",
    title: what ?? (prev !== undefined ? label("editedTitle", { value: prev || label("empty") }) : null),
  },
  h("span", { class: "aui-table-canvas__in" },
    h("span", { class: part("value"), "data-empty": !value, title: what || prev !== undefined ? null : value || null }, value || (what ? label("missing") : "")),
    what && [Icon("alert", 13), h("span", { class: "aui-sr" }, ", ", label("cellToFix", { problem: what }))],
    prev !== undefined && h("span", { class: "aui-sr" }, ", ", label("cellEdited"))),
  e && editor(v, e, c));
}

function row(v: View, id: string, i: number): HTMLElement {
  const { part, label, format } = v.ctx;
  const num = numberOf(v, id);
  const skip = isOn(v, id, SKIPPED), on = isOn(v, id, SELECTED), bad = v.issues.get(id)?.size ?? 0;
  const name = label("rowName", { row: num });
  return h("tr", { key: id, role: "row", "data-row": id, "data-done": !!v.partial && !skip && !failed(v, id), "data-skipped": skip, "aria-rowindex": i + 2, "aria-label": name, "aria-selected": String(on) },
    h("td", { role: "gridcell", class: "aui-table-canvas__c0", tabindex: tab(v, id, 0) }, h("span", { class: "aui-table-canvas__c0in" },
      h("input", { ...control("input", "row", id, "select"), class: part("check"), type: "checkbox", tabindex: "-1", checked: on, disabled: v.phase !== "idle", "aria-label": label("selectRow", { row: num }), onchange: () => select(v, id) }),
      h("span", { class: "aui-table-canvas__num aui-num", "aria-hidden": "true" }, num),
      skip ? statusMark(v, "skip", label("rowExcluded", { row: num }))
        : failed(v, id) ? statusMark(v, "bad", `${name}: ${reason(v, id)}`) : v.partial ? statusMark(v, "ok", label("rowDone", { row: num }))
        : bad ? statusMark(v, "bad", label(bad === 1 ? "rowToFixOne" : "rowToFix", { row: num, count: format.number(bad) })) : statusMark(v, "ok", label("rowReady", { row: num })))),
    v.d.columns.map((c, j) => cell(v, id, c, j)));
}

function grid(v: View): HTMLElement {
  const { part, label } = v.ctx;
  const { columns } = v.d;
  const none = term(v) ? label("noMatch", { noun: noun(v, 0), term: v.find.trim() }) : v.filter === "fix" ? label("noneToFix", { noun: noun(v, 0) }) : v.filter === "agent" ? label("noneEdited") : label("noRows", { noun: noun(v, 0) });
  // Widths as attributes, not styles: the server's first frame has them, and a strict CSP allows them.
  return h("table", {
    class: part("grid"), role: "grid", "aria-labelledby": `${v.id}-title`, "aria-multiselectable": "true", "aria-rowcount": v.list.length + 1, "aria-colcount": columns.length + 1,
    "aria-busy": v.phase === "busy" ? "true" : null, width: headWidth(v) + columns.reduce((t, c) => t + c.width, 0), "data-wide": wide(v) || null,
    onkeydown: (ev: KeyboardEvent) => onKey(v, ev), onclick: (ev: Event) => onClick(v, ev), ondblclick: (ev: Event) => onDoubleClick(v, ev),
  },
  h("colgroup", {}, h("col", { width: headWidth(v) }), columns.map((c) => h("col", { key: c.id, width: c.width }))),
  h("thead", {}, head(v)),
  h("tbody", {}, v.list.length ? shown(v).map((id, i) => row(v, id, v.page * PAGE + i))
    : h("tr", { role: "row" }, h("td", { role: "gridcell", class: part("none"), colspan: columns.length + 1 }, h("span", {}, v.filter !== "all" && !term(v) && Icon("check", 16), none)))));
}

function footer(v: View, n: Count): HTMLElement {
  const { part, label, format } = v.ctx;
  const busy = v.phase === "busy";
  const go = n.total - n.skip;
  // The app's own words for the button: {n} rows, and one row isn't "1 contacts".
  let own = v.d.submitLabel?.replace("{n}", format.number(go));
  if (go === 1 && v.d.noun) own = own?.split(v.d.noun[1]).join(v.d.noun[0]);
  const blocked = v.blocked && n.fix > 0 ? label(n.fix === 1 ? "blockedOne" : "blocked", counted(v, n.fix)) : null;
  return h("footer", { class: part("footer") },
    outcome(v) ?? errorBox({ ...v, error: v.error ?? blocked }), otherErrors(v.fields, []),
    !unsettledPhase(v) && h("div", { class: "aui-table-canvas__footRow" },
      h("div", { class: "aui-table-canvas__sum" },
        h("div", { class: part("summary") },
          h("span", { "data-state": "ok" }, Icon("check", 13), strong(format.number(n.ready)), " ", label("rowsReady")),
          h("span", { "data-state": n.fix ? "bad" : null }, Icon("alert", 13), strong(format.number(n.fix)), " ", label(n.fix === 1 ? "rowsToFixOne" : "rowsToFix", { noun: noun(v, n.fix) })),
          n.skip > 0 && h("span", {}, Icon("minus", 13), strong(format.number(n.skip)), " ", label("rowsExcluded")),
          h("span", { class: part("shared"), "data-state": v.dirty ? "wait" : "ok" }, v.dirty ? h("i", { "aria-hidden": "true" }) : Icon("check", 13), label(v.dirty ? "sharing" : "shared"))),
        meter(v, n)),
      h("button", { ...control("commit", "submit"), class: `aui-btn aui-btn--primary ${part("submit")}`, type: "button", disabled: v.phase !== "idle" || !go, "aria-busy": busy ? "true" : null, onclick: () => submit(v) },
        busy ? [Spinner(), label("busy")] : [h("span", {}, own ?? label("submit", counted(v, go))), Icon("arrowRight", 15)])));
}

const top = (v: View, d: Clean) => h("header", { class: v.ctx.part("top") },
  h("div", { class: "aui-table-canvas__heading" }, badge(v.ctx, d.eyebrow), h("h2", { class: v.ctx.part("title"), id: `${v.id}-title` }, d.title), d.intro && h("p", { class: v.ctx.part("intro") }, d.intro), cut(v, d)),
  d.columns.length > 0 && tools(v));

/** Beside the title: the search, Undo and Redo. */
function tools(v: View): HTMLElement {
  const { part, label, format } = v.ctx;
  const mac = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.platform);
  const step = (name: "undo" | "redo", steps: Step[], keys: string, shortcut: string) => h("button", {
    ...control("input", name), key: name, class: part(name), type: "button", "aria-label": label(name), title: label("withKeys", { action: label(name), keys }), "aria-keyshortcuts": shortcut,
    disabled: !nextStep(v, steps), onclick: () => takeStep(v, name === "redo"),
  }, Icon(name, 15));
  const total = v.d.rows.length, found = term(v) ? v.list.length : undefined;
  const of = { found: format.number(found ?? 0), total: format.number(total) };
  return h("div", { class: "aui-table-canvas__tools" },
    found != null && h("span", { key: "found", class: `aui-num ${part("found")}`, "aria-hidden": "true" }, label("found", of)),
    SearchField({
      className: part("search"), label: label("search", counted(v, total)), value: v.find, disabled: !open(v), found, total, onInput: (x) => search(v, x),
      labels: { clear: () => label("clearSearch"), found: () => label("found", of) },
    }),
    step("undo", v.done, mac ? "⌘Z" : "Ctrl+Z", "Control+Z Meta+Z"), step("redo", v.undone, mac ? "⇧⌘Z" : "Ctrl+Shift+Z", "Control+Shift+Z Meta+Shift+Z Control+Y"));
}
/** Columns past the maximum: they aren't sent, so the user has to know. */
const cut = (v: View, d: Clean): Child => {
  const { label, format } = v.ctx;
  return d.cutColumns > 0 && h("p", { class: "aui-more__rest" }, label(d.cutColumns === 1 ? "notShownColumn" : "notShownColumns", { count: format.number(d.cutColumns) }));
};

/** "51–100 of 5,000" and the two arrows, under the rows. One page has none. */
function pager(v: View): Child {
  const { part, label } = v.ctx;
  return v.list.length > PAGE && h("div", { key: "pager", class: part("pages") }, Pager({
    className: part("pager"), label: label("pages", { noun: noun(v, 2) }), page: v.page + 1, size: PAGE, total: v.list.length, locale: v.ctx.locale,
    labels: { range: (p) => label("range", p), previous: () => label("previous"), next: () => label("next") },
    onPage: (to) => {
      v.page = to - 1;
      v.at.row = shown(v)[0] ?? null;
      v.said = "";
      paint(v);
      v.ctx.root.querySelector<HTMLElement>("[data-scroll]")?.scrollTo?.({ top: 0 });
    },
  }));
}

function drawTable(v: View): void {
  const { root, part, label } = v.ctx;
  const { d } = v;
  if (!d.columns.length) {
    return patch(root, h("div", { class: part("page") }, top(v, d), h("div", { class: "aui-table-canvas__center" }, EmptyState({ title: label("noColumns"), icon: "table" }))));
  }
  const n = count(v);
  patch(root, h("div", { class: part("page"), onkeydown: (ev: KeyboardEvent) => onPageKey(v, ev) },
    top(v, d),
    toolbar(v, n),
    h("div", { class: part("cellbar"), "data-cellbar": "" }, cellbar(v)),
    // Firefox makes a scrolling area a Tab stop of its own. The cells are the stop, and the arrows scroll.
    h("div", { class: part("scroll"), "data-scroll": "", tabindex: "-1" }, grid(v)),
    pager(v),
    footer(v, n),
    h("p", { class: `aui-sr ${part("live")}`, "aria-live": "polite", "data-live": "" }, v.said)));
  // A click changes a checkbox on its own, before it is drawn.
  root.querySelectorAll<HTMLInputElement>("table input[type=checkbox]").forEach((x) => {
    x.checked = x.hasAttribute("checked");
    x.indeterminate = x.hasAttribute("data-some");
  });
  // A cell that is scrolled to doesn't end up under the column that stays in sight.
  root.querySelector<HTMLElement>("[data-scroll]")?.style.setProperty("scroll-padding-inline-start", `${headWidth(v) + d.columns[0]!.width}px`);
}

const sentWords = (v: View, n: number): string => (v.partial ? v.ctx.label("partialTitle", { done: v.partial.done, total: v.partial.total }) : v.ctx.label("submitted", counted(v, n)));

/** The last screen. The focus goes to its title when the user was in the table; else it is read out. */
function drawDone(v: View, d: Clean): void {
  const { root, part, label } = v.ctx;
  const first = !v.wasDone;
  if (first) v.focused = !!focusIn(root) || (!!v.from && unfocused());
  v.from = null;
  const n = v.receipt?.count ?? d.submitted!.count, some = v.partial, left = Math.max(0, d.rows.length - (some?.total ?? n));
  patch(root, h("div", { class: part("page") }, h("div", { class: part("finished"), role: "status", "aria-live": v.focused ? "off" : null },
    h("span", { class: "aui-table-canvas__big", "aria-hidden": "true" }, Icon("check", 28)),
    h("h2", { class: part("finishedTitle"), tabindex: "-1" }, sentWords(v, n)),
    h("p", { class: part("finishedText") }, [v.message ?? (some && label("leftOut", { count: some.failed.length })), left > 0 && label(left === 1 ? "rowsLeftOutOne" : "rowsLeftOut", counted(v, left)), label("submittedText")].filter(Boolean).join(" ")),
    h("div", { class: part("actions") }, receiptLink(v, v.receipt?.url ?? d.submitted?.url, label("openRows", { noun: noun(v, 2) }), "ghost"),
      h("button", { ...control("commit", "finish"), class: `aui-btn aui-btn--primary ${part("finish")}`, type: "button", onclick: () => v.ctx.emit("finish") }, label("finish"))))));
  if (first && v.focused) focusOn(root.querySelector<HTMLElement>("h2"));
}

/** The canvas's states, drawn as the table's own page: in bones while it loads, or a centered empty / error block. */
function pageState(ctx: Ctx, d: Clean): void {
  const { part, label } = ctx;
  const loading = ctx.view === "loading";
  const line = (i: number, header = false) => h("div", { class: "aui-table-canvas__sk-row", "data-head": header },
    h("span", {}, bone("16px", "16px", { i }), bone("16px", "8px", { i })),
    Array.from({ length: 5 }, (_, j) => h("span", {}, bone(`${header ? 45 : [82, 64, 90, 55, 72][(i + j) % 5]}%`, header ? "9px" : "10px", { i }))));
  patch(ctx.root, h("div", {
    class: `${part("page")} aui-table-canvas__state`, role: loading ? "status" : null, "aria-busy": loading ? "true" : null, "aria-live": loading ? "polite" : null,
  },
  loading && h("span", { class: "aui-sr" }, label("loading")),
  h("header", { class: part("top") }, badge(ctx, d.eyebrow),
    d.title ? h("h2", { class: part("title") }, d.title) : loading && h("h2", { class: part("title") }, bone("38%", "16px")),
    d.intro ? h("p", { class: part("intro") }, d.intro) : loading && bone("56%", "10px")),
  loading ? [
    h("div", { class: part("toolbar"), "aria-hidden": "true" }, bone("250px", "32px", { cls: "aui-bone--box" })),
    h("div", { class: "aui-table-canvas__skeleton", "aria-hidden": "true" }, line(0, true), Array.from({ length: 14 }, (_, i) => line(Math.min(i + 1, 9)))),
    h("div", { class: part("footer"), "aria-hidden": "true" }, h("div", { class: "aui-table-canvas__footRow" },
      h("div", { class: "aui-table-canvas__sum" }, bone("44%", "10px"), bone("100%", "6px", { cls: "aui-table-canvas__sk-bar" })), bone("150px", "36px", { cls: "aui-bone--box" }))),
  ] : h("div", { class: "aui-table-canvas__center" }, h("div", {}, stateBlock(ctx)))));
}

function paint(v: View): void {
  const { ctx } = v;
  const { root } = ctx, narrow = ctx.size === "compact";
  const had = focusIn(root);
  v.drawing = true;
  try {
    const ready = ctx.view === "ready";
    if (narrow || !ready) keep(v); // the editor goes away: what was typed in it is the cell's
    const d = clean(ctx.data);
    follow(v, d);
    v.d = d;
    if (v.editing && !cellOf(v, v.editing.row, v.editing.col)) v.editing = null; // its row or column is gone
    v.issues = problems(v);
    if (!v.issues.size) v.blocked = false;
    const done = !!d.submitted || !!v.receipt;
    if (narrow) drawNarrow(ctx, d.title);
    else if (!ready) pageState(ctx, d);
    else if (done) drawDone(v, d);
    else {
      relist(v, !!had?.closest("table"));
      drawTable(v);
    }
    v.wasDone = done;
  } finally {
    v.drawing = false;
  }
  // What had the focus is gone (a moved row, a button that has nothing to do any more): it goes to the user's cell.
  if (had && open(v) && !v.wasDone && unfocused()) focusOn(editorOf(v) ?? cellAt(v, v.at));
}

function render(ctx: Ctx) {
  const v = view(ctx);
  paint(v);
  return (removed?: boolean) => {
    if (!removed) return;
    if (open(v)) keep(v);
    share(v, true);
  };
}

/** For the agent: how many rows are ready, which ones the user sees, selected and changed. */
function describe(ctx: Ctx, asCard?: boolean): Partial<ScreenState> {
  const v = views.get(ctx.root);
  if (ctx.view !== "ready" || !v) return {};
  const { d } = v;
  // What became of the answer is said also where the table has no room.
  if (!asCard && ctx.size === "compact") return narrowScreen(d.title, d.submitted || v.receipt ? (v.partial ? "partial" : "done") : unsure(v));
  if (asCard && (ctx.props as TableCanvasCardProps).open) return cardScreen(ctx, "table", d.title, "the table");
  const what = d.title ? `"${d.title}"` : "the table";
  const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
  const rows = (n: number) => many(n, d.noun?.[0] ?? "row", d.noun?.[1] ?? "rows");
  const sent = v.receipt?.count ?? d.submitted?.count;
  if (sent != null) return v.partial ? { phase: "partial", text: `${v.partial.done} of ${rows(v.partial.total)} of ${what} went through.${v.partial.failed.length ? " The user left the rest out." : ""}` } : { phase: "done", text: `The user sent ${rows(sent)} of ${what}.` };
  const mine = d.rows.flatMap(({ id }) => d.columns.flatMap((c) => { const x = cellOf(v, id, c.id); return x && x.value !== x.given ? [{ c, id, x }] : []; }));
  const edited = Object.fromEntries(mine.filter(({ c }) => !c.sensitive).slice(0, 50).map(({ c, id, x }) => [`${id}.${c.id}`, { from: x.given, to: x.value }]));
  const selected = rowsOn(v, SELECTED), n = count(v);
  const opens = asCard && canOpen(ctx.props as TableCanvasCardProps), toFix = d.rows.filter((r) => needsFix(v, r.id)).map((r) => r.id).slice(0, 200);
  // The rows on the page that shows, and at most 200 of the rows to fix: a long table doesn't fill the agent's state.
  const inSight = !asCard ? { filter: v.filter, rows: shown(v), page: v.page + 1, pages: Math.max(1, pagesOf(v)), ...(term(v) && { found: v.list.length }), toFix } : opens ? { open: false, toFix } : undefined;
  if (v.phase !== "idle" || v.error) return { shown: inSight, selected, edited };
  return {
    text: [
      `${asCard ? `The card of ${what} shows ` : `The user is checking ${what}: `}${rows(n.total)}, ${n.ready} ready, ${n.fix} to fix, ${n.skip} excluded.`,
      mine.length && `They changed ${many(mine.length, "cell", "cells")}.`, selected.length && `They selected ${many(selected.length, "row", "rows")}.`,
      opens && "The user hasn't opened the table.",
    ].filter(Boolean).join(" "),
    shown: inSight, selected, edited,
  };
}

const TRACKS: Record<string, TrackDoc> = {
  shown: { doc: "The table was first shown with its rows." },
  submitted: { doc: "The user sent the rows. values: { rows, excluded }, how many of each; never a cell. msSinceShown is the time they took.", perAttempt: true, ends: true },
  failed: { doc: "The submit didn't go through (onSubmit threw or was rejected); the table stays open. The reason is never sent.", perAttempt: true },
  unconfirmed: UNCONFIRMED_TRACK,
  partial: PARTIAL_TRACK,
  left: { doc: "The table was removed before its rows were sent.", ends: true },
};

// Module-level values here are plain literals (no spread, no property read): anything else keeps this component in
// every bundle, even one that imports only applyTheme.
const WHEN_TO_USE = "Rows the user reviews and fixes in bulk before your app saves them: imported contacts, invoice lines, a price list (any number of rows, 50 on a page; 3–7 columns). The agent fixes the cells the user asks about.";
const WHEN_NOT_TO_USE = "Rows to read, sort and page, not fix (DataTable). One record (FormCanvas).";
const DATA_CHANGE: EventDoc = {
  detail: "{ data: TableCanvasData; reason: \"cells\" | \"selected\" | \"skipped\" | \"submitted\" }",
  doc: "The data changed inside the table, 600 ms after the user's last change. Controlled: pass data back. Uncontrolled: the table already kept it. reason \"cells\": the user changed cells (the selection and the excluded rows may have changed too); \"selected\" or \"skipped\": only those did; \"submitted\": onSubmit went through, data.submitted is set.",
};

/** TableCanvas.Card: the box for a chat that has none of its own. */
const cardDef: ComponentDef<TableCanvasData, TableCanvasResult, TableCanvasCardProps> = {
  name: "TableCanvas.Card",
  tag: "aui-table-canvas-card",
  block: "table-canvas",
  kind: "read-only",
  meta: { title: "Table, in the chat", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "same" },
  parts: tableCanvasParts,
  labels: tableCanvasLabels,
  props: ["open"],
  events: { ready: READY_EVENT, open: OPEN_EVENT, retry: RETRY_EVENT, screenChange: SCREEN_EVENT, track: TRACK_EVENT },
  tracks: CARD_TRACKS,
  reports: [{ from: "onReady", means: "displayed", result: "The card was shown; the agent has nothing to wait for." }],
  describe: (ctx) => describe(ctx, true),
  render: (ctx) => {
    const v = view(ctx);
    const d = clean(ctx.data);
    // Nobody edits here: the card shows the app's data as it is.
    Object.assign(v, fresh());
    follow(v, d);
    v.d = d;
    v.issues = problems(v);
    const n = count(v);
    drawCard(ctx, d.title, d.submitted ? sentWords(v, d.submitted.count) : n.fix ? ctx.label(n.fix === 1 ? "cardLineOne" : "cardLine", counted(v, n.fix)) : ctx.label("cardReady", counted(v, n.ready)));
  },
};

export const TableCanvas = /* @__PURE__ */ defineComponent<TableCanvasData, TableCanvasResult, TableCanvasProps>({
  name: "TableCanvas",
  tag: "aui-table-canvas",
  kind: "canvas",
  meta: { title: "Table", whenToUse: WHEN_TO_USE, whenNotToUse: WHEN_NOT_TO_USE, mobile: "desktop-only" },
  parts: tableCanvasParts,
  labels: tableCanvasLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    dataChange: DATA_CHANGE,
    submit: { detail: "{ rows: { id: string; [column: string]: string }[] }", doc: "The user sent the rows: all but the excluded ones, none with a problem. Save in the callback; return a Promise to keep the table busy until it settles (a rejection keeps the table and every edit, with its message). It can give an Outcome: partly done (the failed rows stay, with their reason, and a second try sends only those) or not confirmed." },
    check: CHECK_EVENT,
    finish: { detail: "undefined", doc: "The user pressed the last screen's button. Close or remove the table." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: TRACKS,
  reports: [
    { from: "onDataChange", means: "changed", result: "The user changed cells, selected or excluded rows: pass on the new data, with its rows, selected and skipped." },
    { from: "onSubmit", means: "submitted", result: "The user sent the rows: pass on how many, or { rows }. The agent can't change them any more." },
  ],
  // The agent changes cells and adds or removes rows. Which rows are selected, left out or sent is the user's.
  owners: { selected: "user", skipped: "user", submitted: "user" },
  canvas: { role: "table", editable: true },
  describe: (ctx) => describe(ctx),
  render,
  card: cardDef,
}, schema) as Omit<Component<TableCanvasProps>, "Card"> & { readonly Card: Component<TableCanvasCardProps> };
