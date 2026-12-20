// DownloadButton and toCsv: a file the browser makes itself, and a table no spreadsheet runs.
import { afterEach, describe, expect, it, vi } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { DownloadButton, toCsv, type DownloadButtonProps } from "../../src/primitives/DownloadButton.ts";
import { click } from "./helpers.ts";

describe("toCsv", () => {
  const COLUMNS = [{ key: "name", label: "Name" }, { key: "amount", label: "Amount" }];

  it("a header and a line per row, in the columns' order, ended as spreadsheets expect", () => {
    expect(toCsv([{ amount: 1200.5, name: "Acme" }, { name: "Globex", amount: 0, extra: "x" }], COLUMNS)).toBe("Name,Amount\r\nAcme,1200.5\r\nGlobex,0\r\n");
  });

  it("quotes what would break a line or a cell", () => {
    expect(toCsv([{ name: 'Say "hi", Bob', amount: "two\nlines" }, { name: "a;b", amount: " padded " }], COLUMNS)).toBe('Name,Amount\r\n"Say ""hi"", Bob","two\nlines"\r\n"a;b"," padded "\r\n');
  });

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\r=1", "=HYPERLINK(\"http://a.b\",\"x\")"])("a text that starts like a formula is made harmless: %j", (text) => {
    const cell = toCsv([{ name: text, amount: "" }], COLUMNS).slice("Name,Amount\r\n".length);
    expect(cell.replace(/^"/, "")[0]).toBe("'");
    expect(cell.replace(/^"|",?\r\n$|,\r\n$/g, "").replaceAll('""', '"')).toBe(`'${text}`);
  });

  it("a real number below zero stays a number; a heading is guarded too", () => {
    expect(toCsv([{ a: -5 }], [{ key: "a", label: "=cmd" }])).toBe("'=cmd\r\n-5\r\n");
  });

  it("nothing is an empty cell; dates, lists and objects are text", () => {
    const rows = [{ a: null, b: undefined, c: NaN, d: true }, { a: new Date("2026-12-17T10:00:00Z"), b: ["x", "y"], c: { z: 1 }, d: new Date("no") }];
    expect(toCsv(rows, ["a", "b", "c", "d"].map((key) => ({ key })))).toBe('a,b,c,d\r\n,,,true\r\n2026-12-17T10:00:00.000Z,"x, y","{""z"":1}",\r\n');
  });

  it("a list that starts like a formula is guarded; own keys only; bad rows never throw", () => {
    expect(toCsv([{ a: ["=1", "b"] }, null, { a: "x" }] as never, [{ key: "a" }, { key: "toString" }])).toBe("a,toString\r\n\"'=1, b\",\r\nx,\r\n");
    expect(toCsv(undefined as never, undefined as never)).toBe("");
  });
});

describe("DownloadButton", () => {
  const made: Blob[] = [], clicked: string[] = [];
  const show = (props: Partial<DownloadButtonProps> = {}) => {
    made.length = clicked.length = 0;
    URL.createObjectURL = vi.fn((b: Blob) => { made.push(b); return "blob:1"; }) as never;
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) { clicked.push(`${this.download} ${this.getAttribute("href")}`); });
    const box = document.body.appendChild(document.createElement("div"));
    const onDownload = vi.fn(), onError = vi.fn();
    patch(box, DownloadButton({ label: "Download CSV", filename: "invoices.csv", content: "a,b\r\n", onDownload, onError, ...props }));
    return { box, onDownload, onError, button: () => box.querySelector("button")!, status: () => box.querySelector("[role=status]")!.textContent };
  };
  const text = (b: Blob) => new Promise<number[]>((done) => { const r = new FileReader(); r.onload = () => done([...new Uint8Array(r.result as ArrayBuffer)]); r.readAsArrayBuffer(b); });
  afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); });

  it("saves the text under its name, and says so; a CSV is marked as UTF-8 for spreadsheets", async () => {
    const { button, onDownload, status } = show({ content: "é\r\n" });
    click(button());
    await vi.waitFor(() => expect(onDownload).toHaveBeenCalledOnce());
    expect([clicked, made[0]!.type, await text(made[0]!), status()]).toEqual([["invoices.csv blob:1"], "text/csv;charset=utf-8", [0xef, 0xbb, 0xbf, 0xc3, 0xa9, 13, 10], "invoices.csv downloaded"]);
    expect(document.querySelectorAll("a[download]")).toHaveLength(0);
  });

  it("the file is made only on the press; while it is made the button is busy and takes no second press", async () => {
    let finish!: (b: Blob) => void;
    const content = vi.fn(() => new Promise<Blob>((r) => { finish = r; }));
    const { button, onDownload } = show({ content, filename: "report.pdf" });
    expect(content).not.toHaveBeenCalled();
    button().focus();
    click(button());
    click(button());
    expect([button().getAttribute("aria-busy"), button().getAttribute("aria-disabled"), document.activeElement === button(), content.mock.calls.length]).toEqual(["true", "true", true, 1]);
    const pdf = new Blob(["%PDF"], { type: "application/pdf" });
    finish(pdf);
    await vi.waitFor(() => expect(onDownload).toHaveBeenCalledOnce());
    expect([made[0] === pdf, button().getAttribute("aria-busy")]).toEqual([true, null]);
  });

  it("when it can't be made it says so, keeps the button, and a second try can work", async () => {
    let fail = true;
    const { box, button, onError, onDownload, status } = show({ content: () => { if (fail) throw new Error("secret detail"); return "x"; } });
    click(button());
    await vi.waitFor(() => expect(onError).toHaveBeenCalledOnce());
    expect([box.querySelector("[role=alert]")!.textContent, clicked, status()]).toEqual(["The file couldn't be made. Try again.", [], ""]);
    fail = false;
    click(button());
    await vi.waitFor(() => expect(onDownload).toHaveBeenCalledOnce());
    expect(box.querySelector("[role=alert]")!.textContent).toBe("");
  });

  it("the address of the file is given back later, not while the browser still reads it", async () => {
    vi.useFakeTimers();
    const { button } = show();
    click(button());
    await vi.advanceTimersByTimeAsync(100);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:1");
  });

  it("a name from data can't be a path, and an empty one is still a name", async () => {
    const a = show({ filename: "../../etc/pass:wd?.csv" });
    click(a.button());
    await vi.waitFor(() => expect(a.onDownload).toHaveBeenCalled());
    expect(clicked[0]).toBe(".._.._etc_pass_wd_.csv blob:1");
    const b = show({ filename: " " });
    click(b.button());
    await vi.waitFor(() => expect(b.onDownload).toHaveBeenCalled());
    expect(clicked[0]).toBe("download blob:1");
  });

  it("off, it does nothing; words come from labels", async () => {
    const off = show({ disabled: true });
    click(off.button());
    expect(off.button().disabled).toBe(true);
    const { button, status, onDownload } = show({ labels: { done: "{name} gespeichert" } });
    click(button());
    await vi.waitFor(() => expect(onDownload).toHaveBeenCalled());
    expect([status(), clicked.length]).toEqual(["invoices.csv gespeichert", 1]);
  });
});
