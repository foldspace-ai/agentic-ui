// FileDrop: where files are dropped, browsed or pasted, and the row of each one. It hands over files; what may be added,
// and the upload, are the component's.
import { describe, expect, it, vi } from "vitest";
import { patch } from "../../src/core/dom.ts";
import { FileDrop, type FileDropProps, type FileRow } from "../../src/primitives/FileDrop.ts";
import { click } from "./helpers.ts";

const PHOTO = new File(["12345"], "site-photo-1.png", { type: "image/png" });
const show = (props: Partial<FileDropProps> = {}) => {
  const box = document.body.appendChild(document.createElement("div"));
  const onFiles = vi.fn();
  const draw = (more: Partial<FileDropProps> = {}) => patch(box, FileDrop({ label: "Files for the report", onFiles, locale: "en-US", ...props, ...more }));
  draw();
  const row = (id: string) => box.querySelector<HTMLElement>(`[data-file="${id}"]`)!;
  return { box, draw, onFiles, row, root: box.firstElementChild as HTMLElement, area: () => box.querySelector<HTMLButtonElement>(".aui-drop__area")!, input: () => box.querySelector<HTMLInputElement>("input[type=file]")! };
};
/** jsdom has no DataTransfer: an event with the same members. */
const carry = (type: string, files: File[], { types = ["Files"], folders = 0, relatedTarget = null as EventTarget | null } = {}) => {
  const e = new Event(type, { bubbles: true, cancelable: true });
  const items = [...files.map((f) => ({ kind: "file", getAsFile: () => f, webkitGetAsEntry: () => ({ isDirectory: false }) })),
    ...Array.from({ length: folders }, () => ({ kind: "file", getAsFile: () => new File([], "folder"), webkitGetAsEntry: () => ({ isDirectory: true }) }))];
  const data = { types, files, items, dropEffect: "none" };
  Object.assign(e, { [type === "paste" ? "clipboardData" : "dataTransfer"]: data, relatedTarget });
  return { e, data };
};
const text = (el: Element) => el.textContent!.replace(/\s+/g, " ").trim();

const FILES: FileRow[] = [
  { id: "a", name: "site-photo-1.png", size: 2_100_000, status: "done" },
  { id: "b", name: "inspection.pdf", size: 8_400_000, status: "uploading", progress: 0.64 },
  { id: "c", name: "walkthrough.mov", size: 90_000_000, status: "failed", note: "Videos can't be read. Add a photo or a PDF instead." },
  { id: "d", name: "README", size: 980 },
];

