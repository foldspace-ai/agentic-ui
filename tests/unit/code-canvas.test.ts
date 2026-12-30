// CodeCanvas and CodeCanvas.Card: the colors and the check, what the user writes and when it is shared, the agent's edits
// (marks, changes, undo), runs and saves through the app, labels, states, bad data and flow events.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CodeCanvas, validate, type CodeCanvasData, type CodeCanvasProps, type CodeCanvasResult, type TrackDetail } from "../../src/index.ts";
import { check, diffLines, tokenize, type Problem } from "../../src/components/code-canvas/code.ts";
import { fixtures } from "../../src/components/code-canvas/fixtures.ts";
import { captureWarnings, click } from "./helpers.ts";

const data = (more: Partial<CodeCanvasData> = {}): CodeCanvasData => ({ ...structuredClone(fixtures.default), ...more });
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const text = (el: Element, sel: string) => q(el, sel)?.textContent ?? null;
const field = (el: Element) => q<HTMLTextAreaElement>(el, ".aui-code__field");
const type = (el: Element, value: string, caret = value.length) => {
  const f = field(el);
  f.value = value;
  f.setSelectionRange(caret, caret);
  f.dispatchEvent(new Event("input", { bubbles: true }));
};
const press = (el: Element, key: string, more: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...more });
  field(el).dispatchEvent(e);
  return e;
};
/** What the colored layer says, line by line: it must always be the code. */
const drawn = (el: Element) => [...el.querySelectorAll(".aui-code__colors > div")].map((l) => l.textContent).join("\n");
const marked = (el: Element, mark: "agent" | "bad") => [...el.querySelectorAll(".aui-code__gutter > div")].flatMap((l, i) => (l.hasAttribute(`data-${mark}`) ? [i + 1] : []));
const problem = (el: Element) => text(el, ".aui-code__problem");
const spoken = (el: Element) => text(el, ".aui-code__live");
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const button = (el: Element, name: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => (b.getAttribute("aria-label") ?? b.textContent)!.includes(name))!;

function mount(props: Partial<CodeCanvasProps> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const onDataChange = vi.fn<NonNullable<CodeCanvasProps["onDataChange"]>>();
  const handle = CodeCanvas.mount(el, { size: "full", locale: "en-US", theme: { motion: "none" }, onDataChange, ...(props.defaultData ? {} : { data: data() }), ...props });
  return { el, handle, onDataChange };
}
/** The code the agent sends: one line changed, one added. */
const agentCode = (code = fixtures.default.code) => code.replace("ORDER BY churned_on DESC", "ORDER BY mrr DESC").replace("WHERE s.status = 'canceled'\n", "WHERE s.status = 'canceled'\n  AND a.plan <> 'free'\n");

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); document.body.replaceChildren(); });

describe("the colors", () => {
  const kinds = (src: string, lang: CodeCanvasData["language"]) => tokenize(src, lang).filter(([k]) => k !== "plain").map(([k, t]) => `${k}:${t}`);
  it("SQL: keywords, functions, strings, numbers, comments, quoted names", () => {
    expect(kinds("SELECT round(a.b, 2) FROM \"t\" WHERE x = 'it''s' -- end", "sql")).toEqual([
      "kw:SELECT", "fn:round", "punc:(", "id:a", "punc:.", "id:b", "punc:,", "num:2", "punc:)", "kw:FROM", "key:\"t\"", "kw:WHERE", "id:x", "op:=", "str:'it''s'", "com:-- end",
    ]);
  });
  it("JSON keys, values and literals; formula fields and words", () => {
    expect(kinds('{"a": "b", "c": -1.5e3, "d": null}', "json")).toEqual(['punc:{', 'key:"a"', "punc::", 'str:"b"', "punc:,", 'key:"c"', "punc::", "num:-1.5e3", "punc:,", 'key:"d"', "punc::", "lit:null", "punc:}"]);
    expect(kinds('IF({Plan} = "pro", 1, blank)', "formula")).toEqual(["fn:IF", "punc:(", "key:{Plan}", "op:=", 'str:"pro"', "punc:,", "num:1", "punc:,", "kw:blank", "punc:)"]);
    expect(tokenize("SELECT 1", "text")).toEqual([["plain", "SELECT 1"]]);
  });
  it("every character is drawn once, whatever the text", () => {
    for (const src of ["", "\n\n", "a\tb  \n c", "'open\nquote", "/* open", "{\"a\": \u{1F600}}", "select x"]) {
      for (const lang of ["sql", "json", "formula", "text"] as const) expect(tokenize(src, lang).map(([, t]) => t).join("")).toBe(src);
    }
  });
});

