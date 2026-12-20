// The upload logic behind FileUpload and the form field type "file": checks, real progress, cancel, retry, references only.
import { describe, expect, it, vi } from "vitest";
import { acceptText, createUploads, fits, formatSize, uploadHint, uploadRows, UPLOAD_LABELS, type OnUpload, type UploadOptions } from "../../src/primitives/upload.ts";

const file = (name: string, size = 10, type = "", at = 1) => {
  const f = new File(["x"], name, { type, lastModified: at });
  Object.defineProperty(f, "size", { value: size });
  return f;
};
const tick = () => new Promise((r) => setTimeout(r));

/** Uploads that the test finishes by hand. */
const start = (options: Partial<UploadOptions> = {}, first?: Parameters<typeof createUploads>[2]) => {
  const sent: { name: string; progress(n: number): void; signal: AbortSignal; ok(ref?: unknown): void; fail(e?: unknown): void }[] = [];
  const onUpload = vi.fn<OnUpload>((f, { progress, signal }) => new Promise((ok, fail) => { sent.push({ name: f.name, progress, signal, ok: ok as never, fail }); }));
  const onChange = vi.fn();
  let now: UploadOptions = { onUpload, ...options };
  const up = createUploads(() => now, onChange, first);
  return {
    up, sent, onUpload, onChange,
    set: (more: Partial<UploadOptions>) => { now = { ...now, ...more }; },
    of: (name: string) => sent.filter((s) => s.name === name).at(-1)!,
    id: (name: string) => up.items().find((i) => i.name === name)!.id,
    now: () => up.items().map((i) => [i.name, i.status, i.problem].filter(Boolean).join(" ")),
  };
};

describe("which files fit", () => {
  it.each([
    [".pdf,.png", "plan.PDF", "", true], [".pdf", "plan.pdf.exe", "", false], ["image/*", "a.png", "image/png", true], ["image/*", "a.mov", "video/quicktime", false],
    ["application/pdf", "a", "application/pdf", true], [" .csv , image/* ", "a.csv", "text/csv", true], ["", "a.mov", "", true], [undefined, "a.mov", "", true], ["*/*", "a.mov", "", true], [5, "a.mov", "", true],
    // A computer without the program for it gives no type, and Windows calls a CSV an Excel file.
    ["text/csv", "a.csv", "application/vnd.ms-excel", true], ["image/*", "photo.HEIC", "", true], ["text/csv", "a.csv", "", true], ["application/pdf", "a.bin", "", false],
  ])("accept %j, %s (%s): %s", (accept, name, type, expected) => {
    expect(fits(accept as string, { name, type })).toBe(expected);
  });
});

