// The AI files (scripts/gen-docs.mjs): components.json follows its own JSON Schema, and every component in src/components
// shows up in every output. Runs the generator into a temp folder (it reads src/, not dist/).
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { validateSchema } from "../../src/core/schema-check.ts";

// @ts-expect-error: a plain .mjs script
import { releaseVersion } from "../../scripts/version.mjs";

// The docs describe the version the next release publishes (package.json moved by the pending changesets).
const pkg = { ...(JSON.parse(readFileSync("package.json", "utf8")) as { name: string }), version: releaseVersion() as string };
const pascal = (dir: string) => dir.split("-").map((w) => w[0]!.toUpperCase() + w.slice(1)).join("");
const dirs = readdirSync("src/components").filter((d) => existsSync(join("src/components", d, "index.ts"))).sort();
const SNIPPETS = ["scriptTag", "jsMount", "cdnImport", "react"] as const;

let out = "";
let agentsFile = "";
let json: any;
const read = (f: string) => readFileSync(join(out, f), "utf8");

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "aui-docs-"));
  agentsFile = join(out, "AGENTS.md");
  execFileSync(process.execPath, ["scripts/gen-docs.mjs", "--out", out, "--agents", agentsFile, "--readme", join(out, "README.md")], { stdio: "pipe" });
  json = JSON.parse(read("components.json"));
}, 120_000);

