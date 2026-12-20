// @vitest-environment node
// Who makes the library: said in the README, on npm, in the license and on the site, never inside a component (neutral.test.ts).
// And until the first release, the README and the site say that the install commands don't work yet.
import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error: a plain .mjs script
import { buildSite } from "../../scripts/build-site.mjs";
// @ts-expect-error: a plain .mjs script
import { readme } from "../../scripts/gen-docs.mjs";
// @ts-expect-error: a plain .mjs script
import { isReleased } from "../../scripts/version.mjs";
// @ts-expect-error: a plain .mjs script
import { overview, start } from "../../site/pages.mjs";

const CREDIT = "Made by [Foldspace](https://foldspace.ai), the Product Agent for SaaS products.";
const SITE_CREDIT = '<footer class="foot"><p>Made by <a href="https://foldspace.ai">Foldspace</a>, the Product Agent for SaaS products</p></footer>';
const NOTE = /Coming soon/;
const json = JSON.parse(readFileSync("dist/components.json", "utf8"));
let out = "", site: any;

beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "aui-credit-"));
  site = await buildSite({ out });
}, 120_000);
afterAll(() => rmSync(out, { recursive: true, force: true }));

describe("Foldspace is credited", () => {
  it("in the README, once, near the top", () => {
    const lines = readFileSync("README.md", "utf8").split("\n");
    expect(lines.filter((l) => l === CREDIT)).toHaveLength(1);
    expect(lines.indexOf(CREDIT)).toBeLessThan(6);
  });

  it("on npm: the author, and the site as the homepage", () => {
    const pkg = JSON.parse(readFileSync("dist/package.json", "utf8"));
    expect(pkg.author).toEqual({ name: "Foldspace", url: "https://foldspace.ai" });
    expect(pkg.homepage).toBe("https://foldspace-ai.github.io/agentic-ui/");
  });

  it("in the license", () => {
    for (const f of ["LICENSE", "dist/LICENSE"]) expect(readFileSync(f, "utf8"), f).toMatch(/^Copyright \(c\) \d{4} Foldspace$/m);
  });

  it("at the bottom of every page of the site, and not in the frame a component is in", () => {
    const pages = (readdirSync(out, { recursive: true }) as string[]).filter((f) => f.endsWith(".html"));
    expect(pages.length).toBeGreaterThan(20);
    for (const f of pages) expect(readFileSync(join(out, f), "utf8").split(SITE_CREDIT).length - 1, f).toBe(f === "frame.html" ? 0 : 1);
  });
});

describe("before the first release", () => {
  it("is when package.json still has 0.0.0, unless it is a test build of a pull request, which is on npm", () => {
    const dir = mkdtempSync(join(tmpdir(), "aui-released-"));
    mkdirSync(join(dir, ".changeset"));
    const at = (version: string, env = {}) => { writeFileSync(join(dir, "package.json"), JSON.stringify({ name: "x", version })); return isReleased(dir, env); };
    expect([at("0.0.0"), at("0.1.0"), at("0.0.0", { AUI_VERSION: "0.1.0-snapshot-pr1-abc1234" })]).toEqual([false, true, true]);
    rmSync(dir, { recursive: true });
  });

  it("the README says so under Install, and no longer after the release", () => {
    const install = (text: string) => text.split("## Install")[1]!.split("\n## ")[0]!;
    expect(install(readme(json, false))).toMatch(NOTE);
    expect(install(readme(json, false)).search(NOTE)).toBeLessThan(install(readme(json, false)).indexOf("npm install"));
    expect(readme(json, true)).not.toMatch(NOTE);
  });

  it("the site says so next to the install commands and in every header, and no longer after the release", () => {
    for (const page of [overview, start]) {
      const before = page({ ...site, released: false }), after = page({ ...site, released: true });
      expect(before.match(/<p class="soon">/g)).toHaveLength(1);
      expect(before).toContain(`v${site.version} · coming soon</span>`);
      expect(after).not.toMatch(/coming soon/i);
      expect(after).toContain(`v${site.version}</span>`);
    }
  });
});
