// "@foldspace_npm/agentic-ui/inline": the same exports as ".", for places a stylesheet can't load (a sandboxed frame, a
// single-file app). A component adds the whole stylesheet once to its root node (the document or its shadow root) when
// it mounts, with the same marker as injectStyles, so two ways never double it. Nothing happens on import.
// The real stylesheet, the same look as the CSS file, and a CSP nonce: tests/e2e/inline.spec.ts.
import { afterEach, describe, expect, it, vi } from "vitest";
import * as core from "../../src/index.ts";
import * as inline from "../../src/inline/index.ts";
import { createInjectStyles } from "../../src/cdn/inject-styles.ts";
import { fixtures } from "../../src/testing/index.ts";
import CSS from "./fakes/library-css.ts";

const styles = (root: ParentNode = document) => [...root.querySelectorAll<HTMLStyleElement>("style[data-agentic-ui]")];
const host = (parent: Node = document.body) => parent.appendChild(document.createElement("div"));
const isComponent = (v: unknown): v is core.Component<any> => !!v && typeof v === "object" && "def" in v && "mount" in v;
const names = Object.entries(core).filter(([, v]) => isComponent(v)).map(([k]) => k);
const still = { theme: { motion: "none" as const } };

afterEach(() => { document.head.innerHTML = ""; document.body.innerHTML = ""; });

