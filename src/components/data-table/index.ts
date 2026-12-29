// DataTable: a read-only chat card with rows to compare across columns. The card sorts, searches and pages them itself. Columns that don't fit scroll, with the rows' names in view.
import { control } from "../../core/control.ts";
import { defineComponent, READY_EVENT, RETRY_EVENT, SCREEN_EVENT, TRACK_EVENT } from "../../core/define.ts";
import { h, patch, type Child } from "../../core/dom.ts";
import { hrefOf, linkTarget, list, num, obj, str, toneOf } from "../../core/records.ts";
import { renderState } from "../../core/state.ts";
import type { IconName, RenderContext, ScreenState } from "../../core/types.ts";
import { Badge } from "../../primitives/Badge.ts";
import { Card } from "../../primitives/Card.ts";
import { DownloadButton, toCsv } from "../../primitives/DownloadButton.ts";
import { Icon } from "../../primitives/Icon.ts";
import { Pager } from "../../primitives/Pager.ts";
import { recordHead } from "../../primitives/RecordCard.ts";
import { MAX_PAGE_ROWS, pagesOf } from "../../primitives/Pages.ts";
import { SearchField } from "../../primitives/SearchField.ts";
import { bone } from "../../primitives/Skeleton.ts";
import { schema } from "./schema.gen.ts";
import { tableLabels, tableParts, type TableWord } from "./labels.ts";
import type { DataTableData, DataTableProps, TableColumn, TableCsv } from "./types.ts";

export type { DataTableData, DataTableLabel, DataTablePart, DataTableProps, TableCell, TableColumn, TableCsv, TableLink } from "./types.ts";

type Ctx = RenderContext<DataTableData, never, DataTableProps>;
type Row = Record<string, unknown>;
type Dir = "asc" | "desc";
interface Sort { id: string; dir: Dir }

const MAX_COLUMNS = 12;
const MAX_ROWS = 200;
const MAX_PAGE = 50;
/** The rows a chat starts with, and a page of a pager. */
const FIRST = 5;

/** What the user did to the table. It stays when the data or the size changes. */
interface View {
  /** Their sort: null is "as listed", undefined is the data's own. */
  sort?: Sort | null;
  page: number;
  /** What is in the search box, as typed. */
  find: string;
  /** The last thing read out. */
  say: string;
}
const views = new WeakMap<HTMLElement, View>();

const TYPES = new Set<unknown>(["number", "currency", "date", "status"]);
type Kind = NonNullable<TableColumn["type"]>;
type Column = Partial<TableColumn> & { id: string; label: string; kind: Kind; end: boolean };

