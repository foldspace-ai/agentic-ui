// Every snippet in the docs type-checks and runs.
// The snippets are read from dist/docs/<tag>.md (what an agent reads) and must equal the ones in dist/components.json.
// TS / TSX / JS are type-checked against the built package in a throwaway consumer project (node_modules links to this
// package, the way an app installs it). Script tag, CDN import, JS mount and React run in Chromium; the CDN URLs are
// served from dist/cdn, with the integrity hashes the snippets carry.
import { expect, test, type Page } from "@playwright/test";
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(".");
const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
const components: any[] = json.components;
const KINDS = { "script-tag": "scriptTag", "js-mount": "jsMount", "cdn-import": "cdnImport", react: "react" } as const;
const ORIGIN = "http://snippets.test";

function snippetsFromMd(md: string) {
  const out: Record<string, { lang: string; code: string }> = {};
  for (const m of md.matchAll(/<!-- snippet: ([a-z-]+) -->\n```(\w+)\n([\s\S]*?)\n```/g)) {
    out[KINDS[m[1] as keyof typeof KINDS] ?? m[1]!] = { lang: m[2]!, code: m[3]! };
  }
  return out;
}

/** A consumer project in a temp folder: node_modules links to the packed package (npm pack ./dist) and to React. */
function consumer() {
  const dir = mkdtempSync(join(tmpdir(), "aui-snippets-"));
  mkdirSync(join(dir, "node_modules/@foldspace_npm"), { recursive: true });
  symlinkSync(join(root, "tests/fixtures/.build/package"), join(dir, "node_modules/@foldspace_npm/agentic-ui"), "dir");
  for (const m of ["react", "react-dom", "@types"]) symlinkSync(join(root, "node_modules", m), join(dir, "node_modules", m), "dir");
  return dir;
}

function tsc(dir: string, config: object, files: string[]) {
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: config, files }, null, 2));
  const r = spawnSync(process.execPath, [join(root, "node_modules/typescript/bin/tsc"), "-p", dir], { encoding: "utf8" });
  return { status: r.status, output: `${r.stdout}${r.stderr}` };
}

