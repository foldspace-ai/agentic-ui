// @vitest-environment node
// This is a UI library for any agent: no code for one agent platform (that lives in the platform's own SDK). "Foldspace"
// is the package's name, the repo's owner and its maintainer, plus two README lines: who makes it, and where its support is.
// The license and npm's author name it too (credit.test.ts).
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const files = (path: string): string[] => (statSync(path).isDirectory() ? readdirSync(path).flatMap((f) => files(join(path, f))) : [path]);
/** Every line of `paths` that still matches `re` once the allowed phrases are taken out of it. */
function hits(paths: string[], re: RegExp, allowed: RegExp[] = []): string[] {
  return paths.flatMap(files).flatMap((f) => readFileSync(f, "utf8").split("\n").flatMap((line, i) => {
    const rest = allowed.reduce((s, a) => s.replace(a, ""), line);
    return re.test(rest) ? [`${f}:${i + 1}: ${line.trim().slice(0, 160)}`] : [];
  }));
}

/** The package's own name: the one way "foldspace" may appear in the source. */
const PACKAGE = /@foldspace_npm\/agentic-ui/g;
/** The names an agent platform's SDK gives its APIs, events and theme variables. */
// data-fs-control and data-fs-kind are this library's own: the names of its controls for tests (src/core/control.ts).
const SDK_NAMES = /--fs-|data-fs-(?!control\b|kind\b)|\bfs-card-root\b|ctx\.(?:show|card|canvas|agent|callback|readyState)\b|FUNCTION_TOOL|_BY_USER\b|agent_widget_interaction|trackUiEvent|custom_event|waitsForUser|renderCanvas|renderComponent|\bEDIT_MODE\b|\bREAD_MODE\b|setAgentContext|agentGets/;

/** Who makes it: the README's line, the license, and npm's author. Nothing a component draws. */
const MAKER = [/^Made by \[Foldspace\]\(https:\/\/foldspace\.ai\), the Product Agent for SaaS products\.$/, /^Copyright \(c\) \d{4} Foldspace$/, /^\s*"name": "Foldspace",$/, /^\s*"url": "https:\/\/foldspace\.ai"$/];

describe("src/ is neutral", () => {
  it("no foldspace, except the package's name", () => {
    expect(hits(["src"], /foldspace/i, [PACKAGE])).toEqual([]);
  });

  it("no SDK variable, API or event name", () => {
    expect(hits(["src"], SDK_NAMES)).toEqual([]);
  });

  it("the scan itself finds them", () => {
    for (const s of ["var(--fs-primary)", "data-fs-theme", "ctx.show(Confirm)", "FUNCTION_TOOL_DISPLAYED", "X_SUBMITTED_BY_USER", "agent_widget_interaction", "waitsForUser: false"]) expect(s).toMatch(SDK_NAMES);
  });

  it("the adapter is gone: its source, its subpath and its CDN file", () => {
    expect(existsSync("src/foldspace")).toBe(false);
    expect(Object.keys(JSON.parse(readFileSync("package.json", "utf8")).exports)).not.toContain("./foldspace");
    expect(readdirSync("dist").filter((f) => /foldspace/.test(f))).toEqual([]);
    expect(readdirSync("dist/cdn").sort()).toEqual(["agentic-ui-inline.mjs", "agentic-ui.css", "agentic-ui.js", "agentic-ui.mjs"]);
  });
});

describe("the tests, the examples and everything the package ships are neutral", () => {
  const tracked = execFileSync("git", ["ls-files", "tests", "examples", "scripts"], { encoding: "utf8" }).split("\n")
    .filter((f) => f && existsSync(f) && !f.endsWith("package-lock.json") && !f.endsWith("neutral.test.ts"));

  it("no SDK variable, API or event name in a test, a fixture, an example or a script", () => {
    expect(tracked.length).toBeGreaterThan(150);
    expect(hits(tracked, SDK_NAMES)).toEqual([]);
  });

  it('no "the SDK" (whose?) in a test, a fixture, a script or the source', () => {
    expect(hits([...tracked, "src"], /\b(?:the|mobile|private) SDK\b|\bSDK type names\b/i)).toEqual([]);
  });

  it("every file of dist/: no SDK name; foldspace only as the package, the owner, the maker and the README's line", () => {
    const allowed = [PACKAGE, /foldspace-ai\b/g, /^\*\*Building a Foldspace agent\?\*\* .*$/, ...MAKER];
    expect(hits(["dist"], SDK_NAMES)).toEqual([]);
    expect(hits(["dist"], /foldspace/i, allowed)).toEqual([]);
  });

  it("components.json names no internal source of a component", () => {
    for (const p of JSON.parse(readFileSync("dist/components.json", "utf8")).whichOne) expect(Object.keys(p)).not.toContain("catalog");
  });
});

describe("the docs are neutral", () => {
  /** The package, the repo's owner, and the maintainer (who adds the ticket keys to branches and PRs). */
  const NAMES = [PACKAGE, /foldspace-ai\b/g, /Foldspace (?:staff|maintainers)/g];
  const README_LINE = /^\*\*Building a Foldspace agent\?\*\* .*Foldspace SDK.*$/;
  const ours = ["docs", "AGENTS.md", "CONTRIBUTING.md", "SECURITY.md", "CODE_OF_CONDUCT.md", ".changeset", ".github", "scripts/build.mjs", "scripts/gen-docs.mjs", "scripts/check-pr.mjs", "scripts/cdn-upload.mjs", ".size-limit.js"];
  const generated = ["README.md", "dist/README.md", "dist/AGENTS.md", "dist/llms.txt", "dist/llms-full.txt", "dist/components.json", "dist/components.schema.json", "dist/custom-elements.json", "dist/docs"];

  it("Foldspace is only the package, the owner and the maintainer, plus the README's two lines", () => {
    expect(hits([...ours, ...generated], /foldspace/i, [...NAMES, README_LINE, ...MAKER])).toEqual([]);
  });

  it("README has that line once: Foldspace agents have built-in support in the Foldspace SDK", () => {
    const lines = readFileSync("README.md", "utf8").split("\n").filter((l) => README_LINE.test(l));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/built-in support/);
  });

  it("no SDK variable, API or event name in what the package ships or says", () => {
    expect(hits([...ours, ...generated], SDK_NAMES)).toEqual([]);
  });
});