describe("FileDrop, the area", () => {
  it("is a button in a named group, described by what may be added", () => {
    const { root, area, input } = show({ hint: "PDF, PNG or CSV, up to 20 MB each", accept: ".pdf,.png" });
    expect([root.getAttribute("role"), root.getAttribute("aria-label")]).toEqual(["group", "Files for the report"]);
    expect(area().tagName).toBe("BUTTON");
    expect(text(area().querySelector(".aui-drop__text")!)).toBe("Drop files here or browse");
    expect(area().querySelector("small")!.textContent).toBe("PDF, PNG or CSV, up to 20 MB each");
    expect([input().accept, input().multiple, input().hidden]).toEqual([".pdf,.png", true, true]);
  });

  it("opens the file picker, hands over what was picked, and the same file can be picked again", () => {
    const { area, input, onFiles } = show();
    const opened = vi.spyOn(input(), "click").mockImplementation(() => {});
    click(area());
    expect(opened).toHaveBeenCalledOnce();
    Object.defineProperty(input(), "files", { configurable: true, value: [PHOTO] });
    const emptied = vi.fn();
    Object.defineProperty(input(), "value", { configurable: true, get: () => "C:\\fakepath\\site-photo-1.png", set: emptied });
    input().dispatchEvent(new Event("change", { bubbles: true }));
    expect(onFiles.mock.calls).toEqual([[[PHOTO], { from: "browse", folders: 0 }]]);
    expect(emptied).toHaveBeenCalledWith("");
  });

  it("takes a drop anywhere on it, and shows where it would land", () => {
    const { root, area, onFiles } = show({ files: FILES });
    const over = carry("dragover", [PHOTO]);
    area().dispatchEvent(over.e);
    expect([over.e.defaultPrevented, over.data.dropEffect, root.hasAttribute("data-over")]).toEqual([true, "copy", true]);
    root.dispatchEvent(carry("dragleave", [], { relatedTarget: area() }).e); // to something inside it
    expect(root.hasAttribute("data-over")).toBe(true);
    root.dispatchEvent(carry("dragleave", []).e);
    expect(root.hasAttribute("data-over")).toBe(false);
    area().dispatchEvent(carry("dragover", [PHOTO]).e);
    const drop = carry("drop", [PHOTO], { folders: 1 });
    root.querySelector("li")!.dispatchEvent(drop.e);
    expect([drop.e.defaultPrevented, root.hasAttribute("data-over")]).toEqual([true, false]);
    expect(onFiles.mock.calls).toEqual([[[PHOTO], { from: "drop", folders: 1 }]]);
  });

  it("a dropped folder gives the files in it, also in its folders, without hidden ones; and says how many came from folders", async () => {
    const { onFiles, root } = show();
    const leaf = (f: File) => ({ isFile: true, isDirectory: false, name: f.name, file: (ok: (f: File) => void) => ok(f) });
    const dir = (name: string, ...inside: object[]) => {
      let read = false;
      return { isFile: false, isDirectory: true, name, createReader: () => ({ readEntries: (ok: (e: object[]) => void) => { ok(read ? [] : inside); read = true; } }) };
    };
    const hidden = new File(["x"], ".DS_Store"), deep = new File(["x"], "deep.png");
    const e = new Event("drop", { bubbles: true, cancelable: true });
    Object.defineProperty(e, "dataTransfer", { value: { types: ["Files"], files: [], items: [
      { kind: "file", getAsFile: () => PHOTO, webkitGetAsEntry: () => leaf(PHOTO) },
      { kind: "file", getAsFile: () => null, webkitGetAsEntry: () => dir("shots", leaf(hidden), dir("more", leaf(deep))) },
    ] } });
    root.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    await new Promise((r) => setTimeout(r, 0));
    expect(onFiles.mock.calls).toEqual([[[PHOTO, deep], { from: "drop", folders: 1, folderFiles: 1 }]]);
  });

  it("text dragged over it, or pasted, is not a file: it is left alone", () => {
    const { area, onFiles, root } = show();
    for (const type of ["dragover", "drop", "paste"]) {
      const { e } = carry(type, [], { types: ["text/plain"] });
      area().dispatchEvent(e);
      expect(e.defaultPrevented, type).toBe(false);
    }
    expect([onFiles.mock.calls.length, root.hasAttribute("data-over")]).toEqual([0, false]);
  });

  it("takes a pasted picture", () => {
    const { area, onFiles } = show();
    const { e } = carry("paste", [PHOTO]);
    area().dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(onFiles.mock.calls).toEqual([[[PHOTO], { from: "paste", folders: 0 }]]);
  });

  it("one file only: of several dropped, all are handed over, so the component can say why one is left out", () => {
    const { input, area, onFiles } = show({ multiple: false });
    expect(input().multiple).toBe(false);
    expect(text(area())).toBe("Drop a file here or browse");
    area().dispatchEvent(carry("drop", [PHOTO, PHOTO]).e);
    expect(onFiles.mock.calls[0]![0]).toHaveLength(2);
  });

  it("off: nothing is taken, and a dropped file doesn't replace the page", () => {
    const { area, onFiles } = show({ disabled: true });
    expect(area().disabled).toBe(true);
    const drop = carry("drop", [PHOTO]);
    area().parentElement!.dispatchEvent(drop.e);
    expect([drop.e.defaultPrevented, onFiles.mock.calls.length]).toEqual([true, 0]);
  });

  it("is one line high once there are files, and gone when no more fit", () => {
    const { box, draw, area } = show({ files: FILES });
    expect(area().hasAttribute("data-small")).toBe(true);
    draw({ files: [] });
    expect(area().hasAttribute("data-small")).toBe(false);
    draw({ full: true });
    expect(box.querySelector(".aui-drop__area")).toBeNull();
    expect(box.querySelectorAll("li")).toHaveLength(4);
  });

  it("shows an error and ties it to the button and the field", () => {
    const { area, input, root } = show({ error: "Add at least one file.", hint: "PDF" });
    expect(input().getAttribute("aria-invalid")).toBe("true");
    expect(root.querySelector(`#${area().getAttribute("aria-describedby")}`)!.textContent).toBe("Add at least one file.");
  });
});