const BASE = { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", lib: ["ES2023", "DOM", "DOM.Iterable"], noEmit: true, skipLibCheck: false, types: [] };

/** Serves a page on ORIGIN, with the package's cdn/ files where the snippets load them from: the app's own server. */
async function serve(page: Page, html: string, files: Record<string, { body: string | Buffer; type: string }> = {}) {
  await page.route(`${ORIGIN}/**`, (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/") return route.fulfill({ body: `<!doctype html>\n<html lang="en-US"><head><meta charset="utf-8"><title>snippet</title></head><body>\n${html}\n</body></html>`, contentType: "text/html" });
    const f = files[path];
    return f ? route.fulfill({ body: f.body, headers: { "content-type": f.type } }) : route.fulfill({ status: 404, body: "" });
  });
  // After the page's route: the last one added answers first.
  await page.route(`${ORIGIN}${json.cdn.base}**`, (route) => {
    const file = new URL(route.request().url()).pathname.slice(json.cdn.base.length);
    const type = file.endsWith(".css") ? "text/css" : "text/javascript";
    return route.fulfill({ body: readFileSync(join(root, "dist/cdn", file)), headers: { "content-type": type, "access-control-allow-origin": "*" } });
  });
}

function watch(page: Page) {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`); });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => problems.push(`requestfailed: ${r.url()}`));
  return problems;
}

const rendered = (page: Page, c: any) => expect(page.locator(`.aui-${c.block}[data-state="ready"]`)).toHaveCount(1);

test("every doc has the four snippets: the ones in components.json, with the page's example named instead of repeated", () => {
  expect(components.length).toBeGreaterThan(0);
  for (const c of components) {
    const md = readFileSync(join("dist/docs", `${c.tag}.md`), "utf8");
    const fromMd = snippetsFromMd(md);
    expect(Object.keys(fromMd).sort(), c.name).toEqual(Object.values(KINDS).slice().sort());
    const example = JSON.parse(/## Example data\n[\s\S]*?```json\n([\s\S]*?)\n```/.exec(md)![1]!);
    for (const k of Object.values(KINDS)) {
      const { lang, code } = c.snippets[k], [before, after, ...more] = fromMd[k]!.code.split("exampleData");
      expect([fromMd[k]!.lang, more.length, code.startsWith(before), code.endsWith(after)], `${c.name} ${k}`).toEqual([lang, 0, true, true]);
      // What was left out is the example: so a reader who puts it in has the snippet that the tests below run.
      expect(new Function(`return (${code.slice(before!.length, code.length - after!.length)})`)(), `${c.name} ${k}`).toEqual(example);
    }
  }
});

test("the TS, TSX and JS snippets type-check against the built package", () => {
  const dir = consumer();
  const ts: string[] = [], js: string[] = [];
  for (const c of components) {
    const fromMd = c.snippets; // whole: with the data in them
    writeFileSync(join(dir, `${c.id}.react.tsx`), fromMd.react!.code);
    writeFileSync(join(dir, `${c.id}.mount.js`), fromMd.jsMount!.code);
    // The CDN import's module script uses the same imports as npm: check it the same way.
    const module = /<script type="module">\n([\s\S]*?)\n<\/script>/.exec(fromMd.cdnImport!.code);
    expect(module, `${c.name} cdn-import has a module script`).toBeTruthy();
    writeFileSync(join(dir, `${c.id}.cdn.js`), module![1]!.replace(/^ {2}/gm, ""));
    ts.push(`${c.id}.react.tsx`);
    js.push(`${c.id}.mount.js`, `${c.id}.cdn.js`);
  }
  const strict = tsc(dir, { ...BASE, strict: true, jsx: "react-jsx" }, ts);
  expect(strict.output, "TS / TSX snippets").toBe("");
  expect(strict.status).toBe(0);
  // Plain JavaScript: checked (checkJs) with strict on, except null checks (getElementById can return null).
  const plain = tsc(dir, { ...BASE, allowJs: true, checkJs: true, strict: true, strictNullChecks: false }, js);
  expect(plain.output, "JS snippets").toBe("");
  expect(plain.status).toBe(0);
});

test("no doc loads the library with a blocking script: the classic script has defer, the module is type=\"module\"", () => {
  const docs = ["README.md", "docs/readme.md", "dist/AGENTS.md", ...readdirSync("docs/sections").map((f) => `docs/sections/${f}`), ...readdirSync("dist/docs").filter((f) => f.endsWith(".md")).map((f) => `dist/docs/${f}`)];
  let seen = 0;
  for (const f of docs) {
    for (const [tag] of readFileSync(f, "utf8").matchAll(/<script\b[^>]*\bsrc=[^>]*>/g)) {
      seen++;
      expect(tag, f).toMatch(/\sdefer[\s>]|\sasync[\s>]|type="module"/);
    }
  }
  expect(seen, "script tags checked").toBeGreaterThanOrEqual(components.length);
});

// What "Import rules" says for a page that can't load the stylesheet, done word for word: in a component's CDN import
// snippet, the import map's URL and hash become the agentic-ui-inline.mjs ones (read from llms-full.txt), and the <link> goes.
test("agentic-ui-inline.mjs from llms-full.txt: its URL and hash in a CDN import snippet, with no <link>, renders styled", async ({ page }) => {
  const c = components.find((x) => x.name === "KpiTiles");
  const row = readFileSync("dist/llms-full.txt", "utf8").split("\n").find((l) => l.startsWith("|") && l.includes("/agentic-ui-inline.mjs`"))!;
  expect(row, "llms-full.txt has the file in a table").toBeTruthy();
  const [url, hash] = [/`(\/agentic-ui\/[^`]+)`/.exec(row)![1]!, /`(sha384-[^`]+)`/.exec(row)![1]!];
  const html = c.snippets.cdnImport.code.replace(/<link [^>]*>\n/, "")
    .replaceAll(json.cdn.files["agentic-ui.mjs"], url).replace(json.cdn.integrity["agentic-ui.mjs"], hash);
  expect(html).not.toContain("<link");
  const problems = watch(page);
  await serve(page, html);
  await page.goto(`${ORIGIN}/`);
  await rendered(page, c);
  expect(await page.locator(".aui-kpi__grid").evaluate((el) => getComputedStyle(el).display)).toBe("grid");
  expect(problems).toEqual([]);
});

