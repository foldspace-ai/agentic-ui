// Every sample data in the docs follows its component's schema: validate() finds nothing. A sample that breaks our own
// schema teaches an agent the wrong shape. The docs' code runs here with stand-ins for the components that note the data
// they are given (at mount, in update(), as React props, on an element), so data that a sample builds step by step counts
// too. The code of docs/agents/ runs in tests/e2e/examples/, with the library's development checks on (the same list).
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import { build, type Plugin } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import * as lib from "../../src/index.ts";
import { fixtures } from "../../src/testing/index.ts";

const components: { name: string; tag: string }[] = JSON.parse(readFileSync("dist/components.json", "utf8")).components;
const names = components.map((c) => c.name);
const SOURCES = [
  ...readdirSync("docs/sections").map((f) => `docs/sections/${f}`), "README.md", "dist/llms-full.txt", "dist/AGENTS.md",
  ...components.map((c) => `dist/docs/${c.tag}.md`),
];

interface Sample { from: string; lang: string; code: string }
const samples = new Map<string, Sample>();
for (const file of SOURCES) {
  const md = readFileSync(file, "utf8");
  let example = ""; // a component's page has its data once, as JSON; `exampleData` in the samples after it is that
  for (const m of md.matchAll(/^```(\w+)\n([\s\S]*?)\n```$/gm)) {
    if (m[1] === "json") example = m[2]!;
    const code = m[2]!.replace("exampleData", () => example);
    if (!samples.has(code)) samples.set(code, { from: `${file}:${md.slice(0, m.index).split("\n").length}`, lang: m[1]!, code });
  }
}

const { validate } = lib;
let seen: { name: string; data: unknown }[] = [];
const note = (name: string, props: { data?: unknown; defaultData?: unknown } = {}) => {
  for (const data of [props.data, props.defaultData]) if (data !== undefined) seen.push({ name, data });
};
/** What the samples import: the package's names, with the components replaced (a part has no schema: it is the real one). */
const stand = (name: string) => ({ mount: (_el: unknown, props: object) => { note(name, props); return { update: (next: object) => note(name, next), screen: () => ({}), destroy() {} }; } });
const card = (name: string) => ({ ...stand(name), Card: stand(name) });
const reactCard = (name: string) => (props: object) => { note(name, props); return null; };
const modules: Record<string, object> = {
  ".": { ...lib, ...Object.fromEntries(names.map((n) => [n, card(n)])), applyTheme() {} },
  "/react": { ...Object.fromEntries(names.map((n) => [n, reactCard(n)])), ThemeProvider: (p: { children: unknown }) => p.children },
  "/testing": { fixtures, startTesting() {} },
  "/reporter": { createReporter: () => ({ stop() {}, flush() {} }) },
  "next/headers": { headers: async () => new Map() },
};

const require = createRequire(import.meta.url);
const outside: Plugin = { name: "outside", setup(b) {
  b.onResolve({ filter: /\.css$/ }, () => ({ path: "css", namespace: "empty" }));
  b.onLoad({ filter: /.*/, namespace: "empty" }, () => ({ contents: "" }));
  b.onResolve({ filter: /^[@\w]/ }, (a) => (a.kind === "entry-point" ? undefined : { path: a.path, external: true }));
} };

/** Runs a module the way an app would: its code, then every component it exports. */
async function runModule(code: string) {
  const out = await build({ stdin: { contents: code, loader: "tsx" }, bundle: true, write: false, format: "cjs", jsx: "automatic", logLevel: "silent", plugins: [outside] });
  const module = { exports: {} as Record<string, any> };
  const load = (id: string) => modules[id.replace("@foldspace_npm/agentic-ui", "") || "."] ?? require(id);
  new Function("module", "exports", "require", "console", out.outputFiles[0]!.text)(module, module.exports, load, { log() {} });
  for (const [name, C] of Object.entries(module.exports)) {
    if (typeof C !== "function" || !/^([A-Z]|default$)/.test(name)) continue;
    renderToStaticMarkup(C.constructor.name === "AsyncFunction" ? await C({}) : createElement(C));
  }
}

/** Runs a page: its markup, its scripts, then reads the data set on the elements. */
async function runPage(html: string) {
  document.body.innerHTML = html.replace(/<(script|link)[\s\S]*?(<\/script>|>)/g, "");
  for (const [, attrs, code] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
    if (!code!.trim() || attrs!.includes("importmap")) continue;
    if (attrs!.includes("module")) await runModule(code!); else new Function(code!)();
  }
  for (const c of components) for (const el of document.querySelectorAll(c.tag)) note(c.name, el as object);
}

/** The component a JSON sample is the data of: the one whose fixture has the same title (a record's is its name). */
const titleOf = (d: any) => d?.title ?? d?.name;
const ofJson = (data: object) => names.find((n) => [(fixtures as any)[n].default.data, (fixtures as any)[n].default.defaultData].some((d) => d && titleOf(d) === titleOf(data)));

async function run({ lang, code }: Sample) {
  if (lang === "html") return runPage(code);
  if (lang === "json") {
    if (code.startsWith("//")) return; // a config file
    const data = JSON.parse(code), name = ofJson(data);
    return void seen.push({ name: name ?? "?", data });
  }
  return runModule(code);
}

describe("the sample data in the docs follows the schemas", () => {
  beforeEach(() => { seen = []; document.body.innerHTML = '<div id="app"></div>'; });

  const code = [...samples.values()].filter((s) => /^(js|jsx|ts|tsx|html|json)$/.test(s.lang));
  const uses = (s: Sample) => names.some((n) => new RegExp(`\\b${n}\\.mount|<${n}\\b`).test(s.code)) || components.some((c) => s.code.includes(`<${c.tag}`));

  it.each(code.map((s) => [s.from, s] as const))("%s", async (_from, s) => {
    await run(s);
    for (const { name, data } of seen) expect(validate(name, data), `${name}: ${JSON.stringify(data)}`).toEqual([]);
    // A sample that shows a component has data to check. Left out: ApproveCard, which passes on the props it is given.
    if (uses(s) && !s.code.includes("ApproveCard")) expect(seen.length, "data was checked").toBeGreaterThan(0);
  });

  it("covers every component, and the edit of a canvas as well as its first data", async () => {
    const all: string[] = [];
    for (const s of code) { seen = []; document.body.innerHTML = ""; await run(s); all.push(...seen.map((x) => x.name)); }
    expect(new Set(all)).toEqual(new Set(names));
    seen = [];
    await run(code.find((s) => s.code.includes("function openGuide"))!);
    expect(seen).toHaveLength(2);
  });
});
