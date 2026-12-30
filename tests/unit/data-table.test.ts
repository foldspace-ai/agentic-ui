// DataTable, a read-only card with rows to compare: its cells, sorting, pages, stacked rows, words, states, bad data.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataTable, validate, type DataTableData } from "../../src/index.ts";
import { fixtures } from "../../src/components/data-table/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const host = () => { const el = document.createElement("div"); document.body.append(el); return el; };
const data = (): DataTableData => structuredClone(fixtures.default);
const text = (el: Element, sel: string) => [...el.querySelectorAll(sel)].map((x) => x.textContent);
const mount = (props: Parameters<typeof DataTable.mount>[1]) => {
  const el = host();
  const handle = DataTable.mount(el, { theme: { motion: "none" }, locale: "en-US", ...props });
  return { el, handle };
};
/** One column of the page shown. */
const column = (el: Element, n: number) => text(el, `tbody tr:not([aria-hidden]) td:nth-child(${n})`);
const sortBy = (el: Element, label: string) => click([...el.querySelectorAll("thead button")].find((b) => b.textContent === label)!);
const pager = (el: Element) => [...el.querySelectorAll<HTMLButtonElement>(".aui-table__pager button")];
/** Which rows show, read out as it changes. */
const range = (el: Element) => text(el, '.aui-table__pager [role="status"]');
const small = (more: object = {}): DataTableData => ({
  title: "Usage",
  columns: [{ id: "team", label: "Team" }, { id: "seats", label: "Seats", type: "number" }, { id: "seen", label: "Last seen", type: "date" }],
  rows: [{ team: "Ops", seats: 12, seen: "2026-11-02" }, { team: "Design", seats: 120, seen: null }, { team: "sales", seats: null, seen: "2026-10-30" }, { team: "Team 10", seats: 3, seen: "2026-12-01" }, { team: "Team 9", seats: 3, seen: "2026-12-02" }],
  ...more,
});

