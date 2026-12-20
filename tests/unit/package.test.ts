// @vitest-environment node
// What npm gets: the package is published from dist/ (npm run build writes it whole), never from the repo root.
// Packs dist/ the way the release does and reads the tarball: its own package.json with exports relative to it, the
// consumer AGENTS.md (how to use the package), never the contributor one at the repo root (how to change the repo).
import { execFileSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { releaseVersion } from "../../scripts/version.mjs";

const rootFile = JSON.parse(readFileSync("package.json", "utf8"));
// What the build publishes: the root's metadata with the next release's version (scripts/version.mjs).
const root = { ...rootFile, version: releaseVersion() };
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

let pkgDir = "";
let files: string[] = [];
let manifest: any;

beforeAll(() => {
  const out = mkdtempSync(join(tmpdir(), "aui-pack-"));
  const [packed] = JSON.parse(execFileSync(npm, ["pack", "./dist", "--json", "--pack-destination", out], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }));
  files = packed.files.map((x: { path: string }) => x.path).sort();
  execFileSync("tar", ["-xzf", join(out, packed.filename), "-C", out]);
  pkgDir = join(out, "package");
  manifest = JSON.parse(readFileSync(join(pkgDir, "package.json"), "utf8"));
}, 120_000);

describe("the npm package (packed from dist/)", () => {
  it("the repo root can't be published", () => {
    expect(rootFile.private).toBe(true);
  });

  it("ships the consumer AGENTS.md, generated for this version", () => {
    const agents = readFileSync(join(pkgDir, "AGENTS.md"), "utf8");
    expect(agents.split("\n")[0]).toBe(`# ${root.name} ${root.version}`);
    expect(agents).toContain("This guide is in the package (`node_modules/@foldspace_npm/agentic-ui/AGENTS.md`)");
  });

  it("not the contributor AGENTS.md from the repo root", () => {
    const agents = readFileSync(join(pkgDir, "AGENTS.md"), "utf8");
    const contributor = readFileSync("AGENTS.md", "utf8");
    expect(agents).not.toBe(contributor);
    expect(agents).not.toContain("## Editing this file");
    expect(contributor).toContain("## Editing this file");
  });

  it("has its own package.json: the root's name and metadata, the release version, nothing for development", () => {
    for (const k of ["name", "version", "description", "license", "type", "repository", "engines", "peerDependencies", "peerDependenciesMeta"]) expect(manifest[k], k).toEqual(root[k]);
    for (const k of ["private", "scripts", "devDependencies", "files"]) expect(manifest[k], k).toBeUndefined();
    expect(manifest.publishConfig).toEqual({ access: "public" });
  });

  it("every script is pure ASCII: a classic script takes the page's charset, and a page may not say UTF-8", () => {
    const scripts = files.filter((f) => /\.(js|mjs|cjs)$/.test(f));
    expect(scripts).toContain("cdn/agentic-ui.js");
    // eslint-disable-next-line no-control-regex
    expect(scripts.filter((f) => /[^\x00-\x7f]/.test(readFileSync(join(pkgDir, f), "utf8")))).toEqual([]);
  });

  it("exports are relative to the package (no dist/), and every target is in the tarball", () => {
    expect(Object.keys(manifest.exports)).toEqual(Object.keys(root.exports));
    const targets: string[] = [];
    const walk = (v: unknown) => (typeof v === "string" ? targets.push(v) : Object.values(v as object).forEach(walk));
    walk(manifest.exports);
    for (const k of ["main", "module", "types"]) targets.push(manifest[k]);
    for (const t of targets) {
      expect(t, t).not.toMatch(/(^|\/)dist\//);
      expect(files, t).toContain(t.replace(/^\.\//, ""));
    }
    expect(manifest.sideEffects).toEqual(["./elements.js", "*.css"]);
    expect(files).toContain(manifest.customElements);
  });

  it("README, LICENSE and the AI files are at the package root", () => {
    for (const f of ["AGENTS.md", "README.md", "LICENSE", "package.json", "llms.txt", "llms-full.txt", "components.json", "components.schema.json", "custom-elements.json", "agentic-ui.css", "cdn/agentic-ui.js", "cdn/agentic-ui.mjs", "cdn/agentic-ui-inline.mjs"]) {
      expect(files, f).toContain(f);
    }
    expect(files.some((f) => /^docs\/aui-[a-z-]+\.md$/.test(f))).toBe(true);
    expect(readFileSync(join(pkgDir, "README.md"), "utf8")).toBe(readFileSync("README.md", "utf8"));
    expect(readFileSync(join(pkgDir, "LICENSE"), "utf8")).toBe(readFileSync("LICENSE", "utf8"));
  });

  it("nothing from the repo itself: no sources, tests, contributor or CI files", () => {
    for (const f of files) expect(f, f).not.toMatch(/^(src|tests|scripts|\.github|\.changeset)\/|^(CONTRIBUTING|CODE_OF_CONDUCT|SECURITY|CLAUDE)\.md$|^dist\//);
  });

  it("the files it names for agents exist in it", () => {
    const json = JSON.parse(readFileSync(join(pkgDir, "components.json"), "utf8"));
    for (const f of [json.files.llms, json.files.llmsFull, json.files.customElements, json.files.css, json.files.agents]) expect(files, f).toContain(f);
    const ce = JSON.parse(readFileSync(join(pkgDir, "custom-elements.json"), "utf8"));
    for (const m of ce.modules) expect(files, m.path).toContain(m.path);
    const agents = readFileSync(join(pkgDir, "AGENTS.md"), "utf8");
    expect(agents).not.toMatch(/`dist\//);
  });

  it("the test fixtures that install the package get this packed copy, not a link to the repo", () => {
    for (const app of ["next", "tailwind", "jest-jsdom", "types"]) {
      const dep = JSON.parse(readFileSync(`tests/fixtures/${app}/package.json`, "utf8")).dependencies ?? {};
      expect(dep[root.name], app).toBeUndefined();
      const installed = `tests/fixtures/${app}/node_modules/${root.name}`;
      expect(existsSync(installed), installed).toBe(true);
      expect(lstatSync(installed).isSymbolicLink(), installed).toBe(false);
      expect(JSON.parse(readFileSync(join(installed, "package.json"), "utf8")), app).toEqual(manifest);
    }
  });
});
