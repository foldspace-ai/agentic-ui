// TableCanvas and TableCanvas.Card: rows the user and the agent clean up in bulk before the app saves them. A grid with
// one tab stop. What the user typed is never lost: not on new rows from the app, a failed import, a surface switch, or
// when the canvas is removed.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TableCanvas, validate, type TableCanvasData, type TableCanvasProps } from "../../src/index.ts";
import { fixtures } from "../../src/components/table-canvas/fixtures.ts";
import { captureWarnings, click } from "./helpers.ts";

const data = (): TableCanvasData => structuredClone(fixtures.default);
type Control = HTMLInputElement & HTMLSelectElement;
/** controlled: the test is the app and passes every change back. */
function mount(props: Partial<TableCanvasProps> & { controlled?: boolean } = {}, C: { mount: typeof TableCanvas.mount } = TableCanvas) {
  const { controlled, ...rest } = props;
  const el = document.body.appendChild(document.createElement("div"));
  const changes: { data: TableCanvasData; reason: string }[] = [];
  const tracks: { event: string; values?: object }[] = [];
  el.addEventListener("aui-track", (e) => tracks.push((e as CustomEvent).detail));
  const handle = C.mount(el, {
    ...(controlled ? { data: data() } : "data" in rest ? {} : { defaultData: data() }), size: "full", theme: { motion: "none" }, locale: "en-US",
    onDataChange: (d) => { changes.push(d); if (controlled) handle.update({ data: structuredClone(d.data) }); }, ...rest,
  });
  const q = <T extends Element = HTMLElement>(sel: string) => el.querySelector<T>(sel)!;
  const row = (id: string) => q<HTMLTableRowElement>(`tr[data-row="${id}"]`);
  const cell = (id: string, c: number) => row(id).cells[c] as HTMLTableCellElement;
  const active = () => document.activeElement as HTMLElement;
  const key = (k: string, more: KeyboardEventInit = {}) => active().dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true, ...more }));
  const editor = () => q<Control>(".aui-table-canvas__editor");
  const c = {
    el, handle, changes, tracks, q, row, cell, active, key, editor,
    all: (sel: string) => [...el.querySelectorAll<HTMLElement>(sel)],
    ids: () => [...el.querySelectorAll<HTMLElement>("tr[data-row]")].map((r) => r.dataset.row),
    value: (id: string, n: number) => cell(id, n).querySelector(".aui-table-canvas__value")?.textContent,
    /** Where the one tab stop is: "c2:1", or "head:0". */
    at: () => { const t = q<HTMLTableCellElement>("table [tabindex='0']"); return `${t.closest("tr")!.dataset.row ?? "head"}:${t.cellIndex}`; },
    text(v: string) { const x = editor(); x.value = v; x.dispatchEvent(new Event("input", { bubbles: true })); },
    /** Opens the cell, types, and presses Enter. */
    edit(id: string, n: number, v: string) { click(cell(id, n)); key("Enter"); c.text(v); key("Enter"); },
    live: () => q("[aria-live=polite]").textContent,
    filter: (n: number) => click(c.all(".aui-table-canvas__filter")[n]),
    /** New cells from the app (the agent changed them). */
    agent(cells: Record<string, Record<string, string>>, more: Partial<TableCanvasData> = {}) {
      const now = handle.props.data ?? data();
      handle.update({ data: { ...now, ...more, rows: (more.rows ?? now.rows).map((r) => ({ ...r, ...cells[r.id] })) } });
    },
    /** Puts every wrong cell right. */
    fix() { for (const [id, n, v] of FIXES) c.edit(id, n, v); return c; },
    submit: () => click(q(".aui-table-canvas__submit")),
  };
  return c;
}
const FIXES: [string, number, string][] = [
  ["c2", 4, "Germany"], ["c3", 4, "United Kingdom"], ["c5", 1, "Julien Roche"], ["c6", 2, "sofia@nordvik.example"], ["c7", 4, "United States"],
  ["c9", 3, "+1 415 555 0101"], ["c13", 2, "dana.ortiz@northwind.example"], ["c18", 2, "chloe@atelier.example"],
];
function deferred<T = void>() {
  let resolve!: (v: T) => void, reject!: (e: unknown) => void;
  const promise = new Promise<T>((a, b) => { resolve = a; reject = b; });
  return { promise, resolve, reject };
}
const settle = () => vi.advanceTimersByTimeAsync(0);
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { document.body.innerHTML = ""; vi.useRealTimers(); });