describe("the files of one upload", () => {
  it("a good file goes up, reports its real progress, and leaves only a reference", async () => {
    const { up, sent, onUpload, onChange } = start();
    const pdf = file("plan.pdf", 1000, "application/pdf");
    up.add([pdf]);
    expect(onUpload.mock.calls[0]![0]).toBe(pdf);
    expect(up.items()).toEqual([{ id: expect.any(String), name: "plan.pdf", size: 1000, status: "uploading" }]);
    expect([up.busy(), up.files()]).toEqual([true, []]);
    sent[0]!.progress(0.4);
    expect(up.items()[0]!.progress).toBe(0.4);
    sent[0]!.progress(7); sent[0]!.progress(NaN); sent[0]!.progress("x" as never);
    expect(up.items()[0]!.progress).toBe(1);
    sent[0]!.ok({ id: "f_1", url: "https://example.com/f_1", secret: "no", file: pdf });
    await tick();
    expect(up.items()[0]).toMatchObject({ name: "plan.pdf", status: "done" });
    expect([up.busy(), up.files()]).toEqual([false, [{ id: "f_1", url: "https://example.com/f_1", name: "plan.pdf", size: 1000 }]]);
    expect(JSON.stringify(up.files())).not.toContain("secret");
    const calls = onChange.mock.calls.length;
    sent[0]!.progress(0.1);
    expect(onChange.mock.calls.length).toBe(calls);
  });

  it("each file that can't be used has its own reason; the good ones go up", () => {
    const { up, now, onUpload } = start({ accept: ".pdf,image/*", maxSize: 100, maxFiles: 2 });
    up.add([file("clip.mov", 10, "video/quicktime"), file("big.pdf", 101), file("none.pdf", 0), file("a.pdf"), file("a.pdf"), file("b.png", 10, "image/png"), file("c.pdf")]);
    expect(now()).toEqual(["clip.mov failed type", "big.pdf failed size", "none.pdf failed empty", "a.pdf uploading", "a.pdf failed duplicate", "b.png uploading", "c.pdf failed count"]);
    expect([onUpload.mock.calls.map(([f]) => f.name), up.full()]).toEqual([["a.pdf", "b.png"], true]);
  });

  it("the same name with another content is another file; one that can't be used is said once", () => {
    const { up, now } = start({ accept: ".pdf" });
    up.add([file("a.pdf", 10, "", 1), file("a.pdf", 12, "", 2), file("x.mov"), file("x.mov")]);
    up.add([file("x.mov")]);
    expect(now()).toEqual(["a.pdf uploading", "a.pdf uploading", "x.mov failed type"]);
  });

  it("three at a time, the others wait their turn", async () => {
    const { up, now, sent } = start();
    up.add(["1", "2", "3", "4", "5"].map((n) => file(n)));
    expect(now()).toEqual(["1 uploading", "2 uploading", "3 uploading", "4 waiting", "5 waiting"]);
    sent[1]!.fail(new Error("no"));
    await tick();
    expect(now()).toEqual(["1 uploading", "2 failed failed", "3 uploading", "4 uploading", "5 waiting"]);
    expect(up.busy()).toBe(true);
  });

  it("cancelling one aborts its request and takes it out; the others go on", async () => {
    const { up, now, of, id } = start();
    up.add([file("a"), file("b")]);
    of("a").progress(0.5);
    up.remove(id("a"));
    expect([of("a").signal.aborted, of("b").signal.aborted, now()]).toEqual([true, false, ["b uploading"]]);
    of("a").fail(new DOMException("Aborted", "AbortError"));
    of("b").ok({ id: "2" });
    await tick();
    expect(now()).toEqual(["b done"]);
  });

  it("cancelling all stops what is on its way and keeps what is there", async () => {
    const { up, now, of, sent } = start({ accept: undefined });
    up.add(["a", "b", "c", "d"].map((n) => file(n)));
    of("a").ok({ id: "1" });
    await tick();
    up.cancelAll();
    expect([now(), sent.map((s) => s.signal.aborted), up.busy()]).toEqual([["a done"], [false, true, true, true], false]);
  });

  it("one that failed keeps its reason and can be tried again: a new request, from the start", async () => {
    const { up, now, of, id, sent } = start();
    up.add([file("a"), file("b")]);
    of("a").progress(0.7);
    of("a").fail(new Error("The connection was lost."));
    await tick();
    expect(up.items()[0]).toMatchObject({ status: "failed", problem: "failed", message: "The connection was lost." });
    expect(up.items()[0]!.progress).toBeUndefined();
    const old = of("a");
    up.retry(id("a"));
    expect([now(), sent.length, up.items()[0]!.message]).toEqual([["a uploading", "b uploading"], 3, undefined]);
    old.progress(0.9); // the first try is over: nothing it says counts
    expect(up.items()[0]!.progress).toBeUndefined();
    of("a").ok({ id: "1" });
    await tick();
    expect(up.files()).toEqual([{ id: "1", name: "a", size: 10 }]);
  });

  it("a failed file that comes in again is the second try, not a duplicate", async () => {
    const { up, now, of, sent } = start();
    up.add([file("a")]);
    of("a").fail();
    await tick();
    up.add([file("a")]);
    expect([now(), sent.length]).toEqual([["a uploading"], 2]);
  });

  it("one too many can go up once there is room; a wrong type never can", () => {
    const { up, now, id, set } = start({ maxFiles: 1, accept: ".pdf" });
    up.add([file("a.pdf"), file("b.pdf"), file("x.mov")]);
    const retry = () => up.items().map((i) => up.canRetry(i));
    expect(retry()).toEqual([false, false, false]);
    up.retry(id("b.pdf")); up.retry(id("x.mov"));
    expect(now()).toEqual(["a.pdf uploading", "b.pdf failed count", "x.mov failed type"]);
    up.remove(id("a.pdf"));
    expect(retry()).toEqual([true, false]);
    up.retry(id("b.pdf"));
    expect(now()).toEqual(["b.pdf uploading", "x.mov failed type"]);
    set({ maxFiles: 5 });
    expect(up.full()).toBe(false);
  });

  it("an answer without an id, a throw and a missing onUpload are failures, never a silent success", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    for (const onUpload of [async () => ({}), async () => undefined, () => { throw new Error("no"); }, undefined, async () => ({ id: "" })]) {
      const { up, now } = start({ onUpload: onUpload as never });
      up.add([file("a")]);
      await tick();
      expect([now(), up.files()]).toEqual([["a failed failed"], []]);
    }
    expect(warn.mock.calls.flat().join()).toContain("onUpload");
    warn.mockRestore();
    const { up } = start({ onUpload: async () => ({ id: 7 }) as never });
    up.add([file("a")]);
    await tick();
    expect(up.files()[0]!.id).toBe("7");
  });

  it("starts with the files that are already there, which count", () => {
    const { up, now } = start({ maxFiles: 2 }, [{ id: "f_1", name: "old.pdf", size: 5, url: "https://example.com/1" }, null, { name: "no id" }] as never);
    expect([now(), up.files()]).toEqual([["old.pdf done"], [{ id: "f_1", name: "old.pdf", size: 5, url: "https://example.com/1" }]]);
    up.add([file("a"), file("b")]);
    expect(now()).toEqual(["old.pdf done", "a uploading", "b failed count"]);
  });

  it("stopped, it aborts everything and says nothing more", async () => {
    const { up, sent, onChange } = start();
    up.add([file("a"), file("b")]);
    const calls = onChange.mock.calls.length;
    up.stop();
    sent[0]!.ok({ id: "1" });
    await tick();
    expect([sent.every((s) => s.signal.aborted), onChange.mock.calls.length]).toEqual([true, calls]);
  });

  it("what it hands out is a copy, without the file", () => {
    const { up } = start();
    up.add([file("a")]);
    up.items()[0]!.name = "changed";
    expect([up.items()[0]!.name, Object.values(up.items()[0]!).some((v) => v instanceof Blob)]).toEqual(["a", false]);
  });
});

