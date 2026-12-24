// @vitest-environment node
// The library's site (scripts/build-site.mjs), as files: a page per component because the component is in the library, its
// examples from site/examples/, and addresses that work wherever the site is served. What a visitor sees is in tests/e2e/site.
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { validate } from "../../src/index.ts";
// @ts-expect-error: a plain .mjs script
import { buildSite } from "../../scripts/build-site.mjs";
// @ts-expect-error: a plain .mjs module
import { blocks, firstSentence, markdown, section } from "../../site/markdown.mjs";

const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
const dirs = readdirSync("src/components").filter((d) => existsSync(join("src/components", d, "index.ts")));
let out = "";
const read = (f: string, from = out) => readFileSync(join(from, f), "utf8");
const pages = (from = out) => (readdirSync(from, { recursive: true }) as string[]).filter((f) => f.endsWith(".html"));
const examplesOf = (id: string, from = out): any[] => JSON.parse(read(`data/${id}.json`, from)).examples;

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "aui-site-"));
  await buildSite({ out });
}, 120_000);

describe("the pages", () => {
  it("an overview, a page to install, and one per component in the library", () => {
    expect(pages().sort()).toEqual(["frame.html", "agents/index.html", "choose/index.html", "index.html", "start/index.html", "webmcp/index.html", ...dirs.map((d) => `components/${d}/index.html`)].sort());
  });

  it("the WebMCP sign is on the six cards that are tools, on the overview and on their pages, and nowhere else", () => {
    const tools = ["AskUserQuestion", "Checklist", "Confirm", "FormApproval", "Picker", "Wizard"];
    expect(json.components.filter((c: any) => c.webmcp).map((c: any) => c.name).sort()).toEqual(tools);
    const tiles = read("index.html").split('<div class="tile">').slice(1);
    expect(tiles.filter((t) => t.includes('class="webmcp"')).map((t) => /components\/[\w-]+\/">(\w+)</.exec(t)![1]).sort()).toEqual(tools);
    for (const c of json.components) expect(read(`components/${c.id}/index.html`).includes('class="webmcp"'), c.name).toBe(tools.includes(c.name));
    for (const name of tools) expect(read("webmcp/index.html")).toContain(`/">${name}</a>`);
  });

  it("the overview and the README say that the library works with WebMCP", () => {
    for (const text of [read("index.html").replace(/<[^>]+>/g, ""), readFileSync("README.md", "utf8").split("## Install")[0]!.replace(/[[\]]|\(https[^)]*\)/g, "")]) {
      expect(text.replace(/\s+/g, " ")).toContain("Works with WebMCP: an agent in the user's browser, like ChatGPT, can fill in the cards that ask for something.");
    }
  });

  it("a page for coding agents: the line for a project's AGENTS.md, and the guide on the site for one that hasn't installed it", () => {
    const html = read("agents/index.html"), line = /Read node_modules\/@foldspace_npm\/agentic-ui\/AGENTS\.md first/;
    expect(html).toMatch(line);
    expect(readFileSync("README.md", "utf8")).toMatch(line); // the same one
    for (const f of ["llms.txt", "llms-full.txt", "AGENTS.md", "components.json"]) expect(html).toContain(`href="../${f}"`);
    const home = JSON.parse(readFileSync("package.json", "utf8")).homepage as string, index = read("llms.txt");
    const links = [...index.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]!);
    expect(links.length).toBeGreaterThan(json.components.length);
    for (const url of links) { expect(url.startsWith(home), url).toBe(true); expect(existsSync(join(out, url.slice(home.length))), url).toBe(true); }
    // The same files as in the package: no second version to keep right.
    for (const f of ["llms-full.txt", "AGENTS.md", "components.json", ...json.components.map((c: any) => c.docs)]) expect(read(f), f).toBe(read(f, "dist"));
    for (const c of json.components) expect(read(`components/${c.id}/index.html`)).toContain(`<link rel="alternate" type="text/markdown" href="../../${c.docs}">`);
  });

  it("each example says why this component and why not the closest other one; the page has the dos, the don'ts and what it gives other components", () => {
    const text = (html: string) => html.replace(/<[^>]+>/g, "").replaceAll("&quot;", '"').replaceAll("&amp;", "&");
    for (const c of json.components) {
      const html = read(`components/${c.id}/index.html`), b = c.bestPractices;
      for (const e of b.examples) {
        const part = text(html.split(`<section class="example" id="${e.id}"`)[1]!.split("</section>")[0]!);
        for (const words of [`Why ${c.name}`, e.why, `Why not ${e.not.name}`, e.not.why]) expect(part, `${c.name} ${e.id}`).toContain(words);
      }
      for (const words of [...b.do, ...b.dont, b.withOthers.gives, b.onPhone ?? ""]) expect(text(html), c.name).toContain(words);
      for (const o of b.withOthers.often) expect(html, `${c.name}: ${o.name}`).toMatch(new RegExp(`<a href="\\.\\./[\\w-]+/">${o.name}</a>, `));
    }
  });

  it("Which component? has every use case with its reason, a link to the live one, and the rule about one action or several", () => {
    const html = read("choose/index.html");
    for (const c of json.components) for (const e of c.bestPractices.examples) {
      expect(html, `${c.name} ${e.id}`).toContain(`<a href="../components/${c.id}/#${e.id}">${c.name}</a>`);
      expect(read(`components/${c.id}/index.html`)).toContain(`id="${e.id}"`);
    }
    expect(html).toContain('<h2 id="actions">One action or several</h2>');
    expect(html).not.toMatch(/\*\*|\n- /);
  });

  it("a guide's lists and code: code keeps its empty lines and is never read as HTML", () => {
    expect(blocks("One.\n\n- a\n- **b**\n\n```js\nif (a < b) {\n\n  go();\n}\n```\n\n1. c", "Steps")).toBe(
      '<p>One.</p>\n<ul><li>a</li><li><b>b</b></li></ul>\n<div class="code"><pre tabindex="0" role="region" aria-label="Steps">if (a &lt; b) {\n\n  go();\n}</pre></div>\n<ol><li>c</li></ol>');
  });

  it("every page links to every component and says which page it is", () => {
    for (const f of pages().filter((p) => p !== "frame.html")) {
      const html = read(f);
      for (const c of json.components) expect(html, `${f} links to ${c.name}`).toContain(`components/${c.id}/"`);
      expect(html.match(/aria-current="page"/g), f).toHaveLength(1);
      expect(html.match(/<h1\b/g), f).toHaveLength(1);
    }
  });

  it("a component's page has when to use it, its data, props, events, parts and labels, from the generated docs", () => {
    for (const c of json.components) {
      const html = read(`components/${c.id}/index.html`);
      for (const h of ["Use it when", "Use something else when", "Data", "Props", "Events", "Parts and classes", "Labels"]) expect(html, `${c.name}: ${h}`).toMatch(new RegExp(`<h[23][^>]*>${h}</h[23]>`));
      for (const e of c.events) expect(html, e.callback).toContain(`<code>${e.callback}</code>`);
      for (const l of c.labels) expect(html, l.key).toContain(`<code>${l.key}</code>`);
      for (const p of c.parts) expect(html, p).toContain(`<code>${p}</code>`);
    }
  });

  it("a canvas is for desktop: its page has no Phone view, and its box in the chat is called optional", () => {
    for (const c of json.components) {
      const html = read(`components/${c.id}/index.html`), canvas = c.surface === "canvas";
      expect(html.includes('data-value="phone"'), c.name).toBe(!canvas);
      expect(html.match(/class="optional">Optional/g)?.length ?? 0, c.name).toBe(canvas ? examplesOf(c.id).length : 0);
    }
    expect(read("index.html").match(/class="tile wide"/g)).toHaveLength(json.components.filter((c: any) => c.surface === "canvas").length);
  });

  it("every address is relative and leads to a file, so the site works at / and under any folder", () => {
    let seen = 0;
    for (const f of pages()) {
      for (const [, url] of read(f).replace(/<pre[\s\S]*?<\/pre>/g, "").matchAll(/\s(?:href|src)="([^"]*)"/g)) {
        if (/^(https:|data:|#)/.test(url!)) continue;
        seen++;
        expect(url, f).not.toMatch(/^\//);
        const target = join(out, dirname(f), url!.replace(/[?#].*$/, ""));
        expect(existsSync(url!.replace(/[?#].*$/, "").endsWith("/") ? join(target, "index.html") : target), `${f}: ${url}`).toBe(true);
      }
    }
    expect(seen).toBeGreaterThan(20);
  });

  it("the library on the site is the built one", () => {
    for (const f of ["agentic-ui.mjs", "agentic-ui.css"]) expect(read(`lib/${f}`)).toBe(readFileSync(`dist/cdn/${f}`, "utf8"));
  });

  it("the npm package has nothing of the site", () => {
    expect((readdirSync("dist", { recursive: true }) as string[]).filter((f) => /(^|\/)(site\b|examples\b|frame\.(html|js)$)/.test(f))).toEqual([]);
  });
});

describe("the examples", () => {
  const written = readdirSync("site/examples").filter((f) => f !== "types.ts").map((f) => f.replace(/\.ts$/, ""));

  it("each file is a component's, with three to five examples, and up to two more of an answer that went wrong", () => {
    for (const id of written) {
      expect(dirs, `site/examples/${id}.ts`).toContain(id);
      const list = examplesOf(id), wrong = list.filter((e) => e.returns);
      expect(list.length - wrong.length, id).toBeGreaterThanOrEqual(3);
      expect(list.length - wrong.length, id).toBeLessThanOrEqual(5);
      expect(wrong.length, id).toBeLessThanOrEqual(2);
      expect(new Set(list.map((e) => e.id)).size, `${id}: ids`).toBe(list.length);
      for (const e of list) {
        expect(e.id).toMatch(/^[a-z0-9-]+$/);
        expect(`${e.id} ${e.title}`, `${id}: the page's Phone switch shows every example on a phone`).not.toMatch(/phone|mobile/i);
      }
      expect(list.some((e) => e.tryIt), `${id}: one shows what the app gets`).toBe(true);
    }
  });

  it("an answer that went wrong is honest: not confirmed can be checked, and partly done adds up", () => {
    const all = json.components.flatMap((c: any) => examplesOf(c.id).filter((e) => e.returns).map((e) => ({ ...e, name: `${c.name} ${e.id}` })));
    expect(all.map((e: any) => e.name)).toEqual(expect.arrayContaining(["Picker no-answer", "FormApproval no-answer", "FormApproval two-fail", "Confirm no-answer", "Confirm two-fail", "Checklist some-fail"]));
    for (const { name, tryIt, props, returns: { submit, retry, check, fails } } of all) {
      expect(tryIt, `${name}: what to press`).toBeTruthy();
      if (fails) { // the user can change what is sent, so the answer depends on it: rows that are there, and ticked at first
        for (const f of fails) {
          expect(f, name).toEqual({ id: expect.any(String), label: expect.any(String), reason: expect.any(String) });
          expect(props.data.items.find((x: any) => x.id === f.id), name).toMatchObject({ label: f.label, checked: true });
        }
        continue;
      }
      // A fixed "5 of 7" is only true where the user can't change which ones are sent.
      if (submit.status === "partial") expect(["Confirm", "FormApproval"], name).toContain(name.split(" ")[0]);
      expect(["unknown", "partial"], name).toContain(submit.status);
      if (submit.status === "unknown") {
        expect(check?.status, name).toBe("done");
        continue;
      }
      expect(submit.done + submit.failed.length, name).toBe(submit.total);
      for (const f of submit.failed) expect(f, name).toEqual({ id: expect.any(String), label: expect.any(String), reason: expect.any(String) });
      expect(retry?.status, name).toBe("done");
    }
  });

  it("their data is valid, and their other props are the component's", () => {
    for (const c of json.components) for (const e of examplesOf(c.id)) {
      const { data, defaultData, ...other } = e.props;
      expect(validate(c.name, data ?? defaultData), `${c.name} ${e.id}`).toEqual([]);
      for (const k of Object.keys(other)) expect(Object.keys(c.props.properties), `${c.name} ${e.id}`).toContain(k);
    }
  });

  it("each is on the page with its title, its line and its code in four forms", () => {
    for (const c of json.components) {
      const html = read(`components/${c.id}/index.html`);
      for (const e of examplesOf(c.id)) {
        const at = html.split(`<section class="example" id="${e.id}"`)[1]?.split("</section>")[0] ?? "";
        expect(at.match(/role="tabpanel"/g), `${c.name} ${e.id}`).toHaveLength(4);
        for (const t of ["React", "HTML, Vue", "JavaScript", "What the agent sends"]) expect(at).toContain(`>${t}</button>`);
      }
    }
  });

  it("each has the user's question and the agent's answer, one short line each, in a chat with no company's name", () => {
    const asked = new Map<string, string>();
    for (const c of json.components) {
      const html = read(`components/${c.id}/index.html`);
      for (const e of examplesOf(c.id)) {
        const name = `${c.name} ${e.id}`;
        for (const line of [e.ask, e.say]) {
          expect(line, name).toMatch(/^\S.{6,88}\S$/);
          expect(line, `${name}: the agent doesn't name the component`).not.toMatch(/\b[A-Z][a-z]+(Canvas|Card|List|Table|Progress|Approval|Tiles)\b/);
        }
        expect(asked.get(e.ask), `${name}: the same question as another example`).toBeUndefined();
        asked.set(e.ask, name);
        const stage = html.split(`<section class="example" id="${e.id}"`)[1]!.split('<div class="got"')[0]!;
        const shown = stage.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
        expect(shown, name).toContain(`>${e.ask}<`);
        expect(shown, name).toContain(`>${e.say}<`);
        expect(stage, name).not.toMatch(/foldspace/i);
      }
    }
  });

  it("a component without a file is shown with its default example", async () => {
    const empty = mkdtempSync(join(tmpdir(), "aui-no-examples-"));
    const bare = mkdtempSync(join(tmpdir(), "aui-site-bare-"));
    await buildSite({ out: bare, examples: empty });
    for (const c of json.components) {
      const [only, ...more] = examplesOf(c.id, bare);
      expect(more).toEqual([]);
      expect(only.props.data ?? only.props.defaultData, c.name).toEqual(c.example.data);
      expect(read(`components/${c.id}/index.html`, bare)).toContain(`<section class="example" id="${only.id}"`);
    }
  });

  it("a mistake in an examples file stops the build and names the file", async () => {
    const bad = mkdtempSync(join(tmpdir(), "aui-bad-examples-"));
    const build = () => buildSite({ out: mkdtempSync(join(tmpdir(), "aui-site-bad-")), examples: bad });
    const one = `{ id: "a", title: "A", when: "B.", ask: "C?", say: "D.", props: { data: {} } }`;
    for (const [file, text, says] of [
      ["no-such-component.ts", `export const examples = [${one}];`, /no-such-component\.ts.*no component/],
      ["confirm.ts", `export const examples = [${one}, ${one}];`, /confirm\.ts.*"a" twice/],
      ["confirm.ts", `export const examples = [{ id: "a", title: "A", when: "B.", ask: "C?", say: "D.", props: { data: {}, onSubmit() {} } }];`, /confirm\.ts.*a: .*function/],
      ["confirm.ts", `export const examples = [{ id: "a", title: "A", when: "B.", say: "D.", props: { data: {} } }];`, /confirm\.ts.*a: no ask/],
      ["confirm.ts", `export const examples = [{ id: "a", title: "A", when: "B.", ask: "C?", props: { data: {} } }];`, /confirm\.ts.*a: no say/],
      ["chart.ts", `export const examples = [{ id: "a", title: "A", when: "B.", ask: "C?", say: "D.", props: { data: {} }, returns: { submit: { status: "unknown" } } }];`, /chart\.ts.*a: .*no onSubmit/],
      ["picker.ts", `export const examples = [{ id: "a", title: "A", when: "B.", ask: "C?", say: "D.", props: { data: {} }, returns: { submit() {} } }];`, /picker\.ts.*a: .*function/],
      ["confirm.ts", `export const nothing = 1;`, /confirm\.ts.*examples/],
    ] as const) {
      for (const f of readdirSync(bad)) rmSync(join(bad, f));
      writeFileSync(join(bad, file), text);
      await expect(build(), file).rejects.toThrow(says);
    }
  });
});

describe("the docs' Markdown as HTML", () => {
  it("text is escaped, code and bold are marked, a link keeps its text", () => {
    expect(markdown("Use `a < b` & **this**, see [the page](x.md).")).toBe("<p>Use <code>a &lt; b</code> &amp; <b>this</b>, see the page.</p>");
    expect(markdown("See [the repo](https://example.com/a?b=1&c=2).")).toBe(`<p>See <a href="https://example.com/a?b=1&amp;c=2">the repo</a>.</p>`);
    // Text that shows how a link is written has no address to go to.
    expect(markdown("Write [label](https://…).")).toBe("<p>Write [label](https://…).</p>");
  });

  it("a table, with a pipe inside a cell", () => {
    const html = markdown("| Prop | Type |\n|---|---|\n| `mode` | `\"light\" \\| \"dark\"` |", "Props");
    expect(html).toContain(`<th scope="col">Prop</th><th scope="col">Type</th>`);
    expect(html).toContain(`<td><code>mode</code></td><td><code>&quot;light&quot; | &quot;dark&quot;</code></td>`);
    expect(html).toContain(`role="region" aria-label="Props" tabindex="0"`); // it scrolls sideways on a phone: by keyboard too
  });

  it("a section of a page, and the first sentence of a text", () => {
    expect(section("# A\n\n## Data\n\none\n\n## Props\n\ntwo\n", "Data")).toBe("one");
    expect(() => section("# A\n", "Data")).toThrow(/Data/);
    expect(firstSentence("2–6 numbers (e.g. totals), each with a change. More text.")).toBe("2–6 numbers (e.g. totals), each with a change.");
  });
});
