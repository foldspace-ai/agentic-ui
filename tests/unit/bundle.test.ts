// @vitest-environment node
// Importing one card bundles only that card, the core and the primitives it uses.
// The byte budgets are checked by size-limit on dist (npm run size).
import { build, type Plugin } from "esbuild";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

/** The whole stylesheet as text, what the build gives `agentic-ui:css`. */
const libraryCss: Plugin = {
  name: "library-css",
  setup(b) {
    b.onResolve({ filter: /^agentic-ui:css$/ }, () => ({ path: "agentic-ui.css", namespace: "library-css" }));
    b.onLoad({ filter: /.*/, namespace: "library-css" }, () => ({ contents: readFileSync("dist/agentic-ui.css", "utf8"), loader: "text" }));
  },
};

async function bundle(code: string, nodeEnv = "production") {
  const out = await build({
    stdin: { contents: code, resolveDir: process.cwd(), loader: "ts" },
    bundle: true, write: false, metafile: true, minify: true, format: "esm", platform: "browser",
    define: { "process.env.NODE_ENV": JSON.stringify(nodeEnv) },
    loader: { ".css": "text" }, plugins: [libraryCss],
    logLevel: "silent",
  });
  const output = Object.values(out.metafile!.outputs)[0]!;
  const inputs = Object.entries(output.inputs).filter(([, v]) => v.bytesInOutput > 0).map(([k]) => k);
  return { inputs, text: out.outputFiles![0]!.text };
}
const inputsFor = async (code: string) => (await bundle(code)).inputs;

/** Text only the development checks print. */
const DEV_TEXT = ["both data and defaultData", "unknown label", "unknown part", "should be a", "is missing", "render failed"];

