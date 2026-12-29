// FileUpload: what the card shows of the files (the logic has its own test: upload.test.ts), the answer on its way, failed,
// partly done, not confirmed, made, cancelled and saved, and what the agent is told.
import { describe, expect, it, vi } from "vitest";
import { FileUpload, validate, type FileUploadData, type FileUploadProps, type FileUploadResult, type Outcome } from "../../src/index.ts";
import { fixtures } from "../../src/components/file-upload/fixtures.ts";
import { captureWarnings, click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-GB" };
const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel)!;
const all = <T extends Element = HTMLElement>(el: Element, sel: string) => [...el.querySelectorAll<T>(sel)];
const file = (name: string, size = 1000, type = "") => {
  const f = new File(["x"], name, { type, lastModified: 1 });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
const button = (el: Element, name: string) => all<HTMLButtonElement>(el, "button, a.aui-btn").find((b) => (b.getAttribute("aria-label") ?? b.textContent) === name)!;
const status = (el: Element) => q(el, ".aui-file-upload__status").textContent;
const submit = (el: Element) => q<HTMLButtonElement>(el, ".aui-file-upload__submit");
const rows = (el: Element) => all(el, ".aui-drop__file").map((r) => `${q(r, ".aui-drop__name").textContent}: ${r.dataset.status}, ${q(r, ".aui-drop__note").textContent}`);

/** A mounted card, with uploads the test ends by hand. */
function card(props: Partial<FileUploadProps> = {}, data: Partial<FileUploadData> = {}) {
  const el = document.body.appendChild(document.createElement("div"));
  const sent = new Map<string, { progress(n: number): void; signal: AbortSignal; ok(ref?: unknown): Promise<void>; fail(e: unknown): Promise<void> }>();
  const onUpload = vi.fn((f: File, how: { progress(n: number): void; signal: AbortSignal }) => new Promise<{ id: string }>((ok, fail) => {
    sent.set(f.name, { ...how, ok: (ref = { id: `id-${f.name}` }) => { ok(ref as { id: string }); return tick(); }, fail: (e) => { fail(e); return tick(); } });
  }));
  const handle = FileUpload.mount(el, { data: { ...fixtures.default, ...data }, onUpload, size: "compact", ...still, ...props });
  const add = (...files: File[]) => {
    const input = q<HTMLInputElement>(el, "input[type=file]");
    Object.defineProperty(input, "files", { configurable: true, value: files });
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const ready = async (...names: string[]) => { for (const n of names) { add(file(n)); await sent.get(n)!.ok(); } };
  return { el, handle, sent, onUpload, add, ready };
}

describe("FileUpload, the files", () => {
  it("says what can be added, and the button waits for a file", () => {
    const { el } = card();
    expect(q(el, "h3").textContent).toBe("Files for the report");
    expect(q(el, ".aui-drop__hint").textContent).toBe("PDF, PNG or CSV, up to 20 MB each");
    expect(q<HTMLInputElement>(el, "input[type=file]").accept).toBe(".pdf,.png,.csv");
    expect([submit(el).textContent, submit(el).disabled, status(el)]).toEqual(["Use files", true, ""]);
  });

  it("shows the real progress, then that it is ready; the button counts", async () => {
    const { el, add, sent } = card();
    add(file("a.pdf", 8_400_000), file("b.csv", 1000));
    expect([status(el), submit(el).textContent, submit(el).disabled]).toEqual(["0 of 2 ready", "Use 2 files", true]);
    sent.get("a.pdf")!.progress(0.64);
    expect(rows(el)[0]).toBe("a.pdf: uploading, 5.4 of 8.4 MB");
    expect(q(el, "[role=progressbar]").getAttribute("aria-valuenow")).toBe("64");
    await sent.get("a.pdf")!.ok();
    expect([status(el), submit(el).disabled]).toEqual(["1 of 2 ready", true]);
    await sent.get("b.csv")!.ok();
    expect([status(el), submit(el).textContent, submit(el).disabled]).toEqual(["2 ready", "Use 2 files", false]);
    expect(rows(el)).toEqual(["a.pdf: done, 8.4 MB", "b.csv: done, 1 kB"]);
  });

  it("one clear reason for each file that can't be used, and the good ones stay usable", async () => {
    const onSubmit = vi.fn();
    const { el, add, sent } = card({ onSubmit }, { maxFiles: 3, accept: "image/*,.pdf" });
    add(file("a.pdf"), file("clip.mov", 10, "video/quicktime"), file("plan.pdf", 30_000_000), file("a.pdf"), file("none.pdf", 0), file("b.png"), file("c.png"), file("d.png"));
    for (const n of ["a.pdf", "b.png", "c.png"]) await sent.get(n)!.ok();
    expect(status(el)).toBe("3 ready, 5 can't be used");
    // The newest files are the ones in view: the last page, with arrows to the others and no "Show all".
    expect([q(el, ".aui-pager [role=status]").textContent, el.querySelector(".aui-more__btn"), el.querySelector("[data-open]")]).toEqual(["7–8 of 8", null, null]);
    const last = rows(el);
    click(q(el, ".aui-pager__turn"));
    const middle = rows(el);
    click(q(el, ".aui-pager__turn"));
    expect([...rows(el), ...middle, ...last]).toEqual([
      "a.pdf: done, 1 kB", "clip.mov: failed, This type can't be used. Add images or PDF.", "plan.pdf: failed, 30 MB is too large. The most is 20 MB.", "a.pdf: failed, Already added.",
      "none.pdf: failed, This file is empty.", "b.png: done, 1 kB", "c.png: done, 1 kB", "d.png: failed, Only 3 files can be added.",
    ]);
    expect(submit(el).textContent).toBe("Use 3 files");
    click(submit(el));
    expect(onSubmit.mock.calls[0]![0].files.map((f: { name: string }) => f.name)).toEqual(["a.pdf", "b.png", "c.png"]);
  });

  it("cancels one: its request is aborted, the others go on; Stop all ends the rest and keeps what is ready", async () => {
    const { el, add, sent } = card();
    add(file("a.pdf"), file("b.pdf"), file("c.pdf"));
    await sent.get("c.pdf")!.ok();
    add(file("d.pdf"));
    click(button(el, "Cancel a.pdf"));
    expect([sent.get("a.pdf")!.signal.aborted, sent.get("b.pdf")!.signal.aborted]).toEqual([true, false]);
    expect(status(el)).toBe("1 of 3 ready");
    click(button(el, "Stop all"));
    expect([sent.get("b.pdf")!.signal.aborted, sent.get("d.pdf")!.signal.aborted]).toEqual([true, true]);
    expect([rows(el), status(el), submit(el).disabled]).toEqual([["c.pdf: done, 1 kB"], "1 ready", false]);
    expect(button(el, "Stop all")).toBeUndefined();
  });

  it("a file that failed says why, and is tried again alone", async () => {
    const { el, add, sent, onUpload } = card();
    add(file("a.pdf"), file("b.pdf"));
    await sent.get("b.pdf")!.ok();
    await sent.get("a.pdf")!.fail(new Error("The network went away."));
    expect(rows(el)[0]).toBe("a.pdf: failed, The network went away.");
    click(button(el, "Try a.pdf again"));
    expect(onUpload.mock.calls.map(([f]) => f.name)).toEqual(["a.pdf", "b.pdf", "a.pdf"]);
    await sent.get("a.pdf")!.ok();
    expect(status(el)).toBe("2 ready");
  });

  it("after a file is removed, the focus goes to the next one, then to the drop area", async () => {
    const { el, ready } = card();
    await ready("a.pdf", "b.pdf");
    button(el, "Remove a.pdf").focus();
    click(button(el, "Remove a.pdf"));
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Remove b.pdf");
    click(button(el, "Remove b.pdf"));
    expect(document.activeElement?.className).toBe("aui-drop__area");
  });

  it("many files: three on a page with arrows, the newest in view; in the full size all of them", async () => {
    const { el, handle, ready } = card({}, { maxFiles: 9 });
    await ready("1.pdf", "2.pdf", "3.pdf", "4.pdf", "5.pdf", "6.pdf");
    expect([rows(el).map((r) => r.split(":")[0]), q(el, ".aui-pager [role=status]").textContent]).toEqual([["4.pdf", "5.pdf", "6.pdf"], "4–6 of 6"]);
    click(q(el, ".aui-pager__turn"));
    expect(rows(el).map((r) => r.split(":")[0])).toEqual(["1.pdf", "2.pdf", "3.pdf"]);
    await ready("7.pdf");
    expect(rows(el).map((r) => r.split(":")[0])).toEqual(["7.pdf"]); // to the one that was added
    handle.update({ size: "full" });
    expect([rows(el).length, el.querySelector(".aui-pager"), el.querySelector(".aui-more__btn")]).toEqual([7, null, null]);
  });

  it("the bottom row is Cancel and the main button only; how far the files are, and Stop all, stand on the line above it", async () => {
    const { el, add } = card();
    add(file("a.pdf"), file("b.pdf"));
    const bottom = q(el, ".aui-file-upload__actions");
    expect(all(bottom, "button").map((b) => b.textContent)).toEqual(["Cancel", "Use 2 files"]);
    expect(bottom.querySelector(".aui-file-upload__status, .aui-file-upload__stop")).toBeNull();
    const line = q(el, ".aui-file-upload__state");
    expect([q(line, ".aui-file-upload__status").textContent, q(line, ".aui-file-upload__stop").textContent]).toEqual(["0 of 2 ready", "Stop all"]);
    // The line is there before any file, so the buttons don't move when the first one comes.
    expect(card().el.querySelector(".aui-file-upload__state")).not.toBeNull();
  });

  it("a dropped folder adds the files in it; one the browser can't open says what to do instead, until something else is added", async () => {
    const { el, add, sent } = card();
    const dropped = (entry: object) => {
      const drop = new Event("drop", { bubbles: true, cancelable: true });
      Object.defineProperty(drop, "dataTransfer", { value: { types: ["Files"], files: [], items: [{ kind: "file", webkitGetAsEntry: () => entry, getAsFile: () => null }] } });
      q(el, ".aui-drop").dispatchEvent(drop);
    };
    const leaf = (f: File) => ({ isFile: true, isDirectory: false, name: f.name, file: (ok: (f: File) => void) => ok(f) });
    const dir = (name: string, ...inside: object[]) => {
      let read = false;
      return { isFile: false, isDirectory: true, name, createReader: () => ({ readEntries: (ok: (e: object[]) => void) => { ok(read ? [] : inside); read = true; } }) };
    };
    dropped(dir("invoices", leaf(file("jan.pdf")), leaf(file(".DS_Store")), dir("older", leaf(file("dec.pdf")))));
    await tick(); await tick();
    expect([...sent.keys()], "the files in it and in its folders, without hidden ones").toEqual(["jan.pdf", "dec.pdf"]);
    expect(el.querySelector(".aui-drop__error")).toBeNull();
    dropped({ isDirectory: true });
    expect(q(el, ".aui-drop__error").textContent).toBe("A folder can't be added. Open it and add the files in it.");
    add(file("a.pdf"));
    expect(q(el, ".aui-drop__error")).toBeNull();
  });

  it("a template comes first: step 1 is a button that downloads it, step 2 is the upload; an unsafe one is left out", () => {
    const { el } = card({}, fixtures.template);
    const steps = all(el, ".aui-file-upload__steps > li");
    expect(steps).toHaveLength(2);
    const link = q<HTMLAnchorElement>(steps[0]!, ".aui-file-upload__template");
    expect([link.textContent, link.getAttribute("href"), link.hasAttribute("download"), link.classList.contains("aui-btn--ghost")]).toEqual(["Download the template", "/templates/price-list.csv", true, true]);
    expect(steps.map((li) => q(li, ".aui-file-upload__n").textContent)).toEqual(["1", "2"]);
    expect(steps[1]!.querySelector(".aui-drop")).not.toBeNull();
    // Without a template there are no steps: the upload is the card.
    const plain = card().el;
    expect([plain.querySelector(".aui-file-upload__steps"), plain.querySelector(".aui-drop") !== null]).toEqual([null, true]);
    expect(card({}, { template: { label: "x", href: "javascript:alert(1)" } }).el.querySelector(".aui-file-upload__template")).toBeNull();
  });

  it("update(): the newest onUpload and the newest rules count", async () => {
    const { el, handle, add } = card();
    const next = vi.fn(() => Promise.resolve({ id: "n" }));
    handle.update({ onUpload: next, data: { ...fixtures.default, accept: ".txt" } });
    add(file("a.txt"), file("a.pdf"));
    await tick();
    expect(next).toHaveBeenCalledTimes(1);
    expect(rows(el)).toEqual(["a.txt: done, 1 kB", "a.pdf: failed, This type can't be used. Add TXT."]);
  });

  it("removed from the page: what is on its way is aborted, and nothing is drawn any more", async () => {
    const { el, handle, add, sent } = card();
    add(file("a.pdf"));
    handle.destroy();
    expect(sent.get("a.pdf")!.signal.aborted).toBe(true);
    await sent.get("a.pdf")!.ok();
    expect(el.textContent).toBe("");
    // The same place again (React's StrictMode): a new card, not the stopped one.
    const onUpload = vi.fn(() => Promise.resolve({ id: "b" }));
    FileUpload.mount(el, { data: fixtures.default, onUpload, ...still });
    const input = q<HTMLInputElement>(el, "input[type=file]");
    Object.defineProperty(input, "files", { value: [file("b.pdf")] });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await tick();
    expect(rows(el)).toEqual(["b.pdf: done, 1 kB"]);
  });
});

describe("FileUpload, the answer", () => {
  it("onSubmit gets references, names and sizes, once, never the bytes; the card is busy, then a receipt", async () => {
    let done!: () => void;
    const onSubmit = vi.fn(() => new Promise<void>((r) => { done = r; })), events: unknown[] = [], tracked: string[] = [];
    const { el, ready } = card({ onSubmit, onTrack: (t) => void tracked.push(t.event) });
    el.addEventListener("aui-submit", (e) => events.push((e as CustomEvent).detail));
    await ready("a.pdf", "b.csv");
    click(submit(el));
    click(submit(el));
    const answer = { files: [{ id: "id-a.pdf", name: "a.pdf", size: 1000 }, { id: "id-b.csv", name: "b.csv", size: 1000 }] };
    expect(onSubmit.mock.calls).toEqual([[answer]]);
    expect(events).toEqual([answer]);
    expect(submit(el).textContent).toBe("Sending…");
    expect(q<HTMLButtonElement>(el, ".aui-drop__area").disabled).toBe(true);
    expect(button(el, "Remove a.pdf")).toBeUndefined();
    done();
    await tick();
    expect([q(el, ".aui-receipt__title").textContent, q(el, ".aui-receipt__text").textContent]).toEqual(["2 files added", "a.pdf and b.csv"]);
    expect(all(el, "button")).toEqual([]);
    expect(tracked).toEqual(["shown", "submitted"]);
  });

  it("many names are shortened, and the app's own words and link win", async () => {
    const onSubmit = vi.fn(() => ({ status: "done" as const, message: "I'm reading them now.", url: "https://example.com/r/1" }));
    const a = card({}), b = card({ onSubmit });
    await a.ready("1.pdf", "2.pdf", "3.pdf", "4.pdf", "5.pdf");
    click(submit(a.el));
    expect(q(a.el, ".aui-receipt__text").textContent).toBe("1.pdf, 2.pdf and 3 more");
    await b.ready("1.pdf");
    click(submit(b.el));
    expect(q(b.el, ".aui-receipt").textContent).toBe("1 file addedI'm reading them now.Open");
    expect(q(b.el, "a").getAttribute("href")).toBe("https://example.com/r/1");
  });

  it("a rejection keeps the card, the files and the reason; a message for one file stands at that file", async () => {
    const answers: Promise<Outcome>[] = [Promise.reject(new Error("The server is full.")), Promise.resolve<Outcome>({ status: "failed" as const, message: "One file can't be read.", fields: { "id-a.pdf": "It has a password." } }), Promise.resolve<Outcome>({ status: "failed" })];
    answers[0]!.catch(() => {});
    const onSubmit = vi.fn((_: FileUploadResult) => answers.shift() as Promise<Outcome>);
    const { el, handle, ready } = card({ onSubmit });
    await ready("a.pdf", "b.pdf");
    click(submit(el));
    await tick();
    expect(q(el, "[role=alert]").textContent).toBe("The server is full.");
    expect([status(el), submit(el).disabled]).toEqual(["2 ready", false]);
    click(submit(el));
    await tick();
    expect(q(el, "[role=alert]").textContent).toBe("One file can't be read.");
    expect(rows(el)).toEqual(["a.pdf: failed, It has a password.", "b.pdf: done, 1 kB"]);
    expect([status(el), submit(el).textContent]).toEqual(["1 ready, 1 can't be used", "Use 1 file"]);
    click(submit(el));
    expect(onSubmit.mock.calls.at(-1)![0].files.map((f: { name: string }) => f.name)).toEqual(["b.pdf"]);
    await tick();
    // Still refused after a second try that says nothing about it.
    expect([rows(el)[0], handle.screen().selected]).toEqual(["a.pdf: failed, It has a password.", { files: [{ id: "id-b.pdf", name: "b.pdf", size: 1000 }] }]);
    click(button(el, "Remove a.pdf"));
    expect([status(el), q(el, "[role=alert]").hidden]).toEqual(["1 ready", true]);
  });

  it("partly done: the names of the ones that failed, and a second try sends only those", async () => {
    const onSubmit = vi.fn()
      .mockReturnValueOnce({ status: "partial", done: 1, total: 2, failed: [{ id: "id-b.pdf", reason: "The page is blank." }] })
      .mockReturnValueOnce(undefined);
    const { el, ready } = card({ onSubmit });
    await ready("a.pdf", "b.pdf");
    click(submit(el));
    expect(q(el, ".aui-outcome__list").textContent).toBe("b.pdfThe page is blank.");
    click(button(el, "Try it again"));
    expect(onSubmit.mock.calls[1]).toEqual([{ files: [{ id: "id-b.pdf", name: "b.pdf", size: 1000 }], retry: true }]);
    // Both are in now, and the receipt says both.
    expect(q(el, ".aui-receipt").textContent).toBe("2 files addeda.pdf and b.pdf");
  });

  it("no reply: not confirmed, with Check for me and no second try", async () => {
    const onCheck = vi.fn(() => ({ status: "done" as const }));
    const { el, ready } = card({ onCheck, onSubmit: () => { throw Object.assign(new Error("slow"), { name: "TimeoutError" }); } });
    await ready("a.pdf");
    click(submit(el));
    expect(all(el, "button").map((b) => b.textContent)).toEqual(["Check for me"]);
    click(button(el, "Check for me"));
    expect(onCheck.mock.calls).toEqual([[{ files: [{ id: "id-a.pdf", name: "a.pdf", size: 1000 }] }]]);
    expect(q(el, ".aui-receipt__title").textContent).toBe("1 file added");
  });

  it("Cancel aborts what is on its way and leaves one line", () => {
    const onCancel = vi.fn();
    const { el, add, sent } = card({ onCancel });
    add(file("a.pdf"));
    click(button(el, "Cancel"));
    expect(sent.get("a.pdf")!.signal.aborted).toBe(true);
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(q(el, ".aui-receipt").textContent).toBe("CancelledNo file was added.");
  });

  it("a saved answer: the same receipt, no callback and no event; one it can't read asks again and says so", async () => {
    const onReady = vi.fn(), answer = { files: [{ id: "1", name: "a.pdf" }] };
    const { el, handle } = card({ answer, onReady });
    expect(q(el, ".aui-receipt").textContent).toBe("1 file addeda.pdf");
    expect(onReady).not.toHaveBeenCalled();
    handle.update({ answer: { cancelled: true } });
    expect(q(el, ".aui-receipt").dataset.status).toBe("cancelled");
    const warned = await captureWarnings(() => { handle.update({ answer: { files: [] } }); });
    expect(warned.join()).toContain("FileUpload: answer is not { files: { id, name }[] }");
    expect(q(el, ".aui-drop__area")).not.toBeNull();
  });

  it("the empty and the error state have a way out", () => {
    const onCancel = vi.fn();
    const { el } = card({ state: { kind: "error", text: "The file store didn't answer." }, onCancel });
    click(button(el, "Cancel"));
    expect(onCancel).toHaveBeenCalledTimes(1);
  });
});

describe("FileUpload, for the agent", () => {
  it("screen(): how many, their names and what is wrong, never in the sentence", async () => {
    const { handle, add, sent } = card();
    expect(handle.screen()).toMatchObject({ component: "FileUpload", phase: "ready", text: "\"Files for the report\" asks the user for files. They haven't added one yet.", shown: { accept: ".pdf,.png,.csv", maxFiles: 5 } });
    add(file("salary ana.pdf"), file("b.mov"), file("c.pdf"));
    await sent.get("salary ana.pdf")!.ok();
    sent.get("c.pdf")!.progress(0.5);
    const now = handle.screen();
    expect(now.text).toBe("\"Files for the report\" asks the user for files. So far: 1 uploaded, 1 on the way, 1 that can't be used. They haven't sent them yet.");
    expect(now.shown!.files).toEqual([{ name: "salary ana.pdf", status: "done" }, { name: "b.mov", status: "failed", problem: "type" }, { name: "c.pdf", status: "uploading", percent: 50 }]);
    expect(now.selected).toEqual({ files: [{ id: "id-salary ana.pdf", name: "salary ana.pdf", size: 1000 }] });
  });

  it("screen() after the answer, and of a saved one", async () => {
    const { el, handle, ready } = card();
    await ready("a.pdf");
    click(submit(el));
    expect(handle.screen()).toMatchObject({ phase: "done", text: "The user answered \"Files for the report\".", selected: { files: [{ id: "id-a.pdf" }] } });
    expect(card({ answer: { cancelled: true } }).handle.screen()).toMatchObject({ phase: "cancelled" });
  });

  it("the examples are valid, and wrong data draws a card all the same", () => {
    for (const data of Object.values(fixtures)) expect(validate("FileUpload", data)).toEqual([]);
    const { el } = card({}, { title: 5, accept: 7, maxSize: "x", maxFiles: 0, template: "t" } as never);
    expect(q(el, ".aui-drop__area").textContent).toContain("Drop files here");
  });
});

describe("FileUpload, pictures and the total", () => {
  const urls = () => {
    let n = 0;
    const made = vi.spyOn(URL, "createObjectURL").mockImplementation(() => `blob:pic-${++n}`), gone = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    return { made, gone, back: () => { made.mockRestore(); gone.mockRestore(); } };
  };
  const pictures = (el: Element) => all<HTMLImageElement>(el, ".aui-drop__kind img").map((i) => i.getAttribute("src"));

  it("an image file shows itself, from the browser and never from a server; a PDF and an SVG show their kind", async () => {
    const u = urls();
    const { el, add, sent } = card({ size: "full" }, { accept: undefined });
    add(file("a.png", 1000, "image/png"), file("b.pdf", 1000, "application/pdf"), file("c.svg", 1000, "image/svg+xml"));
    expect(pictures(el)).toEqual(["blob:pic-1"]);
    expect(q<HTMLImageElement>(el, ".aui-drop__kind img").alt).toBe("");
    sent.get("a.png")!.progress(0.5);
    await sent.get("a.png")!.ok();
    expect([pictures(el), u.made.mock.calls.length, u.gone.mock.calls.length]).toEqual([["blob:pic-1"], 1, 0]); // one picture, however often it is drawn
    u.back();
  });

  it("its memory is given back when the file is removed, when all are stopped, and when the card goes", async () => {
    const u = urls();
    const { el, add, handle, sent } = card({ size: "full" }, { accept: undefined });
    for (const n of ["a.png", "b.png", "c.png"]) add(file(n, 1000, "image/png"));
    click(button(el, "Cancel a.png"));
    expect(u.gone.mock.calls).toEqual([["blob:pic-1"]]);
    await sent.get("b.png")!.ok();
    handle.destroy();
    expect(u.gone.mock.calls.map((c) => c[0]).sort()).toEqual(["blob:pic-1", "blob:pic-2", "blob:pic-3"]);
    u.back();
  });

  it("a picture that can't be shown (its kind, or the page's policy) leaves the kind, and isn't tried again", () => {
    const u = urls();
    const { el, add, sent } = card({ size: "full" }, { accept: undefined });
    add(file("a.heic", 1000, "image/heic"));
    q(el, ".aui-drop__kind img").dispatchEvent(new Event("error"));
    sent.get("a.heic")!.progress(0.5);
    expect([pictures(el), q(el, ".aui-drop__kind").textContent]).toEqual([[], "HEIC"]);
    u.back();
  });

  it("with several files one line says how far they all are, by size; it goes when they are uploaded", async () => {
    const { el, add, sent } = card();
    const total = () => el.querySelector(".aui-file-upload__total"), bar = () => el.querySelector(".aui-file-upload__state [role=progressbar]");
    add(file("a.pdf", 8_000_000));
    expect(total()).toBeNull(); // its row says it
    add(file("b.pdf", 2_000_000));
    sent.get("a.pdf")!.progress(0.5);
    expect(total()!.textContent).toBe("4 of 10 MB");
    expect([bar()!.getAttribute("aria-label"), bar()!.getAttribute("aria-valuenow")]).toEqual(["All files", "40"]);
    await sent.get("b.pdf")!.ok();
    expect(total()!.textContent).toBe("6 of 10 MB");
    await sent.get("a.pdf")!.ok();
    expect([total(), bar(), status(el)]).toEqual([null, null, "2 ready"]);
  });
});