describe("DataTable", () => {
  // Dates of this year show no year.
  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-10T12:00:00Z") }); });
  afterEach(() => { vi.useRealTimers(); });

  it("draws the title, a header per column and the first page, each value by its column's type", () => {
    const { el } = mount({ data: data() });
    expect(el.querySelector("section")!.getAttribute("aria-label")).toBe("Unpaid invoices");
    expect(text(el, ".aui-table__subtitle")).toEqual(["23 invoices · $289,850 outstanding"]);
    expect(text(el, "thead th")).toEqual(["Customer", "Due", "Amount", "Status"]);
    expect(text(el, "tbody tr:first-child td")).toEqual(["Acme Logistics", "Oct 28", "$12,400", "Overdue"]);
    expect(column(el, 1)).toHaveLength(5);
    expect(el.querySelectorAll("tbody .aui-badge--error")).toHaveLength(4);
    expect(el.querySelectorAll("tbody .aui-badge--primary")).toHaveLength(1);
    expect(range(el)).toEqual(["1–5 of 23"]);
  });

  it("a day is the same day in every time zone; another year says which", () => {
    const { el } = mount({ data: small({ rows: [{ team: "A", seen: "2026-01-01" }, { team: "B", seen: "2025-12-31" }, { team: "C", seen: "soon" }] }) });
    expect(column(el, 3)).toEqual(["Jan 1", "Dec 31, 2025", "soon"]);
  });

  it("sorts by a header: numbers and dates from the high end, text from A, then the other way; empty cells stay last", () => {
    const { el } = mount({ data: small() });
    expect(column(el, 1)).toEqual(["Ops", "Design", "sales", "Team 10", "Team 9"]);
    expect(el.querySelectorAll("th[aria-sort]")).toHaveLength(0);
    sortBy(el, "Seats");
    expect(column(el, 1)).toEqual(["Design", "Ops", "Team 10", "Team 9", "sales"]);
    expect(el.querySelector("th[aria-sort]")!.getAttribute("aria-sort")).toBe("descending");
    expect(text(el, "[aria-live]")).toEqual(["Sorted by Seats, high to low."]);
    expect(text(el, "caption")).toEqual(["Usage, sorted by Seats, high to low"]);
    sortBy(el, "Seats");
    expect(column(el, 1)).toEqual(["Team 10", "Team 9", "Ops", "Design", "sales"]);
    expect(el.querySelector("th[aria-sort]")!.getAttribute("aria-sort")).toBe("ascending");
    sortBy(el, "Team");
    expect(column(el, 1)).toEqual(["Design", "Ops", "sales", "Team 9", "Team 10"]);
    sortBy(el, "Last seen");
    expect(column(el, 1)).toEqual(["Team 9", "Team 10", "Ops", "sales", "Design"]);
  });

  it("a chat shows pages of 5 with arrows and no \"Show all\"; nothing scrolls up and down in the card", () => {
    const { el, handle } = mount({ data: data(), size: "compact" });
    expect([column(el, 1).length, el.querySelector(".aui-more__btn"), range(el), pager(el).length]).toEqual([5, null, ["1–5 of 23"], 2]);
    click(pager(el)[1]!);
    expect([column(el, 1).length, range(el)]).toEqual([5, ["6–10 of 23"]]);
    sortBy(el, "Amount");
    expect([column(el, 1)[0], range(el)]).toEqual(["Northwind Health", ["1–5 of 23"]]);
    expect(el.querySelector("[data-open]")).toBeNull();
    handle.update({ size: "full" });
    expect([column(el, 1).length, column(el, 1)[0], range(el)]).toEqual([5, "Northwind Health", ["1–5 of 23"]]);
    // Five rows fit on one page: no pager, and a sixth row is not worth a second page.
    expect(pager(mount({ data: small(), size: "compact" }).el)).toHaveLength(0);
    const six = small(); six.rows!.push({ team: "Legal", seats: 2, seen: null });
    const one = mount({ data: six, size: "compact" });
    expect([column(one.el, 1).length, pager(one.el).length]).toEqual([6, 0]);
  });

  it("in a chat an app can ask for up to 15 rows on a page", () => {
    expect(column(mount({ data: { ...data(), pageSize: 12 }, size: "compact" }).el, 1)).toHaveLength(12);
    const big = mount({ data: { ...data(), pageSize: 50 }, size: "compact" });
    expect([column(big.el, 1).length, range(big.el)]).toEqual([15, ["1–15 of 23"]]);
  });

  it("the third press on a header goes back to the data's order", () => {
    const { el } = mount({ data: small() });
    for (let i = 0; i < 3; i++) sortBy(el, "Team");
    expect(column(el, 1)).toEqual(["Ops", "Design", "sales", "Team 10", "Team 9"]);
    expect(el.querySelectorAll("th[aria-sort]")).toHaveLength(0);
    expect(text(el, "[aria-live]")).toEqual(["Rows as listed."]);
  });

  it("one column names the rows and stays in view: the first text, or the data's titleColumn", () => {
    const names = (d: DataTableData) => text(mount({ data: d }).el, "thead .aui-table__lead");
    expect(names(small())).toEqual(["Team"]);
    expect(names(small({ titleColumn: "seen" }))).toEqual(["Last seen"]);
    expect(names(small({ titleColumn: "nope" }))).toEqual(["Team"]);
  });

  it("12 columns show and what is past them is said; every row is there, a page at a time, and in the CSV file", async () => {
    const columns = Array.from({ length: 14 }, (_, i) => ({ id: `c${i}`, label: `C${i}` }));
    const rows = Array.from({ length: 212 }, (_, i) => ({ c0: `Row ${i}`, c13: `last ${i}` }));
    const { el } = mount({ data: { title: "T", columns, rows, csv: {} }, size: "compact" });
    expect(text(el, "thead th")).toHaveLength(12);
    expect([range(el), text(el, ".aui-pages__rest"), text(el, ".aui-table__rest")]).toEqual([["1–5 of 212"], [], ["and 2 more columns"]]);
    let file!: Blob, name = "";
    const make = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { file = b as Blob; return "blob:x"; });
    const press = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { name = this.download; });
    click(el.querySelector(".aui-table__csv button")!);
    await tick();
    await tick();
    make.mockRestore();
    press.mockRestore();
    const lines = (await file.text()).replace("﻿", "").trim().split("\r\n");
    expect([name, lines.length, lines[0]!.split(",").length, lines[212]]).toEqual(["T.csv", 213, 14, "Row 211,,,,,,,,,,,,,last 211"]);
    expect(mount({ data: small() }).el.querySelector(".aui-table__csv")).toBeNull(); // only when the data asks for it
  });

  it("tells the agent which rows show, by name, and how they are sorted", () => {
    const { el, handle } = mount({ data: data(), size: "compact" });
    expect(handle.screen()).toEqual({
      component: "DataTable", phase: "ready",
      text: "The user sees 5 of 23 rows in \"Unpaid invoices\", sorted by Due, oldest first.",
      shown: { columns: ["Customer", "Due", "Amount", "Status"], rows: ["Acme Logistics", "Northwind Health", "Globex Retail", "Initech", "Umbrella Labs"] },
    });
    sortBy(el, "Amount");
    expect(handle.screen()).toMatchObject({ text: expect.stringContaining("sorted by Amount, high to low"), shown: { rows: expect.arrayContaining(["Redwood Robotics"]) } });
    expect(mount({ data: small({ rows: [] }) }).handle.screen()).toMatchObject({ text: "The user sees \"Usage\" with no rows in it." });
  });

  it("pages: Next and Previous, off at the ends but still focusable; a short last page keeps the table's height", () => {
    const { el } = mount({ data: data() });
    const [prev, next] = pager(el);
    expect([prev!.getAttribute("aria-label"), prev!.getAttribute("aria-disabled"), next!.getAttribute("aria-label"), next!.getAttribute("aria-disabled")]).toEqual(["Previous page", "true", "Next page", null]);
    click(prev!);
    expect(range(el)).toEqual(["1–5 of 23"]);
    next!.focus();
    for (let i = 0; i < 6; i++) click(next!);
    expect(range(el)).toEqual(["21–23 of 23"]);
    expect(text(el, "[aria-live]")).toEqual([""]); // the range is read out, once
    expect(column(el, 1)).toHaveLength(3);
    expect(document.activeElement).toBe(next);
    expect(next!.getAttribute("aria-disabled")).toBe("true");
    expect(el.querySelectorAll("tbody tr[aria-hidden]")).toHaveLength(2);
    sortBy(el, "Amount"); // back to the first page
    expect(range(el)).toEqual(["1–5 of 23"]);
    expect(pager(mount({ data: small() }).el)).toEqual([]);
  });

  it("update() keeps the user's sort, and their page while it exists", () => {
    const { el, handle } = mount({ data: data() });
    sortBy(el, "Amount");
    click(pager(el)[1]!);
    const more = data();
    more.rows.push({ customer: "New one", due: "2026-12-01", amount: 99000, status: "Sent" });
    handle.update({ data: more });
    expect(range(el)).toEqual(["6–10 of 24"]);
    expect(el.querySelector("th[aria-sort]")!.textContent).toBe("Amount");
    handle.update({ data: { ...more, rows: more.rows.slice(0, 3) } });
    expect(range(el)).toEqual(["1–3 of 3"]);
  });

  const box = (el: Element) => el.querySelector<HTMLInputElement>(".aui-table__search input")!;
  const find = (el: Element, words: string) => { box(el).value = words; box(el).dispatchEvent(new Event("input", { bubbles: true })); };

  it("search: a box over the rows when there are more than a page has", () => {
    expect(box(mount({ data: data() }).el).getAttribute("aria-label")).toBe("Search 23 rows");
    expect(box(mount({ data: data(), size: "compact" }).el)).not.toBeNull();
    for (const size of ["compact", "full"] as const) expect(box(mount({ data: small(), size }).el), size).toBeNull();
  });

  it("search: any column's text as it shows, in any case, from page 1; the sort stays, and it says how many of how many", () => {
    const { el, handle } = mount({ data: data() });
    sortBy(el, "Amount");
    click(pager(el)[1]!);
    find(el, "NORTHWIND");
    expect([column(el, 1), text(el, ".aui-table__found")]).toEqual([["Northwind Health"], ["1 of 23"]]);
    find(el, "$12,400"); // as it shows, not 12400
    expect(column(el, 1)).toEqual(["Acme Logistics"]);
    find(el, "overdue");
    const all = data().rows.filter((r) => r.status === "Overdue").length;
    expect([text(el, ".aui-table__found"), column(el, 4).every((s) => s === "Overdue"), range(el)]).toEqual([[`${all} of 23`], true, [`1–${Math.min(5, all)} of ${all}`]]);
    expect(el.querySelector("th[aria-sort]")!.textContent).toBe("Amount");
    expect(handle.screen().text).toContain(`They search it: ${all} of 23 rows match.`);
    find(el, "");
    expect([range(el), el.querySelector(".aui-table__found")]).toEqual([["1–5 of 23"], null]);
  });

  it("search: nothing found says so, with a button that brings the rows back; the table keeps its height", () => {
    const { el } = mount({ data: data() });
    find(el, "zzz");
    expect(text(el, ".aui-table__noMatch span")).toEqual(["No rows match “zzz”."]);
    expect(el.querySelectorAll("tbody tr")).toHaveLength(5);
    click(el.querySelector(".aui-table__noMatch button")!);
    expect([box(el).value, range(el), document.activeElement === box(el)]).toEqual(["", ["1–5 of 23"], true]);
  });

  it("search: the CSV file has the rows it left", async () => {
    const { el } = mount({ data: { ...data(), csv: {} } });
    find(el, "northwind");
    let file!: Blob;
    const make = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { file = b as Blob; return "blob:x"; });
    const press = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    click(el.querySelector(".aui-table__csv button")!);
    await tick();
    await tick();
    make.mockRestore();
    press.mockRestore();
    expect((await file.text()).replace("\ufeff", "").trim().split("\r\n")).toEqual(["Customer,Due,Amount,Status", "Northwind Health,2026-11-02,38250,Overdue"]);
  });

  it("a column can say it doesn't sort; no rows says so", () => {
    const d = small();
    d.columns[0]!.sortable = false;
    const { el } = mount({ data: d });
    expect(text(el, "thead button")).toEqual(["Seats", "Last seen"]);
    for (const size of ["compact", "full"] as const) expect(text(mount({ data: small({ rows: [] }), size }).el, ".aui-table__noRows")).toEqual(["No rows"]);
  });

  it("the link: cancelable, and not there when it is unsafe", async () => {
    const onLinkClick = vi.fn(() => false as const), onTrack = vi.fn(), onReady = vi.fn();
    const { el } = mount({ data: small({ link: { label: "All usage", href: "/usage" } }), onLinkClick, onTrack, onReady });
    await tick();
    const a = el.querySelector("footer a")!;
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    a.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(true);
    expect(onLinkClick.mock.calls).toEqual([[{ label: "All usage", href: "/usage" }]]);
    sortBy(el, "Team");
    expect(onTrack.mock.calls.map((c) => c[0].event)).toEqual(["shown", "link_clicked"]);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect([DataTable.def.kind, DataTable.def.reports.map((r) => [r.from, r.means])]).toEqual(["read-only", [["onReady", "displayed"]]]);
    await captureWarnings(() => expect(mount({ data: small({ link: { label: "x", href: "javascript:alert(1)" } }) }).el.querySelector("a")).toBeNull());
  });

  it("takes the app's classes, words and locale", () => {
    const { el } = mount({ data: data(), locale: "de-DE", classNames: { root: "r", pager: "my-pager" }, labels: { range: "{from} bis {to} von {total}", next: "Weiter", csv: "Als CSV laden" } });
    expect(text(el, ".aui-table.r .aui-table__pager.my-pager")).toEqual(["1 bis 5 von 23"]);
    expect(pager(el)[1]!.getAttribute("aria-label")).toBe("Weiter");
    expect(text(mount({ data: { ...data(), csv: {} }, labels: { csv: "Als CSV laden" } }).el, ".aui-table__csv button")).toEqual(["Als CSV laden"]);
    expect(column(el, 3)[0]).toBe(new Intl.NumberFormat("de-DE", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(12400));
  });

  it("loading: the known columns' names over rows of bones; empty and error as any card's", () => {
    const { el, handle } = mount({ state: "loading", data: { ...data(), rows: [], pageSize: 3 } });
    expect(el.querySelector('[role="status"]')!.getAttribute("aria-busy")).toBe("true");
    expect(text(el, "thead th")).toEqual(["Customer", "Due", "Amount", "Status"]);
    expect(el.querySelectorAll("tbody tr")).toHaveLength(3);
    handle.update({ data: { title: "T", columns: [], rows: [] } });
    expect(el.querySelectorAll("thead th .aui-bone")).toHaveLength(4);
    handle.update({ state: { kind: "empty", title: "No unpaid invoices" } });
    expect(text(el, ".aui-empty__title")).toEqual(["No unpaid invoices"]);
  });
});