describe("tree shaking", () => {
  it("KpiTiles pulls no other component, no framework entry and no unused primitive", async () => {
    const inputs = await inputsFor('import { KpiTiles } from "./src/index.ts"; console.log(KpiTiles);');
    expect(inputs.some((f) => f.includes("src/components/kpi-tiles/"))).toBe(true);
    expect(inputs.filter((f) => /src\/components\//.test(f) && !f.includes("kpi-tiles"))).toEqual([]);
    expect(inputs.filter((f) => /src\/(react|elements|inline)\//.test(f))).toEqual([]);
    const unused = ["Select", "Toggle", "Checkbox", "Chip", "TextField", "Textarea", "Avatar", "ProgressBar", "IconButton", "Badge"];
    expect(inputs.filter((f) => unused.some((u) => f.endsWith(`src/primitives/${u}.ts`)))).toEqual([]);
    expect(inputs.filter((f) => f.endsWith("schemas.gen.ts") || f.endsWith("core/validate.ts"))).toEqual([]);
  });

  for (const [name, dir] of [["Confirm", "confirm"], ["OnboardingCanvas", "onboarding-canvas"], ["EntityCard", "entity-card"], ["RecordsList", "records-list"], ["DataTable", "data-table"], ["Timeline", "timeline"], ["JobProgress", "job-progress"], ["Chart", "chart"], ["ReportCanvas", "report-canvas"], ["FormApproval", "form-approval"], ["Wizard", "wizard"], ["FormCanvas", "form-canvas"], ["CustomCanvas", "custom-canvas"], ["CodeCanvas", "code-canvas"], ["Comparison", "comparison"], ["AskUserQuestion", "ask-user-question"], ["Picker", "picker"], ["Checklist", "checklist"], ["FileUpload", "file-upload"], ["TableCanvas", "table-canvas"], ["ArticleCanvas", "article-canvas"]]) {
    it(`${name} pulls no other component and no framework entry`, async () => {
      const inputs = await inputsFor(`import { ${name} } from "./src/index.ts"; console.log(${name});`);
      expect(inputs.some((f) => f.includes(`src/components/${dir}/`))).toBe(true);
      expect(inputs.filter((f) => /src\/components\//.test(f) && !f.includes(`src/components/${dir}/`))).toEqual([]);
      expect(inputs.filter((f) => /src\/(react|elements|inline)\//.test(f))).toEqual([]);
    });
  }

  it("applyTheme alone pulls no component and no primitive", async () => {
    const inputs = await inputsFor('import { applyTheme } from "./src/index.ts"; console.log(applyTheme);');
    expect(inputs.filter((f) => /src\/(components|primitives)\//.test(f))).toEqual([]);
  });

  // In the published package many files are one chunk, so a bundler keeps every top-level line there that might do something:
  // a label read from another object, or spread from it, is one.
  it("from the published package: applyTheme or Button alone carries no component's words", async () => {
    const lib = await import("../../src/index.ts");
    const words = Object.values(lib).flatMap((c) => Object.values((c as { def?: { labels?: object } })?.def?.labels ?? {}))
      .filter((w): w is string => typeof w === "string" && w.length > 7);
    expect(words.length).toBeGreaterThan(200);
    for (const name of ["applyTheme", "Button"]) {
      const { text } = await bundle(`import { ${name} } from "./dist/index.js"; console.log(${name});`);
      expect(words.filter((w) => text.includes(JSON.stringify(w))), name).toEqual([]);
    }
  });

  it("a primitive alone (Button) pulls no component, no theme engine and no other primitive's code", async () => {
    const inputs = await inputsFor('import { Button } from "./src/index.ts"; console.log(Button);');
    expect(inputs.some((f) => f.endsWith("src/primitives/Button.ts"))).toBe(true);
    expect(inputs.filter((f) => /src\/components\//.test(f))).toEqual([]);
    expect(inputs.filter((f) => /src\/core\/(define|theme|validate|schema-check|schemas\.gen|state|format)\.ts$/.test(f))).toEqual([]);
    const others = ["Select", "Toggle", "Checkbox", "Chip", "TextField", "Textarea", "Avatar", "ProgressBar", "Card", "ErrorState", "EmptyState", "Skeleton", "Sparkline", "Badge"];
    expect(inputs.filter((f) => others.some((u) => f.endsWith(`src/primitives/${u}.ts`)))).toEqual([]);
  });
});

describe("production builds drop the development checks", () => {
  it("KpiTiles with NODE_ENV=production carries no schema checker and no warning text", async () => {
    const { inputs, text } = await bundle('import { KpiTiles } from "./src/index.ts"; console.log(KpiTiles);');
    expect(inputs.filter((f) => /core\/(schema-check|schemas\.gen|validate)\.ts$/.test(f))).toEqual([]);
    expect(DEV_TEXT.filter((t) => text.includes(t))).toEqual([]);
  });

  it("the same import in development keeps them (the warnings exist where they help)", async () => {
    const { inputs, text } = await bundle('import { KpiTiles } from "./src/index.ts"; console.log(KpiTiles);', "development");
    expect(inputs.some((f) => f.endsWith("core/schema-check.ts"))).toBe(true);
    expect(DEV_TEXT.filter((t) => !text.includes(t) && t !== "should be a" && t !== "is missing")).toEqual([]);
  });

  it("validate() still works in production: it brings its own schemas and checker", async () => {
    const { inputs } = await bundle('import { validate } from "./src/index.ts"; console.log(validate);');
    expect(inputs.some((f) => f.endsWith("core/schema-check.ts"))).toBe(true);
    expect(inputs.some((f) => f.endsWith("core/schemas.gen.ts"))).toBe(true);
  });
});

describe("the stylesheet text is only where a component adds it", () => {
  const css = readFileSync("dist/agentic-ui.css", "utf8");
  /** Some rule text of the stylesheet, as it would show up in a bundle (minified files keep the string as is). */
  const carriesCss = (text: string) => text.includes("@layer agentic-ui") || text.includes(".aui-kpi__card {") || text.includes(".aui-kpi__card{");

  it("the built CSS has one comment, the licence line, in every file that carries it; the rules are the source's", () => {
    const strip = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\s+/g, " ");
    const comments = (text: string) => text.match(/\/\*[\s\S]*?\*\//g);
    expect(comments(css)).toEqual([expect.stringMatching(/^\/\*! @foldspace_npm\/agentic-ui \S+ \| MIT \*\/$/)]);
    expect(readFileSync("dist/cdn/agentic-ui.css", "utf8")).toBe(css);
    const sources = ["src/core/base.css", "src/primitives/primitives.css", ...readdirSync("src/components").map((c) => `src/components/${c}/styles.css`).filter(existsSync), "src/core/guard.css"];
    for (const f of sources) expect(strip(css), f).toContain(strip(readFileSync(f, "utf8")).trim());
    // As text inside the scripts: the same stylesheet, so a comment of the source is nowhere.
    for (const f of ["inline.js", "cdn/agentic-ui.js", "cdn/agentic-ui-inline.mjs"]) expect(readFileSync(`dist/${f}`, "utf8"), f).not.toContain("Logical properties only, so RTL mirrors");
  });

  it('".", "./react" and "./elements" import no CSS file and carry none of its text', async () => {
    for (const entry of ["./src/index.ts", "./src/react/index.ts", "./src/elements/index.ts"]) {
      const { inputs, text } = await bundle(`import * as m from "${entry}"; console.log(m);`);
      expect(inputs.filter((f) => f.includes(".css")), entry).toEqual([]);
      expect(carriesCss(text), entry).toBe(false);
    }
  });

  it("one component from \"./inline\" brings the stylesheet and no other component", async () => {
    const { inputs, text } = await bundle('import { KpiTiles } from "./src/inline/index.ts"; console.log(KpiTiles);');
    expect(carriesCss(text)).toBe(true);
    expect(inputs.filter((f) => /src\/components\//.test(f) && !f.includes("kpi-tiles"))).toEqual([]);
  });

  it("a helper from \"./inline\" (applyTheme) brings neither", async () => {
    const { inputs, text } = await bundle('import { applyTheme } from "./src/inline/index.ts"; console.log(applyTheme);');
    expect(carriesCss(text)).toBe(false);
    expect(inputs.filter((f) => /src\/components\//.test(f))).toEqual([]);
  });

  it("the built files: the text is in inline.js (npm), agentic-ui-inline.mjs and agentic-ui.js (injectStyles), nowhere else", () => {
    /** An npm entry and every chunk it loads. */
    const loads = (file: string, seen = new Set<string>()): string => {
      if (seen.has(file)) return "";
      seen.add(file);
      const text = readFileSync(`dist/${file}`, "utf8");
      const next = [...text.matchAll(/from\s*"\.\/([^"]+)"|import\s*"\.\/([^"]+)"/g)].map((m) => (m[1] ?? m[2])!);
      return text + next.map((f) => loads(file.startsWith("chunks/") ? `chunks/${f}` : f, seen)).join("\n");
    };
    for (const f of ["index.js", "react.js", "elements.js", "reporter.js", "testing.js"]) expect(carriesCss(loads(f)), f).toBe(false);
    expect(carriesCss(loads("inline.js"))).toBe(true);
    expect(readdirSync("dist/chunks").filter((f) => carriesCss(readFileSync(`dist/chunks/${f}`, "utf8")))).toEqual([]);
    expect(carriesCss(readFileSync("dist/cdn/agentic-ui.mjs", "utf8"))).toBe(false);
    expect(carriesCss(readFileSync("dist/cdn/agentic-ui.js", "utf8"))).toBe(true);
    const inline = readFileSync("dist/cdn/agentic-ui-inline.mjs", "utf8");
    expect(carriesCss(inline)).toBe(true);
    expect(inline).toContain(css.slice(css.indexOf("@layer agentic-ui {"), css.indexOf("@layer agentic-ui {") + 60).split("\n")[0]);
    expect(inline).not.toMatch(/customElements\.define/);
  });
});

describe("flow events: nothing in the library sends anything", () => {
  it('the reporter is only in "./reporter": ".", "./elements", "./react" and "./inline" carry no sending code', async () => {
    for (const entry of ["./src/index.ts", "./src/elements/index.ts", "./src/react/index.ts", "./src/inline/index.ts"]) {
      const { inputs, text } = await bundle(`import * as m from "${entry}"; console.log(m);`);
      expect(inputs.filter((f) => f.includes("src/reporter/")), entry).toEqual([]);
      expect(["sendBeacon", "keepalive", "fetch(", "XMLHttpRequest", "WebSocket"].filter((t) => text.includes(t)), entry).toEqual([]);
    }
  });

  it("the reporter alone pulls no component", async () => {
    const inputs = await inputsFor('import { createReporter } from "./src/reporter/index.ts"; console.log(createReporter);');
    expect(inputs.some((f) => f.includes("src/reporter/"))).toBe(true);
    expect(inputs.filter((f) => /src\/(components|primitives)\//.test(f))).toEqual([]);
  });
});