describe("components.json", () => {
  it("validates against its JSON Schema (docs/components.schema.json, shipped next to it)", () => {
    const schema = JSON.parse(readFileSync("docs/components.schema.json", "utf8"));
    expect(schema.$schema).toBe("http://json-schema.org/draft-07/schema#");
    expect(JSON.parse(read("components.schema.json"))).toEqual(schema);
    expect(json.$schema).toBe("./components.schema.json");
    expect(validateSchema(schema, json, "components.json")).toEqual([]);
  });

  it("the schema is not vacuous: a component without whenToUse or snippets fails", () => {
    const schema = JSON.parse(readFileSync("docs/components.schema.json", "utf8"));
    const broken = structuredClone(json);
    delete broken.components[0].whenToUse;
    delete broken.components[0].snippets.react;
    const issues = validateSchema(schema, broken, "components.json").map((i) => i.path);
    expect(issues).toContain("components.json.components[0].whenToUse");
    expect(issues).toContain("components.json.components[0].snippets.react");
  });

  it("names the package and the exact version", () => {
    expect(json.package).toBe(pkg.name);
    expect(json.version).toBe(pkg.version);
  });

  it("has every component in src/components, with the fields an agent needs", () => {
    expect(json.components.map((c: any) => c.name).sort()).toEqual(dirs.map(pascal).sort());
    for (const c of json.components) {
      expect(c.tag).toMatch(/^aui-[a-z-]+$/);
      expect(["read-only", "input", "canvas"]).toContain(c.kind);
      // Canvases are for desktop, and every file that lists them says so.
      expect(c.mobile === "desktop-only", c.name).toBe(c.kind === "canvas");
      expect(c.whenToUse.length).toBeGreaterThan(20);
      expect(c.whenNotToUse.length).toBeGreaterThan(20);
      expect(c.data.$ref).toBe(`#/definitions/${c.name}Data`);
      expect(c.props.properties.data).toBeTruthy();
      expect(c.props.properties.theme).toBeTruthy();
      expect(c.events.length).toBeGreaterThan(0);
      expect(c.parts).toContain("root");
      expect(c.labels.length).toBeGreaterThan(0);
      expect(c.states.map((s: any) => s.kind)).toEqual(["ready", "loading", "empty", "error"]);
      expect(c.reports.length).toBeGreaterThan(0);
      for (const s of SNIPPETS) expect(c.snippets[s].code.length, `${c.name} ${s}`).toBeGreaterThan(40);
    }
  });

  it("every event has its callback, DOM event and detail; every label its default; every prop its doc", () => {
    for (const c of json.components) {
      for (const e of c.events) {
        expect(e.callback).toBe(`on${e.name[0].toUpperCase()}${e.name.slice(1)}`);
        expect(e.domEvent).toBe(`aui-${e.name.replace(/[A-Z]/g, (m: string) => `-${m.toLowerCase()}`)}`);
        expect(typeof e.detail).toBe("string");
        expect(e.doc.length).toBeGreaterThan(5);
      }
      for (const l of c.labels) expect(typeof l.default).toBe("string");
      for (const [name, p] of Object.entries<any>(c.props.properties)) expect(p.description, `${c.name}.${name}`).toBeTruthy();
    }
  });

  it("four snippets, one per form; what the host does with a component is in its reports, not in a fifth one", () => {
    for (const c of json.components) expect(Object.keys(c.snippets), c.name).toEqual([...SNIPPETS]);
  });

  it("reports and canvas are the definition's, in neutral words (from, means, result; role, editable)", async () => {
    const lib = await import("../../src/index.ts");
    const defs = Object.fromEntries([lib.KpiTiles, lib.Confirm, lib.OnboardingCanvas, lib.EntityCard, lib.RecordsList, lib.DataTable, lib.Timeline, lib.JobProgress, lib.Chart, lib.FormApproval, lib.Wizard, lib.FormCanvas, lib.CustomCanvas, lib.ReportCanvas, lib.CodeCanvas, lib.Comparison, lib.AskUserQuestion, lib.Picker, lib.Checklist, lib.FileUpload, lib.TableCanvas, lib.ArticleCanvas].map((C) => [C.name, C.def]));
    for (const c of json.components) {
      expect(c.reports, c.name).toEqual(defs[c.name]!.reports);
      for (const r of c.reports) {
        expect(Object.keys(r), c.name).toEqual(["from", "means", "result"]);
        expect(["displayed", "submitted", "cancelled", "changed"]).toContain(r.means);
        expect(r.result.trim(), `${c.name}: one sentence`).toMatch(/^[A-Z][^\n]*\.$/);
      }
      expect(c.canvas, c.name).toEqual(defs[c.name]!.canvas);
    }
    expect(json.components.find((c: any) => c.name === "OnboardingCanvas").canvas).toEqual({ role: "onboarding", editable: true });
  });

  it("imports and the CDN files name ./inline and agentic-ui-inline.mjs", () => {
    expect(json.imports).toEqual({ core: pkg.name, react: `${pkg.name}/react`, elements: `${pkg.name}/elements`, inline: `${pkg.name}/inline`, css: `${pkg.name}/agentic-ui.css` });
    expect(Object.keys(json.cdn.files)).toEqual(["agentic-ui.js", "agentic-ui.mjs", "agentic-ui.css", "agentic-ui-inline.mjs"]);
    expect(Object.keys(json.cdn.integrity)).toEqual(Object.keys(json.cdn.files));
  });

  it("the example of each component is valid data (validate() finds nothing)", async () => {
    const { validate } = await import("../../src/index.ts");
    for (const c of json.components) expect(validate(c.name, c.example.data)).toEqual([]);
  });

  it("KpiTiles: props from its JSDoc, labels with their docs, its own event and report", () => {
    const k = json.components.find((c: any) => c.name === "KpiTiles");
    expect(k.props.properties.size.enum).toEqual(["auto", "compact", "full"]);
    expect(k.props.properties.onLinkClick).toBeUndefined(); // callbacks are events, not props
    expect(k.events.find((e: any) => e.name === "linkClick")).toMatchObject({ callback: "onLinkClick", domEvent: "aui-link-click", detail: "{ href: string }", cancelable: true });
    expect(k.labels.find((l: any) => l.key === "tile")).toMatchObject({ default: "{label}: {value}", doc: expect.stringContaining("accessible name") });
    expect(k.labels.find((l: any) => l.key === "retry")).toMatchObject({ default: "Try again" });
    expect(k.classes.parts.title).toBe("aui-kpi__title");
    expect(k.reports[0]).toMatchObject({ from: "onReady", means: "displayed" });
  });

  it("the Which one? table has the 22 patterns; the ones in this version are marked available", () => {
    expect(json.whichOne).toHaveLength(22);
    const names = json.whichOne.map((r: any) => r.name);
    expect(new Set(names).size).toBe(22);
    for (const r of json.whichOne) expect(r.available).toBe(dirs.map(pascal).includes(r.name));
    for (const n of dirs.map(pascal)) expect(names).toContain(n);
  });

  it("when to use a component is said in one place: the table has the component's own words, and names components, not kinds", () => {
    for (const r of json.whichOne) {
      const c = json.components.find((x: any) => x.name === r.name);
      expect([r.whenToUse, r.whenNotToUse, r.surface], r.name).toEqual([c.whenToUse, c.whenNotToUse, c.surface]);
      expect(c.whenNotToUse, r.name).not.toMatch(/\(an? (chart|list|table|picker|form|card)\b[^)]*\)/);
    }
    // The agent's guide has that advice once, in one table.
    const guide = readFileSync(agentsFile, "utf8");
    for (const c of json.components.filter((x: any) => x.webmcp)) { // a pointer leads to the section
      const [, file] = /See WebMCP in `([^`]+)`/.exec(read(c.docs))!;
      expect(file).toBe("AGENTS.md");
    }
    expect(guide).toContain("## WebMCP");
    for (const c of json.components) expect(guide.split(c.whenToUse.replace(/\|/g, "\\|")).length - 1, c.name).toBe(1);
  });

  it("the limits in the look-alikes are the ones the components give", () => {
    let seen = 0;
    for (const g of json.lookAlikes) {
      const words = g.components.map((n: string) => json.components.find((c: any) => c.name === n)).map((c: any) => `${c.whenToUse} ${c.whenNotToUse}`).join(" ");
      for (const [range] of g.rule.matchAll(/~\d+|\d+\u2013\d+/g)) { seen++; expect(words, `${g.components.join(" vs ")}: ${range}`).toContain(range); }
    }
    expect(seen).toBeGreaterThan(4);
  });
});

describe("every output", () => {
  it("custom-elements.json declares every tag with its attributes and events", () => {
    const ce = JSON.parse(read("custom-elements.json"));
    expect(ce.schemaVersion).toBe("1.0.0");
    const decls = ce.modules.flatMap((m: any) => m.declarations);
    for (const c of json.components) {
      const d = decls.find((x: any) => x.tagName === c.tag);
      expect(d, c.tag).toBeTruthy();
      expect(d.customElement).toBe(true);
      expect(d.attributes.map((a: any) => a.name)).toEqual(expect.arrayContaining(["data", "theme", "state", "labels"]));
      expect(d.events.map((e: any) => e.name).sort()).toEqual(c.events.map((e: any) => e.domEvent).sort());
      if (c.card) {
        // A canvas's card is its own tag (<aui-…-card>), registered by /elements too.
        const card = decls.find((x: any) => x.tagName === c.card.tag);
        expect(card, c.card.tag).toBeTruthy();
        expect(card.customElement).toBe(true);
        expect(card.attributes.map((a: any) => a.name)).toEqual(expect.arrayContaining(["data", "theme"]));
      }
    }
  });

  it("Confirm's own prop, answer: in its page, in components.json, and in the manifest of the cards that ask only, as a JSON attribute", () => {
    const confirm = json.components.find((c: any) => c.name === "Confirm");
    expect(confirm.props.properties.answer).toMatchObject({ type: "object", properties: { confirmed: { type: "boolean" } } });
    expect(read("docs/aui-confirm.md")).toMatch(/\| `answer` \| `\{ confirmed: boolean; message\?: string [^`]*\}` \| .*saved/);
    const decls = JSON.parse(read("custom-elements.json")).modules.flatMap((m: any) => m.declarations);
    const withAnswer = decls.filter((d: any) => d.attributes.some((a: any) => a.name === "answer"));
    expect(withAnswer.map((d: any) => d.tagName).sort()).toEqual(["aui-ask-user-question", "aui-checklist", "aui-comparison", "aui-confirm", "aui-file-upload", "aui-form-approval", "aui-picker", "aui-wizard"]);
    expect(withAnswer.find((d: any) => d.tagName === "aui-confirm").attributes.find((a: any) => a.name === "answer").description).toContain("As an attribute: JSON.");
  });

  it("dist/docs/<tag>.md for every component, with all four snippets, events and part classes, and an Inside your agent section", () => {
    for (const c of json.components) {
      const md = read(`docs/${c.tag}.md`);
      expect(md.split("\n")[0]).toContain(c.name);
      expect(md).toContain(`${pkg.name} ${pkg.version}`);
      for (const s of ["script-tag", "js-mount", "cdn-import", "react"]) expect(md).toContain(`<!-- snippet: ${s} -->`);
      expect(md).toContain("## Inside your agent");
      for (const r of c.reports) expect(md).toContain(`| \`${r.from}\` | ${r.means} | ${r.result} |`);
      for (const e of c.events) expect(md).toContain(e.domEvent);
      for (const cls of Object.values<string>(c.classes.parts)) expect(md).toContain(cls);
    }
  });

  it("a component's page has its example once, as JSON; each way to use it names that", () => {
    for (const c of json.components) {
      const md = read(`docs/${c.tag}.md`), [, example] = /## Example data\n[\s\S]*?```json\n([\s\S]*?)\n```/.exec(md)!;
      expect(JSON.parse(example!), c.name).toEqual(c.example.data);
      const used = md.slice(md.indexOf("## Use it"));
      expect(used).toContain("`exampleData` is the JSON above");
      for (const m of used.matchAll(/```\w+\n([\s\S]*?)\n```/g)) {
        expect(m[1]!.split("exampleData"), c.name).toHaveLength(2);
        expect(m[1]!.length).toBeLessThan(Math.max(...Object.values<any>(c.snippets).map((s) => s.code.length)));
      }
      if (c.example.data.title) expect(used).not.toContain(c.example.data.title);
    }
  });

  it("llms-full.txt and AGENTS.md: the version in the header, every component, Which one?, import rules, common mistakes", () => {
    for (const text of [read("llms-full.txt"), readFileSync(agentsFile, "utf8")]) {
      expect(text.split("\n")[0]).toBe(`# ${pkg.name} ${pkg.version}`);
      for (const c of json.components) {
        expect(text).toContain(c.name);
        expect(text).toContain(c.tag);
        if (c.card) expect(text).toContain(c.card.tag);
      }
      expect(text).toContain("## Which one?");
      expect(text).toContain("## Import rules");
      expect(text).toContain("## Common mistakes");
      for (const phrase of ["@foldspace_npm/agentic-ui/react", "/elements", "agentic-ui.css", "functions", "detail", "defaultData", "exact version", "## Inside your agent", "@foldspace_npm/agentic-ui/inline", "agentic-ui-inline.mjs", "@foldspace_npm/agentic-ui/testing"]) {
        expect(text).toContain(phrase);
      }
      expect(text).toContain("@layer theme, base, agentic-ui, components, utilities;");
      expect(text).toContain("data-aui-mode"); // the pre-paint snippet
      expect(text).toContain("jsdom");
    }
  });

  it("the files components.json and AGENTS.md name are paths in the installed package (its root is dist/)", () => {
    expect(json.files).toEqual({ llms: "llms.txt", llmsFull: "llms-full.txt", docs: "docs/<tag>.md", bestPractices: "docs/best-practices.md", customElements: "custom-elements.json", css: "agentic-ui.css", agents: "AGENTS.md" });
    expect(json.cdn.base).toBe(`/agentic-ui/${pkg.version}/`); // on the app's own server
    const agents = readFileSync(agentsFile, "utf8");
    expect(agents).not.toMatch(/`dist\//);
    for (const f of ["`llms-full.txt`", "`components.json`", "`docs/<tag>.md`", "`custom-elements.json`"]) expect(agents).toContain(f);
    const ce = JSON.parse(read("custom-elements.json"));
    expect(ce.modules.map((m: { path: string }) => m.path)).toEqual(["elements.js"]);
  });

  it("llms.txt is a short index an agent reads at once: every link is a file of the package, every component is there", () => {
    const llms = read("llms.txt");
    expect(llms.split("\n")[0]).toBe(`# ${pkg.name} ${pkg.version}`);
    expect(llms).toMatch(/\n> .+\n/); // the llms.txt format: a title, a summary, then lists of links
    expect(llms.length).toBeLessThan(16_000);
    const links = [...llms.matchAll(/^- \[([^\]]+)\]\(([^)]+)\)/gm)].map((m) => [m[1], m[2]!]);
    for (const [, file] of links) expect(existsSync(file === "AGENTS.md" ? agentsFile : join(out, file!)), file).toBe(true);
    for (const c of json.components) expect(links).toContainEqual([c.name, c.docs]);
    expect(links.map(([, f]) => f)).toEqual(expect.arrayContaining(["AGENTS.md", "llms-full.txt", "components.json", "docs/agents/vercel-ai-sdk.md", "docs/themes/mui.md"]));
  });

  it("llms-full.txt holds each component's full doc (one file is enough)", () => {
    const llms = read("llms-full.txt");
    for (const c of json.components) {
      expect(llms).toContain(c.whenToUse);
      expect(llms).toContain(`import { ${c.name}, ThemeProvider } from "@foldspace_npm/agentic-ui/react";`);
    }
  });
});

