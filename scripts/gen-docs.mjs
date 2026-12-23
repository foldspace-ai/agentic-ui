// The AI files, generated from the code (never hand-written per component). Run by `npm run build`, after the bundles.
//   dist/components.json         every component: when to use it, data + props as JSON Schema, events, states, parts,
//                                labels, reports, owners, an example and four snippets (validates against components.schema.json)
//   dist/components.schema.json  the JSON Schema of components.json (docs/components.schema.json)
//   dist/llms.txt                a short index: a link per component and guide, for this exact version
//   dist/llms-full.txt           everything as text, in one file
//   dist/docs/<tag>.md           one page per component
//   dist/docs/best-practices.md  every use case: which component, why, and why not the closest other one
//   dist/docs/use-cases/<component>/*.json   what to pass for each use case (site/examples/)
//   dist/docs/agents/*.md        one page per agent framework, from docs/agents/
//   dist/docs/themes/*.md        how to use an app's own theme (shadcn/ui, Tailwind, MUI, CSS variables), from docs/themes/
//   dist/custom-elements.json    the web-components manifest (editors read it for autocomplete)
//   dist/AGENTS.md               the consumer guide (how to use the package; the repo root's AGENTS.md is for contributors)
//   README.md                    in the repo root, from docs/readme.md (this version's CDN hashes and snippets)
// dist/ is the npm package (scripts/package-dist.mjs adds its package.json, README and LICENSE), so every path these
// files name is a path in the installed package: llms.txt, not dist/llms.txt.
// Sources: each src/components/<dir>/ (the definition, types.ts JSDoc, labels JSDoc, schema.json, fixtures.ts) and the
// shared, hand-written sections in docs/ (when and why to use each component, Which one?, import rules, common mistakes, inside your agent, file upload, sizes, server rendering, styling, testing).
// A new component folder needs no change here.
//   node scripts/gen-docs.mjs [--out dist] [--agents dist/AGENTS.md] [--readme README.md]
import { build } from "esbuild";
import ts from "typescript";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { readBestPractices } from "./best-practices.mjs";
import { isReleased, releaseVersion } from "./version.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const r = (...p) => join(ROOT, ...p);
const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const OUT = arg("--out", r("dist"));
const AGENTS = arg("--agents", join(OUT, "AGENTS.md"));
const README = arg("--readme", r("README.md"));

const pkg = JSON.parse(readFileSync(r("package.json"), "utf8"));
const NAME = pkg.name;
const REPO = pkg.repository.url.replace(/^git\+|\.git$/g, "");
/** The version the next release publishes (package.json moved by the pending changesets): what the docs describe. */
const VERSION = releaseVersion(ROOT);
/** Where a page without a bundler loads the package's cdn/ files from: the app's own server, so no other domain is in its
 * Content-Security-Policy (one line to change when our own CDN exists). */
const CDN_BASE = `/agentic-ui/${VERSION}/`;
// agentic-ui-inline.mjs: the components with the stylesheet inside, for places the CSS file can't load.
const CDN_FILES = ["agentic-ui.js", "agentic-ui.mjs", "agentic-ui.css", "agentic-ui-inline.mjs"];
const IMPORTS = { core: NAME, react: `${NAME}/react`, elements: `${NAME}/elements`, inline: `${NAME}/inline`, css: `${NAME}/agentic-ui.css` };
/** The shared, hand-written sections, in the order they appear. */
const SECTIONS = [
  ["One action or several", "one-action-or-several.md"],
  ["Import rules", "import-rules.md"],
  ["Common mistakes", "common-mistakes.md"],
  ["Inside your agent", "inside-your-agent.md"],
  ["WebMCP", "webmcp.md"],
  ["File upload", "file-upload.md"],
  ["Sizes", "sizes.md"],
  ["Server rendering (Next.js)", "server-rendering.md"],
  ["Styling", "styling.md"],
  ["Parts", "parts.md"],
  ["Flow events", "flow-events.md"],
  ["Testing (an AI agent, Playwright, Jest, Testing Library)", "testing.md"],
];
/** What each view state shows (shared by every component; the values come from the ViewState type). */
const STATE_SHOWS = {
  ready: "The data. The default.",
  loading: "The component's own card with a skeleton in its shape (the title when the data has one).",
  empty: "An empty block: title, text, an icon and an optional action button (onClick).",
  error: "An error block with the text, optional details and \"Try again\" when retry is given (retry is called once per press).",
};
const SHARED_EVENTS = new Set(["ready", "retry", "screenChange", "track"]);
/** The flow event detail (aui-track / onTrack), field by field, in the order TrackDetail declares them. */
const FLOW_EVENTS = {
  domEvent: "aui-track",
  callback: "onTrack",
  detail: {
    component: { type: "string", doc: "The component's name, e.g. \"Confirm\". A canvas's card reports as the canvas." },
    flowId: { type: "string", doc: "One per mounted component: the same across update() and changes of size." },
    event: { type: "string", doc: "One of the component's tracks, e.g. \"confirmed\"." },
    at: { type: "number", doc: "When it happened, in ms since 1970 (Date.now())." },
    msSinceShown: { type: "number", doc: "Milliseconds since shown (0 on shown). On confirmed / cancelled: the time to decide (on a second confirmed, since shown too)." },
    surface: { type: "\"canvas\" | \"card\"", doc: "Where it happened: a canvas, or a card (every card, a canvas's .Card, and a canvas with no room)." },
    step: { type: "string", optional: true, doc: "On step events: the step's id." },
    stepIndex: { type: "number", optional: true, doc: "On step events: the step's position, from 0." },
    outcome: { type: "string", optional: true, doc: "On the event that ends the flow: its name (confirmed, cancelled, finished, left). After a confirmed whose change failed (failed), the flow goes on." },
    values: { type: "Record<string, unknown>", optional: true, doc: "Field values the user entered. Never a password field or a field the data marks sensitive: true." },
  },
};

const pascal = (s) => s.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join("");
const camel = (s) => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const kebab = (s) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// ---------------------------------------------------------------- loading the definitions

