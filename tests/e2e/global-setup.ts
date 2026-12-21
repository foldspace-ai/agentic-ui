// Bundles the fixtures that need a bundler (React 18/19, the surface test component, the primitives gallery, the data).
// The static fixtures use dist/ directly, like a customer page.
import { build } from "esbuild";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
// @ts-expect-error: a plain .mjs script
import { buildSite } from "../../scripts/build-site.mjs";

/** The whole stylesheet as text, as the build gives it to ./inline. */
const libraryCss = {
  name: "library-css",
  setup(b: import("esbuild").PluginBuild) {
    b.onResolve({ filter: /^agentic-ui:css$/ }, () => ({ path: "agentic-ui.css", namespace: "library-css" }));
    b.onLoad({ filter: /.*/, namespace: "library-css" }, () => ({ contents: readFileSync("dist/agentic-ui.css", "utf8"), loader: "text" }));
  },
};

export default async function globalSetup() {
  await buildSite(); // the library's site (site.spec.ts)
  const out = "tests/fixtures/.build";
  const common = { bundle: true, format: "esm" as const, target: "es2022", plugins: [libraryCss], logLevel: "warning" as const, define: { "process.env.NODE_ENV": '"development"' } };
  await build({ ...common, entryPoints: ["tests/fixtures/shared/kpi-data.ts"], outfile: `${out}/kpi-data.js`, format: "iife" });
  await build({ ...common, entryPoints: ["tests/fixtures/shared/react-app.ts"], outfile: `${out}/react19.js` });
  const r18 = resolve("tests/fixtures/react18/node_modules");
  await build({ ...common, entryPoints: ["tests/fixtures/shared/react-app.ts"], outfile: `${out}/react18.js`, alias: { react: `${r18}/react`, "react-dom": `${r18}/react-dom` } });
  // Every component in every form (every-form.spec.ts), against React 19 and 18.
  await build({ ...common, entryPoints: ["tests/fixtures/forms/main.ts"], outfile: `${out}/forms-react19.js` });
  await build({ ...common, entryPoints: ["tests/fixtures/forms/main.ts"], outfile: `${out}/forms-react18.js`, alias: { react: `${r18}/react`, "react-dom": `${r18}/react-dom` } });
  await build({ ...common, entryPoints: ["tests/fixtures/surface/main.ts"], outfile: `${out}/surface.js` });
  await build({ ...common, entryPoints: ["tests/fixtures/gallery/main.ts"], outfile: `${out}/gallery.js` });
  // One component in each of its examples (every-component.spec.ts).
  await build({ ...common, entryPoints: ["tests/fixtures/every/main.ts"], outfile: `${out}/every.js`, format: "iife" });
  // KpiTiles, Confirm and OnboardingCanvas with the theme their design was measured with (design.spec.ts).
  await build({ ...common, entryPoints: ["tests/fixtures/design/compare.ts"], outfile: `${out}/design-compare.js`, format: "iife" });
  // The rule "no component depends on form submission": each component in a sandbox="allow-scripts" frame.
  await build({ ...common, entryPoints: ["tests/fixtures/sandbox/frame.ts"], outfile: `${out}/sandbox-frame.js`, format: "iife" });
  // Confirm and OnboardingCanvas: data for the static pages, the React apps, the surface page.
  await build({ ...common, entryPoints: ["tests/fixtures/shared/components-data.ts"], outfile: `${out}/components-data.js`, format: "iife" });
  await build({ ...common, entryPoints: ["tests/fixtures/shared/react-components-app.ts"], outfile: `${out}/react19-components.js` });
  await build({ ...common, entryPoints: ["tests/fixtures/shared/react-components-app.ts"], outfile: `${out}/react18-components.js`, alias: { react: `${r18}/react`, "react-dom": `${r18}/react-dom` } });
  await build({ ...common, entryPoints: ["tests/fixtures/surface/onboarding.ts"], outfile: `${out}/surface-onboarding.js` });
  // React mount / unmount for the leak and performance pages.
  // A second version of the CDN files (the same build with another version string), for two versions on one page.
  mkdirSync(`${out}/v2`, { recursive: true });
  for (const f of ["agentic-ui.js", "agentic-ui.mjs"]) {
    const code = readFileSync(`dist/cdn/${f}`, "utf8");
    if (!code.startsWith("/*! @foldspace_npm/agentic-ui ")) throw new Error(`dist/cdn/${f} has no version banner`);
    writeFileSync(`${out}/v2/${f}`, code.replace(/^\/\*! @foldspace_npm\/agentic-ui [^ ]+/, "/*! @foldspace_npm/agentic-ui 9.9.0-two-versions"));
  }
  await build({ ...common, entryPoints: ["tests/fixtures/shared/every-data.ts"], outfile: `${out}/every-data.js`, format: "iife" });
  // Production React, like an app's real build (React's development build is several times slower).
  await build({ ...common, entryPoints: ["tests/fixtures/leaks/react.ts"], outfile: `${out}/leaks-react.js`, format: "iife", define: { "process.env.NODE_ENV": '"production"' }, minify: true });
}
