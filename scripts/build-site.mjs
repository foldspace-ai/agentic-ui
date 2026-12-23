// The library's public site, from the built package (`npm run site` builds the package first):
//   site/dist/index.html                  every component, live
//   site/dist/start/                      install and use
//   site/dist/choose/                     every use case: which component, why, and why not the closest other one
//   site/dist/webmcp/                     the cards that are WebMCP tools
//   site/dist/components/<id>/            one page per component: its examples with their code, then its docs
//   site/dist/frame.html, frame.js        one live component alone, so its own width decides how it looks
//   site/dist/data/<id>.json              what the frames draw
//   site/dist/lib/                        the library, as the CDN serves it
// A component is on the site because it is in dist/components.json; its examples are in site/examples/<id>.ts (the shape is in
// site/examples/types.ts), and without that file its default example is shown. The site is never in the npm package (dist/).
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { agents, choose, component, overview, start, webmcp } from "../site/pages.mjs";
import { readExamples } from "./examples.mjs";
import { dataJson, exampleSnippets, ownEvents } from "./gen-docs.mjs";
import { isReleased } from "./version.mjs";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const r = (...p) => join(ROOT, ...p);

export async function buildSite({ out = r("site/dist"), examples: from = r("site/examples") } = {}) {
  if (!existsSync(r("dist/components.json"))) throw new Error("build-site: no dist/. Run npm run site, which builds the package first.");
  const json = JSON.parse(readFileSync(r("dist/components.json"), "utf8"));
  const tags = JSON.parse(readFileSync(r("dist/custom-elements.json"), "utf8")).modules.flatMap((m) => m.declarations ?? []);
  const files = readdirSync(from).filter((f) => f.endsWith(".ts") && f !== "types.ts");
  for (const f of files) if (!json.components.some((c) => `${c.id}.ts` === f)) throw new Error(`build-site: ${f}: no component has this name (src/components/<name>).`);

  // In the order of the "Which one?" table, with its words: they name the component to use instead.
  const components = [];
  for (const { name, available, whenToUse, whenNotToUse } of json.whichOne) {
    if (!available) continue;
    const c = json.components.find((x) => x.name === name);
    const examples = files.includes(`${c.id}.ts`)
      ? await readExamples(join(from, `${c.id}.ts`), c)
      : [{ id: "example", title: c.title, when: "Typical data, the way an agent sends it.", ask: "Can you show me this?", say: "Here it is.", props: { data: c.example.data } }];
    components.push({
      ...c, whenToUse, whenNotToUse,
      // Its card in the chat is the small one that opens the canvas. Until a canvas has it, the page draws one.
      opens: tags.some((t) => t.tagName === c.card?.tag && t.events?.some((e) => e.name === "aui-open")), md: readFileSync(r("dist", c.docs), "utf8"),
      examples: examples.map((e) => ({ ...e, snippets: exampleSnippets(c, e.props, json.cdn, e.returns), json: dataJson(e.props.data) })),
    });
  }

  const pkg = JSON.parse(readFileSync(r("package.json"), "utf8"));
  const guide = readFileSync(r("dist", json.files.bestPractices), "utf8");
  const site = { guide, name: json.package, version: json.version, released: isReleased(ROOT), description: pkg.description, repo: pkg.repository.url.replace(/^git\+|\.git$/g, ""), components,
    theme: /```js\n([\s\S]*?)\n```/.exec(readFileSync(r("docs/themes/README.md"), "utf8"))[1] };
  const write = (file, text) => {
    mkdirSync(dirname(join(out, file)), { recursive: true });
    writeFileSync(join(out, file), text);
  };
  rmSync(out, { recursive: true, force: true });
  write("index.html", overview(site));
  write("start/index.html", start(site));
  write("choose/index.html", choose(site));
  write("webmcp/index.html", webmcp(site));
  write("agents/index.html", agents(site));
  // The package's own files, for a coding agent that hasn't installed it. The index links by full address: it is read from anywhere.
  for (const f of ["AGENTS.md", "llms-full.txt", "components.json", "custom-elements.json"]) write(f, readFileSync(r("dist", f), "utf8"));
  cpSync(r("dist/docs"), join(out, "docs"), { recursive: true });
  write("llms.txt", readFileSync(r("dist/llms.txt"), "utf8").replace(/\]\((?!https:)/g, `](${pkg.homepage}`));
  for (const c of components) {
    write(`components/${c.id}/index.html`, component(site, c));
    // The same prop the JavaScript snippet uses: a canvas keeps its own copy of the data.
    const props = ({ data, ...other }) => ({ [c.kind === "canvas" ? "defaultData" : "data"]: data, ...other });
    write(`data/${c.id}.json`, JSON.stringify({
      name: c.name,
      events: ownEvents(c).map((e) => ({ callback: e.callback, cancelable: e.cancelable })),
      examples: c.examples.map(({ id, title, when, ask, say, tryIt, returns, props: p }) => ({ id, title, when, ask, say, tryIt, returns, props: props(p) })),
    }));
  }
  for (const f of ["site.css", "site.js", "frame.html", "frame.js"]) copyFileSync(r("site", f), join(out, f));
  mkdirSync(join(out, "lib"));
  for (const f of ["agentic-ui.mjs", "agentic-ui.css"]) copyFileSync(r("dist/cdn", f), join(out, "lib", f));
  return site;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { components } = await buildSite();
  console.log(`site: ${components.map((c) => `${c.name} (${c.examples.length})`).join(", ")} → site/dist/`);
}