describe("FileDrop, the rows", () => {
  it("each file says what it is, how big and how far", () => {
    const { row } = show({ files: FILES });
    expect(text(row("a").querySelector("small")!)).toBe("2.1 MB");
    expect(row("a").querySelector(".aui-drop__ready")!.textContent).toBe("Ready");
    expect(text(row("b").querySelector("small")!)).toBe("5.4 of 8.4 MB");
    const bar = row("b").querySelector("[role=progressbar]")!;
    expect([bar.getAttribute("aria-label"), bar.getAttribute("aria-valuenow"), bar.getAttribute("aria-valuetext")]).toEqual(["inspection.pdf", "64", "64%"]);
    expect(text(row("c").querySelector("small")!)).toBe("Videos can't be read. Add a photo or a PDF instead.");
    expect(text(row("d").querySelector("small")!)).toBe("980 B");
    expect(["a", "b", "c", "d"].map((id) => row(id).querySelector(".aui-drop__kind")!.textContent)).toEqual(["PNG", "PDF", "MOV", ""]);
    expect(row("a").querySelector(".aui-drop__name")!.getAttribute("title")).toBe("site-photo-1.png");
  });

  it("remove, cancel and try again name their file", () => {
    const onRemove = vi.fn(), onRetry = vi.fn();
    const { row } = show({ files: FILES, onRemove, onRetry });
    const names = (id: string) => [...row(id).querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
    expect(names("a")).toEqual(["Remove site-photo-1.png"]);
    expect(names("b")).toEqual(["Cancel inspection.pdf"]);
    expect(names("c")).toEqual(["Try walkthrough.mov again", "Remove walkthrough.mov"]);
    click(row("c").querySelectorAll("button")[0]);
    click(row("b").querySelector("button"));
    expect([onRetry.mock.calls, onRemove.mock.calls]).toEqual([[["c"]], [["b"]]]);
  });

  it("without the callbacks there are no buttons; a file that can't be tried again has none for it", () => {
    expect(show({ files: FILES }).row("a").querySelector("button")).toBeNull();
    const { row } = show({ files: [{ ...FILES[2]!, retry: false }], onRetry() {}, onRemove() {} });
    expect(row("c").querySelectorAll("button")).toHaveLength(1);
  });

  it("a row keeps its place in the page while its upload goes on", () => {
    const { row, draw } = show({ files: FILES, onRemove() {} });
    const before = row("b"), button = before.querySelector("button")!;
    button.focus();
    draw({ files: FILES.slice(1).map((f) => (f.id === "b" ? { ...f, progress: 0.9 } : f)) });
    expect(row("b")).toBe(before);
    expect(document.activeElement).toBe(button);
    expect(before.querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe("90");
  });

  it("bad sizes and progress never throw", () => {
    const { row } = show({ files: [{ id: "x", name: "x.pdf", size: Number.NaN, status: "uploading", progress: 7 }, { id: "y", name: "y.pdf", size: -1, status: "nope" as never }], locale: "not a locale" });
    expect(row("x").querySelector("[role=progressbar]")!.getAttribute("aria-valuenow")).toBe("100");
    expect(text(row("x").querySelector("small")!)).toBe("100%");
    expect(text(row("y").querySelector("small")!)).toBe("");
  });

  it("takes its words from labels", () => {
    const { area, row } = show({ files: FILES, onRemove() {}, labels: { drop: "Dateien hier ablegen", browse: "oder auswählen", remove: "{name} entfernen", ready: "Fertig" } });
    expect(text(area())).toBe("Dateien hier ablegen oder auswählen");
    expect(row("a").querySelector("button")!.getAttribute("aria-label")).toBe("site-photo-1.png entfernen");
    expect(row("a").querySelector(".aui-drop__ready")!.textContent).toBe("Fertig");
  });
});
