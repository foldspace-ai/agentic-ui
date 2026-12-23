// When and why to use each component (docs/best-practices/<component>.json): every component has it, every example on the site
// has a reason or is only a state, and the same words reach components.json, the pages of the package and AGENTS.md.
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { validate } from "../../src/index.ts";
import { validateSchema } from "../../src/core/schema-check.ts";
// @ts-expect-error: a plain .mjs script
import { checkBestPractices } from "../../scripts/best-practices.mjs";

let out = "";
let json: any;
const read = (f: string) => readFileSync(join(out, f), "utf8");
const cell = (s: string) => s.replace(/\|/g, "\\|");

beforeAll(() => {
  out = mkdtempSync(join(tmpdir(), "aui-best-"));
  execFileSync(process.execPath, ["scripts/gen-docs.mjs", "--out", out, "--agents", join(out, "AGENTS.md"), "--readme", join(out, "README.md")], { stdio: "pipe" });
  json = JSON.parse(read("components.json"));
}, 120_000);

describe("the check of a component's file", () => {
  const names = ["Confirm", "Picker", "FormCanvas"];
  const examples = [{ id: "send", props: { data: {} } }, { id: "answered", props: { data: {} } }];
  const good = {
    examples: [{ id: "send", why: "It reaches other people, so the user decides first.", not: { name: "Picker", why: "There is nothing to choose between." } }],
    states: ["answered"],
    do: ["Name the change on the button."], dont: ["Don't ask twice."],
    withOthers: { gives: "Whether the user confirmed.", often: [{ name: "Picker", for: "To choose the plan first." }] },
  };
  const issues = (change: (x: any) => void, c = { name: "Confirm", surface: "card" }) => {
    const x = structuredClone(good) as any;
    change(x);
    return checkBestPractices(x, c, examples, names).join("\n");
  };

  it("finds nothing in a good one", () => expect(issues(() => {})).toBe(""));
  it("a new example needs a reason, or a place in states", () => expect(issues((x) => { x.states = []; })).toContain('"answered" has no reason'));
  it("a reason for an example that isn't there", () => expect(issues((x) => { x.states.push("gone"); })).toContain('"gone" isn\'t an example'));
  it("the same example twice", () => expect(issues((x) => { x.states.push("send"); })).toContain('"send" twice'));
  it("a component that doesn't exist, in a name or in the words", () => {
    expect(issues((x) => { x.examples[0].not.name = "Dialog"; })).toContain('"Dialog" isn\'t a component');
    expect(issues((x) => { x.do.push("Use FormApprovals for this."); })).toContain('"FormApprovals" isn\'t a component');
  });
  it("itself as the wrong choice", () => expect(issues((x) => { x.examples[0].not.name = "Confirm"; })).toContain("itself"));
  it("a reason that is missing or empty", () => {
    expect(issues((x) => { delete x.examples[0].why; })).toContain("why");
    expect(issues((x) => { x.examples[0].not.why = " "; })).toContain("why");
    expect(issues((x) => { x.do = []; })).toContain("do");
  });
  it("a canvas says what to use on a phone, and a card doesn't", () => {
    expect(issues(() => {}, { name: "FormCanvas", surface: "canvas" })).toContain("onPhone");
    expect(issues((x) => { x.onPhone = "Picker works there."; })).toContain("onPhone");
  });
  it("a key nobody reads", () => expect(issues((x) => { x.donts = ["x"]; })).toContain('"donts"'));
});

describe("in the package", () => {
  it("every component has use cases with a reason and the closest wrong choice, dos, don'ts, and what it gives other components", () => {
    const files = readdirSync("docs/best-practices").sort();
    expect(files).toEqual(json.components.map((c: any) => `${c.id}.json`).sort());
    for (const c of json.components) {
      const b = c.bestPractices;
      expect(b.examples.length, c.name).toBeGreaterThanOrEqual(2);
      for (const e of b.examples) for (const k of ["ask", "title", "when", "why"]) expect(e[k], `${c.name} ${e.id} ${k}`).toBeTruthy();
      expect(b.do.length, c.name).toBeGreaterThanOrEqual(2);
      expect(b.dont.length, c.name).toBeGreaterThanOrEqual(2);
      expect(!!b.onPhone, c.name).toBe(c.surface === "canvas");
    }
    const schema = JSON.parse(readFileSync("docs/components.schema.json", "utf8"));
    const broken = structuredClone(json);
    delete broken.components[0].bestPractices;
    expect(validateSchema(schema, broken, "json").map((i: any) => i.path)).toContain("json.components[0].bestPractices");
  });

  it("each use case comes with what to pass, valid for its component", () => {
    for (const c of json.components) for (const e of c.bestPractices.examples) {
      expect(e.props, e.id).toBe(`docs/use-cases/${c.id}/${e.id}.json`);
      expect(existsSync(join(out, e.props)), e.props).toBe(true);
      expect(validate(c.name, JSON.parse(read(e.props)).data), e.props).toEqual([]);
    }
  });

  it("a component's page has them right after when to use it", () => {
    for (const c of json.components) {
      const md = read(c.docs), at = md.indexOf("\n## Best practices\n");
      expect(at, c.name).toBeGreaterThan(md.indexOf("**Not when:**"));
      expect(at, c.name).toBeLessThan(md.indexOf("\n## Data\n"));
      const b = c.bestPractices;
      for (const text of [...b.examples.flatMap((e: any) => [e.ask, e.why, e.not.why]), ...b.do, ...b.dont, b.withOthers.gives]) expect(md, c.name).toContain(cell(text));
    }
  });

  it("one page has every use case, so a builder reads all of them before choosing", () => {
    expect(json.files.bestPractices).toBe("docs/best-practices.md");
    const md = read("docs/best-practices.md");
    for (const c of json.components) for (const e of c.bestPractices.examples) {
      const row = md.split("\n").find((l) => l.startsWith(`| "${cell(e.ask)}"`) && l.includes(`**${c.name}**`));
      expect(row, `${c.name}: ${e.ask}`).toBeTruthy();
      expect(row).toContain(cell(e.why));
      expect(row).toContain(e.not.name);
    }
    expect(md.match(/^## .+/gm)).toEqual(["## One action or several", "## Read-only cards", "## Input cards", "## Canvas (desktop only)", "## Look-alikes, told apart"]);
    for (const g of json.lookAlikes) expect(md).toContain(g.rule);
    // Short enough to read in one go.
    expect(md.length).toBeLessThan(40_000);
  });

  it("AGENTS.md and llms.txt lead to it, and AGENTS.md has the rule about one action or several", () => {
    expect(read("llms.txt")).toContain("](docs/best-practices.md)");
    const agents = read("AGENTS.md");
    expect(agents).toContain("`docs/best-practices.md`");
    expect(agents).toContain("## One action or several");
  });
});
