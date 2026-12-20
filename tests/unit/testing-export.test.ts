// "@foldspace_npm/agentic-ui/testing": example props for every component (default, empty, error, loading, bad), typed,
// plain JSON, side-effect free; listed in package.json "exports"; named in the generated docs.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as lib from "../../src/index.ts";
import { captureWarnings } from "./helpers.ts";

const pascal = (dir: string) => dir.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
const NAMES = readdirSync("src/components").filter((d) => existsSync(join("src/components", d, "index.ts"))).map(pascal).sort();
const KINDS = ["default", "empty", "error", "loading", "bad"] as const;
const STATE: Record<(typeof KINDS)[number], string> = { default: "ready", empty: "empty", error: "error", loading: "loading", bad: "ready" };

afterEach(() => { document.body.innerHTML = ""; });

describe("./testing", () => {
  it("importing it adds nothing to window, registers no element and touches no DOM", async () => {
    const before = new Set(Object.getOwnPropertyNames(window));
    const define = vi.spyOn(customElements, "define");
    const mutations: MutationRecord[] = [];
    const mo = new MutationObserver((m) => mutations.push(...m));
    mo.observe(document, { subtree: true, childList: true, attributes: true });
    const mod = await import("../../src/testing/index.ts");
    await new Promise((r) => setTimeout(r, 0));
    mo.disconnect();
    expect(mod.fixtures).toBeDefined();
    expect(Object.getOwnPropertyNames(window).filter((k) => !before.has(k))).toEqual([]);
    expect(define).not.toHaveBeenCalled();
    expect(mutations).toEqual([]);
    define.mockRestore();
  });

  it("has every component, each with default, empty, error, loading and bad; plus one named export per component", async () => {
    const mod = await import("../../src/testing/index.ts");
    expect(Object.keys(mod.fixtures).sort()).toEqual(NAMES);
    for (const name of NAMES) {
      const f = (mod.fixtures as unknown as Record<string, Record<string, unknown>>)[name]!;
      for (const k of KINDS) expect(f[k], `${name}.${k}`).toBeTruthy();
      const named = (mod as Record<string, unknown>)[`${name[0]!.toLowerCase()}${name.slice(1)}Fixtures`];
      expect(named, `${name}: named export`).toBe(f);
    }
  });

  it("is plain JSON (no functions), so a server component or a snapshot can use it", async () => {
    const { fixtures } = await import("../../src/testing/index.ts");
    expect(JSON.parse(JSON.stringify(fixtures))).toEqual(fixtures);
  });

  it("default, empty, error and loading carry valid data; bad carries data validate() rejects", async () => {
    const { fixtures } = await import("../../src/testing/index.ts");
    for (const name of NAMES) {
      const f = (fixtures as unknown as Record<string, Record<string, { data: unknown }>>)[name]!;
      for (const k of ["default", "empty", "error", "loading"]) expect(lib.validate(name, f[k]!.data), `${name}.${k}`).toEqual([]);
      expect(lib.validate(name, f.bad!.data).length, `${name}.bad`).toBeGreaterThan(0);
    }
  });

  it("each one mounts without throwing, in the state it names", async () => {
    const { fixtures } = await import("../../src/testing/index.ts");
    for (const name of NAMES) {
      const C = (lib as unknown as Record<string, lib.Component<any>>)[name]!;
      for (const k of KINDS) {
        const el = document.body.appendChild(document.createElement("div"));
        const props = (fixtures as unknown as Record<string, Record<string, object>>)[name]![k]!;
        await captureWarnings(() => C.mount(el, { ...props, locale: "en-US", theme: { motion: "none" } }));
        expect(el.querySelector(`[data-state]`)?.getAttribute("data-state"), `${name}.${k}`).toBe(STATE[k]);
      }
    }
  });

  it('the published package.json (dist/, the package root) "exports" lists ./testing, ./reporter and ./inline (types and import), and nothing else', () => {
    const pkg = JSON.parse(readFileSync("dist/package.json", "utf8"));
    expect(Object.keys(pkg.exports)).toEqual([".", "./elements", "./elements/jsx", "./elements/vue", "./react", "./inline", "./reporter", "./testing", "./agentic-ui.css", "./package.json"]);
    expect(pkg.exports["./reporter"]).toEqual({ types: "./reporter.d.ts", import: "./reporter.js" });
    expect(pkg.exports["./inline"]).toEqual({ types: "./inline.d.ts", import: "./inline.js" });
    expect(pkg.exports["./testing"]).toEqual({ types: "./testing.d.ts", import: "./testing.js" });
    expect(pkg.sideEffects).toEqual(["./elements.js", "*.css"]);
  });
});
