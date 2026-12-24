// The React wrapper in React 18 and React 19 (this file runs in both projects), StrictMode on.
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { KpiTiles, ThemeProvider } from "../../src/react/index.ts";
import { fixtures } from "../../src/components/kpi-tiles/fixtures.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const expected = process.env.REACT_VERSION ?? "19";
const data = () => structuredClone(fixtures.default);
const e = React.createElement;

let logs: string[] = [];
const spies = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
for (const s of spies) s.mockImplementation((...args: unknown[]) => { logs.push(args.map(String).join(" ")); });
afterEach(() => { logs = []; });

function render(node: React.ReactNode) {
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  act(() => root.render(e(React.StrictMode, null, node)));
  return { container, root };
}

describe(`React ${expected}`, () => {
  it("runs the React version this project is for", () => {
    expect(React.version.split(".")[0]).toBe(expected);
  });

  it("renders once under StrictMode, onReady fires once, no console warnings", async () => {
    const onReady = vi.fn();
    const { container } = render(e(KpiTiles, { data: data(), onReady, theme: { motion: "none" }, locale: "en-US" }));
    await act(async () => { await Promise.resolve(); });
    expect(container.querySelectorAll(".aui-kpi")).toHaveLength(1);
    expect(container.querySelector(".aui-kpi__title")!.textContent).toBe("Pipeline this quarter");
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(logs).toEqual([]);
  });

  it("a user action fires its callback once (cancelable link)", () => {
    const onLinkClick = vi.fn(() => false as const);
    const { container } = render(e(KpiTiles, { data: data(), onLinkClick }));
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true });
    container.querySelector("a.aui-kpi__link")!.dispatchEvent(ev);
    expect(onLinkClick).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
    expect(logs).toEqual([]);
  });

  it("new props update in place (same root node); className and style go on the root", () => {
    const { container, root } = render(e(KpiTiles, { data: data(), className: "mine", style: { marginTop: "3px" } }));
    const kpi = container.querySelector<HTMLElement>(".aui-kpi")!;
    expect(kpi.classList.contains("mine")).toBe(true);
    expect(kpi.style.marginTop).toBe("3px");
    act(() => root.render(e(React.StrictMode, null, e(KpiTiles, { data: { ...data(), title: "Next" }, className: "mine" }))));
    expect(container.querySelector(".aui-kpi")).toBe(kpi);
    expect(kpi.querySelector(".aui-kpi__title")!.textContent).toBe("Next");
  });

  it("nothing is left behind after unmount", () => {
    const { container, root } = render(e(KpiTiles, { data: data() }));
    act(() => root.unmount());
    expect(container.childNodes.length).toBe(0);
    expect(document.body.querySelectorAll(".aui, .aui-host").length).toBe(0);
    expect(logs).toEqual([]);
  });

  it("ThemeProvider carries theme variables, mode, locale and dir on a display: contents scope", () => {
    const { container } = render(e(ThemeProvider, { theme: { mode: "dark", primary: "#7c3aed" }, locale: "he-IL", dir: "rtl" },
      e(KpiTiles, { data: data(), theme: { motion: "none" } })));
    const scope = container.querySelector<HTMLElement>(".aui-theme")!;
    expect(scope.getAttribute("data-aui-mode")).toBe("dark");
    expect(scope.getAttribute("lang")).toBe("he-IL");
    expect(scope.getAttribute("dir")).toBe("rtl");
    expect(scope.style.getPropertyValue("--aui-primary")).not.toBe("");
    const value = new Intl.NumberFormat("he-IL", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(1284000);
    expect(container.querySelector(".aui-kpi__value")!.textContent).toBe(value);
    expect(logs).toEqual([]);
  });

  it("ThemeProvider without a nonce: the variables go on through the CSSOM, follow a new theme, and leave with it", () => {
    const { container, root } = render(e(ThemeProvider, { theme: { primary: "#7c3aed", radius: 8 } }));
    const scope = container.querySelector<HTMLElement>(".aui-theme")!;
    expect(scope.style.getPropertyValue("--aui-primary")).toBe("#7c3aed");
    expect(scope.style.getPropertyValue("--aui-radius")).toBe("8px");
    act(() => root.render(e(React.StrictMode, null, e(ThemeProvider, { theme: { primary: "#0f766e" } }))));
    expect(scope.style.getPropertyValue("--aui-primary")).toBe("#0f766e");
    expect(scope.style.getPropertyValue("--aui-radius")).toBe(""); // no longer in the theme
    expect(logs).toEqual([]);
  });

  it("ThemeProvider with a nonce: a <style nonce> scoped to the element, nothing inline; it follows a new theme", () => {
    const { container, root } = render(e(ThemeProvider, { theme: { primary: "#7c3aed" }, nonce: "abc123" }));
    const scope = container.querySelector<HTMLElement>(".aui-theme")!;
    const style = container.querySelector("style")!;
    expect(style.getAttribute("nonce") ?? (style as HTMLStyleElement & { nonce: string }).nonce).toBe("abc123");
    expect(style.textContent).toBe(`[data-aui-theme=${JSON.stringify(scope.getAttribute("data-aui-theme"))}]{--aui-primary:#7c3aed;--aui-on-primary:#ffffff;--aui-primary-text:#7c3aed;}`);
    expect(scope.getAttribute("style")).toBeNull();
    act(() => root.render(e(React.StrictMode, null, e(ThemeProvider, { theme: { primary: "#0f766e" }, nonce: "abc123" }))));
    expect(container.querySelector("style")!.textContent).toContain("--aui-primary:#0f766e;");
    expect(scope.getAttribute("style")).toBeNull();
    expect(logs).toEqual([]);
  });

  it("ThemeProvider drops a theme value it can't use, with a development warning naming the key (with or without a nonce)", () => {
    for (const nonce of [undefined, "abc123"]) {
      logs = [];
      const { container } = render(e(ThemeProvider, { theme: { primary: "red}body{display:none", paper: "#fdf6e3" }, nonce }));
      const scope = container.querySelector<HTMLElement>(".aui-theme")!;
      const css = nonce ? container.querySelector("style")!.textContent! : scope.getAttribute("style")!;
      expect(css, String(nonce)).toContain("#fdf6e3");
      expect(css, String(nonce)).not.toContain("display:none");
      expect(logs.length, String(nonce)).toBeGreaterThan(0);
      expect(logs.every((l) => l.startsWith("[agentic-ui] ThemeProvider: theme.primary ") && l.includes("dropped")), logs.join("\n")).toBe(true);
    }
  });

  it("the first client render is the same skeleton as the server's (hydration-safe), then the real component", () => {
    const { container } = render(e(KpiTiles, { data: data() }));
    expect(container.querySelector(".aui-ssr")).toBeNull(); // replaced after mount
    expect(container.querySelector(".aui-kpi__tile")).not.toBeNull();
  });
});