/** The component (its definition) and its fixtures, by bundling the folder and importing the result. */
async function loadComponent(dir) {
  const index = r("src/components", dir, "index.ts");
  const fixtures = r("src/components", dir, "fixtures.ts");
  if (!existsSync(fixtures)) throw new Error(`gen-docs: src/components/${dir}/fixtures.ts is missing (fixtures.default feeds the example and the snippets).`);
  const out = await build({
    stdin: { contents: `export * from ${JSON.stringify(index)};\nexport { fixtures as __fixtures } from ${JSON.stringify(fixtures)};\n`, resolveDir: ROOT, loader: "ts" },
    bundle: true, write: false, format: "esm", platform: "neutral", target: "es2022", logLevel: "silent",
    define: { "process.env.NODE_ENV": '"production"' },
  });
  const mod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString("base64")}`);
  const all = Object.values(mod).filter((v) => v && typeof v === "object" && v.def && typeof v.mount === "function");
  const C = all.find((v) => v.name === pascal(dir)) ?? all[0];
  if (!C) throw new Error(`gen-docs: src/components/${dir}/index.ts exports no component.`);
  const example = mod.__fixtures?.default;
  if (!example) throw new Error(`gen-docs: src/components/${dir}/fixtures.ts has no fixtures.default.`);
  return { C, example };
}

// ---------------------------------------------------------------- TypeScript: props, JSDoc, label docs

function program(files) {
  const cfg = ts.readConfigFile(r("tsconfig.json"), ts.sys.readFile);
  const { options } = ts.parseJsonConfigFileContent(cfg.config, ts.sys, ROOT);
  return ts.createProgram(files, { ...options, noEmit: true });
}

const docOf = (sym, checker) => ts.displayPartsToString(sym.getDocumentationComment(checker)).trim();

function exportedType(prog, file, name) {
  const checker = prog.getTypeChecker();
  const sf = prog.getSourceFile(file);
  const mod = sf && checker.getSymbolAtLocation(sf);
  const sym = mod && checker.getExportsOfModule(mod).find((s) => s.name === name);
  if (!sym) return undefined;
  const target = sym.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(sym) : sym;
  return checker.getDeclaredTypeOfSymbol(target);
}

const FLAGS = ts.TypeFormatFlags.NoTruncation | ts.TypeFormatFlags.UseAliasDefinedOutsideCurrentScope;

/** A TypeScript type as JSON Schema (the subset props need). Functions keep their signature in x-function. */
function toSchema(t, checker, ctx, depth = 0) {
  const text = checker.typeToString(t, undefined, FLAGS);
  if (text === ctx.dataType) return { $ref: `#/definitions/${ctx.dataType}` };
  if (/CSSStyleDeclaration/.test(text)) return { anyOf: [{ type: "string" }, { type: "object", description: "CSS properties, camelCase." }] };
  if (t.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown)) return {};
  if (t.flags & ts.TypeFlags.StringLiteral || t.flags & ts.TypeFlags.NumberLiteral) return { const: t.value };
  if (t.flags & ts.TypeFlags.BooleanLiteral) return { const: text === "true" };
  if (t.flags & ts.TypeFlags.String) return { type: "string" };
  if (t.flags & ts.TypeFlags.Number) return { type: "number" };
  if (t.flags & ts.TypeFlags.Boolean) return { type: "boolean" };
  if (t.isUnion()) {
    const parts = t.types.filter((x) => !(x.flags & (ts.TypeFlags.Undefined | ts.TypeFlags.Null)));
    const bools = parts.filter((x) => x.flags & ts.TypeFlags.BooleanLiteral);
    const rest = parts.filter((x) => !(x.flags & ts.TypeFlags.BooleanLiteral));
    const schemas = [...rest.map((x) => toSchema(x, checker, ctx, depth)), ...(bools.length === 2 ? [{ type: "boolean" }] : bools.map((x) => toSchema(x, checker, ctx, depth)))];
    if (schemas.length === 1) return schemas[0];
    if (schemas.every((s) => "const" in s)) {
      const values = schemas.map((s) => s.const);
      const types = [...new Set(values.map((v) => typeof v))];
      return types.length === 1 ? { type: types[0], enum: values } : { enum: values };
    }
    return { anyOf: schemas };
  }
  if (t.getCallSignatures().length) return { "x-function": text };
  if (checker.isArrayType(t)) return { type: "array", items: toSchema(checker.getTypeArguments(t)[0], checker, ctx, depth + 1) };
  if (t.flags & ts.TypeFlags.Object) {
    if (depth > 4) return { type: "object" };
    const out = { type: "object" };
    const props = checker.getPropertiesOfType(t);
    if (props.length) {
      out.properties = {};
      const required = [];
      for (const p of props) {
        const decl = p.valueDeclaration ?? p.declarations?.[0];
        const pt = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(p, decl));
        out.properties[p.name] = toSchema(pt, checker, ctx, depth + 1);
        const doc = docOf(p, checker);
        if (doc) out.properties[p.name].description = doc;
        if (!(p.flags & ts.SymbolFlags.Optional)) required.push(p.name);
      }
      if (required.length) out.required = required;
    }
    const index = checker.getIndexInfosOfType(t)[0];
    if (index) out.additionalProperties = toSchema(index.type, checker, ctx, depth + 1);
    return out;
  }
  return { description: text };
}

/** The props of <Name>Props: callbacks (on…) apart, each with its type, doc (BaseProps' doc when not redeclared) and schema. */
function readProps(prog, typesFile, name, base) {
  const checker = prog.getTypeChecker();
  const type = exportedType(prog, typesFile, `${name}Props`);
  if (!type) throw new Error(`gen-docs: ${relative(ROOT, typesFile)} exports no ${name}Props.`);
  const ctx = { dataType: `${name}Data` };
  const props = [];
  for (const p of checker.getPropertiesOfType(type)) {
    const decl = p.valueDeclaration ?? p.declarations?.[0];
    const t = checker.getNonNullableType(checker.getTypeOfSymbolAtLocation(p, decl));
    const callback = /^on[A-Z]/.test(p.name) && t.getCallSignatures().length > 0;
    props.push({
      name: p.name,
      optional: !!(p.flags & ts.SymbolFlags.Optional),
      type: checker.typeToString(t, undefined, FLAGS),
      doc: docOf(p, checker) || base.get(p.name) || "",
      callback,
      example: callback ? ts.displayPartsToString(p.getJsDocTags(checker).find((t) => t.name === "example")?.text).trim() : undefined,
      schema: callback ? undefined : toSchema(t, checker, ctx),
    });
  }
  const order = [...base.keys()];
  const rank = (n) => (order.includes(n) ? order.indexOf(n) : order.length);
  return props.sort((a, b) => rank(a.name) - rank(b.name));
}

function baseDocs(prog) {
  const checker = prog.getTypeChecker();
  const type = exportedType(prog, r("src/core/types.ts"), "BaseProps");
  const props = checker.getPropertiesOfType(type);
  // TypeScript lists a union's values in the order it first meets them: here first, so no component's words change it.
  for (const p of props) checker.getTypeOfSymbol(p);
  return new Map(props.map((p) => [p.name, docOf(p, checker)]));
}

/** The members of the ViewState union, as written in src/core/types.ts, by kind. */
function viewStates(prog) {
  const sf = prog.getSourceFile(r("src/core/types.ts"));
  const decl = sf.statements.find((s) => ts.isTypeAliasDeclaration(s) && s.name.text === "ViewState");
  const out = {};
  for (const m of ts.isUnionTypeNode(decl.type) ? decl.type.types : [decl.type]) {
    const text = m.getText(sf).replace(/\s+/g, " ");
    const kind = ts.isLiteralTypeNode(m) && ts.isStringLiteral(m.literal) ? m.literal.text : /kind: "(\w+)"/.exec(text)?.[1];
    if (kind) out[kind] = text;
  }
  return out;
}

