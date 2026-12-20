// The development warnings (bad data, an unknown label) reach the console wherever an app is developed, and nowhere else:
// - a real Vite dev server, and esbuild with NODE_ENV defined: the bundler replaces process.env.NODE_ENV, and the browser
//   has no `process`. (webpack does the same; Next.js also gives the browser a `process`; Jest and Node have a real one.)
// - no bundler at all (an import map to the npm file): no NODE_ENV to read, so no warning, and no crash, also when the
//   page has a `process` of its own with no env.
// - a Vite production build: silent, and the checks aren't in the file.
import { expect, test, type Page } from "@playwright/test";
import { build as esbuild } from "esbuild";
import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer as tcpServer, type AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { build, createServer, type InlineConfig, type ViteDevServer } from "vite";

// One app folder per worker: browsers and repeats can run side by side.
const FROM = `/tests/fixtures/.build/dev-warnings-${process.env.TEST_PARALLEL_INDEX ?? 0}`;
const APP = resolve(`.${FROM}`);
const PROPS = '{ data: { title: "T", metrics: "not a list" }, labels: { nope: "x" } }';
const CODE = {
  js: `import { KpiTiles } from "@foldspace_npm/agentic-ui";
KpiTiles.mount(document.getElementById("app"), ${PROPS});`,
  react: `import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { KpiTiles } from "@foldspace_npm/agentic-ui/react";
createRoot(document.getElementById("app")).render(createElement(KpiTiles, ${PROPS}));`,
};
const KINDS = ["js", "react"] as const;
/** Text only the development checks print (the same words as tests/unit/bundle.test.ts). */
const DEV_TEXT = ["both data and defaultData", "unknown label", "unknown part"];
const vite: InlineConfig = { root: APP, configFile: false, logLevel: "error", cacheDir: join(APP, "cache") };

const html = (script: string) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>dev warnings</title></head><body><div id="app"></div>${script}</body></html>`;

// One app and one Vite server for the file.
test.describe.configure({ mode: "default" });
let server: ViteDevServer;
let origin = "";

/** A free port. Vite writes its port into the page (for its WebSocket), so it needs the real one, not 0. */
const freePort = () => new Promise<number>((done) => {
  const s = tcpServer().listen(0, "127.0.0.1", () => { const { port } = s.address() as AddressInfo; s.close(() => done(port)); });
});

test.beforeAll(async () => {
  rmSync(APP, { recursive: true, force: true });
  mkdirSync(APP, { recursive: true });
  // The packed package in node_modules, like an app's install (so Vite pre-bundles it); React comes from the repo root.
  cpSync("tests/fixtures/.build/package", join(APP, "node_modules/@foldspace_npm/agentic-ui"), { recursive: true });
  writeFileSync(join(APP, "package.json"), '{ "name": "app", "private": true, "type": "module" }');
  for (const k of KINDS) {
    writeFileSync(join(APP, `${k}.js`), CODE[k]);
    writeFileSync(join(APP, `${k}.html`), html(`<script type="module" src="/${k}.js"></script>`));
  }
  writeFileSync(join(APP, "import-map.html"), html(`<script type="importmap">{ "imports": { "@foldspace_npm/agentic-ui": "${FROM}/node_modules/@foldspace_npm/agentic-ui/index.js" } }</script><script type="module" src="${FROM}/js.js"></script>`));
  const port = await freePort();
  origin = `http://127.0.0.1:${port}`;
  // No file watching: the other tests write into the same folder. React is outside it (fs.strict).
  server = await createServer({ ...vite, server: { host: "127.0.0.1", port, strictPort: true, watch: null, fs: { strict: false } } });
  await server.listen();
});
test.afterAll(async () => {
  await server?.close();
  rmSync(APP, { recursive: true, force: true });
});

/** Opens url, waits for the component, and returns what the library warned and what broke. */
async function open(page: Page, url: string) {
  const warnings: string[] = [], errors: string[] = [];
  page.on("console", (m) => { if (m.text().startsWith("[agentic-ui]")) warnings.push(m.text()); });
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(url);
  await expect(page.locator('.aui-kpi[data-state="ready"]'), errors.join()).toHaveCount(1);
  return { warnings, errors };
}

const WARNS = [expect.stringContaining('[agentic-ui] KpiTiles: unknown label "nope"'), expect.stringMatching(/^\[agentic-ui\] KpiTiles: data\.metrics /)];

for (const k of KINDS) {
  test(`a real Vite dev server (${k}): bad data and an unknown label warn`, async ({ page }) => {
    expect(await open(page, `${origin}/${k}.html`)).toEqual({ warnings: WARNS, errors: [] });
  });

  test(`esbuild with NODE_ENV=development defined (${k}): they warn`, async ({ page }) => {
    await esbuild({ absWorkingDir: APP, entryPoints: [`${k}.js`], bundle: true, outfile: join(APP, `esbuild-${k}.js`), format: "esm", platform: "browser", logLevel: "error", define: { "process.env.NODE_ENV": '"development"' } });
    writeFileSync(join(APP, `esbuild-${k}.html`), html(`<script type="module" src="${FROM}/esbuild-${k}.js"></script>`));
    expect(await open(page, `${FROM}/esbuild-${k}.html`)).toEqual({ warnings: WARNS, errors: [] });
  });

  test(`a Vite production build (${k}): silent, and the checks aren't in it`, async ({ page }) => {
    const before = process.env.NODE_ENV;
    process.env.NODE_ENV = "production"; // the dev server above set it to development for this process
    try {
      await build({ ...vite, base: `${FROM}/out-${k}/`, build: { outDir: join(APP, `out-${k}`), rollupOptions: { input: join(APP, `${k}.html`) } } });
    } finally { process.env.NODE_ENV = before; }
    const scripts: Promise<string>[] = [];
    page.on("response", (r) => { if (r.url().endsWith(".js")) scripts.push(r.text()); });
    expect(await open(page, `${FROM}/out-${k}/${k}.html`)).toEqual({ warnings: [], errors: [] });
    const code = (await Promise.all(scripts)).join("\n");
    expect(code).toContain("aui-kpi");
    expect(DEV_TEXT.filter((t) => code.includes(t))).toEqual([]);
  });
}

test("no bundler (an import map to the npm file), no `process` in the page: it renders, with no warning and no error", async ({ page }) => {
  expect(await open(page, `${FROM}/import-map.html`)).toEqual({ warnings: [], errors: [] });
});

test("no bundler, and the page has a `process` without env: the same", async ({ page }) => {
  await page.addInitScript(() => { (window as any).process = {}; });
  expect(await open(page, `${FROM}/import-map.html`)).toEqual({ warnings: [], errors: [] });
});
