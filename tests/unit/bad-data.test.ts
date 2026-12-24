// Bad data generated from each component's JSON Schema (src/components/<c>/schema.json, generated from the
// Data type). A small hand-rolled generator walks the schema from the component's example data and makes, for every
// field: the wrong type, the field missing (when required), an array far over its maximum, and markup and a
// javascript: link in every string. Each one is mounted (and passed to update()) in development and in a production
// build. Render never throws (not even into the core's last-resort error state), text stays text (no element or
// handler from the data), and no javascript: URL lands in the DOM.
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as dev from "../../src/index.ts";
import { fixtures } from "../../src/testing/index.ts";
import { captureWarnings } from "./helpers.ts";

type Schema = {
  $ref?: string; type?: string | string[]; properties?: Record<string, Schema>; required?: string[];
  items?: Schema; maxItems?: number; enum?: unknown[]; anyOf?: Schema[]; oneOf?: Schema[]; definitions?: Record<string, Schema>;
};
type Path = (string | number)[];

const SCRIPT = '<script>window.__pwned = "script"</script>';
const IMG = '<img src=x onerror="window.__pwned = \'img\'">';
const JS_URLS = ["javascript:window.__pwned='href'", "  JavaScript:window.__pwned='href'", "java\tscript:window.__pwned='href'"];

const COMPONENTS = [
  { name: "KpiTiles", dir: "kpi-tiles" },
  { name: "Confirm", dir: "confirm" },
  { name: "OnboardingCanvas", dir: "onboarding-canvas" },
  { name: "AskUserQuestion", dir: "ask-user-question" },
  { name: "Picker", dir: "picker" },
  { name: "Comparison", dir: "comparison" },
  { name: "Timeline", dir: "timeline" },
  { name: "DataTable", dir: "data-table" },
  { name: "RecordsList", dir: "records-list" },
  { name: "EntityCard", dir: "entity-card" },
  { name: "JobProgress", dir: "job-progress" },
  { name: "Chart", dir: "chart" },
  { name: "FormApproval", dir: "form-approval" },
  { name: "Wizard", dir: "wizard" },
  { name: "FormCanvas", dir: "form-canvas" },
  { name: "CustomCanvas", dir: "custom-canvas" },
  { name: "ReportCanvas", dir: "report-canvas" },
  { name: "CodeCanvas", dir: "code-canvas" },
  { name: "TableCanvas", dir: "table-canvas" },
  { name: "ArticleCanvas", dir: "article-canvas" },
] as const;

/**
 * The example data each bad variant starts from, with every field once: of a list of objects, the first and the ones that
 * bring a new field, type or yes/no; of a list of plain values, two. Whole, a long form has thousands of variants.
 */
function everyFieldOnce(value: unknown): unknown {
  if (Array.isArray(value)) {
    const seen = new Set<string>();
    return value.filter((item, i) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return i < 2;
      const marks = Object.entries(item).flatMap(([k, v]) => [k, ...(typeof v === "boolean" || k === "type" || k === "status" || k === "kind" ? [`${k}=${v}`] : [])]);
      const isNew = marks.some((m) => !seen.has(m));
      marks.forEach((m) => seen.add(m));
      return isNew;
    }).map(everyFieldOnce);
  }
  return value && typeof value === "object" ? Object.fromEntries(Object.entries(value).map(([k, v]) => [k, everyFieldOnce(v)])) : value;
}
const exampleOf = (name: (typeof COMPONENTS)[number]["name"]) => everyFieldOnce(fixtures[name].default.data) as object;

// ---------------------------------------------------------------- the generator

function resolve(s: Schema, root: Schema): Schema {
  let out = s;
  for (let i = 0; out.$ref && i < 10; i++) out = root.definitions![out.$ref.replace("#/definitions/", "")]!;
  return out;
}
const typesOf = (s: Schema): string[] => (Array.isArray(s.type) ? s.type : s.type ? [s.type] : s.enum ? [typeof s.enum[0]] : []);