describe("DataTable: bad data", () => {
  it("never throws, says the JSON path, shows text as text, cuts the columns and treats a wrong cell as empty", async () => {
    const bad = {
      title: "<b>T</b>", pageSize: -3, sortBy: "nope", sortDir: "up",
      columns: [{ id: "a", label: "<i>A</i>" }, { label: "no id" }, null, { id: "a", label: "Same id" }, { id: "n", label: "N", type: "number" }, { id: "s", label: "S", type: "status", tones: "x" }, { id: "t", label: "T", type: "loud" }, ...Array.from({ length: 9 }, (_, i) => ({ id: `x${i}`, label: `X${i}` }))],
      rows: [{ a: "<u>one</u>", n: "12", s: { x: 1 }, t: [1] }, null, "row", { n: "many", s: "Open" }],
    };
    let el!: HTMLElement;
    const warnings = await captureWarnings(() => { el = mount({ data: bad as never }).el; });
    expect(warnings).toEqual(validate("DataTable", bad).map((i) => `[agentic-ui] DataTable: ${i.path} ${i.message}`));
    expect(warnings.length).toBeGreaterThan(3);
    expect(text(el, "thead th").slice(0, 4)).toEqual(["<i>A</i>", "N", "S", "T"]);
    expect(el.querySelectorAll("thead th").length).toBeLessThanOrEqual(12);
    expect(text(el, "tbody tr:first-child td").slice(0, 4)).toEqual(["<u>one</u>", "12", "–None", "–None"]);
    expect(el.querySelectorAll("b, i, u")).toHaveLength(0);
  });

  it("garbage instead of data draws an empty card, no throw", async () => {
    for (const junk of [undefined, null, 42, "x", [], { title: 5, columns: "no", rows: 3 }]) {
      const el = host();
      await captureWarnings(() => expect(() => DataTable.mount(el, { data: junk as never })).not.toThrow());
      expect(text(el, ".aui-table__noRows"), String(junk)).toEqual(["No rows"]);
    }
    for (const d of Object.values(fixtures)) expect(validate("DataTable", d)).toEqual([]);
  });
});
