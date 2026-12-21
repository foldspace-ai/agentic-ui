// Builds dist/: ESM + .d.ts per subpath, agentic-ui.css (all inside @layer agentic-ui), and the CDN files.
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { releaseVersion } from "./version.mjs";

// The version the next release publishes (scripts/version.mjs), so the banner and the integrity hashes are its.
const pkg = { ...JSON.parse(readFileSync("package.json", "utf8")), version: releaseVersion() };
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist/cdn", { recursive: true });

const common = { bundle: true, target: "es2022", legalComments: "none", logLevel: "warning" };

// 1. CSS: core, primitives, then each component, inside one cascade layer so any plain CSS of the app wins. The comments
// stay in the source: this CSS also ships as text in ./inline and the CDN scripts, where every byte counts.
const rules = (f) => readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\n/gm, "").trim();
const componentCss = readdirSync("src/components").sort().map((d) => join("src/components", d, "styles.css")).filter(existsSync);
// The larger parts (ShowMore, SearchField, …) have a stylesheet of their own next to them.
const partCss = readdirSync("src/primitives").sort().filter((f) => f.endsWith(".css") && f !== "primitives.css").map((f) => join("src/primitives", f));
const css = ["src/core/base.css", "src/primitives/primitives.css", ...partCss, ...componentCss].map(rules).join("\n");
// Then, outside the layer, the guard against the host page's global element rules (src/core/guard.css explains it).
const guard = rules("src/core/guard.css");
const layered = `/*! @foldspace_npm/agentic-ui ${pkg.version} | MIT */\n@layer agentic-ui {\n${css}\n}\n${guard}\n`;
writeFileSync("dist/agentic-ui.css", layered);
writeFileSync("dist/cdn/agentic-ui.css", layered);
/** `import css from "agentic-ui:css"`: that whole stylesheet as text (./inline, and injectStyles in the CDN script). */
const cssModule = {
  name: "agentic-ui-css",
  setup(b) {
    b.onResolve({ filter: /^agentic-ui:css$/ }, () => ({ path: "agentic-ui.css", namespace: "agentic-ui-css" }));
    b.onLoad({ filter: /.*/, namespace: "agentic-ui-css" }, () => ({ contents: layered, loader: "text" }));
  },
};

// 2. npm entries: ESM with shared chunks, nothing minified, react external. process.env.NODE_ENV is left for the app's bundler.
await build({
  ...common, plugins: [cssModule],
  entryPoints: { index: "src/index.ts", elements: "src/elements/index.ts", react: "src/react/index.ts", inline: "src/inline/index.ts", reporter: "src/reporter/index.ts", testing: "src/testing/index.ts" },
  outdir: "dist", format: "esm", splitting: true, platform: "neutral", chunkNames: "chunks/[name]-[hash]",
  external: ["react", "react/*", "react-dom", "react-dom/*"],
});
// "use client" must be the first statement of the React entry (esbuild drops module directives).
const react = readFileSync("dist/react.js", "utf8");
if (!react.startsWith('"use client"')) writeFileSync("dist/react.js", `"use client";\n${react}`);

// 3. CDN: one ES module with everything, a classic script (window.AgenticUI, plus injectStyles with the CSS above), and
// ./inline as one ES module.
// Minified. No bundler comes after these files, so src/cdn/env.ts stands in for process.env.NODE_ENV (AUI_DEV turns the
// development checks on); it's module-scoped, so it adds no global.
const cdn = {
  ...common, plugins: [cssModule], minify: true, inject: ["src/cdn/env.ts"], define: { "process.env.NODE_ENV": "__aui_node_env" }, platform: "browser",
  banner: { js: `/*! @foldspace_npm/agentic-ui ${pkg.version} | MIT */` },
};
await build({ ...cdn, entryPoints: ["src/cdn/esm.ts"], outfile: "dist/cdn/agentic-ui.mjs", format: "esm" });
await build({ ...cdn, entryPoints: ["src/cdn/iife.ts"], outfile: "dist/cdn/agentic-ui.js", format: "iife" });
await build({ ...cdn, entryPoints: ["src/cdn/inline.ts"], outfile: "dist/cdn/agentic-ui-inline.mjs", format: "esm" });

// A classic script takes the page's charset, and a page may not say UTF-8: escapes only. esbuild escapes strings, not regexes.
const scripts = readdirSync("dist", { recursive: true }).filter((f) => /\.m?js$/.test(f));
// eslint-disable-next-line no-control-regex
const raw = scripts.filter((f) => /[^\x00-\x7f]/.test(readFileSync(join("dist", f), "utf8")));
if (raw.length) throw new Error(`Not plain ASCII: dist/${raw.join(", dist/")}. Write the character as \\uXXXX in the source (a regex, most likely).`);

// 4. Types: declarations mirror src/, plus one .d.ts per subpath.
execSync("npx tsc -p tsconfig.build.json", { stdio: "inherit" });
// Relative imports in the emitted declarations point at .js, like the code next to them.
const dts = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => d.isDirectory() ? dts(join(dir, d.name)) : d.name.endsWith(".d.ts") ? [join(dir, d.name)] : []);
for (const f of dts("dist")) writeFileSync(f, readFileSync(f, "utf8").replace(/(from\s+|import\()(["'])(\.{1,2}\/[^"']+)\.ts\2/g, "$1$2$3.js$2"));
writeFileSync("dist/elements.d.ts", 'export * from "./elements/index.js";\n');
writeFileSync("dist/react.d.ts", 'export * from "./react/index.js";\n');
writeFileSync("dist/inline.d.ts", 'export * from "./inline/index.js";\n');
writeFileSync("dist/reporter.d.ts", 'export * from "./reporter/index.js";\n');
writeFileSync("dist/testing.d.ts", 'export * from "./testing/index.js";\n');
// ./elements/jsx and ./elements/vue are typings only; an empty module lets `import "…/elements/jsx"` work in a bundler too.
for (const f of ["jsx", "vue"]) writeFileSync(`dist/elements/${f}.js`, "// Typings only: see the .d.ts next to this file.\nexport {};\n");

const size = (f) => `${(readFileSync(f).length / 1024).toFixed(1)} kB`;
console.log(["index.js", "elements.js", "react.js", "inline.js", "agentic-ui.css", "cdn/agentic-ui.mjs", "cdn/agentic-ui.js", "cdn/agentic-ui-inline.mjs"].map((f) => `dist/${f} ${size(`dist/${f}`)}`).join("\n"));