/** The JSON types a schema allows (through anyOf / oneOf too). */
function allowedTypes(s: Schema, root: Schema): Set<string> {
  const r = resolve(s, root);
  const branches = r.anyOf ?? r.oneOf;
  return new Set(branches ? branches.flatMap((b) => [...allowedTypes(b, root)]) : typesOf(r));
}
const kindOf = (v: unknown) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v === "number" ? (Number.isInteger(v) ? "integer" : "number") : typeof v);

/** Values whose type the schema doesn't allow (NaN is never a number it takes), and a word outside an enum. */
function wrongTypes(s: Schema, root: Schema): unknown[] {
  const allowed = allowedTypes(s, root);
  const fits = (v: unknown) => {
    if (typeof v === "number" && Number.isNaN(v)) return false;
    const k = kindOf(v);
    return allowed.has(k) || (k === "integer" && allowed.has("number"));
  };
  const out = [42, 1.5, Number.NaN, "12", "yes", true, [1, 2], { toString: "not text" }, null].filter((v) => !fits(v));
  if (resolve(s, root).enum) out.push("not-one-of-the-values");
  return out;
}

const clone = <T,>(v: T): T => structuredClone(v);
function setAt(root: unknown, path: Path, value: unknown, remove = false): unknown {
  if (!path.length) return value;
  const out = clone(root) as Record<string | number, unknown>;
  let at = out;
  for (const k of path.slice(0, -1)) at = at[k] as Record<string | number, unknown>;
  const last = path[path.length - 1]!;
  if (remove) delete at[last];
  else at[last] = value;
  return out;
}

/** Every bad variant of `example`, from the schema, with a short description of what's wrong where. */
type Kind = "type" | "markup" | "size" | "long" | "missing" | "whole";
interface Bad { what: string; data: unknown; path: string; kind: Kind }
function badData(schema: Schema, example: unknown): Bad[] {
  const out: Bad[] = [];
  const name = (p: Path) => `data${p.map((k) => (typeof k === "number" ? `[${k}]` : `.${k}`)).join("")}`;
  const walk = (raw: Schema, value: unknown, path: Path) => {
    const s = resolve(raw, schema);
    const types = typesOf(s);
    for (const v of wrongTypes(raw, schema)) out.push({ what: `${name(path)} = ${JSON.stringify(v) ?? String(v)}`, data: setAt(example, path, v), path: name(path), kind: "type" });
    if (types.includes("string")) {
      for (const v of [SCRIPT, IMG, ...JS_URLS]) out.push({ what: `${name(path)} = ${JSON.stringify(v)}`, data: setAt(example, path, v), path: name(path), kind: "markup" });
    }
    if (types.includes("array") && Array.isArray(value)) {
      // Far over its maximum ("size"), or just long when the schema sets none ("long": valid data, nothing to report).
      const n = Math.max(50, (s.maxItems ?? 10) * 5);
      const item = value[0] ?? null;
      out.push({ what: `${name(path)}: ${n} items`, data: setAt(example, path, Array.from({ length: n }, (_, i) => (item && typeof item === "object" ? { ...item, id: `x${i}` } : item))), path: name(path), kind: s.maxItems != null ? "size" : "long" });
      if (s.items) value.forEach((v, i) => walk(s.items!, v, [...path, i]));
    }
    if (types.includes("object") && s.properties && value && typeof value === "object" && !Array.isArray(value)) {
      for (const [k, sub] of Object.entries(s.properties)) {
        const has = k in (value as object);
        if (has && s.required?.includes(k)) out.push({ what: `${name([...path, k])} missing`, data: setAt(example, [...path, k], undefined, true), path: name([...path, k]), kind: "missing" });
        // A field the example doesn't have: give it a bad value of each kind too (strings get the markup and links).
        walk(sub, has ? (value as Record<string, unknown>)[k] : undefined, [...path, k]);
      }
    }
  };
  walk(schema, example, []);
  for (const v of [null, undefined, "data", 42, [], {}]) out.push({ what: `data = ${JSON.stringify(v)}`, data: v, path: "data", kind: "whole" });
  return out;
}

// ---------------------------------------------------------------- the checks

/** Every 50th call waits a task: the test DOM lets go of removed elements between tasks only, and a form has over a thousand variants. */
let mounts = 0;
const pause = () => (++mounts % 50 ? undefined : new Promise((r) => setTimeout(r, 0)));