/** The columns with an id, each id once. */
function columnsOf(v: unknown): Column[] {
  const ids = new Set<string>();
  return list<TableColumn>(v).flatMap((c) => {
    if (!str(c.id) || ids.has(c.id!)) return [];
    ids.add(c.id!);
    const kind = TYPES.has(c.type) ? c.type! : "text";
    return [{ ...c, id: c.id!, label: str(c.label) ?? c.id!, kind, end: kind === "number" || kind === "currency" }];
  });
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** A cell's value; anything but a text with something in it or a number is an empty cell. */
const cell = (row: Row, c: Column): string | number | undefined => num(row[c.id]) ?? str(row[c.id]);
/** A number column's value, also when it came as a text. */
const numberOf = (v: string | number): number | undefined => num(typeof v === "number" ? v : v.trim() ? Number(v) : NaN);

const firstDir = (c: Column): Dir => (c.end || c.kind === "date" ? "desc" : "asc");
const orderWord = (c: Column, dir: Dir): TableWord =>
  c.end ? (dir === "desc" ? "highToLow" : "lowToHigh") : c.kind === "date" ? (dir === "desc" ? "newestFirst" : "oldestFirst") : dir === "asc" ? "aToZ" : "zToA";

function collator(locale: string): Intl.Collator {
  const options = { numeric: true, sensitivity: "base" } as const;
  try { return new Intl.Collator(locale, options); } catch { return new Intl.Collator(undefined, options); }
}

/** The rows in order, each with its place in the data. Empty cells are last either way; equal ones keep the data's order. */
function sorted(rows: Row[], c: Column | undefined, dir: Dir, locale: string): [Row, number][] {
  const all = rows.map((r, i): [Row, number] => [r, i]);
  if (!c) return all;
  const text = collator(locale);
  const keys = rows.map((r) => {
    const v = cell(r, c);
    if (v === undefined) return undefined;
    const n = c.end ? numberOf(v) : c.kind === "date" ? num(new Date(v).getTime()) : undefined;
    return n ?? String(v);
  });
  return all.sort(([, a], [, b]) => {
    const x = keys[a], y = keys[b];
    if (x === undefined || y === undefined) return x === y ? a - b : x === undefined ? 1 : -1;
    const d = typeof x === "number" && typeof y === "number" ? x - y : text.compare(String(x), String(y));
    return (dir === "asc" ? d : -d) || a - b;
  });
}

/** A cell's text as it shows; none for an empty cell. */
function shownText(ctx: Ctx, c: Column, row: Row): string | undefined {
  const v = cell(row, c);
  if (v === undefined) return undefined;
  if (c.kind === "date") {
    if (!DAY.test(String(v))) return ctx.format.date(v);
    // A day with no time is that day everywhere, not the day before west of Greenwich.
    const other = String(v).slice(0, 4) !== String(new Date().getFullYear());
    return ctx.format.date(v, { month: "short", day: "numeric", timeZone: "UTC", ...(other && { year: "numeric" }) });
  }
  const n = c.end ? numberOf(v) : undefined;
  return n === undefined ? String(v) : ctx.format.number(n, c.kind === "currency" ? { style: "currency", ...obj<object>(c.format) } : c.format);
}

function draw(ctx: Ctx, c: Column, row: Row): Child {
  const text = shownText(ctx, c, row);
  if (text === undefined) return [h("span", { class: "aui-table__none", "aria-hidden": "true" }, "–"), h("span", { class: "aui-sr" }, ctx.label("none"))];
  return c.kind === "status" ? Badge({ label: text, tone: toneOf(obj<Record<string, unknown>>(c.tones)[text]), className: ctx.part("status") }) : text;
}

/** The column that names the rows: it takes the spare width, and stays in view while the others scroll. */
const leadOf = (columns: Column[], id?: unknown) => columns.find((c) => c.id === id) ?? columns.find((c) => c.kind === "text") ?? columns[0];

const WIDTHS = [64, 48, 72, 56, 68, 44, 60];
const UNKNOWN = /* @__PURE__ */ columnsOf([{ id: "a" }, { id: "b", type: "date" }, { id: "c", type: "currency" }, { id: "d", type: "status" }]);

/** Bones in the table's shape. The columns' names show when they are known. */
function skeleton(known: Column[], count: number): Child {
  const columns = known.length ? known : UNKNOWN, lead = leadOf(columns);
  const cellBone = (c: Column, i: number) => c.kind === "status" ? bone("60px", "16px", { cls: "aui-table__sk-pill", i })
    : c.end ? bone(c.kind === "currency" ? "52px" : "32px", "9px", { cls: "aui-table__sk-end", i })
    : bone(c.kind === "date" ? "44px" : `${WIDTHS[i % WIDTHS.length]}%`, "9px", { i });
  const attrs = (c: Column, cls: string) => ({ class: [cls, c === lead && "aui-table__lead"], "data-end": c.end });
  return h("div", { class: "aui-rec__edge aui-table__rows aui-table__rows--sk" }, h("table", { class: "aui-table__table" },
    h("thead", {}, h("tr", {}, columns.map((c, k) => h("th", attrs(c, "aui-table__headCell"),
      h("span", { class: "aui-table__sort" }, known.length ? c.label : bone(`${28 + (k % 3) * 10}px`, "8px", { cls: c.end ? "aui-table__sk-end" : "" })))))),
    h("tbody", {}, Array.from({ length: count }, (_, i) => h("tr", { class: "aui-table__row" }, columns.map((c) => h("td", attrs(c, "aui-table__cell"), cellBone(c, i))))))));
}

/**
 * A header reached by keyboard comes into view beside the rows' names. A browser counts a sticky header as in view (Safari), or
 * puts it under the names. Not for a click: the table would move under the pointer.
 */
function reveal(e: FocusEvent): void {
  const button = e.currentTarget as HTMLElement;
  const scroller = button.closest<HTMLElement>(".aui-table__scroll"), th = button.parentElement!, lead = scroller?.querySelector(".aui-table__lead");
  if (!scroller || !lead || th === lead || !button.matches(":focus-visible")) return;
  const at = th.getBoundingClientRect(), box = scroller.getBoundingClientRect(), names = lead.getBoundingClientRect().width;
  const rtl = getComputedStyle(scroller).direction === "rtl";
  const from = box.left + (rtl ? 0 : names), to = box.right - (rtl ? names : 0);
  if (at.left < from) scroller.scrollLeft += at.left - from; else if (at.right > to) scroller.scrollLeft += Math.min(at.right - to, at.left - from);
}

/** What the card shows now: drawn by render, said by describe. */
function read(ctx: Ctx, view: View) {
  const d = obj<DataTableData>(ctx.data);
  const allColumns = columnsOf(d.columns), columns = allColumns.slice(0, MAX_COLUMNS);
  // Their sort wins over the data's, while its column is there.
  const byId = (id: unknown) => columns.find((c) => c.id === id);
  const own = view.sort && byId(view.sort.id);
  const by = view.sort === null ? undefined : own || byId(d.sortBy);
  const dir: Dir = by && own ? view.sort!.dir : d.sortDir === "asc" || d.sortDir === "desc" ? d.sortDir : by ? firstDir(by) : "asc";
  const every = list<Row>(d.rows);
  const all = every.slice(0, MAX_ROWS);
  // A chat has room for 15 rows at most, and nothing scrolls in the card: the rest is on the next page.
  const chat = ctx.size !== "full";
  const size = Math.min(chat ? MAX_PAGE_ROWS : MAX_PAGE, Math.max(1, Math.floor(num(d.pageSize) ?? FIRST)));
  const count = (n: number) => (chat ? pagesOf(n, size) : Math.max(1, Math.ceil(n / size)));
  // One page needs no search: its rows are all in sight.
  const long = count(all.length) > 1, find = long ? view.find.trim() : "", term = find.toLowerCase();
  const found = (r: Row) => !term || columns.some((c) => shownText(ctx, c, r)?.toLowerCase().includes(term));
  const rows = sorted(all, by, dir, ctx.locale).filter(([r]) => found(r));
  const pages = count(rows.length);
  const page = Math.min(view.page, pages - 1);
  const shown = pages > 1 ? rows.slice(page * size, (page + 1) * size) : rows;
  return { d, allColumns, columns, lead: leadOf(columns, d.titleColumn), by, dir, every, all, long, find, found, rows, chat, size, pages, page, shown };
}

function render(ctx: Ctx): void {
  const { label, part } = ctx;
  let view = views.get(ctx.root)!;
  if (!view) views.set(ctx.root, (view = { page: 0, find: "", say: "" }));
  const { d, allColumns, columns, lead, by, dir, every, all, long, find, found, rows, chat, size, page, shown } = read(ctx, view);
  const title = str(d.title) ?? "", subtitle = str(d.subtitle), icon = (str(d.icon) ?? "table") as IconName;
  if (ctx.view !== "ready") return renderState(ctx, { title, subtitle, skeleton: () => skeleton(columns, Math.min(FIRST, size)) });

  const order = by && label(orderWord(by, dir));
  const setSort = (c: Column | undefined, next: Dir) => {
    view.sort = c ? { id: c.id, dir: next } : null;
    view.page = 0;
    view.say = c ? label("sorted", { column: c.label, order: label(orderWord(c, next)) }) : label("unsorted");
    render(ctx);
  };
  /** The column's own direction first, then the other way, then the data's order. */
  const press = (c: Column) => {
    const start = firstDir(c), back: Dir = start === "asc" ? "desc" : "asc";
    if (c !== by) setSort(c, start); else if (dir === start) setSort(c, back); else setSort(undefined, start);
  };
  const search = (text: string) => {
    view.find = text;
    view.page = 0;
    view.say = ""; // the search box reads out how many it found
    render(ctx);
  };
  const attrs = (c: Column, name: string) => ({ class: [part(name), c === lead && "aui-table__lead", (c.end || c.kind === "date") && "aui-num"], "data-end": c.end, "data-text": c.kind === "text" });
  const th = (c: Column) => {
    const on = c === by;
    const ico = h("span", { class: `aui-table__arrow${on ? ` aui-table__arrow--${dir}` : ""}` }, Icon(on ? "chevron" : "sort", 11));
    const sorts = c.sortable !== false;
    return h("th", { ...attrs(c, "headCell"), key: c.id, scope: "col", "aria-sort": on ? (dir === "asc" ? "ascending" : "descending") : null },
      sorts ? h("button", { ...control("input", "sort", c.id), class: "aui-table__sort", type: "button", onclick: () => press(c), onfocus: reveal }, c.end && ico, h("span", {}, c.label), !c.end && ico)
        : h("span", { class: "aui-table__sort" }, c.label));
  };
  const table = () => h("table", {
    class: part("table"),
    // Columns can scroll: with no header to press, the table takes the focus for the arrow keys.
    tabindex: columns.every((c) => c.sortable === false) && "0",
  },
  h("caption", { class: "aui-sr" }, by ? label("caption", { title, column: by.label, order: order! }) : title),
  h("thead", {}, h("tr", {}, columns.map(th))),
  h("tbody", {},
    shown.map(([r, i]) => h("tr", { class: part("row"), key: `${i}` }, columns.map((c) => h("td", { ...attrs(c, "cell"), key: c.id },
      c.kind === "text" && cell(r, c) !== undefined ? h("div", { class: "aui-table__text", title: chat && String(cell(r, c)) }, draw(ctx, c, r)) : draw(ctx, c, r))))),
    !!find && !rows.length && h("tr", { key: "noMatch" }, h("td", { class: "aui-table__cell", colspan: columns.length }, h("div", { class: part("noMatch") },
      h("span", {}, label("noMatch", { term: find })),
      h("button", {
        ...control("input", "search", "reset"), class: "aui-btn aui-btn--link", type: "button",
        onclick: () => {
          search("");
          ctx.root.querySelector<HTMLElement>(".aui-search__input")?.focus();
        },
      }, label("clearSearch"))))),
    // A short last page, or a search with few rows, keeps the table's height, so the pager stays under the finger.
    long && Array.from({ length: Math.max(0, size - (shown.length || 1)) }, () => h("tr", { class: "aui-table__pad", "aria-hidden": "true" }, h("td", { class: "aui-table__cell", colspan: columns.length })))));

  const link = obj<NonNullable<DataTableData["link"]>>(d.link), href = hrefOf(link.href), text = str(link.label);
  const csv = d.csv && typeof d.csv === "object" ? obj<TableCsv>(d.csv) : null;
  const unseen = allColumns.length - columns.length, name = title || lead?.label || "";

  patch(ctx.root, Card({
    header: recordHead(ctx, { title, subtitle, icon }),
    className: `aui-rec ${part("card")}`,
    attrs: { "aria-label": title || null },
    body: [
      columns.length > 0 && long && h("div", { key: "search", class: part("search") },
        SearchField({
          label: label("search", { count: ctx.format.number(all.length) }), value: view.find, onInput: search, found: find ? rows.length : undefined, total: all.length,
          labels: { found: (p) => label("found", p), clear: () => label("clearSearch") },
        }),
        !!find && h("span", { class: `aui-num ${part("found")}`, "aria-hidden": "true" }, label("found", { found: ctx.format.number(rows.length), total: ctx.format.number(all.length) }))),
      columns.length > 0 && h("div", { key: "rows", class: "aui-rec__edge aui-table__rows" },
        h("div", { class: "aui-table__scroll" }, table()),
        every.length > all.length && h("p", { class: "aui-pages__rest" }, label("notShown", { count: ctx.format.number(every.length - all.length) }))),
      h("span", { class: "aui-sr aui-table__say", "aria-live": "polite" }, view.say),
    ],
    footer: (long || !chat || !all.length || unseen > 0 || csv || (href && text)) && h("footer", { class: ["aui-rec__foot", part("footer")] },
      (!all.length || unseen > 0) && h("div", { class: "aui-rec__text" },
        !all.length && h("span", { class: part("noRows") }, label("noRows")),
        unseen > 0 && h("span", { class: "aui-table__rest" }, label("moreColumns", { count: unseen }))),
      (long || !chat) && rows.length > 0 && Pager({
        className: part("pager"), label: name, page: page + 1, size, total: rows.length, locale: ctx.locale,
        labels: { range: (p) => label("range", p), previous: () => label("previous"), next: () => label("next") },
        onPage: (to) => { view.page = to - 1; view.say = ""; render(ctx); }, // it reads out the rows itself
      }),
      csv && DownloadButton({
        className: part("csv"), label: str(csv.label) ?? label("csv"), filename: `${(str(csv.filename) ?? (title || "table")).replace(/\.csv$/i, "")}.csv`,
        labels: { done: (p) => label("csvDone", p), failed: () => label("csvFailed") },
        // The rows the search leaves (every one without a search), also past what shows, in the order on the screen; and every column.
        content: () => toCsv([...rows.map(([r]) => r), ...every.slice(MAX_ROWS).filter(found)], allColumns.map((c) => ({ key: c.id, label: c.label }))),
        onDownload: () => ctx.track("downloaded"),
      }),
      href && text && h("a", {
        ...control("leave", "link"),
        class: `aui-btn aui-btn--ghost ${part("link")}`, href, ...linkTarget(href),
        onclick: (e: Event) => {
          ctx.track("link_clicked");
          if (!ctx.emit("linkClick", { label: text, href })) e.preventDefault();
        },
      }, text)),
  }));
}

/** For the agent: the rows that show, by name, and their order. */
function describe(ctx: Ctx): Partial<ScreenState> {
  const view = views.get(ctx.root);
  if (ctx.view !== "ready" || !view) return {};
  const { d, columns, lead, by, dir, all, find, rows, shown } = read(ctx, view);
  const name = str(d.title) ? `"${d.title}"` : "a table";
  if (!all.length) return { text: `The user sees ${name} with no rows in it.` };
  return {
    text: `The user sees ${shown.length} of ${rows.length} rows in ${name}${by ? `, sorted by ${by.label}, ${tableLabels[orderWord(by, dir)]}` : ""}.${find ? ` They search it: ${rows.length} of ${all.length} rows match.` : ""}`,
    shown: { columns: columns.map((c) => c.label), rows: lead ? shown.map(([r]) => String(cell(r, lead) ?? "")) : [] },
  };
}

export const DataTable = /* @__PURE__ */ defineComponent<DataTableData, never, DataTableProps>({
  name: "DataTable",
  tag: "aui-data-table",
  block: "table",
  kind: "read-only",
  meta: {
    title: "Data table",
    whenToUse: "6–200 rows the user compares across 3–12 columns (amounts, dates, statuses): unpaid invoices, usage by team, orders this week. The user sorts and searches them in the card, and can download them as a CSV file; the agent doesn't wait.",
    whenNotToUse: "Rows with one value or status each (RecordsList). One record (EntityCard). Rows the user fixes before saving (TableCanvas). More than 12 columns, filters by column or bulk edits (link to your app, or ReportCanvas).",
    mobile: "same",
  },
  parts: tableParts,
  labels: tableLabels,
  events: {
    ready: READY_EVENT,
    retry: RETRY_EVENT,
    linkClick: { detail: "{ label: string; href: string }", cancelable: true, doc: "The footer's link was clicked. Prevent it (return false) to handle the navigation yourself." },
    screenChange: SCREEN_EVENT,
    track: TRACK_EVENT,
  },
  tracks: {
    shown: { doc: "The table was first shown." },
    link_clicked: { doc: "The user clicked the footer's link (also when your onLinkClick handles it)." },
    downloaded: { doc: "The user downloaded the CSV file (data.csv). What is in it is never sent." },
  },
  reports: [{ from: "onReady", means: "displayed", result: "The table was shown; the agent has nothing to wait for." }],
  describe,
  render,
}, schema);
