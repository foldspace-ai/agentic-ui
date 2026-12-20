// @vitest-environment node
// Every entry imports in Node with no DOM at all.
import { describe, expect, it } from "vitest";

describe("import with no DOM", () => {
  it("has no document or customElements here", () => {
    expect(typeof document).toBe("undefined");
    expect(typeof customElements).toBe("undefined");
  });

  it('".", "./react", "./inline", "./reporter", "./testing" and "./elements" import without throwing', async () => {
    await expect(import("../../src/index.ts")).resolves.toBeDefined();
    await expect(import("../../src/react/index.ts")).resolves.toBeDefined();
    await expect(import("../../src/inline/index.ts")).resolves.toBeDefined();
    await expect(import("../../src/reporter/index.ts")).resolves.toBeDefined();
    await expect(import("../../src/testing/index.ts")).resolves.toBeDefined();
    await expect(import("../../src/elements/index.ts")).resolves.toBeDefined(); // no registry: does nothing
  });

  it("validate works on the server", async () => {
    const { validate } = await import("../../src/index.ts");
    expect(validate("KpiTiles", { title: "x", metrics: [{ label: "a", value: 1 }] })).toEqual([]);
  });
});