describe("./inline", () => {
  it('has exactly the exports of "."', () => {
    expect(Object.keys(inline).sort()).toEqual(Object.keys(core).sort());
    expect(names).toEqual(expect.arrayContaining(["KpiTiles", "Confirm", "OnboardingCanvas", "EntityCard", "RecordsList", "DataTable", "Timeline", "Comparison", "AskUserQuestion", "Picker"]));
  });

  it("importing it adds nothing: no style, no element, nothing on window", async () => {
    vi.resetModules();
    const before = new Set(Object.getOwnPropertyNames(window));
    const define = vi.spyOn(customElements, "define");
    await import("../../src/inline/index.ts");
    expect(styles()).toEqual([]);
    expect(Object.getOwnPropertyNames(window).filter((k) => !before.has(k))).toEqual([]);
    expect(define).not.toHaveBeenCalled();
    define.mockRestore();
  });

  it("every component (and its Card) adds the stylesheet to the document's head on mount, once however many mount", () => {
    for (const name of names) {
      const C = (inline as unknown as Record<string, core.Component<any>>)[name]!;
      const props = (fixtures as unknown as Record<string, { default: object }>)[name]!.default;
      for (const X of [C, C.Card].filter(Boolean) as core.Component<any>[]) {
        document.head.innerHTML = "";
        const a = host();
        X.mount(a, { ...props, ...still });
        X.mount(host(), { ...props, ...still });
        expect(styles(), X.name).toHaveLength(1);
        expect(styles()[0]!.parentNode, X.name).toBe(document.head);
        expect(styles()[0]!.textContent, X.name).toBe(CSS);
        expect(a.querySelector(".aui"), X.name).toBeTruthy();
      }
    }
  });

  it("is the same component: def, name and tag are those of \".\"; mount returns the same handle; the Card too", () => {
    for (const name of names) {
      const a = (inline as unknown as Record<string, core.Component<any>>)[name]!;
      const b = (core as unknown as Record<string, core.Component<any>>)[name]!;
      expect(a.def).toBe(b.def);
      expect([a.name, a.tag, !!a.Card]).toEqual([b.name, b.tag, !!b.Card]);
      if (b.Card) expect(a.Card!.def).toBe(b.Card.def);
    }
    const el = host();
    const handle = inline.KpiTiles.mount(el, { data: fixtures.KpiTiles.default.data, ...still });
    handle.update({ data: { title: "New", metrics: [{ label: "A", value: 1 }] } });
    expect(el.querySelector(".aui-kpi__title")!.textContent).toBe("New");
    expect(handle.props.data!.title).toBe("New");
    handle.destroy();
    expect(el.childNodes).toHaveLength(0);
  });

  it("in a shadow root: the style goes into that root, once, and not into the page", () => {
    const shadow = host().attachShadow({ mode: "open" });
    inline.Confirm.mount(host(shadow), { data: fixtures.Confirm.default.data, ...still });
    inline.KpiTiles.mount(host(shadow), { data: fixtures.KpiTiles.default.data, ...still });
    expect(styles(shadow)).toHaveLength(1);
    expect(styles(shadow)[0]!.textContent).toBe(CSS);
    expect(styles()).toEqual([]);
    const other = host().attachShadow({ mode: "open" }); // each root node needs its own
    inline.Confirm.mount(host(other), { data: fixtures.Confirm.default.data, ...still });
    expect(styles(other)).toHaveLength(1);
  });

  it("an element that isn't attached yet: the style goes to its document, so it is styled once it is", () => {
    inline.Confirm.mount(document.createElement("div"), { data: fixtures.Confirm.default.data, ...still });
    expect(styles()).toHaveLength(1);
    expect(styles()[0]!.parentNode).toBe(document.head);
  });

  it("injectStyles and ./inline share one marker: whichever runs first, the page has one style", () => {
    createInjectStyles(CSS)({ nonce: "n" });
    inline.KpiTiles.mount(host(), { data: fixtures.KpiTiles.default.data, ...still });
    expect(styles()).toHaveLength(1);
    document.head.innerHTML = "";
    inline.KpiTiles.mount(host(), { data: fixtures.KpiTiles.default.data, ...still });
    createInjectStyles(CSS)();
    expect(styles()).toHaveLength(1);
  });

  it("nonce: copied to the style element; without one there is none; it isn't kept as a prop", () => {
    const handle = inline.Confirm.mount(host(), { data: fixtures.Confirm.default.data, nonce: "abc123", ...still });
    expect(styles()[0]!.nonce || styles()[0]!.getAttribute("nonce")).toBe("abc123");
    expect(handle.props).not.toHaveProperty("nonce");
    document.head.innerHTML = "";
    inline.Confirm.mount(host(), { data: fixtures.Confirm.default.data, ...still });
    expect(styles()[0]!.hasAttribute("nonce")).toBe(false);
  });

  // What a CSP does to a <style> without the right nonce: it stays in the page and has no sheet. (For real, in a
  // browser: tests/e2e/inline.spec.ts.)
  const refuse = (s: HTMLStyleElement) => Object.defineProperty(s, "sheet", { configurable: true, value: null });

  it("a style the CSP refused is replaced by the next mount that has a nonce, in the document and in a shadow root", () => {
    const shadow = host().attachShadow({ mode: "open" });
    for (const root of [document, shadow]) {
      const into = () => host(root === document ? document.body : shadow);
      inline.Confirm.mount(into(), { data: fixtures.Confirm.default.data, ...still });
      const refused = styles(root)[0]!;
      refuse(refused);
      inline.Confirm.mount(into(), { data: fixtures.Confirm.default.data, ...still }); // still no nonce: nothing to try
      expect(styles(root)).toEqual([refused]);
      inline.KpiTiles.mount(into(), { data: fixtures.KpiTiles.default.data, nonce: "right", ...still });
      expect(styles(root)).toHaveLength(1);
      expect(styles(root)[0]).not.toBe(refused);
      expect(styles(root)[0]!.nonce || styles(root)[0]!.getAttribute("nonce")).toBe("right");
    }
  });

  it("a refused style isn't retried with the nonce it already had; injectStyles({ nonce }) replaces one too", () => {
    inline.Confirm.mount(host(), { data: fixtures.Confirm.default.data, nonce: "wrong", ...still });
    const refused = styles()[0]!;
    refuse(refused);
    inline.Confirm.mount(host(), { data: fixtures.Confirm.default.data, nonce: "wrong", ...still });
    expect(styles()).toEqual([refused]);
    createInjectStyles(CSS)({ nonce: "right" });
    expect(styles()).toHaveLength(1);
    expect(styles()[0]).not.toBe(refused);
  });

  it("a style that works is never replaced, whatever nonce comes later", () => {
    inline.Confirm.mount(host(), { data: fixtures.Confirm.default.data, nonce: "a", ...still });
    const first = styles()[0]!;
    expect(first.sheet).toBeTruthy();
    inline.KpiTiles.mount(host(), { data: fixtures.KpiTiles.default.data, nonce: "b", ...still });
    expect(styles()).toEqual([first]);
  });

  it('"." adds no style', () => {
    core.KpiTiles.mount(host(), { data: fixtures.KpiTiles.default.data, ...still });
    expect(styles()).toEqual([]);
  });
});

describe("./inline in the package", () => {
  it('is its own subpath, side-effect free (not in "sideEffects")', async () => {
    const { readFileSync } = await import("node:fs");
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    expect(pkg.exports["./inline"]).toEqual({ types: "./dist/inline.d.ts", import: "./dist/inline.js" });
    expect(pkg.sideEffects).toEqual(["./dist/elements.js", "*.css"]);
  });
});
