// <aui-kpi-tiles>: properties, JSON attributes, events, property upgrade, guarded define, moves.
import { describe, expect, it, vi } from "vitest";
import { fixtures } from "../../src/components/kpi-tiles/fixtures.ts";
import { captureWarnings, tick } from "./helpers.ts";

const data = () => structuredClone(fixtures.default);

describe("elements", () => {
  it("a property set before the element is defined is not lost", async () => {
    const early = document.createElement("aui-kpi-tiles") as HTMLElement & { data?: unknown };
    early.data = data();
    document.body.append(early);
    const { defineElements } = await import("../../src/elements/index.ts");
    defineElements();
    expect(customElements.get("aui-kpi-tiles")).toBeDefined();
    expect(early.querySelector(".aui-kpi__title")?.textContent).toBe("Pipeline this quarter");
  });

  it("renders from JSON attributes (kebab-case), and attribute changes update it", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-kpi-tiles");
    el.setAttribute("data", JSON.stringify(data()));
    el.setAttribute("theme", JSON.stringify({ mode: "dark", primary: "#7c3aed" }));
    el.setAttribute("labels", JSON.stringify({ tile: "{label} is {value}" }));
    el.setAttribute("class-names", JSON.stringify({ title: "my-title" }));
    el.setAttribute("locale", "en-US");
    document.body.append(el);
    const root = el.querySelector<HTMLElement>(".aui-kpi")!;
    expect(root.getAttribute("data-aui-mode")).toBe("dark");
    expect(el.querySelector(".aui-kpi__title.my-title")).not.toBeNull();
    expect(el.querySelector(".aui-kpi__tile")!.getAttribute("aria-label")).toBe("Open pipeline is $1,284,000");
    el.setAttribute("state", "loading");
    expect(root.getAttribute("data-state")).toBe("loading");
    el.setAttribute("state", JSON.stringify({ kind: "empty", title: "Nothing yet" }));
    expect(el.textContent).toContain("Nothing yet");
  });

  it("the theme attribute takes the exact dark colors", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-kpi-tiles");
    el.setAttribute("theme", JSON.stringify({ mode: "dark", paper: "#ffffff", dark: { paper: "#000000" } }));
    el.setAttribute("data", JSON.stringify(data()));
    document.body.append(el);
    const root = el.querySelector<HTMLElement>(".aui-kpi")!;
    expect(root.style.getPropertyValue("--aui-paper")).toBe("#000000");
    el.setAttribute("theme", JSON.stringify({ mode: "dark", paper: "#ffffff", dark: { paper: "#111111" } }));
    expect(root.style.getPropertyValue("--aui-paper")).toBe("#111111");
  });

  it("a bad JSON attribute is a dev warning, not an error", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-kpi-tiles");
    const warnings = await captureWarnings(() => {
      el.setAttribute("data", "{nope");
      document.body.append(el);
    });
    expect(warnings.some((w) => w.includes("aui-kpi-tiles") && w.includes("data"))).toBe(true);
  });

  it("callbacks become DOM events with the same detail; the element is the handle", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-kpi-tiles") as HTMLElement & { data?: unknown; update(p: object): void };
    const ready = vi.fn();
    const link = vi.fn((e: Event) => e.preventDefault());
    el.addEventListener("aui-ready", ready);
    el.addEventListener("aui-link-click", link);
    el.data = data();
    document.body.append(el);
    await tick();
    expect(ready).toHaveBeenCalledTimes(1);
    const a = el.querySelector("a")!;
    const click = new MouseEvent("click", { bubbles: true, cancelable: true });
    a.dispatchEvent(click);
    expect(link).toHaveBeenCalledTimes(1);
    expect((link.mock.calls[0]![0] as CustomEvent).detail).toEqual({ href: "/reports/pipeline" });
    expect(click.defaultPrevented).toBe(true);
    el.update({ data: { ...data(), title: "Updated" } });
    expect(el.querySelector(".aui-kpi__title")!.textContent).toBe("Updated");
  });

  it("moving the element does not destroy it; removing it does, one microtask later", async () => {
    await import("../../src/elements/index.ts");
    const el = document.createElement("aui-kpi-tiles") as HTMLElement & { data?: unknown };
    el.data = data();
    const a = document.createElement("div");
    const b = document.createElement("div");
    document.body.append(a, b);
    a.append(el);
    const root = el.querySelector(".aui-kpi");
    b.append(el); // a move: disconnect + connect in the same task
    await tick();
    expect(el.querySelector(".aui-kpi")).toBe(root);
    el.remove();
    await tick();
    expect(el.querySelector(".aui-kpi")).toBeNull();
    b.append(el); // back again: mounts fresh
    expect(el.querySelector(".aui-kpi__title")!.textContent).toBe("Pipeline this quarter");
  });

  it("defining twice (a second copy of the library) is skipped with one warning, no error", async () => {
    const { defineElements } = await import("../../src/elements/index.ts");
    const warnings = await captureWarnings(() => {
      expect(() => defineElements()).not.toThrow();
    });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain("aui-kpi-tiles");
  });
});
