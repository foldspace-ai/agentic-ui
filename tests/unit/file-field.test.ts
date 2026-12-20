// A field of type file, the same in FormApproval, Wizard and FormCanvas: files go to the app's onUpload as they are added, the
// answer has references, and nothing is sent while a file is on its way. (What can be used, progress, retry: upload.test.ts.)
import { describe, expect, it, vi } from "vitest";
import { FileUpload, FormApproval, FormCanvas, validate, Wizard } from "../../src/index.ts";
import { click, tick } from "./helpers.ts";

const still = { theme: { motion: "none" as const }, locale: "en-GB" };
const FILE = { id: "contract", label: "Signed contract", type: "file", required: true, accept: ".pdf", maxSize: 20_000_000, maxFiles: 2, hint: "The last version" };
const NAME = { id: "name", label: "Name", type: "text", required: true };
const ref = { id: "file_7", name: "msa.pdf", size: 8000 };
const file = (name: string, size = 1000) => {
  const f = new File(["x"], name, { lastModified: 1 });
  Object.defineProperty(f, "size", { value: size });
  return f;
};

/** One form with a name and a file, in each of the three components. */
const forms = {
  FormApproval: { C: FormApproval, submit: ".aui-form__submit", data: (files?: unknown, more = {}) => ({ title: "New vendor", fields: [{ ...NAME, value: "Acme" }, { ...FILE, value: files, ...more }] }) },
  Wizard: { C: Wizard, submit: ".aui-wizard__next, .aui-wizard__submit", data: (files?: unknown, more = {}) => ({ title: "New vendor", steps: [{ id: "one", title: "Vendor", fields: [{ ...NAME, value: "Acme" }, { ...FILE, value: files, ...more }] }] }) },
  FormCanvas: { C: FormCanvas, submit: ".aui-form-canvas__submit", data: (files?: unknown, more = {}) => ({ title: "New vendor", sections: [{ id: "one", title: "Vendor", fields: [NAME, { ...FILE, ...more }] }], values: { name: "Acme", ...(files ? { contract: files } : {}) } }) },
} as const;
type Name = keyof typeof forms;

function form(name: Name, files?: unknown, props: object = {}, more: object = {}) {
  const { C, data, submit } = forms[name];
  const el = document.body.appendChild(document.createElement("div"));
  const sent = new Map<string, { progress(n: number): void; signal: AbortSignal; ok(): Promise<void>; fail(): Promise<void> }>();
  const onUpload = vi.fn((f: File, how: { progress(n: number): void; signal: AbortSignal }) => new Promise<{ id: string }>((ok, fail) => {
    sent.set(f.name, { ...how, ok: () => { ok({ id: `id-${f.name}` }); return tick(); }, fail: () => { fail(new Error("The connection was lost.")); return tick(); } });
  }));
  const onSubmit = vi.fn();
  const handle = (C as typeof FormApproval).mount(el, { data: data(files, more) as never, onUpload, onSubmit, size: "full", ...still, ...props });
  const q = <T extends HTMLElement = HTMLElement>(sel: string) => el.querySelector<T>(sel);
  return {
    el, handle, sent, onUpload, onSubmit, q,
    box: () => q('[data-field="contract"]')!,
    update: (next: unknown, m = {}) => handle.update({ data: data(next, m) as never }),
    add(...list: File[]) {
      const input = q<HTMLInputElement>("input[type=file]")!;
      Object.defineProperty(input, "files", { configurable: true, value: list });
      input.dispatchEvent(new Event("change", { bubbles: true }));
    },
    rows: () => [...el.querySelectorAll<HTMLElement>(".aui-drop__file")].map((r) => `${r.querySelector(".aui-drop__name")!.textContent}: ${r.dataset.status}`),
    error: () => q('[data-field="contract"] .aui-field__error')?.textContent,
    send() { for (let i = 0; i < 2 && !onSubmit.mock.calls.length; i++) { const b = q<HTMLButtonElement>(submit); if (b) click(b); } }, // the wizard: the step, then the review
  };
}