describe("flow events in the AI files", () => {
  const defs = async () => {
    const lib = await import("../../src/index.ts");
    return Object.fromEntries([lib.KpiTiles, lib.Confirm, lib.OnboardingCanvas, lib.EntityCard, lib.RecordsList, lib.DataTable, lib.Timeline, lib.JobProgress, lib.Chart, lib.FormApproval, lib.Wizard, lib.FormCanvas, lib.CustomCanvas, lib.ReportCanvas, lib.CodeCanvas, lib.Comparison, lib.AskUserQuestion, lib.Picker, lib.Checklist, lib.FileUpload, lib.TableCanvas, lib.ArticleCanvas].map((C) => [C.name, C.def]));
  };

  it("components.json: each component lists its flow events (event, doc, perStep, perAttempt, ends), from the definition", async () => {
    const byName = await defs();
    for (const c of json.components) {
      const tracks = byName[c.name]!.tracks!;
      expect(c.tracks, c.name).toEqual(Object.entries(tracks).map(([event, t]: [string, any]) => ({ event, doc: t.doc, perStep: !!t.perStep, perAttempt: !!t.perAttempt, ends: !!t.ends })));
      expect(c.events.map((e: any) => e.domEvent)).toContain("aui-track");
    }
    const schema = JSON.parse(readFileSync("docs/components.schema.json", "utf8"));
    const broken = structuredClone(json);
    delete broken.components[0].tracks;
    expect(validateSchema(schema, broken, "components.json").map((i) => i.path)).toContain("components.json.components[0].tracks");
  });

  it("docs/<tag>.md and llms-full.txt: a Flow events table per component with every event and its meaning", () => {
    const llms = read("llms-full.txt");
    for (const c of json.components) {
      const md = read(`docs/${c.tag}.md`);
      expect(md, c.tag).toContain("## Flow events");
      for (const t of c.tracks) {
        expect(md).toContain(`\`${t.event}\``);
        expect(md).toContain(t.doc);
        expect(llms).toContain(t.doc);
      }
    }
    expect(llms).toContain("#### Flow events");
  });

  it("the shared section says how to listen, what is never sent, that nothing is sent by default, and the reporter", () => {
    for (const text of [read("llms-full.txt"), readFileSync(agentsFile, "utf8")]) {
      expect(text).toContain("## Flow events");
      for (const phrase of ["aui-track", "onTrack", "redact", "stepIndex", "surface", "\"canvas\" | \"card\"", "data-sensitive", "one-time-code", "show password", "https", "127.0.0.1", "redact returns null", "sensitive: true", "type=\"password\"", "@foldspace_npm/agentic-ui/reporter", "createReporter", "endpoint", "apiKey", "headers", "sendBeacon", "keepalive", "preflight", "sends nothing"]) {
        expect(text, phrase).toContain(phrase);
      }
    }
  });
});

describe("the flow event detail in components.json", () => {
  it("flowEvents names the DOM event, the callback and every detail field with its meaning", () => {
    expect(json.flowEvents.domEvent).toBe("aui-track");
    expect(json.flowEvents.callback).toBe("onTrack");
    expect(Object.keys(json.flowEvents.detail)).toEqual(["component", "flowId", "event", "at", "msSinceShown", "surface", "step", "stepIndex", "outcome", "values"]);
    for (const [k, v] of Object.entries<any>(json.flowEvents.detail)) {
      expect(typeof v.type, k).toBe("string");
      expect(v.doc.length, k).toBeGreaterThan(10);
    }
    expect(json.flowEvents.detail.surface.type).toBe('"canvas" | "card"');
    const schema = JSON.parse(readFileSync("docs/components.schema.json", "utf8"));
    const broken = structuredClone(json);
    delete broken.flowEvents;
    expect(validateSchema(schema, broken, "components.json").map((i) => i.path)).toContain("components.json.flowEvents");
  });
});