describe("TableCanvas: what it draws", () => {
  it("the title, the filters with their counts, the grid, the summary and the button with the number of rows", () => {
    const c = mount();
    expect(c.q(".aui-table-canvas__eyebrow").textContent).toBe("Table");
    expect(c.q("h2").textContent).toBe("Review imported contacts");
    expect(c.all(".aui-table-canvas__filter").map((b) => b.textContent)).toEqual(["All24", "Needs a fix9"]);
    const grid = c.q("[role=grid]");
    expect([grid.getAttribute("aria-rowcount"), grid.getAttribute("aria-colcount"), grid.getAttribute("aria-multiselectable")]).toEqual(["25", "5", "true"]);
    expect(document.getElementById(grid.getAttribute("aria-labelledby")!)).toBe(c.q("h2"));
    expect(c.all("[role=columnheader] .aui-table-canvas__sort").map((b) => b.textContent)).toEqual(["Name *, required", "Email *, required", "Phone", "Country"]);
    expect(c.ids().length).toBe(24);
    expect(c.q(".aui-table-canvas__summary").textContent).toContain("15 ready");
    expect(c.q(".aui-table-canvas__summary").textContent).toContain("9 contacts need a fix");
    expect(c.q(".aui-table-canvas__meter").getAttribute("aria-label")).toBe("15 ready, 9 need a fix, 0 excluded");
    expect(c.q(".aui-table-canvas__submit").textContent).toBe("Import 24 contacts");
    expect(c.el.querySelector("form")).toBeNull();
  });

  it("a wrong cell says what is wrong: format, required, a choice that isn't offered, the same value twice", () => {
    const c = mount();
    const title = (id: string, n: number) => c.cell(id, n).title;
    expect(title("c5", 1)).toBe("Name is required");
    expect(title("c6", 2)).toBe("Enter an email, like name@company.com");
    expect(title("c9", 3)).toBe("Enter a full phone number");
    expect(title("c3", 4)).toBe("Choose one of: United States, Canada, United Kingdom, Germany…");
    expect([title("c1", 2), title("c13", 2)]).toEqual(["Same email as row 13", "Same email as row 1"]);
    expect(c.cell("c5", 1).getAttribute("aria-invalid")).toBe("true");
    expect(c.value("c5", 1)).toBe("Missing");
    expect(c.cell("c6", 2).textContent).toContain("needs a fix: Enter an email");
    expect(c.cell("c4", 2).hasAttribute("aria-invalid")).toBe(false);
    expect(c.row("c5").querySelector("[role=img]")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 5", "1 cell needs a fix"]);
    expect(c.row("c4").querySelector("[role=img]")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 4", "ready"]);
  });

  it("numbers with thousands separators and empty optional cells are fine; a url and a number are checked", () => {
    const d: TableCanvasData = {
      title: "Prices", columns: [{ id: "sku", label: "SKU", required: true }, { id: "price", label: "Price", type: "number" }, { id: "page", label: "Page", type: "url" }],
      rows: [{ id: "a", sku: "A", price: "1,200.50", page: "acme.example/a" }, { id: "b", sku: "B", price: "cheap", page: "no page" }, { id: "c", sku: "C", price: "", page: "" }],
    };
    const c = mount({ data: d });
    expect(["a", "b", "c"].map((id) => [c.cell(id, 2).title, c.cell(id, 3).title])).toEqual([["", ""], ["Enter a number", "Enter a web address, like company.com"], ["", ""]]);
    expect(c.q(".aui-table-canvas__submit").textContent).toBe("Import 3 rows");
  });
});

describe("TableCanvas: the keyboard", () => {
  it("one tab stop in the grid: the arrows, Home, End, Page and Ctrl move it, with the focus", () => {
    const c = mount();
    expect(c.all("table [tabindex='0']").length).toBe(1);
    expect(c.at()).toBe("c1:1");
    c.q("table [tabindex='0']").focus();
    const go = (k: string, more?: KeyboardEventInit) => { c.key(k, more); expect(c.active()).toBe(c.q("table [tabindex='0']")); return c.at(); };
    expect(go("ArrowDown")).toBe("c2:1");
    expect(go("ArrowRight")).toBe("c2:2");
    expect(go("End")).toBe("c2:4");
    expect(go("ArrowRight")).toBe("c2:4");
    expect(go("Home")).toBe("c2:0");
    expect(go("PageDown")).toBe("c12:0");
    expect(go("End", { ctrlKey: true })).toBe("c24:0");
    expect(go("Home", { metaKey: true })).toBe("c1:0");
    expect(go("ArrowUp")).toBe("head:0");
    expect(go("ArrowLeft")).toBe("head:0");
    expect(c.all("table [tabindex='0']").length).toBe(1);
    expect(c.all("table button, table input").every((x) => x.tabIndex === -1)).toBe(true);
  });

  it("right to left, the left arrow goes to the next column", () => {
    const c = mount({ dir: "rtl" });
    c.q("table [tabindex='0']").focus();
    c.key("ArrowLeft");
    expect(c.at()).toBe("c1:2");
    c.key("ArrowRight");
    expect(c.at()).toBe("c1:1");
  });

  it("Enter edits a cell and goes down, Tab goes to the next one, Escape keeps the old value", () => {
    const c = mount();
    click(c.cell("c5", 1));
    c.key("Enter");
    expect(c.active()).toBe(c.editor());
    expect(c.editor().getAttribute("aria-label")).toBe("Name, row 5");
    c.text("Julien Roche");
    c.key("Enter");
    expect([c.value("c5", 1), c.at(), c.active() === c.cell("c6", 1)]).toEqual(["Julien Roche", "c6:1", true]);
    c.key("F2");
    c.text("Nobody");
    c.key("Escape");
    expect([c.value("c6", 1), c.at(), c.editor()]).toEqual(["Sofia Lindqvist", "c6:1", null]);
    c.key("Enter");
    c.text("Sofia L");
    c.key("Tab");
    expect([c.value("c6", 1), c.at()]).toEqual(["Sofia L", "c6:2"]);
  });

  it("typing replaces the cell, Delete empties it; a problem shows while typing", () => {
    const c = mount();
    click(c.cell("c4", 2));
    c.key("h");
    expect(c.editor().value).toBe("h");
    expect(c.editor().getAttribute("aria-invalid")).toBe("true");
    expect(c.q(".aui-table-canvas__tip").textContent).toBe("Enter an email, like name@company.com");
    c.text("dana@northwind.example");
    expect(c.q(".aui-table-canvas__tip").textContent).toBe("Same email as row 1");
    c.text("h@pinecrest.example");
    expect(c.q(".aui-table-canvas__tip").hidden).toBe(true);
    c.key("Enter");
    expect(c.value("c4", 2)).toBe("h@pinecrest.example");
    click(c.cell("c4", 3));
    c.key("Delete");
    expect(c.value("c4", 3)).toBe("");
  });

  it("Enter never takes an input method's text while it is composing", () => {
    const c = mount();
    click(c.cell("c4", 1));
    c.key("Enter");
    c.text("ひ");
    c.key("Enter", { isComposing: true });
    expect(c.editor().value).toBe("ひ");
  });

  it("a select cell offers the choices and keeps the wrong one until another is chosen", () => {
    const c = mount();
    click(c.cell("c3", 4));
    c.key("x");
    expect(c.editor()).toBeNull();
    c.key("Enter");
    expect(c.editor().options[0]!.textContent).toBe("UK (not an option)");
    c.editor().value = "United Kingdom";
    c.editor().dispatchEvent(new Event("change", { bubbles: true }));
    expect([c.value("c3", 4), c.editor(), c.at()]).toEqual(["United Kingdom", null, "c3:4"]);
  });

  it("leaving the cell keeps what was typed, and doesn't take the focus back", () => {
    const c = mount();
    click(c.cell("c5", 1));
    c.key("Enter");
    c.text("Julien");
    c.q(".aui-table-canvas__submit").focus();
    expect([c.value("c5", 1), c.editor(), c.active()]).toEqual(["Julien", null, c.q(".aui-table-canvas__submit")]);
  });
});

describe("TableCanvas: sort, filter, select, exclude", () => {
  it("a header sorts up, down, and not at all; empty cells come last; the focus stays on it", () => {
    const c = mount();
    const sort = () => { click(c.all(".aui-table-canvas__sort")[0]); return [c.ids()[0], c.ids()[23], c.all("th")[1]!.getAttribute("aria-sort")]; };
    expect(sort()).toEqual(["c3", "c5", "ascending"]);
    expect(c.active()).toBe(c.all("th")[1]);
    expect(sort()).toEqual(["c9", "c5", "descending"]);
    expect(sort()).toEqual(["c1", "c24", null]);
    c.key("Enter");
    expect(c.ids()[0]).toBe("c3");
  });

  it("number columns sort by their value", () => {
    const c = mount({ data: { title: "N", columns: [{ id: "n", label: "N", type: "number" }], rows: [{ id: "a", n: "1,000" }, { id: "b", n: "9" }, { id: "c", n: "" }, { id: "d", n: "20" }] } });
    click(c.q(".aui-table-canvas__sort"));
    expect(c.ids()).toEqual(["b", "d", "a", "c"]);
  });

  it("Needs a fix shows those rows; a row that is fixed there stays until the filter changes", () => {
    const c = mount();
    c.filter(1);
    expect(c.ids()).toEqual(["c1", "c2", "c3", "c5", "c6", "c7", "c9", "c13", "c18"]);
    expect(c.all(".aui-table-canvas__filter").map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(c.live()).toBe("9 contacts shown");
    c.edit("c5", 1, "Julien");
    expect(c.ids()).toContain("c5");
    expect(c.all(".aui-table-canvas__filter")[1]!.textContent).toBe("Needs a fix8");
    c.filter(0);
    c.filter(1);
    expect(c.ids()).not.toContain("c5");
  });

  it("a filter with nothing to show says so, and the tab stop is on the header", () => {
    const c = mount().fix();
    c.filter(1);
    expect(c.q("tbody").textContent).toBe("No contacts need a fix");
    expect(c.at().startsWith("head")).toBe(true);
  });

  it("Space selects a row, Ctrl+A and the header box every row shown; the bar excludes them", () => {
    const c = mount();
    click(c.cell("c2", 0));
    c.key(" ");
    expect([c.row("c2").getAttribute("aria-selected"), c.row("c2").querySelector("input")!.checked]).toEqual(["true", true]);
    expect(c.q(".aui-table-canvas__selection").textContent).toContain("1 selected");
    c.key("ArrowRight");
    c.key(" ", { shiftKey: true });
    expect(c.row("c2").getAttribute("aria-selected")).toBe("false");
    expect(c.el.querySelector(".aui-table-canvas__selection")).toBeNull();
    c.filter(1);
    click(c.cell("c2", 1));
    c.key("a", { ctrlKey: true });
    expect(c.q(".aui-table-canvas__selection").textContent).toContain("9 selected");
    click(c.q(".aui-table-canvas__exclude"));
    expect(c.live()).toBe("9 contacts excluded.");
    expect(c.q(".aui-table-canvas__submit").textContent).toBe("Import 15 contacts");
    expect(c.q(".aui-table-canvas__summary").textContent).toContain("9 excluded");
    expect(c.row("c2").querySelector("[role=img]")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 2", "excluded"]);
    click(c.q(".aui-table-canvas__include"));
    expect(c.q(".aui-table-canvas__submit").textContent).toBe("Import 24 contacts");
    click(c.q(".aui-table-canvas__clear"));
    expect(c.el.querySelector(".aui-table-canvas__selection")).toBeNull();
  });

  it("an excluded row isn't a duplicate; with every row excluded there is nothing to import", () => {
    const c = mount({ data: { ...data(), skipped: ["c13"] } });
    expect(c.cell("c1", 2).title).toBe("");
    click(c.q("thead input"));
    click(c.q(".aui-table-canvas__exclude"));
    expect(c.q<HTMLButtonElement>(".aui-table-canvas__submit").disabled).toBe(true);
  });
});

describe("TableCanvas: handing over what the user changes", () => {
  it("600 ms after the last change, once, with only that cell changed", async () => {
    const c = mount();
    c.edit("c5", 1, "Julien");
    expect(c.q(".aui-table-canvas__shared").textContent).toBe("Sharing…");
    await vi.advanceTimersByTimeAsync(500);
    c.edit("c6", 1, "Sofia");
    await vi.advanceTimersByTimeAsync(599);
    expect(c.changes.length).toBe(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(c.changes.map((x) => x.reason)).toEqual(["cells"]);
    const want = data();
    want.rows[4]!.name = "Julien";
    want.rows[5]!.name = "Sofia";
    expect(c.changes[0]!.data).toEqual({ ...want, selected: [], skipped: [] });
    expect(c.q(".aui-table-canvas__shared").textContent).toBe("The agent sees your edits");
    await vi.advanceTimersByTimeAsync(5000);
    expect(c.changes.length).toBe(1);
  });

  it("the selection and the excluded rows go the same way", async () => {
    const c = mount();
    click(c.row("c2").querySelector("input"));
    await vi.advanceTimersByTimeAsync(600);
    expect([c.changes[0]!.reason, c.changes[0]!.data.selected]).toEqual(["selected", ["c2"]]);
    click(c.q(".aui-table-canvas__exclude"));
    await vi.advanceTimersByTimeAsync(600);
    expect([c.changes[1]!.reason, c.changes[1]!.data.skipped]).toEqual(["skipped", ["c2"]]);
  });

  it("moving around or opening a cell without changing it hands over nothing", async () => {
    const c = mount();
    click(c.cell("c5", 1));
    c.key("Enter");
    c.key("Enter");
    await vi.advanceTimersByTimeAsync(1000);
    expect(c.changes).toEqual([]);
  });

  it("controlled, an app that passes everything back late doesn't undo newer edits", async () => {
    const c = mount({ data: data() });
    c.edit("c5", 1, "Jul");
    await vi.advanceTimersByTimeAsync(600);
    const late = structuredClone(c.changes[0]!.data);
    c.edit("c5", 1, "Julien");
    await vi.advanceTimersByTimeAsync(600);
    c.handle.update({ data: late });
    expect(c.value("c5", 1)).toBe("Julien");
    c.handle.update({ data: structuredClone(c.changes[1]!.data) });
    expect(c.value("c5", 1)).toBe("Julien");
    expect(c.cell("c5", 1).hasAttribute("data-agent")).toBe(false);
  });

  it("removed: the cell being typed in is handed over at once, and no timer is left", () => {
    const c = mount();
    click(c.cell("c5", 1));
    c.key("Enter");
    c.text("Julien");
    c.handle.destroy();
    expect(c.changes.map((x) => x.data.rows[4]!.name)).toEqual(["Julien"]);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("TableCanvas: the agent's edits", () => {
  it("are marked with what was there, counted, read out, and can be reverted", async () => {
    const c = mount({ data: data() });
    c.agent({ c3: { country: "United Kingdom" }, c7: { country: "United States" } });
    expect(c.value("c3", 4)).toBe("United Kingdom");
    expect(c.cell("c3", 4).title).toBe("Edited by the agent. Was: UK");
    expect(c.cell("c3", 4).hasAttribute("data-agent")).toBe(true);
    expect(c.live()).toBe("The agent changed 2 cells. 7 contacts still need a fix.");
    expect(c.all(".aui-table-canvas__filter")[2]!.textContent).toBe("Agent edits2");
    click(c.q(".aui-table-canvas__review"));
    expect([c.at(), c.active()]).toEqual(["c3:4", c.cell("c3", 4)]);
    click(c.q(".aui-table-canvas__review"));
    expect(c.at()).toBe("c7:4");
    expect(c.q(".aui-table-canvas__cellbar").textContent).toContain("The agent changed it from “USA”");
    click(c.q(".aui-table-canvas__revert"));
    expect([c.value("c7", 4), c.at(), c.live()]).toEqual(["USA", "c7:4", "Reverted the agent's edit."]);
    expect(c.cell("c7", 4).hasAttribute("data-agent")).toBe(false);
    await vi.advanceTimersByTimeAsync(600);
    expect(c.changes[0]!.data.rows.slice(2, 7).map((r) => r.country)).toEqual(["United Kingdom", "United States", "France", "Sweden", "USA"]);
    click(c.q(".aui-table-canvas__review"));
    expect(c.at()).toBe("c3:4");
  });

  it("never touch the cell the user is typing in: the text, the caret and the focus stay, and the user's text wins", () => {
    const c = mount({ data: data() });
    click(c.cell("c5", 1));
    c.key("Enter");
    c.text("Julien R");
    const editor = c.editor();
    editor.setSelectionRange(2, 4);
    c.agent({ c5: { name: "J. Roche" }, c3: { country: "United Kingdom" } });
    expect([c.editor(), c.active()]).toEqual([editor, editor]);
    expect([editor.value, editor.selectionStart, editor.selectionEnd]).toEqual(["Julien R", 2, 4]);
    expect(c.value("c3", 4)).toBe("United Kingdom");
    c.key("Enter");
    expect(c.value("c5", 1)).toBe("Julien R");
  });

  it("Escape in that cell shows the agent's value", () => {
    const c = mount({ data: data() });
    click(c.cell("c5", 1));
    c.key("Enter");
    c.agent({ c5: { name: "J. Roche" } });
    c.key("Escape");
    expect(c.value("c5", 1)).toBe("J. Roche");
  });

  it("don't undo an edit that isn't handed over yet; the other cells take theirs", async () => {
    const c = mount({ controlled: true });
    c.edit("c5", 1, "Julien Roche");
    c.agent({ c5: { name: "Agent" }, c6: { email: "sofia@nordvik.example" } });
    expect([c.value("c5", 1), c.value("c6", 2)]).toEqual(["Julien Roche", "sofia@nordvik.example"]);
    await vi.advanceTimersByTimeAsync(600);
    expect(c.handle.props.data!.rows.slice(4, 6).map((r) => [r.name, r.email])).toEqual([["Julien Roche", "julien@atelier.example"], ["Sofia Lindqvist", "sofia@nordvik.example"]]);
  });

  it("can add and remove rows, and select or exclude them", () => {
    const c = mount({ data: data() });
    const rows = [...data().rows.filter((r) => r.id !== "c13" && r.id !== "c18"), { id: "n1", name: "New One", email: "new@one.example", phone: "", country: "" }];
    c.agent({}, { rows, selected: ["c4"], skipped: ["c5", "gone"] });
    expect(c.ids().length).toBe(23);
    expect(c.row("n1").textContent).toContain("New One");
    expect(c.row("c4").getAttribute("aria-selected")).toBe("true");
    expect(c.row("c5").querySelector("[role=img]")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 5", "excluded"]);
    expect(c.live()).toBe("The agent changed 2 cells. The agent added 1 contact. The agent removed 2 contacts. 5 contacts still need a fix.");
  });

  it("a user's edit takes the mark off; a column that comes or goes is drawn", () => {
    const c = mount({ data: data() });
    c.agent({ c5: { name: "J. Roche" } });
    c.edit("c5", 1, "Julien Roche");
    expect(c.cell("c5", 1).hasAttribute("data-agent")).toBe(false);
    const now = c.handle.props.data!;
    c.handle.update({ data: { ...now, columns: [...now.columns.slice(0, 2), { id: "team", label: "Team" }] } });
    expect(c.all("th").length).toBe(4);
    expect(c.value("c5", 1)).toBe("Julien Roche");
  });
});

describe("TableCanvas: the import", () => {
  it("with something wrong it isn't sent: those rows show, with the focus on the first wrong cell", () => {
    const onSubmit = vi.fn();
    const c = mount({ onSubmit });
    c.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(c.q("[role=alert].aui-failed").textContent).toBe("9 contacts need a fix. Fix them, ask the agent to, or exclude them.");
    expect(c.ids().length).toBe(9);
    expect([c.at(), c.active()]).toEqual(["c1:2", c.cell("c1", 2)]);
    c.fix();
    expect(c.q<HTMLElement>("[role=alert].aui-failed").hidden).toBe(true);
  });

  it("sends every row but the excluded ones, trimmed, once; busy until it settles; then the last screen", async () => {
    const d = deferred<{ url: string }>();
    const onSubmit = vi.fn(() => d.promise);
    const c = mount({ onSubmit, controlled: true });
    click(c.row("c18").querySelector("input"));
    click(c.q(".aui-table-canvas__exclude"));
    for (const [id, n, v] of FIXES.slice(0, -1)) c.edit(id, n, ` ${v}`.slice(n === 4 ? 1 : 0));
    c.submit();
    c.submit();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const rows = (onSubmit.mock.calls as unknown as [{ rows: Record<string, string>[] }][])[0]![0].rows;
    expect(rows.length).toBe(23);
    expect(rows[4]).toEqual({ id: "c5", name: "Julien Roche", email: "julien@atelier.example", phone: "+33 1 5550 2290", country: "France" });
    expect(c.changes.length).toBe(1);
    expect(c.q(".aui-table-canvas__submit").textContent).toBe("Sending…");
    expect(c.q("[role=grid]").getAttribute("aria-busy")).toBe("true");
    click(c.cell("c4", 1));
    c.key("Enter");
    expect(c.editor()).toBeNull();
    d.resolve({ url: "https://crm.example/imports/7" });
    await settle();
    expect(c.q("h2").textContent).toBe("23 contacts done");
    expect(c.q("[role=status]").textContent).toContain("1 contact was excluded. The agent can still read the table, but can't change it.");
    expect(c.q("a").getAttribute("href")).toBe("https://crm.example/imports/7");
    expect([c.changes[1]!.reason, c.changes[1]!.data.submitted]).toEqual(["submitted", { count: 23, url: "https://crm.example/imports/7", at: new Date().toISOString() }]);
  });

  it("a failed import keeps every edit and says why, with the focus on the message", async () => {
    const onSubmit = vi.fn().mockRejectedValueOnce(new Error("The CRM is down.")).mockRejectedValueOnce("");
    const c = mount({ onSubmit }).fix();
    c.q(".aui-table-canvas__submit").focus();
    c.submit();
    await settle();
    expect(c.q("[data-error]").textContent).toBe("The CRM is down.");
    expect(c.active()).toBe(c.q("[data-error]"));
    expect(c.value("c5", 1)).toBe("Julien Roche");
    c.submit();
    await settle();
    expect(c.q("[data-error]").textContent).toBe("That didn't go through. Your edits are kept. Try again.");
  });

  it("a table opened again after its import shows the last screen; Close fires onFinish once", () => {
    const onFinish = vi.fn();
    const c = mount({ data: { ...data(), submitted: { count: 24, at: "2026-01-05T10:00:00Z", url: "javascript:alert(1)" } }, onFinish });
    expect(c.q("h2").textContent).toBe("24 contacts done");
    expect(c.el.querySelector("a")).toBeNull();
    click(c.q(".aui-table-canvas__finish"));
    expect(onFinish).toHaveBeenCalledTimes(1);
    c.handle.update({ data: data() });
    expect(c.ids().length).toBe(24);
  });

  it("flow events: shown, submitted with the numbers of rows and never a cell, failed, left", async () => {
    const c = mount({ onSubmit: vi.fn().mockRejectedValueOnce(new Error("no")).mockResolvedValue(undefined) }).fix();
    c.submit();
    await settle();
    c.submit();
    await settle();
    expect(c.tracks.map((t) => [t.event, t.values])).toEqual([["shown", undefined], ["submitted", { rows: 24, excluded: 0 }], ["failed", undefined], ["submitted", { rows: 24, excluded: 0 }]]);
    const left = mount();
    await settle();
    left.handle.destroy();
    expect(left.tracks.map((t) => t.event)).toEqual(["shown", "left"]);
  });
});

describe("TableCanvas: no room, and TableCanvas.Card", () => {
  it("no grid where there is no room; a half-typed cell is kept and shared", async () => {
    const c = mount();
    click(c.cell("c5", 1));
    c.key("Enter");
    c.text("Julien");
    c.handle.update({ size: "compact" });
    expect(c.el.querySelector("table, input, button")).toBeNull();
    await vi.advanceTimersByTimeAsync(600);
    expect(c.changes.map((x) => x.data.rows[4]!.name)).toEqual(["Julien"]);
    c.handle.update({ size: "full" });
    expect(c.value("c5", 1)).toBe("Julien");
  });

  it("TableCanvas.Card: how many rows need a fix, from the data, and changes with it", () => {
    const c = mount({ data: data() }, TableCanvas.Card as never);
    expect(c.q(".aui-canvas-card__line").textContent).toBe("9 contacts need a fix");
    c.handle.update({ data: { ...data(), submitted: { count: 20, at: "2026-01-05T10:00:00Z" } } });
    expect(c.q(".aui-canvas-card__line").textContent).toBe("20 contacts done");
  });
});

describe("TableCanvas: data, states, words", () => {
  it("bad data never throws: gaps are filled, wrong parts are dropped, long lists are cut without losing a row of the data", async () => {
    const cases = [null, {}, { title: 4, columns: "x", rows: "y" }, { title: "T", columns: [null, { id: "a" }, { label: "B" }, { id: "id", label: "Id" }, { id: "x", label: "X" }, { id: "x", label: "Y" }], rows: [null, 4, { x: 5 }, { id: "r", x: null }, { id: "r", x: {} }], selected: 4, skipped: [null], noun: "x", submitted: 4 }];
    await captureWarnings(() => { for (const d of cases) mount({ data: d as unknown as TableCanvasData }).handle.destroy(); });
    let c!: ReturnType<typeof mount>;
    await captureWarnings(() => { c = mount({ data: cases[3] as unknown as TableCanvasData }); });
    expect(c.ids()).toEqual(["r3", "r", "r_"]);
    expect(c.value("r3", 1)).toBe("5");
    const many = { title: "T", columns: [{ id: "x", label: "X" }], rows: Array.from({ length: 230 }, (_, i) => ({ id: `r${i}`, x: `${i}` })) };
    await captureWarnings(() => { c = mount({ data: many }); });
    expect(c.ids().length).toBe(50); // a page; all 230 are held
    c.edit("r0", 1, "new");
    await vi.advanceTimersByTimeAsync(600);
    expect([c.changes[0]!.data.rows.length, c.changes[0]!.data.rows[0]!.x]).toEqual([230, "new"]);
  });

  it("no columns: nothing to review", () => {
    expect(mount({ data: { title: "T", columns: [], rows: [] } }).el.textContent).toContain("Nothing to review");
  });

  it("loading, empty and error are the table's own page", () => {
    const c = mount({ state: "loading" });
    expect([c.q("[role=status]").getAttribute("aria-busy"), c.el.querySelector("table")]).toEqual(["true", null]);
    c.handle.update({ state: { kind: "empty", title: "No contacts" } });
    expect(c.el.textContent).toContain("No contacts");
    c.handle.update({ state: { kind: "error", title: "Couldn't read the file" } });
    expect(c.q(".aui-error").textContent).toContain("Couldn't read the file");
    c.handle.update({ state: "ready" });
    expect(c.ids().length).toBe(24);
    expect(c.el.querySelector("[data-agent]")).toBeNull();
  });

  it("every word is a label; the rows' own word comes from the data", () => {
    const c = mount({ labels: { all: "Alle", needsFix: "Zu prüfen", submit: "{count} {noun} übernehmen" }, data: { ...data(), noun: ["Kontakt", "Kontakte"], submitLabel: undefined } });
    expect(c.all(".aui-table-canvas__filter").map((b) => b.textContent)).toEqual(["Alle24", "Zu prüfen9"]);
    expect(c.q(".aui-table-canvas__submit").textContent).toBe("24 Kontakte übernehmen");
  });

  it("the example passes the schema, and the definition says what it is", () => {
    expect(validate("TableCanvas", fixtures.default)).toEqual([]);
    const { def } = TableCanvas;
    expect([def.kind, def.canvas, def.owners, def.meta.mobile]).toEqual(["canvas", { role: "table", editable: true }, { selected: "user", skipped: "user", submitted: "user" }, "desktop-only"]);
    expect(def.reports.map((r) => `${r.from} ${r.means}`)).toEqual(["onDataChange changed", "onSubmit submitted"]);
  });
});

describe("TableCanvas: honest results, in the canvas that stays open", () => {
  type Submit = NonNullable<TableCanvasProps["onSubmit"]>;
  const timeout = () => Promise.reject(Object.assign(new Error("timeout"), { name: "TimeoutError" }));
  const footer = (c: ReturnType<typeof mount>) => c.q(".aui-table-canvas__footer");
  const button = (c: ReturnType<typeof mount>, text: string) => c.all("button").find((b) => b.textContent === text) as HTMLButtonElement;
  const press = async (c: ReturnType<typeof mount>, text: string) => { click(button(c, text)); await settle(); };
  const partial = { status: "partial" as const, done: 22, total: 24, failed: [{ id: "c4", reason: "Already a contact." }, { id: "c8" }] };

  it("partly done: the failed rows stay, marked with their reason; the rest is done and can't change", async () => {
    const c = mount({ onSubmit: () => partial }).fix();
    c.submit();
    await settle();
    expect(c.ids()).toEqual(["c4", "c8"]);
    expect(c.all(".aui-table-canvas__filter").map((b) => b.textContent)).toEqual(["All24", "Needs a fix2"]);
    expect(c.row("c4").querySelector(".aui-table-canvas__status")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 4", "Already a contact."]);
    expect(c.row("c8").querySelector(".aui-table-canvas__status")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 8", "Didn't go through"]);
    expect(footer(c).textContent, "the rows by their first cell, not by their id").toBe("22 of 24 done2 didn't go through.Hiro TanakaAlready a contact.Priya RamanLeave them outTry these 2 again");
    expect(c.handle.screen()).toMatchObject({ phase: "partial" });
    c.filter(0);
    expect(c.ids().length).toBe(24);
    expect(c.row("c1").querySelector(".aui-table-canvas__status")!.getAttribute("aria-label")!.split(": ")).toEqual(["Row 1", "done"]);
    click(c.cell("c1", 1));
    c.key("Enter");
    expect(c.editor()).toBeNull();
    c.key("Delete");
    expect(c.value("c1", 1)).toBe("Dana Ortiz");
    expect(c.cell("c1", 1).getAttribute("aria-readonly")).toBe("true");
    expect(c.cell("c4", 1).getAttribute("aria-readonly")).toBeNull();
  });

  it("a failed row can be fixed, by the user or the agent; the retry sends only those, as they are now", async () => {
    const onSubmit = vi.fn<Submit>().mockResolvedValueOnce(partial).mockResolvedValueOnce({ status: "partial", done: 1, total: 2, failed: [{ id: "c8", reason: "No country." }] }).mockResolvedValueOnce(undefined);
    const c = mount({ onSubmit, controlled: true }).fix();
    c.submit();
    await settle();
    c.edit("c4", 2, "not an email");
    expect(button(c, "Try these 2 again").disabled, "never sent with something wrong in it").toBe(true);
    expect(footer(c).textContent).toContain("1 contact still needs a fix.");
    c.edit("c4", 2, " hiro2@pinecrest.example ");
    expect(button(c, "Try these 2 again").disabled).toBe(false);
    await vi.advanceTimersByTimeAsync(700);
    c.agent({ c8: { phone: "+44 161 555 0999" } });
    expect(c.value("c8", 3)).toBe("+44 161 555 0999");
    await press(c, "Try these 2 again");
    expect(onSubmit).toHaveBeenLastCalledWith({
      retry: true, only: ["c4", "c8"],
      rows: [{ id: "c4", name: "Hiro Tanaka", email: "hiro2@pinecrest.example", phone: "+1 206 555 0177", country: "United States" }, expect.objectContaining({ id: "c8", phone: "+44 161 555 0999" })],
    });
    expect(footer(c).textContent).toContain("23 of 24 done1 didn't go through.Priya RamanNo country.");
    c.filter(0);
    c.filter(1);
    expect(c.ids()).toEqual(["c8"]);
    await press(c, "Try it again");
    expect(onSubmit.mock.calls[2]![0].rows.map((r) => r.id)).toEqual(["c8"]);
    expect(c.q("h2").textContent).toBe("24 contacts done");
    expect(c.changes.at(-1)!.data.submitted!.count).toBe(24);
  });

  it("left out: the last screen says how many of all, with the focus; the data has the number that went", async () => {
    const c = mount({ onSubmit: () => partial }).fix();
    click(c.row("c1").querySelector("input")!);
    click(c.q(".aui-table-canvas__exclude"));
    c.submit();
    await settle();
    button(c, "Leave them out").focus();
    await press(c, "Leave them out");
    expect([c.q("h2").textContent, c.q(".aui-table-canvas__finishedText").textContent]).toEqual(["22 of 24 done", "2 were left out. The agent can still read the table, but can't change it."]);
    expect(document.activeElement).toBe(c.q("h2"));
    expect(c.changes.at(-1)!.data.submitted!.count).toBe(22);
  });

  it("no answer: it says so in the canvas, with the table as it is; a check can settle it, also after a second try", async () => {
    const onSubmit = vi.fn<Submit>().mockImplementationOnce(timeout).mockResolvedValueOnce(partial).mockImplementationOnce(timeout);
    const onCheck = vi.fn<NonNullable<TableCanvasProps["onCheck"]>>().mockResolvedValueOnce({ status: "failed", message: "It never arrived." }).mockResolvedValueOnce({ status: "done" });
    const c = mount({ onSubmit, onCheck }).fix();
    c.q(".aui-table-canvas__submit").focus();
    c.submit();
    await settle();
    expect(footer(c).textContent).toBe("We don't know if it went throughThere was no answer. Check before you try again, so it isn't done twice.Check for me");
    expect(document.activeElement).toBe(c.q(".aui-table-canvas__footer .aui-receipt"));
    expect(c.ids().length).toBe(24);
    expect(c.cell("c1", 1).getAttribute("aria-readonly")).toBe("true");
    await press(c, "Check for me");
    expect(c.q("[data-error]").textContent).toBe("It never arrived.");
    c.submit();
    await settle();
    await press(c, "Try these 2 again");
    expect(footer(c).textContent).toContain("We don't know if it went through");
    await press(c, "Check for me");
    expect(onCheck.mock.calls[1]![0].rows.map((r) => r.id)).toEqual(["c4", "c8"]);
    expect(c.q("h2").textContent).toBe("24 contacts done");
  });

  it("what the app says about single fields shows too; no room for a while, and the answer and its buttons are there again", async () => {
    const c = mount({ onSubmit: vi.fn<Submit>().mockResolvedValueOnce({ status: "failed", message: "No.", fields: { email: "This domain is blocked." } }).mockResolvedValueOnce(partial) }).fix();
    c.submit();
    await settle();
    expect(footer(c).textContent).toContain("This domain is blocked.");
    c.submit();
    await settle();
    c.handle.update({ size: "compact" });
    expect(c.el.querySelector("button")).toBeNull();
    expect(c.handle.screen()).toMatchObject({ phase: "partial", text: expect.stringMatching(/ needs a computer: /) });
    c.handle.update({ size: "full" });
    expect(c.el.textContent).toContain("22 of 24 done");
    await press(c, "Leave them out");
    expect(c.q("h2").textContent).toBe("22 of 24 done");
  });
});

describe("TableCanvas: what the agent is told, and the maximums", () => {
  it("how many rows are ready, what the user sees, selected and changed; never a sensitive cell", async () => {
    const d = data();
    Object.assign(d.columns[2]!, { sensitive: true });
    const c = mount({ data: undefined, defaultData: d });
    const start = c.handle.screen();
    expect(start.text).toBe('The user is checking "Review imported contacts": 24 contacts, 15 ready, 9 to fix, 0 excluded.');
    expect(start.shown).toMatchObject({ filter: "all", toFix: ["c1", "c2", "c3", "c5", "c6", "c7", "c9", "c13", "c18"] });
    expect(start.edited).toBeUndefined();
    c.edit("c5", 1, "Julien Roche");
    c.edit("c9", 3, "+1 415 555 0101");
    click(c.row("c4").querySelector("input")!);
    c.filter(1);
    const now = c.handle.screen();
    expect(now.text).toBe('The user is checking "Review imported contacts": 24 contacts, 17 ready, 7 to fix, 0 excluded. They changed 2 cells. They selected 1 row.');
    expect(now.edited).toEqual({ "c5.name": { from: "", to: "Julien Roche" } });
    expect(now.selected).toEqual(["c4"]);
    expect(now.shown).toMatchObject({ filter: "fix" });
    expect(JSON.stringify(now)).not.toContain("415");
    const done = mount({ data: { ...data(), submitted: { count: 20, at: "2026-01-01T00:00:00Z" } } });
    expect(done.handle.screen()).toEqual({ component: "TableCanvas", phase: "done", text: 'The user sent 20 contacts of "Review imported contacts".' });
    expect(mount({}, TableCanvas.Card).handle.screen().text).toBe('The card of "Review imported contacts" shows 24 contacts, 15 ready, 9 to fix, 0 excluded.');
  });

  it("past 12 columns it says how many more aren't shown; rows have no limit", async () => {
    const onSubmit = vi.fn();
    const big: TableCanvasData = { title: "T", columns: Array.from({ length: 14 }, (_, i) => ({ id: `k${i}`, label: `K${i}` })), rows: Array.from({ length: 212 }, (_, i) => ({ id: `r${i}`, k0: "x" })) };
    const c = mount({ data: undefined, defaultData: big, onSubmit });
    expect(c.q(".aui-more__rest").textContent).toBe("2 more columns aren't shown.");
    c.submit();
    await settle();
    expect(onSubmit.mock.calls[0]![0].rows).toHaveLength(212);
  });
});

describe("TableCanvas: any number of rows, 50 on a page", () => {
  const many = (n = 5000, more: Record<number, Record<string, string>> = {}): TableCanvasData => ({
    title: "Invoices", noun: ["invoice", "invoices"],
    columns: [{ id: "name", label: "Name", required: true }, { id: "amount", label: "Amount", type: "number" }],
    rows: Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Invoice ${i + 1}`, amount: String((i * 7919) % n), ...more[i + 1] })),
  });
  const big = (props: Partial<TableCanvasProps> = {}, d = many()) => mount({ data: undefined, defaultData: d, ...props });
  const range = (c: ReturnType<typeof mount>) => c.q(".aui-pager__range").textContent;
  const turn = (c: ReturnType<typeof mount>, to: "next" | "prev") => click(c.q(`[data-fs-control$="page-${to}"]`));

  it("5,000 rows: all are held and sent, 50 are drawn, and nothing says rows were left out", async () => {
    const onSubmit = vi.fn();
    const c = big({ onSubmit });
    expect(c.ids().length).toBe(50);
    expect(range(c)).toBe("1–50 of 5,000");
    expect(c.q(".aui-more__rest")).toBeNull();
    expect(c.q("table").getAttribute("aria-rowcount")).toBe("5001");
    expect(c.all(".aui-table-canvas__filterCount")[0]!.textContent).toBe("5,000");
    c.submit();
    await settle();
    expect(onSubmit.mock.calls[0]![0].rows).toHaveLength(5000);
    expect(onSubmit.mock.calls[0]![0].rows[4999]).toEqual({ id: "r5000", name: "Invoice 5000", amount: String((4999 * 7919) % 5000) });
  });

  it("the first column gets wider with the row numbers: 92 px up to 999, and 7 px more for each character after that", () => {
    const first = (n: number) => { const c = big({}, many(n)); return [c.q("col").getAttribute("width"), c.q("table").getAttribute("data-wide")]; };
    expect(first(999)).toEqual(["92", null]);
    expect(first(5000)).toEqual(["106", "2"]); // "5,000"
    expect(first(12000)).toEqual(["113", "3"]); // "12,000"
  });

  it("up to 50 rows there is no pager", () => {
    expect(big({}, many(50)).q(".aui-pager")).toBeNull();
    expect(big({}, many(51)).q(".aui-pager")).not.toBeNull();
  });

  it("the next page shows rows 51 to 100 with their own numbers, and the last page what is left", () => {
    const c = big({}, many(120));
    turn(c, "next");
    expect(range(c)).toBe("51–100 of 120");
    expect([c.ids()[0], c.ids()[49], c.ids().length]).toEqual(["r51", "r100", 50]);
    expect(c.row("r51").querySelector(".aui-table-canvas__num")!.textContent).toBe("51");
    expect(c.row("r51").getAttribute("aria-rowindex")).toBe("52");
    expect(c.at()).toBe("r51:1");
    turn(c, "next");
    expect([range(c), c.ids().length]).toEqual(["101–120 of 120", 20]);
    turn(c, "prev");
    expect(range(c)).toBe("51–100 of 120");
  });

  it("the arrow keys go on to the next page and back, with the focus on the cell", () => {
    const c = big({}, many(120));
    click(c.cell("r50", 1));
    c.key("ArrowDown");
    expect([c.at(), range(c), c.active()]).toEqual(["r51:1", "51–100 of 120", c.cell("r51", 1)]);
    c.key("ArrowUp");
    expect([c.at(), range(c), c.active()]).toEqual(["r50:1", "1–50 of 120", c.cell("r50", 1)]);
    c.key("End", { ctrlKey: true });
    expect([c.at(), range(c)]).toEqual(["r120:1", "101–120 of 120"]);
  });

  it("an edit on a later page is kept, handed over and sent", async () => {
    const onSubmit = vi.fn();
    const c = big({ onSubmit }, many(120));
    turn(c, "next");
    c.edit("r60", 1, "Changed");
    turn(c, "prev");
    await vi.advanceTimersByTimeAsync(600);
    expect(c.changes[0]!.data.rows[59]!.name).toBe("Changed");
    c.submit();
    await settle();
    expect(onSubmit.mock.calls[0]![0].rows[59].name).toBe("Changed");
  });

  it("the filter and the counts cover every page: a wrong row far down shows under Needs a fix", () => {
    const c = big({}, many(5000, { 4321: { name: "" }, 77: { amount: "lots" } }));
    expect(c.all(".aui-table-canvas__filterCount")[1]!.textContent).toBe("2");
    c.filter(1);
    expect(c.ids()).toEqual(["r77", "r4321"]);
    expect(c.q(".aui-pager")).toBeNull();
    expect(c.row("r4321").querySelector(".aui-table-canvas__num")!.textContent).toBe("4,321");
  });

  it("Submit with a wrong row on another page shows that row", () => {
    const onSubmit = vi.fn();
    const c = big({ onSubmit }, many(5000, { 4321: { name: "" } }));
    c.submit();
    expect(onSubmit).not.toHaveBeenCalled();
    expect([c.ids(), c.at()]).toEqual([["r4321"], "r4321:1"]);
  });

  it("the order covers every row, and starts at the first page", () => {
    const c = big({}, many(120));
    turn(c, "next");
    click(c.all(".aui-table-canvas__sort")[1]);
    expect(range(c)).toBe("1–50 of 120");
    const amounts = c.ids().map((id) => Number(c.value(id!, 2)));
    expect(amounts).toEqual([...amounts].sort((a, b) => a - b));
    expect(amounts[0]).toBe(Math.min(...many(120).rows.map((r) => Number(r.amount))));
  });

  it("Select all takes the rows of every page, and Exclude leaves them all out", () => {
    const c = big({}, many(120));
    click(c.q('[data-fs-control$="select-all"]'));
    expect(c.q(".aui-table-canvas__selection strong").textContent).toBe("120 selected");
    click(c.q(".aui-table-canvas__exclude"));
    expect(c.q(".aui-table-canvas__submit").hasAttribute("disabled")).toBe(true);
  });

  it("the agent changed a cell on another page: Review goes to it", () => {
    const c = big({ data: many(120), defaultData: undefined });
    c.agent({ r99: { name: "Fixed by the agent" } });
    expect(c.all(".aui-table-canvas__filterCount")[2]!.textContent).toBe("1");
    click(c.q(".aui-table-canvas__review"));
    expect([c.at(), range(c), c.value("r99", 1)]).toEqual(["r99:1", "51–100 of 120", "Fixed by the agent"]);
  });

  it("rows removed by the app: a page that is gone gives way to the last one", () => {
    const c = big({ data: many(120), defaultData: undefined });
    turn(c, "next");
    turn(c, "next");
    c.agent({}, { rows: many(60).rows });
    expect([range(c), c.ids().length]).toEqual(["51–60 of 60", 10]);
  });

  it("the agent is told the rows on the page, not all 5,000", () => {
    const c = big();
    const shown = c.handle.screen().shown as { rows: string[]; page: number; pages: number };
    expect([shown.rows.length, shown.page, shown.pages]).toEqual([50, 1, 100]);
    expect(c.handle.screen().text).toContain("5000 invoices");
  });
});

describe("TableCanvas: search", () => {
  const many = (n = 5000, more: Record<number, Record<string, string>> = {}): TableCanvasData => ({
    title: "Invoices", noun: ["invoice", "invoices"], columns: [{ id: "name", label: "Name", required: true }, { id: "city", label: "City" }],
    rows: Array.from({ length: n }, (_, i) => ({ id: `r${i + 1}`, name: `Invoice ${i + 1}`, city: i % 100 === 41 ? "Haifa" : "Oslo", ...more[i + 1] })),
  });
  const big = (d = many(), props: Partial<TableCanvasProps> = {}) => mount({ data: d, ...props });
  const box = (c: ReturnType<typeof mount>) => c.q<HTMLInputElement>(".aui-table-canvas__search input");
  const find = (c: ReturnType<typeof mount>, words: string) => { box(c).focus(); box(c).value = words; box(c).dispatchEvent(new Event("input", { bubbles: true })); };
  const range = (c: ReturnType<typeof mount>) => c.q(".aui-pager__range")?.textContent;
  const turn = (c: ReturnType<typeof mount>) => click(c.q('[data-fs-control$="page-next"]'));

  it("any column, in any case; each row keeps its number, and the pages are of what was found", () => {
    const c = big(many(12000));
    expect(box(c).getAttribute("aria-label")).toBe("Search 12,000 invoices");
    turn(c);
    find(c, " HAIFA ");
    expect([c.q(".aui-table-canvas__found").textContent, range(c)]).toEqual(["120 of 12,000", "1–50 of 120"]);
    expect(c.ids().slice(0, 2)).toEqual(["r42", "r142"]);
    expect(c.row("r142").querySelector(".aui-table-canvas__num")!.textContent).toBe("142");
    turn(c);
    expect([range(c), c.ids()[0]]).toEqual(["51–100 of 120", "r5042"]);
    find(c, "zzz");
    expect([c.q(".aui-table-canvas__none").textContent, c.ids().length, c.handle.screen().shown]).toEqual(["No invoices match “zzz”", 0, expect.objectContaining({ found: 0 })]);
  });

  it("works with the filter: the wrong rows that have the text", () => {
    const c = big(many(300, { 42: { name: "" }, 50: { name: "" } }));
    c.filter(1);
    find(c, "haifa");
    expect(c.ids()).toEqual(["r42"]);
  });

  it("a cell edited in a search stays in sight until the search changes", async () => {
    const c = big(many(300));
    find(c, "haifa");
    c.edit("r142", 2, "Bergen");
    expect([c.ids(), c.value("r142", 2)]).toEqual([["r42", "r142", "r242"], "Bergen"]);
    await vi.advanceTimersByTimeAsync(600);
    expect([c.ids().length, c.changes[0]!.data.rows[141]!.city]).toEqual([3, "Bergen"]);
    find(c, "haif");
    expect(c.ids()).toEqual(["r42", "r242"]);
  });

  it("the agent's edits on rows it hides count; Review brings every row back and goes to the cell", () => {
    const c = big(many(300));
    find(c, "haifa");
    c.agent({ r7: { name: "" }, r9: { city: "Rome" } });
    expect(c.all(".aui-table-canvas__filterCount").map((x) => x.textContent)).toEqual(["300", "1", "2"]);
    expect(c.ids()).toEqual(["r42", "r142", "r242"]);
    click(c.q(".aui-table-canvas__review"));
    expect([box(c).value, c.at(), range(c)]).toEqual(["", "r7:1", "1–50 of 300"]);
  });

  it("emptied, the page with the user's row shows: the row they went to, or the one before the search", () => {
    const c = big(many(300));
    turn(c);
    click(c.cell("r60", 2));
    find(c, "haifa");
    expect(range(c)).toBeUndefined();
    find(c, "");
    expect([range(c), c.at()]).toEqual(["51–100 of 300", "r60:2"]);
    find(c, "haifa");
    click(c.cell("r242", 2));
    find(c, "");
    expect([range(c), c.at()]).toEqual(["201–250 of 300", "r242:2"]);
  });

  it("Submit with a wrong row it hides shows that row", () => {
    const c = big(many(300, { 7: { name: "" } }));
    find(c, "haifa");
    c.submit();
    expect([c.ids(), c.at(), box(c).value]).toEqual([["r7"], "r7:1", ""]);
  });
});

describe("TableCanvas: undo and redo", () => {
  const undo = (c: ReturnType<typeof mount>) => c.q<HTMLButtonElement>(".aui-table-canvas__undo"), redo = (c: ReturnType<typeof mount>) => c.q<HTMLButtonElement>(".aui-table-canvas__redo");
  const z = { ctrlKey: true };

  it("Ctrl+Z takes back the last cells one by one, Ctrl+Shift+Z and Ctrl+Y bring them back; the focus is on the cell, which is read out", () => {
    const c = mount();
    expect([undo(c).disabled, redo(c).disabled, undo(c).getAttribute("aria-label"), redo(c).getAttribute("aria-label")]).toEqual([true, true, "Undo", "Redo"]);
    c.edit("c1", 1, "First");
    c.edit("c2", 1, "Second");
    const was = data().rows.map((r) => r.name);
    expect(c.key("z", z)).toBe(false);
    expect([c.value("c2", 1), c.at(), c.active() === c.cell("c2", 1), c.live()]).toEqual([was[1], "c2:1", true, "Undone: Name, row 2"]);
    c.key("z", { metaKey: true });
    expect([c.value("c1", 1), c.at(), undo(c).disabled]).toEqual([was[0], "c1:1", true]);
    c.key("Z", { ctrlKey: true, shiftKey: true });
    expect([c.value("c1", 1), c.live()]).toEqual(["First", "Redone: Name, row 1"]);
    c.key("y", z);
    expect([c.value("c2", 1), redo(c).disabled]).toEqual(["Second", true]);
  });

  it("the buttons do the same, an emptied cell too; a new edit forgets what was undone; the app is told", async () => {
    const c = mount(), was = c.value("c1", 1);
    click(c.cell("c1", 1));
    c.key("Delete");
    click(undo(c));
    expect([c.value("c1", 1), c.active() === c.cell("c1", 1), redo(c).disabled]).toEqual([was, true, false]);
    c.edit("c2", 1, "New");
    expect(redo(c).disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(600);
    click(undo(c));
    await vi.advanceTimersByTimeAsync(600);
    expect(c.changes.map((x) => x.data.rows[1]!.name)).toEqual(["New", data().rows[1]!.name]);
  });

  it("turns to the cell's page, and shows every row when the search or the filter hides it", () => {
    const rows = Array.from({ length: 120 }, (_, i) => ({ id: `r${i + 1}`, name: `N${i + 1}` }));
    const c = mount({ defaultData: { title: "T", columns: [{ id: "name", label: "Name" }], rows } });
    c.edit("r3", 1, "x");
    click(c.q('[data-fs-control$="page-next"]'));
    click(undo(c));
    expect([c.q(".aui-pager__range").textContent, c.at(), c.value("r3", 1)]).toEqual(["1–50 of 120", "r3:1", "N3"]);
    const box = c.q<HTMLInputElement>(".aui-table-canvas__search input");
    box.value = "N99";
    box.dispatchEvent(new Event("input", { bubbles: true }));
    click(redo(c));
    expect([box.value, c.at(), c.value("r3", 1)]).toEqual(["", "r3:1", "x"]);
  });

  it("Revert can be undone: the agent's value and its mark are back; so is the mark under an edit of the user", () => {
    const c = mount({ data: data() });
    c.agent({ c3: { country: "United Kingdom" } });
    click(c.cell("c3", 4));
    click(c.q(".aui-table-canvas__revert"));
    expect(c.value("c3", 4)).toBe("UK");
    c.key("z", z);
    expect([c.value("c3", 4), c.cell("c3", 4).hasAttribute("data-agent"), c.cell("c3", 4).title]).toEqual(["United Kingdom", true, "Edited by the agent. Was: UK"]);
    c.key("y", z);
    expect([c.value("c3", 4), c.cell("c3", 4).hasAttribute("data-agent")]).toEqual(["UK", false]);
  });

  it("never takes back what the agent wrote: a cell it changed since, or a row it removed, is left out", async () => {
    const c = mount({ controlled: true });
    c.edit("c1", 1, "Mine");
    c.edit("c2", 1, "Mine too");
    c.edit("c4", 1, "Gone");
    await vi.advanceTimersByTimeAsync(600);
    const now = c.handle.props.data!;
    c.agent({ c2: { name: "Agent" } }, { rows: now.rows.filter((r) => r.id !== "c4") });
    click(undo(c));
    expect([c.value("c1", 1), c.value("c2", 1), undo(c).disabled]).toEqual([data().rows[0]!.name, "Agent", true]);
  });

  it("in an open cell and in the search the browser's own undo works", () => {
    const c = mount();
    c.edit("c1", 1, "First");
    click(c.cell("c2", 1));
    c.key("Enter");
    expect(c.key("z", z)).toBe(true);
    c.key("Escape");
    c.q(".aui-table-canvas__search input").focus();
    expect(c.key("z", z)).toBe(true);
    expect(c.value("c1", 1)).toBe("First");
  });
});

describe("TableCanvas.Card beside an open table", () => {
  const small = (props: object = {}) => {
    const el = document.body.appendChild(document.createElement("div")), onOpen = vi.fn(), heard = vi.fn();
    el.addEventListener("aui-open", heard);
    const handle = TableCanvas.Card.mount(el, { data: data(), onOpen, locale: "en-US", theme: { motion: "none" }, ...props });
    return { el, handle, onOpen, heard, line: () => el.querySelector(".aui-canvas-card__line")!.textContent, button: () => el.querySelector<HTMLButtonElement>(".aui-canvas-card button")! };
  };

  it("with onOpen it is one small card: the title, how far it is, and Open, which asks the app", () => {
    const { el, onOpen, heard, line, button } = small();
    expect([el.querySelector("h3")!.textContent, line(), button().textContent]).toEqual(["Review imported contacts", "9 contacts need a fix", "Open"]);
    expect(el.querySelector("ul")).toBeNull();
    click(button());
    expect([onOpen.mock.calls.length, heard.mock.calls.length]).toEqual([1, 1]);
  });

  it("open, closed again and done: the same button, the line says where it is", () => {
    const { handle, onOpen, line, button } = small({ open: true });
    const before = button();
    expect([line(), before.textContent]).toEqual(["Open beside the chat", "Opened"]);
    click(before);
    expect(onOpen).not.toHaveBeenCalled();
    expect(handle.screen()).toMatchObject({ shown: { open: true }, text: 'The table "Review imported contacts" is open beside the chat.' });
    handle.update({ open: false });
    expect([button() === before, line()]).toEqual([true, "9 contacts need a fix"]);
    expect(handle.screen().text).toContain("The user hasn't opened the table.");
    handle.update({ data: { ...data(), submitted: { count: 20, at: "2026-01-05T10:00:00Z" } } });
    expect(line()).toBe("20 contacts done");
  });

  it("loading has bones; one that failed says so; its words are labels", () => {
    expect(small({ state: "loading" }).el.querySelector(".aui-canvas-card .aui-bone")).not.toBeNull();
    expect(small({ state: { kind: "error", text: "No answer" } }).el.querySelector(".aui-error")).not.toBeNull();
    expect(small({ labels: { open: "Öffnen" } }).button().textContent).toBe("Öffnen");
  });
});
