// Every code block in the hand-written docs (docs/sections/*.md, shipped in llms-full.txt, AGENTS.md and the component
// pages) and in README.md (generated from docs/readme.md) is checked, by its language:
//   ts, tsx, js, jsx  type-checked against the built package (in a throwaway consumer project, like the component
//                     snippets); the browser ones (no "// <file>" first line, no next/* import) are bundled and run
//                     in Chromium with no error or warning
//   css               parsed by Chromium: every statement is kept (nothing dropped as invalid)
//   json              parses (after a "// <file>" first line)
//   sh                only `npm install <this package>`
// A block in any other language, or none, fails: a new block can't go untested. README's four component snippets are
// KpiTiles' generated snippets, checked (and run) by snippets.spec.ts.
import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(".");
const pkg = JSON.parse(readFileSync("package.json", "utf8")) as { name: string };
const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
const snippetCode = new Set<string>(json.components.flatMap((c: any) => Object.values(c.snippets).map((s: any) => s.code)));
const SOURCES = [...readdirSync("docs/sections").filter((f) => f.endsWith(".md")).sort().map((f) => join("docs/sections", f)), "README.md"];
const CODE = new Set(["ts", "tsx", "js", "jsx"]);
const CHECKED = new Set([...CODE, "css", "json", "sh", "md"]);

interface Block { source: string; line: number; lang: string; code: string; file?: string }

/**
 * The fenced blocks of a Markdown text to check here: a generated component snippet is left out (snippets.spec.ts
 * checks those), and a block whose language has no check throws.
 */
function blocksOf(md: string, source: string): Block[] {
  const out: Block[] = [];
  for (const m of md.matchAll(/^```([^\n`]*)\n([\s\S]*?)\n```$/gm)) {
    const lang = m[1]!.trim();
    if (snippetCode.has(m[2]!)) continue;
    if (!CHECKED.has(lang)) throw new Error(`${source}:${md.slice(0, m.index).split("\n").length}: a \`\`\`${lang || "(no language)"} block has no check here (tests/e2e/doc-blocks.spec.ts)`);
    const file = /^\/\/ ([\w./-]+\.(?:[cm]?js|jsx|tsx?|json))\n/.exec(m[2]!)?.[1];
    out.push({ source, line: md.slice(0, m.index).split("\n").length, lang, code: m[2]!, file });
  }
  return out;
}

const blocks = SOURCES.flatMap((f) => blocksOf(readFileSync(f, "utf8"), f));
const name = (b: Block) => `${b.source}:${b.line} (${b.lang}${b.file ? `, ${b.file}` : ""})`;
const isBrowser = (b: Block) => CODE.has(b.lang) && !b.file && !/from "next\//.test(b.code);

/** A consumer project: node_modules links to the packed package (npm pack ./dist), React and its types, Node's types and Next. */
function consumer() {
  const dir = mkdtempSync(join(tmpdir(), "aui-doc-blocks-"));
  mkdirSync(join(dir, "node_modules/@foldspace_npm"), { recursive: true });
  symlinkSync(join(root, "tests/fixtures/.build/package"), join(dir, "node_modules/@foldspace_npm/agentic-ui"), "dir");
  for (const m of ["react", "react-dom", "@types"]) symlinkSync(join(root, "node_modules", m), join(dir, "node_modules", m), "dir");
  const next = join(root, "tests/fixtures/next/node_modules/next");
  if (existsSync(next)) symlinkSync(next, join(dir, "node_modules/next"), "dir");
  return dir;
}

test("the doc blocks are found, and a block in a language with no check fails", () => {
  expect(blocks.length).toBeGreaterThanOrEqual(10);
  expect(new Set(blocks.map((b) => b.lang))).toEqual(new Set(["jsx", "css", "js", "json", "sh", "tsx", "md"]));
  expect(() => blocksOf("Text\n\n```python\nprint(1)\n```\n", "x.md")).toThrow(/x.md:3: a ```python block has no check/);
  expect(() => blocksOf("```\nnpm i\n```\n", "x.md")).toThrow(/no language/);
  // README's four component snippets are the generated ones (snippets.spec.ts checks and runs them), not edited copies.
  const readme = readFileSync("README.md", "utf8");
  const kpi = json.components.find((c: any) => c.name === "KpiTiles");
  for (const s of Object.values<any>(kpi.snippets)) expect(readme).toContain(`\`\`\`${s.lang}\n${s.code}\n\`\`\``);
});

test("a Markdown block (the line for a project's AGENTS.md) names files and folders the package has", () => {
  for (const b of blocks.filter((x) => x.lang === "md")) {
    const paths = [...b.code.matchAll(/node_modules\/@foldspace_npm\/agentic-ui\/([\w./-]*\w\/?)/g)].map((m) => m[1]!);
    expect(paths.length, name(b)).toBeGreaterThan(0);
    for (const f of paths) expect(existsSync(join("tests/fixtures/.build/package", f)), `${name(b)}: ${f}`).toBe(true);
  }
});

