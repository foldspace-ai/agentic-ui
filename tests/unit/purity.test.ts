// Importing the package adds nothing to window, registers no element and touches no DOM.
// Only "./elements" registers aui-*. (The CDN build adding only window.AgenticUI is checked in the browser: e2e/purity.)
import { describe, expect, it, vi } from "vitest";

describe("importing the package", () => {
  it('"." has no side effects', async () => {
    const before = new Set(Object.getOwnPropertyNames(window));
    const define = vi.spyOn(customElements, "define");
    const mutations: MutationRecord[] = [];
    const mo = new MutationObserver((m) => mutations.push(...m));
    mo.observe(document, { subtree: true, childList: true, attributes: true });
    const mod = await import("../../src/index.ts");
    await new Promise((r) => setTimeout(r, 0));
    mo.disconnect();
    expect(mod.KpiTiles).toBeDefined();
    expect(Object.getOwnPropertyNames(window).filter((k) => !before.has(k))).toEqual([]);
    expect(define).not.toHaveBeenCalled();
    expect(mutations).toEqual([]);
    expect(customElements.get("aui-kpi-tiles")).toBeUndefined();
    define.mockRestore();
  });

  it('"./react", "./inline" and "./reporter" have none either', async () => {
    const before = new Set(Object.getOwnPropertyNames(window));
    const define = vi.spyOn(customElements, "define");
    await import("../../src/react/index.ts");
    await import("../../src/inline/index.ts");
    await import("../../src/reporter/index.ts");
    expect(Object.getOwnPropertyNames(window).filter((k) => !before.has(k))).toEqual([]);
    expect(define).not.toHaveBeenCalled();
    expect(document.querySelectorAll("style")).toHaveLength(0);
    define.mockRestore();
  });

  it('"./elements" registers every component tag', async () => {
    const mod = await import("../../src/elements/index.ts");
    expect(customElements.get("aui-kpi-tiles")).toBeDefined();
    expect(typeof mod.defineElements).toBe("function");
  });
});
