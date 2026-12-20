// Two copies of the library on one page never hand out the same id (labels, aria references and SVG gradient
// ids would point into the other copy's component).
import { describe, expect, it, vi } from "vitest";

describe("uid", () => {
  it("two copies of the module (two versions on one page) share the page's sequence", async () => {
    const a = await import("../../src/core/ids.ts");
    vi.resetModules();
    const b = await import("../../src/core/ids.ts"); // a fresh copy after resetModules
    expect(a.uid).not.toBe(b.uid); // really two copies
    const ids = [a.uid("aui-confirm"), b.uid("aui-confirm"), a.uid("aui-confirm"), b.uid("aui-confirm")];
    expect(new Set(ids).size).toBe(4);
  });

  it("is deterministic per document: the sequence counts up, so snapshots stay stable", async () => {
    const { uid } = await import("../../src/core/ids.ts");
    const first = Number.parseInt(uid("x").slice(2), 36);
    expect(uid("x")).toBe(`x-${(first + 1).toString(36)}`);
  });
});