describe("the built-in check", () => {
  const on = (code: string, lang: CodeCanvasData["language"]) => { const p = check(code, lang) as Extract<Problem, { key: string }> | null; return p && [p.key, p.line, ...(p.args ?? [])]; };
  it("SQL: one read-only query, its quotes, brackets and commas", () => {
    expect(on(fixtures.default.code, "sql")).toBeNull();
    expect(on("  ", "sql")).toEqual(["needQuery", 1]);
    expect(on("-- hi\nDELETE FROM a", "sql")).toEqual(["readOnly", 2]);
    expect(on("SELECT 'a", "sql")).toEqual(["openQuote", 1]);
    expect(on("SELECT 1 /* x", "sql")).toEqual(["openComment", 1]);
    expect(on("SELECT\n round(1", "sql")).toEqual(["openParenthesis", 2]);
    expect(on("SELECT 1)", "sql")).toEqual(["extraClose", 1, ")"]);
    expect(on("SELECT (\n1]", "sql")).toEqual(["wrongClose", 2, ")", 1, "]"]);
    expect(on("SELECT a,\nFROM b", "sql")).toEqual(["extraComma", 1, "FROM"]);
    expect(on("SELECT 1;\nSELECT 2", "sql")).toEqual(["oneStatement", 2]);
    expect(on("SELECT 1;", "sql")).toBeNull();
    expect(on("SELECT a FROM FROM b", "sql")).toEqual(["twice", 1, "FROM"]);
  });
  it("JSON: what the parser says, on its line; a formula: quotes and brackets; text: nothing", () => {
    expect(on(fixtures.json.code, "json")).toBeNull();
    expect(on("", "json")).toEqual(["needJson", 1]);
    expect(on("{\n \"a\": 1\n \"b\": 2\n}", "json")).toEqual(["jsonError", 3, "Expected ',' or '}' after property value"]);
    expect(on("{\n \"a\":", "json")).toEqual(["jsonEnds", 2]);
    expect(on("SUM({a}, 2", "formula")).toEqual(["openParenthesis", 1]);
    expect(on(" ", "formula")).toEqual(["needFormula", 1]);
    expect(on("((", "text")).toBeNull();
  });
});

describe("the line diff", () => {
  const ops = (a: string, b: string) => diffLines(a.split("\n"), b.split("\n")).map((d) => `${d.op}${d.text}`);
  it("keeps what is the same, in place", () => {
    expect(ops("a\nb\nc", "a\nx\nc")).toEqual([" a", "+x", "-b", " c"]);
    expect(ops("a\nb", "a\nb")).toEqual([" a", " b"]);
    expect(ops("a\nb\nc\nd", "b\nc\nx\nd")).toEqual(["-a", " b", " c", "+x", " d"]);
  });
  it("two long texts with nothing in common don't hang the page", () => {
    const lines = (p: string) => Array.from({ length: 6000 }, (_, i) => `${p}${i}`);
    const d = diffLines(lines("a"), lines("b"));
    expect(d).toHaveLength(12000);
  });
});