describe.each(Object.keys(forms) as Name[])("a file field in %s", (name) => {
  it("is valid data, and shows its name, what can be added and its hint", () => {
    const f = form(name);
    expect(validate(name, forms[name].data([ref]))).toEqual([]);
    expect(f.box().querySelector(".aui-field__label")!.textContent).toContain("Signed contract");
    expect(f.q(".aui-drop__hint")!.textContent).toBe("PDF, up to 20 MB each");
    expect(f.box().textContent).toContain("The last version");
    expect(f.q("[role=group].aui-drop")!.getAttribute("aria-label")).toBe("Signed contract");
  });

  it("a file goes to onUpload at once; the answer has its reference, name and size", async () => {
    const f = form(name);
    f.add(file("msa.pdf", 8000));
    expect(f.onUpload).toHaveBeenCalledTimes(1);
    await f.sent.get("msa.pdf")!.ok();
    expect(f.rows()).toEqual(["msa.pdf: done"]);
    f.send();
    expect(f.onSubmit.mock.calls[0]![0].values).toEqual({ name: "Acme", contract: [{ id: "id-msa.pdf", name: "msa.pdf", size: 8000 }] });
  });

  it("required and empty: it says so, with the focus on the drop area", () => {
    const f = form(name);
    f.send();
    expect(f.onSubmit).not.toHaveBeenCalled();
    expect(f.error()).toBe("Signed contract is required");
    expect(document.activeElement).toBe(f.q(".aui-drop__area"));
  });

  it("waits for a file on its way, and for one that failed; then it can be sent", async () => {
    const f = form(name);
    f.add(file("a.pdf"), file("b.pdf"));
    await f.sent.get("a.pdf")!.ok();
    f.send();
    expect(f.onSubmit).not.toHaveBeenCalled();
    expect(f.error()).toBe("Not every file is uploaded. Wait for it, try it again or remove it.");
    await f.sent.get("b.pdf")!.fail();
    expect(f.rows()).toEqual(["a.pdf: done", "b.pdf: failed"]);
    f.send();
    expect(f.onSubmit).not.toHaveBeenCalled();
    click(f.q(".aui-drop__btn--retry")!);
    await f.sent.get("b.pdf")!.ok();
    expect(f.error()).toBeUndefined();
    f.send();
    expect(f.onSubmit.mock.calls[0]![0].values.contract).toHaveLength(2);
  });

  it("a file that can't be used says why and doesn't hold the form", async () => {
    const f = form(name);
    f.add(file("clip.mov"), file("a.pdf"));
    await f.sent.get("a.pdf")!.ok();
    expect(f.box().textContent).toContain("This type can't be used. Add PDF.");
    f.send();
    expect(f.onSubmit.mock.calls[0]![0].values.contract.map((x: { name: string }) => x.name)).toEqual(["a.pdf"]);
  });

  it("starts with the app's files; a new list from the app shows, except where the user changed it", async () => {
    const f = form(name, [ref]);
    expect(f.rows()).toEqual(["msa.pdf: done"]);
    f.update([{ id: "file_8", name: "nda.pdf" }]);
    expect(f.rows()).toEqual(["nda.pdf: done"]);
    f.add(file("mine.pdf"));
    await f.sent.get("mine.pdf")!.ok();
    f.update([ref]);
    expect(f.rows()).toEqual(["nda.pdf: done", "mine.pdf: done"]);
  });

  it("the app's message for the field shows on it and goes once the user changes it", async () => {
    const f = form(name, [ref], { onSubmit: () => Promise.resolve({ status: "failed", fields: { contract: "The contract isn't signed" } }) });
    click(f.q(forms[name].submit)!);
    if (name === "Wizard") click(f.q(".aui-wizard__submit")!);
    await tick();
    const said = f.box().querySelector<HTMLElement>("[data-field-error]")!;
    expect([said.textContent, document.activeElement === said]).toEqual(["The contract isn't signed", true]);
    click(f.q(".aui-drop__btn--remove")!);
    expect(f.error() ?? "").not.toContain("isn't signed");
  });

  it("tells the agent the names and sizes, never an url, nor a name in a sentence; a flow event has only how many", async () => {
    const onTrack = vi.fn();
    const f = form(name, undefined, { onTrack });
    f.add(file("secret plan.pdf"));
    await f.sent.get("secret plan.pdf")!.ok();
    const s = f.handle.screen();
    expect(s.edited!.contract).toEqual({ from: [], to: [{ name: "secret plan.pdf", size: 1000 }] });
    expect(s.text).not.toContain("secret plan");
    f.send();
    const submitted = onTrack.mock.calls.map((c) => c[0]).find((x) => x.event === "submitted");
    expect(submitted.values.contract).toBe(1);
    await tick();
    const { selected } = f.handle.screen();
    expect((selected as Record<string, unknown>).contract).toEqual([{ name: "secret plan.pdf", size: 1000 }]);
  });

  it("the url of the app's own file is not told either", async () => {
    const f = form(name, [{ ...ref, url: "https://files.example/7?token=1" }]);
    f.send();
    await tick();
    expect(f.onSubmit.mock.calls[0]![0].values.contract[0].url).toBe("https://files.example/7?token=1");
    expect(JSON.stringify(f.handle.screen())).not.toContain("files.example");
  });

  it("removed from the page: what is on its way is aborted", () => {
    const f = form(name);
    f.add(file("a.pdf"));
    f.handle.destroy();
    expect(f.sent.get("a.pdf")!.signal.aborted).toBe(true);
  });

  it("wrong data never throws: files without an id are dropped", () => {
    for (const bad of ["x.pdf", 7, { id: "a" }, [null, 3, { name: "no id" }, { id: "ok" }]]) {
      const f = form(name, bad, {}, { accept: 4, maxSize: "big", maxFiles: -1 });
      expect(f.rows()).toEqual(Array.isArray(bad) ? ["ok: done"] : []);
    }
  });

  it("every word is a label", () => {
    const f = form(name, undefined, { labels: { fileDropOne: "Datei ablegen", fileBrowse: "oder auswählen", fileHint: "nur PDF" } }, { maxFiles: 1 });
    expect(f.q(".aui-drop__area")!.textContent).toBe("Datei ablegen oder auswählenNur PDF");
  });
});