for (const c of components) {
  test.describe(c.name, () => {
    const snippets = c.snippets;

    test("script tag: renders from the CDN files, with their integrity hashes", async ({ page }) => {
      const problems = watch(page);
      expect(snippets.scriptTag!.code).toContain(`integrity="${json.cdn.integrity["agentic-ui.js"]}"`);
      await serve(page, snippets.scriptTag!.code);
      await page.goto(`${ORIGIN}/`);
      await rendered(page, c);
      await expect(page.locator(c.tag)).toHaveCount(1);
      expect(problems).toEqual([]);
    });

    test("script tag: a CDN script that hangs blocks nothing after it; the tag renders once it arrives", async ({ page }) => {
      await serve(page, `${snippets.scriptTag!.code}\n<p id="after">After the snippet</p>\n<script>window.afterRan = true;</script>`);
      let release!: () => void;
      const arrived = new Promise<void>((r) => (release = r));
      await page.route(`${ORIGIN}${json.cdn.base}agentic-ui.js`, async (route) => {
        await arrived;
        await route.fulfill({ body: readFileSync(join(root, "dist/cdn/agentic-ui.js")), headers: { "content-type": "text/javascript", "access-control-allow-origin": "*" } });
      });
      await page.goto(`${ORIGIN}/`, { waitUntil: "commit" });
      await expect(page.locator("#after")).toBeVisible({ timeout: 3000 });
      await expect.poll(() => page.evaluate(() => (window as any).afterRan === true), { timeout: 3000 }).toBe(true);
      expect(await page.evaluate((tag) => customElements.get(tag) === undefined, c.tag), "the library hasn't arrived yet").toBe(true);
      release();
      await rendered(page, c);
    });

    test("CDN import map: renders with the same imports as npm", async ({ page }) => {
      const problems = watch(page);
      await serve(page, snippets.cdnImport!.code);
      await page.goto(`${ORIGIN}/`);
      await rendered(page, c);
      expect(problems).toEqual([]);
    });

    test("JS mount: bundled from the npm package, renders", async ({ page }) => {
      const problems = watch(page);
      const dir = consumer();
      writeFileSync(join(dir, "entry.js"), snippets.jsMount!.code);
      const r = await build({ entryPoints: [join(dir, "entry.js")], bundle: true, write: false, outdir: join(dir, "out"), format: "esm", logLevel: "silent", define: { "process.env.NODE_ENV": '"development"' } });
      const js = r.outputFiles.find((f) => f.path.endsWith(".js"))!.text;
      const css = r.outputFiles.find((f) => f.path.endsWith(".css"))?.text;
      expect(css, "the snippet imports the CSS").toBeTruthy();
      await serve(page, `<link rel="stylesheet" href="/out.css">\n<div id="${c.id}"></div>\n<script type="module" src="/out.js"></script>`,
        { "/out.js": { body: js, type: "text/javascript" }, "/out.css": { body: css!, type: "text/css" } });
      await page.goto(`${ORIGIN}/`);
      await rendered(page, c);
      expect(problems).toEqual([]);
    });

    test("React: bundled from the npm package, renders in StrictMode with no warnings", async ({ page }) => {
      const problems = watch(page);
      const dir = consumer();
      writeFileSync(join(dir, "example.tsx"), snippets.react!.code);
      const fn = /export function (\w+)\(/.exec(snippets.react!.code)![1]!;
      writeFileSync(join(dir, "entry.tsx"), [
        `import { StrictMode } from "react";`,
        `import { createRoot } from "react-dom/client";`,
        `import { ${fn} } from "./example.tsx";`,
        `createRoot(document.getElementById("root")!).render(<StrictMode><${fn} /></StrictMode>);`,
      ].join("\n"));
      const r = await build({ entryPoints: [join(dir, "entry.tsx")], bundle: true, write: false, outdir: join(dir, "out"), format: "esm", jsx: "automatic", logLevel: "silent", define: { "process.env.NODE_ENV": '"development"' } });
      const js = r.outputFiles.find((f) => f.path.endsWith(".js"))!.text;
      const css = r.outputFiles.find((f) => f.path.endsWith(".css"))!.text;
      await serve(page, `<link rel="stylesheet" href="/out.css">\n<div id="root"></div>\n<script type="module" src="/out.js"></script>`,
        { "/out.js": { body: js, type: "text/javascript" }, "/out.css": { body: css, type: "text/css" } });
      await page.goto(`${ORIGIN}/`);
      await rendered(page, c);
      expect(problems).toEqual([]);
    });
  });
}