describe("CodeCanvas draws the code", () => {
  it("the badge, the language, title and intro; the code in the field, in colors and in line numbers; the check; no result yet", () => {
    const { el } = mount({ onRun: () => {} });
    expect(text(el, ".aui-code__eyebrow")).toBe("Code");
    expect(text(el, ".aui-code__language")).toBe("SQL");
    expect(text(el, "h2.aui-code__title")).toBe("Churned accounts last quarter");
    expect(text(el, ".aui-code__intro")).toContain("Read-only SQL");
    expect(field(el).value).toBe(fixtures.default.code);
    expect(drawn(el)).toBe(fixtures.default.code);
    expect(q(el, ".aui-code__colors .aui-code__kw").textContent).toBe("SELECT");
    expect([...el.querySelectorAll(".aui-code__gutter > div")].map((x) => x.textContent)).toEqual(Array.from({ length: 13 }, (_, i) => String(i + 1)));
    expect(q(el, ".aui-code__colors").getAttribute("aria-hidden")).toBe("true");
    expect(field(el).getAttribute("aria-label")).toBe("SQL code");
    expect(field(el).getAttribute("aria-describedby")!.split(" ").map((id) => el.querySelector(`#${id}`)?.textContent)).toEqual(["Valid", "Tab indents. Esc, then Tab, leaves the editor."]);
    expect(field(el).getAttribute("aria-invalid")).toBe("false");
    expect(problem(el)).toBe("Valid");
    expect(text(el, ".aui-code__position")).toBe("Ln 1, Col 1");
    expect(text(el, ".aui-code__run")).toContain("Run query");
    expect(text(el, ".aui-code__results")).toContain("The result shows here when you run it:");
    expect(text(el, ".aui-code__share")).toBe("The agent sees this");
    expect(el.querySelector(".aui-code__note, .aui-code__save")).toBeNull();
    expect(q(el, ".aui-code__editor").querySelector('[dir="ltr"]')).not.toBeNull();
  });

  it("code is text, never HTML, and never runs", () => {
    const code = "<img src=x onerror=\"window.hacked=1\">\n<script>window.hacked=1</script>";
    const { el } = mount({ data: data({ language: "text", code }) });
    expect(drawn(el)).toBe(code);
    expect(el.querySelector("img, script")).toBeNull();
    expect((window as unknown as { hacked?: number }).hacked).toBeUndefined();
  });

  it("without onRun the Run button is off and the panel says why; without onSave there is no Save", () => {
    const { el } = mount();
    expect(q<HTMLButtonElement>(el, ".aui-code__run").disabled).toBe(true);
    expect(text(el, ".aui-code__results")).toContain("Your app shows a preview here once it can run the code.");
    expect(el.querySelector(".aui-code__save")).toBeNull();
  });

  it("a problem is on its line, in the status bar and on the field; pressing it selects the line", () => {
    const { el } = mount({ data: data({ code: "SELECT a,\nFROM b" }) });
    expect(problem(el)).toBe("Line 1: Remove the comma before FROM");
    expect(marked(el, "bad")).toEqual([1]);
    expect(field(el).getAttribute("aria-invalid")).toBe("true");
    click(q(el, "button.aui-code__problem"));
    expect(document.activeElement).toBe(field(el));
    expect([field(el).selectionStart, field(el).selectionEnd]).toEqual([0, 9]);
  });
});