describe("in words", () => {
  const word = (key: string, values: Record<string, unknown> = {}) => { const l = (UPLOAD_LABELS as any)[key]; return typeof l === "function" ? l(values) : l.replace(/\{(\w+)\}/g, (_: string, k: string) => values[k]); };

  it("sizes as a person reads them", () => {
    expect([0, 980, 2_100_000, 20_000_000, 1_500_000_000].map((n) => formatSize(n, "en-US"))).toEqual(["0 B", "980 B", "2.1 MB", "20 MB", "1.5 GB"]);
    expect(formatSize(2_100_000, "de-DE").replace(/\u00a0/g, " ")).toBe("2,1 MB");
  });

  it("what may be added", () => {
    expect(acceptText(".pdf,.png,text/csv", word as never, "en-US")).toBe("PDF, PNG, or CSV");
    expect(acceptText("image/*,.pdf,application/pdf", word as never, "en-US")).toBe("images or PDF");
    expect(uploadHint({ accept: "image/*", maxSize: 5_000_000, maxFiles: 1 }, word as never, "en-US")).toBe("Images, up to 5 MB");
    expect(acceptText("", word as never, "en-US")).toBe("");
    expect(acceptText("application/x-cad,*/*", word as never, "en-US")).toBe("application/x-cad");
    expect(uploadHint({ accept: ".pdf,.png,.csv", maxSize: 20_000_000 }, word as never, "en-US")).toBe("PDF, PNG, or CSV, up to 20 MB each");
    expect(uploadHint({ maxSize: 20_000_000 }, word as never, "en-US")).toBe("Up to 20 MB each");
    expect(uploadHint({ accept: ".pdf" }, word as never, "en-US")).toBe("PDF");
    expect(uploadHint({}, word as never, "en-US")).toBe("");
  });

  it("a row for FileDrop per file, with one clear reason", async () => {
    const rules = { accept: ".pdf", maxSize: 1_000_000, maxFiles: 2 };
    const { up, of } = start(rules);
    up.add([file("clip.mov"), file("big.pdf", 30_000_000), file("none.pdf", 0), file("a.pdf"), file("a.pdf"), file("b.pdf"), file("c.pdf")]);
    of("a.pdf").fail(new Error("The connection was lost."));
    of("b.pdf").fail();
    await tick();
    expect(uploadRows(up, rules, word as never, "en-US").map((r) => [r.name, r.note, r.retry])).toEqual([
      ["clip.mov", "This type can't be used. Add PDF.", false], ["big.pdf", "30 MB is too large. The most is 1 MB.", false], ["none.pdf", "This file is empty.", false],
      ["a.pdf", "The connection was lost.", true], ["a.pdf", "Already added.", false], ["b.pdf", "The upload stopped.", true], ["c.pdf", "Only 2 files can be added.", false],
    ]);
  });
});