describe("a file field, what is each form's own", () => {
  it("FormApproval in a chat: the agent's file is one line, which opens the field", () => {
    const f = form("FormApproval", [ref], { size: "compact" });
    const line = f.q('[data-row="contract"]')!;
    expect(line.textContent).toContain("msa.pdf");
    click(line);
    expect(f.rows()).toEqual(["msa.pdf: done"]);
  });

  it("FormApproval and Wizard: a cancel aborts what is on its way", () => {
    for (const [name, cancel] of [["FormApproval", ".aui-form__cancel"], ["Wizard", ".aui-wizard__close"]] as const) {
      const f = form(name);
      f.add(file("a.pdf"));
      click(f.q(cancel)!);
      expect(f.sent.get("a.pdf")!.signal.aborted).toBe(true);
    }
  });

  it("Wizard: the user goes on while a file uploads; the review says so, and only the last button waits", async () => {
    const f = form("Wizard");
    f.add(file("a.pdf"));
    click(f.q(".aui-wizard__next")!);
    const review = () => f.q(".aui-wizard__review")!.textContent;
    expect(f.q(".aui-wizard__submit"), "the review is open").not.toBeNull();
    expect(review()).toContain("Still uploading");
    click(f.q(".aui-wizard__back")!);
    click(f.q(".aui-wizard__next")!);
    expect([f.sent.get("a.pdf")!.signal.aborted, f.onUpload.mock.calls.length]).toEqual([false, 1]);
    click(f.q(".aui-wizard__submit")!);
    expect(f.onSubmit).not.toHaveBeenCalled();
    expect(f.error()).toBe("Not every file is uploaded. Wait for it, try it again or remove it.");
    await f.sent.get("a.pdf")!.ok();
    click(f.q(".aui-wizard__next")!);
    expect(review()).toContain("a.pdf");
    click(f.q(".aui-wizard__submit")!);
    expect(f.onSubmit).toHaveBeenCalledTimes(1);
  });

  it("Wizard: the review and the receipt have the file's name", async () => {
    const f = form("Wizard", [ref], {});
    click(f.q(".aui-wizard__next")!);
    expect(f.q(".aui-wizard__review")!.textContent).toContain("msa.pdf");
    click(f.q(".aui-wizard__submit")!);
    await tick();
    expect(f.el.textContent).toContain("msa.pdf");
  });

  it("FormCanvas: hands over the references, and keeps an upload while it has no room", async () => {
    const onDataChange = vi.fn();
    const f = form("FormCanvas", undefined, { onDataChange });
    f.add(file("a.pdf"));
    f.handle.update({ size: "compact" });
    expect(f.el.textContent).toBe("New vendorOpen on a computer");
    expect(f.sent.get("a.pdf")!.signal.aborted).toBe(false);
    await f.sent.get("a.pdf")!.ok();
    f.handle.update({ size: "full" });
    expect(f.rows()).toEqual(["a.pdf: done"]);
    f.send();
    expect(onDataChange.mock.calls[0]![0].data.values).toEqual({ name: "Acme", contract: [{ id: "id-a.pdf", name: "a.pdf", size: 1000 }] });
  });
});

describe("the app's onUpload knows which field a file is for", () => {
  it.each(Object.keys(forms) as Name[])("%s: how.field is the field's id", (name) => {
    const f = form(name);
    f.add(file("msa.pdf"));
    expect(f.onUpload.mock.calls[0]![1]).toMatchObject({ field: "contract" });
  });
  it("FileUpload asks for one thing only: no field", () => {
    const onUpload = vi.fn(() => ({ id: "f" })), el = document.body.appendChild(document.createElement("div"));
    FileUpload.mount(el, { data: { title: "Files" }, onUpload, ...still });
    const input = el.querySelector<HTMLInputElement>("input[type=file]")!;
    Object.defineProperty(input, "files", { configurable: true, value: [file("a.pdf")] });
    input.dispatchEvent(new Event("change", { bubbles: true }));
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect("field" in (onUpload.mock.calls as unknown as [File, object][])[0]![1]).toBe(false);
  });
});