/** JSDoc of each key of the object literal (in the given files) whose keys are exactly `keys`. */
function objectDocs(prog, files, keys) {
  const want = [...keys].sort().join(",");
  const docs = new Map();
  for (const file of files) {
    const sf = prog.getSourceFile(file);
    if (!sf) continue;
    const visit = (node) => {
      if (ts.isObjectLiteralExpression(node)) {
        const names = node.properties.map((p) => p.name && ts.isIdentifier(p.name) ? p.name.text : p.name && ts.isStringLiteral(p.name) ? p.name.text : "");
        if ([...names].sort().join(",") === want) {
          for (const p of node.properties) {
            const doc = ts.getJSDocCommentsAndTags(p).map((d) => (typeof d.comment === "string" ? d.comment : ts.getTextOfJSDocComment(d.comment) ?? "")).join(" ").trim();
            if (doc) docs.set(p.name.text, doc);
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return docs;
}

/** Every key of a string-literal union type (e.g. KpiTilesPart), or undefined. */
function literalKeys(prog, file, name) {
  const t = exportedType(prog, file, name);
  if (!t) return undefined;
  const parts = t.isUnion() ? t.types : [t];
  return parts.filter((x) => x.flags & ts.TypeFlags.StringLiteral).map((x) => x.value);
}

// ---------------------------------------------------------------- snippets

const IDENT = /^[A-Za-z_$][\w$]*$/;
/** A value as a JS object literal (bare keys, double quotes), indented like hand-written code. */
function lit(v, ind = "", json = false) {
  const inner = `${ind}  `;
  if (Array.isArray(v)) {
    if (!v.length) return "[]";
    const flat = `[${v.map((x) => lit(x, inner, json)).join(", ")}]`;
    if (!flat.includes("\n") && flat.length + ind.length <= 100) return flat;
    return `[\n${v.map((x, i) => `${inner}${lit(x, inner, json)}${json && i === v.length - 1 ? "" : ","}`).join("\n")}\n${ind}]`;
  }
  if (v && typeof v === "object") {
    const entries = Object.entries(v).filter(([, x]) => x !== undefined);
    if (!entries.length) return "{}";
    const key = (k) => (IDENT.test(k) && !json ? k : JSON.stringify(k));
    const flat = `{ ${entries.map(([k, x]) => `${key(k)}: ${lit(x, inner, json)}`).join(", ")} }`;
    if (!flat.includes("\n") && flat.length + ind.length <= 100) return flat;
    return `{\n${entries.map(([k, x], i) => `${inner}${key(k)}: ${lit(x, inner, json)}${json && i === entries.length - 1 ? "" : ","}`).join("\n")}\n${ind}}`;
  }
  return JSON.stringify(v);
}
const inHtml = (s) => s.replace(/<\//g, "<\\/");
/** A prop in JSX: text="as is" when that reads the same, else text={an expression}. */
const jsx = (k, x) => (typeof x === "string" && !/["&\\\n]/.test(x) ? `${k}="${x}"` : `${k}={${lit(x, "        ")}}`);

/** The events that are this component's own: without the ones every component has. */
export const ownEvents = (c) => c.events.filter((e) => !SHARED_EVENTS.has(e.name));

/**
 * The callbacks a component looks for (`typeof props.onRun === "function"` in its source), because it draws or does something
 * only with them. On the tag a listener isn't enough for these: the code sets them with update().
 */
const lookedFor = (id) => new Set(readdirSync(r("src/components", id)).filter((f) => f.endsWith(".ts"))
  .flatMap((f) => [...readFileSync(r("src/components", id, f), "utf8").matchAll(/typeof\s+(?:\w+\.)*props\.(on[A-Z]\w*)/g)].map((m) => m[1])));

/** An example's data as the JSON an agent sends. */
export const dataJson = (data) => lit(data, "", true);

/**
 * The four snippets of one example: `props` is { data } plus any other prop as plain JSON (locale, a saved answer, …), and
 * `c` is the component's entry in components.json. The docs show the default example; the site shows several (site/examples/).
 * `returns`: what the app answers, for an example about that: { submit, retry, check }, each an Outcome, or { fails }, the rows
 * that fail when they are among the ones the user picked.
 */
export function exampleSnippets(c, props, cdn, returns = {}) {
  const { name, tag, id, kind } = c;
  const { data: example, ...other } = props;
  const more = Object.entries(other).filter(([, x]) => x !== undefined);
  const own = ownEvents(c);
  const hasDataChange = c.events.some((e) => e.name === "dataChange");
  const v = camel(id);
  const dataProp = kind === "canvas" ? "defaultData" : "data";
  const events = own.length ? own : c.events.filter((e) => e.name === "ready");
  const fails = (e) => e.name === "submit" && !!returns.fails;
  /** A callback that logs what it gets (no parameter when the event has no detail). */
  const arrow = (e, ind) => {
    if (fails(e)) return [
      "(detail) => {",
      `  console.log("submit", detail);`,
      `  const failed = ${lit(returns.fails, "  ")}.filter((row) => detail.selected.includes(row.id));`,
      `  if (detail.retry || !failed.length) return { status: "done" };`,
      `  return { status: "partial", done: detail.selected.length - failed.length, total: detail.selected.length, failed };`,
      "}",
    ].join("\n").replace(/\n/g, `\n${ind}`);
    const answer = returns[e.name];
    if (!answer) return e.detail === "undefined" ? `() => console.log("${e.name}")` : `(detail) => console.log("${e.name}", detail)`;
    const inner = `${ind}  `;
    const value = e.name === "submit" && returns.retry
      ? `detail.retry\n${inner}  ? ${lit(returns.retry, `${inner}  `)}\n${inner}  : ${lit(answer, `${inner}  `)}`
      : lit(answer, inner);
    return `(detail) => {\n${inner}console.log("${e.name}", detail);\n${inner}return ${value};\n${ind}}`;
  };
  const cbLine = (e, ind) => `${ind}${e.callback}: ${arrow(e, ind)},${e.detail !== "undefined" ? ` // ${e.detail}` : ""}`;
  const integrity = (f) => `integrity="${cdn.integrity[f]}" crossorigin="anonymous"`;
  const css = `<link rel="stylesheet" href="${cdn.files["agentic-ui.css"]}" ${integrity("agentic-ui.css")}>`;
  /** The callbacks that do something and give it back, so they aren't events: with the code of their @example. */
  const doers = c.callbacks ?? [];
  const doer = (d, ind) => `${ind}${d.name}: ${d.example.replace(/\n/g, `\n${ind}`)},`;
  const mountCall = (ind) => [
    `${name}.mount(document.getElementById("${id}"), {`,
    `${ind}  ${dataProp}: ${lit(example, `${ind}  `)},`,
    ...more.map(([k, x]) => `${ind}  ${k}: ${lit(x, `${ind}  `)},`),
    ...doers.map((d) => doer(d, `${ind}  `)),
    ...events.map((e) => cbLine(e, `${ind}  `)),
    `${ind}});`,
  ];

  const needed = lookedFor(id);
  // So is one that answers: what a listener returns goes nowhere.
  const set = (e) => needed.has(e.callback) || !!returns[e.name] || fails(e);
  const onTag = events.filter(set);
  const scriptTag = [
    css,
    // defer, never a blocking tag: a slow or hanging CDN must not hold up the page (the tags upgrade when it arrives, and
    // properties set before that are kept).
    `<script defer src="${cdn.files["agentic-ui.js"]}" ${integrity("agentic-ui.js")}></script>`,
    "",
    `<${tag} id="${id}"></${tag}>`,
    "<script>",
    `  const ${v} = document.getElementById("${id}");`,
    `  ${v}.${dataProp} = ${inHtml(lit(example, "  "))};`,
    ...more.map(([k, x]) => `  ${v}.${k} = ${inHtml(lit(x, "  "))};`),
    ...events.filter((e) => !set(e)).map((e) => (e.detail === "undefined"
      ? `  ${v}.addEventListener("${e.domEvent}", () => console.log("${e.name}"));`
      : `  ${v}.addEventListener("${e.domEvent}", (event) => console.log("${e.name}", event.detail)); // detail: ${e.detail}`)),
    ...(onTag.length + doers.length ? [
      `  // The component looks for ${onTag.length + doers.length > 1 ? "these callbacks" : "this callback"}, so a listener isn't enough: set ${onTag.length + doers.length > 1 ? "them" : "it"} on the tag, once the library is there.`,
      `  customElements.whenDefined("${tag}").then(() => ${v}.update({`,
      ...doers.map((d) => inHtml(doer(d, "    "))),
      ...onTag.map((e) => cbLine(e, "    ")),
      `  }));`,
    ] : []),
    "</script>",
  ].join("\n");

  const jsMount = [
    `import "${IMPORTS.css}"; // once, in your app's entry`,
    `import { ${name} } from "${IMPORTS.core}";`,
    "",
    `// <div id="${id}"></div> is on the page.`,
    `const ${v} = ${mountCall("").join("\n")}`,
    `// ${v}.update({ data }) replaces the data (other props are kept); ${v}.destroy() removes it.`,
  ].join("\n");

  const cdnImport = [
    css,
    `<script type="importmap">`,
    `  {`,
    `    "imports": { "${IMPORTS.core}": "${cdn.files["agentic-ui.mjs"]}" },`,
    `    "integrity": { "${cdn.files["agentic-ui.mjs"]}": "${cdn.integrity["agentic-ui.mjs"]}" }`,
    `  }`,
    `</script>`,
    "",
    `<div id="${id}"></div>`,
    `<script type="module">`,
    `  import { ${name} } from "${IMPORTS.core}"; // the same imports as with npm`,
    "",
    `  ${inHtml(mountCall("  ").join("\n"))}`,
    `</script>`,
  ].join("\n");

  const reactProps = [
    "data={data}",
    ...more.map(([k, x]) => jsx(k, x)),
    ...(hasDataChange ? ["onDataChange={(detail) => setData(detail.data)}"] : []),
    ...doers.map((d) => `${d.name}={${d.example.replace(/\n/g, "\n        ")}}`),
    ...own.filter((e) => e.name !== "dataChange").map((e) => `${e.callback}={${arrow(e, "        ")}}`),
  ];
  const react = [
    `// In Next.js, a file that passes callbacks needs "use client" at the top.`,
    `import "${IMPORTS.css}"; // once, in your root layout or entry`,
    ...(hasDataChange ? [`import { useState } from "react";`] : []),
    `import { ${name}, ThemeProvider } from "${IMPORTS.react}";`,
    `import type { ${name}Data } from "${IMPORTS.core}";`,
    "",
    `const ${hasDataChange ? "initial" : "data"}: ${name}Data = ${lit(example)};`,
    "",
    `export function ${name}Example() {`,
    ...(hasDataChange ? [`  const [data, setData] = useState(initial);`] : []),
    `  return (`,
    `    <ThemeProvider theme={{ mode: "auto" }}>`,
    `      <${name}`,
    ...reactProps.map((p) => `        ${p}`),
    `      />`,
    `    </ThemeProvider>`,
    `  );`,
    `}`,
  ].join("\n");

  return {
    scriptTag: { lang: "html", code: scriptTag },
    jsMount: { lang: "js", code: jsMount },
    cdnImport: { lang: "html", code: cdnImport },
    react: { lang: "tsx", code: react },
  };
}

// ---------------------------------------------------------------- collect

function integrityOf(file) {
  const f = r("dist/cdn", file);
  return existsSync(f) ? `sha384-${createHash("sha384").update(readFileSync(f)).digest("base64")}` : "sha384-(computed by npm run build)";
}

export async function collect() {
  const dirs = readdirSync(r("src/components")).filter((d) => existsSync(r("src/components", d, "index.ts"))).sort();
  const files = [r("src/core/types.ts"), r("src/core/state.ts"), ...dirs.flatMap((d) => readdirSync(r("src/components", d)).filter((f) => f.endsWith(".ts")).map((f) => r("src/components", d, f)))];
  const prog = program(files);
  const base = baseDocs(prog);
  const states = viewStates(prog);
  const stateList = ["ready", "loading", "empty", "error"].map((kind) => ({ kind, value: states[kind] ?? `"${kind}"`, shows: STATE_SHOWS[kind] }));
  const stateLabels = await import(`data:text/javascript;base64,${Buffer.from((await build({ entryPoints: [r("src/core/state.ts")], bundle: true, write: false, format: "esm", platform: "neutral", logLevel: "silent" })).outputFiles[0].text).toString("base64")}`);
  const sharedLabels = { ...stateLabels.STATE_LABELS, ...stateLabels.SETTLE_LABELS };
  const sharedLabelDocs = objectDocs(prog, [r("src/core/state.ts")], Object.keys(sharedLabels));
  const cdn = {
    base: CDN_BASE,
    files: Object.fromEntries(CDN_FILES.map((f) => [f, `${CDN_BASE}${f}`])),
    integrity: Object.fromEntries(CDN_FILES.map((f) => [f, integrityOf(f)])),
  };

  const components = [];
  for (const dir of dirs) {
    const { C, example } = await loadComponent(dir);
    const def = C.def;
    const name = def.name;
    const typesFile = r("src/components", dir, "types.ts");
    const dirFiles = readdirSync(r("src/components", dir)).filter((f) => f.endsWith(".ts")).map((f) => r("src/components", dir, f));
    const props = readProps(prog, typesFile, name, base);
    const block = def.block ?? def.tag.replace(/^aui-/, "");
    const union = literalKeys(prog, typesFile, `${name}Part`) ?? ["root", ...def.parts];
    const parts = [...new Set(["root", ...union.filter((p) => !def.parts.includes(p) && p !== "root"), ...def.parts])].filter((p) => p === "root" || union.includes(p));
    const labelDocs = objectDocs(prog, dirFiles, Object.keys(def.labels));
    const labelText = (v) => (typeof v === "function" ? `(function) ${v.toString()}` : String(v));
    const labels = [
      ...Object.entries(def.labels).map(([key, v]) => ({ key, default: labelText(v), doc: labelDocs.get(key) ?? "", shared: false })),
      ...Object.entries(sharedLabels).filter(([k]) => !(k in def.labels)).map(([key, v]) => ({ key, default: labelText(v), doc: sharedLabelDocs.get(key) ?? "", shared: true })),
    ];
    const events = Object.entries(def.events).map(([n, e]) => ({
      name: n, callback: `on${upper(n)}`, domEvent: `aui-${kebab(n)}`, detail: e.detail, cancelable: !!e.cancelable, doc: e.doc,
    }));
    const callbacks = props.filter((p) => p.callback && !base.has(p.name) && !events.some((e) => e.callback === p.name)).map((p) => {
      if (!p.example) throw new Error(`gen-docs: ${name}.${p.name} isn't an event, so the snippets need its code: an @example in types.ts.`);
      return { name: p.name, type: p.type, doc: p.doc, example: p.example };
    });
    const dataSchema = JSON.parse(readFileSync(r("src/components", dir, "schema.json"), "utf8"));
    const valueProps = props.filter((p) => !p.callback);
    const propsSchema = {
      type: "object",
      properties: Object.fromEntries(valueProps.map((p) => [p.name, { ...p.schema, description: p.doc }])),
      definitions: dataSchema.definitions,
    };
    // Labels and classNames: the description of each key.
    const lp = propsSchema.properties.labels;
    if (lp?.properties) for (const l of labels) if (lp.properties[l.key]) lp.properties[l.key].description = `${l.doc ? `${l.doc} ` : ""}Default: ${JSON.stringify(l.default)}`;
    const cp = propsSchema.properties.classNames;
    const partClass = (p) => (p === "root" ? `aui-${block}` : `aui-${block}__${p}`);
    if (cp?.properties) for (const p of parts) if (cp.properties[p]) cp.properties[p].description = `Your class on .${partClass(p)}`;
    const result = exportedType(prog, typesFile, `${name}Result`) ? `${name}Result` : undefined;

    const c = {
      id: dir, name, tag: def.tag, title: def.meta.title, kind: def.kind, surface: def.kind === "canvas" ? "canvas" : "card", mobile: def.meta.mobile,
      ...(C.Card ? { card: { name: `${name}.Card`, tag: C.Card.tag } } : {}),
      ...(def.webmcp ? { webmcp: true } : {}),
      ...(def.canvas ? { canvas: { role: def.canvas.role, editable: !!def.canvas.editable } } : {}),
      block, whenToUse: def.meta.whenToUse, whenNotToUse: def.meta.whenNotToUse,
      types: { data: `${name}Data`, props: `${name}Props`, ...(result ? { result } : {}) },
      data: dataSchema, props: propsSchema, events, ...(callbacks.length ? { callbacks } : {}), states: stateList, parts,
      classes: { root: `aui-${block}`, parts: Object.fromEntries(parts.filter((p) => p !== "root").map((p) => [p, partClass(p)])) },
      labels, reports: def.reports, owners: def.owners ?? {},
      tracks: Object.entries(def.tracks ?? {}).map(([event, t]) => ({ event, doc: t.doc, perStep: !!t.perStep, perAttempt: !!t.perAttempt, ends: !!t.ends })),
      example: { data: example },
      docs: `docs/${def.tag}.md`,
    };
    c.snippets = exampleSnippets(c, { data: example }, cdn);
    Object.defineProperty(c, "_props", { value: props, enumerable: false });
    Object.defineProperty(c, "_own", { value: def.props ?? [], enumerable: false });
    const css = readFileSync(r("src/components", dir, "styles.css"), "utf8");
    Object.defineProperty(c, "_css", { value: css, enumerable: false });
    if (C.Card) {
      const cardEvents = Object.entries(C.Card.def.events).map(([n, e]) => ({ name: n, callback: `on${upper(n)}`, domEvent: `aui-${kebab(n)}`, detail: e.detail, cancelable: !!e.cancelable, doc: e.doc }));
      Object.defineProperty(c, "_card", { value: { title: C.Card.def.meta?.title ?? `${name} card`, events: cardEvents }, enumerable: false });
    }
    components.push(c);
  }
  for (const c of components) {
    const { bestPractices, useCases } = await readBestPractices(c, components.map((x) => x.name));
    c.bestPractices = bestPractices;
    Object.defineProperty(c, "_useCases", { value: useCases, enumerable: false });
  }

  const which = JSON.parse(readFileSync(r("docs/which-one.json"), "utf8"));
  // The component's own words and no others: two versions of them drift apart, and an agent reads both.
  const whichOne = which.patterns.map((p) => {
    const c = components.find((x) => x.name === p.name);
    return { name: p.name, surface: p.surface, whenToUse: c?.whenToUse ?? p.whenToUse, whenNotToUse: c?.whenNotToUse ?? p.whenNotToUse, available: !!c };
  });
  for (const c of components) {
    if (!which.patterns.some((p) => p.name === c.name)) throw new Error(`gen-docs: ${c.name} has no row in docs/which-one.json.`);
  }
  return {
    $schema: "./components.schema.json", package: NAME, version: VERSION,
    files: { llms: "llms.txt", llmsFull: "llms-full.txt", docs: "docs/<tag>.md", bestPractices: "docs/best-practices.md", customElements: "custom-elements.json", css: "agentic-ui.css", agents: "AGENTS.md" },
    imports: IMPORTS, cdn, states: stateList, flowEvents: FLOW_EVENTS, whichOne, lookAlikes: which.lookAlikes, components,
  };
}

// ---------------------------------------------------------------- Markdown

const cell = (s) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n+/g, " ");
const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((row) => `| ${row.map(cell).join(" | ")} |`)].join("\n");
const code = (s) => `\`${String(s).replace(/`/g, "'")}\``;

/** Flattens a data schema into rows: path, type, required, description. */
function fieldRows(schema) {
  const defs = schema.definitions ?? {};
  const resolve = (s) => {
    let cur = s;
    for (let i = 0; cur?.$ref && i < 10; i++) cur = { ...defs[cur.$ref.replace("#/definitions/", "")], description: cur.description ?? defs[cur.$ref.replace("#/definitions/", "")]?.description };
    return cur ?? {};
  };
  const refName = (s) => s.$ref?.replace("#/definitions/", "");
  const typeText = (s) => {
    const x = resolve(s);
    if (x.enum) return x.enum.length <= 6 ? x.enum.map((e) => JSON.stringify(e)).join(" | ") : `${refName(s) ?? "string"} (${x.enum.length} names)`;
    if (x.anyOf) return x.anyOf.map(typeText).join(" | ");
    if (x.type === "array") return `${typeText(x.items ?? {})}[]`;
    if (x.type === "object") return refName(s) ?? "object";
    return [].concat(x.type ?? "any").join(" | ");
  };
  const rows = [];
  const walk = (s, path, seen) => {
    const x = resolve(s);
    for (const [k, sub] of Object.entries(x.properties ?? {})) {
      const p = path ? `${path}.${k}` : k;
      const y = resolve(sub);
      const limits = [y.minItems != null && `at least ${y.minItems}`, y.maxItems != null && `at most ${y.maxItems}`, y.format === "safe-url" && "a safe URL"].filter(Boolean).join(", ");
      const enumNote = y.enum && y.enum.length > 6 ? ` One of: ${y.enum.join(", ")}.` : "";
      rows.push([code(p), typeText(sub), (x.required ?? []).includes(k) ? "yes" : "", `${sub.description ?? y.description ?? ""}${limits ? ` (${limits})` : ""}${enumNote}`]);
      const name = refName(sub) ?? refName(y.items ?? {});
      if (name && seen.has(name)) continue;
      const next = new Set(seen).add(name);
      if (y.type === "object" && y.properties) walk(y, p, next);
      if (y.type === "array" && resolve(y.items ?? {}).properties) walk(y.items, `${p}[]`, next);
    }
  };
  walk(schema, "", new Set());
  return rows;
}

/** Why this component, case by case, and what to do and not to do with it. */
function bestPracticesMd(c) {
  const b = c.bestPractices;
  return [
    table(["The user says", "What is going on", `Why ${c.name}`, "The closest wrong choice", "What to pass"], b.examples.map((e) => [`"${e.ask}"`, e.when, e.why, `**${e.not.name}**: ${e.not.why}`, code(e.props)])),
    "",
    ...b.do.map((x) => `- **Do:** ${x}`),
    ...b.dont.map((x) => `- **Don't:** ${x}`),
    "",
    ...(b.onPhone ? [`**On a phone:** ${b.onPhone}`, ""] : []),
    `**With other components:** it can be one part of a flow; which flow is your decision. It gives back: ${b.withOthers.gives} Often with: ${b.withOthers.often.map((o) => `**${o.name}** (${o.for})`).join(", ")}.`,
  ];
}

/** Every use case of every component on one page, to read whole before choosing. */
function bestPracticesPage(json) {
  const groups = [
    ["Show information", (c) => c.surface === "card" && c.kind === "read-only"],
    ["Ask the user", (c) => c.surface === "card" && c.kind !== "read-only"],
    ["Work on it together, in a canvas (desktop only)", (c) => c.surface === "canvas"],
  ];
  const ordered = json.whichOne.map((p) => json.components.find((c) => c.name === p.name)).filter(Boolean);
  return [
    `# Which component, and why (${NAME} ${VERSION})`,
    "",
    section("choosing.md", json),
    "",
    "## One action or several",
    "",
    section("one-action-or-several.md", json),
    "",
    ...groups.flatMap(([title, has]) => [
      `## ${title}`,
      "",
      table(["The user says", "Use", "Why", "Not"], ordered.filter(has).flatMap((c) => c.bestPractices.examples.map((e) => [`"${e.ask}"`, `**${c.name}**`, e.why, `**${e.not.name}**: ${e.not.why}`]))),
      "",
    ]),
    "## Look-alikes, told apart",
    "",
    lookAlikesMd(json),
  ].join("\n").trimEnd() + "\n";
}

function componentMd(c, level = 1) {
  const h = (n) => "#".repeat(level + n - 1);
  const kind = c.surface === "canvas" ? "canvas" : `${c.kind} card`;
  const lines = [
    `${h(1)} ${c.name} (\`<${c.tag}>\`)`,
    "",
    `${NAME} ${VERSION} · ${c.title} · ${kind}${c.canvas ? ` (${c.canvas.role}, ${c.canvas.editable ? "the agent may edit it" : "read-only for the agent"})` : ""} · ${c.mobile === "desktop-only" ? "desktop only" : `mobile: ${c.mobile}`}${c.card ? ` · optional box for the chat: \`${c.card.name}\`, \`<${c.card.tag}>\`` : ""}`,
    "",
    `**Use it when:** ${c.whenToUse}`,
    "",
    `**Not when:** ${c.whenNotToUse}`,
    "",
    ...(c.webmcp ? [`**WebMCP:** ${c.name === "Confirm" ? "an agent outside the page can ask this, and the user answers." : "an agent outside the page can fill this card in, and the user presses the button; with `webmcp={{ submit: true }}` the agent sends it too."} On by default; \`webmcp={false}\` turns it off. See WebMCP in \`AGENTS.md\`.`, ""] : []),
    `Types: \`${c.types.data}\` (data), \`${c.types.props}\` (props)${c.types.result ? `, \`${c.types.result}\` (what onSubmit gives)` : ""}, from \`${IMPORTS.core}\`. JSON Schema of the data: \`components.json\` → \`${c.name}\` → \`data\`; check data with \`validate("${c.name}", data)\`.`,
    "",
    `${h(2)} Best practices`,
    "",
    ...bestPracticesMd(c),
    "",
    `${h(2)} Data`,
    "",
    table(["Field", "Type", "Required", "What it is"], fieldRows(c.data)),
    "",
    `${h(2)} Props`,
    "",
    "Callbacks are under Events. `update(props)` merges: a prop you leave out keeps its last value (pass `undefined` to clear it). In React, a prop you remove goes back to its default. `data` is replaced as a whole.",
    "",
    table(["Prop", "Type", "What it does"], c._props.filter((p) => !p.callback).map((p) => [code(p.name), code(p.type), p.doc])),
    "",
    `${h(2)} Events`,
    "",
    "Each callback gets exactly the DOM event's `detail`. The DOM events bubble and cross shadow roots. A cancelable one: return `false` from the callback, or `preventDefault()` on the event.",
    "",
    table(["Callback", "DOM event", "detail", "Cancelable", "When"], c.events.map((e) => [code(e.callback), code(e.domEvent), code(e.detail), e.cancelable ? "yes" : "", e.doc])),
    "",
    ...(c.callbacks ? [
      "This one does something for the component and gives it an answer, so it has no DOM event. On the tag, set it with `update()`.",
      "",
      table(["Callback", "Type", "What it does"], c.callbacks.map((x) => [code(x.name), code(x.type), x.doc])),
      "",
    ] : []),
    `${h(2)} Flow events`,
    "",
    "Each fires once per flow (a step event: once per step) as `aui-track` and `onTrack(detail)`; see \"Flow events\" for the detail. Nothing is sent anywhere unless you send it.",
    "",
    table(["event", "When", "Once per", "Ends the flow"], c.tracks.map((t) => [code(t.event), t.doc, t.perStep ? "step" : t.perAttempt ? "attempt" : "flow", t.ends ? "yes" : ""])),
    "",
    `${h(2)} States`,
    "",
    "Pass `state`; the data stays as it is.",
    "",
    table(["state", "Shows"], c.states.map((s) => [code(s.value), s.shows])),
    "",
    `${h(2)} Parts and classes`,
    "",
    `Your class on a part: \`classNames={{ ${c.parts.find((p) => p !== "root") ?? "root"}: "my-class" }}\`. The classes never change; state is in attributes (\`[data-state="ready"]\`, \`[data-size="compact"]\`).`,
    "",
    table(["Part", "Class"], c.parts.map((p) => [code(p), code(`.${p === "root" ? c.classes.root : c.classes.parts[p]}`)])),
    "",
    `${h(2)} Labels`,
    "",
    "Every visible and screen-reader word. A string with `{placeholders}`, or a function (for plurals): `labels={{ key: \"…\" }}`.",
    "",
    table(["Key", "Default", "What it is"], c.labels.map((l) => [code(l.key), code(l.default), `${l.doc}${l.shared ? " (shared by every component)" : ""}`])),
    "",
    `${h(2)} Inside your agent`,
    "",
    "Pass `data` from the tool call, and give your agent what the user did. The same as data: `def.reports`.",
    "",
    table(["Callback", "Means", "What to pass on"], c.reports.map((x) => [code(x.from), x.means, x.result])),
    "",
    ...(Object.keys(c.owners).length ? [
      `${h(2)} Who may change what`,
      "",
      "The library shows the data it gets. When your agent edits it, put back what the agent doesn't own before you call `update({ data })`. The same as data: `def.owners`.",
      "",
      table(["Path", "Owner"], Object.entries(c.owners).map(([p, o]) => [code(p), o])),
      "",
    ] : []),
    `${h(2)} Example data`,
    "",
    "```json",
    dataJson(c.example.data),
    "```",
    "",
    `${h(2)} Use it`,
    "",
    "In each one `exampleData` is the JSON above.",
    "",
  ];
  // The example is on the page once: where a snippet has its data, the page has its name. (components.json has the whole snippets.)
  const named = (code) => {
    for (const ind of ["", "  ", "    "]) for (const as of [(s) => s, inHtml]) {
      const at = code.split(as(lit(c.example.data, ind)));
      if (at.length === 2) return at.join("exampleData");
    }
    throw new Error(`gen-docs: ${c.name}'s example data isn't in its snippet`);
  };
  const titles = [["scriptTag", "script-tag", "Plain HTML, Vue, anything: one script tag"], ["jsMount", "js-mount", "JavaScript (npm)"], ["cdnImport", "cdn-import", "The same import without a bundler"], ["react", "react", "React (Next.js too)"]];
  for (const [key, marker, title] of titles) {
    lines.push(`${h(3)} ${title}`, "", `<!-- snippet: ${marker} -->`, `\`\`\`${c.snippets[key].lang}`, named(c.snippets[key].code), "```", "");
  }
  return lines.join("\n");
}