test("every TS / TSX / JS / JSX doc block type-checks against the built package", () => {
  const dir = consumer();
  const files: { ts: string[]; js: string[] } = { ts: [], js: [] };
  blocks.filter((b) => CODE.has(b.lang)).forEach((b, i) => {
    // Each block in its own folder, under the file name its first line gives (app/layout.jsx, jest.config.cjs, …).
    const f = join(`b${i}`, b.file ?? `block.${b.lang}`);
    mkdirSync(join(dir, f, ".."), { recursive: true });
    writeFileSync(join(dir, f), b.code);
    (/\.tsx?$/.test(f) ? files.ts : files.js).push(f);
  });
  const tsc = (config: object, list: string[]) => {
    writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: config, files: list }, null, 2));
    const r = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", dir], { encoding: "utf8" });
    // Name the doc block behind each error.
    return `${r.stdout}${r.stderr}`.replace(/b(\d+)\/[\w./-]+/g, (m, i) => `${name(blocks.filter((b) => CODE.has(b.lang))[Number(i)]!)} [${m}]`);
  };
  const BASE = { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", lib: ["ES2023", "DOM", "DOM.Iterable"], noEmit: true, skipLibCheck: true, jsx: "react-jsx", types: ["node"] };
  expect(tsc({ ...BASE, strict: true }, files.ts), "TS / TSX blocks").toBe("");
  // Plain JavaScript: strict, except null checks (getElementById can return null) and untyped parameters (plain JS has
  // no annotations, e.g. a Next.js layout's { children }).
  expect(tsc({ ...BASE, allowJs: true, checkJs: true, strict: true, strictNullChecks: false, noImplicitAny: false }, files.js), "JS / JSX blocks").toBe("");
});

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  return problems;
}

for (const b of blocks.filter(isBrowser)) {
  test(`runs in the browser: ${name(b)}`, async ({ page }) => {
    const dir = consumer();
    const entry = join(dir, `block.${b.lang}`);
    writeFileSync(entry, b.code);
    const out = await build({
      entryPoints: [entry], bundle: true, write: false, format: "esm", platform: "browser", jsx: "automatic", logLevel: "silent",
      define: { "process.env.NODE_ENV": '"development"' }, nodePaths: [join(dir, "node_modules")],
    });
    const problems = watch(page);
    await page.goto("/tests/fixtures/static/blank.html");
    await page.addStyleTag({ path: "dist/agentic-ui.css" });
    await page.addScriptTag({ content: out.outputFiles[0]!.text, type: "module" });
    await page.waitForTimeout(200);
    expect(problems).toEqual([]);
    // A block that mounts a component leaves it on the page.
    if (/\.mount\(/.test(b.code)) await expect(page.locator(".aui[data-state]")).toHaveCount(1);
  });
}

for (const b of blocks.filter((x) => x.lang === "css")) {
  test(`parses in the browser, nothing dropped: ${name(b)}`, async ({ page }) => {
    await page.goto("/tests/fixtures/static/blank.html");
    await page.route("**/tailwindcss", (r) => r.fulfill({ body: "", contentType: "text/css" }));
    await page.route(`**/${pkg.name}/agentic-ui.css`, (r) => r.fulfill({ path: "dist/agentic-ui.css", contentType: "text/css" }));
    // When it has loaded, with what it imports: until then Firefox gives a <style> with an @import no sheet to read.
    const { got, ours } = await page.evaluate((css) => new Promise<{ got: string[]; ours: number }>((done) => {
      const style = document.createElement("style");
      style.textContent = css;
      style.onload = () => {
        const rules = [...style.sheet!.cssRules];
        const library = rules.find((r) => r instanceof CSSImportRule && r.href.endsWith("agentic-ui.css")) as CSSImportRule | undefined;
        done({ got: rules.map((r) => r.constructor.name), ours: library?.styleSheet?.cssRules.length ?? -1 });
      };
      document.head.append(style);
    }), b.code);
    const statements = b.code.split("\n").filter((l) => l.trim() && !l.trim().startsWith("/*"));
    expect(got, b.code).toHaveLength(statements.length);
    expect(got.every((k) => k === "CSSLayerStatementRule" || k === "CSSImportRule"), got.join(", ")).toBe(true);
    expect(b.code).toContain("agentic-ui");
    if (b.code.includes("agentic-ui.css")) expect(ours, "the library's rules are on the page").toBeGreaterThan(0);
  });
}

test("every JSON doc block parses; every shell block is `npm install` of this package", () => {
  for (const b of blocks.filter((x) => x.lang === "json")) {
    expect(() => JSON.parse(b.code.replace(/^\/\/ .*\n/, "")), name(b)).not.toThrow();
  }
  const sh = blocks.filter((x) => x.lang === "sh");
  expect(sh.length).toBeGreaterThan(0);
  for (const b of sh) for (const line of b.code.split("\n").filter(Boolean)) expect(line, name(b)).toBe(`npm install ${pkg.name}`);
});