describe("the user writes", () => {
  it("the colors, the numbers and the position follow at once; the check after a moment; the app 600 ms after the last key", () => {
    const { el, onDataChange } = mount({ defaultData: data() });
    type(el, "SELECT a");
    type(el, "SELECT a,\nFROM b");
    expect(drawn(el)).toBe("SELECT a,\nFROM b");
    expect(text(el, ".aui-code__position")).toBe("Ln 2, Col 7");
    expect(text(el, ".aui-code__share")).toBe("Sharing…");
    expect(problem(el)).toBe("Valid");
    vi.advanceTimersByTime(250);
    expect(problem(el)).toBe("Line 1: Remove the comma before FROM");
    expect(onDataChange).not.toHaveBeenCalled();
    vi.advanceTimersByTime(350);
    expect(onDataChange.mock.calls).toEqual([[{ data: { ...data(), code: "SELECT a,\nFROM b" }, reason: "edit" }]]);
    expect(text(el, ".aui-code__share")).toBe("The agent sees this");
    vi.advanceTimersByTime(5000);
    expect(onDataChange).toHaveBeenCalledOnce();
  });

  it("leaving the field shares at once; removing the canvas shares what is left, once; no timer stays", () => {
    const a = mount({ defaultData: data() });
    field(a.el).focus();
    type(a.el, "SELECT 1");
    field(a.el).blur();
    expect(a.onDataChange).toHaveBeenCalledOnce();
    const b = mount({ defaultData: data() });
    type(b.el, "SELECT 2");
    b.handle.destroy();
    expect(b.onDataChange.mock.calls.map(([d]) => [d.data.code, d.reason])).toEqual([["SELECT 2", "edit"]]);
    a.handle.destroy();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("the app's data goes back as it came, but for the code", () => {
    const raw = { ...data(), extra: { kept: true } } as CodeCanvasData;
    const { el, onDataChange } = mount({ data: raw });
    type(el, "SELECT 1");
    vi.advanceTimersByTime(600);
    expect(onDataChange.mock.calls[0]![0].data).toEqual({ ...raw, code: "SELECT 1" });
    expect(raw.code).toBe(fixtures.default.code);
  });

  it("an echo of the user's own change is no agent's edit, also a late one", () => {
    const { el, handle } = mount();
    type(el, "SELECT 1");
    vi.advanceTimersByTime(600);
    type(el, "SELECT 12");
    handle.update({ data: data({ code: "SELECT 1" }) });
    expect(field(el).value).toBe("SELECT 12");
    expect(el.querySelector(".aui-code__note")).toBeNull();
  });
});

describe("the keys in the editor", () => {
  it("Tab moves on until the user writes; then it indents, and Esc gives it back", () => {
    const { el } = mount({ defaultData: data({ code: "SELECT a" }) });
    field(el).focus();
    expect(press(el, "Tab").defaultPrevented).toBe(false);
    expect(press(el, "Tab", { shiftKey: true }).defaultPrevented).toBe(false);
    type(el, "SELECT ab");
    expect(press(el, "Tab").defaultPrevented).toBe(true);
    expect(field(el).value).toBe("SELECT ab  ");
    press(el, "Escape");
    expect(press(el, "Tab").defaultPrevented).toBe(false);
  });

  it("Tab and Shift+Tab move every selected line; Enter keeps the indent, and adds one after an open bracket", () => {
    const { el } = mount({ defaultData: data({ code: "SELECT\na,\nb" }) });
    field(el).focus();
    type(el, "SELECT\na,\nb");
    field(el).setSelectionRange(7, 11);
    press(el, "Tab");
    expect(field(el).value).toBe("SELECT\n  a,\n  b");
    press(el, "Tab", { shiftKey: true });
    expect(field(el).value).toBe("SELECT\na,\nb");
    type(el, "  round(");
    press(el, "Enter");
    expect(field(el).value).toBe("  round(\n    ");
    expect(drawn(el)).toBe("  round(\n    ");
  });

  it("Ctrl or ⌘ with Enter runs; a key while a word is being composed does nothing", () => {
    const onRun = vi.fn();
    const { el } = mount({ onRun });
    expect(press(el, "Enter", { metaKey: true, isComposing: true }).defaultPrevented).toBe(false);
    expect(press(el, "Enter", { ctrlKey: true }).defaultPrevented).toBe(true);
    expect(onRun).toHaveBeenCalledWith({ code: fixtures.default.code, language: "sql" });
  });
});

describe("the agent edits the code", () => {
  it("its lines are marked, the note says which, it is read out; nothing is shared back", () => {
    const { el, handle, onDataChange } = mount();
    handle.update({ data: data({ code: agentCode() }) });
    expect(field(el).value).toBe(agentCode());
    expect(drawn(el)).toBe(agentCode());
    expect(marked(el, "agent")).toEqual([10, 13]);
    expect(text(el, ".aui-code__note > span")).toBe("The agent changed lines 10 and 13.");
    expect(text(el, ".aui-code__note b")).toBe("The agent");
    expect(spoken(el)).toBe("The agent changed lines 10 and 13.");
    vi.advanceTimersByTime(2000);
    expect(onDataChange).not.toHaveBeenCalled();
  });

  it("the caret stays at its words", () => {
    const { el, handle } = mount();
    const f = field(el), at = f.value.indexOf("LIMIT") + 2;
    f.focus();
    f.setSelectionRange(at, at);
    handle.update({ data: data({ code: agentCode() }) });
    expect(document.activeElement).toBe(field(el));
    expect(field(el).selectionStart).toBe(agentCode().indexOf("LIMIT") + 2);
    expect(text(el, ".aui-code__position")).toBe("Ln 14, Col 3");
  });

  it("one line, a run of lines, lines that are gone", () => {
    const said = (code: string) => { const { el, handle } = mount({ data: data({ language: "text", code: "a\nb\nc\nd" }) }); handle.update({ data: data({ language: "text", code }) }); return text(el, ".aui-code__note > span"); };
    expect(said("a\nx\nc\nd")).toBe("The agent changed line 2.");
    expect(said("a\nx\ny\nz\nd")).toBe("The agent changed lines 2–4.");
    expect(said("a\nd")).toBe("The agent removed 2 lines.");
    expect(said("a\nc\nd")).toBe("The agent removed a line.");
  });

  it("the user's typing that wasn't shared is replaced, and Undo brings it back, as theirs", () => {
    const { el, handle, onDataChange } = mount({ defaultData: data() });
    const mine = `${fixtures.default.code} -- mine`;
    field(el).focus();
    type(el, mine);
    handle.update({ defaultData: undefined, data: data({ code: agentCode() }) });
    expect(field(el).value).toBe(agentCode());
    expect(text(el, ".aui-code__note > span")).toContain("Your unsent edit was replaced; Undo brings it back.");
    click(button(el, "Undo"));
    expect(field(el).value).toBe(mine);
    expect(el.querySelector(".aui-code__note")).toBeNull();
    expect(spoken(el)).toBe("Undid the agent's edit.");
    expect(document.activeElement).toBe(field(el));
    vi.advanceTimersByTime(600);
    expect(onDataChange.mock.lastCall![0]).toMatchObject({ reason: "edit", data: { code: mine } });
  });

  it("Show changes lists what was added and removed; the field comes back with Back to editing", () => {
    const { el, handle } = mount();
    handle.update({ data: data({ code: agentCode() }) });
    click(button(el, "Show changes"));
    const rows = [...el.querySelectorAll<HTMLElement>(".aui-code__diff > div")];
    expect(rows.filter((r) => r.dataset.op === "+").map((r) => r.textContent)).toEqual([expect.stringContaining("AND a.plan <> 'free'"), expect.stringContaining("ORDER BY mrr DESC")]);
    expect(rows.filter((r) => r.dataset.op === "-").map((r) => r.textContent)).toEqual([expect.stringContaining("ORDER BY churned_on DESC")]);
    expect(rows.find((r) => r.dataset.op === "-")!.textContent).toContain("Removed: ");
    expect(q<HTMLElement>(el, ".aui-code__code").hidden).toBe(true);
    expect(button(el, "Back to editing").getAttribute("aria-pressed")).toBe("true");
    click(button(el, "Back to editing"));
    expect(el.querySelector(".aui-code__diff")).toBeNull();
    expect(document.activeElement).toBe(field(el));
  });

  it("a mark goes when the user changes its line, and the note with the last one; Dismiss takes all", () => {
    const { el, handle } = mount();
    handle.update({ data: data({ code: agentCode() }) });
    type(el, agentCode().replace("<> 'free'", "<> 'trial'"));
    expect(marked(el, "agent")).toEqual([13]);
    expect(text(el, ".aui-code__note > span")).toBe("The agent changed line 13.");
    click(button(el, "Dismiss"));
    expect(marked(el, "agent")).toEqual([]);
    expect(el.querySelector(".aui-code__note")).toBeNull();
    expect(document.activeElement).toBe(field(el));
  });

  it("the first data after loading, a new title and the app's own answer are no agent's edit", () => {
    const { el, handle } = mount({ data: undefined, state: "loading" });
    handle.update({ data: data(), state: "ready" });
    expect(el.querySelector(".aui-code__note")).toBeNull();
    handle.update({ data: data({ title: "Churn", intro: undefined }) });
    expect(text(el, ".aui-code__title")).toBe("Churn");
    expect(el.querySelector(".aui-code__note, .aui-code__intro")).toBeNull();
    // The app tidies what it is told, on the spot.
    handle.update({ onDataChange: ({ data: d }) => handle.update({ data: { ...d, code: d.code.trim() } }) });
    type(el, "SELECT 1   ");
    vi.advanceTimersByTime(600);
    expect(field(el).value).toBe("SELECT 1");
    expect(el.querySelector(".aui-code__note")).toBeNull();
  });
});

describe("a run", () => {
  const ROWS: CodeCanvasResult = { columns: ["name", "mrr", "note"], rows: [["Northwind", 4200, null], ["Summit", 1240.5, "x"]], note: "First 2 of 9 rows" };
  it("shares what runs, keeps the button busy, shows the rows, and shares how it went", async () => {
    let done!: (r: CodeCanvasResult) => void;
    const onRun = vi.fn(() => new Promise<CodeCanvasResult>((r) => { done = r; }));
    const { el, onDataChange } = mount({ defaultData: data(), onRun });
    type(el, "SELECT 1");
    click(q(el, ".aui-code__run"));
    expect(onDataChange.mock.calls.map(([d]) => [d.reason, d.data.code])).toEqual([["edit", "SELECT 1"]]);
    expect(onRun).toHaveBeenCalledWith({ code: "SELECT 1", language: "sql" });
    expect(q(el, ".aui-code__run").getAttribute("aria-busy")).toBe("true");
    expect(text(el, ".aui-code__run")).toBe("Running…");
    click(q(el, ".aui-code__run"));
    expect(onRun).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(900);
    done(ROWS);
    await settle();
    expect([...el.querySelectorAll("th")].map((x) => x.textContent)).toEqual(["name", "mrr", "note"]);
    expect([...el.querySelectorAll("td")].map((x) => x.textContent)).toEqual(["Northwind", "4,200", "null", "Summit", "1,240.5", "x"]);
    expect([...el.querySelectorAll("th")].map((x) => x.hasAttribute("data-number"))).toEqual([false, true, false]);
    expect(text(el, ".aui-code__resultsMeta")).toMatch(/^2 rows · \d+ ms · First 2 of 9 rows$/);
    expect(spoken(el)).toBe("Ran: 2 rows.");
    const last = onDataChange.mock.lastCall![0];
    expect(last.reason).toBe("run");
    expect(last.data.lastRun).toMatchObject({ ok: true, rows: 2 });
    expect(Number.isNaN(Date.parse(last.data.lastRun!.at))).toBe(false);
    expect(el.querySelector(".aui-code__stale")).toBeNull();
    type(el, "SELECT 2");
    expect(text(el, ".aui-code__stale")).toBe("The code changed since this run");
  });

  it("output instead of rows; at most 50 rows are drawn", async () => {
    const a = mount({ onRun: () => ({ output: "200 OK\n{}" }) });
    click(q(a.el, ".aui-code__run"));
    await settle();
    expect(text(a.el, ".aui-code__output")).toBe("200 OK\n{}");
    expect(text(a.el, ".aui-code__resultsMeta")).toMatch(/^Done/);
    const b = mount({ onRun: () => ({ columns: ["n"], rows: Array.from({ length: 80 }, (_, i) => [i]) }) });
    click(q(b.el, ".aui-code__run"));
    await settle();
    expect(b.el.querySelectorAll("tbody tr")).toHaveLength(50);
    expect(text(b.el, ".aui-code__resultsMeta")).toMatch(/^80 rows/);
  });

  it("one that fails: the app's words, the line it names, Try again; the error is shared", async () => {
    let fail = true;
    const { el, onDataChange } = mount({ defaultData: data(), onRun: () => { if (fail) throw new Error('relation "acounts" does not exist (line 7)'); return { output: "ok" }; } });
    q<HTMLButtonElement>(el, ".aui-code__run").focus();
    click(q(el, ".aui-code__run"));
    await settle();
    expect(text(el, ".aui-code__resultsMeta")).toBe("Didn't run");
    expect(text(el, ".aui-code__failure")).toContain('relation "acounts" does not exist (line 7)');
    expect(q(el, ".aui-code__failure").getAttribute("role")).toBe("alert");
    expect(problem(el)).toBe('Line 7: relation "acounts" does not exist');
    expect(marked(el, "bad")).toEqual([7]);
    expect(onDataChange.mock.lastCall![0]).toMatchObject({ reason: "run", data: { lastRun: { ok: false, error: 'relation "acounts" does not exist (line 7)' } } });
    fail = false;
    button(el, "Try again").focus();
    click(button(el, "Try again"));
    await settle();
    expect(text(el, ".aui-code__output")).toBe("ok");
    expect(document.activeElement).toBe(q(el, ".aui-code__run"));
  });

  it("code with a problem isn't run: the user is taken to it", async () => {
    const onRun = vi.fn();
    const { el } = mount({ data: data({ code: "SELECT a,\nFROM b" }), onRun });
    click(q(el, ".aui-code__run"));
    await settle();
    expect(onRun).not.toHaveBeenCalled();
    expect(spoken(el)).toBe("Not run: Remove the comma before FROM");
    expect(document.activeElement).toBe(field(el));
  });

  it("removed while it runs: nothing more happens", async () => {
    let done!: (r: CodeCanvasResult) => void;
    const { el, handle, onDataChange } = mount({ onRun: () => new Promise<CodeCanvasResult>((r) => { done = r; }) });
    click(q(el, ".aui-code__run"));
    await settle();
    handle.destroy();
    done(ROWS);
    await settle();
    expect(onDataChange).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("the agent sends a fix after a failed run shown from the data", () => {
    const { el } = mount({ data: data({ lastRun: { ok: false, at: "2026-08-02T10:00:00Z", error: "no such table" } }), onRun: () => {} });
    expect(text(el, ".aui-code__failure")).toContain("no such table");
  });
});

describe("the app's own check, and Save", () => {
  it("onValidate runs after the built-in check; only the last answer counts", async () => {
    const answers: ((p: unknown) => void)[] = [];
    const onValidate = vi.fn(() => new Promise<any>((r) => { answers.push(r); }));
    const { el } = mount({ defaultData: data(), onValidate });
    expect(problem(el)).toBe("Checking…");
    expect(onValidate).toHaveBeenCalledWith({ code: fixtures.default.code, language: "sql" });
    type(el, "SELECT 1");
    vi.advanceTimersByTime(250);
    expect(answers).toHaveLength(2);
    answers[1]!({ message: "No such column", line: 1 });
    await settle();
    answers[0]!(null);
    await settle();
    expect(problem(el)).toBe("Line 1: No such column");
    type(el, "SELECT 'a");
    vi.advanceTimersByTime(250);
    expect(problem(el)).toBe("Line 1: Close the quote that starts here");
    expect(onValidate).toHaveBeenCalledTimes(2);
  });

  it("onValidate that throws says so", async () => {
    const { el } = mount({ onValidate: () => Promise.reject(new Error("")) });
    await settle();
    expect(problem(el)).toBe("Couldn't check the code");
  });

  it("Save: busy, then Saved for two seconds; a failure says why and keeps the code", async () => {
    let ok = true;
    const onSave = vi.fn(async () => { if (!ok) throw new Error("The name is taken"); });
    const { el } = mount({ defaultData: data(), onSave });
    click(q(el, ".aui-code__save"));
    expect(text(el, ".aui-code__save")).toBe("Saving…");
    await settle();
    expect(onSave).toHaveBeenCalledWith({ code: fixtures.default.code, language: "sql" });
    expect(text(el, ".aui-code__save")).toBe("Saved");
    expect(spoken(el)).toBe("Saved");
    vi.advanceTimersByTime(2000);
    expect(text(el, ".aui-code__save")).toBe("Save");
    ok = false;
    click(q(el, ".aui-code__save"));
    await settle();
    expect(problem(el)).toBe("The name is taken");
    expect(spoken(el)).toBe("The name is taken");
    expect(field(el).value).toBe(fixtures.default.code);
    vi.advanceTimersByTime(250); // onScreenChange has had its turn
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("CodeCanvas.Card", () => {
  it("the language and how long it is, or what is wrong with the code; nothing to write in", () => {
    const el = document.body.appendChild(document.createElement("div"));
    const handle = CodeCanvas.Card.mount(el, { data: data(), locale: "en-US" });
    expect([text(el, "h3"), text(el, ".aui-canvas-card__line")]).toEqual(["Churned accounts last quarter", "SQL · 13 lines"]);
    expect(el.querySelector("textarea, button")).toBeNull();
    handle.update({ data: data({ code: "SELECT (" }) });
    expect(text(el, ".aui-canvas-card__line")).toBe("Line 1: Close the parenthesis opened here");
  });
});

describe("states, labels, bad data, flow events", () => {
  it("loading, empty and error, as the page and where there is no room for it", () => {
    for (const size of ["full", "compact"] as const) {
      const { el, handle } = mount({ size, state: "loading" });
      expect(q(el, '[role="status"]').getAttribute("aria-busy")).toBe("true");
      expect(el.textContent).toContain("Churned accounts last quarter");
      expect(el.querySelector("textarea")).toBeNull();
      handle.update({ state: { kind: "empty", title: "No saved query by that name" } });
      expect(el.textContent).toContain("No saved query by that name");
      handle.update({ state: { kind: "error", title: "Couldn't load the editor", retry() {} } });
      expect(button(el, "Try again")).toBeTruthy();
      handle.update({ state: "ready" });
      expect(el.querySelector(size === "full" ? ".aui-code__page textarea" : ".aui-code__card.aui-canvas-card")).not.toBeNull();
    }
  });

  it("every word can be changed, with its numbers", () => {
    const { el, handle } = mount({ labels: { valid: "Gültig", position: "Z. {0}, Sp. {1}", agentChanged: (lines: string) => `Der Agent: ${lines}`, agent: "Der Agent", sql: "Abfrage" } });
    expect(problem(el)).toBe("Gültig");
    expect(text(el, ".aui-code__position")).toBe("Z. 1, Sp. 1");
    expect(text(el, ".aui-code__language")).toBe("Abfrage");
    handle.update({ data: data({ code: agentCode() }) });
    expect(text(el, ".aui-code__note > span")).toBe("Der Agent: 10 and 13");
  });

  it("bad data never throws: not a string, an unknown language, a broken run, a broken result", async () => {
    await captureWarnings(async () => {
      for (const bad of [null, {}, { title: 5, language: "php", code: 12 }, { title: "T", language: "json", code: null, lastRun: "yes" }, { lastRun: { ok: false, at: {}, error: {} } }]) {
        for (const size of ["full", "compact"] as const) {
          const { el, handle } = mount({ data: bad as unknown as CodeCanvasData, size });
          expect(el.querySelector(".aui-code")).not.toBeNull();
          handle.destroy();
        }
      }
      for (const result of [null, 7, { rows: "x" }, { columns: "a", rows: [[1]] }, { columns: [{}, 2], rows: [null, [1, { a: 1 }, 3], "x"] }, { output: { a: 1 } }]) {
        const { el } = mount({ onRun: () => result as unknown as CodeCanvasResult });
        click(q(el, ".aui-code__run"));
        await settle();
        expect(q(el, ".aui-code__resultsMeta").hasAttribute("data-ok"), JSON.stringify(result)).toBe(true);
      }
    });
    expect(validate("CodeCanvas", fixtures.default)).toEqual([]);
    expect(validate("CodeCanvas", { title: "T", language: "php", code: 1 }).length).toBeGreaterThan(0);
  });

  it("flow events: shown, edited once, each run and save, left; never the code", async () => {
    const seen: TrackDetail[] = [];
    let fail = false;
    const { el, handle } = mount({ defaultData: data(), onTrack: (d) => void seen.push(d), onRun: () => { if (fail) throw new Error("no"); }, onSave: () => { if (fail) throw new Error("no"); } });
    await settle();
    type(el, "SELECT 'secret'");
    type(el, "SELECT 'secret 2'");
    click(q(el, ".aui-code__run"));
    await settle();
    click(q(el, ".aui-code__save"));
    await settle();
    fail = true;
    click(q(el, ".aui-code__save"));
    await settle();
    vi.advanceTimersByTime(250);
    click(q(el, ".aui-code__run"));
    await settle();
    handle.destroy();
    const names = seen.map((d) => d.event);
    expect(names.filter((x) => x !== "shown")).toEqual(["edited", "ran", "saved", "save_failed", "run_failed", "left"]);
    expect(JSON.stringify(seen)).not.toContain("secret");
  });
});

describe("copying the code", () => {
  it("the button copies what is in the editor now, also what the user just typed, and says so for a moment", async () => {
    const written: string[] = [];
    const kept = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText: async (t: string) => { written.push(t); } } });
    const { el } = mount();
    type(el, "SELECT 1");
    q<HTMLButtonElement>(el, ".aui-code__copy button").click();
    await settle();
    expect(written).toEqual(["SELECT 1"]);
    expect(text(el, ".aui-code__copy [role=status]")).toBe("Copied");
    vi.advanceTimersByTime(3000);
    expect(text(el, ".aui-code__copy [role=status]")).toBe("");
    if (kept) Object.defineProperty(navigator, "clipboard", kept); else delete (navigator as { clipboard?: unknown }).clipboard;
  });
});