/** Fills {{cdn:<file>}} and {{integrity:<file>}} (README and the shared sections). */
const cdnValue = (json, key, arg) => {
  const value = { cdn: json.cdn.files, integrity: json.cdn.integrity }[key]?.[arg];
  if (!value) throw new Error(`gen-docs: unknown {{${key}${arg ? `:${arg}` : ""}}}`);
  return value;
};

/** The pages of docs/agents/ (agent frameworks) or docs/themes/ (an app's theme), shipped in the same folder of the package: file and title. */
const pagesOf = (dir) => readdirSync(r("docs", dir)).filter((f) => f.endsWith(".md")).sort()
  .map((file) => ({ file, text: readFileSync(r("docs", dir, file), "utf8") }))
  .map((p) => ({ ...p, title: /^# (.+)$/m.exec(p.text)?.[1] ?? p.file, about: plainSentence(p.text) }));

/** The first sentence under a page's title, without Markdown: its line in llms.txt. */
const plainSentence = (text) => {
  const first = text.split("\n").find((l) => /^[A-Za-z*`[]/.test(l)) ?? "";
  return (/^.*?[.:](?=\s|$)/.exec(first)?.[0] ?? first).replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/\*\*/g, "").replace(/:$/, ".");
};

const section = (file, json) => readFileSync(r("docs/sections", file), "utf8").trim()
  .replace(/\{\{(\w+)(?::([\w.-]+))?\}\}/g, (_all, key, arg) => (key === "agents" || key === "themes" ? pagesOf(key).map((p) => `- ${p.title}: \`docs/${key}/${p.file}\``).join("\n") : cdnValue(json, key, arg)));

const lookAlikesMd = (json) => json.lookAlikes.map((g) => `- **${g.components.join(" vs ")}**: ${g.rule}`).join("\n");

function whichOneMd(json) {
  const row = (p) => {
    const c = json.components.find((x) => x.name === p.name);
    if (!c) return [p.name, "", `${p.surface}, not in ${VERSION}`, p.whenToUse, p.whenNotToUse, ""];
    return [`**${c.name}**`, `${code(`<${c.tag}>`)}${c.card ? `, optional chat box: ${code(`<${c.card.tag}>`)} (\`${c.card.name}\`)` : ""}`, c.surface === "canvas" ? "canvas, desktop only" : `${c.kind} card`, c.whenToUse, c.whenNotToUse, code(c.docs)];
  };
  return [
    "Pick by the user's question and what the answer needs. Read `docs/best-practices.md` first: every use case, with why it is this component and not the closest other one.",
    "",
    table(["Component", "Tag", "Kind", "Use it when", "Not when (use instead)", "Docs"], json.whichOne.map(row)),
    "",
    "Look-alikes, told apart:",
    "",
    lookAlikesMd(json),
  ].join("\n");
}

function header(json, extra) {
  return [
    `# ${NAME} ${VERSION}`,
    "",
    `> UI components for conversation and canvas, built for AI agents: chat cards and canvases with one contract, as JS, \`<aui-…>\` web components and React. This file describes version ${VERSION} exactly.`,
    "",
    extra,
    "",
    `Components in ${VERSION}: ${json.components.map((c) => `${c.name} (\`<${c.tag}>\`)`).join(", ")}.`,
    "",
    "Every component has the same props: `data` / `defaultData` (plain JSON, with a JSON Schema), `state` (`\"ready\" | \"loading\" | { kind: \"empty\", … } | { kind: \"error\", … }`), `labels`, `theme`, `locale`, `dir`, `size`, `classNames`, `className`, `style`, and `on…` callbacks that each get the event's `detail`.",
  ].join("\n");
}

function sharedSections(json, level = 2) {
  const h = "#".repeat(level);
  return [`${h} Which one?`, "", whichOneMd(json), "", ...SECTIONS.flatMap(([title, file]) => [`${h} ${title}`, "", section(file, json), ""])].join("\n");
}

/** The llms.txt format (llmstxt.org): what it is, then a link per page with a line about it. Short, so an agent reads it whole. */
function llms(json) {
  const link = (title, file, text) => `- [${title}](${file}): ${text}`;
  const pages = (dir) => pagesOf(dir).map((p) => link(p.title, `docs/${dir}/${p.file}`, p.about));
  return [
    `# ${NAME} ${VERSION}`, "",
    `> UI components for conversation and canvas, built for AI agents: chat cards and canvases, as JS, \`<aui-…>\` web components and React.`, "",
    "Read the guide first, then choose with the use cases, then read the page of each component you use.", "",
    "## Start", "",
    link("Guide", "AGENTS.md", "which component to use, imports, common mistakes, connecting it to your agent, theme, WebMCP, tests."),
    link("Which component, and why", json.files.bestPractices, "every use case in one table: what the user says, the component, why, and why not the closest other one."), "",
    "## Components", "",
    ...json.whichOne.map((p) => json.components.find((c) => c.name === p.name)).filter(Boolean).map((c) => link(c.name, c.docs, c.whenToUse)), "",
    "## Agent frameworks", "", ...pages("agents"), "",
    "## Your app's theme", "", ...pages("themes"), "",
    "## Optional", "",
    link("Everything in one file", "llms-full.txt", "the guide and every component's page. Long: take the pages you need instead when you can."),
    link("components.json", "components.json", "the same as JSON, with each component's data and props as JSON Schema."),
    link("custom-elements.json", "custom-elements.json", "the web-components manifest."),
  ].join("\n") + "\n";
}

function llmsFull(json) {
  return [
    header(json, `Machine-readable: \`components.json\` (next to this file; its JSON Schema is \`components.schema.json\`). Every use case on one page: \`docs/best-practices.md\`. One page per component: \`docs/<tag>.md\`. One per agent framework: \`docs/agents/\`. Your app's theme (shadcn/ui, Tailwind, MUI, CSS variables): \`docs/themes/\`. Web-components manifest: \`custom-elements.json\`.`),
    "",
    sharedSections(json),
    "## Components",
    "",
    ...json.components.map((c) => componentMd(c, 3)),
  ].join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

function agents(json) {
  return [
    header(json, [
      `This guide is in the package (\`node_modules/${NAME}/AGENTS.md\`), so it fits the version you have installed. Read it first, then choose with \`docs/best-practices.md\`, then read the page of each component you use. Next to this file:`,
      "",
      "- `docs/best-practices.md`: which component for which request, and why. Read it before you choose one.",
      "- `docs/<tag>.md`: one page per component, with when and why to use it, its data, props, events, labels and snippets.",
      "- `components.json`: the same as JSON, with each component's data and props as JSON Schema (validates against `components.schema.json`).",
      "- `docs/agents/`: one page per agent framework, with code that runs.",
      "- `docs/themes/`: your app's theme, set once: shadcn/ui, Tailwind, MUI, CSS variables.",
      "- `custom-elements.json`: the web-components manifest.",
      "- `llms.txt`: a short index of these files. `llms-full.txt`: all of them in one (long).",
    ].join("\n")),
    "",
    sharedSections(json),
  ].join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

// ---------------------------------------------------------------- README.md

/** README.md from docs/readme.md: this version, its CDN URLs and hashes, the components, KpiTiles' snippets. `released`: it can be installed. */
export function readme(json, released = isReleased(ROOT)) {
  const kpi = json.components.find((c) => c.name === "KpiTiles");
  const values = {
    name: NAME, version: VERSION, description: pkg.description, license: pkg.license,
    soon: released ? "" : `> **Coming soon.** Version ${VERSION} isn't on npm yet, so the commands below don't work yet.`,
    components: table(["Component", "Tag", "Kind", "Use it when"], json.components.map((c) => [`**${c.name}**`, code(`<${c.tag}>`), c.surface === "canvas" ? "canvas, desktop only" : `${c.kind} card`, c.whenToUse])),
  };
  const out = readFileSync(r("docs/readme.md"), "utf8")
    .replace(/^<!--[\s\S]*?-->\n/, "")
    .replace(/\{\{(\w+)(?::([\w.-]+))?\}\}/g, (all, key, arg) => {
      if (key === "snippet") return `\`\`\`${kpi.snippets[arg].lang}\n${kpi.snippets[arg].code}\n\`\`\``;
      if (key === "cdn" || key === "integrity") return cdnValue(json, key, arg);
      if (key in values) return values[key];
      throw new Error(`docs/readme.md: unknown ${all}`);
    });
  return out.replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
}

// ---------------------------------------------------------------- custom-elements.json

function customElements(json) {
  return {
    schemaVersion: "1.0.0",
    readme: "",
    modules: [{
      kind: "javascript-module",
      path: "elements.js",
      declarations: json.components.flatMap((c) => [element(c, c.tag, `Aui${c.name}Element`, `${c.title}. ${c.whenToUse}`, c.events, c._css),
        ...(c.card ? [element(c, c.card.tag, `Aui${c.name}CardElement`, `${c.card.name}: a small box about a ${c.name}, for a chat that has none of its own.`, c._card.events, c._css)] : [])]),
      exports: json.components.flatMap((c) => [[c.tag, `Aui${c.name}Element`], ...(c.card ? [[c.card.tag, `Aui${c.name}CardElement`]] : [])])
        .map(([tag, cls]) => ({ kind: "custom-element-definition", name: tag, declaration: { name: cls, module: "elements.js" } })),
    }],
  };
}

/** One <aui-…> element's manifest entry: the props as attributes and fields, update/destroy, the events. */
function element(c, tag, className, description, events, css) {
  const valueProps = c._props.filter((p) => !p.callback && p.name !== "className" && p.name !== "style");
  const jsonAttr = (p) => /^(data|defaultData|theme|labels|classNames)$/.test(p.name) || (p.name === "state") || (c._own.includes(p.name) && p.name !== "stepHeight");
  return {
    kind: "class",
    name: className,
    description,
    customElement: true,
    tagName: tag,
    attributes: valueProps.map((p) => ({
      name: kebab(p.name), fieldName: p.name, type: { text: p.type },
      description: `${p.doc}${jsonAttr(p) ? " As an attribute: JSON." : ""}${p.name === "dir" ? " Read through the HTML dir attribute (nearest [dir])." : ""}`,
    })),
    members: [
      ...valueProps.map((p) => ({ kind: "field", name: p.name, type: { text: p.type }, description: p.doc })),
      { kind: "method", name: "update", parameters: [{ name: "props", type: { text: `Partial<${c.types.props}>` } }], description: "Merges props shallowly; data is replaced as a whole." },
      { kind: "method", name: "destroy", description: "Removes the component. Safe to call twice." },
    ],
    events: events.map((e) => ({ name: e.domEvent, type: { text: `CustomEvent<${e.detail}>` }, description: `${e.doc}${e.cancelable ? " Cancelable." : ""} Callback prop: ${e.callback}.` })),
    cssProperties: [...new Set(css.match(/--aui-[a-z0-9-]+/g) ?? [])].sort().map((n) => ({ name: n })),
  };
}

// ---------------------------------------------------------------- write

export async function generate(out = OUT, agentsFile = AGENTS, readmeFile = README) {
  const json = await collect();
  mkdirSync(join(out, "docs"), { recursive: true });
  writeFileSync(join(out, "components.json"), JSON.stringify(json, null, 2) + "\n");
  writeFileSync(join(out, "components.schema.json"), readFileSync(r("docs/components.schema.json"), "utf8"));
  writeFileSync(join(out, "llms.txt"), llms(json));
  writeFileSync(join(out, "llms-full.txt"), llmsFull(json));
  for (const c of json.components) writeFileSync(join(out, "docs", `${c.tag}.md`), componentMd(c).replace(/\n{3,}/g, "\n\n").trimEnd() + "\n");
  writeFileSync(join(out, json.files.bestPractices), bestPracticesPage(json));
  for (const c of json.components) for (const [file, props] of Object.entries(c._useCases)) {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), JSON.stringify(props, null, 2) + "\n");
  }
  // The framework and theme pages as they are in the repo; a link out of docs/ (to examples/) goes to GitHub, where that code is.
  for (const dir of ["agents", "themes"]) mkdirSync(join(out, "docs", dir), { recursive: true });
  for (const dir of ["agents", "themes"]) for (const p of pagesOf(dir)) writeFileSync(join(out, "docs", dir, p.file), p.text.replace(/\]\(\.\.\/\.\.\//g, `](${REPO}/tree/main/`));
  writeFileSync(join(out, "custom-elements.json"), JSON.stringify(customElements(json), null, 2) + "\n");
  writeFileSync(agentsFile, agents(json));
  writeFileSync(readmeFile, readme(json));
  return json;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const json = await generate();
  console.log(`docs: ${json.components.map((c) => c.name).join(", ")} → ${relative(ROOT, OUT) || "."}/{components.json, llms.txt, llms-full.txt, docs/, custom-elements.json}, ${relative(ROOT, AGENTS)}, ${relative(ROOT, README)}`);
}