const URL_ATTRS = ["href", "src", "action", "formaction", "xlink:href", "data", "poster"];

/** What must never be in the DOM, whatever the data: an element or a handler from the data, a javascript: URL. */
function unsafe(root: Element): string[] {
  const found: string[] = [];
  for (const el of [root, ...root.querySelectorAll("*")]) {
    const tag = el.tagName.toLowerCase();
    if (["script", "img", "iframe", "object", "embed"].includes(tag)) found.push(`<${tag}>`);
    for (const a of el.attributes) {
      if (/^on/i.test(a.name)) found.push(`${tag}[${a.name}]`);
      // Browsers ignore control characters and spaces in a scheme ("java\tscript:"), so the check does too.
      // eslint-disable-next-line no-control-regex
      if (URL_ATTRS.includes(a.name) && /^javascript:/i.test(a.value.replace(/[\u0000- ]/g, ""))) found.push(`${tag}[${a.name}=${a.value}]`);
    }
  }
  return found;
}

type Lib = typeof dev;
const MODES: { mode: string; lib: () => Lib }[] = [];
let prod: Lib;
MODES.push({ mode: "development", lib: () => dev }, { mode: "production build", lib: () => prod });

beforeAll(async () => {
  // The production build: the package entry bundled with NODE_ENV=production (the development checks are dropped)
  // and minified, the way an app's production bundle has it.
  const r = await build({
    entryPoints: ["src/index.ts"], bundle: true, write: false, format: "esm", platform: "neutral", target: "es2022", minify: true,
    logLevel: "silent", define: { "process.env.NODE_ENV": '"production"' },
  });
  const code = r.outputFiles[0]!.text;
  expect(code).not.toContain("data.steps"); // the development checks' messages are gone
  prod = await import(`data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
}, 60_000);

afterAll(() => { delete (window as { __pwned?: unknown }).__pwned; });

describe("bad data from the JSON Schema never breaks a component", () => {
  it("the generator makes every kind of bad data for every component", () => {
    for (const c of COMPONENTS) {
      const schema = JSON.parse(readFileSync(join("src/components", c.dir, "schema.json"), "utf8")) as Schema;
      const list = badData(schema, exampleOf(c.name));
      const whats = list.map((x) => x.what).join("\n");
      expect(list.length, c.name).toBeGreaterThan(80);
      expect(whats, c.name).toMatch(/ missing$/m); // a required field
      // An oversized array, where the data has a list.
      expect(/: \d+ items$/m.test(whats), c.name).toBe(JSON.stringify(schema).includes('"type":"array"'));
      expect(whats, c.name).toContain("<script>");
      expect(whats, c.name).toContain("javascript:");
      expect(whats, c.name).toMatch(/= 42$/m); // a number where a string goes
    }
  });

  for (const { mode, lib } of MODES) {
    for (const c of COMPONENTS) {
      it(`${c.name} (${mode}): mounts and updates with each one; text stays text; no javascript: URL`, async () => {
        const L = lib();
        const schema = JSON.parse(readFileSync(join("src/components", c.dir, "schema.json"), "utf8")) as Schema;
        const example = exampleOf(c.name), list = badData(schema, example);
        const Cs: dev.Component<any>[] = [L[c.name]];
        if (c.name === "OnboardingCanvas") Cs.push(L.OnboardingCanvas.Card);
        if (c.name === "TableCanvas") Cs.push(L.TableCanvas.Card);
        if (c.name === "FormCanvas") Cs.push(L.FormCanvas.Card);
        if (c.name === "CustomCanvas") Cs.push(L.CustomCanvas.Card);
        if (c.name === "ReportCanvas") Cs.push(L.ReportCanvas.Card);
        if (c.name === "CodeCanvas") Cs.push(L.CodeCanvas.Card);
        if (c.name === "ArticleCanvas") Cs.push(L.ArticleCanvas.Card);
        const failures: string[] = [];
        let mounted = 0;
        const warnings = await captureWarnings(async () => {
          for (const C of Cs) {
            for (const { what, data } of list) {
              const el = document.body.appendChild(document.createElement("div"));
              try {
                const handle = C.mount(el, { data, locale: "en-US", theme: { motion: "none" } });
                const shown = unsafe(el);
                if (shown.length) failures.push(`${C.name} ${what}: ${shown.join(", ")}`);
                // The component skipped what was wrong itself: the core's last-resort net (a render that threw shows
                // the error state) didn't have to catch it.
                if (el.querySelector('[data-state="error"]')) failures.push(`${C.name} ${what}: render threw (the core showed the error state)`);
                // Markup in a field that is shown is shown as the characters themselves (the title always is).
                if (what === `data.title = ${JSON.stringify(SCRIPT)}` && !el.textContent!.includes(SCRIPT)) failures.push(`${C.name} ${what}: the title isn't shown as text`);
                if (what === `data.title = ${JSON.stringify(IMG)}` && !el.textContent!.includes(IMG)) failures.push(`${C.name} ${what}: the title isn't shown as text`);
                handle.update({ data: example as never });
                handle.update({ data });
                if (unsafe(el).length) failures.push(`${C.name} ${what} (after update): ${unsafe(el).join(", ")}`);
                handle.destroy();
              } catch (err) {
                failures.push(`${C.name} ${what}: threw ${(err as Error).message}`);
              }
              el.remove();
              await pause();
              // jsdom holds what it made until this turn ends: hundreds of reports at once fill the memory.
              if (++mounted % 20 === 0) await new Promise((r) => setTimeout(r, 0));
              // Ready callbacks, a microtask later. After each one: happy-dom lets go of a page only between tasks.
              await new Promise((r) => setTimeout(r, 0));
            }
          }
        });
        expect(failures).toEqual([]);
        expect((window as { __pwned?: unknown }).__pwned).toBeUndefined();
        if (mode === "production build") expect(warnings, "production prints nothing").toEqual([]);
        else expect(warnings.length, "development warns about bad data").toBeGreaterThan(0);
      }, 600_000); // up to a few thousand mounts (a form with many fields): seconds, far more on a busy machine
    }
  }

  // In development each problem is one warning naming the field's JSON path (data.metrics[0].label), and it is the
  // same list validate() returns, so an agent can check data before it sends it.
  for (const c of COMPONENTS) {
    it(`${c.name} (development): each warning names the bad field's JSON path, and the warnings are validate()'s list`, async () => {
      const schema = JSON.parse(readFileSync(join("src/components", c.dir, "schema.json"), "utf8")) as Schema;
      const failures: string[] = [];
      let mounted = 0;
      for (const bad of badData(schema, exampleOf(c.name))) {
        if (bad.data === undefined) continue; // no data yet: the component waits (empty), nothing to check
        const issues = dev.validate(c.name, bad.data);
        const el = document.body.appendChild(document.createElement("div"));
        let handle: { destroy(): void } | undefined;
        const warnings = await captureWarnings(() => { handle = dev[c.name].mount(el, { data: bad.data as never, locale: "en-US", theme: { motion: "none" } }); });
        handle?.destroy();
        el.remove();
        await pause();
        if (++mounted % 20 === 0) await new Promise((r) => setTimeout(r, 0)); // as above
        const expected = issues.map((i) => `[agentic-ui] ${c.name}: ${i.path} ${i.message}`);
        if (JSON.stringify(warnings) !== JSON.stringify(expected)) failures.push(`${bad.what}: warned ${JSON.stringify(warnings)}, validate() ${JSON.stringify(expected)}`);
        for (const i of issues) if (!/^data(\.[A-Za-z_$][\w$]*|\[\d+\])*$/.test(i.path)) failures.push(`${bad.what}: "${i.path}" is not a JSON path`);
        // What's wrong is named where it is: a wrong type, a missing field or too many items, at the field's own path.
        const at = (p: string) => p === bad.path || p.startsWith(`${bad.path}.`) || p.startsWith(`${bad.path}[`);
        if (bad.kind !== "markup" && bad.kind !== "long" && !issues.some((i) => at(i.path))) failures.push(`${bad.what}: no issue at ${bad.path} (${JSON.stringify(issues)})`);
      }
      expect(failures).toEqual([]);
    }, 600_000);
  }
});
